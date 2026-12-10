import { pointInRing } from '../../core/math.js';
import { INTERIORS } from '../../data/interiors/index.js';
import { Collision } from '../collision.js';
import { authoredFor } from '../facade/authored.js';
import { anchor } from '../facade/features.js';
import { clipRing, distToRings, offsetRing, orientedBox, signedArea } from '../facade/mesh.js';
import { resolveBuilding, sideOf } from '../facade/spec.js';
import { InteriorCollider } from './collider.js';
import { Kit, layFurniture } from './furniture.js';

// Turns the interior specs (src/data/interiors) into what the rest of the game needs, once at boot,
// after collision has the buildings and before the buildings are meshed:
//
//  - the room in world space: its outline (the building's footprint moved in a few cm, optionally
//    clipped to a box), floor and ceiling heights, and what each of its walls is (`shell`: the
//    building's glass wall, seen through; `wall`: a lining; `open`);
//  - wings (a corridor off a lobby): more outlines on the same floor, authored in the local frame,
//    each with its own ceiling, opening off the room where one of their edges is `open`;
//  - an InteriorCollider (walls with door gaps, doorway throats, furniture) hung on the building;
//  - the walls of any building inside the room or a wing (overlapping footprints, the next block a
//    wing runs into) cut away between floor and ceiling, and those buildings let walk-in bodies in;
//  - on the building record: `portals` (doorways cut through its walls, glass stretches with the
//    room behind them, for world/buildings.js), `doorways` (which entrance features stand open,
//    for facade/features.js) and `extraFeatures` (a door where the spec has one and the building does not).
//
// Every interior gets a slot 1-4: the shader uniform that shows it (facade/shader.js).

const D2R = Math.PI / 180;
const DEV = !!import.meta.env?.DEV;
export const MAX_INTERIORS = 4;

/** @returns {object[]} resolved interiors, in slot order */
export function prepareInteriors(data, terrain, collision, { lowres = false } = {}) {
  const out = [];
  const specs = INTERIORS.slice(0, MAX_INTERIORS);
  if (INTERIORS.length > MAX_INTERIORS) console.warn(`[interiors] only ${MAX_INTERIORS} interiors fit; ${INTERIORS.length - MAX_INTERIORS} left out`);
  for (const spec of specs) {
    try {
      const I = prepareOne(spec, out.length + 1, data, terrain, collision, lowres);
      if (I) out.push(I);
    } catch (err) {
      console.warn(`[interiors] ${spec.id} failed`, err);
    }
  }
  return out;
}

