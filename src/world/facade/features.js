import * as THREE from 'three';
import { makeRng } from '../../core/math.js';
import { KIND, offsetRing, orientedBox, signedArea, wallRuns } from './mesh.js';
import { materialIndex } from './materials.js';
import { FACADE_DEFAULTS, STYLES, sideOf } from './spec.js';
import { FONT } from '../landmarks/kit.js';

// Authored extras that give a building its silhouette and its front door: porticos, canopies,
// entrances, colonnades, towers, fins, chimneys, roof screens... Each is a few boxes and cylinders in
// the same chunk mesh as the walls. docs/BUILDINGS.md describes every type and its fields.
//
// Placement: `at: [x, z]` (world metres) snaps to the nearest wall and faces out from it; or
// `side: 'N'|'E'|'S'|'W'` + `t` (0..1 along the longest wall on that side, default centre).
// `face` (compass degrees the feature looks toward) overrides the facing; `y` is height above the
// building's floor line unless a type says otherwise.

const _c = new THREE.Color();
const col = (hex) => new THREE.Color(hex);
const D2R = Math.PI / 180;

/** Nearest point on the outer ring to (x, z), with that wall's outward normal. */
function snapToWall(b, x, z) {
  const ring = b.ring;
  const n = ring.length;
  const out = signedArea(ring) > 0 ? 1 : -1;
  let best = null;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1];
    const dx = ring[i] - ax, dz = ring[i + 1] - az;
    const l2 = dx * dx + dz * dz;
    if (l2 < 0.01) continue;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t, qz = az + dz * t;
    const d = (x - qx) ** 2 + (z - qz) ** 2;
    if (!best || d < best.d) {
      const l = Math.sqrt(l2);
      best = { d, x: qx, z: qz, nx: (dz / l) * out, nz: (-dx / l) * out, len: l };
    }
  }
  return best;
}

/** The longest straight wall facing a compass side; point at fraction t along it. */
function wallOnSide(b, side, t = 0.5) {
  const ring = b.ring;
  const n = ring.length;
  const out = signedArea(ring) > 0 ? 1 : -1;
  let best = null;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1];
    const dx = ring[i] - ax, dz = ring[i + 1] - az;
    const l = Math.hypot(dx, dz);
    if (l < 0.5) continue;
    const nx = (dz / l) * out, nz = (-dx / l) * out;
    if (sideOf(nx, nz) !== side) continue;
    // prefer long walls that sit on the outside of the plan on that side
    const mx = ax + dx * 0.5, mz = az + dz * 0.5;
    const reach = mx * nx + mz * nz;
    const score = l + reach * 0.15;
    if (!best || score > best.score) {
      // run the fraction left-to-right as seen from outside (west->east on N/S walls, north->south on E/W)
      const fwd = side === 'N' || side === 'S' ? dx > 0 : dz > 0;
      const tt = fwd ? t : 1 - t;
      best = { score, x: ax + dx * tt, z: az + dz * tt, nx, nz, len: l };
    }
  }
  return best;
}

/** Where a feature stands: a point on the wall, its outward normal (nx, nz), tangent (tx, tz) and yaw. */
export function anchor(b, ft) {
  let a = null;
  if (ft.at) a = snapToWall(b, ft.at[0], ft.at[1]);
  else if (ft.side) a = wallOnSide(b, ft.side, ft.t ?? 0.5);
  if (!a) {
    const s = ft.side || 'S';
    const nx = s === 'E' ? 1 : s === 'W' ? -1 : 0, nz = s === 'S' ? 1 : s === 'N' ? -1 : 0;
    a = { x: b.x + nx * (b.maxX - b.minX) / 2, z: b.z + nz * (b.maxZ - b.minZ) / 2, nx, nz, len: 10 };
  }
  if (ft.face !== undefined) {
    a.nx = Math.sin(ft.face * D2R);
    a.nz = -Math.cos(ft.face * D2R);
  }
  if (ft.free && ft.at) { a.x = ft.at[0]; a.z = ft.at[1]; }
  a.tx = -a.nz;
  a.tz = a.nx;
  a.yaw = Math.atan2(a.nx, a.nz);
  return a;
}

export function buildFeatures(cb, b, f, ctx) {
  const list = withDoors(b, f, b.extraFeatures ? [...(f.features || []), ...b.extraFeatures] : f.features || []).map((ft) => openDoor(b, ft, ctx));
  for (const ft of list) {
    const fn = TYPES[ft.type];
    if (!fn) {
      console.warn(`[buildings] unknown feature type "${ft.type}" on ${b.name}`);
      continue;
    }
    try {
      cb.gate = 0;
      fn(cb, b, f, ft, ctx);
    } catch (err) {
      console.warn(`[buildings] feature ${ft.type} on ${b.name} failed`, err);
    }
  }
  cb.gate = 0;
  if (f.roofScreen && !ctx.prof) screen(cb, b, f, f.roofScreen, ctx);
  nameplate(cb, b, f, list, ctx);
}

/**
 * A door that leads into a walkable interior (src/world/interiors/prepare.js puts `b.doorways` on
 * the building): its sill moves to the interior's floor (`lift`, metres) and its glass is drawn
 * gated by the interior's slot, so it stands open while the room is shown.
 */
function openDoor(b, ft, ctx) {
  if (!b.doorways || (ft.type !== 'entrance' && ft.type !== 'door')) return ft;
  const a = anchor(b, ft);
  const dw = b.doorways.find((d) => Math.hypot(d.x - a.x, d.z - a.z) < 1.5);
  if (!dw) return ft;
  dw.matched = true;
  if (ft.type === 'door') return { ...ft, y: dw.floorY - ctx.yFloor, gate: dw.slot };
  return { ...ft, lift: dw.floorY - ctx.yFloor - (ft.y ?? 0), gate: dw.slot };
}

// Georgia Tech's own ground: names over doors and banner posts belong here, not in Midtown.
const CAMPUS = { minX: -1080, maxX: 780, minZ: -700, maxZ: 580 };

// Which footprint carries each building name over its door: the first one meshed keeps it.
const NAMED = new Map();

// A named campus building wears its name over its front door, unless the spec letters it itself
// (`sign`) or opts out (`nameplate: false`).
function nameplate(cb, b, f, list, ctx) {
  const name = b.name || b.partOf?.name;
  if (!name || f.nameplate === false) return;
  if (b.x < CAMPUS.minX || b.x > CAMPUS.maxX || b.z < CAMPUS.minZ || b.z > CAMPUS.maxZ) return;
  if (list.some((ft) => ft.type === 'sign')) return NAMED.set(name, NAMED.get(name) ?? b.id);
  const door = list.find((ft) => ft.type === 'entrance' && !ft.y) || list.find((ft) => ft.type === 'canopy' && (ft.y ?? 3.2) < 6)
    || list.find((ft) => ft.type === 'door' && ft.kind === 'main' && ft.letters !== false);
  if (!door) return;
  const owner = NAMED.get(name);
  if (owner !== undefined && owner !== b.id) return;
  const text = (typeof f.nameplate === 'string' ? f.nameplate : name).replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*[|;@]\s*/)[0].toUpperCase().replace(/[^A-Z0-9&.' /+-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < 3) return;
  const a = anchor(b, door);
  const units = text.length * 5.6 - 1.6;
  // a placed door has a name board out by the walk as well, so only a short name goes up over it
  if (door.auto && text.length > 16) return;
  const size = Math.min(0.62, (Math.min(a.len * 0.9, 22) / units) * 6);
  if (size < 0.34) return;
  NAMED.set(name, b.id);
  const y = door.type === 'canopy'
    ? (door.y ?? 3.2) + (door.th ?? 0.28) + 0.35
    : door.type === 'door' ? doorHead(b, f, door, ctx) - ctx.yFloor + 0.4
      : (door.h ?? 2.7) + (door.canopy ? 1.05 : 0.5) + (door.lift || 0);
  const c = _c.set(f.wall || '#888888');
  const glassy = f.style === 'curtain';
  const dark = glassy || c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.3;
  // letters straight on glass vanish in the reflections, so a glass front gets a dark fascia behind them
  sign(cb, b, f, { at: door.at, side: door.side, t: door.t, face: door.face, free: door.free, text, y, size, th: Math.max(0.08, size * 0.17), d: 0.14, color: dark ? '#f1eee6' : '#26292c', board: glassy ? '#1d2023' : null, pad: size * 0.45 }, ctx);
}

const TYPES = { portico, canopy, entrance, door, colonnade, tower, box, cylinder, dome, fins, chimney, steps, awning, gablet, spire, bands, ledge, bay, louvres, portal, panel, patch, trellis, lattice, ribs, sign };

// ---- classical portico: steps, a row of columns, entablature, optional pediment
function portico(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 12, d = ft.d ?? 3.5, h = ft.h ?? 7;
  const n = Math.max(2, ft.columns ?? 4);
  const r = ft.colR ?? Math.max(0.28, h * 0.045);
  const c = col(ft.color || f.trim);
  const stone = materialIndex(ft.mat || 'plain');
  const y0 = yFloor + (ft.y ?? 0);
  const cx = a.x + a.nx * d * 0.5, cz = a.z + a.nz * d * 0.5;
  // stylobate and steps down to the ground
  const drop = Math.max(0.6, yFloor - b.groundMin + 0.4);
  cb.box(cx, y0 - drop, cz, w + 0.6, drop, d + 0.4, c.clone().multiplyScalar(0.92), materialIndex('stone'), a.yaw);
  const nSteps = ft.steps ?? Math.min(6, Math.max(2, Math.round((yFloor - b.groundMin) / 0.17)));
  for (let i = 0; i < nSteps; i++) {
    const out = d + 0.2 + (i + 1) * 0.32;
    cb.box(a.x + a.nx * out, y0 - drop, a.z + a.nz * out, w + 0.6 - 0.0, drop - (i + 1) * 0.16, 0.34, c.clone().multiplyScalar(0.86), materialIndex('stone'), a.yaw);
  }
  // columns along the front edge
  const fx = a.x + a.nx * (d - r - 0.15), fz = a.z + a.nz * (d - r - 0.15);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (w - 2 * r - 0.3);
    const x = fx + a.tx * t, z = fz + a.tz * t;
    if (ft.square) cb.box(x, y0, z, r * 2, h, r * 2, c, stone, a.yaw);
    else {
      cb.cyl(x, y0 + 0.25, z, r, h - 0.5, c, stone);
      cb.box(x, y0, z, r * 2.7, 0.25, r * 2.7, c, stone, a.yaw);
      cb.box(x, y0 + h - 0.25, z, r * 2.7, 0.25, r * 2.7, c, stone, a.yaw);
    }
  }
  // entablature and roof slab
  const eh = ft.entab ?? Math.max(0.6, h * 0.12);
  cb.box(cx, y0 + h, cz, w, eh, d, c, stone, a.yaw);
  if (ft.pediment) {
    const rise = typeof ft.pediment === 'number' ? ft.pediment : w * 0.16;
    prismGable(cb, cx, y0 + h + eh, cz, w + 0.4, d + 0.2, rise, a, c, col(ft.roofColor || f.roof.color || '#555'), stone);
  } else {
    cb.box(cx, y0 + h + eh, cz, w + 0.5, 0.18, d + 0.3, c.clone().multiplyScalar(0.9), stone, a.yaw);
  }
}

