// GTPD: wanted stars, the police response, tickets, the arrest and the fine.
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
//   Running an officer over (on / in  +1★, at least 3★, and the dearest hit on the sheet: a civilian is
//     a vehicle, officers.js)         $450, an officer $1,500. The officer is back up after a few seconds.
//   Running Buzz over with a car      5★ at once (buzz:hit from npc/specials.js).
//   Misusing a blue-light phone       the 3rd call within 5 min: 1★ (src/traffic/bluelight.js).
//   Taking a car                      from traffic: ≥1★ (+1 if already wanted) · parked: only if seen (1★)
//                                     · a cruiser: ≥3★ (+1 if already wanted) · a bus: ≥2★ (+1 if wanted).
//   Fleeing a stop                    ignoring the 1★ pull-over (or driving off on the officer): 2★.
//   Evading                           45 s of being chased in sight at 2-3★: +1★ (4★: 60 s → 5★).
// Stars never decay while anyone knows where you are. State is 'wanted' (solid stars) while a unit or an
// officer sees you (and for 2 s + 0.5 s per star after), for 8 s after an offence (dispatch has a
// report) and, when the stars first appear, until the first unit has found you (max 30 s); otherwise
// 'searching' (stars blink): units and officers fan out from the last sighting toward where you were
// heading. Searching uninterrupted for 10 s + 4 s per star clears the stars (twice as fast 300 m from
// every unit): breaking line of sight and staying hidden is how you escape.
//
// ── Response (src/traffic/units.js, officers.js, weapons.js) ───────────────────────────────────────
//   1★ one cruiser lights up, follows ~10 m behind and asks you to pull over. Stop near it: an officer
//      walks up and writes a ticket (stars clear). Keep driving for 10 s with it on you: "fleeing", 2★.
//   2★ pursuit, 2 units chasing and intercepting; officers on foot with tasers.
//   3★ 3 units: roadblocks with spike strips, PIT / boxing, bean-bags, the drone jammer. 4★ 5, 5★ 6.
// Helicopters (src/traffic/helicopters.js): none at 0-2★. 3★: one, only for a player who has stood on a
//   roof out of the ground officers' reach (6 m+ above the street) for 4 s while GTPD knows where they
//   are; once up it stays for the pursuit. 4★+: one at once, then one more after 40, 100, 190, 310, 460 s
//   at 4★+ (gaps of 60 s, +30 s each), that clock running ×1.5 at 5★. All take off from GTPD HQ and
//   fly home when the pursuit ends. A helicopter with line of sight counts as GTPD seeing you
//   (searching, only its searchlight pool does); it fires bean-bags / nets from the door, and a player who stays down or still
//   on a roof at 3★+ gets an officer roped down onto that roof to make the arrest.
// A cruiser hitting you knocks you about (spins / dents your ride, knocks you off a bike or your feet);
// it never arrests you. Arrest = an officer on foot reaches you while you are down, on foot, or stopped
// in / on a ride (boxed in, spiked, out of road). A Stinger passenger is not safe either (passenger.js):
// while GTPD knows where you are, a unit within 25 m of the bus in sight for 1.5 s has the driver pull
// over to the kerb and wait; an officer at the door of the stopped bus for 1 s boards it and writes the
// 1★ ticket aboard (the bus then carries on) or, at 2★+, takes you off and cuffs you beside it. Get off
// (E) or take the wheel (R) before that. A passenger GTPD has lost is only noticed from within 30 m.
// Then: the grab and cuffs, BUSTED, the fine: charges ×
// an evasion multiplier (time chased at 2★+ and the peak stars, see fineMultiplier()), compared with the
// personal best (src/game/progress.js). Release on foot outside GTPD HQ (965 Hemphill Ave NW), ride
// impounded, stars reset, clock +2 h.
//
// Events emitted: traffic:redlight, traffic:crash, police:chase {active, level, caught?, busted?, ticket?},
//   police:busted {stars, charges, total, base, multiplier, evaded, peak, best, record},
//   police:escaped {evaded, peak}, police:hit {kind: 'taser'|'beanbag'|'net'|'jammer'|'spikes'|'pit'},
//   police:miss {kind}, toast, hint, sfx, sfx:loop / sfx:stop ('siren', 'heli'), map:marker / map:clear ('gtpd').
// Events consumed: player:bump, npc:hit, buzz:hit (carjacks are reported by traffic/index.js takeVehicle() through
//   onCarjack(kind, police)).
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';
import { RED, GREEN } from './signals.js';
import { T_POLICE } from './models.js';
import { BustedScreen } from '../ui/busted.js';
import { PursuitHud } from '../ui/pursuit.js';
import { Units } from './units.js';
import { Officers } from './officers.js';
import { Weapons, KIT, JAM } from './weapons.js';
import { Passenger, BUS_SEE_R } from './passenger.js';
import { Helicopters } from './helicopters.js';

