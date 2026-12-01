// Where people are: per-edge preferences and "busyness" of the pedestrian graph, precomputed once.
//
// Busyness comes from hand-placed campus hotspots (Tech Green, Skiles Walkway, Tech Square, dorm
// clusters ...) plus the density of named buildings, so the academic heart is crowded while back
// alleys and parking aisles stay quiet.
import { pointInRing } from '../core/math.js';

// [x, z, sigma, day weight, night weight]
const HOTSPOTS = [
  [-77, 115, 140, 1.0, 0.25], // Tech Green
  [10, 120, 70, 0.6, 0.6], // Clough Commons (CULC, open late)
  [68, 150, 70, 0.4, 0.2], // Library
  [-200, 175, 90, 0.7, 0.35], // Student Center / Campanile
  [22, 231, 80, 0.6, 0.1], // Skiles
  [30, -150, 100, 0.6, 0.15], // Klaus / College of Computing
  [-90, -60, 120, 0.45, 0.1], // Ferst Dr science core
  [166, 365, 90, 0.5, 0.1], // Tech Tower
  [-278, -340, 90, 0.3, 0.05], // Kendeda
  [694, -133, 130, 1.0, 0.9], // Tech Square
  [480, 300, 130, 0.5, 0.8], // East campus dorms
  [-720, -320, 170, 0.5, 0.8], // West Village dorms
  [470, 650, 100, 0.3, 0.6], // North Ave Apartments
  [342, 355, 90, 0.25, 0.1], // Bobby Dodd
];
const CAMPUS = { minX: -900, maxX: 560, minZ: -620, maxZ: 720 };

// walker preference by edge kind / sub-kind
function pedKindWeight(e) {
  if (e.sub === 'parking_aisle' || e.sub === 'driveway' || e.sub === 'drive-through') return 0.04;
  if (e.sub === 'crossing') return 0.6;
  switch (e.kind) {
    case 'pedestrian': return 1.6;
    case 'footway': return 1.0;
    case 'path': return 0.8;
    case 'cycleway': return 0.6;
    case 'steps': return 0.45;
    case 'service': return 0.2;
    case 'residential': case 'unclassified': return 0.3;
    case 'tertiary': return 0.08;
    default: return 0.2;
  }
}

// rider preference: smooth, wide surfaces; never steps
function rideKindWeight(e) {
  if (e.kind === 'steps') return 0;
  if (e.sub === 'parking_aisle' || e.sub === 'driveway' || e.sub === 'drive-through') return 0.05;
  if (e.sub === 'crossing') return 0.8;
  switch (e.kind) {
    case 'cycleway': return 3.0;
    case 'pedestrian': return 1.4;
    case 'footway': return (e.width || 2) >= 2.4 ? 0.9 : 0.4;
    case 'path': return 0.6;
    case 'service': return 0.9;
    case 'residential': case 'unclassified': return 1.2;
    case 'tertiary': return 0.4;
    default: return 0.3;
  }
}

const ACADEMIC_KINDS = new Set(['university', 'school', 'yes', 'government']);
const DORM_RE = /Residence|Apartments|Hall Building|Dining|Parking|Deck|Garage/i;

/**
 * Precompute per-edge tables for the pedestrian graph.
 * Returns typed arrays indexed by edge index + a spatial bucket of edges by midpoint.
 */