/** A triangular-section roof block: gable faces along the tangent ends... i.e. ridge runs out from the wall. */
function prismGable(cb, cx, y, cz, w, d, rise, a, wallC, roofC, layer) {
  const hx = w / 2, hd = d / 2;
  const P = (s, u, v) => [cx + a.tx * s + a.nx * u, y + v, cz + a.tz * s + a.nz * u];
  // front and back triangles
  for (const u of [hd, -hd]) {
    const A = P(-hx, u, 0), B = P(hx, u, 0), C = P(0, u, rise);
    const nx = a.nx * Math.sign(u), nz = a.nz * Math.sign(u);
    const i0 = cb.vert(A[0], A[1], A[2], nx, 0, nz, wallC, 0, 0, KIND.SOLID, layer, 0, 0);
    const i1 = cb.vert(B[0], B[1], B[2], nx, 0, nz, wallC, 0, 0, KIND.SOLID, layer, 0, 0);
    const i2 = cb.vert(C[0], C[1], C[2], nx, 0, nz, wallC, 0, 0, KIND.SOLID, layer, 0, 0);
    cb.idx.push(i0, i1, i2, i0, i2, i1);
  }
  const shingle = materialIndex('shingle');
  cb.face(P(-hx, hd, 0), P(0, hd, rise), P(0, -hd, rise), P(-hx, -hd, 0), roofC, shingle, KIND.ROOF);
  cb.face(P(0, hd, rise), P(hx, hd, 0), P(hx, -hd, 0), P(0, -hd, rise), roofC, shingle, KIND.ROOF);
  cb.face(P(-hx, -hd, 0), P(0, -hd, rise), P(0, hd, rise), P(-hx, hd, 0), roofC, shingle, KIND.ROOF);
  cb.face(P(0, -hd, rise), P(hx, -hd, 0), P(hx, hd, 0), P(0, hd, rise), roofC, shingle, KIND.ROOF);
}

// ---- flat canopy over a door, optionally on posts
function canopy(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 6, d = ft.d ?? 2.5, th = ft.th ?? 0.28;
  const y = yFloor + (ft.y ?? 3.2);
  const c = col(ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  const cx = a.x + a.nx * d * 0.5, cz = a.z + a.nz * d * 0.5;
  cb.box(cx, y, cz, w, th, d, c, layer, a.yaw);
  if (ft.glass) cb.box(cx, y + th, cz, w - 0.3, 0.05, d - 0.3, col('#6f8794'), 0, a.yaw, KIND.GLASS, 0);
  const posts = ft.posts === true ? Math.max(2, Math.round(w / 5) + 1) : ft.posts || 0;
  for (let i = 0; i < posts; i++) {
    const t = posts === 1 ? 0 : (i / (posts - 1) - 0.5) * (w - 0.5);
    const x = a.x + a.nx * (d - 0.25) + a.tx * t, z = a.z + a.nz * (d - 0.25) + a.tz * t;
    const y0 = Math.min(yFloor, b.groundMin) - 0.3;
    cb.box(x, y0, z, ft.postW ?? 0.22, y - y0, ft.postW ?? 0.22, col(ft.postColor || ft.color || f.trim), layer, a.yaw);
  }
}

// ---- glazed entrance set in a frame
function entrance(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 3.6, h = ft.h ?? 2.7;
  const lift = ft.lift || 0;
  const y0 = yFloor + (ft.y ?? 0) + lift;
  const frame = col(ft.frame || '#2b2f34');
  const plain = materialIndex('plain');
  const ox = a.x + a.nx * 0.08, oz = a.z + a.nz * 0.08;
  // the glass, its stiles and transom: gated when the door leads into an interior (it stands open)
  cb.gate = ft.gate || 0;
  cb.box(ox, y0, oz, w, h, 0.06, col(ft.glass || '#2a3a45'), 0, a.yaw, KIND.GLASS, 1);
  const leaves = Math.max(2, Math.round(w / 1.0));
  for (let i = 1; i < leaves; i++) {
    const t = (i / leaves - 0.5) * w;
    cb.box(ox + a.tx * t, y0, oz + a.tz * t, 0.07, h, 0.12, frame, plain, a.yaw);
  }
  cb.box(ox, y0 + 2.15, oz, w, 0.07, 0.12, frame, plain, a.yaw);
  cb.gate = 0;
  // frame and head
  cb.box(ox, y0 + h, oz, w + 0.3, 0.16, 0.22, frame, plain, a.yaw);
  for (const s of [-1, 1]) cb.box(ox + a.tx * s * (w / 2 + 0.07), y0, oz + a.tz * s * (w / 2 + 0.07), 0.14, h, 0.22, frame, plain, a.yaw);
  if (ft.surround) {
    const sc = col(ft.surround === true ? f.trim : ft.surround);
    const sw = ft.surroundW ?? 0.5;
    const stone = materialIndex('stone');
    cb.box(ox, y0 + h + 0.16, oz, w + 2 * sw + 0.3, sw, 0.3, sc, stone, a.yaw);
    for (const s of [-1, 1]) cb.box(ox + a.tx * s * (w / 2 + 0.14 + sw / 2), y0, oz + a.tz * s * (w / 2 + 0.14 + sw / 2), sw, h + 0.16, 0.3, sc, stone, a.yaw);
  }
  if (ft.canopy) canopy(cb, b, f, { at: ft.at, side: ft.side, t: ft.t, face: ft.face, w: w + 1.6, d: 2.2, y: h + 0.35, ...(ft.canopy === true ? {} : ft.canopy) }, { yFloor: yFloor + lift });
}

// ---- a door at grade: glazed or solid leaves, and what stands round it (stoop, canopy or surround,
// lights, planters, a bench). Placed by src/world/doors.js from the map, or authored like any feature.
const DOOR_PAINT = ['#7a2e2a', '#1f3a52', '#2f4a3a', '#26292c', '#ece7db', '#8a5a2b', '#5b2333', '#3b4f58'];
const DOOR_SIZE = {
  house: { main: [1.0, 2.1], side: [1.0, 2.1], back: [0.9, 2.05] },
  classic: { main: [2.2, 2.6], side: [1.2, 2.3], back: [1.0, 2.1] },
  glass: { main: [3.6, 2.8], side: [1.9, 2.5], back: [1.0, 2.1] },
  modern: { main: [3.0, 2.6], side: [1.8, 2.4], back: [1.0, 2.1] },
  service: { main: [1.8, 2.2], side: [1.0, 2.1], back: [1.0, 2.1] },
};
const LAMP = col('#ffd9a0');

/** Which kind of door suits a building's style. */
function doorFamily(f) {
  const s = f.style;
  if (s === 'house') return 'house';
  if (s === 'greek' || s === 'collegiate' || s === 'civic' || s === 'church') return 'classic';
  if (s === 'curtain') return 'glass';
  if (s === 'blank' || s === 'deck' || s === 'canopy') return 'service';
  return 'modern';
}

function doorSize(f, ft) {
  const [w, h] = DOOR_SIZE[ft.family || doorFamily(f)][ft.kind || 'main'];
  return [ft.w ?? w, ft.h ?? h];
}

/** Threshold height: the ground just outside, kept between the wall's foot and its eaves. */
function doorSill(b, ft, a, ctx, h) {
  if (ft.y !== undefined) return ctx.yFloor + ft.y;
  const g = ctx.terrain ? ctx.terrain.heightAt(a.x + a.nx * 0.6, a.z + a.nz * 0.6) : ctx.yFloor;
  return Math.max(b.groundMin - 1.2, Math.min(g + 0.03, ctx.yEave - h - 0.25));
}

/** What a door wears over its head: nothing, a stone hood, a porch roof or a canopy. */
function doorCrown(f, ft, fam, kind, rng) {
  const main = kind === 'main';
  if (fam === 'classic') return main ? 'hood' : 'lintel';
  if (fam === 'house') return main || rng() < 0.6 ? 'porch' : '';
  if (fam !== 'service' && kind !== 'back' && ft.canopy !== false && (main || rng() < 0.65)) return 'canopy';
  return '';
}

const doorRng = (a) => makeRng((Math.round(a.x * 7) * 73856093) ^ (Math.round(a.z * 7) * 19349663));
const CROWN_H = { hood: 0.66, lintel: 0.3, porch: 0.32, canopy: 0.5, '': 0 };

/** Height of the top of a door and whatever crowns it (for the lettering that goes above). */
function doorHead(b, f, ft, ctx) {
  const a = anchor(b, ft);
  const fam = ft.family || doorFamily(f), kind = ft.kind || 'main';
  let [, h] = doorSize(f, ft);
  h = Math.min(h, Math.max(1.95, ctx.yEave - b.groundMin - 0.3));
  return doorSill(b, ft, a, ctx, h) + h + 0.12 + CROWN_H[doorCrown(f, ft, fam, kind, doorRng(a))];
}

/**
 * The doors src/world/doors.js gave this building, as features, after the authored ones. One that
 * sits where an authored entrance already is, or that will not fit its wall, is left out.
 */
function withDoors(b, f, list) {
  if (!b.doors || !b.doors.length || f.doors === false) return list;
  const taken = [];
  for (const ft of list) {
    if (ft.type !== 'entrance' && ft.type !== 'portico' && ft.type !== 'portal' && ft.type !== 'door' && ft.type !== 'colonnade' && !(ft.type === 'canopy' && (ft.y ?? 3.2) < 6)) continue;
    const a = anchor(b, ft);
    taken.push(a.x, a.z, Math.max(4.5, (ft.w ?? 4) * 0.5 + 2.5));
  }
  const out = list.slice();
  const fam = doorFamily(f);
  for (const d of b.doors) {
    let hit = false;
    for (let i = 0; i < taken.length; i += 3) if (Math.hypot(d.x - taken[i], d.z - taken[i + 1]) < taken[i + 2]) hit = true;
    if (hit) continue;
    const kind = d.kind === 1 ? 'main' : d.kind === 2 ? 'back' : 'side';
    let [w, h] = DOOR_SIZE[fam][kind];
    // keep the opening clear of the wall's ends: slide it along a wall that has room, else narrow it
    const room = d.left + d.right;
    if (room < 1.3) continue;
    if (w > room - 0.5) w = room - 0.5;
    const need = w / 2 + 0.3;
    const slide = d.left < need ? need - d.left : d.right < need ? d.right - need : 0;
    const left = d.left + slide, right = d.right - slide;
    // room either side as the feature sees it: [toward -tangent, toward +tangent]
    const fwd = d.ux * -d.nz + d.uz * d.nx > 0;
    out.push({
      type: 'door', kind, family: fam, w, h, auto: true,
      at: [d.x + d.ux * slide, d.z + d.uz * slide],
      face: Math.atan2(d.nx, -d.nz) / D2R, free: true,
      room: fwd ? [left, right] : [right, left],
    });
  }
  return out;
}

// Doors are on a thousand buildings, so they are drawn with only the faces that can be seen:
// `sides` picks them from f(ront) k(back) l r t(op) b(ottom). A zero depth with 'f' is a flat panel.
function shell(cb, a, s, u, y, sx, sy, sz, c, layer, sides = 'flrt', surf = KIND.SOLID, sa = 0) {
  const P = (i, j, k) => [a.x + a.tx * (s + (i * sx) / 2) + a.nx * (u + (k * sz) / 2), y + (j > 0 ? sy : 0), a.z + a.tz * (s + (i * sx) / 2) + a.nz * (u + (k * sz) / 2)];
  const quad = (p, q, r, t, ox, oy, oz) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
    const vx = t[0] - p[0], vy = t[1] - p[1], vz = t[2] - p[2];
    const out = (uy * vz - uz * vy) * ox + (uz * vx - ux * vz) * oy + (ux * vy - uy * vx) * oz;
    if (out >= 0) cb.face(p, q, r, t, c, layer, surf, sa);
    else cb.face(p, t, r, q, c, layer, surf, sa);
  };
  for (const side of sides) {
    if (side === 'f') quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), a.nx, 0, a.nz);
    else if (side === 'k') quad(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), -a.nx, 0, -a.nz);
    else if (side === 'l') quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), -a.tx, 0, -a.tz);
    else if (side === 'r') quad(P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1), a.tx, 0, a.tz);
    else if (side === 't') quad(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), 0, 1, 0);
    else if (side === 'b') quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), 0, -1, 0);
  }
}

