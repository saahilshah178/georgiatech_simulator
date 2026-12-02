// GTPD: wanted stars, the police response, tickets and the busted sequence.
//
// ── Wanted stars (world.traffic.wanted = { stars 0..5, state 'clear'|'wanted'|'searching'|'busted' }) ──
// Every offence goes on the charge sheet (with a fine) and can raise the stars. "Seen" = a GTPD car
// (patrol or unit) within 90 m with line of sight.
//   Red light (on a ride / in a car)  1st within 3 min: warning only · 2nd: 1★ · 3rd: 2★ · 4th+: 3★.
//                                     Seen by a cruiser: one star more (so even the 1st one is 1★).
//   Red light on foot (sprinting)     warning; seen: 1★.
//   Hitting a pedestrian (on / in a   n-th hit within 40 s → at least n★ (max 4★, 6 in a row = 5★);
//     vehicle, npc:hit)               while already wanted and seen: +1★.
//   Ramming traffic (hard hit)        2nd within a minute → 1★, then +1 per ram (max 3★); seen: ≥1★.
//   Hitting a GTPD cruiser            +1★, at least 2★.
//   Taking a car                      from traffic: ≥1★ (+1 if already wanted) · parked: only if seen (1★)
//                                     · a cruiser: ≥3★ (+1 if already wanted).
//   Fleeing a stop                    ignoring the 1★ pull-over (or driving off on the officer): 2★.
//   Evading                           45 s of being chased in sight at 2-3★: +1★ (max 4★).
// Stars never decay while anyone knows where you are. State is 'wanted' (solid stars) while a unit sees
// you, for 8 s after an offence (dispatch has a report) and, when the stars first appear, until the first
// unit has found you (max 30 s); otherwise 'searching' (stars blink) and units
// comb the last known position. Searching uninterrupted for 8 s + 4 s per star clears the stars.
//
// ── Response ────────────────────────────────────────────────────────────────────────────────────────
//   1★ one cruiser lights up, follows ~10 m behind and asks you to pull over. Stop near it: an officer
//      walks up and writes a ticket (stars clear). Keep driving for 10 s with it on you: "fleeing", 2★.
//   2★ pursuit, 2 units. 3★ 3 units: one cuts ahead to block, the others ram. 4★ 4 units, 5★ 5, faster.
//   Units route along the road graph and drive straight across lawns / plazas for the last 70 m.
// Busted (2★+): a unit within 7 m while you are under 2 m/s for 1.5 s (pulling over ends it), knocked
// down within 12 m of one, boxed in by two units, or an officer on foot reaches you. Then: slow-mo,
// cuffs, fade, BUSTED card (src/ui/busted.js), release on foot outside GTPD HQ (965 Hemphill Ave NW),
// ride impounded, stars reset, clock +2 h.
//
// Events emitted: traffic:redlight, traffic:crash, police:chase {active, level, caught?, busted?},
//   police:busted {stars, charges, total}, toast, hint, sfx, sfx:loop / sfx:stop ('siren'),
//   map:marker / map:clear (group 'gtpd').
// Events consumed: player:bump, npc:hit (carjacks are reported by traffic/index.js takeVehicle()).
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';
import { RED, GREEN } from './signals.js';
import { T_POLICE, officerGeometry, officerLegGeometry } from './models.js';
import { writeMatrix } from './vehicles.js';
import { BustedScreen } from '../ui/busted.js';

const VEHICLE_MODES = new Set(['scooter', 'bike', 'wreck', 'car']);
const MASS = { car: 1, wreck: 1.4, scooter: 0.12, bike: 0.13, drone: 0.05 }; // relative to a sedan; default 0.09
const PATH_CAP = 3000; // floats (x,z pairs) in a cruiser's route polyline
const VMAX = [16, 24, 28, 31, 34, 37]; // cruiser top speed by stars (m/s); the boosted Wreck tops ~45
const SEE_R = 120;
const WITNESS_R = 90;
const KNOWN_SEEN = 3;
const KNOWN_REPORT = 8;
const DISPATCH_T = 30; // s: after the stars first appear, units are guided to you until one sees you
const CLEAR_BASE = 8;
const CLEAR_PER_STAR = 4;
const MAX_OFFICERS = 3;
const GTPD_HQ = { lat: 33.7812167, lon: -84.4033243 }; // 965 Hemphill Ave NW (OSM way 751387123)

const FINE = { red: 125, jaywalk: 40, ped: 450, ram: 300, cruiser: 800, carjack: 1200, grandtheft: 5000, flee: 350, evade: 500 };
const RED_TEXT = [
  (n) => `Ran a red on ${n}!`,
  (n) => `That light on ${n} was very, very red`,
  (n) => `Blew the red at ${n}`,
  (n) => `Red means stop. Even on ${n}.`,
  (n) => `${n}: the light was red. You were not.`,
];
const JAYWALK_TEXT = [(n) => `Jaywalked across ${n}`, (n) => `Sprinted the red on ${n}. Bold.`, (n) => `Pedestrian red-light speedrun: ${n}`];
const ESCAPE_TEXT = ['You lost GTPD', 'Shook the cops. Ramblin’ indeed.', 'GTPD lost you. Lay low for a bit.', 'Gone. GTPD is filing a very confused report.'];
const NICE_TEXT = ['Model citizen', 'Waited for the green. Your mom would be proud.', 'Textbook stop. The driving instructor weeps.'];
const STAR_TEXT = [
  '',
  'GTPD wants a word. Pull over when the cruiser lights you up.',
  'GTPD is in pursuit! Lose them or get caught.',
  'Three stars: GTPD is boxing you in.',
  'Four stars: every cruiser on campus is coming.',
  'Five stars. Even the Ramblin’ Wreck is impressed.',
];

const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const plural = (n, s, p = s + 's') => (n === 1 ? s : p);

export function shortName(name) {
  if (!name) return 'the cross street';
  return name
    .replace(/ (Northwest|Northeast|Southwest|Southeast)$/, '')
    .replace(/\bStreet\b/, 'St')
    .replace(/\bDrive\b/, 'Dr')
    .replace(/\bAvenue\b/, 'Ave')
    .replace(/\bParkway\b/, 'Pkwy')
    .replace(/\bBoulevard\b/, 'Blvd');
}

