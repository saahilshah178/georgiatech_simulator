import * as THREE from 'three';
import { makeRng, pointInRing } from '../core/math.js';
import { createMaterialAtlas, materialIndex } from './facade/materials.js';
import { patchFacadeShader } from './facade/shader.js';
import { ChunkBuilder, KIND, offsetRing, signedArea, wallRuns } from './facade/mesh.js';
import { FacadeTable, STYLES, resolveBuilding, sideFacade, sideOf } from './facade/spec.js';
import { buildPitchedRoof, creaseSplits, roofProfile } from './facade/roofs.js';
import { buildFeatures } from './facade/features.js';
import { authoredFor } from './facade/authored.js';

// Every building in the map, meshed into a few big chunks drawn with one material.
//
// For each footprint: resolve its look (facade/spec.js: an archetype guessed from the map data, or
// the hand-authored spec for that building), then build walls whose windows, trim and materials are
// drawn by the facade shader, a parapet or a pitched roof, roof-top plant, and any authored features
// (porticos, towers, canopies...). 1,600 buildings come to a handful of draw calls.

const CHUNK = 260;
const _c = new THREE.Color();
/** Nudge x away from a whole number, where floor() in the shader could go either way per pixel. */
function offTie(x) {
  const fr = x - Math.floor(x);
  return fr < 0.02 || fr > 0.98 ? Math.floor(x + 0.5) + 0.02 : x;
}

/**
 * Walls for one ring. `rowFor(run)` picks the facade row. Tops follow a pitched roof where there is
 * one. `gnd(x, z)` gives the ground height at a point: walls carry it so storeys and the plinth can
 * follow a falling site (long walls are cut into pieces so it stays close to the real ground).
 */
