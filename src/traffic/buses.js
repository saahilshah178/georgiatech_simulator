// Stinger buses: the real Georgia Tech routes (baked from TransLoc by tools/build_stinger.py into
// src/data/stinger.json), a shelter + named sign at every stop, boarding / riding / getting off.
//
// ── world.buses ────────────────────────────────────────────────────────────────────────────
//  routes        [{ id, name, color, stopList: [{ id, name, x, z, ... }], path: Float32Array [x, z, ...], length }]
//  buses         [{ route, label, x, y, z, yaw, speed, atStop, nextStop, veh }]   updated in place each frame
//                (a stolen bus leaves this list; a replacement joins its route ~45 s later, out of sight)
//  stops         physical stops: [{ id, name, x, z, yaw, routes: [route], entries: [route stop] }]
//  eta(bus, stop)       seconds until `bus` reaches `stop` (a physical or route stop); null if it doesn't serve it
//  arrivals(stop, max)  [{ bus, route, eta }] soonest first
//  nearestStop(x, z)    the closest physical stop
//  riding               the bus the player is on, or null
//  board(bus)           get on (the player is seated, mode 'busride'; that bus runs quicker)
//  leave(nextMode)      get off: now if stopped / crawling, else the bus pulls over first
//  request()            ring for the next stop
//  alight(keepPos, quiet)  get off now (on the kerb by the stop, or beside the bus)
//  requested            true while the player has asked for the next stop
//  holdForGtpd()        GTPD has the driver pull over: the bus brakes to a halt at the kerb right
//                       where it is and waits there (gtpd = true) until release() or the ride ends
//                       (src/traffic/passenger.js decides when)
//  door(x, z, out)      the bus door nearest (x, z) that a person can stand at: where officers board
//  stealable(x, z)      a slow bus whose driver's window is within reach, or null
//  steal(bus)           hijack it (also from the seat of the bus being ridden): player mode 'car'
// Events: bus:board {route, stop} · bus:alight {route, stop} · bus:stop {route, stop, next} (the
//   player's bus reached a stop) · toast · hint · sfx.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus as events } from '../core/events.js';
import { esc } from '../ui/html.js';
import stinger from '../data/stinger.json';

const START_RATE = 5.5; // m/s: first guess at a route's average progress (lights, turns and dwells included; measured ~5.8-6.2)
const RIDE_GAIN = 1.7; // first guess at how much quicker the player's own (faster) bus goes round
const RATE_TAU = 240; // s over which the measured progress rate is averaged
const BOARD_R = 7;
const MAX_HOLD = 20; // s a bus waits for a player standing at its stop
const STEP_OFF_V = 3; // m/s: slow enough to step straight off
const PULL_OVER_MAX = 5; // s: if the bus can't stop by then (boxed in a junction), step off anyway
const STALL_HINT_T = 6; // s stopped between stops before reminding the rider they can get off
const STEAL_R = 3.2; // m from the driver's window
const STEAL_V = 2.5; // m/s: a bus slower than this can be hijacked from the street
const REPLACE_T = 45; // s before a stolen bus's route gets a replacement

export function createBuses(world) {
  const sim = world.traffic?.sim;
  if (!sim) return null;
  return new Buses(world, sim);
}

