// Stinger bus routes for the traffic sim: matching each real route line onto the road graph as a
// closed loop of edge steps, placing its stops on that loop, and making a bus pull in and dwell at
// each stop. Buses are ordinary sim vehicles (they queue at lights and follow cars) with `v.route`.
//
// Route definition (src/data/stinger.json): { id, name, color, buses, path: [x, z, ...] (closed
//   loop, real street line), stops: [{ id, name, x, z }] (in service order) }
// Route object:   { id, name, color, def, path, steps, stepStart, stops, stopList, length, match }
//   steps[i]      { edge, forward } — the loop the buses drive
//   stepStart[i]  distance along the loop where step i starts (s = 0 on its edge)
//   stops[i]      stops on step i, sorted along the lane
//   stopList      every stop in service order (as TransLoc lists them): { id, name, x, z (shelter, on the kerb), ax, az (where a
//                 rider steps out), yaw (shelter faces the road), s, step, pos (along the loop), index, route }
//   match         share of the real line that the driven loop covers (1 = perfect)
// Bus state (on the vehicle): v.route, v.ri (step index), v.atStop (stop while dwelling, else null),
//   v.lastStop (most recent stop served), v.hold (seconds of extra dwell requested, e.g. while the
//   player boards), v.dwell, v.fast (the player's bus: quicker, shorter dwells), v.pullOver (a rider
//   wants off between stops, or 'gtpd': GTPD pulled it over, which also eases it to the kerb: halt
//   where it is until cleared).
import { T_BUS } from './models.js';
import { B_COMF, BUS_V, BUS_RIDE_V, idm } from './vehicles.js';

export const DWELL_TIME = 7;
const RIDE_DWELL = 2; // s: the player's bus doesn't hang about
const PULL_OVER_DECEL = 3.6; // m/s²
const MATCH_R = 14; // an edge point this close to the line, heading the same way, is "on the route"
const WAYPOINT_EVERY = 55; // m between anchor points taken along the line
const CELL = 40;
const _lp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _pt = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

/** Acceleration cap that brings a bus to rest at its next unserved stop and holds it there. */
export function busStopAccel(v, acc, dt) {
  if (v.pullOver) {
    // a rider wants off right here: firm but not violent braking, then wait
    v.atStop = null;
    return Math.min(acc, v.v > 0.3 ? -PULL_OVER_DECEL : -B_COMF);
  }
  const stops = v.route.stops[v.ri];
  if (!stops) {
    v.atStop = null;
    return acc;
  }
  for (let k = 0; k < stops.length; k++) {
    const stop = stops[k];
    if (v.servedStop === stop) continue;
    const gap = stop.s - v.s;
    if (gap < -1) continue;
    if (gap < 1.2 && v.v < 0.4) {
      v.atStop = stop;
      v.dwell += dt;
      if (v.hold > 0) v.hold -= dt;
      else if (v.dwell > (v.fast ? RIDE_DWELL : DWELL_TIME)) {
        v.dwell = 0;
        v.servedStop = stop;
        v.lastStop = stop;
        v.atStop = null;
      }
      return Math.min(acc, -B_COMF);
    }
    return Math.min(acc, idm(v.v, v.fast ? BUS_RIDE_V : BUS_V, gap + 0.3, v.v, 0.3, 0.6));
  }
  v.atStop = null;
  return acc;
}

/** Segment grid over a polyline, for "how far is this point from the line, going this way?". */
class LineIndex {
  constructor(path) {
    this.p = path;
    this.grid = new Map();
    for (let i = 0; i + 3 < path.length; i += 2) {
      const x0 = Math.min(path[i], path[i + 2]) - MATCH_R, x1 = Math.max(path[i], path[i + 2]) + MATCH_R;
      const z0 = Math.min(path[i + 1], path[i + 3]) - MATCH_R, z1 = Math.max(path[i + 1], path[i + 3]) + MATCH_R;
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
        for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
          const k = cx * 4096 + cz;
          let a = this.grid.get(k);
          if (!a) this.grid.set(k, (a = []));
          a.push(i);
        }
      }
    }
  }

  /** Distance from (x, z) to the nearest part of the line running along (dx, dz) (Infinity if none). */
  dist(x, z, dx, dz) {
    const segs = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (!segs) return Infinity;
    const p = this.p;
    let best = Infinity;
    for (const i of segs) {
      const ax = p[i], az = p[i + 1];
      const sx = p[i + 2] - ax, sz = p[i + 3] - az;
      const l2 = sx * sx + sz * sz;
      if (l2 < 1e-6) continue;
      const l = Math.sqrt(l2);
      if ((sx * dx + sz * dz) / l < 0.6) continue;
      let t = ((x - ax) * sx + (z - az) * sz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - ax - sx * t, z - az - sz * t);
      if (d < best) best = d;
    }
    return best;
  }
}