const VEHICLE_MODES = new Set(['scooter', 'bike', 'wreck', 'car']);
const CAR_MODES = new Set(['wreck', 'car']);
const MASS = { car: 1, wreck: 1.4, scooter: 0.12, bike: 0.13, drone: 0.05, heli: 1.6 }; // relative to a sedan; default 0.09
const SEE_R = 120;
const SKY_R = 260; // a swinger or drone up in the open sky is seen from further
const NEAR_R = 14; // this close, an officer or a unit notices you whatever is in between
const WITNESS_R = 90;
const KNOWN_REPORT = 8;
const DISPATCH_T = 30; // s: after the stars first appear, units are guided to you until one sees you
const CLEAR_BASE = 10;
const CLEAR_PER_STAR = 4;
const MAX_OFFICERS = [0, 1, 3, 4, 6, 8];
const GTPD_HQ = { lat: 33.7812167, lon: -84.4033243 }; // 965 Hemphill Ave NW (OSM way 751387123)
const STUN = { taser: KIT.taser.stun, beanbag: KIT.beanbag.stun, net: KIT.net.stun, jammer: JAM.stun };
const FLAT_SPEED = 10; // m/s: the most a ride on shredded tyres does
const LIMP_SPEED = 8; // m/s: a wrecked engine
const RIMS_SPEED = 1.4; // m/s: a second strip on tyres already flat: a crawl, too slow to knock anyone down (cars plough above 1.5)

const FINE = { red: 125, jaywalk: 40, ped: 450, officer: 1500, ram: 300, cruiser: 800, carjack: 1200, busjack: 2500, grandtheft: 5000, flee: 350, evade: 500, spikes: 250, buzz: 8000, phone: 150, heli: 20000, helijack: 25000, blast: 12000 };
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
  'GTPD is in pursuit! Break line of sight and hide to lose them.',
  'Three stars: roadblocks, spike strips and bean-bags. Stay off the roofs.',
  'Four stars: every cruiser on campus, and a helicopter.',
  'Five stars: helicopters too. Even the Ramblin’ Wreck is impressed.',
];
const HIT_TEXT = {
  taser: ['Tased! Bzzzzt.', 'Taser! Every muscle says no.', 'ZAP. That’s a taser.'],
  beanbag: ['Bean-bagged! Oof.', 'Bean-bag round, right in the dignity.', 'Thwump. Bean-bag.'],
  net: ['Netted! Drone down.', 'Caught in a net like a very expensive fish.'],
  jammer: ['Signal jammed! The drone drops like a rock.', 'GTPD jammed your drone. Gravity takes over.'],
};

const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const plural = (n, s, p = s + 's') => (n === 1 ? s : p);