/** A six-sided tub with a lid (a clipped shrub, a bin). */
function tub(cb, x, y0, z, r, h, c, layer) {
  const ring = [];
  for (let i = 0; i < 6; i++) ring.push([x + Math.cos((i * Math.PI) / 3) * r, z + Math.sin((i * Math.PI) / 3) * r]);
  for (let i = 0; i < 6; i++) {
    const p = ring[i], q = ring[(i + 1) % 6];
    cb.face([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y0 + h, p[1]], [q[0], y0 + h, q[1]], c, layer);
  }
  const top = (i) => [ring[i][0], y0 + h, ring[i][1]];
  cb.face(top(3), top(2), top(1), top(0), c, layer);
  cb.face(top(0), top(5), top(4), top(3), c, layer);
}

function door(cb, b, f, ft, ctx) {
  const a = anchor(b, ft);
  const kind = ft.kind || 'main';
  const fam = ft.family || doorFamily(f);
  let [w, h] = doorSize(f, ft);
  if (ctx.yEave - b.groundMin < 2.3) return;
  h = Math.min(h, Math.max(1.95, ctx.yEave - b.groundMin - 0.3));
  const y0 = doorSill(b, ft, a, ctx, h);
  const plain = materialIndex('plain');
  const rng = doorRng(a);
  const main = kind === 'main';
  const crown = doorCrown(f, ft, fam, kind, rng);
  const solid = kind === 'back' || fam === 'house' || fam === 'service' || (fam === 'classic' && !main);
  const at = (s, u) => [a.x + a.tx * s + a.nx * u, a.z + a.tz * s + a.nz * u];
  const box = (s, u, y, sx, sy, sz, c, sides, layer = plain, surf = KIND.SOLID, sa = 0) => shell(cb, a, s, u, y, sx, sy, sz, c, layer, sides, surf, sa);
  const flat = (s, u, y, sx, sy, c, surf = KIND.SOLID, sa = 0) => shell(cb, a, s, u, y, sx, sy, 0, c, surf === KIND.GLASS ? 0 : plain, 'f', surf, sa);
  const frame = col(ft.frame || (fam === 'house' ? '#efece4' : fam === 'classic' ? f.trim : fam === 'service' ? '#5d6166' : f.frame || '#2b2f34'));

  // ---- casing, then the leaves as panels on it
  const cw = 0.12;
  // casing and leaves vanish while the interior this door leads into is shown
  cb.gate = ft.gate || 0;
  box(0, 0.07, y0, w + 2 * cw, h + cw, 0.14, frame, 'flrt');
  if (solid) {
    const paint = col(ft.color || (fam === 'house' ? DOOR_PAINT[(rng() * DOOR_PAINT.length) | 0] : fam === 'classic' ? '#3b2a20' : '#6b7075'));
    flat(0, 0.16, y0, w, h, paint);
    const leaves = w > 1.5 ? 2 : 1;
    const lw = w / leaves;
    const shade = paint.clone().multiplyScalar(0.8);
    for (let i = 0; i < leaves; i++) {
      const s = (i + 0.5) * lw - w / 2;
      if (fam !== 'service') {
        flat(s, 0.18, y0 + 0.22, lw - 0.3, h * 0.33, shade);
        flat(s, 0.18, y0 + 0.36 + h * 0.33, lw - 0.3, h * 0.42, shade);
      }
      flat(s + (leaves === 2 ? (i ? -1 : 1) : 1) * (lw / 2 - 0.12), 0.2, y0 + 0.98, 0.06, 0.16, col('#c9b27a'));
    }
    if (leaves === 2) flat(0, 0.18, y0, 0.035, h, paint.clone().multiplyScalar(0.55));
  } else {
    flat(0, 0.16, y0 + 0.14, w, h - 0.14, col(ft.glass || '#2a3a45'), KIND.GLASS, 1);
    const leaves = Math.max(1, Math.round(w / 0.95));
    for (let i = 1; i < leaves; i++) flat((i / leaves - 0.5) * w, 0.18, y0, 0.07, h, frame);
    if (h > 2.45) flat(0, 0.18, y0 + 2.12, w, 0.07, frame);
    flat(0, 0.18, y0, w, 0.16, frame);
    flat(0, 0.2, y0 + 0.98, w - 0.24, 0.05, col('#b9bcc0'));
  }
  cb.gate = 0;

  // ---- what frames it: a stone surround, a canopy, a porch
  let top = y0 + h + cw;
  let lit = false;
  if (crown === 'hood' || crown === 'lintel') {
    const sc = col(ft.surround && ft.surround !== true ? ft.surround : f.trim);
    const stone = materialIndex('stone');
    if (crown === 'hood') {
      const sw = 0.42;
      for (const s of [-1, 1]) box(s * (w / 2 + cw + sw / 2), 0.15, y0, sw, h + cw, 0.3, sc, 'flr', stone);
      box(0, 0.15, top, w + 2 * (cw + sw), 0.46, 0.3, sc, 'flr', stone);
      box(0, 0.31, top + 0.46, w + 2 * (cw + sw) + 0.5, 0.2, 0.62, sc, 'flrtb', stone);
      top += 0.66;
    } else {
      box(0, 0.1, top, w + 0.5, 0.3, 0.2, sc, 'flrtb', stone);
      top += 0.3;
    }
  } else if (crown === 'porch') {
    // a little porch roof on two posts
    const pd = 1.3, pw = w + 1.5;
    box(0, pd / 2, top + 0.12, pw, 0.14, pd, col('#e9e6de'), 'flrb');
    box(0, pd / 2, top + 0.26, pw + 0.2, 0.06, pd + 0.15, col(f.roof?.color || '#55504c'), 'flrt');
    for (const s of [-1, 1]) box(s * (pw / 2 - 0.12), pd - 0.12, y0, 0.11, top + 0.12 - y0, 0.11, col('#efece4'), 'fklr');
    box(0, pd * 0.5, top + 0.11, 0.5, 0, 0.3, LAMP, 'b', plain, KIND.GLOW, 0.8);
    lit = true;
  } else if (crown === 'canopy') {
    const glassy = fam === 'glass';
    const d = main ? (glassy ? 2.6 : 2.2) : 1.15;
    const cwid = w + (main ? 1.8 : 0.7);
    const th = glassy ? 0.12 : main ? 0.24 : 0.16;
    const cy = top + 0.22;
    box(0, d / 2, cy, cwid, th, d, col(ft.canopyColor || (glassy ? '#2b2f34' : f.trim)), 'flrtb');
    if (glassy) box(0, d / 2, cy + th + 0.02, cwid - 0.3, 0, d - 0.3, col('#6f8794'), 't', 0, KIND.GLASS, 0);
    // downlight under it
    box(0, d * 0.55, cy - 0.015, Math.min(cwid * 0.5, 2.4), 0, 0.22, LAMP, 'b', plain, KIND.GLOW, 0.9);
    lit = true;
    top = cy + th;
  }
  // lights: lanterns either side of a main door, one over any other
  if (!lit) {
    if (main && fam !== 'house') for (const s of [-1, 1]) box(s * (w / 2 + (fam === 'classic' ? 1.0 : 0.5)), 0.2, y0 + 1.95, 0.17, 0.32, 0.15, LAMP, 'flr', plain, KIND.GLOW, 0.9);
    else box(0, 0.16, top + 0.12, 0.3, 0.11, 0.14, LAMP, 'flrb', plain, KIND.GLOW, 0.85);
  }

  // every door has a light over or beside it: where it falls on the ground after dark
  if (ctx.lights) {
    const [lx, lz] = at(0, main ? 1.6 : 1.1);
    ctx.lights.push(lx, y0, lz, main ? 4.2 : 2.8);
  }

  // ---- the stoop: a landing at the threshold, and steps where the ground falls away from it
  if (ft.stoop !== false) {
    const concrete = materialIndex('concrete');
    const sc = col(ft.stoopColor || '#b9b4a8');
    const sd = main ? (fam === 'house' ? 1.4 : 2.0) : 1.15;
    const sw = w + (main ? 1.4 : 0.7);
    box(0, sd / 2, y0 - 0.8, sw, 0.8, sd, sc, 'flrt', concrete);
    if (ctx.terrain) {
      const [ex, ez] = at(0, sd + 0.3);
      const drop = y0 - ctx.terrain.heightAt(ex, ez);
      const n = Math.min(4, Math.round(drop / 0.17) - 1);
      const tread = sc.clone().multiplyScalar(0.95);
      for (let i = 0; i < n; i++) box(0, sd + 0.15 + i * 0.3, y0 - 0.8 - (i + 1) * 0.17, sw, 0.8, 0.3, tread, 'flrt', concrete);
    }
  }

  // ---- the main entrance of a named building is dressed: planters either side, a bench and a bin
  if (!main || fam === 'house' || fam === 'service' || ft.dress === false || !ctx.terrain || ctx.lowres) return;
  if (ft.auto && !b.name && !b.partOf?.name) return;
  const room = ft.room || [6, 6];
  const yAt = (s, u) => {
    const [x, z] = at(s, u);
    return ctx.terrain.heightAt(x, z);
  };
  const sideRoom = (dir) => room[dir < 0 ? 0 : 1];
  const inset = fam === 'classic' ? 1.55 : 1.2;
  for (const dir of [-1, 1]) {
    if (sideRoom(dir) < w / 2 + inset + 0.7) continue;
    const s = dir * (w / 2 + inset), u = 0.7;
    const y = yAt(s, u);
    box(s, u, y - 0.3, 0.95, 0.8, 0.95, col('#8d8a84'), 'fklrt', materialIndex('concrete'));
    const [px, pz] = at(s, u);
    tub(cb, px, y + 0.48, pz, 0.47, 0.6, col(rng() < 0.5 ? '#3f6b3a' : '#4d7a45'), plain);
    ctx.collision?.addCircle(px, pz, 0.55, y + 0.9, 'planter');
  }
  // on campus a pair of lamp posts with Tech banners marks the front door from across a quad
  if (b.x > CAMPUS.minX && b.x < CAMPUS.maxX && b.z > CAMPUS.minZ && b.z < CAMPUS.maxZ) {
    const post = col('#25282b');
    for (const dir of [-1, 1]) {
      const s = dir * (w / 2 + 1.6), u = 3;
      const [px, pz] = at(s, u);
      if (ctx.collision?.buildingAt(px, pz)) continue;
      const y = ctx.terrain.heightAt(px, pz);
      box(s, u, y, 0.1, 3.5, 0.1, post, 'fklr');
      box(s, u, y + 3.5, 0.34, 0.42, 0.34, LAMP, 'fklr', plain, KIND.GLOW, 0.9);
      box(s, u, y + 3.92, 0.44, 0.07, 0.44, post, 'fklrtb');
      box(s + dir * 0.36, u, y + 1.95, 0.52, 1.25, 0.03, col('#003057'), 'fk');
      box(s + dir * 0.36, u, y + 2.05, 0.52, 0.16, 0.05, col('#b3a369'), 'fk');
      ctx.collision?.addCircle(px, pz, 0.12, y + 3.6, 'pole');
      ctx.lights?.push(px, y, pz, 4.6);
    }
  }
  if (!ft.auto) return;
  const benchDir = rng() < 0.5 ? -1 : 1;
  if (sideRoom(benchDir) > w / 2 + inset + 3.6) {
    const s = benchDir * (w / 2 + inset + 2.3), u = 0.5;
    const y = yAt(s, u);
    const wood = col('#8a6a46');
    box(s, u, y + 0.42, 1.7, 0.07, 0.46, wood, 'flrtb');
    box(s, u - 0.2, y + 0.5, 1.7, 0.42, 0.06, wood, 'fklrt');
    for (const k of [-0.7, 0.7]) box(s + k, u, y - 0.2, 0.07, 0.62, 0.44, col('#2f3337'), 'flr');
  }
  if (sideRoom(-benchDir) > w / 2 + inset + 2.2) {
    const [x, z] = at(-benchDir * (w / 2 + inset + 1.5), 0.5);
    tub(cb, x, ctx.terrain.heightAt(x, z) - 0.4, z, 0.3, 1.32, col('#2d4a3a'), plain);
  }
}