function addWalls(cb, ring, flip, yBot, yEave, parapet, vBase, hTrue, rowFor, prof, gnd, overrides, portals = null) {
  const { runs, outward } = wallRuns(ring, flip);
  let H = hTrue;
  // authored per-wall overrides claim the run nearest their `at` point
  for (const o of overrides || []) {
    let best = null, bd = 6 * 6;
    for (const run of runs) {
      for (const e of run.edges) {
        const t = Math.max(0, Math.min(1, ((o.at[0] - e.ax) * e.dx + (o.at[1] - e.az) * e.dz) / e.len));
        const d = (o.at[0] - e.ax - e.dx * e.len * t) ** 2 + (o.at[1] - e.az - e.dz * e.len * t) ** 2;
        if (d < bd) { bd = d; best = run; }
      }
    }
    if (best) best.over = o;
  }
  const yTop = yEave + parapet;
  for (const run of runs) {
    const { row, f } = rowFor(run, 0);
    const color = new THREE.Color(f.wall); // a side or a single wall may have its own colour
    const E = run.edges;
    // the shader counts bays and storeys from these two numbers; keep them off the rounding edge so
    // every pixel of the wall arrives at the same count
    run.len = offTie(run.len / f.bay + 0.4) * f.bay - 0.4 * f.bay;
    H = offTie((hTrue - f.cornice - (f.groundH || 0)) / f.floorH + 0.5) * f.floorH - 0.5 * f.floorH + f.cornice + (f.groundH || 0);
    for (let k = 0; k < E.length; k++) {
      const e = E[k];
      // smooth the shading round a curve
      let n0x = e.nx, n0z = e.nz, n1x = e.nx, n1z = e.nz;
      if (run.curved || run.closed) {
        const p = E[k - 1] || (run.closed ? E[E.length - 1] : null), q = E[k + 1] || (run.closed ? E[0] : null);
        if (p) { n0x += p.nx; n0z += p.nz; const l = Math.hypot(n0x, n0z) || 1; n0x /= l; n0z /= l; }
        if (q) { n1x += q.nx; n1z += q.nz; const l = Math.hypot(n1x, n1z) || 1; n1x /= l; n1z /= l; }
      }
      const pieces = gnd ? Math.max(1, Math.ceil(e.len / 14)) : 1;
      // doorways cut into this wall, and stretches whose glass shows an interior behind it
      const spans = portals ? portalSpans(e, portals) : null;
      const ts = [];
      for (let s = 0; s <= pieces; s++) ts.push(s / pieces);
      if (spans) {
        for (const sp of spans) ts.push(sp.t0, sp.t1);
        ts.sort((p, q) => p - q);
      }
      let tPrev = 0;
      let gA = gnd ? gnd(e.ax, e.az) - vBase : 0;
      for (let i = 1; i < ts.length; i++) {
        const t0 = tPrev, t1 = ts[i];
        if (t1 - t0 < 1e-4) continue;
        tPrev = t1;
        const xa = e.ax + (e.bx - e.ax) * t0, za = e.az + (e.bz - e.az) * t0;
        const xb = e.ax + (e.bx - e.ax) * t1, zb = e.az + (e.bz - e.az) * t1;
        const gB = gnd ? gnd(xb, zb) - vBase : 0;
        const u0 = e.u0 + e.len * t0, u1 = e.u0 + e.len * t1;
        const na = [n0x + (n1x - n0x) * t0, n0z + (n1z - n0z) * t0], nb = [n0x + (n1x - n0x) * t1, n0z + (n1z - n0z) * t1];
        cb.gs = (gB - gA) / (u1 - u0);
        const tm = (t0 + t1) / 2;
        let cut = null, see = null;
        if (spans) {
          for (const sp of spans) {
            if (tm < sp.t0 || tm > sp.t1) continue;
            if (sp.p.kind === 'cut') cut = sp.p;
            else see = sp.p;
          }
        }
        const pr = see ? rowFor(run, see.slot + (see.full ? 4 : 0)).row : row;
        const bands = cut ? [[yBot, cut.y0], [cut.y1, yTop]] : [[yBot, yTop]];
        for (const [y0, y1] of bands) {
          if (y1 - y0 < 0.01) continue;
          const quad = (off, sgn) => {
            const ox = -na[0] * off, oz = -na[1] * off, px = -nb[0] * off, pz = -nb[1] * off;
            cb.g = gA;
            const a0 = cb.vert(xa + ox, y0, za + oz, na[0] * sgn, 0, na[1] * sgn, color, u0, y0 - vBase, KIND.FACADE, pr, run.len, H);
            const a1 = cb.vert(xa + ox, y1, za + oz, na[0] * sgn, 0, na[1] * sgn, color, u0, y1 - vBase, KIND.FACADE, pr, run.len, H);
            cb.g = gB;
            const b0 = cb.vert(xb + px, y0, zb + pz, nb[0] * sgn, 0, nb[1] * sgn, color, u1, y0 - vBase, KIND.FACADE, pr, run.len, H);
            const b1 = cb.vert(xb + px, y1, zb + pz, nb[0] * sgn, 0, nb[1] * sgn, color, u1, y1 - vBase, KIND.FACADE, pr, run.len, H);
            if (outward === sgn > 0) cb.idx.push(a0, b1, b0, a0, a1, b1);
            else cb.idx.push(a0, b0, b1, a0, b1, a1);
          };
          quad(0, 1);
          // the same wall seen from the room: mullions and frames line up, the panes open together
          if (see && !see.full) quad(0.03, -1);
        }
        gA = gB;
      }
      // under a pitched roof the wall climbs to meet it (gable ends, notched plans)
      if (prof && (prof.lines.length || prof.field)) {
        cb.g = -50;
        cb.gs = 0;
        const u0 = e.u0;
        const ts = [0, ...creaseSplits(prof, e.ax, e.az, e.bx, e.bz), 1];
        // a curved or mono-pitch roof has no creases to split at: follow it in short steps
        if (prof.field) for (let q = 1, nq = Math.ceil(e.len / 1.5); q < nq; q++) ts.splice(q, 0, q / nq);
        for (let s = 0; s < ts.length - 1; s++) {
          const xa = e.ax + (e.bx - e.ax) * ts[s], za = e.az + (e.bz - e.az) * ts[s];
          const xb = e.ax + (e.bx - e.ax) * ts[s + 1], zb = e.az + (e.bz - e.az) * ts[s + 1];
          const ra = Math.max(0, prof.rise(xa, za)), rb = Math.max(0, prof.rise(xb, zb));
          if (ra < 0.03 && rb < 0.03) continue;
          const ua = u0 + e.len * ts[s], ub = u0 + e.len * ts[s + 1];
          const i0 = cb.vert(xa, yEave, za, e.nx, 0, e.nz, color, ua, yEave - vBase, KIND.FACADE, row, run.len, H);
          const i1 = cb.vert(xb, yEave, zb, e.nx, 0, e.nz, color, ub, yEave - vBase, KIND.FACADE, row, run.len, H);
          const i2 = cb.vert(xb, yEave + rb, zb, e.nx, 0, e.nz, color, ub, yEave + rb - vBase, KIND.FACADE, row, run.len, H);
          const i3 = cb.vert(xa, yEave + ra, za, e.nx, 0, e.nz, color, ua, yEave + ra - vBase, KIND.FACADE, row, run.len, H);
          if (outward) cb.idx.push(i0, i2, i1, i0, i3, i2);
          else cb.idx.push(i0, i1, i2, i0, i2, i3);
        }
      }
    }
  }
  cb.g = 0;
  cb.gs = 0;
}