export class Enforcement {
  constructor(world, sim, signals) {
    this.world = world;
    this.sim = sim;
    this.signals = signals;
    /** The contract object; updated in place. */
    this.wanted = { stars: 0, state: 'clear' };
    this.cruisers = []; // pursuit units (incl. ones leaving)
    this.patrol = null;
    this._patrolT = 8;
    this._px = NaN;
    this._pz = NaN;
    this._waitAp = null;
    this._waitT = 0;
    this._niceCooldown = 0;
    this._nearMissT = 0;
    this._nearMissDone = false;
    this._bumped = false;
    this._spawnT = 0;
    this._markerT = 0;
    this._sirenT = 0;
    this._chirpT = 0;
    this._hintT = 0;
    // perception
    this.seenT = 99;
    this.reportT = 99;
    this.known = false;
    this.searchT = 0;
    this.lastX = 0;
    this.lastZ = 0;
    // response timers
    this._stopT = 0;
    this._ignoreT = 0;
    this._bustT = 0;
    this._evadeT = 0;
    // charge sheet
    this.charges = new Map(); // kind -> { n, streets:Set, ride }
    this._times = { red: [], ped: [], ram: [] };
    this._lastOffence = -1e9;
    this._sighted = false;
    this._raisedAt = -1e9;
    this.seq = null; // busted sequence in progress
    this._impound = false;
    this._hq = null;
    this.ui = null;
    this._a = { x: 0, y: 0, z: 0 };
    this._b = { x: 0, y: 0, z: 0 };
    this._pos = { x: 0, y: 0, z: 0 };
    this._rayO = { x: 0, y: 0, z: 0 };
    this._rayD = { x: 0, y: 0, z: 0 };
    this._threat = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, wanted: 0 };
    this._buildOfficers();
    bus.on('player:bump', (e) => this._onBump(e));
    bus.on('npc:hit', (e) => this._onNpcHit(e));
  }

  /** Back-compat: the old continuous "heat" is now the integer star count. */
  get heat() {
    return this.wanted.stars;
  }
  get chase() {
    return this.wanted.stars > 0;
  }
  /** True while the busted sequence owns the player (the ride must not be parked: it is impounded). */
  get impounding() {
    return this._impound;
  }

  // ---------------------------------------------------------------- offences + stars
  _charge(kind) {
    let c = this.charges.get(kind);
    if (!c) this.charges.set(kind, (c = { n: 0, streets: new Set(), ride: '' }));
    return c;
  }

  _recent(kind, now, window) {
    const arr = this._times[kind];
    arr.push(now);
    while (arr.length && now - arr[0] > window) arr.shift();
    return arr.length;
  }

  _rideLabel() {
    const pl = this.world.player;
    const m = pl.modeName === 'tumble' ? pl.modes[pl.prevModeName] : pl.mode;
    return m && m.name !== 'walk' ? (m.label || m.name).toLowerCase() : '';
  }

  /** Record an offence and apply the star rules at the top of this file. */
  offence(kind, info = {}) {
    if (this.seq) return;
    const now = this.world.time.elapsed;
    const c = this._charge(kind);
    c.n++;
    if (info.street) c.streets.add(info.street);
    const ride = this._rideLabel();
    if (ride) c.ride = ride;
    this._lastOffence = now;
    const seen = info.seen ?? this._witness();
    const s = this.wanted.stars;
    let floor = 0;
    let add = 0;
    let cap = 5;
    switch (kind) {
      case 'red': {
        const n = this._recent('red', now, 180);
        floor = Math.min(3, n - 1) + (seen ? 1 : 0);
        break;
      }
      case 'jaywalk':
        floor = seen ? 1 : 0;
        break;
      case 'ped': {
        const n = this._recent('ped', now, 40);
        floor = n >= 6 ? 5 : Math.min(4, n);
        add = s > 0 && seen ? 1 : 0;
        break;
      }
      case 'ram': {
        const n = this._recent('ram', now, 60);
        floor = Math.max(n >= 2 ? Math.min(3, n - 1) : 0, seen ? 1 : 0);
        add = s > 0 && seen ? 1 : 0;
        cap = Math.max(3, s);
        break;
      }
      case 'cruiser':
        floor = 2;
        add = 1;
        break;
      case 'carjack':
        floor = info.parked && !seen ? 0 : 1;
        add = s > 0 && floor > 0 ? 1 : 0;
        break;
      case 'grandtheft':
        floor = 3;
        add = s > 0 ? 1 : 0;
        break;
      case 'flee':
        floor = 2;
        break;
      case 'evade':
        add = 1;
        cap = 4;
        break;
      default:
    }
    const next = Math.min(5, Math.max(floor, Math.min(cap, s + add)));
    if (floor > 0 || seen) this.reportT = 0; // somebody called it in
    if (next > s) this._raise(next);
    else if (s === 0 && info.warn) bus.emit('toast', { text: info.warn, icon: '⚠️', time: 2.6 });
  }

  _raise(n) {
    const was = this.wanted.stars;
    this.wanted.stars = n;
    this.wanted.state = 'wanted';
    this.reportT = 0;
    this.searchT = 0;
    const p = this.world.player.pos;
    this.lastX = p.x;
    this.lastZ = p.z;
    if (was === 0) {
      this._sighted = false;
      this._raisedAt = this.world.time.elapsed;
      this._stopT = 0;
      this._ignoreT = 0;
      this._bustT = 0;
      this._evadeT = 0;
    }
    bus.emit('police:chase', { active: true, level: n });
    bus.emit('toast', { text: STAR_TEXT[n], icon: '🚨', big: n >= 2 && was < 2, bad: true, time: 3 });
    bus.emit('sfx', { name: 'siren', volume: 0.5 });
  }

  /** Is the player in sight of any GTPD car within range? */
  _witness(range = WITNESS_R) {
    const p = this.world.player.pos;
    const check = (v) => v && v.active && !v.leaving && Math.abs(v.x - p.x) < range && Math.abs(v.z - p.z) < range && Math.hypot(v.x - p.x, v.z - p.z) < range && this._los(v, p);
    if (check(this.patrol)) return true;
    for (const v of this.cruisers) if (check(v)) return true;
    return false;
  }

  /** The charge sheet as [{text, fine}] plus total. */
  chargeSheet(extra = null) {
    const out = [];
    for (const [kind, c] of this.charges) {
      const n = c.n;
      const street = c.streets.size === 1 ? [...c.streets][0] : c.streets.size ? 'campus streets' : 'campus';
      const ride = c.ride || 'ride';
      let text;
      switch (kind) {
        case 'red': text = `Running ${n} red ${plural(n, 'light')} on ${street}`; break;
        case 'jaywalk': text = n === 1 ? `Jaywalking across ${street} with real conviction` : `Sprinting ${n} don't-walk signals`; break;
        case 'ped': text = `Bowling for pedestrians (${n} knocked over)`; break;
        case 'ram': text = `Bumper cars with ${n} unsuspecting ${plural(n, 'motorist')}`; break;
        case 'cruiser': text = `Introducing a GTPD cruiser to your ${ride}${n > 1 ? ` (${n} times)` : ''}`; break;
        case 'carjack': text = `"Borrowing" ${n} ${plural(n, 'car')} without asking`; break;
        case 'grandtheft': text = 'Grand theft cruiser (it still smells like coffee)'; break;
        case 'flee': text = 'Fleeing a traffic stop'; break;
        case 'evade': text = 'Leading GTPD on a scenic tour of campus'; break;
        default: text = kind;
      }
      out.push({ text, fine: FINE[kind] * (kind === 'flee' || kind === 'grandtheft' ? 1 : n) });
    }
    if (extra) out.push(extra);
    const total = out.reduce((t, c) => t + c.fine, 0);
    return { charges: out, total };
  }

  _resetRecord() {
    this.charges.clear();
    this._times.red.length = 0;
    this._times.ped.length = 0;
    this._times.ram.length = 0;
  }

  // ---------------------------------------------------------------- player vs traffic / NPCs
  _onBump({ hit, impact }) {
    const v = hit?.obj?.ref;
    if (!v || !v.isVeh || !v.active || this.seq) return;
    this._bumped = true;
    if (impact < 2.5 || v.hitT > 2.6) return;
    const pl = this.world.player;
    const mode = pl.modeName;
    // impulse on the car: along the contact normal (n points from the car to the player), plus spin
    // from the lever arm of the contact point about the car's centre
    const m = MASS[mode] ?? 0.09;
    const J = Math.min(14, (impact * m * 1.6) / (1 + m));
    const jx = -hit.nx * J, jz = -hit.nz * J;
    const rx = pl.pos.x - v.x, rz = pl.pos.z - v.z;
    const spin = Math.max(-3, Math.min(3, (rz * jx - rx * jz) / ((v.hw * v.hw + v.hz * v.hz) / 3)));
    if (v.pursuit) {
      v.hitT = 3;
      if (J > 2) {
        v.v *= 0.5;
        v.yaw += spin * 0.25;
        v.stunT = 0.8;
      }
    } else this.sim.onHit(v, jx, jz, spin);
    if (impact > 5) {
      bus.emit('traffic:crash', { x: v.x, z: v.z, impact, with: v.type === T_POLICE ? 'police' : v.route ? 'bus' : 'car' });
      bus.emit('sfx', { name: 'crashMetal', x: v.x, z: v.z, volume: Math.min(1, impact / 12) });
    }
    // only the player's own driving counts (being rear-ended by a cruiser is not an offence)
    const carToward = Math.max(0, v.dyn.vx * hit.nx + v.dyn.vz * hit.nz);
    const into = impact - carToward;
    if (v.type === T_POLICE && !v.leaving && into > 3) this.offence('cruiser', { seen: true });
    else if (v.type !== T_POLICE && into > 7 && VEHICLE_MODES.has(mode)) this.offence('ram');
  }

  _onNpcHit(e) {
    if (this.seq || (e.impact ?? 5) < 2.5) return;
    const mode = this.world.player.modeName;
    if (VEHICLE_MODES.has(mode)) this.offence('ped');
  }

  /** Called by traffic/index.js when the player takes a car. */
  onCarjack(kind, police) {
    if (police) {
      if (this.wanted.stars === 0) bus.emit('toast', { text: 'You stole a GTPD cruiser. That is… a choice.', icon: '🚓', bad: true, time: 3 });
      this.offence('grandtheft', { seen: true });
    } else this.offence('carjack', { parked: kind === 'parked' });
  }

  // ---------------------------------------------------------------- red lights
  _checkStopLines(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const px = this._px, pz = this._pz;
    this._px = p.x;
    this._pz = p.z;
    if (px !== px) return; // first frame (NaN)
    const mode = pl.modeName;
    if (mode === 'tumble' || mode === 'swing' || mode === 'busride' || !pl.onGround) {
      this._waitAp = null;
      return;
    }
    const aps = this.signals.approaches;
    let waitingAt = null;
    for (let i = 0; i < aps.length; i++) {
      const a = aps[i];
      const dx = p.x - a.x, dz = p.z - a.z;
      if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
      if (Math.abs(p.y - a.y) > 2.5) continue;
      const lat = -dx * a.fz + dz * a.fx;
      if (lat < a.latMin - 0.6 || lat > a.edge.width / 2 + 0.6) continue;
      const along = dx * a.fx + dz * a.fz;
      const prev = (px - a.x) * a.fx + (pz - a.z) * a.fz;
      if (along > -14 && along < 0.5 && pl.speed < 0.6 && a.state === RED) waitingAt = a;
      if (!(prev < 0 && along >= 0)) continue;
      const fwd = pl.vel.x * a.fx + pl.vel.z * a.fz;
      if (fwd < 1.2) continue;
      if (a.state === RED) this._ranRed(a, mode, pl);
      else if (a.state === GREEN && this._waitAp === a && this._waitT > 2 && this._niceCooldown <= 0) {
        this._niceCooldown = 90;
        if (Math.random() < 0.4) bus.emit('toast', { text: pick(NICE_TEXT), icon: '😇', time: 2.4 });
      }
      this._waitAp = null;
      this._waitT = 0;
    }
    if (waitingAt) {
      if (waitingAt !== this._waitAp) this._waitT = 0;
      this._waitAp = waitingAt;
      this._waitT += dt;
    }
  }

  _ranRed(a, mode, pl) {
    const onFoot = !VEHICLE_MODES.has(mode);
    if (onFoot && pl.speed < 4.2) return; // strolling across isn't worth a ticket
    const name = shortName(a.name || a.ctrl.approaches.find((o) => o.phase !== a.phase && o.name)?.name);
    bus.emit('traffic:redlight', { x: pl.pos.x, z: pl.pos.z, speed: pl.speed, mode });
    pl.stats.redLights = (pl.stats.redLights || 0) + 1;
    bus.emit('toast', { text: pick(onFoot ? JAYWALK_TEXT : RED_TEXT)(name), icon: onFoot ? '🚶' : '🚦', bad: true, time: 2.8 });
    this._nearMissT = 2.5;
    this._nearMissDone = false;
    this._bumped = false;
    const seen = this._witness();
    if (seen && this.wanted.stars === 0) bus.emit('toast', { text: 'Right in front of a GTPD cruiser. Smooth.', icon: '🚨', bad: true, time: 2.6 });
    const warn = onFoot ? null : 'Warning: GTPD has eyes on these lights. Next one counts.';
    this.offence(onFoot ? 'jaywalk' : 'red', { street: name, seen, warn });
  }

  _checkNearMiss(dt) {
    if (this._nearMissT <= 0) return;
    this._nearMissT -= dt;
    if (this._nearMissDone || this._bumped) return;
    const p = this.world.player.pos;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.v < 4) continue;
      const dx = p.x - v.x, dz = p.z - v.z;
      if (dx > 9 || dx < -9 || dz > 9 || dz < -9) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < v.hw + 1.6 && Math.abs(lz) < v.hz + 1.6) {
        this._nearMissDone = true;
        bus.emit('toast', { text: 'Threaded the needle!', icon: '🪡', time: 2.2 });
        return;
      }
    }
  }

  // ---------------------------------------------------------------- units
  _los(v, p) {
    const a = this._a, b = this._b;
    a.x = v.x;
    a.y = v.y + 1.3;
    a.z = v.z;
    b.x = p.x;
    b.y = p.y + 1.2;
    b.z = p.z;
    return this.world.collision.lineOfSight(a, b);
  }

  _managePatrol(dt) {
    const p = this.world.player.pos;
    const pat = this.patrol;
    if (pat && (!pat.active || pat.pursuit)) this.patrol = null;
    if (this.patrol) {
      if (Math.hypot(pat.x - p.x, pat.z - p.z) > 480) {
        this.sim.despawn(pat);
        this.patrol = null;
        this._patrolT = 20;
      }
      return;
    }
    this._patrolT -= dt;
    if (this._patrolT > 0 || this.wanted.stars > 0) return;
    this._patrolT = 6;
    const spot = this.sim.findRoadSpot(120, 380, false);
    if (spot) this.patrol = this.sim.spawn(T_POLICE, spot.e, spot.dir, spot.s, spot.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
  }

  _activeUnits() {
    let n = 0;
    for (const v of this.cruisers) if (!v.leaving) n++;
    return n;
  }

  _addUnit(v) {
    if (!v) {
      const spot = this.sim.findRoadSpot(110, 220, false) || this.sim.findRoadSpot(90, 260, true);
      if (!spot) return null;
      v = this.sim.spawn(T_POLICE, spot.e, spot.dir, spot.s, spot.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
      if (!v) return null;
    }
    if (v === this.patrol) this.patrol = null;
    if (v.loose) v.loose = false;
    this.sim.detach(v);
    v.pursuit = true;
    v.siren = true;
    v.v = Math.max(v.v, 6);
    if (!v.path) v.path = new Float32Array(PATH_CAP);
    v.pathN = 0;
    v.pathI = 0;
    v.routeT = 0;
    v.losT = 0;
    v.los = false;
    v.leaveT = 0;
    v.leaving = false;
    v.holdT = 0;
    v.blockT = 0;
    v.slowT = 0;
    v.stunT = 0;
    v.stuck = 0;
    v.revT = 0;
    v.progX = v.x;
    v.progZ = v.z;
    v.sx = this.lastX;
    v.sz = this.lastZ;
    v.role = this._activeUnits() % 3; // 0 chase, 1 cut ahead, 2 chase from the side
    this.cruisers.push(v);
    return v;
  }

  /** A unit leaves the pursuit for good (taken by the player, despawned). */
  dropUnit(v) {
    const i = this.cruisers.indexOf(v);
    if (i >= 0) this.cruisers.splice(i, 1);
    for (const o of this.officers) if (o.unit === v) o.unit = null;
    if (v === this.patrol) this.patrol = null;
    v.pursuit = false;
    v.siren = false;
  }

  _route(v, gx, gz) {
    const g = this.world.graph.road;
    const from = g.nearestEdge(v.x, v.z, 60);
    const to = g.nearestEdge(gx, gz, 80);
    v.pathN = 0;
    v.pathI = 0;
    if (!from || !to) return;
    // start from whichever end of our edge makes the shorter trip toward the goal
    const ea = g.nodes[from.edge.a], eb = g.nodes[from.edge.b];
    const cost = (n) => Math.hypot(n.x - v.x, n.z - v.z) + Math.hypot(n.x - gx, n.z - gz);
    const startNode = cost(ea) <= cost(eb) ? ea : eb;
    const goal = to.d < to.edge.len / 2 ? to.edge.a : to.edge.b;
    const path = g.route(startNode.index, goal);
    const out = v.path;
    let n = 0;
    out[n++] = startNode.x;
    out[n++] = startNode.z;
    if (path) {
      for (const st of path) {
        const pts = st.edge.pts;
        const m = pts.length / 2;
        const off = Math.min(2.2, st.edge.width / 4);
        for (let k = 1; k < m && n < PATH_CAP - 4; k++) {
          const i = st.forward ? k : m - 1 - k;
          const j = st.forward ? k - 1 : m - k;
          const x = pts[i * 2], z = pts[i * 2 + 1];
          let dx = x - pts[j * 2], dz = z - pts[j * 2 + 1];
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
          out[n++] = x - dz * off;
          out[n++] = z + dx * off;
        }
      }
    }
    out[n++] = gx;
    out[n++] = gz;
    v.pathN = n;
  }

  /** Free distance along heading h from the unit (buildings only), capped at len. */
  _probe(v, h, len) {
    const o = this._rayO, d = this._rayD;
    o.x = v.x;
    o.y = v.y + 0.9;
    o.z = v.z;
    d.x = Math.sin(h);
    d.y = 0;
    d.z = Math.cos(h);
    const r = this.world.collision.raycast(o, d, len, false);
    return r ? r.dist : len;
  }

  _drive(v, dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const col = this.world.collision;
    const stars = this.wanted.stars;
    const dx = p.x - v.x, dz = p.z - v.z;
    const dist = Math.hypot(dx, dz);
    let tx, tz;
    let direct = false;
    if (v.leaving) {
      // drive away from the player along the road we're on
      tx = v.x + Math.sin(v.yaw) * 20 - dx * 0.2;
      tz = v.z + Math.cos(v.yaw) * 20 - dz * 0.2;
    } else {
      let gx, gz;
      if (this.known) {
        gx = p.x;
        gz = p.z;
        // the interceptor aims well ahead of a moving player to block the road
        if (v.role === 1 && stars >= 3 && pl.speed > 6 && dist > 14) {
          const lead = Math.min(45, dist * 0.7);
          gx += (pl.vel.x / pl.speed) * lead;
          gz += (pl.vel.z / pl.speed) * lead;
        }
      } else {
        // searching: head for the last known position, then comb the blocks around it
        if (Math.hypot(v.sx - v.x, v.sz - v.z) < 14) {
          const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 70;
          v.sx = this.lastX + Math.cos(a) * r;
          v.sz = this.lastZ + Math.sin(a) * r;
          v.routeT = 0;
        }
        gx = v.sx;
        gz = v.sz;
      }
      const gd = Math.hypot(gx - v.x, gz - v.z);
      direct = gd < 70 && (this.known ? v.los : gd < 25);
      if (direct) {
        tx = gx;
        tz = gz;
        v.routeT = 0;
      } else {
        v.routeT -= dt;
        if (v.routeT <= 0) {
          v.routeT = gd > 300 ? 2 : 1;
          this._route(v, gx, gz);
        }
        const path = v.path;
        // advance past reached waypoints, and past ones behind us (closer to the next one than they are)
        while (v.pathI < v.pathN - 2) {
          const ax = path[v.pathI], az = path[v.pathI + 1], bx = path[v.pathI + 2], bz = path[v.pathI + 3];
          if (Math.hypot(ax - v.x, az - v.z) < 7 || Math.hypot(bx - v.x, bz - v.z) < Math.hypot(bx - ax, bz - az)) v.pathI += 2;
          else break;
        }
        tx = v.pathN ? path[v.pathI] : gx;
        tz = v.pathN ? path[v.pathI + 1] : gz;
      }
    }
    let want = Math.atan2(tx - v.x, tz - v.z);
    // off-road: feel ahead for walls and steer to the freer side
    if (direct && v.v > 2) {
      const look = Math.min(30, 5 + v.v * 0.9);
      const ahead = this._probe(v, want, look);
      if (ahead < look && ahead < dist) {
        const l = this._probe(v, want + 0.6, look), r = this._probe(v, want - 0.6, look);
        want += (l >= r ? 1 : -1) * 0.9 * (1 - ahead / look);
      }
    }
    // steer around traffic just ahead
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let blocked = false;
    let avoided = false;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const u = vs[i];
      if (u === v) continue;
      const ox = u.x - v.x, oz = u.z - v.z;
      if (ox > 36 || ox < -36 || oz > 36 || oz < -36) continue;
      const along = ox * fx + oz * fz;
      const lat = -ox * fz + oz * fx;
      // lights and siren: traffic ahead going our way pulls over to the kerb and lets us by
      if (v.siren && !u.pursuit && !u.route && along > 0 && along < 35 && Math.abs(lat) < 6 && Math.sin(u.yaw) * fx + Math.cos(u.yaw) * fz > 0.6) u.yieldT = 2;
      if (!avoided && along > 0 && along < 10 && Math.abs(lat) < u.hw + v.hw + 0.5) {
        avoided = true;
        // it is on our right (+lat): swing left (+yaw); harder the closer it is
        want += (lat > 0 ? 1 : -1) * (0.5 + 0.7 * (1 - along / 10));
        blocked = along < 6;
      }
    }
    // squeeze past traffic that won't move (siren on, everyone else is stopped at a light)
    v.blockT = blocked ? v.blockT + dt : 0;
    if (v.blockT > 1.5) blocked = false;
    let err = want - v.yaw;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    // no real progress for 2 s while far from the player: snagged on a corner or circling a
    // waypoint behind a wall, so skip ahead on the route and re-route soon
    v.slowT += dt;
    if (v.slowT > 2) {
      const moved = Math.hypot(v.x - v.progX, v.z - v.progZ);
      v.stuck = moved < 6 && dist > 20 && !v.leaving ? (v.stuck || 0) + 1 : 0;
      if (v.stuck) {
        v.revT = 1.3; // back out of whatever we are nosed into, then try again
        if (v.pathI < v.pathN - 2) v.pathI += 2;
        v.routeT = Math.min(v.routeT, 0.3);
      }
      v.slowT = 0;
      v.progX = v.x;
      v.progZ = v.z;
    }
    const maxRate = 2.3 * Math.min(1, 0.35 + v.v / 6);
    if (v.stunT > 0) v.stunT -= dt;
    else v.yaw += Math.max(-maxRate * dt, Math.min(maxRate * dt, err));
    let vt = v.leaving ? 14 : VMAX[stars] * (this.known ? 1 : 0.7);
    if (!v.leaving && dist > 200 && !this.sim.inView(v.x, v.z)) vt += 8; // catch up while off screen
    vt *= 1 - Math.min(0.75, Math.abs(err) / 1.6);
    if (!v.leaving && this.known && dist < 30) {
      const toward = (dx * fx + dz * fz) / (dist || 1);
      if (stars <= 1) vt = Math.min(vt, Math.max(0, pl.speed + (dist - 10) * 0.8)); // tail ~10 m behind
      else if (stars >= 3 && pl.speed > 4 && v.role !== 1 && toward > 0.6) vt = Math.max(vt * 0.6, pl.speed + 6); // ram
      else vt = Math.min(vt, pl.speed + Math.max(0, dist - 4.5)); // pull up alongside
    } else if (v.leaving && dist < 16 && (dx * fx + dz * fz) / (dist || 1) > 0.3) vt = Math.min(vt, Math.max(0, dist - 6) * 0.8);
    if (blocked) vt = Math.min(vt, 3);
    if (v.holdT > 0) {
      v.holdT -= dt;
      vt = 0;
    }
    if (v.stunT > 0) vt = Math.min(vt, v.v);
    if (v.revT > 0) {
      // reversing: the wheel is turned the other way so the nose swings toward the target
      v.revT -= dt;
      v.v = Math.max(-5, v.v - 14 * dt);
      v.yaw -= Math.sign(err) * 1.2 * dt;
    } else {
      const a = vt > v.v ? 7 : -12;
      v.v += a * dt;
      if ((a > 0 && v.v > vt) || (a < 0 && v.v < vt)) v.v = vt;
      if (v.v < 0) v.v = Math.min(0, v.v + 14 * dt);
    }
    const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
    const pos = this._pos;
    pos.x = v.x + nfx * v.v * dt;
    pos.z = v.z + nfz * v.v * dt;
    pos.y = v.y;
    const hit = col.resolveCircle(pos, 1.2, 1.5, 0.7, true);
    if (hit.hit) {
      // lose only the part of the speed that goes into the wall; slide along it
      const into = -(nfx * hit.nx + nfz * hit.nz) * Math.sign(v.v);
      if (into > 0) v.v *= 1 - 0.6 * into;
    }
    this._separate(v, pos);
    v.x = pos.x;
    v.z = pos.z;
    v.y = col.groundAt(v.x, v.z, v.y + 1.2, 1.2) + 0.05;
    v.pitch = 0;
    const d = v.dyn;
    d.x = v.x;
    d.z = v.z;
    d.y = v.y;
    d.yaw = v.yaw;
    d.vx = nfx * v.v;
    d.vz = nfz * v.v;
    return dist;
  }

  /** Keep a unit out of other vehicles; a fast unit shoves NPC cars out of its way. */
  _separate(v, pos) {
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const u = vs[i];
      if (u === v) continue;
      const ox = pos.x - u.x, oz = pos.z - u.z;
      if (ox > 9 || ox < -9 || oz > 9 || oz < -9) continue;
      const c = Math.cos(u.yaw), s = Math.sin(u.yaw);
      const lx = ox * c - oz * s, lz = ox * s + oz * c;
      const px = u.hw + 1.0 - Math.abs(lx), pz = u.hz + 1.2 - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue;
      let nx, nz, depth;
      if (px < pz) {
        const sg = lx >= 0 ? 1 : -1;
        nx = c * sg;
        nz = -s * sg;
        depth = px;
      } else {
        const sg = lz >= 0 ? 1 : -1;
        nx = s * sg;
        nz = c * sg;
        depth = pz;
      }
      pos.x += nx * depth;
      pos.z += nz * depth;
      if (!u.pursuit && v.v > 5 && u.hitT <= 0) {
        const J = Math.min(8, v.v * 0.5);
        this.sim.onHit(u, -nx * J, -nz * J, (Math.random() - 0.5) * 2.4);
        bus.emit('sfx', { name: 'crashMetal', x: u.x, z: u.z, volume: 0.6 });
      }
      // lose speed only when driving into it, not when sliding along its side
      if (-(Math.sin(v.yaw) * nx + Math.cos(v.yaw) * nz) * Math.sign(v.v) > 0.5) v.v *= u.pursuit ? 0.9 : 0.6;
    }
  }

  _manageUnits(dt) {
    const stars = this.wanted.stars;
    if (stars > 0 && !this.seq) {
      if (this._activeUnits() < stars) {
        this._spawnT -= dt;
        if (this._spawnT <= 0) {
          this._spawnT = 1.5;
          // the patrol car joins first if it is around
          const pat = this.patrol;
          this._addUnit(pat && pat.active && Math.hypot(pat.x - this.lastX, pat.z - this.lastZ) < 400 ? pat : null);
        }
      }
    }
    for (let i = this.cruisers.length - 1; i >= 0; i--) {
      const v = this.cruisers[i];
      const dist = this._drive(v, dt);
      const offscreen = !this.sim.inView(v.x, v.z);
      if (v.leaving) {
        v.leaveT += dt;
        if ((dist > 120 && offscreen) || v.leaveT > 45) this._despawnUnit(v, i);
        continue;
      }
      // hopelessly far or stuck out of sight: recycle it so a closer unit can spawn
      if (offscreen && !v.los && (dist > 420 || (v.stuck > 2 && dist > 60))) this._despawnUnit(v, i);
    }
  }

  _despawnUnit(v, i) {
    v.pursuit = false;
    v.siren = false;
    for (const o of this.officers) if (o.unit === v) o.unit = null;
    this.sim.despawn(v);
    this.cruisers.splice(i, 1);
  }

  _standDown() {
    for (const v of this.cruisers) {
      v.siren = false;
      v.leaving = true;
      v.leaveT = 0;
      v.holdT = 0;
    }
    for (const o of this.officers) if (o.active) o.mode = 'return';
    bus.emit('sfx:stop', { id: 'siren' });
    bus.emit('map:clear', { group: 'gtpd' });
  }

  // ---------------------------------------------------------------- perception + escape
  _perceive(dt) {
    const p = this.world.player.pos;
    const stars = this.wanted.stars;
    this.seenT += dt;
    this.reportT += dt;
    let seen = false;
    for (const v of this.cruisers) {
      if (v.leaving) continue;
      v.losT -= dt;
      if (v.losT <= 0) {
        v.losT = 0.35;
        const d = Math.hypot(p.x - v.x, p.z - v.z);
        v.los = d < SEE_R && this._los(v, p);
      }
      if (v.los) seen = true;
    }
    // the lane-following patrol car spots a wanted player and joins in
    const pat = this.patrol;
    if (stars > 0 && pat && pat.active && Math.abs(pat.x - p.x) < SEE_R && Math.abs(pat.z - p.z) < SEE_R && (this.world.time.frame + pat.id) % 20 === 0 && this._los(pat, p)) {
      seen = true;
      this._addUnit(pat);
    }
    if (seen) {
      this.seenT = 0;
      this._sighted = true;
    }
    // dispatch keeps feeding the first units your position until one of them has actually seen you
    const dispatch = !this._sighted && this.world.time.elapsed - this._raisedAt < DISPATCH_T;
    this.known = stars > 0 && (this.seenT < KNOWN_SEEN || this.reportT < KNOWN_REPORT || dispatch);
    if (this.known) {
      this.lastX = p.x;
      this.lastZ = p.z;
    }
    if (stars === 0 || this.seq) return;
    const was = this.wanted.state;
    this.wanted.state = this.known ? 'wanted' : 'searching';
    if (this.known) {
      this.searchT = 0;
      if (was === 'searching') for (const v of this.cruisers) v.routeT = 0;
      return;
    }
    if (was === 'wanted') for (const v of this.cruisers) {
      v.sx = this.lastX;
      v.sz = this.lastZ;
      v.routeT = 0;
    }
    // far from every unit the trail goes cold faster
    let near = Infinity;
    for (const v of this.cruisers) if (!v.leaving) near = Math.min(near, Math.hypot(p.x - v.x, p.z - v.z));
    this.searchT += near > 300 ? dt * 2 : dt;
    if (this.searchT > CLEAR_BASE + CLEAR_PER_STAR * stars) this._escaped();
  }

  _clearStars() {
    this.wanted.stars = 0;
    this.wanted.state = 'clear';
    this.known = false;
    this.searchT = 0;
    this._resetRecord();
    this._standDown();
  }

  _escaped() {
    this._clearStars();
    bus.emit('police:chase', { active: false, level: 0 });
    bus.emit('toast', { text: pick(ESCAPE_TEXT), icon: '😎', big: true, time: 3.2 });
    bus.emit('sfx', { name: 'success', volume: 0.7 });
  }

  // ---------------------------------------------------------------- the stop / the arrest
  _respond(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const stars = this.wanted.stars;
    if (stars === 0 || this.seq) return;
    let near = null, nd = Infinity, close = 0;
    for (const v of this.cruisers) {
      if (v.leaving) continue;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      if (d < nd) {
        nd = d;
        near = v;
      }
      if (d < 9) close++;
    }
    const tumble = pl.modeName === 'tumble';
    const slow = pl.speed < 2 || tumble;
    const onFoot = !VEHICLE_MODES.has(pl.modeName);
    // an officer gets out when the player is stopped or on foot near a (nearly) stopped unit
    if (near && nd < (stars === 1 ? 30 : 35) && near.v < 3 && (slow || (onFoot && stars >= 2))) {
      this._stopT += dt;
      if (this._stopT > (stars === 1 ? 1 : 0.4) && !this._officerFor(near)) this._spawnOfficer(near, stars === 1 ? 'ticket' : 'arrest');
    } else if (!slow) this._stopT = 0;

    if (stars === 1) {
      if (near && nd < 70 && this.known) {
        this._hintT -= dt;
        if (this._hintT <= 0) {
          this._hintT = 0.4;
          bus.emit('hint', { text: '🚨 GTPD: pull over — stop to take the ticket', time: 0.5 });
        }
        this._chirpT -= dt;
        if (this._chirpT <= 0) {
          this._chirpT = 4.5;
          bus.emit('sfx', { name: 'siren', x: near.x, z: near.z, volume: 0.6 });
        }
      }
      // ignoring the lights (or driving off on the officer) turns it into a pursuit
      const officerOut = this.officers.some((o) => o.active && o.mode === 'approach');
      if (near && nd < 45 && near.los && pl.speed > 5) this._ignoreT += dt;
      if (this._ignoreT > 10 || (officerOut && pl.speed > 5)) {
        this._ignoreT = 0;
        for (const o of this.officers) if (o.active) o.mode = 'return';
        bus.emit('toast', { text: 'Fleeing a traffic stop. Now it’s a pursuit.', icon: '🚔', bad: true, time: 3 });
        this.offence('flee', { seen: true });
      }
      return;
    }
    // busted?
    const boxed = close >= 2 && pl.speed < 4;
    if ((nd < 7 && slow) || (tumble && nd < 12) || boxed) {
      this._bustT += dt;
      if (this._bustT > (tumble ? 1 : boxed ? 0.8 : 1.5)) this._bust();
    } else this._bustT = Math.max(0, this._bustT - dt * 2);
    // keep running in plain sight and it gets worse
    if (stars < 4 && this.seenT < 0.5 && pl.speed > 8) {
      this._evadeT += dt;
      if (this._evadeT > 45) {
        this._evadeT = 0;
        this.offence('evade', { seen: true });
      }
    }
  }

  _ticket() {
    const { charges, total } = this.chargeSheet();
    this._ui().ticket({ charges, total });
    this._clearStars();
    bus.emit('police:chase', { active: false, level: 0, caught: true, ticket: true });
    bus.emit('toast', { text: `Ticketed: $${total}. Stars cleared, drive safe.`, icon: '🧾', time: 3.2 });
    bus.emit('sfx', { name: 'beep', volume: 0.6 });
  }

  _ui() {
    if (!this.ui && typeof document !== 'undefined') this.ui = new BustedScreen();
    return this.ui;
  }

  _bust() {
    const w = this.world;
    const pl = w.player;
    const stars = this.wanted.stars;
    const ride = this._rideLabel();
    const sheet = this.chargeSheet(ride ? { text: `Impound + towing for your ${ride}`, fine: 95 } : null);
    this.wanted.state = 'busted';
    this.seq = { t: 0, stage: 0, x: pl.pos.x, z: pl.pos.z, stars, sheet };
    this._impound = true;
    bus.emit('police:busted', { stars, charges: sheet.charges, total: sheet.total });
    bus.emit('police:chase', { active: false, level: 0, caught: true, busted: true });
    bus.emit('sfx:stop', { id: 'siren' });
    bus.emit('sfx', { name: 'fail', volume: 0.7 });
    for (const v of this.cruisers) v.holdT = 99;
    input.releaseAll();
    input.enabled = false;
    w.time.scale = 0.3;
    this._ui()?.start();
    // the nearest unit's officer walks over for the cuffs
    let near = null, nd = 40;
    for (const v of this.cruisers) {
      const d = Math.hypot(pl.pos.x - v.x, pl.pos.z - v.z);
      if (d < nd) {
        nd = d;
        near = v;
      }
    }
    if (near && !this._officerFor(near)) this._spawnOfficer(near, 'cuffs');
  }

  _updateSeq(dt) {
    const s = this.seq;
    const w = this.world;
    const pl = w.player;
    s.t += dt / (w.time.scale || 1); // unscaled seconds while the world runs in slow motion
    if (s.stage < 4 && pl.modeName !== 'tumble') {
      // hold the player where they were caught
      pl.vel.x = 0;
      pl.vel.z = 0;
      pl.pos.x = s.x;
      pl.pos.z = s.z;
    }
    if (s.stage === 0 && s.t > 0.55) {
      s.stage = 1;
      bus.emit('sfx', { name: 'click', volume: 1, rate: 0.7 });
    }
    if (s.stage === 1 && s.t > 0.85) {
      s.stage = 2;
      bus.emit('sfx', { name: 'click', volume: 1, rate: 0.6 });
    }
    if (s.stage === 2 && s.t > 1.5) {
      s.stage = 3;
      w.time.scale = 1;
      this._ui()?.fade();
    }
    if (s.stage === 3 && s.t > 2.4) {
      s.stage = 4;
      this._release();
      const ui = this._ui();
      const note = 'Released outside GTPD headquarters, 965 Hemphill Ave NW. Your ride has been impounded.';
      if (ui) ui.showCard({ charges: s.sheet.charges, total: s.sheet.total, stars: s.stars, note }, () => this._endSeq());
      s.cardT = 0;
    }
    if (s.stage === 4) {
      s.cardT += dt;
      if (s.cardT > 12 || !this.ui) this.ui ? this.ui.finish() : this._endSeq();
    }
  }

  /** Behind the black screen: clear the pursuit, impound the ride, move the player to HQ, skip time. */
  _release() {
    const w = this.world;
    const pl = w.player;
    for (let i = this.cruisers.length - 1; i >= 0; i--) this._despawnUnit(this.cruisers[i], i);
    for (const o of this.officers) o.active = false;
    this.wanted.stars = 0;
    this.known = false;
    this.searchT = 0;
    this._resetRecord();
    if (w.game?.missions?.active) w.game.missions.stop('Busted by GTPD', true);
    pl.setMode('walk');
    const hq = this._hqSpot();
    pl.teleport(hq.x, hq.z, hq.heading);
    const hour = (w.time.hour + 2) % 24;
    if (w.game?.time?.set) w.game.time.set(hour);
    else {
      w.time.hour = hour;
      w.sky?.setHour(hour);
    }
    this._impound = false;
    this._px = NaN;
  }

  _endSeq() {
    if (!this.seq) return;
    this.seq = null;
    this.wanted.state = 'clear';
    input.enabled = true;
    this.world.time.scale = 1;
    bus.emit('toast', { text: 'Released on foot. Maybe take the Stinger for a while.', icon: '🚶', time: 3.5 });
  }

  /** A walkable spot on the pavement in front of GTPD HQ, facing the building. */
  _hqSpot() {
    if (this._hq) return this._hq;
    const w = this.world;
    const m = w.meta;
    const bx = (GTPD_HQ.lon - m.lon0) * m.mx;
    const bz = -(GTPD_HQ.lat - m.lat0) * m.mz;
    const near = w.graph.road.nearestEdge(bx, bz, 160);
    let x = bx, z = bz;
    if (near) {
      // from the kerb toward the building until just short of it
      const dx = bx - near.x, dz = bz - near.z;
      const l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      const start = near.edge.width / 2 + 2.5;
      x = near.x + ux * start;
      z = near.z + uz * start;
      for (let d = start; d < Math.min(l, 40); d += 1.5) {
        const cx = near.x + ux * d, cz = near.z + uz * d;
        if (w.collision.buildingAt(cx, cz) || w.collision.buildingAt(cx + ux * 6, cz + uz * 6)) break;
        x = cx;
        z = cz;
      }
    }
    this._hq = { x, z, heading: Math.atan2(bx - x, bz - z) };
    return this._hq;
  }

  // ---------------------------------------------------------------- officers on foot
  _buildOfficers() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.officerMesh = new THREE.InstancedMesh(officerGeometry(), mat, MAX_OFFICERS);
    this.legMesh = new THREE.InstancedMesh(officerLegGeometry(), mat, MAX_OFFICERS * 2);
    this.group = new THREE.Group();
    this.group.name = 'gtpd-officers';
    for (const im of [this.officerMesh, this.legMesh]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceMatrix.array.fill(0);
      im.frustumCulled = false;
      im.castShadow = true;
      this.group.add(im);
    }
    this.officers = [];
    for (let i = 0; i < MAX_OFFICERS; i++) this.officers.push({ active: false, x: 0, y: 0, z: 0, yaw: 0, unit: null, mode: 'approach', purpose: 'ticket', phase: 0, t: 0 });
  }

  _officerFor(v) {
    for (const o of this.officers) if (o.active && o.unit === v) return o;
    return null;
  }

  _spawnOfficer(v, purpose) {
    const o = this.officers.find((q) => !q.active);
    if (!o) return null;
    // out of the driver's door (left side)
    const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw);
    o.active = true;
    o.unit = v;
    o.purpose = purpose;
    o.mode = 'approach';
    o.x = v.x - rx * (v.hw + 0.5);
    o.z = v.z - rz * (v.hw + 0.5);
    o.y = v.y;
    o.yaw = v.yaw;
    o.phase = 0;
    o.t = 0;
    v.holdT = Math.max(v.holdT, 1);
    if (purpose !== 'cuffs') bus.emit('toast', { text: purpose === 'ticket' ? 'An officer walks up to your window…' : 'Officer on foot! Don’t stop now.', icon: '👮', time: 2.4, bad: purpose !== 'ticket' });
    return o;
  }

  _updateOfficers(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const col = this.world.collision;
    let any = false;
    for (let i = 0; i < this.officers.length; i++) {
      const o = this.officers[i];
      if (!o.active) continue;
      any = true;
      o.t += dt;
      let gx = p.x, gz = p.z, speed;
      const v = o.unit;
      if (o.mode === 'return') {
        if (!v || !v.active) {
          o.active = false;
          continue;
        }
        gx = v.x;
        gz = v.z;
        speed = 5.5;
      } else speed = o.purpose === 'ticket' ? 2.2 : 6.4;
      const dx = gx - o.x, dz = gz - o.z;
      const d = Math.hypot(dx, dz);
      if (o.mode === 'return' && d < 1.6) {
        o.active = false;
        if (v) v.holdT = 0;
        continue;
      }
      if (o.mode === 'approach') {
        if (v) v.holdT = Math.max(v.holdT, 0.5);
        if (d < 1.4) {
          if (o.purpose === 'ticket' && pl.speed < 2.5 && !this.seq) {
            o.mode = 'return';
            this._ticket();
          } else if (o.purpose === 'arrest' && pl.speed < 4.5 && !this.seq) {
            o.mode = 'return';
            this._bust();
          }
          speed = 0;
        } else if (d > 45 || (v && Math.hypot(o.x - v.x, o.z - v.z) > 60)) o.mode = 'return'; // gave up on foot
      }
      if (d > 0.01 && speed > 0) {
        const step = Math.min(d - (o.mode === 'approach' ? 1.1 : 0), speed * dt);
        if (step > 0) {
          const pos = this._pos;
          pos.x = o.x + (dx / d) * step;
          pos.z = o.z + (dz / d) * step;
          pos.y = o.y;
          col.resolveCircle(pos, 0.35, 1.8, 0.5, true);
          o.x = pos.x;
          o.z = pos.z;
          o.phase += step * 2.4;
        }
        o.yaw = Math.atan2(dx, dz);
      }
      o.y = col.groundAt(o.x, o.z, o.y + 0.6, 0.6);
      this._writeOfficer(i, o);
    }
    if (!any && !this._officersShown) return;
    this._officersShown = any;
    for (let i = 0; i < this.officers.length; i++) if (!this.officers[i].active) this._hideOfficer(i);
    this.officerMesh.instanceMatrix.needsUpdate = true;
    this.legMesh.instanceMatrix.needsUpdate = true;
  }

  _writeOfficer(i, o) {
    const sw = Math.sin(o.phase) * 0.6;
    writeMatrix(this.officerMesh.instanceMatrix.array, i * 16, o.x, o.y, o.z, o.yaw, 0, 1, 1, 1);
    const rx = -Math.cos(o.yaw) * 0.11, rz = Math.sin(o.yaw) * 0.11;
    writeMatrix(this.legMesh.instanceMatrix.array, i * 32, o.x + rx, o.y + 0.9, o.z + rz, o.yaw, sw, 1, 1, 1);
    writeMatrix(this.legMesh.instanceMatrix.array, i * 32 + 16, o.x - rx, o.y + 0.9, o.z - rz, o.yaw, -sw, 1, 1, 1);
  }

  _hideOfficer(i) {
    this.officerMesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16);
    this.legMesh.instanceMatrix.array.fill(0, i * 32, i * 32 + 32);
  }

  // ---------------------------------------------------------------- presentation
  _presentation(dt) {
    const stars = this.wanted.stars;
    const p = this.world.player.pos;
    let nearest = Infinity;
    for (const v of this.cruisers) if (!v.leaving) nearest = Math.min(nearest, Math.hypot(p.x - v.x, p.z - v.z));
    if (stars >= 2 && nearest < Infinity && !this.seq) {
      this._sirenT -= dt;
      if (this._sirenT <= 0) {
        this._sirenT = 0.25;
        bus.emit('sfx:loop', { id: 'siren', name: 'siren', volume: Math.max(0.12, Math.min(1, 1 - nearest / 260)) });
      }
    }
    if (stars > 0 && !this.seq) {
      this._markerT -= dt;
      if (this._markerT <= 0) {
        this._markerT = 0.5;
        bus.emit('map:clear', { group: 'gtpd' });
        for (const v of this.cruisers) if (!v.leaving) bus.emit('map:marker', { x: v.x, z: v.z, color: '#3b82f6', size: 5, pulse: true, group: 'gtpd', label: 'GTPD' });
      }
    }
    this._flashLights();
  }

  _flashLights() {
    const lb = this.sim.lightbar;
    const t = this.world.time.elapsed;
    const vs = this.sim.vehicles;
    let any = false;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.type !== T_POLICE) continue;
      const ph = v.siren ? ((t * 7) | 0) % 2 : -1;
      const code = ph + 1;
      if (code === v._lbCode) continue;
      v._lbCode = code;
      if (ph === 0) lb.setColorAt(v.slot, _rgb(1, 0.2, 0.12));
      else if (ph === 1) lb.setColorAt(v.slot, _rgb(0.12, 1, 1));
      else lb.setColorAt(v.slot, _rgb(0.16, 0.16, 0.16));
      any = true;
    }
    if (any) lb.instanceColor.needsUpdate = true;
  }

  /** Tell NPC drivers where a fast / wanted player is so they can swerve, honk and flee. */
  _updateThreat() {
    const pl = this.world.player;
    const fast = pl.speed > 6 && (VEHICLE_MODES.has(pl.modeName) || this.wanted.stars >= 2);
    if (!fast || this.seq) {
      this.sim.threat = null;
      return;
    }
    const t = this._threat;
    t.x = pl.pos.x;
    t.z = pl.pos.z;
    t.vx = pl.vel.x;
    t.vz = pl.vel.z;
    t.speed = pl.speed;
    t.wanted = this.wanted.stars;
    this.sim.threat = t;
  }

  update(dt) {
    this._niceCooldown -= dt;
    if (this.seq) this._updateSeq(dt);
    else {
      this._checkStopLines(dt);
      this._checkNearMiss(dt);
      // an old record of warnings expires after a few quiet minutes
      if (this.wanted.stars === 0 && this.charges.size && this.world.time.elapsed - this._lastOffence > 180) this._resetRecord();
    }
    this._updateThreat();
    this._managePatrol(dt);
    this._perceive(dt);
    this._respond(dt);
    this._manageUnits(dt);
    this._updateOfficers(dt);
    this._presentation(dt);
  }
}

const _c = new THREE.Color();
const _rgb = (r, g, b) => _c.setRGB(r, g, b);