function prepareOne(spec, slot, data, terrain, collision, lowres) {
  const yaw = (spec.frame.yaw || 0) * D2R;
  const frame = { ox: spec.frame.at[0], oz: spec.frame.at[1], c: Math.cos(yaw), s: Math.sin(yaw), yaw };
  const toW = (lx, lz) => [frame.ox + lx * frame.c - lz * frame.s, frame.oz + lx * frame.s + lz * frame.c];
  const R = spec.room || {};
  const clip = R.clip;
  const probe = clip ? toW((clip[0] + clip[2]) / 2, (clip[1] + clip[3]) / 2) : toW(...(R.probe || [1, 1]));

  // the building: the smallest footprint standing on the ground that holds the probe point
  let b = null;
  for (const o of data.buildings) {
    if (o.hidden || o.bottom !== -Infinity || !Collision.insideBuilding(o, probe[0], probe[1])) continue;
    if (!b || o.area < b.area) b = o;
  }
  if (!b) {
    console.warn(`[interiors] ${spec.id}: no building at (${probe[0].toFixed(1)}, ${probe[1].toFixed(1)})`);
    return null;
  }

  // the room: the footprint moved in, clipped to the local box
  const inset = R.inset ?? 0.06;
  let ring = Array.from(offsetRing(b.ring, -inset));
  if (clip) {
    const { c, s, ox, oz } = frame;
    const k = c * ox + s * oz, m = -s * ox + c * oz;
    ring = clipRing(ring, c, s, clip[0] + k);
    ring = clipRing(ring, -c, -s, -clip[2] - k);
    ring = clipRing(ring, -s, c, clip[1] + m);
    ring = clipRing(ring, s, -c, -clip[3] - m);
  }
  if (ring.length < 6) {
    console.warn(`[interiors] ${spec.id}: the room has no area`);
    return null;
  }
  let floorY = spec.frame.y;
  if (!Number.isFinite(floorY)) {
    floorY = -Infinity;
    for (let i = 0; i < ring.length; i += 2) floorY = Math.max(floorY, terrain.heightAt(ring[i], ring[i + 1]));
    floorY += 0.03;
  }
  // the ceiling: metres over the floor, or {below} metres under the top of the building (a lobby link
  // whose height the exterior sets: its roof slab)
  const cs = spec.ceiling ?? 3.5;
  const ceilY = typeof cs === 'object' ? Math.max(floorY + 2.4, b.top - (cs.below ?? 0.5)) : floorY + cs;

  // its walls
  const ccw = signedArea(ring) > 0;
  const edges = [];
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    const ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    let nx = dz, nz = -dx; // outward
    if (!ccw) { nx = -nx; nz = -nz; }
    const outer = distToRings((ax + bx) / 2, (az + bz) / 2, [b.ring]) < inset + 0.12;
    const type = outer ? (R.sides && R.sides[sideOf(nx, nz)]) || 'wall' : R.inner || 'wall';
    edges.push({ ax, az, bx, bz, len, dx, dz, nx, nz, outer, type, gaps: [] });
  }
  for (let i = 0; i < ring.length; i += 2) {
    if (!Collision.insideBuilding(b, ring[i], ring[i + 1])) console.warn(`[interiors] ${spec.id}: room corner (${ring[i].toFixed(2)}, ${ring[i + 1].toFixed(2)}) is outside the building`);
  }

  const collider = new InteriorCollider({ ring, floorY, ceilY, building: b });
  b.portals ||= [];
  b.doorways ||= [];
  const facadeEdges = ringEdges(b.ring);

  // doorways
  const look = resolveBuilding(b, authoredFor(b));
  const openings = [];
  for (const op of spec.openings || []) {
    const [px, pz] = toW(op.at[0], op.at[1]);
    let re = null, rd = Infinity;
    for (const e of edges) {
      if (!e.outer) continue;
      const d = segDistance(e, px, pz);
      if (d < rd) { rd = d; re = e; }
    }
    let fe = null, fd = Infinity;
    for (const e of facadeEdges) {
      const d = segDistance(e, px, pz);
      if (d < fd) { fd = d; fe = e; }
    }
    if (!re || !fe || rd > 1.5) {
      console.warn(`[interiors] ${spec.id}: opening at ${op.at} is not on an outer wall of the room`);
      continue;
    }
    // the entrance feature already there, which sets its size and where it sits along the wall
    let cx = fe.ax + fe.dx * clamp((px - fe.ax) * fe.dx + (pz - fe.az) * fe.dz, 0, fe.len);
    let cz = fe.az + fe.dz * clamp((px - fe.ax) * fe.dx + (pz - fe.az) * fe.dz, 0, fe.len);
    let w = op.w ?? 2.4, h = op.h ?? 2.7, matched = null;
    for (const ft of look.features || []) {
      if (ft.type !== 'entrance' || ft.y) continue;
      const a = anchor(b, ft);
      if (Math.hypot(a.x - cx, a.z - cz) > 1.5) continue;
      matched = ft;
      cx = a.x;
      cz = a.z;
      w = ft.w ?? 3.6;
      h = ft.h ?? 2.7;
      if (DEV && ((op.w && Math.abs(op.w - w) > 0.05) || (op.h && Math.abs(op.h - h) > 0.05))) {
        console.warn(`[interiors] ${spec.id}: opening ${op.w}x${op.h} m takes the entrance's ${w}x${h} m`);
      }
      break;
    }
    const sill = (cx - fe.ax) * fe.dx + (cz - fe.az) * fe.dz;
    const ux = fe.dx, uz = fe.dz, nx = fe.nx, nz = fe.nz;
    if (h < 2.1) console.warn(`[interiors] ${spec.id}: opening at ${op.at} is only ${h} m tall`);
    // what you stand on outside the door: the ground, or a terrace or step that is a building of its own
    const outside = collision.groundAt(cx + nx, cz + nz, floorY + 0.5);
    if (Math.abs(outside - floorY) > 0.45) console.warn(`[interiors] ${spec.id}: floor ${floorY.toFixed(2)} is ${(floorY - outside).toFixed(2)} m off the ground outside the door at ${op.at}`);
    if (sill < w / 2 - 0.05 || sill > fe.len - w / 2 + 0.05) console.warn(`[interiors] ${spec.id}: opening at ${op.at} runs past the end of its wall`);
    b.portals.push({ kind: 'cut', ax: cx - ux * w / 2, az: cz - uz * w / 2, bx: cx + ux * w / 2, bz: cz + uz * w / 2, y0: floorY, y1: floorY + h, slot });
    b.doorways.push({ x: cx, z: cz, slot, floorY });
    if (!matched) {
      b.extraFeatures ||= [];
      b.extraFeatures.push({ type: 'entrance', at: [cx, cz], w, h, y: floorY - b.ground });
    }
    // the gap in the room's wall, and how far the room's wall sits inside the facade
    const t = (cx - re.ax) * re.dx + (cz - re.az) * re.dz;
    re.gaps.push([t - w / 2, t + w / 2, floorY + h]);
    const depth = Math.abs((re.ax - cx) * nx + (re.az - cz) * nz);
    collider.addThroat(cx, cz, ux, uz, nx, nz, w / 2 + 0.45, depth + 0.6, 1.4);
    // the outer wall either side of the door, as far as the throat reaches
    for (const sgn of [-1, 1]) {
      const s0 = clamp(sill + sgn * (w / 2), 0, fe.len), s1 = clamp(sill + sgn * (w / 2 + 2.2), 0, fe.len);
      collider.addSeg(fe.ax + fe.dx * s0, fe.az + fe.dz * s0, fe.ax + fe.dx * s1, fe.az + fe.dz * s1, floorY - 1, ceilY + 0.5, 0.03);
    }
    openings.push({ x: cx, z: cz, ux, uz, nx, nz, w, h, depth, edge: re });
  }

  // wings: their walls, and a gap in the room's wall where they open off it
  const ob = orientedBox(ring);
  const areas = [{ index: 0, name: spec.name, ring, ceilY, edges, minSide: Math.min(ob.hl, ob.hw) * 2 }];
  for (const w of spec.wings || []) {
    const wr = [];
    for (let i = 0; i < w.ring.length; i += 2) wr.push(...toW(w.ring[i], w.ring[i + 1]));
    const wc = floorY + (w.ceiling ?? 2.4);
    const wccw = signedArea(wr) > 0;
    const wedges = [];
    for (let i = 0, k = 0, n = wr.length; i < n; i += 2, k++) {
      const j = (i + 2) % n;
      const ax = wr[i], az = wr[i + 1], bx = wr[j], bz = wr[j + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const nx = wccw ? dz : -dz, nz = wccw ? -dx : dx;
      const open = (w.open || []).includes(k);
      wedges.push({ ax, az, bx, bz, len, dx, dz, nx, nz, outer: false, type: open ? 'open' : 'wall', gaps: [], k });
      if (!open) continue;
      for (const e of edges) {
        if (Math.abs(e.dx * dz - e.dz * dx) > 0.03 || Math.abs((ax - e.ax) * e.nx + (az - e.az) * e.nz) > 0.3) continue;
        const t0 = (ax - e.ax) * e.dx + (az - e.az) * e.dz, t1 = (bx - e.ax) * e.dx + (bz - e.az) * e.dz;
        e.gaps.push([Math.min(t0, t1), Math.max(t0, t1), wc]);
      }
    }
    for (const e of wedges) if (e.type !== 'open') collider.addSeg(e.ax, e.az, e.bx, e.bz, floorY - 1, wc + 0.5);
    const index = collider.addArea(wr, wc);
    const wob = orientedBox(wr);
    areas.push({ index, name: w.name || spec.name, ring: wr, ceilY: wc, edges: wedges, spec: w, minSide: Math.min(wob.hl, wob.hw) * 2 });
    for (let i = 0; i < wr.length; i += 2) {
      if (terrain.heightAt(wr[i], wr[i + 1]) > floorY - 0.02) console.warn(`[interiors] ${spec.id}: the ground rises through the floor of wing ${w.name || ''}`);
    }
  }

  // walls of other buildings inside the room or a wing, and the room's own building inside a wing
  const others = new Set();
  for (const a of areas) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) {
      x0 = Math.min(x0, a.ring[i]); x1 = Math.max(x1, a.ring[i]); z0 = Math.min(z0, a.ring[i + 1]); z1 = Math.max(z1, a.ring[i + 1]);
    }
    for (const o of data.buildings) {
      if ((o === b && a.index === 0) || o.hidden || o.bottom !== -Infinity) continue;
      if (o.maxX < x0 || o.minX > x1 || o.maxZ < z0 || o.minZ > z1) continue;
      let touched = false;
      for (const f of ringEdges(o.ring)) {
        for (const [t0, t1] of insideSpans(f, a.ring)) {
          o.portals ||= [];
          o.portals.push({ kind: 'cut', ax: f.ax + f.dx * t0, az: f.az + f.dz * t0, bx: f.ax + f.dx * t1, bz: f.az + f.dz * t1, y0: floorY - 0.03, y1: a.ceilY + 0.02, slot });
          touched = true;
        }
      }
      for (let i = 0; i < a.ring.length && !touched; i += 2) touched = Collision.insideBuilding(o, a.ring[i], a.ring[i + 1]);
      if (touched && o !== b) others.add(o);
    }
  }
  for (const o of others) {
    if (o.interior && o.interior !== collider) console.warn(`[interiors] ${spec.id}: building ${o.id} already holds another interior`);
    else collision.addInterior(collider, o);
  }

  // the room's walls, with gaps at the doors (and a lintel over each gap)
  for (const e of edges) {
    if (e.type === 'open') continue;
    const gaps = e.gaps.slice().sort((p, q) => p[0] - q[0]);
    let s = 0;
    for (const [g0, g1, head] of gaps) {
      if (g0 > s) collider.addSeg(e.ax + e.dx * s, e.az + e.dz * s, e.ax + e.dx * g0, e.az + e.dz * g0, floorY - 1, ceilY + 0.5);
      collider.addSeg(e.ax + e.dx * g0, e.az + e.dz * g0, e.ax + e.dx * g1, e.az + e.dz * g1, head, ceilY + 0.5);
      s = Math.max(s, g1);
    }
    if (s < e.len) collider.addSeg(e.ax + e.dx * s, e.az + e.dz * s, e.bx, e.bz, floorY - 1, ceilY + 0.5);
  }

  // the stretches of glass wall the room is seen through: on the facade line, floor to ceiling
  const see = [];
  for (const e of edges) {
    if (e.type !== 'shell') continue;
    for (const f of facadeEdges) {
      if (Math.abs(e.dx * f.dz - e.dz * f.dx) > 0.03 || e.dx * f.dx + e.dz * f.dz < 0) continue;
      const off = (e.ax - f.ax) * f.nx + (e.az - f.az) * f.nz;
      if (Math.abs(off) > inset + 0.15) continue;
      const ta = clamp((e.ax - f.ax) * f.dx + (e.az - f.az) * f.dz, 0, f.len);
      const tb = clamp((e.bx - f.ax) * f.dx + (e.bz - f.az) * f.dz, 0, f.len);
      if (tb - ta < 0.05) continue;
      const span = { ax: f.ax + f.dx * ta, az: f.az + f.dz * ta, bx: f.ax + f.dx * tb, bz: f.az + f.dz * tb, nx: f.nx, nz: f.nz, dx: f.dx, dz: f.dz, len: tb - ta };
      see.push(span);
      b.portals.push({ kind: 'see', ax: span.ax, az: span.az, bx: span.bx, bz: span.bz, y0: floorY, y1: ceilY, slot, full: !!spec.glazing });
    }
  }

  // furniture that stands in the way
  layFurniture(new Kit({ frame, floorY, collider, lowres }), spec);
  collision.addInterior(collider, b);

  return {
    id: spec.id,
    name: spec.name,
    slot,
    spec,
    building: b,
    frame,
    floorY,
    ceilY,
    ring,
    edges,
    areas,
    openings,
    see,
    collider,
    cut: { cx: ob.cx, cz: ob.cz, ax: ob.ax, az: ob.az, hl: ob.hl + 0.08, hw: ob.hw + 0.08, y: floorY },
    x: ob.cx,
    z: ob.cz,
    radius: Math.hypot(ob.hl, ob.hw),
    minSide: Math.min(ob.hl, ob.hw) * 2,
  };
}