/** The evasion multiplier: grows with time chased at 2★+ (×1 at 0 s, ×4 at 60 s) and the peak stars. */
export function fineMultiplier(evaded, peak) {
  const time = 1 + Math.max(0, evaded) / 20;
  const heat = 1 + 0.25 * Math.max(0, peak - 2);
  return Math.max(1, Math.round(time * heat * 10) / 10);
}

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
    this.lastVX = 0;
    this.lastVZ = 0;
    this.lostAt = 0;
    // response timers
    this._stopT = 0;
    this._ignoreT = 0;
    this._evadeT = 0;
    this._standT = 0;
    // the pursuit record: seconds chased at 2★+ and the peak stars (for the fine multiplier)
    this.evadeT = 0;
    this.peak = 0;
    // the player's ride: flat tyres (s left), body damage (0..100+)
    this.flatT = 0;
    this.rims = false;
    this.damage = 0;
    this._rideMode = '';
    this._downT = 0; // keep a tased player on the ground this long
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
    this.hud = null;
    this._a = { x: 0, y: 0, z: 0 };
    this._b = { x: 0, y: 0, z: 0 };
    this._threat = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, wanted: 0 };
    this._hudState = { stars: 0, state: 'clear', evaded: 0, mult: 1, base: 0, best: 0, threat: null, flat: 0, damage: 0, caught: false };
    this.units = new Units(world, sim, this);
    this.officers = new Officers(world, this);
    this.weapons = new Weapons(world, this);
    this.passenger = new Passenger(world, this);
    this.helis = new Helicopters(world, this);
    this.group = new THREE.Group();
    this.group.name = 'gtpd';
    this.group.add(this.officers.group, this.weapons.group);
    this.group.add(this.helis.group);
    bus.on('player:bump', (e) => this._onBump(e));
    bus.on('npc:hit', (e) => this._onNpcHit(e));
    bus.on('buzz:hit', () => this.offence('buzz', { seen: true, text: 'You ran over Buzz. All of GTPD is coming for you.' }));
    bus.on('player:mode', (e) => this._onMode(e));
    bus.on('smoke:burst', (e) => this._onSmoke(e));
  }

  /** Pursuit units (live array; includes ones leaving). */
  get cruisers() {
    return this.units.list;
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

  maxOfficers() {
    return MAX_OFFICERS[this.wanted.stars] || 0;
  }

  /** At most this many shots aimed at / flying at the player at once, so each one can be read and dodged. */
  maxShots() {
    const s = this.wanted.stars;
    return s >= 5 ? 3 : s >= 3 ? 2 : 1;
  }

  shotsAtPlayer() {
    let n = 0;
    for (const s of this.weapons.shots) if (s.active) n++;
    return n;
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
      case 'phone':
        floor = 1;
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
      case 'officer':
        floor = 3;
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
      case 'busjack':
        floor = 2;
        add = s > 0 ? 1 : 0;
        break;
      case 'evade':
        add = 1;
        cap = s >= 4 ? 5 : 4;
        break;
      case 'buzz':
        floor = 5;
        break;
      case 'heli':
        floor = 4;
        break;
      case 'helijack':
        floor = 4;
        add = 1;
        break;
      case 'blast':
        floor = 4;
        break;
      default:
    }
    const next = Math.min(5, Math.max(floor, Math.min(cap, s + add)));
    if (floor > 0 || seen) this.reportT = 0; // somebody called it in
    if (next > s) this._raise(next, info.text);
    else if (info.text) bus.emit('toast', { text: info.text, icon: '🚨', bad: true, time: 3 });
    else if (s === 0 && info.warn) bus.emit('toast', { text: info.warn, icon: '⚠️', time: 2.6 });
  }

  _raise(n, text = STAR_TEXT[n]) {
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
      this._evadeT = 0;
      this.evadeT = 0;
      this.peak = 0;
    }
    bus.emit('police:chase', { active: true, level: n });
    bus.emit('toast', { text, icon: '🚨', big: n >= 2 && was < 2, bad: true, time: 3 });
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
        case 'officer': text = n === 1 ? `Running over a GTPD officer with your ${ride}` : `Running over ${n} GTPD officers with your ${ride}`; break;
        case 'ram': text = `Bumper cars with ${n} unsuspecting ${plural(n, 'motorist')}`; break;
        case 'phone': text = `Misusing a blue-light emergency phone${n > 1 ? ` (${n} times)` : ''}`; break;
        case 'cruiser': text = `Introducing a GTPD cruiser to your ${ride}${n > 1 ? ` (${n} times)` : ''}`; break;
        case 'carjack': text = `"Borrowing" ${n} ${plural(n, 'car')} without asking`; break;
        case 'grandtheft': text = 'Grand theft cruiser (it still smells like coffee)'; break;
        case 'busjack': text = n === 1 ? 'Taking a Stinger off its route' : `Taking ${n} Stingers off their routes`; break;
        case 'spikes': text = 'Wear and tear on a GTPD spike strip'; break;
        case 'flee': text = 'Fleeing a traffic stop'; break;
        case 'evade': text = 'Leading GTPD on a scenic tour of campus'; break;
        case 'buzz': text = `Running over Buzz with your ${ride}${n > 1 ? ` (${n} times)` : ''}`; break;
        case 'heli': text = n === 1 ? 'Shooting down a GTPD helicopter (the budget office would like a word)' : `Shooting down ${n} GTPD helicopters`; break;
        case 'helijack': text = n === 1 ? 'Grand theft helicopter (the pilot wants his thermos back)' : `Grand theft helicopter, ${n} times over`; break;
        case 'blast': text = n === 1 ? 'Blowing up a GTPD cruiser (the crew got out, the radar gun did not)' : `Blowing up ${n} GTPD cruisers`; break;
        default: text = kind;
      }
      out.push({ text, fine: FINE[kind] * (kind === 'flee' || kind === 'grandtheft' || kind === 'spikes' ? 1 : n) });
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
    // a hijacked Stinger drives as a car but weighs as much as six of them
    const m = pl.mode?.isBus ? 6 : MASS[mode] ?? 0.09;
    const J = Math.min(14, (impact * m * 1.6) / (1 + m));
    const jx = -hit.nx * J, jz = -hit.nz * J;
    const rx = pl.pos.x - v.x, rz = pl.pos.z - v.z;
    const spin = Math.max(-3, Math.min(3, (rz * jx - rx * jz) / ((v.hw * v.hw + v.hz * v.hz) / 3)));
    // how hard the car drove into the player (as opposed to the player into it)
    const carToward = Math.max(0, v.dyn.vx * hit.nx + v.dyn.vz * hit.nz);
    if (v.pursuit) {
      v.hitT = 3;
      if (J > 2) {
        v.v *= 0.5;
        v.yaw += spin * 0.25;
        v.stunT = 0.8;
      }
      if (!v.leaving && carToward > 2) this._rammed(v, hit, carToward, impact);
    } else this.sim.onHit(v, jx, jz, spin);
    if (impact > 5) {
      bus.emit('traffic:crash', { x: v.x, z: v.z, impact, with: v.type === T_POLICE ? 'police' : v.route ? 'bus' : 'car' });
      bus.emit('sfx', { name: 'crashMetal', x: v.x, z: v.z, volume: Math.min(1, impact / 12) });
    }
    // only the player's own driving counts (being rear-ended by a cruiser is not an offence)
    const into = impact - carToward;
    if (v.type === T_POLICE && !v.wreck && into > 3) {
      // on patrol, in traffic or driving away after a pursuit, a ticket or a call: it comes after you
      this.offence('cruiser', { seen: true });
      this.units.recall(v);
    }
    else if (v.type !== T_POLICE && into > 7 && VEHICLE_MODES.has(mode)) this.offence('ram');
  }

  /**
   * A unit rammed the player. It never arrests anyone: it dents and spins a car (a hit on the rear
   * quarter is a PIT), and the player's own ride mode knocks them off a bike or off their feet.
   */
  _rammed(v, hit, carToward, impact) {
    const pl = this.world.player;
    if (!CAR_MODES.has(pl.modeName)) return;
    const was = this.damage;
    this.damage += 6 + carToward * 3.5 + impact * 0.5;
    // where on the player's car the cruiser struck (n points from the cruiser to the player)
    const fx = Math.sin(pl.heading), fz = Math.cos(pl.heading);
    const along = -(hit.nx * fx + hit.nz * fz); // + = it hit the front
    const lat = -(-hit.nx * fz + hit.nz * fx); // + = it hit the right side
    if (along < 0.35 && Math.abs(lat) > 0.3 && pl.speed > 5) {
      // PIT: the tail is shoved sideways and the car swaps ends
      const k = Math.min(1.3, 0.35 + carToward * 0.07);
      pl.heading += (lat > 0 ? 1 : -1) * k;
      pl.vel.x *= 0.65;
      pl.vel.z *= 0.65;
      this.world.cameraRig?.addShake(0.7);
      bus.emit('police:hit', { kind: 'pit' });
      const now = this.world.time.elapsed;
      if (now - (this._pitToast || -99) > 6) {
        this._pitToast = now;
        bus.emit('toast', { text: 'PIT manoeuvre! You’re spun around.', icon: '🌀', bad: true, time: 2 });
      }
    }
    if (was < 100 && this.damage >= 100) bus.emit('toast', { text: 'Engine’s wrecked. You’re limping now.', icon: '💨', bad: true, time: 2.6 });
    else if (was < 50 && this.damage >= 50) bus.emit('toast', { text: 'Your ride is taking a beating', icon: '🔧', bad: true, time: 2 });
  }

  _onNpcHit(e) {
    if (this.seq || (e.impact ?? 5) < 2.5) return;
    const mode = this.world.player.modeName;
    if (VEHICLE_MODES.has(mode)) this.offence('ped');
  }

  /**
   * The crime hook for taking a vehicle (called by traffic/index.js takeVehicle()).
   * kind: 'traffic' | 'parked' | 'bus'; police: true for a GTPD cruiser.
   */
  onCarjack(kind, police) {
    if (police) {
      if (this.wanted.stars === 0) bus.emit('toast', { text: 'You stole a GTPD cruiser. That is… a choice.', icon: '🚓', bad: true, time: 3 });
      this.offence('grandtheft', { seen: true });
    } else if (kind === 'bus') this.offence('busjack', { seen: true });
    else this.offence('carjack', { parked: kind === 'parked' });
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
    return this.world.collision.lineOfSight(a, b) && !this.world.smoke?.blocks(a, b);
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

  /** A unit leaves the pursuit for good (taken by the player, despawned). */
  dropUnit(v) {
    this.units.drop(v);
    if (v === this.patrol) this.patrol = null;
  }

  _standDown() {
    this.units.standDown();
    this.officers.standDown();
    this.helis.standDown();
    this.weapons.clear();
    this.flatT = 0;
    this.rims = false;
    bus.emit('sfx:stop', { id: 'siren' });
    bus.emit('map:clear', { group: 'gtpd' });
  }

  // ---------------------------------------------------------------- perception + escape
  /** Is the player up in the open (swinging, flying, on a roof)? Then they can be seen from further. */
  _skyline() {
    const pl = this.world.player;
    const p = pl.pos;
    return pl.modeName === 'drone' || pl.modeName === 'swing' || pl.modeName === 'heli' || p.y - this.world.terrain.heightAt(p.x, p.z) > 8;
  }

  _perceive(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const stars = this.wanted.stars;
    this.seenT += dt;
    this.reportT += dt;
    let seen = false;
    const hidden = this.passenger.hidden;
    const range = hidden ? BUS_SEE_R : this._skyline() ? SKY_R : SEE_R;
    // in a smoke cloud nobody notices you just for being close
    const smoke = this.world.smoke;
    const fogged = !!smoke?.any && smoke.inside(p.x, p.y + 1, p.z);
    const noticeR = fogged ? 0 : NEAR_R;
    for (const v of this.cruisers) {
      if (v.leaving) continue;
      v.losT -= dt;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      if (v.losT <= 0) {
        v.losT = 0.3;
        v.los = d < range && this._los(v, p);
      }
      if (v.los || d < noticeR) seen = true;
    }
    for (const o of this.officers.list) {
      if (!o.active || o.mode === 'return' || o.mode === 'leave' || o.mode === 'down') continue;
      // one coughing in the smoke notices nobody
      if (o.daze > 0) continue;
      if (o.los || Math.hypot(p.x - o.x, p.z - o.z) < noticeR * 0.7) seen = true;
    }
    if (this.helis.seeing) seen = true;
    // the lane-following patrol car spots a wanted player and joins in
    const pat = this.patrol;
    if (stars > 0 && pat && pat.active && Math.abs(pat.x - p.x) < (hidden ? BUS_SEE_R : SEE_R) && Math.abs(pat.z - p.z) < (hidden ? BUS_SEE_R : SEE_R) && (this.world.time.frame + pat.id) % 20 === 0 && this._los(pat, p)) {
      seen = true;
      this.units.add(pat);
    }
    if (seen) {
      this.seenT = 0;
      this._sighted = true;
    }
    // dispatch keeps feeding the first units your position until one of them has actually seen you
    const dispatch = !this._sighted && this.world.time.elapsed - this._raisedAt < DISPATCH_T;
    const wasKnown = this.known;
    this.known = stars > 0 && !(fogged && !seen) && (this.seenT < 2 + 0.5 * stars || this.reportT < KNOWN_REPORT || dispatch);
    if (this.known) {
      this.lastX = p.x;
      this.lastZ = p.z;
      this.lastVX = pl.vel.x;
      this.lastVZ = pl.vel.z;
    } else if (wasKnown) this.lostAt = this.world.time.elapsed;
    if (stars === 0 || this.seq) return;
    const was = this.wanted.state;
    this.wanted.state = this.known ? 'wanted' : 'searching';
    if (this.known) {
      this.searchT = 0;
      if (was === 'searching') for (const v of this.cruisers) v.routeT = 0;
      return;
    }
    // far from every unit the trail goes cold faster
    let near = Infinity;
    for (const v of this.cruisers) if (!v.leaving) near = Math.min(near, Math.hypot(p.x - v.x, p.z - v.z));
    this.searchT += near > 300 ? dt * 2 : dt;
    if (this.searchT > CLEAR_BASE + CLEAR_PER_STAR * stars) this._escaped();
  }

  /**
   * Where searcher `slot` should look next: ahead of the last sighting along the way the player was
   * going (further the longer they have been gone), fanned out so the searchers don't bunch.
   */
  searchPoint(slot, out) {
    const lost = Math.max(0, this.world.time.elapsed - this.lostAt);
    const sp = Math.hypot(this.lastVX, this.lastVZ);
    const hx = sp > 1 ? this.lastVX / sp : 0, hz = sp > 1 ? this.lastVZ / sp : 0;
    const reach = Math.min(260, Math.max(sp, 4) * Math.min(lost + 2, 12) * 0.75);
    const cx = this.lastX + hx * reach, cz = this.lastZ + hz * reach;
    const FAN = [0, 0.75, -0.75, 1.5, -1.5, 2.4, -2.4, Math.PI, 0.35, -0.35];
    const base = sp > 1 ? Math.atan2(hx, hz) : Math.random() * Math.PI * 2;
    const a = base + FAN[slot % FAN.length] + (Math.random() - 0.5) * 0.5;
    const r = (slot === 0 ? 10 : 30) + Math.min(150, lost * 6) * (0.6 + Math.random() * 0.6);
    out.x = cx + Math.sin(a) * r;
    out.z = cz + Math.cos(a) * r;
    const b = this.world.bounds;
    out.x = Math.max(b.minX + 20, Math.min(b.maxX - 20, out.x));
    out.z = Math.max(b.minZ + 20, Math.min(b.maxZ - 20, out.z));
    return out;
  }

  _clearStars() {
    this.wanted.stars = 0;
    this.wanted.state = 'clear';
    this.known = false;
    this.searchT = 0;
    this.evadeT = 0;
    this.peak = 0;
    this._resetRecord();
    this._standDown();
  }

  _escaped() {
    const evaded = this.evadeT, peak = this.peak;
    this._clearStars();
    bus.emit('police:chase', { active: false, level: 0, escaped: true });
    bus.emit('police:escaped', { evaded, peak });
    const time = evaded >= 1 ? ` after ${clock(evaded)}` : '';
    bus.emit('toast', { text: `${pick(ESCAPE_TEXT)}${time}`, icon: '😎', big: true, time: 3.6 });
    if (evaded > 30) setTimeout(() => bus.emit('toast', { text: `Escaped at ${'★'.repeat(peak)} — the fine would have been ×${fineMultiplier(evaded, peak).toFixed(1)}`, icon: '🏃', time: 3.4 }), 600);
    bus.emit('sfx', { name: 'success', volume: 0.8 });
  }

  // ---------------------------------------------------------------- the stop / the arrest
  _respond(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const stars = this.wanted.stars;
    if (stars === 0 || this.seq) return;
    let near = null, nd = Infinity;
    for (const v of this.cruisers) {
      if (v.leaving) continue;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      if (d < nd) {
        nd = d;
        near = v;
      }
    }
    if (stars === 1) {
      // the pull-over: stop near the cruiser and an officer walks up to write the ticket
      const slow = (this.passenger.bus?.speed ?? pl.speed) < 2; // a passenger: the bus has stopped
      if (near && nd < 30 && near.v < 3 && slow) {
        this._stopT += dt;
        if (this._stopT > 1 && !this.officers.forUnit(near)) {
          if (this.officers.spawn(near, 'ticket')) bus.emit('toast', { text: 'An officer walks up to your window…', icon: '👮', time: 2.4 });
        }
      } else if (!slow) this._stopT = 0;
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
      const officerOut = this.officers.list.some((o) => o.active && o.mode === 'ticket');
      if (near && nd < 45 && near.los && pl.speed > 5) this._ignoreT += dt;
      if (this._ignoreT > 10 || (officerOut && pl.speed > 5)) {
        this._ignoreT = 0;
        for (const o of this.officers.list) if (o.active && o.mode === 'ticket') o.mode = 'return';
        bus.emit('toast', { text: 'Fleeing a traffic stop. Now it’s a pursuit.', icon: '🚔', bad: true, time: 3 });
        this.offence('flee', { seen: true });
      }
      return;
    }
    // standing still in sight of GTPD at 2★+ is giving yourself up
    const seenNow = this.seenT < 0.3;
    if (seenNow && pl.speed < 0.5 && (pl.modeName === 'walk' || CAR_MODES.has(pl.modeName)) && nd < 90) {
      this._standT += dt;
      if (this._standT > 1.5) {
        this._hintT -= dt;
        if (this._hintT <= 0) {
          this._hintT = 0.5;
          bus.emit('hint', { text: '🙌 Hands up — GTPD is coming to cuff you. Or run.', time: 0.6 });
        }
      }
    } else this._standT = 0;
    // keep running in plain sight and it gets worse
    if (stars < 5 && this.seenT < 0.5 && pl.speed > 6) {
      this._evadeT += dt;
      if (this._evadeT > (stars >= 4 ? 60 : 45)) {
        this._evadeT = 0;
        this.offence('evade', { seen: true });
      }
    }
  }

  /** The 1★ officer reached the window. */
  ticketBy() {
    if (this.seq || this.wanted.stars !== 1) return;
    const { charges, total } = this.chargeSheet();
    this._ui()?.ticket({ charges, total });
    this._clearStars();
    bus.emit('police:chase', { active: false, level: 0, caught: true, ticket: true });
    bus.emit('toast', { text: `Ticketed: $${total}. Stars cleared, drive safe.`, icon: '🧾', time: 3.2 });
    bus.emit('sfx', { name: 'beep', volume: 0.6 });
  }

  _ui() {
    if (!this.ui && typeof document !== 'undefined') this.ui = new BustedScreen();
    return this.ui;
  }

  /** The fine as it stands: charges, the evasion multiplier and the total. */
  fineSheet() {
    const ride = this._rideLabel();
    const sheet = this.chargeSheet(ride ? { text: `Impound + towing for your ${ride}`, fine: 95 } : null);
    const peak = Math.max(this.peak, this.wanted.stars);
    const multiplier = fineMultiplier(this.evadeT, peak);
    return { charges: sheet.charges, base: sheet.total, evaded: this.evadeT, peak, multiplier, total: Math.round(sheet.total * multiplier) };
  }

  /** An officer has hold of the player: the grab and cuffs, then BUSTED. */
  catchBy(o) {
    if (this.seq) return;
    const w = this.world;
    const pl = w.player;
    const stars = this.wanted.stars;
    const fine = this.fineSheet();
    const rec = w.game?.progress?.recordArrest?.(fine.total, fine.evaded) || { best: fine.total, prev: 0, record: false, longest: fine.evaded };
    this.wanted.state = 'busted';
    this.seq = { stage: 'grab', t: 0, x: pl.pos.x, z: pl.pos.z, stars, fine, rec, officer: o };
    this._impound = true;
    o.mode = 'cuff';
    this.weapons.clear();
    for (const q of this.officers.list) if (q.active && q !== o && q.mode !== 'leave' && q.mode !== 'down') {
      q.mode = 'chase';
    }
    for (const v of this.cruisers) v.holdT = 99;
    input.releaseAll();
    input.enabled = false;
    bus.emit('police:busted', { stars, charges: fine.charges, total: fine.total, base: fine.base, multiplier: fine.multiplier, evaded: fine.evaded, peak: fine.peak, best: rec.best, record: rec.record });
    bus.emit('police:chase', { active: false, level: 0, caught: true, busted: true });
    bus.emit('sfx:stop', { id: 'siren' });
    bus.emit('sfx', { name: 'whistle', volume: 0.8, x: o.x, z: o.z });
    bus.emit('toast', { text: pick(['Gotcha!', 'Hands behind your back!', 'Caught! The officer has you.', 'End of the line, Yellow Jacket.']), icon: '👮', big: true, bad: true, time: 2 });
  }

  _updateSeq(dt) {
    const s = this.seq;
    const w = this.world;
    const pl = w.player;
    s.t += dt / (w.time.scale || 1); // unscaled seconds while the world runs in slow motion
    if (s.stage !== 'card' && pl.modeName !== 'tumble') {
      // hold the player where they were caught
      pl.vel.x = 0;
      pl.vel.z = 0;
      if (pl.modeName === 'drone' || pl.modeName === 'swing' || pl.modeName === 'heli') pl.vel.y = Math.min(0, pl.vel.y);
      pl.pos.x = s.x;
      pl.pos.z = s.z;
    }
    if (pl.modeName === 'tumble') {
      s.x = pl.pos.x;
      s.z = pl.pos.z;
      this._keepDown(pl, 9);
    }
    // the officer stands at the player's side for the cuffs
    const o = s.officer;
    if (o && o.active && s.stage !== 'card') {
      const dx = o.x - pl.pos.x, dz = o.z - pl.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const inCar = CAR_MODES.has(pl.modeName);
      const want = inCar ? 1.9 : 0.75;
      o.x = pl.pos.x + (dx / d) * (d + (want - d) * Math.min(1, dt * 8));
      o.z = pl.pos.z + (dz / d) * (d + (want - d) * Math.min(1, dt * 8));
      o.yaw = Math.atan2(-dx, -dz);
      o.mode = 'cuff';
    }
    if (s.stage === 'grab') {
      if (!s.c1 && s.t > 0.45) {
        s.c1 = true;
        bus.emit('sfx', { name: 'click', volume: 1, rate: 0.7 });
      }
      if (!s.c2 && s.t > 0.75) {
        s.c2 = true;
        bus.emit('sfx', { name: 'click', volume: 1, rate: 0.6 });
      }
      if (s.t > 1.25) {
        s.stage = 'stamp';
        s.t = 0;
        w.time.scale = 0.35;
        this._ui()?.start();
        bus.emit('sfx', { name: 'fail', volume: 0.7 });
      }
    } else if (s.stage === 'stamp' && s.t > 1.0) {
      s.stage = 'fade';
      s.t = 0;
      w.time.scale = 1;
      this._ui()?.fade();
    } else if (s.stage === 'fade' && s.t > 0.9) {
      s.stage = 'card';
      s.t = 0;
      this._release();
      const ui = this._ui();
      const note = 'Released outside GTPD headquarters, 965 Hemphill Ave NW. Your ride has been impounded.';
      const f = s.fine;
      if (ui) {
        ui.showCard({ charges: f.charges, base: f.base, evaded: f.evaded, peak: f.peak, multiplier: f.multiplier, total: f.total, best: s.rec.best, prevBest: s.rec.prev, record: s.rec.record, longest: s.rec.longest, stars: s.stars, note }, () => this._endSeq());
      }
    } else if (s.stage === 'card') {
      if (s.t > 14 || !this.ui) this.ui ? this.ui.finish() : this._endSeq();
    }
  }

  /** Behind the black screen: clear the pursuit, impound the ride, move the player to HQ, skip time. */
  _release() {
    const w = this.world;
    const pl = w.player;
    this.units.clear();
    this.officers.clear();
    this.helis.clear();
    this.weapons.clear();
    this.wanted.stars = 0;
    this.known = false;
    this.searchT = 0;
    this.evadeT = 0;
    this.peak = 0;
    this.flatT = 0;
    this.rims = false;
    this.damage = 0;
    this._downT = 0;
    this._resetRecord();
    bus.emit('map:clear', { group: 'gtpd' });
    if (w.game?.missions?.active) w.game.missions.stop('Busted by GTPD', true);
    pl.setMode('walk');
    const hq = this._hqSpot();
    pl.teleport(hq.x, hq.z, hq.heading);
    // two hours at the station (a clock the player stopped in Settings stays stopped)
    if (w.game?.time?.skip) w.game.time.skip(2);
    else {
      const hour = (w.time.hour + 2) % 24;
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

  // ---------------------------------------------------------------- what GTPD does to the player
  /** A taser dart, bean-bag, net or the jammer got the player: down they go (src/traffic/weapons.js). */
  onShotHit(kind, dx, dz) {
    const pl = this.world.player;
    if (this.seq || pl.locked) return;
    // in a stolen helicopter the hull takes it (src/player/modes/heli.js)
    if (pl.modeName === 'heli' && pl.mode.takeHit(kind, dx, dz)) {
      bus.emit('police:hit', { kind });
      this.seenT = 0;
      this.reportT = 0;
      return;
    }
    const push = kind === 'beanbag' ? 5 : kind === 'taser' ? 1.5 : 1;
    pl.knockdown({ x: pl.vel.x * 0.3 + dx * push, y: kind === 'beanbag' ? 3.5 : 2.2, z: pl.vel.z * 0.3 + dz * push }, { cause: `police-${kind}`, impact: 6 });
    this._downT = STUN[kind] || 2;
    bus.emit('police:hit', { kind });
    bus.emit('toast', { text: pick(HIT_TEXT[kind]), icon: kind === 'taser' ? '⚡' : kind === 'jammer' ? '📡' : kind === 'net' ? '🥅' : '💥', bad: true, time: 2.2 });
    bus.emit('sfx', { name: kind === 'taser' ? 'zip' : 'thud', volume: 1, rate: kind === 'taser' ? 2.4 : 0.8 });
    this.world.cameraRig?.addShake(0.6);
    // everyone knows exactly where you are now
    this.seenT = 0;
    this.reportT = 0;
  }

  /** A smoke bomb went off: one close to the player hides them, and the search starts at the smoke. */
  _onSmoke(e) {
    const p = this.world.player.pos;
    const stars = this.wanted.stars;
    if (!stars || this.seq || Math.hypot(p.x - e.x, p.z - e.z) > e.r + 6) return;
    this._sighted = true; // dispatch stops feeding units your position
    this.seenT = Math.max(this.seenT, 2 + 0.5 * stars);
    this.reportT = Math.max(this.reportT, KNOWN_REPORT);
    this.lastX = e.x;
    this.lastZ = e.z;
    this.lastVX = 0;
    this.lastVZ = 0;
    for (const v of this.cruisers) v.losT = 0;
    for (const o of this.officers.list) o.losT = 0;
    this.helis.smoked();
  }

  /** The player crossed a spike strip. Returns true if it bit. */
  onSpikes() {
    const pl = this.world.player;
    const mode = pl.modeName;
    if (!VEHICLE_MODES.has(mode) || this.seq) return false;
    bus.emit('police:hit', { kind: 'spikes' });
    bus.emit('sfx', { name: 'crashMetal', volume: 0.9, rate: 1.6 });
    bus.emit('sfx', { name: 'skid', volume: 1 });
    this.world.cameraRig?.addShake(0.5);
    if (!CAR_MODES.has(mode)) {
      // two wheels and a spike strip: over the bars
      const mo = pl.mode;
      if (mo) mo.crashed = true;
      pl.knockdown({ x: pl.vel.x * 0.7, y: 3.5, z: pl.vel.z * 0.7 }, { cause: 'spikes', impact: pl.speed });
      bus.emit('toast', { text: 'Spike strip! Both tyres gone, and so are you.', icon: '📌', bad: true, time: 2.6 });
    } else if (this.flatT > 0) {
      this.flatT = 40;
      this.rims = true;
      bus.emit('toast', { text: 'Another strip. You’re on the rims now.', icon: '📌', bad: true, time: 2.6 });
    } else {
      this.flatT = 40;
      bus.emit('toast', { text: 'Spike strip! Your tyres are shredded.', icon: '📌', bad: true, time: 2.6 });
    }
    this._charge('spikes').n = 1;
    return true;
  }

  _onMode(e) {
    // a different ride has its own tyres and bodywork
    if (e.name !== 'tumble' && e.name !== this._rideMode) {
      this._rideMode = e.name;
      this.flatT = 0;
      this.rims = false;
      this.damage = 0;
    }
  }

  /** Flat tyres and a smashed engine cap the ride's speed; a tased player stays down a little longer. */
  _rideEffects(dt) {
    const pl = this.world.player;
    if (pl.modeName === 'tumble') {
      if (this._downT > 0) this._keepDown(pl, this._downT);
      this._downT = Math.max(0, this._downT - dt);
    } else this._downT = 0;
    if (!CAR_MODES.has(pl.modeName)) return;
    let cap = Infinity;
    if (this.flatT > 0) {
      this.flatT -= dt;
      cap = this.rims ? RIMS_SPEED : FLAT_SPEED;
      if (this.flatT <= 0) this.rims = false;
      // shredded tyres wander
      if (pl.speed > 3) pl.heading += Math.sin(this.world.time.elapsed * 7.3) * 0.25 * dt * Math.min(1, pl.speed / 10);
    }
    if (this.damage >= 100) cap = Math.min(cap, LIMP_SPEED);
    if (pl.speed > cap) {
      // on the rims the speed bleeds off hard, so holding the gas can't keep it above the cap
      const k = Math.max(cap / pl.speed, 1 - (this.rims ? 6 : 2.5) * dt);
      pl.vel.x *= k;
      pl.vel.z *= k;
    }
  }

  /** While tumbling, keep the player lying down for `t` more seconds (the tumble mode gets them up). */
  _keepDown(pl, t) {
    const tm = pl.mode;
    if (tm && tm.name === 'tumble' && tm.phase === 'rest' && typeof tm.rest === 'number' && t > 0) tm.rest = Math.min(tm.rest, 0.6);
    if (tm && typeof tm.t === 'number') tm.t = Math.min(tm.t, 6);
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
        this.helis.markers();
      }
    }
    this._flashLights();
    this._updateHud();
  }

  _updateHud() {
    if (!this.hud) {
      if (typeof document === 'undefined') return;
      this.hud = new PursuitHud();
    }
    const h = this._hudState;
    h.stars = this.wanted.stars;
    h.state = this.wanted.state;
    h.evaded = this.evadeT;
    h.mult = fineMultiplier(this.evadeT, Math.max(this.peak, this.wanted.stars));
    h.best = this.world.game?.progress?.data?.life?.bestFine || 0;
    h.threat = this.seq ? null : this.weapons.threat;
    h.heading = this.world.cameraRig ? this.world.cameraRig.yaw : this.world.player.heading;
    h.flat = this.flatT > 0 && CAR_MODES.has(this.world.player.modeName);
    h.rims = h.flat && this.rims;
    h.damage = CAR_MODES.has(this.world.player.modeName) ? this.damage : 0;
    h.caught = !!this.seq;
    h.helis = this.helis.count;
    h.heliEyes = this.helis.seeing;
    this.hud.update(h);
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
      if (this.wanted.stars >= 2) {
        this.evadeT += dt;
        this.peak = Math.max(this.peak, this.wanted.stars);
      }
      this._rideEffects(dt);
    }
    this._updateThreat();
    this._managePatrol(dt);
    this._perceive(dt);
    this._respond(dt);
    this.passenger.update(dt);
    this.units.update(dt);
    this.officers.update(dt);
    this.helis.update(dt);
    this.weapons.update(dt);
    this._presentation(dt);
  }
}

function clock(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

const _c = new THREE.Color();
const _rgb = (r, g, b) => _c.setRGB(r, g, b);
