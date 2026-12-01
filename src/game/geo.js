// Map lookups shared by missions / collectibles: find places by name, route along the graphs,
// resample polylines. Everything works on real map data and returns null when a lookup fails.
import { pointInRing } from '../core/math.js';

/** Largest building whose name matches (exact string first, then regex / substring). */
export function findBuilding(world, name) {
  const list = world.data.buildings;
  const test = typeof name === 'string' ? (n) => n === name : (n) => name.test(n);
  let best = null;
  for (const b of list) {
    if (!b.name || b.hidden || !test(b.name)) continue;
    if (!best || b.area > best.area) best = b;
  }
  return best;
}

/** Tallest building part whose name matches (for rooftop targets). */
export function findTallest(world, name) {
  let best = null;
  for (const b of world.data.buildings) {
    if (b.name !== name || b.hidden) continue;
    if (!best || b.top > best.top) best = b;
  }
  return best;
}

export function findArea(world, name) {
  const a = world.data.areas.find((r) => r.name === name);
  if (!a) return null;
  return { ...ringCentroid(a.ring), ring: a.ring, area: a };
}

export function findPoi(world, name) {
  return world.data.pois.find((p) => p.name === name) || null;
}

export function ringCentroid(ring) {
  let x = 0, z = 0;
  const n = ring.length / 2;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    z += ring[i + 1];
  }
  return { x: x / n, z: z / n };
}

/** A point on the roof of a building: centroid if it is inside the footprint, else a vertex pulled inward. */
export function roofPoint(world, b) {
  const col = world.collision;
  let x = b.x, z = b.z;
  if (!pointInRing(x, z, b.ring)) {
    // walk from the first vertex toward the centroid until we're inside
    for (let t = 0.1; t < 1; t += 0.1) {
      const vx = b.ring[0] + (b.x - b.ring[0]) * t;
      const vz = b.ring[1] + (b.z - b.ring[1]) * t;
      if (pointInRing(vx, vz, b.ring)) {
        x = vx;
        z = vz;
        break;
      }
    }
  }
  return { x, z, y: col.groundAt(x, z, Infinity) };
}

/** Nearest point on a graph (optionally filtered) → {x, y, z, edge, d} or null. */
export function snapToGraph(graph, x, z, maxDist = 80, filter = null) {
  const e = graph.nearestEdge(x, z, maxDist, filter);
  if (!e) return null;
  const p = graph.pointAt(e.edge, e.d, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
  return { x: p.x, y: p.y, z: p.z, edge: e.edge, d: e.d };
}

/** Nearest graph node to (x,z) that has at least one edge passing `filter`. */
function nearestNode(graph, x, z, filter) {
  let best = null;
  let bd = Infinity;
  for (const n of graph.nodes) {
    if (filter && !n.edges.some((ei) => filter(graph.edges[ei]))) continue;
    const d = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best && bd < 150 * 150 ? best : null;
}

/**
 * Shortest route between two points along a graph → flat polyline {pts:[x,y,z,...], len} or null.
 * `costFn(edge)` can bias the route; `nodeFilter(edge)` limits which nodes may start/end it.
 */
export function routeBetween(graph, ax, az, bx, bz, costFn = null, nodeFilter = null) {
  const a = nearestNode(graph, ax, az, nodeFilter);
  const b = nearestNode(graph, bx, bz, nodeFilter);
  if (!a || !b || a === b) return null;
  const route = graph.route(a.index, b.index, costFn);
  if (!route || !route.length) return null;
  const pts = [];
  for (const { edge, forward } of route) {
    const n = edge.pts.length / 2;
    for (let k = 0; k < n; k++) {
      const i = forward ? k : n - 1 - k;
      if (pts.length && k === 0) continue; // shared node
      pts.push(edge.pts[i * 2], edge.y[i], edge.pts[i * 2 + 1]);
    }
  }
  return { pts, len: polyLength(pts), startNode: a, endNode: b };
}

export function polyLength(pts) {
  let len = 0;
  for (let i = 3; i < pts.length; i += 3) len += Math.hypot(pts[i] - pts[i - 3], pts[i + 2] - pts[i - 1]);
  return len;
}

/** Points every `step` metres along a [x,y,z,...] polyline (excluding the start), always including the end. */
export function resample(pts, step) {
  const out = [];
  let acc = 0;
  let next = step;
  for (let i = 3; i < pts.length; i += 3) {
    const x0 = pts[i - 3], y0 = pts[i - 2], z0 = pts[i - 1];
    const x1 = pts[i], y1 = pts[i + 1], z1 = pts[i + 2];
    const seg = Math.hypot(x1 - x0, z1 - z0);
    if (seg < 1e-6) continue;
    while (acc + seg >= next) {
      const t = (next - acc) / seg;
      out.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, dx: (x1 - x0) / seg, dz: (z1 - z0) / seg });
      next += step;
    }
    acc += seg;
  }
  const n = pts.length;
  const last = out[out.length - 1];
  const ex = pts[n - 3], ey = pts[n - 2], ez = pts[n - 1];
  if (!last || Math.hypot(last.x - ex, last.z - ez) > step * 0.4) {
    out.push({ x: ex, y: ey, z: ez, dx: last ? last.dx : 0, dz: last ? last.dz : 1 });
  } else {
    last.x = ex;
    last.y = ey;
    last.z = ez;
  }
  return out;
}

/** Seeded PRNG (mulberry32) so placements are identical on every run. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random point inside a polygon ring (rejection sampling in its bounding box). */
export function pointInArea(ring, rand) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    minX = Math.min(minX, ring[i]);
    maxX = Math.max(maxX, ring[i]);
    minZ = Math.min(minZ, ring[i + 1]);
    maxZ = Math.max(maxZ, ring[i + 1]);
  }
  for (let k = 0; k < 40; k++) {
    const x = minX + rand() * (maxX - minX);
    const z = minZ + rand() * (maxZ - minZ);
    if (pointInRing(x, z, ring)) return { x, z };
  }
  return null;
}