// ---- a row of columns carrying a beam (arcade, pergola, covered walk)
function colonnade(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? a.len, d = ft.d ?? 3, h = ft.h ?? 4;
  const spacing = ft.spacing ?? 4;
  const n = Math.max(2, Math.round(w / spacing) + 1);
  const r = ft.colR ?? 0.25;
  const c = col(ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  const y0 = yFloor + (ft.y ?? 0);
  const yg = Math.min(yFloor, b.groundMin) - 0.3;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1) - 0.5) * w;
    const x = a.x + a.nx * d + a.tx * t, z = a.z + a.nz * d + a.tz * t;
    if (ft.square) cb.box(x, yg, z, r * 2, y0 + h - yg, r * 2, c, layer, a.yaw);
    else cb.cyl(x, yg, z, r, y0 + h - yg, c, layer);
  }
  cb.box(a.x + a.nx * d, y0 + h, a.z + a.nz * d, w + r * 2, ft.beam ?? 0.45, r * 2 + 0.1, c, layer, a.yaw);
  if (ft.roof !== false) cb.box(a.x + a.nx * d * 0.5, y0 + h + (ft.beam ?? 0.45), a.z + a.nz * d * 0.5, w + r * 2, 0.18, d + r * 2, col(ft.roofColor || '#8f8d88'), layer, a.yaw);
}

// ---- a tower or raised block: its own walls (with windows) and roof
function tower(cb, b, f, ft, ctx) {
  const { yFloor, yEave, table } = ctx;
  const ob = orientedBox(b.ring);
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const yaw = ft.yaw !== undefined ? ft.yaw * D2R : ob ? Math.atan2(ob.ax, ob.az) : 0;
  const w = ft.w ?? 6, d = ft.d ?? w;
  const fromGround = ft.from === 'ground';
  const y0 = fromGround ? b.groundMin - 1 : yEave + (ft.y ?? 0);
  const y1 = (fromGround ? yFloor : yEave) + (ft.h ?? 8);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const ring = [];
  const pts = ft.sides && ft.sides > 4 ? ft.sides : 4;
  if (pts === 4) {
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) ring.push(x + lx * cs + lz * sn, z - lx * sn + lz * cs);
  } else {
    for (let i = 0; i < pts; i++) {
      const an = (i / pts) * Math.PI * 2 + yaw;
      ring.push(x + Math.cos(an) * w / 2, z + Math.sin(an) * d / 2);
    }
  }
  const style = ft.style && STYLES[ft.style] ? STYLES[ft.style] : null;
  const tf = { ...FACADE_DEFAULTS, ...f, ...(style || {}), ...ft, parapet: ft.parapet ?? 0.4 };
  if (!fromGround) { tf.baseH = 0; tf.ground = 'same'; tf.groundH = 0; }
  const wallC = col(tf.wall);
  const row = table.row(tf);
  const vBase = fromGround ? yFloor : y0;
  let H = y1 - vBase;
  // keep the storey count off a rounding edge (see addWalls in buildings.js)
  const fl = (H - tf.cornice - (tf.groundH || 0)) / tf.floorH + 0.5;
  if (Math.abs(fl - Math.round(fl)) < 0.02) H += 0.03 * tf.floorH;
  const out = signedArea(ring) > 0;
  const n = ring.length;
  const flatTop = !ft.roof || ft.roof.type === 'flat' || !ft.roof.type;
  const top = y1 + (flatTop ? tf.parapet : 0);
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    let len = Math.hypot(bx - ax, bz - az);
    let nx = (bz - az) / len, nz = -(bx - ax) / len;
    if (!out) { nx = -nx; nz = -nz; }
    const nbay = len / tf.bay + 0.4;
    if (Math.abs(nbay - Math.round(nbay)) < 0.02) len *= 1.01;
    cb.g = fromGround ? b.groundMin - vBase : 0;
    const a0 = cb.vert(ax, y0, az, nx, 0, nz, wallC, 0, y0 - vBase, KIND.FACADE, row, len, H);
    const b0 = cb.vert(bx, y0, bz, nx, 0, nz, wallC, len, y0 - vBase, KIND.FACADE, row, len, H);
    const b1 = cb.vert(bx, top, bz, nx, 0, nz, wallC, len, top - vBase, KIND.FACADE, row, len, H);
    const a1 = cb.vert(ax, top, az, nx, 0, nz, wallC, 0, top - vBase, KIND.FACADE, row, len, H);
    if (out) cb.idx.push(a0, b1, b0, a0, a1, b1);
    else cb.idx.push(a0, b0, b1, a0, b1, a1);
  }
  cb.g = 0;
  const r = ft.roof || {};
  const rc = col(r.color || f.roof.color || '#777');
  const rl = materialIndex(r.mat || (flatTop ? 'membrane' : 'slate'));
  if (flatTop) {
    cb.cap(ring, [], y1, rc, rl, true, KIND.ROOF);
  } else if (r.type === 'dome') {
    cb.prim('dome', x, y1, z, w * 1.02, (r.h ?? w * 0.5) * 2, d * 1.02, rc, rl);
  } else {
    // pyramid / spire: four (or n) sloped faces to an apex
    const rh = r.h ?? w * 0.6;
    const o = r.overhang ?? 0.25;
    const er = offsetRing(ring, o);
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const A = [er[j], y1, er[j + 1]], B = [er[i], y1, er[i + 1]], C = [x, y1 + rh, z];
      if (out) cb.face(B, A, C, C, rc, rl, KIND.ROOF);
      else cb.face(A, B, C, C, rc, rl, KIND.ROOF);
    }
    cb.cap(Array.from(er), [], y1 - 0.02, col(tf.trim), materialIndex('plain'), false, KIND.SOLID);
  }
}