/** A* over the road graph with a cost that depends on the direction an edge is travelled. */
function routeDir(g, from, to, cost) {
  if (from === to) return [];
  const nodes = g.nodes;
  const target = nodes[to];
  const best = new Map([[from, 0]]);
  const came = new Map();
  const open = [[Math.hypot(nodes[from].x - target.x, nodes[from].z - target.z), from]];
  const closed = new Set();
  while (open.length) {
    // small graphs per call: a sorted-insert open list is plenty
    const [, cur] = open.shift();
    if (cur === to) break;
    if (closed.has(cur)) continue;
    closed.add(cur);
    const gc = best.get(cur);
    for (const ei of nodes[cur].edges) {
      const e = g.edges[ei];
      const forward = e.a === cur;
      if (!forward && e.oneway) continue;
      const nxt = forward ? e.b : e.a;
      const c = gc + cost(e, forward);
      if (c < (best.get(nxt) ?? Infinity)) {
        best.set(nxt, c);
        came.set(nxt, { edge: e, forward, prev: cur });
        const n = nodes[nxt];
        const f = c + Math.hypot(n.x - target.x, n.z - target.z);
        let lo = 0, hi = open.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (open[mid][0] < f) lo = mid + 1;
          else hi = mid;
        }
        open.splice(lo, 0, [f, nxt]);
      }
    }
  }
  if (!came.has(to)) return null;
  const path = [];
  for (let cur = to; cur !== from; ) {
    const c = came.get(cur);
    path.push({ edge: c.edge, forward: c.forward });
    cur = c.prev;
  }
  return path.reverse();
}

/** Turn a real route line into a closed loop of road-graph steps that follows it street by street. */
function matchLoop(g, path) {
  const line = new LineIndex(path);
  const scores = new Map();
  // share of an edge (travelled one way) that runs along the line
  const score = (e, forward) => {
    const key = e.index * 2 + (forward ? 1 : 0);
    let s = scores.get(key);
    if (s !== undefined) return s;
    const n = Math.max(2, Math.ceil(e.len / 8));
    let hit = 0;
    for (let k = 0; k <= n; k++) {
      g.pointAt(e, (e.len * k) / n, _pt);
      const f = forward ? 1 : -1;
      if (line.dist(_pt.x, _pt.z, _pt.dx * f, _pt.dz * f) < MATCH_R) hit++;
    }
    s = hit / (n + 1);
    scores.set(key, s);
    return s;
  };
  const cost = (e, forward) => {
    const s = score(e, forward);
    const off = 1 - s;
    return e.len * (1 + 40 * off * off) * (e.kind.startsWith('motorway') && s < 0.8 ? 1e4 : 1);
  };

  // anchors: edges the line clearly runs along, in order, each with its travel direction
  const anchors = [];
  let acc = WAYPOINT_EVERY;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const ax = path[i], az = path[i + 1];
    const sx = path[i + 2] - ax, sz = path[i + 3] - az;
    const l = Math.hypot(sx, sz);
    if (l < 1e-3) continue;
    for (let t = WAYPOINT_EVERY - acc; t < l; t += WAYPOINT_EVERY) {
      const x = ax + (sx * t) / l, z = az + (sz * t) / l;
      const hit = g.nearestEdge(x, z, 18, (e) => !e.kind.startsWith('motorway'));
      if (!hit || hit.d < 8 || hit.d > hit.edge.len - 8) continue;
      g.pointAt(hit.edge, hit.d, _pt);
      const dot = (_pt.dx * sx + _pt.dz * sz) / l;
      if (Math.abs(dot) < 0.6) continue;
      const forward = dot > 0;
      if (!forward && hit.edge.oneway) continue;
      const last = anchors[anchors.length - 1];
      if (last && last.edge === hit.edge && last.forward === forward) continue;
      anchors.push({ edge: hit.edge, forward });
    }
    acc = (acc + l) % WAYPOINT_EVERY;
  }
  // the line ends where it starts: drop closing anchors that repeat the opening ones
  const same = (a, b) => a.edge === b.edge && a.forward === b.forward;
  while (anchors.length > 3 && anchors.slice(0, 4).some((a) => same(a, anchors[anchors.length - 1]))) anchors.pop();
  if (anchors.length < 3) return null;
  const startOf = (st) => (st.forward ? st.edge.a : st.edge.b);
  const endOf = (st) => (st.forward ? st.edge.b : st.edge.a);
  const steps = [];
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const prev = steps[steps.length - 1] || anchors[anchors.length - 1];
    const seg = routeDir(g, endOf(prev), startOf(a), cost);
    if (!seg) return null;
    steps.push(...seg, a);
  }
  // close the loop back into the first anchor
  const tail = routeDir(g, endOf(steps[steps.length - 1]), startOf(steps[0]), cost);
  if (!tail) return null;
  steps.push(...tail);
  return steps;
}

