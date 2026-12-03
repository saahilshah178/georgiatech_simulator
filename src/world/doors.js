import { pointInRing } from '../core/math.js';
import { authoredFor } from './facade/authored.js';
import { signedArea } from './facade/mesh.js';
import { guessStyle } from './facade/spec.js';

// Where the doors are.
//
// Every building record that can have a door gets `doors`: points on its walls with the way out,
//   { x, z, nx, nz, ux, uz, kind, src, left, right }   (u: the way the wall runs; left / right: metres of
//   wall behind and ahead of the door along u)
// They come from, in order:
//   1. the entrance nodes mapped on the footprint (public/data/doors.json, tools/build_doors.py);
//   2. footpaths that stop dead at a wall;
//   3. for a building that still has none, the wall that faces the nearest walk or street.
// facade/features.js draws them (the `door` feature) when the building is meshed, leaving out any
// that sit where an authored entrance already is. assignDoors also fills data.doorWalks: a short
// paved walk from each door to the walk or street it faces, drawn with the paths (world/roads.js).

export const DOOR = { SIDE: 0, MAIN: 1, BACK: 2 };

const PROP_KINDS = new Set(['bollard', 'planter', 'table', 'phone']);
// outlines that are not buildings you walk into
const NO_DOOR = new Set(['roof', 'carport', 'shed', 'garage', 'garages', 'hut', 'bridge', 'stadium', 'grandstand', 'static_caravan', 'kiosk', 'guardhouse', 'service', 'toilets', 'parking']);
// authored features that already are the way in
const ENTRY_TYPES = new Set(['entrance', 'portico', 'portal', 'door']);
const WALKS = new Set(['footway', 'path', 'steps', 'pedestrian']);
const NOT_A_WALK = new Set(['sidewalk', 'crossing', 'traffic_island', 'link', 'access_aisle']);
// how much further away a kind of way has to be before a door prefers a nearer one of another kind
const WAY_COST = { footway: 1, pedestrian: 1, steps: 1, path: 1.1, cycleway: 1.25, residential: 1.3, tertiary: 1.35, unclassified: 1.35, secondary: 1.45, primary: 1.5, service: 1.9 };
const NODE_SNAP = 2.5; // m: a mapped door this close to a wall is on it
const PART_SNAP = 7; // m: ...or this close to an authored part that replaces the mapped outline
const END_SNAP = 1.6;
const DOOR_ROOM = 1.1; // m of wall a door needs on each side of its centre
const REACH = 32; // m: how far a wall looks for a walk or street to face
const WALK_MAX = 30; // m: the longest walk laid from a door to the way it faces
const CELL = 12;

/** Fetch doors.json into data.doorNodes / data.entryProps. A missing file means no mapped doors, never an error. */
export async function loadDoorData(data) {
  data.doorNodes = [];
  data.entryProps = [];
  let json = null;
  try {
    const base = import.meta.env.BASE_URL || '/';
    // cached hard like the rest of the map data, so the URL carries the same content hash
    const v = typeof __DATA_VERSION__ === 'string' ? `?v=${__DATA_VERSION__}` : '';
    const r = await fetch(`${base}data/doors.json${v}`);
    if (r.ok) json = await r.json();
  } catch (e) { /* optional data */ }
  if (!json) return;
  const q = Array.isArray(json.doors) ? json.doors : [];
  for (let i = 0; i + 2 < q.length; i += 3) {
    const x = q[i] / 10, z = q[i + 1] / 10, kind = q[i + 2];
    if (Number.isFinite(x) && Number.isFinite(z)) data.doorNodes.push({ x, z, kind: kind === 1 ? DOOR.MAIN : kind === 2 ? DOOR.BACK : DOOR.SIDE });
  }
  for (const p of Array.isArray(json.props) ? json.props : []) {
    const x = p[1] / 10, z = p[2] / 10;
    if (PROP_KINDS.has(p[0]) && Number.isFinite(x) && Number.isFinite(z)) data.entryProps.push({ kind: p[0], x, z });
  }
}