/**
 * Where portals (`b.portals`, see src/world/interiors/prepare.js) lie along one wall edge: a doorway
 * cut through it (`cut`) or a stretch of glass with a room behind it (`see`). [{t0, t1, p}] along the edge.
 */
function portalSpans(e, portals) {
  let out = null;
  for (const p of portals) {
    const da = (p.ax - e.ax) * -e.dz + (p.az - e.az) * e.dx;
    const db = (p.bx - e.ax) * -e.dz + (p.bz - e.az) * e.dx;
    if (Math.abs(da) > 0.25 || Math.abs(db) > 0.25) continue;
    const ta = ((p.ax - e.ax) * e.dx + (p.az - e.az) * e.dz) / e.len;
    const tb = ((p.bx - e.ax) * e.dx + (p.bz - e.az) * e.dz) / e.len;
    const t0 = Math.max(0, Math.min(ta, tb)), t1 = Math.min(1, Math.max(ta, tb));
    if (t1 - t0 < 1e-3) continue;
    (out ||= []).push({ t0, t1, p });
  }
  return out;
}

/** The inside face and top of a parapet: a ring inset from the wall line, standing on the roof. */
function addParapet(cb, ring, flip, yRoof, h, thick, wallColor, capColor, layer) {
  const sgnOut = flip ? thick : -thick;
  const inner = offsetRing(ring, sgnOut);
  const n = ring.length;
  const area = signedArea(ring);
  const outward = area > 0 !== flip;
  const plain = materialIndex('plain');
  const y1 = yRoof + h;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const A = [inner[j], yRoof, inner[j + 1]], B = [inner[i], yRoof, inner[i + 1]];
    const C = [inner[i], y1, inner[i + 1]], D = [inner[j], y1, inner[j + 1]];
    const oA = [ring[j], y1, ring[j + 1]], oB = [ring[i], y1, ring[i + 1]];
    if (Math.hypot(B[0] - A[0], B[2] - A[2]) < 0.05) continue;
    // inner face looks back across the roof; the coping joins it to the outer wall
    if (outward) {
      cb.face(A, B, C, D, wallColor, layer);
      cb.face(D, C, oB, oA, capColor, plain);
    } else {
      cb.face(B, A, D, C, wallColor, layer);
      cb.face(C, D, oA, oB, capColor, plain);
    }
  }
}

/** A projecting cornice: the top of the wall steps out and casts a real shadow line. */
function addCornice(cb, ring, flip, yTop, h, proj, color, layer) {
  const outer = offsetRing(ring, flip ? -proj : proj);
  const n = ring.length;
  const outward = signedArea(ring) > 0 !== flip;
  const y0 = yTop - h;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    if (Math.hypot(ring[i] - ring[j], ring[i + 1] - ring[j + 1]) < 0.05) continue;
    const iA = [ring[j], y0, ring[j + 1]], iB = [ring[i], y0, ring[i + 1]];
    const A = [outer[j], y0, outer[j + 1]], B = [outer[i], y0, outer[i + 1]];
    const C = [outer[i], yTop, outer[i + 1]], D = [outer[j], yTop, outer[j + 1]];
    const tA = [ring[j], yTop, ring[j + 1]], tB = [ring[i], yTop, ring[i + 1]];
    if (outward) {
      cb.face(B, A, D, C, color, layer); // face
      cb.face(iB, iA, A, B, color, layer); // soffit
      cb.face(C, D, tA, tB, color, layer); // top
    } else {
      cb.face(A, B, C, D, color, layer);
      cb.face(iA, iB, B, A, color, layer);
      cb.face(D, C, tB, tA, color, layer);
    }
  }
}