/** Share of the line (sampled every 10 m) lying within 15 m of the driven loop. */
function coverage(g, path, steps) {
  const pts = [];
  for (const st of steps) {
    const e = st.edge;
    for (let d = 0; d <= e.len; d += 6) {
      g.pointAt(e, d, _pt);
      pts.push(_pt.x, _pt.z);
    }
  }
  const idx = new Map();
  for (let i = 0; i < pts.length; i += 2) {
    const k = Math.floor(pts[i] / 20) * 4096 + Math.floor(pts[i + 1] / 20);
    if (!idx.has(k)) idx.set(k, []);
    idx.get(k).push(i);
  }
  let n = 0, ok = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const l = Math.hypot(path[i + 2] - path[i], path[i + 3] - path[i + 1]);
    for (let t = 0; t < l; t += 10) {
      const x = path[i] + ((path[i + 2] - path[i]) * t) / l;
      const z = path[i + 1] + ((path[i + 3] - path[i + 1]) * t) / l;
      n++;
      const cx = Math.floor(x / 20), cz = Math.floor(z / 20);
      let hit = false;
      for (let a = -1; a <= 1 && !hit; a++) {
        for (let b = -1; b <= 1 && !hit; b++) {
          for (const j of idx.get((cx + a) * 4096 + cz + b) || []) {
            if (Math.hypot(pts[j] - x, pts[j + 1] - z) < 15) {
              hit = true;
              break;
            }
          }
        }
      }
      if (hit) ok++;
    }
  }
  return n ? ok / n : 0;
}

/** Put each real stop on the loop, in service order, on the right-hand kerb. */
function placeStops(sim, route, defStops) {
  const net = sim.net;
  const g = sim.graph;
  const { steps, stepStart } = route;
  const n = steps.length;
  const stops = steps.map(() => null);
  const stopList = [];
  let cursor = 0;
  let cursorS = -1e9;
  for (const ds of defStops) {
    // score every step: distance to the stop, plus penalties for the far side / too short to stop on
    // (a stop on a turnaround the road graph lacks falls back to the nearest street the bus does use)
    const cand = [];
    let min = Infinity;
    for (let reach = 45; reach <= 90 && !cand.length; reach += 45) {
      for (let k = 0; k < n; k++) {
        const j = (cursor + k) % n;
        const st = steps[j];
        const e = st.edge;
        const dir = st.forward ? 1 : -1;
        const s0 = net.sStart(e, dir) + 8, s1 = net.sEnd(e, dir) - 4;
        const hit = g.nearestEdge(ds.x, ds.z, reach, (c) => c === e);
        if (!hit) continue;
        let s = dir > 0 ? hit.d : e.len - hit.d;
        if (k === 0 && s < cursorS + 5) continue;
        net.lanePoint(e, dir, s, 0, _lp);
        const right = (ds.x - _lp.x) * -_lp.tz + (ds.z - _lp.z) * _lp.tx > 0;
        const score = hit.dist + (right || e.oneway ? 0 : 12) + (s1 - s0 < 6 ? 25 : 0);
        s = Math.min(s1, Math.max(s0, s));
        cand.push({ j, s, score });
        if (score < min) min = score;
      }
    }
    if (!cand.length) continue;
    const pick = cand.find((c) => c.score <= min + 8);
    const st = steps[pick.j];
    const e = st.edge;
    const dir = st.forward ? 1 : -1;
    const kerb = e.width / 2;
    // the bus centre halts at s; the shelter sits by the front door
    net.lanePoint(e, dir, pick.s + 3, kerb + 1.8, _lp);
    const stop = { id: ds.id, name: ds.name, x: _lp.x, z: _lp.z, yaw: Math.atan2(_lp.tz, -_lp.tx), ax: 0, az: 0, s: pick.s, step: pick.j, pos: stepStart[pick.j] + pick.s, index: 0, route, stop: null };
    net.lanePoint(e, dir, pick.s + 3.5, kerb + 0.9, _lp);
    stop.ax = _lp.x;
    stop.az = _lp.z;
    (stops[pick.j] || (stops[pick.j] = [])).push(stop);
    stopList.push(stop);
    cursor = pick.j;
    cursorS = pick.s;
  }
  for (const list of stops) if (list) list.sort((a, b) => a.s - b.s);
  stopList.forEach((s, i) => (s.index = i));
  route.stops = stops;
  route.stopList = stopList;
}