/** Edges of a building outline with their outward normals. */
function ringEdges(ring) {
  const ccw = signedArea(ring) > 0;
  const out = [];
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    const ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    out.push({ ax, az, bx, bz, len, dx, dz, nx: ccw ? dz : -dz, nz: ccw ? -dx : dx });
  }
  return out;
}

/** The stretches [t0, t1] of edge f (ringEdges) that lie inside ring. */
function insideSpans(f, ring) {
  const ts = [0, f.len];
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    const ex = ring[j] - ring[i], ez = ring[j + 1] - ring[i + 1];
    const den = f.dx * ez - f.dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = ring[i] - f.ax, qz = ring[i + 1] - f.az;
    const t = (qx * ez - qz * ex) / den, u = (qx * f.dz - qz * f.dx) / den;
    if (u >= 0 && u <= 1 && t > 0 && t < f.len) ts.push(t);
  }
  ts.sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const t0 = ts[i], t1 = ts[i + 1];
    if (t1 - t0 < 0.05) continue;
    const m = (t0 + t1) / 2;
    if (!pointInRing(f.ax + f.dx * m, f.az + f.dz * m, ring)) continue;
    if (out.length && Math.abs(out[out.length - 1][1] - t0) < 1e-6) out[out.length - 1][1] = t1;
    else out.push([t0, t1]);
  }
  return out;
}

function segDistance(e, x, z) {
  const t = clamp((x - e.ax) * e.dx + (z - e.az) * e.dz, 0, e.len);
  return Math.hypot(x - e.ax - e.dx * t, z - e.az - e.dz * t);
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