// ---- generic solids
function box(cb, b, f, ft, { yFloor, yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const ob = orientedBox(b.ring);
  const yaw = ft.yaw !== undefined ? ft.yaw * D2R : ob ? Math.atan2(ob.ax, ob.az) : 0;
  const y0 = ft.on === 'ground' ? yFloor + (ft.y ?? 0) : yEave + (ft.y ?? 0);
  const glass = ft.mat === 'glass';
  cb.box(x, y0, z, ft.w ?? 4, ft.h ?? 3, ft.d ?? 4, col(ft.color || (glass ? '#5f7886' : '#9a9c9b')), glass ? 0 : materialIndex(ft.mat || 'ribbed'), yaw, glass ? KIND.GLASS : KIND.SOLID, glass ? 0.6 : 0);
}

function cylinder(cb, b, f, ft, { yFloor, yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const y0 = ft.on === 'ground' ? yFloor + (ft.y ?? 0) : yEave + (ft.y ?? 0);
  cb.cyl(x, y0, z, ft.r ?? 2, ft.h ?? 3, col(ft.color || '#9a9c9b'), materialIndex(ft.mat || 'plain'));
}

function dome(cb, b, f, ft, { yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const r = ft.r ?? 6;
  cb.prim('dome', x, yEave + (ft.y ?? 0), z, r * 2, (ft.h ?? r * 0.6) * 2, r * 2, col(ft.color || '#9fb0bf'), materialIndex(ft.mat || 'seam'));
}

function spire(cb, b, f, ft, { yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const w = ft.w ?? 3;
  cb.prim(ft.round ? 'cone' : 'pyr', x, yEave + (ft.y ?? 0) + (ft.h ?? 8) / 2, z, w, ft.h ?? 8, w, col(ft.color || '#5f6a63'), materialIndex(ft.mat || 'slate'), (ft.yaw ?? 0) * D2R);
}

// ---- vertical fins / sunshade blades standing off a wall
function fins(cb, b, f, ft, { yFloor, H }) {
  const a = anchor(b, ft);
  const w = ft.w ?? a.len;
  const spacing = ft.spacing ?? 1.5;
  const n = Math.max(2, Math.round(w / spacing) + 1);
  const d = ft.d ?? 0.6, th = ft.th ?? 0.12;
  const y0 = yFloor + (ft.y ?? 4.5);
  const h = ft.h ?? Math.max(2, H - (ft.y ?? 4.5) - 0.5);
  const c = col(ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1) - 0.5) * w;
    cb.box(a.x + a.nx * d * 0.5 + a.tx * t, y0, a.z + a.nz * d * 0.5 + a.tz * t, th, h, d, c, layer, a.yaw);
  }
}

// ---- horizontal projecting bands (sunshades, balcony slabs) along a wall
function bands(cb, b, f, ft, { yFloor, H }) {
  const a = anchor(b, ft);
  const w = ft.w ?? a.len;
  const d = ft.d ?? 0.8, th = ft.th ?? 0.15;
  const every = ft.every ?? f.floorH;
  const y0 = ft.y ?? every;
  const c = col(ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  for (let y = y0; y < (ft.top ?? H) - 0.2; y += every) cb.box(a.x + a.nx * d * 0.5, yFloor + y, a.z + a.nz * d * 0.5, w, th, d, c, layer, a.yaw);
}

function chimney(cb, b, f, ft, { yEave, prof }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const w = ft.w ?? 0.9, d = ft.d ?? 0.7;
  const rise = prof ? Math.max(0, prof.rise(x, z)) : 0;
  const h = (ft.h ?? 1.6) + rise + 0.5;
  const ob = orientedBox(b.ring);
  const yaw = ob ? Math.atan2(ob.ax, ob.az) : 0;
  cb.box(x, yEave - 0.5, z, w, h, d, col(ft.color || f.wall), materialIndex(ft.mat || 'brick'), yaw);
  cb.box(x, yEave - 0.5 + h, z, w + 0.16, 0.12, d + 0.16, col('#8a8680'), materialIndex('plain'), yaw);
}

function steps(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 6;
  const n = ft.n ?? Math.max(2, Math.round((yFloor - b.groundMin) / 0.17));
  const c = col(ft.color || '#bdb7aa');
  const layer = materialIndex('concrete');
  for (let i = 0; i < n; i++) {
    const out = 0.17 + i * 0.32;
    cb.box(a.x + a.nx * out, yFloor - (i + 1) * 0.17 - 1.2, a.z + a.nz * out, w, 1.2, 0.34, c, layer, a.yaw);
  }
}

// ---- sloped fabric / metal awning
function awning(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 4, d = ft.d ?? 1.2;
  const y = yFloor + (ft.y ?? 2.9);
  const c = col(ft.color || '#2f4a3a');
  const drop = ft.drop ?? 0.5;
  const P = (s, u, v) => [a.x + a.tx * s + a.nx * u, y + v, a.z + a.tz * s + a.nz * u];
  const plain = materialIndex('plain');
  cb.face(P(-w / 2, d, -drop), P(w / 2, d, -drop), P(w / 2, 0.02, 0), P(-w / 2, 0.02, 0), c, plain);
  cb.face(P(w / 2, d, -drop), P(-w / 2, d, -drop), P(-w / 2, 0.02, 0), P(w / 2, 0.02, 0), c, plain);
  cb.face(P(w / 2, d, -drop - 0.25), P(-w / 2, d, -drop - 0.25), P(-w / 2, d, -drop), P(w / 2, d, -drop), c, plain);
  cb.face(P(-w / 2, d, -drop - 0.25), P(w / 2, d, -drop - 0.25), P(w / 2, d, -drop), P(-w / 2, d, -drop), c, plain);
}

// ---- a wall gable rising above the eaves (cross-gable, pediment over an entrance bay)
function gablet(cb, b, f, ft, { yEave }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 8, rise = ft.h ?? w * 0.3, d = ft.d ?? Math.min(6, w * 0.6);
  const wallC = col(ft.color || f.wall);
  // sits flush with the wall and runs back into the roof
  const cx = a.x - a.nx * (d / 2 - 0.05), cz = a.z - a.nz * (d / 2 - 0.05);
  const y = yEave + (ft.y ?? 0);
  prismGable(cb, cx, y, cz, w, d, rise, a, wallC, col(ft.roofColor || f.roof.color || '#555'), materialIndex(f.mat));
  if (ft.coping) {
    // a stone coping along both rakes, standing a little proud of the gable wall and the roof
    const cc = col(ft.coping === true ? f.trim : ft.coping);
    const cw = ft.copingW ?? 0.3;
    const stone = materialIndex('stone');
    const u1 = d / 2 + 0.1, u0 = d / 2 - 0.35;
    const P = (s, u, v) => [cx + a.tx * s + a.nx * u, y + v, cz + a.tz * s + a.nz * u];
    for (const sg of [-1, 1]) {
      const fx = sg * (w / 2 + cw * 0.4);
      both(cb, P(fx, u1, -0.05), P(0, u1, rise), P(0, u1, rise + cw), P(fx, u1, cw - 0.05), cc, stone);
      both(cb, P(fx, u1, cw - 0.05), P(0, u1, rise + cw), P(0, u0, rise + cw), P(fx, u0, cw - 0.05), cc, stone);
      // kneeler block at the foot
      cb.box(cx + a.tx * fx + a.nx * (d / 2 - 0.12), y - 0.1, cz + a.tz * fx + a.nz * (d / 2 - 0.12), cw * 1.6, cw * 1.3, 0.5, cc, stone, a.yaw);
    }
    if (ft.finial) cb.box(cx + a.nx * (d / 2 - 0.12), y + rise + cw, cz + a.nz * (d / 2 - 0.12), 0.3, ft.finial === true ? 0.7 : ft.finial, 0.3, cc, stone, a.yaw);
  }
}

// ---- a flat panel on a wall: a recessed dark slot, a coloured or glazed panel, a loading door
function panel(cb, b, f, ft, { yFloor, H }) {
  const a = anchor(b, ft);
  const y = ft.y ?? 0;
  const w = ft.w ?? 1, h = ft.h ?? Math.max(1, H - y);
  const d = ft.d ?? 0.08;
  const glass = ft.mat === 'glass';
  const x = a.x + a.nx * d * 0.5, z = a.z + a.nz * d * 0.5;
  cb.box(x, yFloor + y, z, w, h, d, col(ft.color || (glass ? f.glass : '#1b1e21')), glass ? 0 : materialIndex(ft.mat || 'plain'), a.yaw, glass ? KIND.GLASS : KIND.SOLID, glass ? ft.reflect ?? 0.6 : 0);
  if (ft.frame) {
    const fc = col(ft.frame === true ? f.frame : ft.frame);
    const fw = ft.frameW ?? 0.12;
    const plain = materialIndex('plain');
    for (const sg of [-1, 1]) cb.box(x + a.tx * sg * (w / 2 + fw / 2), yFloor + y, z + a.tz * sg * (w / 2 + fw / 2), fw, h, d + 0.06, fc, plain, a.yaw);
    cb.box(x, yFloor + y + h, z, w + 2 * fw, fw, d + 0.06, fc, plain, a.yaw);
    // glazing bars
    if (ft.mullX > 1) for (let i = 1; i < ft.mullX; i++) cb.box(x + a.tx * (i / ft.mullX - 0.5) * w, yFloor + y, z + a.tz * (i / ft.mullX - 0.5) * w, fw * 0.6, h, d + 0.04, fc, plain, a.yaw);
    if (ft.mullY > 1) for (let i = 1; i < ft.mullY; i++) cb.box(x, yFloor + y + (i / ft.mullY) * h, z, w, fw * 0.6, d + 0.04, fc, plain, a.yaw);
  }
}

// ---- a framed screen of louvre blades standing off a wall (sunscreens, plant screens)
function louvres(cb, b, f, ft, { yFloor, H }) {
  const a = anchor(b, ft);
  const y = ft.y ?? 0;
  const w = ft.w ?? a.len, h = ft.h ?? Math.max(1, H - y);
  const off = ft.d ?? 0.5;
  const blade = ft.blade ?? 0.24, th = ft.th ?? 0.05;
  const c = col(ft.color || f.trim), fc = col(ft.frame || ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  const cx = a.x + a.nx * off, cz = a.z + a.nz * off;
  if (ft.vertical) {
    const every = Math.max(ft.every ?? 0.45, w / 220);
    const n = Math.max(2, Math.round(w / every) + 1);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * w;
      cb.box(cx + a.tx * t, yFloor + y, cz + a.tz * t, th, h, blade, c, layer, a.yaw);
    }
  } else {
    const every = Math.max(ft.every ?? 0.4, h / 220);
    for (let v = every / 2; v < h; v += every) cb.box(cx, yFloor + y + v, cz, w, th, blade, c, layer, a.yaw);
  }
  // frame, mullions and the brackets that hold it off the wall
  const fw = ft.frameW ?? 0.14;
  for (const sg of [-1, 1]) cb.box(cx + a.tx * sg * (w / 2 + fw / 2), yFloor + y - fw, cz + a.tz * sg * (w / 2 + fw / 2), fw, h + 2 * fw, blade + 0.08, fc, layer, a.yaw);
  cb.box(cx, yFloor + y + h, cz, w, fw, blade + 0.08, fc, layer, a.yaw);
  cb.box(cx, yFloor + y - fw, cz, w, fw, blade + 0.08, fc, layer, a.yaw);
  const mull = ft.mullion ?? (ft.vertical ? 0 : 3);
  if (mull > 0) {
    const n = Math.max(1, Math.round(w / mull));
    for (let i = 1; i < n; i++) cb.box(cx + a.tx * (i / n - 0.5) * w, yFloor + y, cz + a.tz * (i / n - 0.5) * w, fw * 0.7, h, blade + 0.05, fc, layer, a.yaw);
  }
  if (off > blade) for (const sg of [-1, 1]) for (const v of [0.08, 0.92]) cb.box(a.x + a.nx * off * 0.5 + a.tx * sg * (w / 2), yFloor + y + h * v, a.z + a.nz * off * 0.5 + a.tz * sg * (w / 2), fw * 0.6, fw * 0.6, off, fc, layer, a.yaw);
}

// ---- a bay window (from the ground) or an oriel (hung off the wall), with the building's windows
function bay(cb, b, f, ft, { yFloor, H, table }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 3.2, d = ft.d ?? 1.2;
  const cant = ft.square ? 0 : Math.min(ft.cant ?? w * 0.26, w * 0.45);
  const y = ft.y ?? 0;
  const yb = y > 0 ? yFloor + y : Math.min(yFloor, b.groundMin) - 0.6;
  const yt = yFloor + (ft.h !== undefined ? y + ft.h : H);
  const P = (s, u) => [a.x + a.tx * s + a.nx * u, a.z + a.tz * s + a.nz * u];
  const pts = [P(-w / 2, -0.05), P(-w / 2 + cant, d), P(w / 2 - cant, d), P(w / 2, -0.05)];
  const front = w - 2 * cant;
  const style = ft.style && STYLES[ft.style] ? STYLES[ft.style] : null;
  const tf = { ...FACADE_DEFAULTS, ...f, ...(style || {}), ...ft };
  tf.bay = ft.bay ?? front / (ft.windows ?? 1);
  tf.winW = Math.min(ft.winW ?? tf.winW, tf.bay - 0.3);
  tf.pierEvery = 0;
  tf.cornice = 0;
  const wallC = col(tf.wall);
  const row = table.row(tf);
  for (let i = 0; i < 3; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    // outward normal: away from the middle of the wall-side edge
    let nx = (bz - az) / len, nz = -(bx - ax) / len;
    if (nx * ((ax + bx) / 2 - a.x) + nz * ((az + bz) / 2 - a.z) < 0) { nx = -nx; nz = -nz; }
    // a canted side gets one narrow light
    const sideRow = len < tf.bay * 0.8 ? table.row({ ...tf, bay: len, winW: Math.min(tf.winW, len - 0.45), group: 1 }) : row;
    cb.g = y > 0 ? 0 : b.groundMin - yFloor;
    const i0 = cb.vert(ax, yb, az, nx, 0, nz, wallC, 0, yb - yFloor, KIND.FACADE, sideRow, len, H);
    const i1 = cb.vert(bx, yb, bz, nx, 0, nz, wallC, len, yb - yFloor, KIND.FACADE, sideRow, len, H);
    const i2 = cb.vert(bx, yt, bz, nx, 0, nz, wallC, len, yt - yFloor, KIND.FACADE, sideRow, len, H);
    const i3 = cb.vert(ax, yt, az, nx, 0, nz, wallC, 0, yt - yFloor, KIND.FACADE, sideRow, len, H);
    cb.idx.push(i0, i1, i2, i0, i2, i3, i0, i2, i1, i0, i3, i2);
  }
  cb.g = 0;
  const ring = pts.flat();
  const trimC = col(ft.trim || f.trim);
  const stone = materialIndex(f.trimMat || 'stone');
  // head: a small cornice slab, then a flat lead top or a little hipped roof back to the wall
  const slab = offsetRing(ring, 0.12);
  cb.prism(Array.from(slab), yt - 0.02, yt + 0.16, trimC, stone);
  const r = ft.roof;
  if (r) {
    const rise = r.h ?? r.rise ?? Math.max(0.6, d * 0.7);
    const rc = col(r.color || f.roof.color || '#555'), rl = materialIndex(r.mat || 'slate');
    const top = yt + 0.16;
    const A = (i) => [pts[i][0], top, pts[i][1]];
    const L = [...P(-front / 2, 0)], R = [...P(front / 2, 0)];
    const AL = [L[0], top + rise, L[1]], AR = [R[0], top + rise, R[1]];
    both(cb, A(0), A(1), AL, AL, rc, rl, KIND.ROOF);
    both(cb, A(1), A(2), AR, AL, rc, rl, KIND.ROOF);
    both(cb, A(2), A(3), AR, AR, rc, rl, KIND.ROOF);
  }
  if (y > 0) {
    // an oriel: closed underneath, on a corbel
    cb.cap(ring, [], yb, trimC, stone, false, KIND.SOLID);
    const [mx, mz] = P(0, d * 0.32);
    cb.box(mx, yb - 0.3, mz, w * 0.72, 0.3, d * 0.64, trimC, stone, a.yaw);
    cb.box(mx - a.nx * d * 0.12, yb - 0.6, mz - a.nz * d * 0.12, w * 0.44, 0.3, d * 0.4, trimC, stone, a.yaw);
  }
}

// ---- a stretch of wall with a different face: a curtain-wall bay in a brick front, a blank panel,
// another window rhythm. Storeys line up with the wall it sits on.
function patch(cb, b, f, ft, { yFloor, H, table }) {
  const a = anchor(b, ft);
  let w = ft.w ?? a.len;
  const d = ft.d ?? 0.07;
  const y = ft.y ?? 0;
  const yb = y > 0 ? yFloor + y : Math.min(yFloor, b.groundMin) - 0.6;
  const yt = yFloor + (ft.h !== undefined ? y + ft.h : H);
  const style = ft.style && STYLES[ft.style] ? STYLES[ft.style] : null;
  const tf = { ...FACADE_DEFAULTS, ...f, ...(style || {}), ...ft };
  if (ft.h !== undefined || y > 0) tf.cornice = ft.cornice ?? 0;
  const wallC = col(tf.wall);
  const row = table.row(tf);
  const x0 = a.x - a.tx * w / 2 + a.nx * d, z0 = a.z - a.tz * w / 2 + a.nz * d;
  const x1 = a.x + a.tx * w / 2 + a.nx * d, z1 = a.z + a.tz * w / 2 + a.nz * d;
  let len = w;
  const nbay = len / tf.bay + 0.4;
  if (Math.abs(nbay - Math.round(nbay)) < 0.02) len *= 1.01;
  cb.g = y > 0 ? 0 : b.groundMin - yFloor;
  const i0 = cb.vert(x0, yb, z0, a.nx, 0, a.nz, wallC, 0, yb - yFloor, KIND.FACADE, row, len, H);
  const i1 = cb.vert(x1, yb, z1, a.nx, 0, a.nz, wallC, len, yb - yFloor, KIND.FACADE, row, len, H);
  const i2 = cb.vert(x1, yt, z1, a.nx, 0, a.nz, wallC, len, yt - yFloor, KIND.FACADE, row, len, H);
  const i3 = cb.vert(x0, yt, z0, a.nx, 0, a.nz, wallC, 0, yt - yFloor, KIND.FACADE, row, len, H);
  cb.idx.push(i0, i1, i2, i0, i2, i3, i0, i2, i1, i0, i3, i2);
  cb.g = 0;
  if (d > 0.1) {
    // it stands proud of the wall: close the ends and the top
    const layer = materialIndex(tf.mat);
    for (const sg of [-1, 1]) cb.box(a.x + a.tx * sg * (w / 2 - 0.02) + a.nx * d / 2, yb, a.z + a.tz * sg * (w / 2 - 0.02) + a.nz * d / 2, 0.04, yt - yb, d, wallC, layer, a.yaw);
    cb.box(a.x + a.nx * d / 2, yt - 0.04, a.z + a.nz * d / 2, w, 0.04, d, col(tf.trim), materialIndex('plain'), a.yaw);
  }
}

// ---- an open lattice of slats on beams: a roof trellis, a pergola, a solar canopy
function trellis(cb, b, f, ft, { yFloor, yEave }) {
  const ob = orientedBox(b.ring);
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const yaw = ft.yaw !== undefined ? ft.yaw * D2R : ob ? Math.atan2(ob.ax, ob.az) : 0;
  const w = ft.w ?? 10, d = ft.d ?? 6;
  const base = ft.on === 'ground' ? yFloor : yEave;
  const y = base + (ft.y ?? 3);
  const slat = ft.slat ?? 0.14, th = ft.th ?? 0.2;
  const every = Math.max(ft.every ?? 0.8, w / 260);
  const c = col(ft.color || '#d9d6cf');
  const layer = materialIndex(ft.mat || 'plain');
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const L = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  // slats run across the depth, spaced along the width
  const n = Math.max(2, Math.round(w / every) + 1);
  for (let i = 0; i < n; i++) {
    const [px, pz] = L((i / (n - 1) - 0.5) * w, 0);
    cb.box(px, y, pz, slat, th, d, c, layer, yaw);
  }
  // two carrying beams under the slats, and posts down to the roof or the ground
  const bc = col(ft.beam || ft.color || '#d9d6cf');
  const inset = Math.min(d * 0.22, 1.2);
  for (const sg of [-1, 1]) {
    const [px, pz] = L(0, sg * (d / 2 - inset));
    cb.box(px, y - th * 1.4, pz, w, th * 1.4, th, bc, layer, yaw);
  }
  const posts = ft.posts === true ? Math.max(2, Math.round(w / 6) + 1) : ft.posts || 0;
  for (let i = 0; i < posts; i++) {
    for (const sg of [-1, 1]) {
      const [px, pz] = L(posts > 1 ? (i / (posts - 1) - 0.5) * (w - 0.6) : 0, sg * (d / 2 - inset));
      const y0 = ft.on === 'ground' ? Math.min(base, b.groundMin) - 0.3 : base;
      cb.box(px, y0, pz, ft.postW ?? 0.22, y - th * 1.4 - y0, ft.postW ?? 0.22, bc, layer, yaw);
    }
  }
}

// the landmark kit's stroke capitals, plus digits and a little punctuation on the same 4 x 6 grid
const GLYPHS = {
  ...FONT,
  0: FONT.O,
  1: [[2, 0, 2, 6], [1, 5, 2, 6], [1, 0, 3, 0]],
  2: [[0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [0, 3, 0, 0], [0, 0, 4, 0]],
  3: [[0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0], [1, 3, 4, 3]],
  4: [[0, 6, 0, 3], [0, 3, 4, 3], [4, 6, 4, 0]],
  5: FONT.S,
  6: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 3], [4, 3, 0, 3]],
  7: [[0, 6, 4, 6], [4, 6, 1.5, 0]],
  8: [...FONT.O, [0, 3, 4, 3]],
  9: [[4, 3, 0, 3], [0, 3, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0]],
  '-': [[1, 3, 3, 3]],
  '.': [[1.6, 0.2, 2.4, 0.2]],
  "'": [[2, 6, 2, 4.8]],
  '/': [[0, 0, 4, 6]],
  '+': [[0.5, 3, 3.5, 3], [2, 1.5, 2, 4.5]],
  '&': [[4, 0, 1, 4.5], [1, 4.5, 2, 6], [2, 6, 3, 4.5], [3, 4.5, 0, 1.5], [0, 1.5, 1, 0], [1, 0, 2.5, 0], [2.5, 0, 4, 2]],
};

// ---- raised lettering on a wall, or standing on the roof: the building's own sign
function sign(cb, b, f, ft, { yFloor, yEave }) {
  const text = String(ft.text || '').toUpperCase();
  if (!text) return;
  const a = anchor(b, ft);
  const size = ft.size ?? 1.2;
  const k = size / 6;
  const th = ft.th ?? Math.max(0.07, size * 0.13);
  const depth = ft.depth ?? Math.max(0.06, size * 0.08);
  const gap = ft.d ?? (ft.board ? 0.12 : 0.04);
  const off = gap + depth / 2;
  const y0 = (ft.on === 'roof' ? yEave : yFloor) + (ft.y ?? 3);
  const c = col(ft.color || '#e9e6dc');
  const kind = ft.glow ? KIND.GLOW : KIND.SOLID;
  const sa = ft.glow ? (ft.glow === true ? 0.9 : ft.glow) : 0;
  const layer = materialIndex(ft.mat || 'plain');
  // reading direction: left to right for someone facing the wall
  const rx = -a.tx, rz = -a.tz;
  const n = text.length;
  const adv = 5.6 * k, line = 7.6 * k;
  const W = ft.vertical ? 4 * k : (n * 5.6 - 1.6) * k;
  const Hh = ft.vertical ? (n * 7.6 - 1.6) * k : size;
  if (ft.board) {
    const pad = ft.pad ?? size * 0.35;
    cb.box(a.x + a.nx * gap * 0.5, y0 - pad, a.z + a.nz * gap * 0.5, W + 2 * pad, Hh + 2 * pad, gap, col(ft.board), materialIndex('plain'), a.yaw);
  }
  const ox = a.x + a.nx * off, oz = a.z + a.nz * off;
  for (let i = 0; i < n; i++) {
    const segs = GLYPHS[text[i]];
    if (!segs) continue;
    const u0 = ft.vertical ? -2 * k : -W / 2 + i * adv;
    const v0 = ft.vertical ? Hh - size - i * line : 0;
    for (const [p, q, r, t] of segs) {
      const du = (r - p) * k, dv = (t - q) * k;
      const cu = u0 + (p + r) * 0.5 * k, cv = v0 + (q + t) * 0.5 * k;
      cb.prim('box', ox + rx * cu, y0 + cv, oz + rz * cu, Math.hypot(du, dv) + th, th, depth, c, layer, a.yaw, kind, sa, 0, Math.atan2(dv, du));
    }
  }
}

// a thin square bar between two points
function bar(cb, A, B, t, c, layer, kind = KIND.SOLID, sa = 0) {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2];
  const L = Math.hypot(dx, dy, dz);
  if (L < 0.05) return;
  cb.prim('box', (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, t, L, t, c, layer, Math.atan2(dx, dz), kind, sa, Math.acos(Math.max(-1, Math.min(1, dy / L))));
}

// ---- radial ribs lying on a dome roof, from a ring near the crown down to the eave
function ribs(cb, b, f, ft, { yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const r = ft.r ?? b.radius, rz = ft.rz ?? r, rise = ft.rise ?? r * 0.3;
  const n = ft.n ?? 24, th = ft.th ?? 0.4, from = ft.from ?? 0.15;
  const c = col(ft.color || '#c9cdd0'), layer = materialIndex(ft.mat || 'plain');
  const y0 = yEave + (ft.y ?? 0);
  const yaw = (ft.yaw ?? 0) * D2R;
  const SEG = 7;
  for (let i = 0; i < n; i++) {
    const a = yaw + (i / n) * Math.PI * 2;
    const ca = Math.sin(a), sa = Math.cos(a);
    let prev = null;
    for (let k = 0; k <= SEG; k++) {
      const u = from + (1 - from) * (k / SEG);
      const p = [x + ca * r * u, y0 + rise * Math.sqrt(Math.max(0, 1 - u * u)) + th * 0.3, z + sa * rz * u];
      if (prev) bar(cb, prev, p, th, c, layer);
      prev = p;
    }
  }
}

// ---- an open pyramid of ribs and rings: a lattice crown, lit after dark with `glow`
function lattice(cb, b, f, ft, { yEave }) {
  const x = ft.at ? ft.at[0] : b.x, z = ft.at ? ft.at[1] : b.z;
  const yaw = (ft.yaw ?? 0) * D2R;
  const w = ft.w ?? 20, d = ft.d ?? w, h = ft.h ?? w;
  const y0 = yEave + (ft.y ?? 0);
  const top = ft.top ?? 0.08; // width at the top as a share of the base
  const ribs = ft.ribs ?? 4, rings = ft.rings ?? 6;
  const th = ft.th ?? 0.45;
  const c = col(ft.color || '#c9a24a');
  const kind = ft.glow ? KIND.GLOW : KIND.SOLID;
  const sa = ft.glow ? (ft.glow === true ? 0.8 : ft.glow) : 0;
  const layer = materialIndex(ft.mat || 'plain');
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const P = (lx, lz, v) => {
    const k = 1 - (1 - top) * v;
    return [x + lx * k * cs + lz * k * sn, y0 + v * h, z - lx * k * sn + lz * k * cs];
  };
  const beam = (A, B, t) => bar(cb, A, B, t, c, layer, kind, sa);
  const per = ribs + 1;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < per; i++) {
      const t = i / per - 0.5;
      const [lx, lz] = side === 0 ? [t * w, -d / 2] : side === 1 ? [w / 2, t * d] : side === 2 ? [-t * w, d / 2] : [-w / 2, -t * d];
      beam(P(lx, lz, 0), P(lx, lz, 1), i === 0 ? th * 1.5 : th);
    }
  }
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const q = [P(-w / 2, -d / 2, v), P(w / 2, -d / 2, v), P(w / 2, d / 2, v), P(-w / 2, d / 2, v)];
    for (let i = 0; i < 4; i++) beam(q[i], q[(i + 1) % 4], th * 0.8);
  }
}