/**
 * Put a replacement bus on `route` in the middle of the biggest gap between its buses, somewhere the
 * player can't see it appear (> minD away and out of view). Returns the vehicle or null (try later).
 */
export function spawnRouteBus(sim, route, px, pz, minD = 200) {
  const { steps, stepStart, length } = route;
  const net = sim.net;
  const at = sim.vehicles.filter((v) => v.route === route).map((v) => stepStart[v.ri] + v.s).sort((a, b) => a - b);
  let target = Math.random() * length;
  if (at.length) {
    let best = -1;
    for (let i = 0; i < at.length; i++) {
      const a = at[i];
      const b = i + 1 < at.length ? at[i + 1] : at[0] + length;
      if (b - a > best) {
        best = b - a;
        target = (a + (b - a) / 2) % length;
      }
    }
  }
  let i0 = 0;
  while (i0 + 1 < steps.length && stepStart[i0 + 1] <= target) i0++;
  for (let k = 0; k < steps.length; k++) {
    // search outward from the target, alternating ahead / behind
    const off = k % 2 ? (k + 1) / 2 : -k / 2;
    const ri = (((i0 + off) % steps.length) + steps.length) % steps.length;
    const st = steps[ri];
    const dir = st.forward ? 1 : -1;
    const s0 = net.sStart(st.edge, dir) + 4;
    const s1 = net.sEnd(st.edge, dir) - 8;
    if (s1 - s0 < 2) continue;
    const s = (s0 + s1) / 2;
    net.lanePoint(st.edge, dir, s, 0, _lp);
    const d = Math.hypot(_lp.x - px, _lp.z - pz);
    if (d < minD || (d < 360 && sim.inView(_lp.x, _lp.z))) continue;
    if (!sim._laneFree(st.edge.index * 2 + (dir > 0 ? 1 : 0), 0, s, 16)) continue;
    const v = sim.spawn(T_BUS, st.edge, dir, s, 0, { route, ri, speedF: 1, aggressive: false });
    if (v) return v;
  }
  return null;
}

/** Build the loops for each route definition and put its buses on them, evenly spaced. */
export function buildBusRoutes(sim, defs) {
  const g = sim.graph;
  const net = sim.net;
  const routes = [];
  for (const def of defs) {
    const path = Float32Array.from(def.path);
    const steps = matchLoop(g, path);
    if (!steps || steps.length < 3) continue;
    const stepStart = new Float32Array(steps.length);
    let length = 0;
    steps.forEach((st, i) => {
      stepStart[i] = length;
      length += st.edge.len;
    });
    const route = { id: def.id, name: def.name, color: def.color || '#eaaa00', def, path, steps, stepStart, stops: null, stopList: null, length, match: coverage(g, path, steps) };
    placeStops(sim, route, def.stops || []);
    routes.push(route);

    const count = def.buses || 1;
    for (let b = 0; b < count; b++) {
      const target = (length * b) / count;
      let i0 = 0;
      while (i0 + 1 < steps.length && stepStart[i0 + 1] <= target) i0++;
      for (let tries = 0; tries < steps.length; tries++) {
        const ri = (i0 + tries) % steps.length;
        const st = steps[ri];
        const dir = st.forward ? 1 : -1;
        const s0 = net.sStart(st.edge, dir) + 4;
        const s1 = net.sEnd(st.edge, dir) - 8;
        if (s1 - s0 < 2) continue;
        const s = (s0 + s1) / 2;
        if (!sim._laneFree(st.edge.index * 2 + (dir > 0 ? 1 : 0), 0, s, 16)) continue;
        if (sim.spawn(T_BUS, st.edge, dir, s, 0, { route, ri, speedF: 1, aggressive: false })) break;
      }
    }
  }
  sim.busRoutes = (sim.busRoutes || []).concat(routes);
  return routes;
}