class Buses {
  constructor(world, sim) {
    this.world = world;
    this.sim = sim;
    this.routes = sim.addBusRoutes(stinger.routes);
    for (const r of this.routes) {
      r.rate = START_RATE;
      r.rideRate = START_RATE * RIDE_GAIN;
      r.rideT = 0; // seconds of riding the estimate has learned from
    }
    this.stops = mergeStops(this.routes);
    this.buses = [];
    for (const v of sim.vehicles) {
      if (!v.route) continue;
      const n = this.buses.filter((b) => b.route === v.route).length + 1;
      this.buses.push(this._track(v, `${v.route.name} ${n}`));
    }
    this.riding = null;
    this.requested = false;
    this.replacing = []; // [{ route, label, t }] routes waiting for a bus to replace a stolen one
    this._seen = null; // stop the player's bus was last announced at
    this._hintT = 0;
    this._next = 'walk'; // mode to step off into
    this._off = false; // the rider asked to get off between stops
    this.gtpd = false; // the bus is pulled over for GTPD
    this._leaveT = 0;
    this._stallT = 0;
    this.props = buildStopProps(world, this.stops);
    if (this.props) world.scene.add(this.props);

    // E at a stop with a bus dwelling there: board it
    for (const stop of this.stops) {
      stop.board = null;
      stop.spot = world.interact?.add({
        x: stop.x, z: stop.z, r: BOARD_R, label: 'Board',
        enabled: () => !this.riding && !!stop.board,
        onUse: () => stop.board && this.board(stop.board),
      });
    }
    // while riding, E gets off (the bus pulls over if it is moving)
    this.rideSpot = world.interact?.add({
      x: 0, z: 0, r: 3, label: 'Get off',
      enabled: () => !!this.riding && world.player.modeName === 'busride',
      onUse: () => this.leave(),
    });
  }

  _track(v, label) {
    return { route: v.route, label, x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: 0, atStop: null, nextStop: null, veh: v, vid: v.id, pos: v.route.stepStart[v.ri] + v.s };
  }

  // ── queries ──────────────────────────────────────────────────────────────────────────────
  _entry(route, stop) {
    if (stop.route) return stop.route === route ? stop : null;
    return stop.entries.find((e) => e.route === route) || null;
  }

  eta(b, stop) {
    const e = this._entry(b.route, stop);
    if (!e) return null;
    const v = b.veh;
    if (v.atStop === e) return 0;
    const L = b.route.length;
    const d = (((e.pos - b.pos) % L) + L) % L;
    return d / (b === this.riding ? b.route.rideRate : b.route.rate);
  }

  arrivals(stop, max = 6) {
    const out = [];
    for (const b of this.buses) {
      const t = this.eta(b, stop);
      if (t != null) out.push({ bus: b, route: b.route, eta: t });
    }
    out.sort((a, b) => a.eta - b.eta);
    return out.slice(0, max);
  }