/** Wall segments of a building: the outer ring and any courtyards, each with the normal that points out of the solid. */
function wallsOf(b) {
  const out = [];
  const add = (ring, hole) => {
    const n = ring.length;
    const s = (signedArea(ring) > 0 ? 1 : -1) * (hole ? -1 : 1);
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1];
      const dx = ring[i] - ax, dz = ring[i + 1] - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.3) continue;
      out.push({ ax, az, ux: dx / len, uz: dz / len, len, nx: (dz / len) * s, nz: (-dx / len) * s });
    }
  };
  add(b.ring, false);
  for (const h of b.holes || []) add(h, true);
  return out;
}

/** Nearest point on any of the walls, kept `inset` metres clear of each wall's ends. */
function nearestWall(walls, x, z, inset = 0) {
  let best = null;
  for (const w of walls) {
    let t = (x - w.ax) * w.ux + (z - w.az) * w.uz;
    t = t < inset ? inset : t > w.len - inset ? w.len - inset : t;
    const qx = w.ax + w.ux * t, qz = w.az + w.uz * t;
    const d = Math.hypot(x - qx, z - qz);
    if (!best || d < best.d) best = { d, w, t, x: qx, z: qz };
  }
  return best;
}

const door = (hit, kind, src) => ({ x: hit.x, z: hit.z, nx: hit.w.nx, nz: hit.w.nz, ux: hit.w.ux, uz: hit.w.uz, kind, src, left: hit.t, right: hit.w.len - hit.t });

/**
 * Decide every building's doors. Call once, after authored massing (parts exist, hidden outlines
 * are flagged) and before the buildings are meshed.
 */