/** Plant on a flat roof: a penthouse on big roofs, a scatter of units and vents. */
function addRoofPlant(cb, b, yRoof, rng) {
  const ribbed = materialIndex('ribbed'), plain = materialIndex('plain');
  const inside = (x, z, hx, hz) => {
    for (const [ox, oz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz], [0, 0]]) {
      if (!pointInRing(x + ox * 1.35, z + oz * 1.35, b.ring)) return false;
      for (const h of b.holes) if (pointInRing(x + ox * 1.35, z + oz * 1.35, h)) return false;
    }
    return true;
  };
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
  if (b.area > 1100) {
    // louvred mechanical penthouse, set well back from the edge
    for (let tries = 0; tries < 6; tries++) {
      const hx = Math.min(w * 0.18, 4 + rng() * 6), hz = Math.min(d * 0.18, 3 + rng() * 5);
      const x = b.minX + w * (0.3 + 0.4 * rng()), z = b.minZ + d * (0.3 + 0.4 * rng());
      if (!inside(x, z, hx + 1.5, hz + 1.5)) continue;
      _c.set('#9a9c9b').multiplyScalar(0.85 + rng() * 0.25);
      cb.box(x, yRoof, z, hx * 2, 2.6 + rng() * 1.4, hz * 2, _c.clone(), ribbed);
      break;
    }
  }
  const count = Math.min(7, 1 + Math.floor(b.area / 650));
  for (let i = 0; i < count; i++) {
    const x = b.minX + w * (0.15 + 0.7 * rng()), z = b.minZ + d * (0.15 + 0.7 * rng());
    const hx = 0.7 + rng() * 1.6, hz = 0.6 + rng() * 1.3;
    if (!inside(x, z, hx, hz)) continue;
    _c.set('#a9aaa8').multiplyScalar(0.8 + rng() * 0.3);
    const col = _c.clone();
    if (rng() < 0.25) {
      // exhaust stack / vent
      cb.cyl(x, yRoof, z, 0.25 + rng() * 0.2, 0.9 + rng() * 1.2, col, plain, 'cyl8');
    } else {
      cb.box(x, yRoof, z, hx * 2, 0.9 + rng() * 1.3, hz * 2, col, rng() < 0.5 ? ribbed : plain);
    }
  }
}

/**
 * Build all building meshes.
 * `terrain` lets walls follow the ground (storeys below the floor line on falling sites) and puts
 * doors at grade; `collision` gets the planters that stand at main entrances.
 * @returns {{group: THREE.Group, material: THREE.Material, uniforms: object, doorLights: Float32Array}}
 */