// ---- a projecting porch with an arched (or square) opening, flat or gabled on top
function portal(cb, b, f, ft, { yFloor }) {
  const a = anchor(b, ft);
  const w = ft.w ?? 5, h = ft.h ?? 5, d = ft.d ?? 1.6;
  const open = Math.min(ft.open ?? w * 0.56, w - 0.6);
  const arch = ft.arch ?? 1;
  const spring = ft.spring ?? Math.max(1.6, Math.min(2.7, h - (open / 2) * arch - 0.6));
  const c = col(ft.color || f.wall);
  const layer = materialIndex(ft.mat || f.mat);
  const trimC = col(ft.trim || f.trim);
  const stone = materialIndex('stone');
  const y0 = yFloor + (ft.y ?? 0);
  const yb = Math.min(y0, b.groundMin) - 0.5;
  const P = (s, u, v) => [a.x + a.tx * s + a.nx * u, y0 + v, a.z + a.tz * s + a.nz * u];
  const pw = (w - open) / 2;
  for (const sg of [-1, 1]) {
    const s0 = sg * (open / 2 + pw / 2);
    cb.box(a.x + a.tx * s0 + a.nx * d / 2, yb, a.z + a.tz * s0 + a.nz * d / 2, pw, y0 + h - yb, d, c, layer, a.yaw);
    // impost block where the arch springs
    cb.box(a.x + a.tx * sg * (open / 2 + 0.12) + a.nx * d / 2, y0 + spring - 0.2, a.z + a.tz * sg * (open / 2 + 0.12) + a.nz * d / 2, 0.36, 0.2, d + 0.12, trimC, stone, a.yaw);
  }
  const top = h - 0.02;
  const ya = (s) => Math.min(top - 0.25, spring + arch * Math.sqrt(Math.max(0, (open / 2) ** 2 - s * s)));
  const n = arch > 0.05 ? 14 : 1;
  const aw = ft.archW ?? 0.32;
  for (let k = 0; k < n; k++) {
    const s0 = -open / 2 + (k / n) * open, s1 = -open / 2 + ((k + 1) / n) * open;
    const v0 = ya(s0), v1 = ya(s1);
    both(cb, P(s0, d, v0), P(s1, d, v1), P(s1, d, top), P(s0, d, top), c, layer); // spandrel, front
    both(cb, P(s0, 0, v0), P(s1, 0, v1), P(s1, d, v1), P(s0, d, v0), c, layer); // soffit
    // the arch ring, a little proud of the face
    both(cb, P(s0, d + 0.04, v0), P(s1, d + 0.04, v1), P(s1, d + 0.04, Math.min(top, v1 + aw)), P(s0, d + 0.04, Math.min(top, v0 + aw)), trimC, stone);
  }
  if (ft.gable) {
    const rise = ft.gable === true ? w * 0.3 : ft.gable;
    cb.box(a.x + a.nx * d / 2, y0 + h - 0.16, a.z + a.nz * d / 2, w + 0.34, 0.16, d + 0.26, trimC, stone, a.yaw);
    prismGable(cb, a.x + a.nx * d / 2, y0 + h, a.z + a.nz * d / 2, w + 0.3, d + 0.2, rise, a, c, col(ft.roofColor || f.roof.color || '#555'), layer);
  } else {
    cb.box(a.x + a.nx * d / 2, y0 + h, a.z + a.nz * d / 2, w + 0.3, 0.28, d + 0.24, trimC, stone, a.yaw);
  }
  if (ft.door !== false) {
    // the doorway in shadow behind the arch
    const dh = Math.min(spring + arch * open * 0.3, h - 0.6);
    cb.box(a.x + a.nx * 0.07, y0, a.z + a.nz * 0.07, open * 0.86, dh, 0.06, col(ft.glass || '#20262b'), 0, a.yaw, KIND.GLASS, 0.5);
  }
}