export function assignDoors(data) {
  const all = data.buildings;
  const visible = all.filter((b) => !b.hidden);
  for (const b of visible) {
    b.doors = [];
    b._walls = null;
  }
  const grounded = (b) => b.bottom === -Infinity;
  const walls = (b) => b._walls || (b._walls = wallsOf(b));
  const near = (list, x, z, m) => list.filter((b) => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m);
  // a door that opens into the building next door, or sits behind a podium built over it, is not a door
  const blocked = (b, x, z, nx, nz) => [0.3, 0.8, 1.4, 2.2].some((u) => {
    const px = x + nx * u, pz = z + nz * u;
    return near(visible, px, pz, 0).some((o) => o !== b && grounded(o) && pointInRing(px, pz, o.ring));
  });
  const push = (b, d) => {
    if (authoredFor(b)?.doors === false || blocked(b, d.x, d.z, d.nx, d.nz)) return false;
    const same = b.doors.find((o) => Math.hypot(o.x - d.x, o.z - d.z) < 2.4);
    if (same) {
      if (d.kind === DOOR.MAIN) same.kind = DOOR.MAIN;
      return false;
    }
    b.doors.push(d);
    return true;
  };
  const snap = (x, z, tol, pool) => {
    let best = null, owner = null;
    for (const b of near(pool, x, z, tol)) {
      if (!grounded(b)) continue;
      const hit = nearestWall(walls(b), x, z);
      if (hit && hit.d <= tol && (!best || hit.d < best.d)) {
        best = hit;
        owner = b;
      }
    }
    if (!best) return null;
    // mapped at a corner or on a jog too short to hold a door: it goes on the wall beside it
    if (Math.min(best.t, best.w.len - best.t) < DOOR_ROOM) {
      const wide = nearestWall(walls(owner).filter((w) => w.len >= 2 * DOOR_ROOM + 0.4), x, z, DOOR_ROOM);
      if (wide && wide.d <= tol + DOOR_ROOM + 0.4) best = wide;
    }
    return { hit: best, b: owner };
  };

  // 1. mapped entrance nodes
  const hidden = all.filter((b) => b.hidden);
  const parts = visible.filter((b) => b.partOf);
  for (const n of data.doorNodes || []) {
    let s = snap(n.x, n.z, NODE_SNAP, visible);
    // the mapped outline was replaced by authored parts: the door belongs to the nearest of them
    if (!s && near(hidden, n.x, n.z, 1).some((h) => nearestWall(wallsOf(h), n.x, n.z).d < 1)) s = snap(n.x, n.z, PART_SNAP, parts);
    if (s) push(s.b, door(s.hit, n.kind, 'map'));
  }

  // 2. footpaths that stop dead at a wall
  const uses = new Map();
  const key = (x, z) => Math.round(x * 10) * 100000 + Math.round(z * 10);
  for (const list of [data.roads, data.paths]) {
    for (const w of list) for (let i = 0; i < w.pts.length; i += 2) {
      const k = key(w.pts[i], w.pts[i + 1]);
      uses.set(k, (uses.get(k) || 0) + 1);
    }
  }
  for (const w of data.paths) {
    if (!WALKS.has(w.kind) || NOT_A_WALK.has(w.sub) || w.bridge || w.pts.length < 4) continue;
    const p = w.pts, n = p.length;
    for (const [ex, ez, px, pz] of [[p[0], p[1], p[2], p[3]], [p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]) {
      if (uses.get(key(ex, ez)) !== 1) continue;
      const s = snap(ex, ez, END_SNAP, visible);
      if (!s) continue;
      const l = Math.hypot(ex - px, ez - pz) || 1;
      const into = -(((ex - px) / l) * s.hit.w.nx + ((ez - pz) / l) * s.hit.w.nz);
      if (into > 0.25 && s.b.doors.filter((d) => d.src === 'walk').length < 3) push(s.b, door(s.hit, DOOR.SIDE, 'walk'));
    }
  }

  // 3. the front-door rule: samples of every walk and street, bucketed, for walls to look at
  const grid = new Map();
  const cellKey = (cx, cz) => cx * 4096 + cz;
  for (const list of [data.roads, data.paths]) {
    for (const w of list) {
      const cost = WAY_COST[w.kind];
      if (!cost || w.bridge || w.passage || (w.sub && w.sub !== 'sidewalk' && NOT_A_WALK.has(w.sub))) continue;
      const p = w.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3));
        for (let s = 0; s <= steps; s++) {
          const x = p[i] + (dx * s) / steps, z = p[i + 1] + (dz * s) / steps;
          const k = cellKey(Math.floor(x / CELL) + 2048, Math.floor(z / CELL) + 2048);
          let c = grid.get(k);
          if (!c) grid.set(k, (c = []));
          c.push(x, z, cost, (w.width || 2) / 2);
        }
      }
    }
  }
  /** The walk or street the wall point (x, z) facing (nx, nz) looks onto: { cost, x, z, half } (lower cost is better), or null. */
  const front = (x, z, nx, nz) => {
    let best = null;
    const c0 = Math.floor((x - REACH) / CELL) + 2048, c1 = Math.floor((x + REACH) / CELL) + 2048;
    const r0 = Math.floor((z - REACH) / CELL) + 2048, r1 = Math.floor((z + REACH) / CELL) + 2048;
    for (let cx = c0; cx <= c1; cx++) {
      for (let cz = r0; cz <= r1; cz++) {
        const c = grid.get(cellKey(cx, cz));
        if (!c) continue;
        for (let i = 0; i < c.length; i += 4) {
          const vx = c[i] - x, vz = c[i + 1] - z;
          const d = Math.hypot(vx, vz);
          const ahead = vx * nx + vz * nz;
          if (d > REACH || ahead < 0.8 || ahead < d * 0.55) continue;
          const cost = d * c[i + 2];
          if (!best || cost < best.cost) best = { cost, x: c[i], z: c[i + 1], half: c[i + 3] };
        }
      }
    }
    if (!best) return null;
    // nothing may stand between the door and the way it faces
    for (const t of [0.35, 0.7]) {
      const mx = x + (best.x - x) * t, mz = z + (best.z - z) * t;
      if (near(visible, mx, mz, 0).some((o) => grounded(o) && pointInRing(mx, mz, o.ring))) return null;
    }
    return best;
  };
  const frontCost = (b, x, z, nx, nz) => front(x, z, nx, nz)?.cost ?? Infinity;

  // one front door per building, where a building rebuilt from parts counts as one
  const groups = new Map();
  for (const b of visible) {
    const root = b.partOf || b;
    let g = groups.get(root);
    if (!g) groups.set(root, (g = []));
    g.push(b);
  }
  const spec = (b) => authoredFor(b) || {};
  const style = (b) => spec(b).style || guessStyle(b);
  for (const [root, members] of groups) {
    const authored = [root, ...members].some((b) => (spec(b).features || []).some((ft) => ENTRY_TYPES.has(ft.type)));
    const have = members.some((b) => b.doors.length);
    const named = !!(root.name || members.some((b) => b.name));
    const big = members.reduce((a, b) => a + (grounded(b) ? b.area : 0), 0) > 350;
    if (!have && !authored) {
      let best = null;
      for (const b of members) {
        const st = style(b);
        if (!grounded(b) || NO_DOOR.has(b.kind) || st === 'canopy' || st === 'deck' || b.area < 28 || b.top - b.ground < 2.6) continue;
        for (const w of walls(b)) {
          if (w.len < 2.4) continue;
          const margin = Math.min(w.len / 2, 1.6);
          const n = Math.max(1, Math.round((w.len - 2 * margin) / 3));
          for (let i = 0; i <= n; i++) {
            const t = n === 1 && w.len < 6 ? w.len / 2 : margin + ((w.len - 2 * margin) * i) / n;
            const x = w.ax + w.ux * t, z = w.az + w.uz * t;
            const c = frontCost(b, x, z, w.nx, w.nz);
            if (c === Infinity || blocked(b, x, z, w.nx, w.nz)) continue;
            // a front door sits near the middle of a long wall, not at a corner of a short one
            const score = c + Math.abs(t - w.len / 2) * 0.35 - Math.min(w.len, 30) * 0.12;
            if (!best || score < best.score) best = { score, b, hit: { w, t, x, z } };
          }
        }
      }
      if (best) push(best.b, door(best.hit, named || big ? DOOR.MAIN : DOOR.SIDE, 'rule'));
    }
    // a named or sizeable building has a main entrance: the mapped one, else its best-served door
    if ((named || big) && !authored && !members.some((b) => b.doors.some((d) => d.kind === DOOR.MAIN))) {
      let best = null;
      for (const b of members) {
        for (const d of b.doors) {
          if (d.kind === DOOR.BACK) continue;
          const c = frontCost(b, d.x, d.z, d.nx, d.nz);
          if (!best || c < best.c) best = { c, d };
        }
      }
      if (best) best.d.kind = DOOR.MAIN;
    }
  }
  // 4. a walk from each door to the way it faces, where the two do not already meet. Kept apart from
  // data.paths: they are paving, not routes for the crowd or places for lamps.
  data.doorWalks = [];
  let count = 0;
  for (const b of visible) {
    delete b._walls;
    count += b.doors.length;
    const house = style(b) === 'house';
    for (const d of b.doors) {
      // no walk to a back door, or to a spot too tight for the door to be drawn
      if (d.kind === DOOR.BACK || d.left + d.right < 1.3) continue;
      const t = front(d.x, d.z, d.nx, d.nz);
      if (!t) continue;
      // straight out past the stoop, then across to the near edge of the way
      const out = d.kind === DOOR.MAIN && !house ? 2.3 : 1.5;
      const px = d.x + d.nx * out, pz = d.z + d.nz * out;
      const l = Math.hypot(t.x - px, t.z - pz);
      const reach = l - Math.max(0, t.half - 0.3);
      if (reach < 0.8 || reach > WALK_MAX) continue;
      const ex = px + ((t.x - px) / l) * reach, ez = pz + ((t.z - pz) / l) * reach;
      data.doorWalks.push({
        kind: 'footway', sub: 'entry', surface: 'concrete', name: null, bridge: false, passage: false,
        width: house ? 1.2 : d.kind === DOOR.MAIN ? 2.4 : 1.6,
        pts: [d.x + d.nx * 0.3, d.z + d.nz * 0.3, px, pz, ex, ez],
      });
    }
  }
  return count;
}