export function createBuildings(data, { lowres = false, anisotropy = 8, terrain = null, collision = null } = {}) {
  const atlas = createMaterialAtlas({ size: lowres ? 256 : 512, anisotropy });
  const table = new FacadeTable();
  const uniforms = {
    uNight: { value: 0 },
    uTime: { value: 0 },
    uMatTex: { value: atlas.texture },
    uMatScale: { value: atlas.scales },
    uFacadeTex: { value: null },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => patchFacadeShader(shader, uniforms);

  const chunks = new Map();
  const getChunk = (x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let cb = chunks.get(key);
    if (!cb) chunks.set(key, (cb = new ChunkBuilder()));
    return cb;
  };
  const plain = materialIndex('plain');
  // x, y, z, radius of the pool each door light throws on the ground (world/nightlights.js)
  const lights = [];

  for (const b of data.buildings) {
    if (b.hidden) continue;
    const f = resolveBuilding(b, authoredFor(b));
    b.look = f;
    b.wallColor = f.wall;
    const cb = getChunk(b.x, b.z);
    const rng = makeRng((b.id & 0x7fffffff) ^ 0x2545);
    const wallColor = new THREE.Color(f.wall);
    const trimColor = new THREE.Color(f.trim);
    const roofColor = new THREE.Color(f.roof.color);
    const floating = b.bottom !== -Infinity;
    const yFloor = floating ? b.bottom : b.ground;
    const yBot = floating ? b.bottom : b.groundMin - 1.5;
    const yEave = b.top;
    const H = Math.max(0.5, yEave - yFloor);
    // anything hanging in the air (bridges, canopies' edges) has no plinth or shopfront
    const fb = floating ? { ...f, baseH: 0, ground: 'same', groundH: 0 } : f;
    const tiny = b.area < 45 || H < 2.6;
    const prof = tiny ? null : roofProfile(b, f.roof);
    const parapet = prof || tiny || floating ? 0 : Math.min(f.parapet, 1.6);
    const rowCache = new Map();
    // `slot`: the interior whose room shows through this wall's glass (0 = none)
    const rowFor = (run, slot) => {
      const side = run.curved || run.closed ? '*' : sideOf(run.nx, run.nz);
      if (run.over) {
        const { at, style, ...o } = run.over;
        const sf = { ...(side === '*' ? fb : sideFacade(fb, side)), ...(style && STYLES[style] ? STYLES[style] : {}), ...o };
        return { row: table.row({ ...sf, parapet, interiorSlot: slot }), f: sf };
      }
      let r = rowCache.get(side + slot);
      if (r === undefined) {
        const sf = side === '*' ? fb : sideFacade(fb, side);
        r = { row: table.row({ ...sf, parapet, interiorSlot: slot }), f: sf };
        rowCache.set(side + slot, r);
      }
      return r;
    };
    // where the ground is along each wall; anything floating has none under it
    const gnd = floating ? null : terrain ? (x, z) => terrain.heightAt(x, z) : () => b.groundMin;
    addWalls(cb, b.ring, false, yBot, yEave, parapet, yFloor, H, rowFor, prof, gnd, f.walls, b.portals);
    for (const h of b.holes) addWalls(cb, h, true, yBot, yEave, parapet, yFloor, H, rowFor, prof, gnd, f.walls);
    if (floating) cb.cap(b.ring, b.holes, yBot, wallColor.clone().multiplyScalar(0.7), plain, false, KIND.SOLID);

    if (prof) {
      buildPitchedRoof(cb, b, prof, { ...f.roof, trim: f.trim }, yEave);
      b.roofFn = prof.rise;
      b.roofApex = prof.apex;
    } else {
      const roofLayer = materialIndex(f.roof.mat);
      cb.cap(b.ring, b.holes, yEave, roofColor, roofLayer, true, KIND.ROOF, f.roof.deck ? 1 : 0);
      if (parapet > 0.2 && !tiny) {
        const inner = wallColor.clone().multiplyScalar(0.82);
        const wallLayer = materialIndex(f.mat === 'panel' ? 'plain' : f.mat);
        addParapet(cb, b.ring, false, yEave, parapet, 0.3, inner, trimColor, wallLayer);
        for (const h of b.holes) addParapet(cb, h, true, yEave, parapet, 0.3, inner, trimColor, wallLayer);
      }
      if (b.area > 420 && !floating && !f.roof.deck && f.style !== 'canopy' && f.roofPlant !== false) addRoofPlant(cb, b, yEave, rng);
    }
    // a cornice that really projects, where the style has a proper one
    const proj = f.corniceProj ?? (f.cornice >= 0.6 && !floating ? 0.3 : 0);
    if (proj > 0.05 && !tiny) {
      addCornice(cb, b.ring, false, yEave, Math.min(f.cornice, 1.2) * 0.55, proj, trimColor, materialIndex(f.trimMat));
    }
    buildFeatures(cb, b, f, { yFloor, yEave, H, prof, table, rng, terrain: floating ? null : terrain, collision, lowres, lights });
  }

  uniforms.uFacadeTex.value = table.texture();
  const group = new THREE.Group();
  group.name = 'buildings';
  for (const cb of chunks.values()) {
    const mesh = cb.build(material);
    if (mesh) group.add(mesh);
  }
  return { group, material, uniforms, facades: table.rows.length, doorLights: new Float32Array(lights) };
}