export function buildPlaces(world) {
  const g = world.graph.ped;
  const edges = g.edges;
  const n = edges.length;
  const col = world.collision;

  // named-building density grid (academic vs any)
  const CELL = 40;
  const ox = world.bounds.minX, oz = world.bounds.minZ;
  const gw = Math.ceil((world.bounds.maxX - ox) / CELL) + 1;
  const gh = Math.ceil((world.bounds.maxZ - oz) / CELL) + 1;
  const named = new Float32Array(gw * gh);
  const acad = new Float32Array(gw * gh);
  for (const b of world.data.buildings) {
    if (!b.name || b.hidden) continue;
    const ci = Math.floor((b.x - ox) / CELL) + Math.floor((b.z - oz) / CELL) * gw;
    if (ci < 0 || ci >= named.length) continue;
    named[ci] += 1;
    const inCampus = b.x > CAMPUS.minX && b.x < CAMPUS.maxX && b.z > CAMPUS.minZ && b.z < CAMPUS.maxZ;
    if (inCampus && ACADEMIC_KINDS.has(b.kind) && !DORM_RE.test(b.name)) acad[ci] += 1;
  }
  const around = (grid, x, z) => {
    const cx = Math.floor((x - ox) / CELL), cz = Math.floor((z - oz) / CELL);
    let s = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const xx = cx + i, zz = cz + j;
        if (xx < 0 || zz < 0 || xx >= gw || zz >= gh) continue;
        s += grid[xx + zz * gw] * (i === 0 && j === 0 ? 1 : 0.5);
      }
    }
    return s;
  };

  const t = {
    n,
    midX: new Float32Array(n), midZ: new Float32Array(n),
    wPed: new Float32Array(n), wRide: new Float32Array(n),
    day: new Float32Array(n), night: new Float32Array(n), rush: new Float32Array(n),
    crossing: new Uint8Array(n), signal: new Uint8Array(n), indoor: new Uint8Array(n),
    crossX: new Float32Array(n), crossZ: new Float32Array(n),
    degree: new Uint16Array(g.nodes.length),
    halfWidth: new Float32Array(n), road: new Uint8Array(n), core: new Float32Array(n),
  };
  for (let i = 0; i < g.nodes.length; i++) t.degree[i] = g.nodes[i].edges.length;

  const tmp = {};
  for (let i = 0; i < n; i++) {
    const e = edges[i];
    g.pointAt(e, e.len * 0.5, tmp);
    const x = tmp.x, z = tmp.z;
    t.midX[i] = x;
    t.midZ[i] = z;
    t.halfWidth[i] = Math.max(0.6, (e.width || 2) * 0.5);
    t.road[i] = e.kind === 'residential' || e.kind === 'service' || e.kind === 'tertiary' || e.kind === 'unclassified' ? 1 : 0;
    // inside a ground-level building footprint? (indoor corridors mapped as footways)
    let indoor = 0;
    const p = e.pts;
    for (let k = 0; k < p.length && !indoor; k += 2) {
      const b = col.buildingAt(p[k], p[k + 1]);
      if (b && !(b.bottom > -Infinity)) indoor = 1;
    }
    if (!indoor) {
      const b = col.buildingAt(x, z);
      if (b && !(b.bottom > -Infinity)) indoor = 1;
    }
    t.indoor[i] = indoor;
    if (e.sub === 'crossing') {
      t.crossing[i] = 1;
      t.crossX[i] = x;
      t.crossZ[i] = z;
    }
    let hot = 0, hotN = 0;
    for (const h of HOTSPOTS) {
      const dx = x - h[0], dz = z - h[1];
      const f = Math.exp(-(dx * dx + dz * dz) / (h[2] * h[2]));
      hot += f * h[3];
      hotN += f * h[4];
    }
    const inCampus = x > CAMPUS.minX && x < CAMPUS.maxX && z > CAMPUS.minZ && z < CAMPUS.maxZ ? 1 : 0;
    const density = Math.min(1, around(named, x, z) * 0.12);
    const ac = Math.min(1.2, around(acad, x, z) * 0.25);
    let core = Math.min(1.6, hot) + density * 0.5 + inCampus * 0.2;
    if (e.name === 'Skiles Walkway' || e.name === 'Tech Walkway') core += 0.8;
    t.core[i] = core;
    const wp = indoor ? 0 : pedKindWeight(e);
    const wr = indoor ? 0 : rideKindWeight(e);
    t.wPed[i] = wp;
    t.wRide[i] = wr;
    const len = Math.min(e.len, 120);
    t.day[i] = wp * len * (0.08 + core);
    t.night[i] = wp * len * (0.04 + Math.min(1.2, hotN) + core * 0.15);
    t.rush[i] = wp * len * (0.05 + core * 0.6 + ac * 1.6);
  }
  // signalised crossings: the signal node usually sits inside the crossing way, not at its ends
  for (const c of world.data.crossings) {
    if (!c.signal) continue;
    const ne = g.nearestEdge(c.x, c.z, 4, (e) => e.sub === 'crossing');
    if (ne) {
      t.signal[ne.edge.index] = 1;
      t.crossX[ne.edge.index] = c.x;
      t.crossZ[ne.edge.index] = c.z;
    }
  }
  for (let i = 0; i < g.nodes.length; i++) {
    const node = g.nodes[i];
    if (!node.crossingSignal) continue;
    for (const ei of node.edges) if (t.crossing[ei]) t.signal[ei] = 1;
  }

  // edges bucketed by midpoint for fast "edges near the player" queries
  const BC = 60;
  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const k = (Math.floor(t.midX[i] / BC) + 1024) * 4096 + Math.floor(t.midZ[i] / BC) + 1024;
    let arr = buckets.get(k);
    if (!arr) buckets.set(k, (arr = []));
    arr.push(i);
  }
  t.forEachNear = (x, z, r, fn) => {
    const r2 = r * r;
    const c0x = Math.floor((x - r) / BC), c1x = Math.floor((x + r) / BC);
    const c0z = Math.floor((z - r) / BC), c1z = Math.floor((z + r) / BC);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const arr = buckets.get((cx + 1024) * 4096 + cz + 1024);
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const i = arr[j];
          const dx = t.midX[i] - x, dz = t.midZ[i] - z;
          if (dx * dx + dz * dz <= r2) fn(i);
        }
      }
    }
  };
  return t;
}

/** Named lawns where students lounge, with a point sampler. */
export function buildLawns(world) {
  const want = /Tech Green|Tech Tower Lawn|IC Lawn|Bio Quad|Brittain Lawn|Glenn-Towers Quad|Harrison Square|5th St\. Lawn|Eco-Commons|President's Lawn/;
  const lawns = [];
  for (const a of world.data.areas) {
    if (!a.name || !want.test(a.name)) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, cx = 0, cz = 0;
    const m = a.ring.length / 2;
    for (let i = 0; i < a.ring.length; i += 2) {
      const x = a.ring[i], z = a.ring[i + 1];
      cx += x; cz += z;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const area = (maxX - minX) * (maxZ - minZ);
    lawns.push({
      name: a.name, ring: a.ring, minX, maxX, minZ, maxZ, x: cx / m, z: cz / m,
      count: a.name === 'Tech Green' ? 14 : Math.max(2, Math.min(7, Math.round(area / 1500))),
      members: [],
    });
  }
  return lawns;
}

/** Random point inside a lawn's ring (rejection sampling), or null. */
export function sampleLawn(lawn, rng, col) {
  for (let k = 0; k < 20; k++) {
    const x = lawn.minX + (lawn.maxX - lawn.minX) * rng();
    const z = lawn.minZ + (lawn.maxZ - lawn.minZ) * rng();
    if (!pointInRing(x, z, lawn.ring)) continue;
    if (col.buildingAt(x, z)) continue;
    if (col.circlesNear(x, z, 1.2).length) continue;
    return { x, z };
  }
  return null;
}
