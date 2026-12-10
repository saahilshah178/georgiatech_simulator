// Traffic: signals, NPC cars, Connector flow, parked cars, red-light enforcement, GTPD.
// (Stinger buses are added on top by traffic/buses.js through sim.addBusRoutes.)
//
// ── Public API (world.traffic) ──────────────────────────────────────────────────────────────
//  signalState(edge, towardNodeIndex)  'green' | 'yellow' | 'red' | null for a road-graph edge
//                                      travelled toward the given node index
//  pedSignal(x, z)                     'walk' | 'dontwalk' | null for a pedestrian at (x,z) about to
//                                      cross the nearest signalised road ('walk' = its traffic has red)
//  signalAhead(x, z, dirX, dirZ)       {state, dist, x, z} | null: nearest signal stop line the heading
//                                      is approaching (shared object, copy what you keep)
//  wanted                              { stars 0..5, state 'clear'|'wanted'|'searching'|'busted' }
//                                      (rules in police.js), updated in place
//  heat / chasing                      back-compat: stars, stars > 0
//  enterable(x, z, r, copR)            nearest takeable car within r (parked, or traffic that is nearly
//                                      stopped), or a GTPD cruiser within copR rolling slower than 9 m/s;
//                                      never a Stinger in service — see buses.js:
//                                      { kind:'traffic'|'parked', type, x, y, z, yaw, colour, ref } | null
//  takeVehicle(candidate)              removes it from traffic / the lot (reports the carjack to GTPD
//                                      through police.onCarjack(kind, isPolice), the crime hook for
//                                      taking any vehicle; kind 'traffic' | 'parked' | 'bus')
//                                      → { type, colour, mesh, hw, hz, h, police, bus } | null if it is gone.
//                                      A Stinger in service is taken with { kind:'bus', ref: vehicle, id }
//                                      (world.buses.steal does that and puts a replacement on the route).
//  releaseVehicle({type, colour, x, y, z, yaw})   leaves it parked there with collision (ignored while
//                                      GTPD is impounding the player's ride); a bus too
//  tickVehicles(dt)                    advance signals + vehicles only (while the bus tracker is open)
//  vehicles                            live array of NPC vehicles ({x,y,z,yaw,v,type,hw,hz,...})
//  perf                                {avgMs} rolling average cost of update()
//
// Every moving vehicle is registered in world.dynamics (kind 'car' | 'bus' | 'police').
// Events emitted: traffic:redlight, traffic:crash, police:chase, police:busted, police:escaped,
//   police:hit, police:miss, toast, hint, sfx,
//   sfx:loop / sfx:stop ('siren'), map:marker / map:clear (groups 'gtpd', 'bluelight').
//  bluelights                          the blue-light phones (traffic/bluelight.js): press E at one
//                                      and GTPD sends a cruiser
// Events consumed: player:bump, npc:hit.
import { RoadNet } from './roadnet.js';
import { Signals } from './signals.js';
import { VehicleSim } from './vehicles.js';
import { placeParkedCars, parkCar } from './parked.js';
import { Enforcement } from './police.js';
import { BlueLights } from './bluelight.js';
import { TYPES, T_BUS, T_POLICE, buildVehicleMesh } from './models.js';

export function createTraffic(world) {
  if (!world.graph?.road?.edges?.length) return null;
  const net = new RoadNet(world.graph.road);
  const signals = new Signals(world, net);
  const sim = new VehicleSim(world, net, signals);
  const parked = placeParkedCars(world, sim);
  const police = new Enforcement(world, sim, signals);
  const bluelights = new BlueLights(world, police);
  world.scene.add(signals.group, sim.group, police.group, bluelights.group);

  const perf = { avgMs: 0, lastMs: 0, parked };
  return {
    signals,
    sim,
    police,
    bluelights,
    perf,
    vehicles: sim.vehicles,
    wanted: police.wanted,
    get heat() {
      return police.wanted.stars;
    },
    get chasing() {
      return police.wanted.stars > 0;
    },
    signalState: (edge, towardNodeIndex) => signals.signalState(edge, towardNodeIndex),
    pedSignal: (x, z) => signals.pedSignal(x, z),
    signalAhead: (x, z, dirX, dirZ) => signals.signalAhead(x, z, dirX, dirZ),

    enterable(x, z, r = 3, copR = r) {
      const c = sim.nearestTakeable(x, z, r, copR);
      if (!c) return null;
      if (c.kind === 'parked') {
        const rec = c.rec;
        return { kind: 'parked', type: rec.type, name: TYPES[rec.type].name, x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw, colour: rec.colour, ref: rec };
      }
      const v = c.v;
      return { kind: 'traffic', type: v.type, name: TYPES[v.type].name, x: v.x, y: v.y, z: v.z, yaw: v.yaw, colour: v.colour, ref: v, id: v.id };
    },

    takeVehicle(c) {
      if (!c?.ref) return null;
      let type, colour;
      if (c.kind === 'parked') {
        if (!sim.removeParked(c.ref)) return null;
        ({ type, colour } = c.ref);
      } else {
        const v = c.ref;
        if (!v.active || v.id !== c.id) return null;
        if ((v.type === T_BUS || v.route) && c.kind !== 'bus') return null;
        ({ type, colour } = v);
        if (v.type === T_POLICE) police.dropUnit(v);
        sim.despawn(v);
      }
      const T = TYPES[type];
      const isPolice = type === T_POLICE;
      police.onCarjack(c.kind, isPolice);
      return { type, name: T.name, colour, mesh: buildVehicleMesh(type, colour), hw: T.hw, hz: T.hz, h: T.h, police: isPolice, bus: type === T_BUS };
    },

    releaseVehicle({ type, colour, x, y, z, yaw }) {
      if (police.impounding || !TYPES[type]) return null;
      if (sim.parkedRoom(type) <= 0) {
        const old = sim.farthestParked(type, x, z);
        if (old) sim.removeParked(old);
      }
      // on open ground sit it on the terrain (pitched to the slope); keep y on bridges / decks
      const onTerrain = y == null || Math.abs(y - world.terrain.heightAt(x, z)) < 0.6;
      return parkCar(world, sim, type, x, onTerrain ? null : y, z, yaw, colour || TYPES[type].colors?.[0] || '#ffffff');
    },

    /** Signals + NPC vehicles only (no GTPD): keeps the buses running behind the bus tracker. */
    tickVehicles(dt) {
      if (dt <= 0) return;
      signals.update();
      sim.update(dt);
    },

    update(dt) {
      const t0 = performance.now();
      sim.cullParked(world.camera.position);
      if (dt > 0) {
        signals.update();
        police.update(dt);
        bluelights.update(dt);
        sim.update(dt);
      }
      const ms = performance.now() - t0;
      perf.lastMs = ms;
      perf.avgMs += (ms - perf.avgMs) * 0.02;
    },
  };
}