// ---- roof-top screen wall hiding plant, set back from the edge
function screen(cb, b, f, s, { yEave }) {
  const setback = s.setback ?? 3;
  const inner = offsetRing(b.ring, -setback);
  if (Math.abs(signedArea(inner)) < 40) return;
  // an inset that turned inside out (narrow wings) is not worth drawing
  if (Math.sign(signedArea(inner)) !== Math.sign(signedArea(b.ring))) return;
  _c.set(s.color || '#a5a8a8');
  const c = _c.clone();
  const layer = materialIndex(s.mat || 'ribbed');
  const h = s.h ?? 2.8;
  const n = inner.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const A = [inner[j], yEave, inner[j + 1]], B = [inner[i], yEave, inner[i + 1]];
    const C = [inner[i], yEave + h, inner[i + 1]], D = [inner[j], yEave + h, inner[j + 1]];
    cb.face(A, B, C, D, c, layer);
    cb.face(B, A, D, C, c, layer);
  }
}

// ---- a slab projecting from the wall and following it round corners and curves: sunshades,
//      continuous balconies, a roof that oversails, a canopy along a whole front
function ledge(cb, b, f, ft, { yFloor, H }) {
  const { runs } = wallRuns(b.ring, false);
  let picked = runs;
  if (ft.at) {
    let best = null, bd = Infinity;
    for (const run of runs) {
      for (const e of run.edges) {
        const t = Math.max(0, Math.min(1, ((ft.at[0] - e.ax) * e.dx + (ft.at[1] - e.az) * e.dz) / e.len));
        const d = (ft.at[0] - e.ax - e.dx * e.len * t) ** 2 + (ft.at[1] - e.az - e.dz * e.len * t) ** 2;
        if (d < bd) { bd = d; best = run; }
      }
    }
    picked = best ? [best] : [];
  } else if (ft.side) {
    picked = runs.filter((r) => !r.curved && sideOf(r.nx, r.nz) === ft.side);
  }
  const d = ft.d ?? 1, th = ft.th ?? 0.2;
  const c = col(ft.color || f.trim);
  const layer = materialIndex(ft.mat || 'plain');
  const glass = ft.mat === 'glass';
  const kind = glass ? KIND.GLASS : KIND.SOLID;
  const every = ft.every ?? 0;
  const y0 = ft.y ?? H;
  const top = ft.top ?? H + 0.01;
  for (const run of picked) {
    const E = run.edges;
    // outer line: each vertex pushed out along the averaged normal of the walls meeting there
    const P = [];
    for (let k = 0; k <= E.length; k++) {
      const p = E[k - 1] || (run.closed ? E[E.length - 1] : null), q = E[k] || (run.closed ? E[0] : null);
      const e = q || p;
      const x = q ? q.ax : p.bx, z = q ? q.az : p.bz;
      let nx = (p ? p.nx : 0) + (q ? q.nx : 0), nz = (p ? p.nz : 0) + (q ? q.nz : 0);
      const l = Math.hypot(nx, nz) || 1;
      nx /= l; nz /= l;
      // keep the projection true where two walls meet at an angle
      const k2 = 1 / Math.max(0.5, nx * e.nx + nz * e.nz);
      P.push([x, z, x + nx * d * k2, z + nz * d * k2]);
    }
    for (let y = y0; y <= top; y += every || Infinity) {
      const ya = yFloor + y - th, yb = yFloor + y;
      for (let k = 0; k < E.length; k++) {
        const a = P[k], q = P[k + 1];
        both(cb, [a[2], yb, a[3]], [q[2], yb, q[3]], [q[0], yb, q[1]], [a[0], yb, a[1]], c, layer, kind); // top
        both(cb, [a[0], ya, a[1]], [q[0], ya, q[1]], [q[2], ya, q[3]], [a[2], ya, a[3]], c, layer, kind); // soffit
        both(cb, [a[2], ya, a[3]], [q[2], ya, q[3]], [q[2], yb, q[3]], [a[2], yb, a[3]], c, layer, kind); // edge
      }
      // close the two ends of an open run
      if (!run.closed && E.length) {
        const a = P[0], q = P[E.length];
        both(cb, [a[0], ya, a[1]], [a[2], ya, a[3]], [a[2], yb, a[3]], [a[0], yb, a[1]], c, layer, kind);
        both(cb, [q[2], ya, q[3]], [q[0], ya, q[1]], [q[0], yb, q[1]], [q[2], yb, q[3]], c, layer, kind);
      }
      if (!every) break;
    }
  }
}

/** A quad visible from both sides (thin slabs, whichever way the wall runs). */
function both(cb, a, b, c, d, color, layer, kind) {
  cb.face(a, b, c, d, color, layer, kind);
  cb.face(d, c, b, a, color, layer, kind);
}