  nearestStop(x, z) {
    let best = null;
    let bd = Infinity;
    for (const s of this.stops) {
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  /** The bus whose driver's window is within reach of (x, z) and that is slow enough to hijack, or null. */
  stealable(x, z) {
    let best = null;
    let bd = STEAL_R;
    for (const b of this.buses) {
      const v = b.veh;
      if (b === this.riding || !v.active || v.v > STEAL_V) continue;
      const w = driverWindow(v);
      const d = Math.hypot(w.x - x, w.z - z);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  // ── riding ───────────────────────────────────────────────────────────────────────────────
  board(b) {
    const p = this.world.player;
    if (this.riding || !b || p.locked || !b.veh.active) return;
    this.riding = b;
    this.requested = false;
    this._seen = b.veh.atStop;
    this._next = 'walk';
    this._stallT = 0;
    b.veh.hold = Math.max(b.veh.hold, 1.5);
    b.veh.dyn.solid = false; // the player sits inside its box
    b.veh.fast = true;
    b.veh.aggressive = true; // shorter headways, takes the yellow
    // until the player has ridden this route a while, the quick bus's pace is a fixed share of the fleet's
    if (b.route.rideT < RATE_TAU) b.route.rideRate = b.route.rate * RIDE_GAIN;
    p.setMode('busride', { bus: b });
    const next = this._nextAfter(b);
    events.emit('bus:board', { route: b.route, stop: b.veh.atStop });
    events.emit('sfx', { name: 'beep', volume: 0.6 });
    events.emit('toast', { text: `On the ${routeTag(b.route)} route · next stop <b>${esc(next?.name ?? '—')}</b>`, icon: '🚌', time: 3.4 });
  }

  /**
   * The rider wants off (E, or a ride key → `next` mode). At a stop or crawling: straight away.
   * Moving: the driver pulls over where it is and the rider steps off once it has slowed.
   */
  leave(next = 'walk') {
    const b = this.riding;
    if (!b) return;
    this._next = next;
    const v = b.veh;
    if (!v.active || v.atStop || v.v < STEP_OFF_V) {
      this.alight();
      return;
    }
    if (!this._off) {
      this._off = true;
      this._leaveT = 0;
      if (!v.pullOver) {
        v.pullOver = true;
        events.emit('sfx', { name: 'bell', volume: 0.7 });
        events.emit('toast', { text: 'The driver is pulling over for you', icon: '🔔', time: 2 });
      }
    }
  }

  /** GTPD has the driver pull over right here and wait (the 'gtpd' value also eases the bus to the kerb). */
  holdForGtpd() {
    const b = this.riding;
    if (!b || this.gtpd) return;
    this.gtpd = true;
    b.veh.pullOver = 'gtpd';
  }

  /** GTPD is done with the bus (ticket written, stars gone): back to the route unless the rider wants off. */
  release() {
    const b = this.riding;
    if (!this.gtpd) return;
    this.gtpd = false;
    if (b && !this._off) b.veh.pullOver = false;
  }

  /**
   * Where an officer boards the ridden bus: the front door on the kerb side, or the driver's door
   * opposite, whichever is nearer (x, z) and on open ground at the bus's level. Null if not riding.
   */
  door(x, z, out) {
    const b = this.riding;
    if (!b) return null;
    const col = this.world.collision;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const a = (b.veh.hz || 6) - 1.5, s = (b.veh.hw || 1.3) + 0.7;
    let best = Infinity;
    for (const side of [1, -1]) {
      const dx = b.x + fx * a - fz * side * s, dz = b.z + fz * a + fx * side * s;
      if (col.buildingAt(dx, dz) || Math.abs(col.groundAt(dx, dz, b.y + 1) - b.y) > 1.5) continue;
      const d = Math.hypot(dx - x, dz - z);
      if (d < best) {
        best = d;
        out.x = dx;
        out.z = dz;
      }
    }
    if (best === Infinity) {
      out.x = b.x + fx * (a + 1.5);
      out.z = b.z + fz * (a + 1.5);
    }
    return out;
  }

  /** Ring the bell: get off at the next stop. */
  request() {
    const b = this.riding;
    if (!b || this.requested) return;
    this.requested = true;
    events.emit('sfx', { name: 'bell', volume: 0.7 });
    events.emit('toast', { text: `Stop requested · <b>${esc(this._nextAfter(b)?.name ?? 'next stop')}</b>`, icon: '🔔', time: 2.4 });
  }

  /** End the ride bookkeeping (the bus goes back to normal service). */
  _endRide() {
    const b = this.riding;
    this.riding = null;
    this.requested = false;
    this._off = false;
    this.gtpd = false;
    const v = b.veh;
    if (v.active && v.id === b.vid) {
      v.dyn.solid = true;
      v.fast = false;
      v.aggressive = false;
      v.pullOver = false;
    }
    return b;
  }

  /**
   * Get off now. keepPos: the player was moved away (fast travel) — leave them where they are.
   * quiet: no toast (an officer is taking the player off for the arrest).
   * Otherwise they step out onto the kerb by the stop, or beside the bus on the kerb side (the other
   * side or behind it if that is blocked).
   */
  alight(keepPos = false, quiet = false) {
    if (!this.riding) return;
    const b = this._endRide();
    const p = this.world.player;
    const v = b.veh;
    const live = v.active && v.id === b.vid;
    const stop = live ? v.atStop : null;
    const next = this._next || 'walk';
    this._next = 'walk';
    if (p.modeName === 'busride') p.setMode('walk');
    if (!keepPos) {
      if (stop) p.teleport(stop.ax, stop.az, b.yaw);
      else {
        const spot = this._stepOffSpot(b);
        p.teleport(spot.x, spot.z, b.yaw, spot.y);
      }
    }
    if (next !== 'walk' && p.modeName === 'walk') p.setMode(next);
    events.emit('bus:alight', { route: b.route, stop });
    if (!quiet) events.emit('toast', { text: stop ? `Got off at <b>${esc(stop.name)}</b>` : 'Stepped off the bus', icon: '🚏', time: 2.4 });
  }

  /** A clear spot beside the bus (kerb side first), else behind it. */
  _stepOffSpot(b) {
    const col = this.world.collision;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const rx = -fz, rz = fx; // kerb side (right)
    const hw = b.veh.hw || 1.3, hz = b.veh.hz || 6;
    const y0 = b.y + 0.5;
    const tries = [
      [3.5, hw + 1.1], [0, hw + 1.1], [3.5, -(hw + 1.1)], [0, -(hw + 1.1)], [-(hz + 1.5), 0], [hz + 1.5, 0],
    ];
    for (const [a, s] of tries) {
      const x = b.x + fx * a + rx * s;
      const z = b.z + fz * a + rz * s;
      if (col.buildingAt(x, z)) continue;
      const y = col.groundAt(x, z, y0);
      if (Math.abs(y - b.y) > 1.5) continue; // off a bridge deck / into a drop
      if (circleAt(col, x, z)) continue;
      return { x, z, y };
    }
    return { x: b.x + rx * (hw + 1.1), z: b.z + rz * (hw + 1.1), y: null };
  }

  /** Take a Stinger: from the street (`b` slow or stopped) or from the seat of the one being ridden. */
  steal(b) {
    const p = this.world.player;
    const traffic = this.world.traffic;
    if (!b || p.locked || !traffic?.takeVehicle) return false;
    const v = b.veh;
    if (!v.active || v.id !== b.vid) return false;
    const riding = this.riding === b;
    const speed = v.v;
    const from = { kind: 'bus', x: v.x, y: v.y, z: v.z, yaw: v.yaw };
    if (riding) this._endRide();
    const car = traffic.takeVehicle({ kind: 'bus', ref: v, id: v.id });
    if (!car) return false;
    this._retire(b);
    if (riding) p.setMode('walk');
    // whatever the bus was doing carries on under the player's feet
    p.vel.set(Math.sin(from.yaw) * speed, 0, Math.cos(from.yaw) * speed);
    p.heading = from.yaw;
    p.setMode('car', { car, from });
    events.emit('toast', { text: `You hijacked the ${routeTag(b.route)} bus. The passengers are not amused.`, icon: '🚌', bad: true, time: 3.2 });
    return true;
  }

  /** A bus left service (stolen, or vanished): drop it from the fleet, send a replacement later. */
  _retire(b) {
    const i = this.buses.indexOf(b);
    if (i >= 0) this.buses.splice(i, 1);
    if (this.riding === b) this.alight();
    this.replacing.push({ route: b.route, label: b.label, t: REPLACE_T });
  }

  _nextAfter(b) {
    const list = b.route.stopList;
    if (!list.length) return null;
    return b.veh.atStop ? list[(b.veh.atStop.index + 1) % list.length] : b.nextStop;
  }

  // ── per frame ────────────────────────────────────────────────────────────────────────────
  update(dt, world) {
    for (let i = this.buses.length - 1; i >= 0; i--) {
      const b = this.buses[i];
      const v = b.veh;
      if (!v.active || v.id !== b.vid) {
        this._retire(b); // the sim lost it (should not happen): never leave a rider stranded
        continue;
      }
      b.x = v.x;
      b.y = v.y;
      b.z = v.z;
      b.yaw = v.yaw;
      b.speed = v.v;
      b.atStop = v.atStop;
      const r = b.route;
      const pos = r.stepStart[v.ri] + v.s;
      // measured progress along the loop feeds the arrival estimates (the player's quicker bus has its own)
      const moved = (((pos - b.pos) % r.length) + r.length) % r.length;
      if (dt > 0 && moved < 50) {
        if (b === this.riding) {
          r.rideRate += (moved / dt - r.rideRate) * Math.min(1, dt / RATE_TAU);
          r.rideT += dt;
        }
        else r.rate += (moved / dt - r.rate) * Math.min(1, dt / RATE_TAU);
      }
      b.pos = pos;
      if (v.atStop) b.nextStop = v.atStop;
      else {
        let best = null;
        let bd = Infinity;
        for (const s of r.stopList) {
          const d = (((s.pos - b.pos) % r.length) + r.length) % r.length;
          if (d < bd && s !== v.lastStop) {
            bd = d;
            best = s;
          }
        }
        b.nextStop = best;
      }
    }
    this._replace(dt, world);
    // behind the bus tracker the player is paused: only keep them in their seat
    if (world.paused) {
      if (this.riding && world.player.modeName === 'busride') world.player.mode.seat?.();
      return;
    }
    if (this.riding) this._updateRide(dt, world);
    else this._updateStops(dt, world);
  }

  _replace(dt, world) {
    for (let i = this.replacing.length - 1; i >= 0; i--) {
      const job = this.replacing[i];
      job.t -= dt;
      if (job.t > 0) continue;
      const p = world.player.pos;
      const v = this.sim.addRouteBus(job.route, p.x, p.z);
      if (!v) {
        job.t = 2; // no clear spot out of sight right now
        continue;
      }
      this.replacing.splice(i, 1);
      this.buses.push(this._track(v, job.label));
    }
  }

  _updateRide(dt, world) {
    const b = this.riding;
    const p = world.player;
    const v = b.veh;
    if (p.modeName !== 'busride') {
      // something else took the player out of the seat (a crash, GTPD, a mission): the ride is over
      this._endRide();
      return;
    }
    p.mode.seat?.();
    // asked to get off between stops: step off once the bus has slowed (or give up waiting)
    if (v.pullOver && this._off) {
      this._leaveT += dt;
      if (v.v < 1.2 || v.atStop || this._leaveT > PULL_OVER_MAX) {
        this.alight();
        return;
      }
    }
    const stop = v.atStop;
    if (stop && stop !== this._seen) {
      const next = b.route.stopList[(stop.index + 1) % b.route.stopList.length];
      events.emit('bus:stop', { route: b.route, stop, next });
      events.emit('toast', { text: `<b>${esc(stop.name)}</b>${next ? ` · next: ${esc(next.name)}` : ''}`, icon: '🚏', time: 2.6 });
      events.emit('sfx', { name: 'beep', volume: 0.4 });
      if (this.requested) {
        this.alight();
        return;
      }
    }
    this._seen = stop;
    // stuck in traffic (or at a light) for a while: remind the rider the door works
    this._stallT = !stop && v.v < 0.3 ? this._stallT + dt : Math.min(this._stallT, 0);
    if (this._stallT > STALL_HINT_T) {
      this._stallT = -20;
      events.emit('hint', { text: '🚌 Held up · <kbd>E</kbd> to step off right here', time: 3 });
    }
    const spot = this.rideSpot;
    if (spot) {
      spot.x = p.pos.x;
      spot.z = p.pos.z;
      const next = this._nextAfter(b);
      spot.label = stop
        ? `Get off at <b>${esc(stop.name)}</b>`
        : this.gtpd && !this._off
          ? 'Get off before GTPD boards'
          : v.pullOver
          ? 'Pulling over…'
          : this.requested
            ? `Get off now · stopping at <b>${esc(next?.name ?? 'the next stop')}</b>`
            : `Get off here · ${routeTag(b.route)} → <b>${esc(next?.name ?? '—')}</b>`;
    }
  }

  _updateStops(dt, world) {
    const p = world.player.pos;
    let near = null;
    let nd = 12 * 12;
    for (const stop of this.stops) {
      const d = (stop.x - p.x) ** 2 + (stop.z - p.z) ** 2;
      if (d > 60 * 60) {
        stop.board = null;
        continue;
      }
      if (d < nd) {
        nd = d;
        near = stop;
      }
      // a bus dwelling at this stop?
      let found = null;
      for (const b of this.buses) {
        const e = b.veh.atStop;
        if (e && e.stop === stop) {
          found = b;
          break;
        }
      }
      stop.board = found;
      if (found && stop.spot) {
        const next = this._nextAfter(found);
        stop.spot.label = `Board the ${routeTag(found.route)} bus → <b>${esc(next?.name ?? '')}</b>`;
        // hold it while the player is right there
        const v = found.veh;
        if (d < BOARD_R * BOARD_R && v.dwell + v.hold < MAX_HOLD) v.hold = Math.max(v.hold, 0.3);
      }
    }
    // waiting at a stop: what is coming and when
    this._hintT -= dt;
    if (near && !near.board && this._hintT <= 0) {
      this._hintT = 0.5;
      const list = this.arrivals(near, 3);
      const txt = list.map((a) => `${routeTag(a.route)} ${fmtEta(a.eta)}`).join(' · ');
      events.emit('hint', { text: `🚏 <b>${esc(near.name)}</b> · ${txt || 'no buses'} · <kbd>B</kbd> TransLoc`, time: 0.7 });
    }
  }
}

/** A route name for hints and toasts: a dot in the route colour (some are too dark to read as text) + the name. */
function routeTag(route) {
  return `<span class="route-dot" style="background:${route.color}"></span><b>${esc(route.name)}</b>`;
}

/** Where the driver sits (front left), just outside the window: the hijack spot. */
function driverWindow(v) {
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
  const a = (v.hz || 6) - 1.6, s = (v.hw || 1.3) + 0.9; // forward, then out to the left of travel
  return { x: v.x + fx * a + fz * s, z: v.z + fz * a - fx * s };
}

const _near = [];
function circleAt(col, x, z) {
  for (const c of col.circlesNear(x, z, 1.5, _near)) if (Math.hypot(c.x - x, c.z - z) < c.r + 0.45) return true;
  return false;
}

export function fmtEta(t) {
  if (t < 25) return 'now';
  return `${Math.max(1, Math.round(t / 60))} min`;
}

/** Route stops that share a kerb become one physical stop (one shelter, several routes). */
function mergeStops(routes) {
  const stops = [];
  for (const r of routes) {
    for (const e of r.stopList) {
      let s = stops.find((o) => Math.hypot(o.x - e.x, o.z - e.z) < 25 && Math.cos(o.yaw - e.yaw) > 0.5);
      if (!s) {
        s = { id: `stop${stops.length}`, name: e.name, x: e.x, z: e.z, yaw: e.yaw, routes: [], entries: [] };
        stops.push(s);
      }
      if (!s.routes.includes(r)) s.routes.push(r);
      s.entries.push(e);
      e.stop = s;
    }
  }
  return stops;
}

// ── stop props: one shelter mesh + one sign-board mesh (names from a canvas atlas) ─────────────
const CELL_W = 256, CELL_H = 176, COLS = 8;

function box(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Shelter facing +Z (the road), sign pole at +x. Origin on the ground. */
function shelterGeometry() {
  const navy = '#14365a', steel = '#7d8790', glass = '#a9c4cf', wood = '#b3a369';
  return mergeGeometries([
    box(3.3, 0.12, 1.6, 0, 2.6, -0.1, navy),
    box(3.3, 0.06, 1.62, 0, 2.52, -0.1, '#eaaa00'),
    box(0.09, 2.55, 0.09, -1.55, 1.28, -0.75, steel),
    box(0.09, 2.55, 0.09, 1.55, 1.28, -0.75, steel),
    box(0.09, 2.55, 0.09, -1.55, 1.28, 0.55, steel),
    box(0.09, 2.55, 0.09, 1.55, 1.28, 0.55, steel),
    box(3.05, 1.75, 0.04, 0, 1.25, -0.75, glass),
    box(0.04, 1.75, 1.0, -1.55, 1.25, -0.25, glass),
    box(2.1, 0.07, 0.42, 0, 0.47, -0.45, wood),
    box(0.06, 0.45, 0.3, -0.9, 0.23, -0.45, steel),
    box(0.06, 0.45, 0.3, 0.9, 0.23, -0.45, steel),
    box(0.1, 3.1, 0.1, 2.15, 1.55, 0.55, steel), // sign pole
    box(0.05, 0.74, 1.04, 2.15, 2.62, 0.55, navy), // board backing
  ]);
}

function boardGeometry() {
  const front = new THREE.PlaneGeometry(1.0, 0.68);
  front.rotateY(Math.PI / 2);
  front.translate(2.18, 2.62, 0.55);
  const back = new THREE.PlaneGeometry(1.0, 0.68);
  back.rotateY(-Math.PI / 2);
  back.translate(2.12, 2.62, 0.55);
  return mergeGeometries([front, back]);
}

function drawBoard(ctx, x0, y0, stop) {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.fillStyle = '#003057';
  ctx.fillRect(0, 0, CELL_W, CELL_H);
  ctx.fillStyle = '#eaaa00';
  ctx.fillRect(0, 0, CELL_W, 30);
  ctx.fillStyle = '#003057';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('STINGER  BUS STOP', 12, 16);
  // name, wrapped to three lines
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  const words = stop.name.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > CELL_W - 22 && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 11, 50 + i * 26));
  // route chips
  let x = 10;
  ctx.font = '800 15px system-ui, sans-serif';
  for (const r of stop.routes) {
    const label = r.name.replace(/^Weekend /, 'Wknd ');
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = r.color;
    ctx.fillRect(x, CELL_H - 34, w, 24);
    ctx.fillStyle = luminance(r.color) > 0.55 ? '#002040' : '#ffffff';
    ctx.fillText(label, x + 8, CELL_H - 21);
    x += w + 6;
  }
  ctx.restore();
}

function luminance(hex) {
  const c = new THREE.Color(hex);
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}

function buildStopProps(world, stops) {
  if (!stops.length || typeof document === 'undefined') return null;
  const group = new THREE.Group();
  group.name = 'stinger-stops';
  const rows = Math.ceil(stops.length / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS;
  canvas.height = CELL_H * rows;
  const ctx = canvas.getContext('2d');
  const cells = new Float32Array(stops.length * 4);
  const shelters = new THREE.InstancedMesh(shelterGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), stops.length);
  const board = boardGeometry();
  board.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 4));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * aCell.zw + aCell.xy;');
  };
  const boards = new THREE.InstancedMesh(board, mat, stops.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  stops.forEach((s, i) => {
    const cx = i % COLS, cy = Math.floor(i / COLS);
    drawBoard(ctx, cx * CELL_W, cy * CELL_H, s);
    cells.set([(cx * CELL_W) / canvas.width, 1 - ((cy + 1) * CELL_H) / canvas.height, CELL_W / canvas.width, CELL_H / canvas.height], i * 4);
    pos.set(s.x, world.collision.groundAt(s.x, s.z, Infinity), s.z);
    q.setFromAxisAngle(up, s.yaw);
    m.compose(pos, q, one);
    shelters.setMatrixAt(i, m);
    boards.setMatrixAt(i, m);
  });
  shelters.castShadow = true;
  shelters.receiveShadow = true;
  shelters.computeBoundingSphere();
  boards.computeBoundingSphere();
  group.add(shelters, boards);
  return group;
}
