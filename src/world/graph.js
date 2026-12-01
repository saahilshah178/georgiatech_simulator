// Routable graphs built from the OSM ways.
//
//   world.graph.road : drivable streets (cars, buses, the Wreck)
//   world.graph.ped  : footpaths, sidewalks, crossings, steps + quiet streets
//
// A graph has `nodes` and `edges`. An edge is a polyline between two nodes:
//   edge = { index, a, b, way, pts:Float32Array[x,z,...], cum:Float32Array, len, oneway, width, lanes, kind, name, bridge, y:Float32Array }
//   node = { index, x, z, y, edges:[edgeIndex...], signal:null|object, crossing:bool, stop:bool }
// `edge.y[i]` is the surface height at each polyline point (bridge-aware).

const DRIVABLE = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link',
  'tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'busway',
]);
const WALKABLE_ROADS = new Set(['residential', 'unclassified', 'living_street', 'service', 'pedestrian', 'tertiary']);

export class Graph {
  constructor() {
    this.nodes = [];
    this.edges = [];
    this._cell = 60;
    this._grid = new Map();
  }

  _key(cx, cz) {
    return cx * 4096 + cz;
  }

  _index() {
    const cs = this._cell;
    for (const e of this.edges) {
      const seen = new Set();
      for (let i = 0; i < e.pts.length; i += 2) {
        const k = this._key(Math.floor(e.pts[i] / cs) + 2048, Math.floor(e.pts[i + 1] / cs) + 2048);
        if (seen.has(k)) continue;
        seen.add(k);
        let arr = this._grid.get(k);
        if (!arr) this._grid.set(k, (arr = []));
        arr.push(e);
      }
    }
  }

  /** Position at distance d along an edge (from node a). Writes {x,y,z,dx,dz} into out. */
  pointAt(edge, d, out) {
    const cum = edge.cum;
    const n = cum.length;
    if (d <= 0) d = 0;
    if (d >= edge.len) d = edge.len;
    // binary search for the segment
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const segLen = cum[hi] - cum[lo] || 1e-6;
    const t = (d - cum[lo]) / segLen;
    const p = edge.pts;
    const ax = p[lo * 2], az = p[lo * 2 + 1], bx = p[hi * 2], bz = p[hi * 2 + 1];
    out.x = ax + (bx - ax) * t;
    out.z = az + (bz - az) * t;
    out.y = edge.y[lo] + (edge.y[hi] - edge.y[lo]) * t;
    out.dx = (bx - ax) / segLen;
    out.dz = (bz - az) / segLen;
    return out;
  }

