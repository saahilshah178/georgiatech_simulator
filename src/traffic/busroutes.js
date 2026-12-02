// Stinger bus routes for the traffic sim: building closed loops along the road graph, placing the
// stops on them, and making a bus pull in and dwell at each stop. Buses are ordinary sim vehicles
// (they queue at lights and follow cars) with `v.route` set.
//
// Route definition: { name, color, buses, waypoints: [[x, z], ...], stops?: [{ x, z, name, id }] }
//   waypoints  ordered points the loop passes through (routed along streets between them)
//   stops      explicit stop positions; without them the mapped bus stops along the route are used
// Route object:   { name, color, def, steps, stops, stopList, length }
//   stops[i]      stop objects on step i, sorted along the lane: { s, x, z, name, id, index }
//   stopList      every stop in travel order
// Bus state (on the vehicle): v.route, v.ri (step index), v.atStop (stop object while dwelling, else
//   null), v.lastStop (most recent stop served), v.hold (seconds of extra dwell requested, e.g.
//   while the player boards), v.dwell.
import { T_BUS } from './models.js';
import { B_COMF, idm } from './vehicles.js';

export const DWELL_TIME = 6;
const _lp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

/** Acceleration cap that brings a bus to rest at its next unserved stop and holds it there. */
export function busStopAccel(v, acc, dt) {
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
      else if (v.dwell > DWELL_TIME) {
        v.dwell = 0;
        v.servedStop = stop;
        v.lastStop = stop;
        v.atStop = null;
      }
      return Math.min(acc, -B_COMF);
    }
    return Math.min(acc, idm(v.v, 11, gap + 0.3, v.v, 0.3, 0.6));
  }
  v.atStop = null;
  return acc;
}

/** Build closed bus loops through each definition's waypoints and put its buses on them. */
export function buildBusRoutes(sim, defs) {
  const g = sim.graph;
  const net = sim.net;
  const cost = (e) => e.len * (e.kind.startsWith('motorway') ? 1e4 : e.kind === 'service' ? 40 : e.kind === 'residential' ? 1.6 : 1);
  const drivable = (n) => n.edges.some((ei) => g.edges[ei].kind !== 'service' && !g.edges[ei].kind.startsWith('motorway'));
  const routes = [];
  for (const def of defs) {
    const wps = def.waypoints.map(([x, z]) => {
      let best = null;
      let bd = 60 * 60;
      for (const n of g.nodes) {
        const d = (n.x - x) ** 2 + (n.z - z) ** 2;
        if (d < bd && drivable(n)) {
          bd = d;
          best = n;
        }
      }
      return best;
    });
    if (wps.some((n) => !n)) continue;
    const steps = [];
    let ok = true;
    for (let i = 0; i < wps.length; i++) {
      const seg = g.route(wps[i].index, wps[(i + 1) % wps.length].index, cost);
      if (!seg) {
        ok = false;
        break;
      }
      steps.push(...seg);
    }
    if (!ok || steps.length < 3) continue;

    const stops = steps.map(() => null);
    const placed = [];
    const stepOf = new Map();
    steps.forEach((st, i) => stepOf.has(st.edge) || stepOf.set(st.edge, i));
    const explicit = !!def.stops;
    for (const bs of def.stops || sim.world.data.busStops) {
      const hit = g.nearestEdge(bs.x, bs.z, explicit ? 40 : 26, (c) => stepOf.has(c));
      if (!hit) continue;
      const best = stepOf.get(hit.edge);
      const st = steps[best];
      const bestS = st.forward ? hit.d : st.edge.len - hit.d;
      const dir = st.forward ? 1 : -1;
      if (!explicit) {
        // a mapped stop must be on the bus's side of the road, and not right next to another
        net.lanePoint(st.edge, dir, bestS, 0, _lp);
        if ((bs.x - _lp.x) * -_lp.tz + (bs.z - _lp.z) * _lp.tx < -2 && !st.edge.oneway) continue;
        if (placed.some((p) => Math.hypot(p.x - bs.x, p.z - bs.z) < 80)) continue;
      }
      const s = Math.min(net.sEnd(st.edge, dir) - 4, Math.max(net.sStart(st.edge, dir) + 8, bestS));
      placed.push(bs);
      (stops[best] || (stops[best] = [])).push({ s, x: bs.x, z: bs.z, name: bs.name || 'Bus stop', id: bs.id ?? placed.length, index: 0 });
    }
    const stopList = [];
    for (const list of stops) {
      if (!list) continue;
      list.sort((a, b) => a.s - b.s);
      for (const stop of list) {
        stop.index = stopList.length;
        stopList.push(stop);
      }
    }
    const route = { name: def.name, color: def.color || '#eaaa00', def, steps, stops, stopList, length: steps.reduce((n, st) => n + st.edge.len, 0) };
    routes.push(route);
    for (let b = 0; b < (def.buses || 1); b++) {
      for (let tries = 0; tries < steps.length; tries++) {
        const ri = (Math.floor((steps.length * b) / (def.buses || 1)) + tries) % steps.length;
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
