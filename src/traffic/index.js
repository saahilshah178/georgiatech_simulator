// Traffic: signals, NPC cars, Stinger buses, Connector flow, parked cars, red-light enforcement, GTPD.
//
// ── Public API (world.traffic) ──────────────────────────────────────────────────────────────
//  signalState(edge, towardNodeIndex)  'green' | 'yellow' | 'red' | null for a road-graph edge
//                                      travelled toward the given node index
//  pedSignal(x, z)                     'walk' | 'dontwalk' | null for a pedestrian at (x,z) about to
//                                      cross the nearest signalised road ('walk' = its traffic has red)
//  signalAhead(x, z, dirX, dirZ)       {state, dist, x, z} | null: nearest signal stop line the heading
//                                      is approaching (shared object, copy what you keep)
//  heat                                wanted level 0..5 (2+ starts a GTPD chase)
//  chasing                             true while GTPD is in pursuit
//  vehicles                            live array of NPC vehicles ({x,y,z,yaw,v,type,hw,hz,...})
//  perf                                {avgMs} rolling average cost of update()
//
// Every moving vehicle is registered in world.dynamics (kind 'car' | 'bus' | 'police').
// Events emitted: traffic:redlight, traffic:crash, police:chase, toast, sfx ('honk', 'crashMetal'),
//   sfx:loop / sfx:stop ('siren'), map:marker / map:clear (group 'gtpd').
// Events consumed: player:bump.
import { RoadNet } from './roadnet.js';
import { Signals } from './signals.js';
import { VehicleSim } from './vehicles.js';
import { placeParkedCars } from './parked.js';
import { Enforcement } from './police.js';

// Stinger-style loops (world x,z waypoints; routed along the road graph)
const BUS_ROUTES = [
  { name: 'Red Route', buses: 2, waypoints: [[265, -136], [-119, -282], [-555, -46], [-254, 255], [37, 369], [256, 198]] },
  { name: 'Tech Square', buses: 1, waypoints: [[713, -126], [565, -129], [547, -644], [678, -642]] }, // 5th St bridge, Williams, 10th, Spring
  { name: 'North Ave / Techwood', buses: 1, waypoints: [[411, 487], [91, 483], [147, 197], [418, 198]] },
];

export function createTraffic(world) {
  if (!world.graph?.road?.edges?.length) return null;
  const net = new RoadNet(world.graph.road);
  const signals = new Signals(world, net);
  const sim = new VehicleSim(world, net, signals);
  const parked = placeParkedCars(world, sim);
  sim.addBusRoutes(BUS_ROUTES);
  const police = new Enforcement(world, sim, signals);
  world.scene.add(signals.group, sim.group);

  const perf = { avgMs: 0, lastMs: 0, parked };
  return {
    signals,
    sim,
    police,
    perf,
    vehicles: sim.vehicles,
    get heat() {
      return police.heat;
    },
    get chasing() {
      return police.chase;
    },
    signalState: (edge, towardNodeIndex) => signals.signalState(edge, towardNodeIndex),
    pedSignal: (x, z) => signals.pedSignal(x, z),
    signalAhead: (x, z, dirX, dirZ) => signals.signalAhead(x, z, dirX, dirZ),
    update(dt) {
      const t0 = performance.now();
      sim.cullParked(world.camera.position);
      if (dt > 0) {
        signals.update();
        police.update(dt);
        sim.update(dt);
      }
      const ms = performance.now() - t0;
      perf.lastMs = ms;
      perf.avgMs += (ms - perf.avgMs) * 0.02;
    },
  };
}