  /**
   * Nearest edge to (x,z) within maxDist. Returns {edge, d (distance along), dist, x, z} or null.
   * `filter(edge)` can reject edges.
   */
  nearestEdge(x, z, maxDist = 60, filter = null) {
    const cs = this._cell;
    const r = Math.ceil(maxDist / cs);
    const cx0 = Math.floor(x / cs) + 2048;
    const cz0 = Math.floor(z / cs) + 2048;
    let best = null;
    let bestD2 = maxDist * maxDist;
    const seen = new Set();
    for (let cz = cz0 - r; cz <= cz0 + r; cz++) {
      for (let cx = cx0 - r; cx <= cx0 + r; cx++) {
        const arr = this._grid.get(this._key(cx, cz));
        if (!arr) continue;
        for (const e of arr) {
          if (seen.has(e.index)) continue;
          seen.add(e.index);
          if (filter && !filter(e)) continue;
          const p = e.pts;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
            const dx = bx - ax, dz = bz - az;
            const l2 = dx * dx + dz * dz;
            let t = l2 > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const qx = ax + dx * t, qz = az + dz * t;
            const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
            if (d2 < bestD2) {
              bestD2 = d2;
              best = best || {};
              best.edge = e;
              best.d = e.cum[i / 2] + Math.sqrt(l2) * t;
              best.x = qx;
              best.z = qz;
            }
          }
        }
      }
    }
    if (best) best.dist = Math.sqrt(bestD2);
    return best;
  }

  nearestNode(x, z, maxDist = 80) {
    let best = null;
    let bd = maxDist * maxDist;
    for (const n of this.nodes) {
      const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  /** The node at the other end of an edge. */
  other(edge, nodeIndex) {
    return edge.a === nodeIndex ? edge.b : edge.a;
  }

  /** A* shortest path between node indices; returns array of {edge, forward} or null. */
  route(from, to, costFn = null) {
    if (from === to) return [];
    const nodes = this.nodes;
    const target = nodes[to];
    const open = new MinHeap();
    const g = new Map([[from, 0]]);
    const came = new Map();
    open.push(from, 0);
    let guard = 0;
    while (open.size && guard++ < 60000) {
      const cur = open.pop();
      if (cur === to) break;
      const gc = g.get(cur);
      for (const ei of nodes[cur].edges) {
        const e = this.edges[ei];
        const forward = e.a === cur;
        if (!forward && e.oneway) continue;
        const nxt = forward ? e.b : e.a;
        const cost = gc + (costFn ? costFn(e) : e.len);
        if (cost < (g.get(nxt) ?? Infinity)) {
          g.set(nxt, cost);
          came.set(nxt, { edge: e, forward, prev: cur });
          const n = nodes[nxt];
          open.push(nxt, cost + Math.hypot(n.x - target.x, n.z - target.z));
        }
      }
    }
    if (!came.has(to)) return null;
    const path = [];
    let cur = to;
    while (cur !== from) {
      const c = came.get(cur);
      path.push({ edge: c.edge, forward: c.forward });
      cur = c.prev;
    }
    return path.reverse();
  }
}

class MinHeap {
  constructor() {
    this.k = [];
    this.v = [];
  }
  get size() {
    return this.k.length;
  }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (v[p] <= v[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop() {
    const k = this.k, v = this.v;
    const top = k[0];
    const lk = k.pop();
    const lv = v.pop();
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < k.length && v[l] < v[m]) m = l;
        if (r < k.length && v[r] < v[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}

/** Surface height along a way (terrain, or the linear deck profile for bridge pieces). */
export function wayHeights(way, terrain) {
  const n = way.pts.length / 2;
  const y = new Float32Array(n);
  if (way.bridge && way.bridgeY) {
    let total = 0;
    const cum = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      total += Math.hypot(way.pts[i * 2] - way.pts[i * 2 - 2], way.pts[i * 2 + 1] - way.pts[i * 2 - 1]);
      cum[i] = total;
    }
    for (let i = 0; i < n; i++) {
      const t = total > 0 ? cum[i] / total : 0;
      y[i] = way.bridgeY[0] + (way.bridgeY[1] - way.bridgeY[0]) * t;
    }
  } else {
    for (let i = 0; i < n; i++) y[i] = terrain.heightAt(way.pts[i * 2], way.pts[i * 2 + 1]);
  }
  return y;
}

function build(ways, terrain) {
  const graph = new Graph();
  // how many times each shared map node is used -> where to split ways into edges
  const use = new Map();
  for (const w of ways) {
    const n = w.ni.length;
    for (let i = 0; i < n; i++) {
      const id = w.ni[i];
      if (id < 0) continue;
      const end = i === 0 || i === n - 1;
      use.set(id, (use.get(id) || 0) + (end ? 2 : 1));
    }
  }
  const nodeOf = new Map();
  const getNode = (id, x, z, y) => {
    if (id >= 0 && nodeOf.has(id)) return nodeOf.get(id);
    const node = { index: graph.nodes.length, id, x, z, y, edges: [], signal: null, crossing: false, stop: false };
    graph.nodes.push(node);
    if (id >= 0) nodeOf.set(id, node);
    return node;
  };
  for (const w of ways) {
    const n = w.ni.length;
    if (n < 2) continue;
    if (!w._y) w._y = wayHeights(w, terrain);
    let start = 0;
    for (let i = 1; i < n; i++) {
      const id = w.ni[i];
      const isNode = i === n - 1 || (id >= 0 && (use.get(id) || 0) > 1);
      if (!isNode) continue;
      const cnt = i - start + 1;
      const pts = new Float32Array(cnt * 2);
      const ys = new Float32Array(cnt);
      const cum = new Float32Array(cnt);
      let len = 0;
      for (let k = 0; k < cnt; k++) {
        const s = start + k;
        pts[k * 2] = w.pts[s * 2];
        pts[k * 2 + 1] = w.pts[s * 2 + 1];
        ys[k] = w._y[s];
        if (k > 0) len += Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]);
        cum[k] = len;
      }
      if (len > 0.05) {
        const a = getNode(w.ni[start], pts[0], pts[1], ys[0]);
        const b = getNode(id, pts[cnt * 2 - 2], pts[cnt * 2 - 1], ys[cnt - 1]);
        const edge = {
          index: graph.edges.length, a: a.index, b: b.index, way: w, pts, y: ys, cum, len,
          oneway: w.oneway, width: w.width, lanes: w.lanes, kind: w.kind, sub: w.sub, name: w.name, bridge: w.bridge,
        };
        graph.edges.push(edge);
        a.edges.push(edge.index);
        b.edges.push(edge.index);
      }
      start = i;
    }
  }
  graph._index();
  graph.nodeByMapId = nodeOf;
  return graph;
}

export function buildGraphs(data, terrain) {
  const roadWays = data.roads.filter((r) => DRIVABLE.has(r.kind));
  const road = build(roadWays, terrain);
  const pedWays = data.paths.filter((p) => !p.passage).concat(data.roads.filter((r) => WALKABLE_ROADS.has(r.kind)));
  const ped = build(pedWays, terrain);
  // tag nodes with traffic control from the map
  for (const s of data.signals) {
    const n = road.nodeByMapId.get(s.ni);
    if (n) n.signal = true;
  }
  for (const s of data.stops) {
    const n = road.nodeByMapId.get(s.ni);
    if (n) n.stop = true;
  }
  for (const c of data.crossings) {
    const n = road.nodeByMapId.get(c.ni);
    if (n) n.crossing = true;
    const p = ped.nodeByMapId.get(c.ni);
    if (p) {
      p.crossing = true;
      p.crossingSignal = c.signal;
    }
  }
  return { road, ped };
}
