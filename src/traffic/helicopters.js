// GTPD helicopters: the air unit of a pursuit. Owned by Enforcement (police.js) like Units, Officers
// and Weapons; it answers the one place a wanted player used to be safe, a roof.
//
// ── When and how many (police.wanted.stars) ───────────────────────────────────────────────────────
//   0-2★  never.
//   3★    one, sent once the player has stood on a roof out of the ground officers' reach (at least
//         ROOF_ALT above the street; mid-swing or flying does not count) for ROOF_HOLD s while GTPD knows
//         where they are. Once sent it stays for the rest of the pursuit, on a roof or not.
//   4-5★  for anything: one at once (the 3★ rooftop one counts), then one more after 40 s of pursuit at
//         4★+, the next 60 s later, then 90, 120, 150 s ... (+30 s each: number 2, 3, 4, 5, 6 at 40, 100,
//         190, 310, 460 s). At 5★ that clock runs 1.5× as fast. No game cap; POOL is a rendering budget.
// Every one takes off from GTPD headquarters (965 Hemphill Ave NW, police._hqSpot()), climbs straight
// up out of the yard and cruises at up to VMAX (8-15 s across campus, under 30 s to the far corner).
// When the pursuit ends they fly back toward HQ and are removed once well away or out of sight; when
// the player is busted they are removed behind the black screen (clear()).
//
// ── Flight ───────────────────────────────────────────────────────────────────────────────────────
// Kinematic: a desired velocity (feed-forward of whatever it follows + a pull toward its spot that
// eases off so it can brake in time), with limited acceleration and climb. Tracking, it orbits the
// player ORBIT_R m out and ORBIT_H m up (one lap every LAP s, several spread round the orbit and at different heights, and pushed apart); searching, it
// orbits police.searchPoint() and sweeps its searchlight round it. It always holds CLEAR m above the
// tallest thing under it and ahead of it (collision.groundAt with y = Infinity), slows down to climb over
// a tower it cannot clear in time, and never moves into one. Banks into turns, noses down to speed up.
//
// ── Seeing the player (perception, read by police._perceive through `seeing`) ───────────────────
//   Tracking (police.known): line of sight within SEE_R, checked every 0.3 s per helicopter (staggered
//   across the fleet); smoke blocks it.
//   Searching: no god's-eye view: only a player inside the searchlight pool on the ground (POOL_R) with
//   line of sight from the helicopter. A tall building, a bridge deck or smoke in between breaks contact.
//   Two more ways to lose them: nobody is seen from the air under the crown of a tree (`covered`), and a
//   smoke bomb that bursts by the player blinds every helicopter for BLIND s (smoked()).
//
// ── What it does ─────────────────────────────────────────────────────────────────────────────────
//   Shoots: a marksman in the door fires bean-bags (a net at a drone) through weapons.js, telegraphed and
//     dodgeable, every COOL s or so per helicopter, never at a car / wreck / bus passenger / tumbling
//     player, and never at someone hanging from its own skids. From up there the bean-bag reaches further
//     and flies faster than an officer's (HELI_BAG).
//   Gets shot down: a missile (src/player/missiles.js) that reaches one calls hit(): it spins down
//     trailing smoke and blows up where it lands. That is a crime of its own ('heli': four stars at
//     least), nothing takes off for REGROUP s, and the reinforcement clock goes back to what the ones
//     still flying had earned, so the next comes a full gap later.
//   Rope officer: at 3★+ a player on a roof who is down or has stood (nearly) still for ROPE_STILL s
//     with a helicopter watching gets a visit: the helicopter hovers ROPE_HOVER m over a spot on that roof
//     a few metres off, drops a rope and an officer slides down and chases on foot over that roof
//     (officers.js does the chase and the arrest; this file keeps them on the roof). If the player leaves
//     the roof the officer walks back to the rope and is winched up. At most MAX_ROPE at a time.
//   Swinging: a web can stick to its skids (anchor kind 'heli', see player/swing/anchors.js); the
//     pilot sags, then climbs, then jinks hard to shake the player off.
//   Gets stolen: a player in Swing who is within GRAB_R of the skids, no more than GRAB_DROP below them
//     and passing them at no more than GRAB_V (the top of a swing on a web reeled right in, with the
//     pilot throwing it about; or, briefly, flung past off a web-zip) can grab on with E. An E that
//     catches nothing costs GRAB_MISS s before the next try. The climb into the cabin and
//     the flying are the player's 'heli' mode (src/player/modes/heli.js); this file lends it the
//     helicopter: hold() while they climb (the pilot keeps trying to shake them off), steal() when they
//     are in, then the mode moves the entry itself and this file only draws it, spins its rotor and keeps
//     the others apart from it. park() leaves it standing where it landed (E beside it flies it again),
//     ditch() sends it down with nobody at the stick. A stolen one is out of the pursuit (`leaving`), so
//     another takes off STEAL_GAP s later, and stealing it is a crime ('helijack').
//
// Events: toast, hint, sfx, sfx:loop / sfx:stop ('heli', the rotor), map:marker (group 'gtpd', drawn by
// police._presentation), achievement ('heli-swing', 'heli-down'), fx:boom / fx:smoke (drawn by missiles.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';
import { KIT } from './weapons.js';
import { nightUniforms } from '../world/nightlights.js';

// A rendering and per-frame budget, not a game rule: the fleet is drawn with instanced meshes, so all
// of these cost the same handful of draw calls as one. The stars never ask for more than this.
export const POOL = 8;
const ROOF_HOLD = 4; // s on a roof in GTPD's view before the 3★ helicopter is sent
const ROOF_ALT = 6; // m above the street that makes a roof out of reach
const FIRST_GAP = 40; // s at 4★+ before the second helicopter
const NEXT_GAP = 60; // ... then the third, each later one GAP_STEP s longer than the last
const GAP_STEP = 30;
const HOT_5 = 1.5; // at 5★ that clock runs this much faster
const TAKEOFF = 9; // m/s straight up out of the HQ yard
const SPAWN_GAP = 4; // s between two take-offs
const VMAX = 95; // m/s cruise
const CRUISE_R = 300; // m: further than this from where it is going, it cruises CRUISE_H m above the street
const CRUISE_H = 75;
const ACC = 26; // m/s² horizontal
const BRAKE = 18; // m/s²: the pull toward its spot eases off so it can stop in time
const CLIMB = 18; // m/s
const SINK = 12;
const LAP = 40; // s per orbit lap
// orbit rings for the fleet: radius and height above the player, all within the bean-bag's reach
const ORBIT_R = [36, 40, 44, 48, 38, 46, 34, 50];
const ORBIT_H = [30, 34, 38, 26, 42, 30, 44, 32];
const CLEAR = 14; // m above whatever is under / ahead
const AHEAD = [12, 24, 38, 54]; // m, stretched with speed
const LOOK_T = 0.12; // s between the look-ahead scans of one helicopter
const SEP = 30; // m between helicopters (a push that grows as they close)
const GAP = 14; // m: never closer than this (more than a rotor disc)
const SEE_R = 240;
const POOL_R = 20;
const SEARCH_R = 26;
const COOL = KIT.beanbag.cool; // ~4.2 s between one helicopter's shots
const HELI_BAG = { ...KIT.beanbag, max: 80, speed: 62 }; // the door gun: a longer reach and a faster round than on foot
const REGROUP = 30; // s after one is shot down before another takes off
const BLIND = 5; // s no helicopter can pick the player out after a smoke bomb bursts beside them
const FALL_G = 11; // m/s²: a helicopter with no tail rotor comes down slower than a stone
const ROPE_STILL = 2;
const ROPE_HOVER = 13; // m above the roof
const MAX_ROPE = 2;
const LEAVE_R = 460;
const HOME_R = 40; // m from HQ: back home
const CARRY_SAG = 1;
const CARRY_CLIMB = 4;
const GRAB_R = 4.8; // m from the skids: close enough to grab one (a web reels in to 4 m)
const GRAB_DROP = 2; // ... no more than this far below them: hanging straight down under it is too low
const GRAB_V = 12; // ... and going no faster than this past them (m/s): the top of a swing, not the middle
const GRAB_EARLY = 0.3; // s an E pressed just before the skids come into reach still counts
const GRAB_MISS = 1; // s after an E that caught nothing before another try
const STEAL_GAP = 20; // s after one is stolen before another takes off
const HULL = 6; // hits a stolen one takes before it comes apart
const PARK_T = 150; // s a stolen one waits where it was landed before GTPD tows it (once out of sight)
const SEAT = 1.7; // m from the skids up to the middle of the cabin (the model's origin)

const NAVY = [0.04, 0.12, 0.24];
const WHITE = [0.93, 0.94, 0.93];
const GOLD = [0.85, 0.66, 0.12];
const TRIM = [0.12, 0.13, 0.15];
const GLASS = [0.08, 0.12, 0.17];

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _m3 = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();
const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };
const _pt = { x: 0, z: 0 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, t, k) => v + (t - v) * k;

export class Helicopters {
  constructor(world, police) {
    this.world = world;
    this.police = police;
    this.list = [];
    for (let i = 0; i < POOL; i++) {
      this.list.push({
        active: false, idx: i, gen: 0, slot: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0,
        rotor: 0, leaving: false, leaveT: 0, t: 0, los: false, losT: 0, onYou: false, fireCool: 0, sx: 0, sz: 0, searchT: 0,
        poolX: 0, poolY: 0, poolZ: 0, sweep: 0, ax: 0, ay: 0, az: 0, carryT: 0, jinkT: 0, jink: 1,
        job: '', ropeLen: 0, spotX: 0, spotZ: 0, roofY: 0, officer: null, jobT: 0, offRoofT: 0, gx: 0, gz: 0, gy: 0,
        lift: false, lookT: 0, need: 0, vcap: VMAX, // the look-ahead, refreshed every LOOK_T
        down: false, downT: 0, spin: 0, smokeT: 0, // shot down
        boarded: false, stolen: false, parked: false, parkT: 0, rpm: 1, hp: 0, hull: 0, // the player's (see hold / steal / park)
        hw: 0, hz: 0, holdT: 0, // read by officers.js, which treats the helicopter as a rope officer's unit
      });
    }
    this.roofCall = false; // the 3★ rooftop helicopter is wanted
    this.onRoof = false;
    this.roofY = 0;
    this._upT = 0;
    this._stillT = 0;
    this._hot = 0; // s at 4★+ in this pursuit (×1.5 at 5★)
    this._spawnT = 0;
    this._soundT = 0;
    this._sound = false;
    this._carryToast = -1e9;
    this._shakeHint = 0;
    this._bench = 0; // s until a helicopter may take off again after one was shot down
    this._blind = 0; // s of smoke in their eyes
    this.covered = false; // the player is under a tree
    this._coverT = 0;
    this._coverHint = -1e9;
    this._trees = [];
    this.seat = SEAT; // read by the player's 'heli' mode, which sits in a stolen one
    this.reach = null; // the helicopter whose skid the player could grab right now
    this._grabT = 1e9; // s since E was pressed for a skid
    this._grabTry = false; // that press has not caught or missed yet
    this._grabMiss = 0; // s until the next try after a miss
    this._build();
    // a stolen one left standing: E beside it flies it again
    this._parkSpot = world.interact?.add({
      x: 0, y: 0, z: 0, r: 4.6, label: 'Fly the helicopter',
      enabled: () => !!this._nearParked(),
      onUse: () => {
        const h = this._nearParked();
        if (h) this.world.player.setMode('heli', { heli: h, force: true });
      },
    });
  }

  /** Helicopters in the pursuit (not counting ones flying off). */
  get count() {
    let n = 0;
    for (const h of this.list) if (h.active && !h.leaving) n++;
    return n;
  }

  /** Does any helicopter have the player in sight right now? */
  get seeing() {
    for (const h of this.list) if (h.active && !h.leaving && h.los) return true;
    return false;
  }

  /** How many the stars (and the time spent at 4★+) call for. */
  wanted() {
    const stars = this.police.wanted.stars;
    if (stars < 3) return 0;
    let n = this.roofCall ? 1 : 0;
    if (stars >= 4) {
      n = 1;
      let at = FIRST_GAP, gap = NEXT_GAP;
      while (this._hot >= at && n < POOL) {
        n++;
        at += gap;
        gap += GAP_STEP;
      }
    }
    return Math.min(n, POOL);
  }

  // ---------------------------------------------------------------- lifecycle
  _spawn() {
    const h = this.list.find((q) => !q.active);
    if (!h) return null;
    let used = 0;
    for (const q of this.list) if (q.active && !q.leaving) used |= 1 << q.slot;
    let slot = 0;
    while (used & (1 << slot)) slot++;
    // out of the GTPD headquarters yard
    const hq = this.police._hqSpot();
    const x = hq.x, z = hq.z;
    h.active = true;
    h.gen++;
    h.slot = slot;
    h.x = x;
    h.z = z;
    h.y = this.world.collision.groundAt(x, z, this.world.terrain.heightAt(x, z) + 1) + SEAT;
    h.lift = true;
    h.lookT = 0;
    h.vcap = VMAX;
    h.vx = h.vy = h.vz = 0;
    h.yaw = hq.heading + Math.PI;
    h.pitch = h.roll = 0;
    h.leaving = false;
    h.down = false;
    h.boarded = h.stolen = h.parked = false;
    h.rpm = 1;
    h.leaveT = 0;
    h.t = 0;
    h.los = false;
    h.losT = 0.3 + (h.idx / POOL) * 0.3; // the fleet's sight checks fall on different frames
    h.onYou = false;
    h.fireCool = 3 + Math.random();
    h.searchT = 0;
    h.sweep = Math.random() * 6;
    h.carryT = 0;
    h.job = '';
    h.ropeLen = 0;
    h.officer = null;
    h.holdT = 0;
    h.poolX = x;
    h.poolY = h.y - SEAT;
    h.poolZ = z;
    this._anchor(h);
    const n = this.count;
    const text = n === 1 ? (this.police.wanted.stars === 3 ? 'Up on a roof? GTPD has a helicopter up.' : 'GTPD has a helicopter up') : `Another GTPD helicopter is up: ${n} now`;
    bus.emit('toast', { text, icon: '🚁', bad: true, time: 3 });
    return h;
  }

  _leave(h) {
    if (h.leaving) return;
    h.leaving = true;
    h.leaveT = 0;
    h.los = false;
    this.police.weapons.cancel(h);
    if (h.officer && h.officer.active && h.job !== 'slide') this._recall(h);
  }

  _remove(h) {
    h.active = false;
    h.down = false;
    h.boarded = h.stolen = h.parked = false;
    h.los = false;
    this.police.weapons.cancel(h);
    const o = h.officer;
    if (o && o.active && o.unit === h) {
      o.active = false;
      o.unit = null;
    }
    h.officer = null;
    h.job = '';
  }

  /** The stars are gone: everyone flies off. */
  standDown() {
    for (const h of this.list) if (h.active) this._leave(h);
    this.roofCall = false;
    this._hot = 0;
    this._upT = 0;
    this._bench = 0;
    this._blind = 0;
  }

  /** Busted: gone behind the black screen. */
  clear() {
    for (const h of this.list) if (h.active) this._remove(h);
    this.roofCall = false;
    this._hot = 0;
    this._upT = 0;
    this._bench = 0;
    this._blind = 0;
    this._stillT = 0;
    this._stopSound();
    this._render();
  }

  /** Minimap markers; police._presentation calls this right after it redraws the 'gtpd' group. */
  markers() {
    for (const h of this.list) {
      if (h.active && !h.leaving) bus.emit('map:marker', { x: h.x, z: h.z, color: '#f4f7fb', size: 6.5, group: 'gtpd', label: 'GTPD helicopter' });
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const police = this.police;
    const stars = police.wanted.stars;
    this._sense(dt);
    this._bench = Math.max(0, this._bench - dt);
    this._blind = Math.max(0, this._blind - dt);
    if (stars >= 4 && !police.seq) this._hot += dt * (stars >= 5 ? HOT_5 : 1);
    // 3★: only for a player out of reach on a roof that GTPD knows about; then for the whole pursuit
    if (stars >= 3 && !police.seq) {
      if (this.onRoof && police.known) this._upT += dt;
      else if (!this.onRoof) this._upT = 0;
      if (this._upT > ROOF_HOLD) this.roofCall = true;
    } else if (stars < 3) {
      this.roofCall = false;
      this._upT = 0;
    }
    if (!police.seq && stars > 0) {
      const want = this.wanted();
      const have = this.count;
      if (have < want && this._bench <= 0) {
        this._spawnT -= dt;
        if (this._spawnT <= 0) {
          this._spawnT = SPAWN_GAP;
          this._spawn();
        }
      } else this._spawnT = Math.min(this._spawnT, 0.5);
      if (have > want) {
        // the newest one (highest slot) goes home
        let last = null;
        for (const h of this.list) if (h.active && !h.leaving && (!last || h.slot > last.slot)) last = h;
        if (last) this._leave(last);
      }
    }
    const pl = this.world.player;
    const sw = pl.modeName === 'swing' ? pl.mode : null;
    const hooked = sw && sw.state === 'swing' && sw.anchor.kind === 'heli' ? sw.anchor.heli : null;
    let n = 0;
    for (const h of this.list) {
      if (!h.active) continue;
      n++;
      h.t += dt;
      h.rotor += dt * (h.down ? 16 : 42 * h.rpm);
      if (h.down) {
        this._fall(h, dt);
        continue;
      }
      if (h.stolen) {
        this._kept(h, dt);
        continue;
      }
      this._perceive(h, dt);
      // on a web under it, or on its skid climbing in
      const carried = hooked === h || h.boarded;
      this._carry(h, carried, dt);
      this._think(h, dt, carried);
      this._shoot(h, dt, stars, carried);
      this._rope(h, dt);
      this._anchor(h);
      if (h.leaving) {
        h.leaveT += dt;
        // home, or well away and out of sight
        const hq = police._hqSpot();
        const far = Math.hypot(h.x - pl.pos.x, h.z - pl.pos.z) > LEAVE_R;
        if (Math.hypot(h.x - hq.x, h.z - hq.z) < HOME_R || (far && !police.sim.inView(h.x, h.z)) || h.leaveT > 60) this._remove(h);
      }
    }
    this._ropeTrigger(dt);
    this._grab(dt, sw);
    this._audio(dt, n);
    this._render();
  }

  /** Where the player is: on a roof out of the ground officers' reach? */
  _sense(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const col = this.world.collision;
    const street = this.world.terrain.heightAt(p.x, p.z);
    const g = col.groundAt(p.x, p.z, p.y + 0.5);
    const grounded = pl.onGround || pl.modeName === 'tumble';
    this.onRoof = grounded && pl.modeName !== 'drone' && g > street + ROOF_ALT && p.y - g < 1.2 && !!col.buildingAt(p.x, p.z);
    if (this.onRoof) this.roofY = g;
    const still = pl.modeName === 'tumble' || pl.speed < 1.2;
    let watched = false;
    for (const h of this.list) if (h.active && !h.leaving && h.los) watched = true;
    if (this.onRoof && still && watched && this.police.wanted.stars >= 3) this._stillT += dt;
    else this._stillT = Math.max(0, this._stillT - dt * 2);
    // under a tree nobody is seen from the air (checked a few times a second, and only with one up)
    this._coverT -= dt;
    if (this._coverT <= 0) {
      this._coverT = 0.2;
      const was = this.covered;
      this.covered = this.count > 0 && this._underTree(pl, street);
      if (this.covered && !was && watched && this.world.time.elapsed - this._coverHint > 30) {
        this._coverHint = this.world.time.elapsed;
        bus.emit('hint', { text: '🌳 Under the trees a helicopter can’t see you', time: 3 });
      }
    }
  }

  /** Is the player standing (or parked) on the ground under the crown of a tree? */
  _underTree(pl, street) {
    const p = pl.pos;
    if (pl.modeName === 'drone' || pl.modeName === 'heli' || p.y - street > 3) return false;
    const near = this.world.collision.circlesNear(p.x, p.z, 5.5, this._trees);
    for (const c of near) {
      if (c.crown && p.y + 1.6 < c.shade && Math.hypot(c.x - p.x, c.z - p.z) < c.crown) return true;
    }
    return false;
  }

  _perceive(h, dt) {
    const police = this.police;
    const p = this.world.player.pos;
    h.losT -= dt;
    if (h.leaving || police.wanted.stars < 3 || this._blind > 0) {
      h.los = false;
      return;
    }
    if (h.losT > 0) return;
    h.losT = 0.3;
    const d = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
    if (police.known) h.los = d < SEE_R && this._sees(h, p);
    // searching: only what the searchlight picks out
    else h.los = d < SEE_R && Math.hypot(p.x - h.poolX, p.z - h.poolZ) < POOL_R && this._sees(h, p);
    if (h.los && !h.onYou && police.known) {
      h.onYou = true;
      bus.emit('toast', { text: 'A GTPD helicopter is on you', icon: '🚁', big: true, bad: true, time: 3 });
      bus.emit('sfx', { name: 'siren', volume: 0.35, rate: 1.3 });
    }
  }

  _sees(h, p) {
    _a.x = h.x;
    _a.y = h.y - 1.2;
    _a.z = h.z;
    _b.x = p.x;
    _b.y = p.y + 1.1;
    _b.z = p.z;
    return !this.covered && this.world.collision.lineOfSight(_a, _b) && !this.world.smoke?.blocks(_a, _b);
  }

  /** A smoke bomb burst beside the player (police._onSmoke): every helicopter loses them for a while. */
  smoked() {
    this._blind = BLIND;
    for (const h of this.list) {
      if (!h.active) continue;
      h.los = false;
      h.onYou = false;
      this.police.weapons.cancel(h);
    }
  }

  /** s at 4★+ at which helicopter number n is called for (the first at once). */
  _hotFor(n) {
    let at = 0, gap = FIRST_GAP;
    for (let i = 1; i < n; i++) {
      at += gap;
      gap = i === 1 ? NEXT_GAP : gap + GAP_STEP;
    }
    return at;
  }

  /** A missile reached this one (dx, dz: the way it was flying). True if that brought it down. */
  hit(h, dx = 0, dz = 0) {
    if (!h.active || h.down || h.stolen) return false;
    const police = this.police;
    this._dropCrew(h);
    this._down(h, dx, dz);
    this._bench = REGROUP;
    this._hot = Math.min(this._hot, this._hotFor(Math.max(1, this.count)));
    this._spawnT = 0;
    const left = this.count;
    bus.emit('toast', { text: left ? `Helicopter down. ${left} still up.` : 'Helicopter down. The sky is yours for a bit.', icon: '🚀', big: true, time: 3 });
    bus.emit('achievement', { id: 'heli-down', title: 'Air Superiority', text: 'Shot down a GTPD helicopter', icon: '🚀' });
    police.offence('heli', { seen: true });
    return true;
  }

  /** Out of the air for good: from here _fall() has it. (dx, dz: the way whatever hit it was going.) */
  _down(h, dx, dz) {
    h.down = true;
    h.downT = 0;
    h.smokeT = 0;
    h.boarded = h.stolen = h.parked = false;
    h.rpm = 1;
    h.leaving = true; // out of the pursuit: the count, its eyes, the markers and the rope all skip it
    h.los = false;
    h.gen++; // a web on its skids lets go
    h.spin = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 2);
    h.vx = h.vx * 0.6 + dx * 5;
    h.vz = h.vz * 0.6 + dz * 5;
    h.vy = Math.max(h.vy, 1.5);
    this.police.weapons.cancel(h);
  }

  /** Whoever was on its rope goes with it; an officer already on the roof is on their own. */
  _dropCrew(h) {
    const o = h.officer;
    if (o && o.active) {
      if (o.mode === 'rope') {
        o.active = false;
        o.unit = null;
      } else this.police.officers.orphan(h);
    }
    h.officer = null;
    h.job = '';
    h.ropeLen = 0;
  }

  // ---------------------------------------------------------------- stolen by the player
  /**
   * In Swing and close to a set of skids: offer the grab (E) while it can be made, and take it. E a
   * moment early still catches; E at the wrong time is a fumble.
   */
  _grab(dt, sw) {
    const pl = this.world.player;
    this._grabT += dt;
    this._grabMiss = Math.max(0, this._grabMiss - dt);
    this.reach = null;
    let near = null, nd = GRAB_R + 2.5;
    const p = pl.pos;
    const cy = p.y + 1; // reach is measured from the middle of the body, where a web pulls
    if (sw && !pl.locked && !this.police.seq && input.enabled) {
      for (const h of this.list) {
        if (!h.active || h.down || h.stolen || h.boarded) continue;
        const d = Math.hypot(h.ax - p.x, h.ay - cy, h.az - p.z);
        if (d < nd) {
          nd = d;
          near = h;
        }
      }
    }
    if (!near) {
      this._grabTry = false;
      return;
    }
    if (this._grabMiss > 0) {
      bus.emit('hint', { text: '🚁 Missed the skid', time: 0.25 });
      return;
    }
    if (input.pressed('KeyE') && !this._grabTry) {
      this._grabTry = true;
      this._grabT = 0;
    }
    const open = nd <= GRAB_R && near.ay - cy <= GRAB_DROP && Math.hypot(pl.vel.x - near.vx, pl.vel.y - near.vy, pl.vel.z - near.vz) <= GRAB_V;
    if (open) {
      this.reach = near;
      if (this._grabTry) {
        this._grabTry = false;
        pl.setMode('heli', { heli: near, force: true });
      } else bus.emit('hint', { text: '<kbd>E</kbd> Grab the skid', time: 0.25 });
      return;
    }
    if (this._grabTry && this._grabT > GRAB_EARLY) {
      this._grabTry = false;
      this._grabMiss = GRAB_MISS;
      bus.emit('sfx', { name: 'click', volume: 0.5 });
      return;
    }
    bus.emit('hint', { text: '🚁 Level with the skids at the top of a swing, <kbd>E</kbd> grabs one', time: 0.4 });
  }

  /** The player has a skid in their hands and is climbing in (true), or has let go again. */
  hold(h, on) {
    h.boarded = !!on && h.active && !h.down && !h.stolen;
    if (h.boarded) this.police.weapons.cancel(h);
    return h.boarded;
  }

  /** The player is in the pilot's seat: from here their 'heli' mode moves this one. */
  steal(h) {
    if (!h.active || h.down) return false;
    const police = this.police;
    h.boarded = false;
    h.stolen = true;
    h.parked = false;
    h.leaving = true; // out of the pursuit, like one flying home
    h.los = false;
    h.onYou = false;
    h.lift = false;
    h.carryT = 0;
    h.gen++;
    h.hp = h.hull = HULL;
    police.weapons.cancel(h);
    this._dropCrew(h);
    this._bench = Math.max(this._bench, STEAL_GAP);
    this._spawnT = 0;
    bus.emit('toast', { text: 'The helicopter is yours. The pilot took the parachute.', icon: '🚁', big: true, time: 3.2 });
    bus.emit('achievement', { id: 'heli-steal', title: 'Grand Theft Rotor', text: 'Stole a GTPD helicopter in mid-air', icon: '🚁' });
    police.offence('helijack', { seen: true });
    return true;
  }

  /** Landed and left: it stands there, rotor winding down, until the player comes back or GTPD tows it. */
  park(h) {
    if (!h.active || !h.stolen) return;
    h.parked = true;
    h.parkT = 0;
    h.vx = h.vy = h.vz = 0;
    h.pitch = h.roll = 0;
  }

  /** Back in a parked one. False if it is no longer there to fly. */
  unpark(h) {
    if (!h.active || !h.stolen || h.down) return false;
    h.parked = false;
    return true;
  }

  /** Nobody at the stick (the player bailed out, or GTPD shot it to pieces): down it goes. */
  ditch(h, dx = 0, dz = 0) {
    if (h.active && !h.down) this._down(h, dx, dz);
  }

  /** The parked one the player is standing beside (the interact spot moves to it). */
  _nearParked() {
    const pl = this.world.player;
    if (pl.locked || !pl.onGround || (pl.modeName !== 'walk' && pl.modeName !== 'swing')) return null;
    const p = pl.pos;
    for (const h of this.list) {
      if (!h.active || !h.parked || Math.hypot(h.x - p.x, h.z - p.z) > 6 || Math.abs(h.ay - p.y) > 2.5) continue;
      const s = this._parkSpot;
      s.x = h.x;
      s.y = h.ay + 1;
      s.z = h.z;
      return h;
    }
    return null;
  }

  /** A stolen one: the player's mode moves it, this keeps what hangs off its position. */
  _kept(h, dt) {
    this._anchor(h);
    h.poolX = h.x + Math.sin(h.yaw) * 4;
    h.poolZ = h.z + Math.cos(h.yaw) * 4;
    h.poolY = this.world.collision.groundAt(h.poolX, h.poolZ, h.y);
    if (!h.parked) {
      h.rpm = approach(h.rpm, 1, Math.min(1, dt * 1.5));
      return;
    }
    h.rpm = approach(h.rpm, 0, Math.min(1, dt * 0.4));
    h.parkT += dt;
    const p = this.world.player.pos;
    const d = Math.hypot(h.x - p.x, h.z - p.z);
    if (d > LEAVE_R || (h.parkT > PARK_T && d > 90 && !this.police.sim.inView(h.x, h.z))) this._remove(h);
  }

  /** Shot down: spinning, smoking, falling; it blows up on whatever is under it. */
  _fall(h, dt) {
    const col = this.world.collision;
    h.downT += dt;
    h.vy = Math.max(-26, h.vy - FALL_G * dt);
    const drag = 1 - Math.min(1, dt * 0.5);
    h.vx *= drag;
    h.vz *= drag;
    h.yaw += h.spin * dt;
    h.roll = approach(h.roll, Math.sign(h.spin) * 0.45, Math.min(1, dt * 2));
    h.pitch = approach(h.pitch, 0.3, Math.min(1, dt * 2));
    const nx = h.x + h.vx * dt, nz = h.z + h.vz * dt;
    h.y += h.vy * dt;
    // sideways into a tower: it slides down the face of it instead of through it
    if (h.y - SEAT < col.groundAt(nx, nz) - 3 && h.y - SEAT >= col.groundAt(h.x, h.z)) h.vx = h.vz = 0;
    else {
      h.x = nx;
      h.z = nz;
    }
    this._anchor(h);
    h.poolX = h.x;
    h.poolZ = h.z;
    h.smokeT -= dt;
    if (h.smokeT <= 0) {
      h.smokeT = 0.05;
      bus.emit('fx:smoke', { x: h.x, y: h.y + 0.6, z: h.z, size: 2.4 });
    }
    const g = col.groundAt(h.x, h.z);
    if (h.y - SEAT > g && h.downT < 10) return;
    bus.emit('fx:boom', { x: h.x, y: Math.max(h.y, g + 1), z: h.z, size: 2.6 });
    // standing right under it is a bad idea
    const pl = this.world.player;
    const p = pl.pos;
    const d = Math.hypot(p.x - h.x, p.y - g, p.z - h.z);
    if (d < 7 && !this.police.seq) pl.knockdown({ x: ((p.x - h.x) / (d || 1)) * 6, y: 4, z: ((p.z - h.z) / (d || 1)) * 6 }, { cause: 'blast', impact: 9 });
    this._remove(h);
  }

  /** Someone is hanging off the skids: sag, climb, then jink to shake them off. */
  _carry(h, carried, dt) {
    if (!carried) {
      h.carryT = 0;
      return;
    }
    if (h.carryT === 0 && !h.boarded) {
      bus.emit('achievement', { id: 'heli-swing', title: 'Get to the Chopper', text: 'Swung from a GTPD helicopter', icon: '🚁' });
      const now = this.world.time.elapsed;
      if (now - this._carryToast > 60) {
        this._carryToast = now;
        bus.emit('toast', { text: 'You’re hanging off a GTPD helicopter.', icon: '🚁', time: 2.6 });
      }
    }
    h.carryT += dt;
    if (h.carryT > CARRY_CLIMB) {
      h.jinkT -= dt;
      if (h.jinkT <= 0) {
        h.jinkT = 1.1 + Math.random() * 0.6;
        h.jink = -h.jink;
      }
      this._shakeHint -= dt;
      if (this._shakeHint <= 0 && !h.boarded) {
        this._shakeHint = 0.5;
        bus.emit('hint', { text: '🚁 The pilot is trying to shake you off. Let go to drop.', time: 0.6 });
      }
    }
  }

  /** Pick where to be and fly there. */
  _think(h, dt, carried) {
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    const slot = h.slot;
    let tx, ty, tz, fvx = 0, fvz = 0, vmax = VMAX, extra = 0, face = false;
    if (h.lift) {
      // lifting off: straight up out of the HQ yard until it clears the roofs round it
      h.vx = h.vz = 0;
      h.vy = approach(h.vy, TAKEOFF, Math.min(1, dt * 2));
      h.y += h.vy * dt;
      h.pitch = approach(h.pitch, 0, Math.min(1, dt * 3));
      h.roll = approach(h.roll, Math.sin(h.t * 2) * 0.03, Math.min(1, dt * 3));
      if (h.y > this._floor(h.x, h.z, 12) + CLEAR) h.lift = false;
      h.poolX = h.x;
      h.poolZ = h.z;
      h.poolY = this.world.collision.groundAt(h.x, h.z);
      return;
    }
    if (h.leaving && !h.job) {
      // back to headquarters
      const hq = police._hqSpot();
      tx = hq.x;
      tz = hq.z;
      ty = this.world.terrain.heightAt(hq.x, hq.z) + 60;
    } else if (carried) {
      const rope = h.boarded ? 2 : pl.mode.ropeL || 30;
      extra = rope + 4;
      const k = h.carryT;
      vmax = 18;
      if (k < CARRY_SAG) {
        tx = h.x;
        tz = h.z;
        ty = h.y - 1.5;
      } else {
        // carry on the way it is going; past the climb, swing hard from side to side
        const sp = Math.hypot(h.vx, h.vz);
        const fx = sp > 1 ? h.vx / sp : Math.sin(h.yaw), fz = sp > 1 ? h.vz / sp : Math.cos(h.yaw);
        const side = k > CARRY_CLIMB ? h.jink * 14 : 0;
        tx = h.x + fx * 10 - fz * side;
        tz = h.z + fz * 10 + fx * side;
        ty = h.y + (k > CARRY_CLIMB ? 9 : 5);
        const g = this.world.terrain.heightAt(h.x, h.z);
        if (h.y > g + 95) ty = h.y;
      }
    } else if (h.job) {
      tx = h.spotX;
      tz = h.spotZ;
      ty = h.roofY + ROPE_HOVER;
      vmax = 20;
      face = true;
    } else if (police.known || police.seq) {
      // orbit the player, a little ahead of where they are going
      const n = Math.max(1, this.count);
      const lead = 0.8;
      const cx = p.x + pl.vel.x * lead, cz = p.z + pl.vel.z * lead;
      const drone = pl.modeName === 'drone';
      const flying = pl.modeName === 'heli' && !h.boarded && !pl.mode.busy; // the player in a stolen one: stay about level with it
      const R = drone ? 28 : ORBIT_R[slot];
      const H = drone ? 14 : flying ? 6 + (slot % 4) * 5 : ORBIT_H[slot];
      const th = (this.world.time.elapsed * Math.PI * 2) / LAP + (slot * Math.PI * 2) / Math.max(n, slot + 1);
      tx = cx + Math.sin(th) * R;
      tz = cz + Math.cos(th) * R;
      ty = p.y + H;
      fvx = pl.vel.x;
      fvz = pl.vel.z;
      face = Math.hypot(p.x - h.x, p.z - h.z) < 140;
      h.poolX = approach(h.poolX, p.x, Math.min(1, dt * 6));
      h.poolZ = approach(h.poolZ, p.z, Math.min(1, dt * 6));
      h.poolY = p.y;
      h.searchT = 0;
    } else {
      // searching: fly over where GTPD thinks they went and sweep the light round it
      h.searchT -= dt;
      if (h.searchT <= 0) {
        h.searchT = 10;
        police.searchPoint(slot + 7, _pt);
        h.sx = _pt.x;
        h.sz = _pt.z;
      }
      const th = (this.world.time.elapsed * Math.PI * 2) / LAP + slot * 2.1;
      tx = h.sx + Math.sin(th) * SEARCH_R;
      tz = h.sz + Math.cos(th) * SEARCH_R;
      ty = this.world.terrain.heightAt(h.sx, h.sz) + 40 + slot * 4;
      h.sweep += dt * 0.55;
      const r = 6 + 16 * (0.5 + 0.5 * Math.sin(h.sweep * 0.37));
      const px = h.sx + Math.sin(h.sweep) * r, pz = h.sz + Math.cos(h.sweep) * r;
      h.poolX = approach(h.poolX, px, Math.min(1, dt * 2));
      h.poolZ = approach(h.poolZ, pz, Math.min(1, dt * 2));
      h.poolY = this.world.collision.groundAt(h.poolX, h.poolZ);
    }
    const b = this.world.bounds;
    tx = clamp(tx, b.minX - 150, b.maxX + 150);
    tz = clamp(tz, b.minZ - 150, b.maxZ + 150);
    this._fly(h, dt, tx, ty, tz, fvx, fvz, vmax, extra, carried);
    // nose: at the player while working them, else along the way it flies
    let want = h.yaw;
    const sp = Math.hypot(h.vx, h.vz);
    if (face) want = Math.atan2(h.poolX - h.x, h.poolZ - h.z);
    else if (sp > 6) want = Math.atan2(h.vx, h.vz);
    let e = want - h.yaw;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    h.yaw += clamp(e, -1.6 * dt, 1.6 * dt);
    if (h.leaving && !h.job) {
      h.poolX = h.x;
      h.poolZ = h.z;
      h.poolY = this.world.collision.groundAt(h.x, h.z);
    }
  }

  _floor(x, z, r) {
    const col = this.world.collision;
    let f = col.groundAt(x, z);
    let g = col.groundAt(x + r, z);
    if (g > f) f = g;
    g = col.groundAt(x - r, z);
    if (g > f) f = g;
    g = col.groundAt(x, z + r);
    if (g > f) f = g;
    g = col.groundAt(x, z - r);
    if (g > f) f = g;
    return f;
  }

  _fly(h, dt, tx, ty, tz, fvx, fvz, vmax, extra, carried) {
    // toward the spot, easing off so it can brake in time
    const gx = tx - h.x, gz = tz - h.z;
    const gd = Math.hypot(gx, gz);
    const pull = gd > 1e-3 ? Math.min(VMAX, Math.sqrt(2 * BRAKE * gd), gd) / gd : 0;
    let dvx = fvx + gx * pull, dvz = fvz + gz * pull;
    // a long way to go: up at cruise height, over the towers rather than weaving between them
    if (gd > CRUISE_R) ty = Math.max(ty, this.world.terrain.heightAt(h.x, h.z) + CRUISE_H);
    let dvy = (ty - h.y) * 1.2;
    // keep apart from the others: added after the speed caps below, so slowing for a tower never
    // cancels it, and hard once the rotor discs could touch
    let sepx = 0, sepz = 0;
    for (const q of this.list) {
      if (q === h || !q.active) continue;
      const sx = h.x - q.x, sy = h.y - q.y, sz = h.z - q.z;
      const d = Math.hypot(sx, sy, sz);
      if (d < SEP && d > 1e-3) {
        const k = (SEP - d) * 0.9;
        const kh = k + (d < 16 ? (16 - d) * 3 : 0);
        sepx += (sx / d) * kh;
        sepz += (sz / d) * kh;
        dvy += (sy / d) * k * 0.5 + (h.idx > q.idx ? 1.5 : -1.5);
      }
    }
    let hs = Math.hypot(dvx, dvz);
    if (hs > vmax) {
      dvx *= vmax / hs;
      dvz *= vmax / hs;
      hs = vmax;
    }
    // what is under and ahead (scanned every LOOK_T, further ahead the faster it goes): climb over it,
    // and slow down for a tower that can't be cleared in time
    h.lookT -= dt;
    if (h.lookT <= 0) {
      h.lookT = LOOK_T;
      let need = this._floor(h.x, h.z, 7) + CLEAR + extra;
      let vcap = VMAX;
      if (hs > 1) {
        const ux = dvx / hs, uz = dvz / hs;
        const stretch = Math.max(1, Math.hypot(h.vx, h.vz) / 18);
        for (let i = 0; i < AHEAD.length; i++) {
          const k = AHEAD[i] * stretch;
          const f = this._floor(h.x + ux * k, h.z + uz * k, 6) + CLEAR + extra;
          if (f > need) need = f;
          const gap = f - h.y;
          if (gap > 0) vcap = Math.min(vcap, Math.max(1, ((k - 8) * CLIMB) / gap));
        }
      }
      h.need = need;
      h.vcap = vcap;
    }
    if (hs > h.vcap) {
      dvx *= h.vcap / hs;
      dvz *= h.vcap / hs;
      hs = h.vcap;
    }
    dvx += sepx;
    dvz += sepz;
    const need = h.need;
    if (h.y + dvy < need) dvy = Math.max(dvy, (need - h.y) * 1.5);
    dvy = clamp(dvy, -SINK, CLIMB + (carried ? 0 : 4));
    // accelerate toward it
    const ax0 = h.vx, az0 = h.vz;
    let ex = dvx - h.vx, ez = dvz - h.vz;
    const el = Math.hypot(ex, ez);
    const acc = ACC * dt;
    if (el > acc) {
      ex *= acc / el;
      ez *= acc / el;
    }
    h.vx += ex;
    h.vz += ez;
    h.vy += clamp(dvy - h.vy, -14 * dt, 14 * dt);
    let nx = h.x + h.vx * dt, nz = h.z + h.vz * dt;
    const ny = h.y + h.vy * dt;
    // never into a building: stop and go up instead
    if (ny < this._floor(nx, nz, 5) + 4) {
      nx = h.x;
      nz = h.z;
      h.vx *= 0.3;
      h.vz *= 0.3;
      h.vy = Math.max(h.vy, CLIMB);
      h.y = Math.max(ny, this._floor(h.x, h.z, 5) + 4);
    } else h.y = ny;
    // and never closer than GAP to another: step aside, if that is not into a building
    for (const q of this.list) {
      if (q === h || !q.active) continue;
      const sx = nx - q.x, sz = nz - q.z;
      const d = Math.hypot(sx, h.y - q.y, sz);
      if (d >= GAP) continue;
      const dh = Math.hypot(sx, sz);
      const ux = dh > 0.5 ? sx / dh : (h.idx > q.idx ? 1 : -1), uz = dh > 0.5 ? sz / dh : 0;
      const px = nx + ux * (GAP - d) * 0.5, pz = nz + uz * (GAP - d) * 0.5;
      if (h.y >= this._floor(px, pz, 5) + 4) {
        nx = px;
        nz = pz;
      }
    }
    h.x = nx;
    h.z = nz;
    // attitude: bank into the turn, nose down to speed up
    const ax = (h.vx - ax0) / Math.max(dt, 1e-3), az = (h.vz - az0) / Math.max(dt, 1e-3);
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const fwdA = ax * fx + az * fz, fwdV = h.vx * fx + h.vz * fz;
    const latA = -ax * fz + az * fx; // toward the right of the nose
    const wobble = carried ? Math.sin(h.t * 7) * 0.08 + h.jink * (h.carryT > CARRY_CLIMB ? 0.18 : 0) : 0;
    h.pitch = approach(h.pitch, clamp(fwdA * 0.025 + fwdV * 0.005, -0.25, 0.35) + (carried && h.carryT < CARRY_SAG ? 0.12 : 0), Math.min(1, dt * 3));
    h.roll = approach(h.roll, clamp(latA * 0.05, -0.5, 0.5) + wobble, Math.min(1, dt * 3));
  }

  _shoot(h, dt, stars, carried) {
    const police = this.police;
    const pl = this.world.player;
    h.fireCool -= dt;
    if (h.leaving || carried || !h.los || h.fireCool > 0 || police.seq || pl.locked || stars < 3) return;
    if (h.job === 'lower' || h.job === 'slide') return;
    const mode = pl.modeName;
    if (mode === 'car' || mode === 'wreck' || mode === 'busride' || mode === 'tumble') return;
    const kind = mode === 'drone' ? 'net' : 'beanbag';
    const K = kind === 'net' ? KIT.net : HELI_BAG;
    const p = pl.pos;
    const d3 = Math.hypot(p.x - h.x, p.y - (h.y - 0.6), p.z - h.z);
    if (d3 < K.min || d3 > K.max) return;
    if (police.shotsAtPlayer() >= police.maxShots()) return;
    if (police.weapons.aim(h, kind, -0.6, K)) h.fireCool = COOL * (0.85 + Math.random() * 0.3) * (stars >= 5 ? 0.85 : 1);
  }

  // ---------------------------------------------------------------- the rope officer
  _ropeTrigger() {
    const police = this.police;
    if (police.seq || police.wanted.stars < 3 || !this.onRoof || this._stillT < ROPE_STILL) return;
    let busy = 0;
    for (const h of this.list) if (h.active && h.job) busy++;
    if (busy >= MAX_ROPE) return;
    // the nearest free helicopter that can see them
    const p = this.world.player.pos;
    let best = null, bd = Infinity;
    for (const h of this.list) {
      if (!h.active || h.leaving || h.job || !h.los) continue;
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    if (!best) return;
    // already someone on this roof?
    for (const h of this.list) if (h.active && h.job && Math.abs(h.roofY - this.roofY) < 1 && Math.hypot(h.spotX - p.x, h.spotZ - p.z) < 40) return;
    if (!this._pickSpot(best)) return;
    best.job = 'hover';
    best.jobT = 0;
    best.offRoofT = 0;
    this._stillT = 0;
  }

  /** A spot on the player's roof a few metres from them, clear of the edge. */
  _pickSpot(h) {
    const col = this.world.collision;
    const p = this.world.player.pos;
    const ry = this.roofY;
    const onRoof = (x, z) => Math.abs(col.groundAt(x, z) - ry) < 0.6;
    const base = Math.atan2(h.x - p.x, h.z - p.z);
    for (const r of [5, 3.5, 7]) {
      for (let k = 0; k < 8; k++) {
        const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.785;
        const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (!onRoof(x, z) || !onRoof(x + 1.5, z) || !onRoof(x - 1.5, z) || !onRoof(x, z + 1.5) || !onRoof(x, z - 1.5)) continue;
        h.spotX = x;
        h.spotZ = z;
        h.roofY = ry;
        return true;
      }
    }
    return false;
  }

  _rope(h, dt) {
    if (!h.job) {
      h.ropeLen = Math.max(0, h.ropeLen - dt * 10);
      return;
    }
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    h.jobT += dt;
    const down = h.y - 1.4 - h.roofY;
    const o = h.officer;
    if (o && !o.active) h.officer = null;
    const sameRoof = this.onRoof && Math.abs(this.roofY - h.roofY) < 1.5 && Math.hypot(p.x - h.spotX, p.z - h.spotZ) < 90;
    h.offRoofT = sameRoof ? 0 : h.offRoofT + dt;
    const giveUp = h.offRoofT > 1.5 || police.wanted.stars < 3;
    switch (h.job) {
      case 'hover':
        if (giveUp || h.jobT > 25) {
          h.job = '';
          break;
        }
        if (Math.hypot(h.x - h.spotX, h.z - h.spotZ) < 3 && Math.abs(h.y - (h.roofY + ROPE_HOVER)) < 3 && Math.hypot(h.vx, h.vz) < 4) {
          h.job = 'lower';
          bus.emit('sfx', { name: 'zip', volume: 0.6, rate: 0.5, x: h.x, z: h.z });
        }
        break;
      case 'lower':
        h.ropeLen = Math.min(down, h.ropeLen + dt * 12);
        if (giveUp) h.job = 'winch';
        else if (h.ropeLen >= down - 0.1) {
          const off = police.officers.spawn(h, 'arrest');
          if (!off) {
            h.job = 'winch';
            break;
          }
          off.mode = 'rope';
          off.x = h.x;
          off.z = h.z;
          off.y = h.y - 1.6;
          off.yaw = Math.atan2(p.x - h.x, p.z - h.z);
          off.speedNow = 0;
          h.officer = off;
          h.job = 'slide';
          bus.emit('toast', { text: 'An officer is roping down to your roof!', icon: '🚁', bad: true, time: 2.6 });
        }
        break;
      case 'slide':
        h.ropeLen = down;
        if (!o) {
          h.job = 'winch';
          break;
        }
        o.x = h.x;
        o.z = h.z;
        o.y = Math.max(h.roofY, o.y - dt * 7);
        if (o.y <= h.roofY + 0.01) {
          o.mode = 'chase';
          o.cool = 1.5;
          o.t = 0;
          h.gx = o.x;
          h.gz = o.z;
          h.gy = o.y;
          h.job = 'wait';
        }
        break;
      case 'wait':
        h.ropeLen = down;
        if (!o) {
          h.job = 'winch';
          break;
        }
        if (police.seq) break;
        if (giveUp || h.leaving || o.mode === 'return' || o.mode === 'leave' || o.mode === 'search') {
          this._recall(h);
          break;
        }
        // keep them on this roof: a step off the edge (or onto a taller part) is taken back
        if (Math.abs(o.y - h.roofY) > 0.7) {
          o.x = h.gx;
          o.z = h.gz;
          o.y = h.gy;
          o.vx = o.vz = 0;
        }
        h.gx = o.x;
        h.gz = o.z;
        h.gy = o.y;
        break;
      case 'recall': {
        h.ropeLen = down;
        if (!o) {
          h.job = 'winch';
          break;
        }
        o.mode = 'rope';
        const dx = h.x - o.x, dz = h.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.6 && o.y < h.roofY + 0.5) {
          const s = Math.min(4, d / dt);
          o.x += (dx / d) * s * dt;
          o.z += (dz / d) * s * dt;
          o.yaw = Math.atan2(dx, dz);
          o.phase = (o.phase || 0) + s * dt * 2.3;
          o.speedNow = s;
          if (Math.abs(this.world.collision.groundAt(o.x, o.z) - h.roofY) > 0.7) {
            o.x -= (dx / d) * s * dt;
            o.z -= (dz / d) * s * dt;
            o.y += dt * 5; // can't get there on foot: winched up from where they stand
          }
        } else {
          o.speedNow = 0;
          o.x = approach(o.x, h.x, Math.min(1, dt * 4));
          o.z = approach(o.z, h.z, Math.min(1, dt * 4));
          o.y += dt * 5;
        }
        if (o.y >= h.y - 2 || h.jobT > 40) {
          o.active = false;
          o.unit = null;
          h.officer = null;
          h.job = 'winch';
        }
        break;
      }
      case 'winch':
        h.ropeLen = Math.max(0, h.ropeLen - dt * 10);
        if (h.ropeLen <= 0) h.job = '';
        break;
      default:
    }
  }

  _recall(h) {
    const o = h.officer;
    if (!o || !o.active) {
      h.job = 'winch';
      return;
    }
    this.police.weapons.cancel(o);
    o.mode = 'rope';
    h.job = 'recall';
    h.jobT = 0;
  }

  /** The point a web sticks to: the skids under the cabin. */
  _anchor(h) {
    h.ax = h.x;
    h.ay = h.y - SEAT;
    h.az = h.z;
  }

  // ---------------------------------------------------------------- sound
  _audio(dt, n) {
    if (!n) {
      this._stopSound();
      return;
    }
    this._soundT -= dt;
    if (this._soundT > 0) return;
    this._soundT = 0.25;
    const cam = this.world.camera?.position || this.world.player.pos;
    let near = Infinity;
    for (const h of this.list) if (h.active && h.rpm > 0.15) near = Math.min(near, Math.hypot(h.x - cam.x, h.y - cam.y, h.z - cam.z));
    const k = clamp(1 - near / 420, 0, 1);
    bus.emit('sfx:loop', { id: 'heli', name: 'rotor', volume: k * k * 1.1, rate: 0.9 + k * 0.25 });
    this._sound = true;
  }

  _stopSound() {
    if (!this._sound) return;
    this._sound = false;
    bus.emit('sfx:stop', { id: 'heli' });
  }

  // ---------------------------------------------------------------- model
  _build() {
    const low = this.world.isMobile || this.world.params?.has?.('lowres');
    const seg = low ? 8 : 14;
    this.group = new THREE.Group();
    this.group.name = 'gtpd-helicopters';
    const N = POOL;
    const mk = (geo, mat, cap, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      m.castShadow = shadow;
      this.group.add(m);
      return m;
    };
    this.body = mk(bodyGeometry(seg), new THREE.MeshLambertMaterial({ vertexColors: true }), N, !low);
    this.rotors = mk(rotorGeometry(seg), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), N * 2);
    this.glow = mk(glowGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), N);
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexColors: true, fog: false };
    this.beam = mk(beamGeometry(low ? 10 : 18), new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide }), N);
    this.pool = mk(poolGeometry(low ? 18 : 32), new THREE.MeshBasicMaterial({ ...add, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N);
    this.rope = mk(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), new THREE.MeshLambertMaterial({ color: 0x8a7a55 }), N);
    for (const m of [this.beam, this.pool]) {
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
      m.renderOrder = 3;
    }
  }

  _render() {
    const night = nightUniforms.uLampNight.value || 0;
    let nb = 0, nr = 0, nl = 0, np = 0;
    for (const h of this.list) {
      if (!h.active) continue;
      _e.set(h.pitch, h.yaw, h.roll, 'YXZ');
      _m.makeRotationFromEuler(_e).setPosition(h.x, h.y, h.z);
      this.body.setMatrixAt(nb, _m);
      this.glow.setMatrixAt(nb, _m);
      // main rotor spins about the mast, tail rotor about the boom's side axis
      _m2.makeRotationY(h.rotor).setPosition(0, 1.72, 0.1);
      _m3.multiplyMatrices(_m, _m2);
      this.rotors.setMatrixAt(nr++, _m3);
      _m2.makeRotationY(h.rotor * 1.6);
      _m3.makeRotationZ(Math.PI / 2);
      _m2.premultiply(_m3).scale(_s.set(0.2, 0.2, 0.2)).setPosition(0.32, 1.15, -6.05);
      _m3.multiplyMatrices(_m, _m2);
      this.rotors.setMatrixAt(nr++, _m3);
      // searchlight: from the lamp under the nose to the pool
      _v.set(0, -1.15, 1.8).applyMatrix4(_m);
      const lit = !h.down && !h.parked && (h.stolen || !h.leaving || h.leaveT < 2);
      if (lit) {
        _v2.set(h.poolX, h.poolY + 0.15, h.poolZ);
        const len = _v.distanceTo(_v2);
        if (len > 2) {
          _m2.lookAt(_v2, _v, _up);
          _m2.scale(_s.set(POOL_R * 0.55, POOL_R * 0.55, len));
          _m2.setPosition(_v);
          this.beam.setMatrixAt(np, _m2);
          const k = 0.02 + 0.1 * night; // both faces add up, and the sRGB output lifts low values a lot
          this.beam.setColorAt(np, _c.setRGB(k, k, k * 0.92));
          _m2.makeScale(POOL_R, 1, POOL_R).setPosition(h.poolX, h.poolY + 0.25, h.poolZ);
          this.pool.setMatrixAt(np, _m2);
          const q = 0.06 + 0.75 * night;
          this.pool.setColorAt(np, _c.setRGB(q, q, q * 0.9));
          np++;
        }
      }
      if (h.ropeLen > 0.3) {
        _m2.makeScale(0.07, h.ropeLen, 0.07).setPosition(h.x, h.y - 1.4, h.z);
        this.rope.setMatrixAt(nl++, _m2);
      }
      nb++;
    }
    const set = (m, n, colour) => {
      m.count = n;
      m.visible = n > 0;
      if (n) {
        m.instanceMatrix.needsUpdate = true;
        if (colour) m.instanceColor.needsUpdate = true;
      }
    };
    set(this.body, nb);
    set(this.glow, nb);
    set(this.rotors, nr);
    set(this.rope, nl);
    set(this.beam, np, true);
    set(this.pool, np, true);
  }
}

// ---------------------------------------------------------------- geometry (nose +Z, origin mid-cabin)
function paint(g, c) {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function box(parts, w, h, d, x, y, z, c, taper = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) {
        p.setX(i, p.getX(i) * taper[0]);
        p.setZ(i, p.getZ(i) * taper[1] + (taper[2] || 0));
      }
    }
    g.computeVertexNormals();
  }
  g.translate(x, y, z);
  parts.push(paint(g, c));
}

function bodyGeometry(seg) {
  const p = [];
  box(p, 1.9, 0.95, 3.5, 0, -0.5, 0.3, NAVY); // belly
  box(p, 1.92, 0.14, 3.52, 0, 0.0, 0.3, GOLD); // stripe
  box(p, 1.86, 1.0, 3.0, 0, 0.55, 0.05, WHITE, [0.86, 0.82, -0.15]); // cabin
  box(p, 1.7, 0.95, 1.1, 0, 0.0, 2.3, GLASS, [0.75, 0.35, -0.35]); // windscreen
  box(p, 1.6, 0.7, 0.8, 0, -0.62, 2.25, NAVY, [0.9, 0.9, -0.05]); // chin
  box(p, 0.06, 0.8, 1.0, -0.96, 0.15, 0.4, GLASS); // the open door the marksman sits in
  box(p, 0.06, 0.6, 0.9, 0.96, 0.25, 0.6, GLASS); // window
  box(p, 1.2, 0.6, 2.2, 0, 1.25, -0.4, WHITE, [0.8, 0.85, 0]); // engine
  box(p, 0.18, 0.4, 0.18, 0, 1.6, 0.1, TRIM); // mast
  const boom = new THREE.CylinderGeometry(0.16, 0.3, 4.8, seg >> 1);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 0.55, -3.9);
  p.push(paint(boom, WHITE));
  box(p, 0.34, 0.1, 4.0, 0, 0.42, -3.6, NAVY); // boom stripe
  box(p, 0.12, 1.4, 0.9, 0, 1.15, -6.1, NAVY, [1, 0.6, -0.25]); // fin
  box(p, 1.7, 0.08, 0.5, 0, 0.55, -5.3, WHITE); // stabiliser
  for (const sx of [1, -1]) {
    box(p, 0.1, 0.1, 3.4, sx * 0.95, -1.62, 0.25, TRIM); // skid
    box(p, 0.1, 0.1, 0.4, sx * 0.95, -1.5, 2.0, TRIM, [1, 1, 0.12]); // its upturned toe
    for (const z of [-0.6, 1.1]) box(p, 0.08, 0.7, 0.08, sx * 0.85, -1.25, z, TRIM);
  }
  const lamp = new THREE.CylinderGeometry(0.2, 0.24, 0.32, 8);
  lamp.translate(0, -1.0, 1.8);
  p.push(paint(lamp, TRIM));
  const g = mergeGeometries(p);
  for (const q of p) q.dispose();
  g.computeBoundingSphere();
  return g;
}

function rotorGeometry(seg) {
  // a faint disc (the blur) with two darker blades through it; the tail rotor is the same, scaled
  const p = [];
  const disc = new THREE.CircleGeometry(5.6, seg * 2);
  disc.rotateX(-Math.PI / 2);
  p.push(paint(disc, [0.32, 0.34, 0.37]));
  const blade = (yaw) => {
    const g = new THREE.BoxGeometry(11.4, 0.06, 0.32);
    g.rotateY(yaw);
    g.translate(0, 0.03, 0);
    p.push(paint(g, [0.06, 0.06, 0.07]));
  };
  blade(0);
  blade(Math.PI / 2);
  const g = mergeGeometries(p);
  for (const q of p) q.dispose();
  return g;
}

function glowGeometry() {
  const p = [];
  const lens = new THREE.CircleGeometry(0.2, 10);
  lens.rotateX(Math.PI / 2);
  lens.translate(0, -1.17, 1.8);
  p.push(paint(lens, [1.4, 1.35, 1.1]));
  box(p, 0.12, 0.12, 0.12, 0, 1.9, -6.3, [1.3, 0.1, 0.05]); // anti-collision beacon on the fin
  box(p, 0.1, 0.1, 0.1, 0.9, 0.55, -5.3, [0.1, 1.2, 0.2]); // nav lights
  box(p, 0.1, 0.1, 0.1, -0.9, 0.55, -5.3, [1.2, 0.1, 0.1]);
  const g = mergeGeometries(p);
  for (const q of p) q.dispose();
  return g;
}

/** Unit cone: apex at the origin, opening along +Z to radius 1 at z = 1, bright at the apex. */
function beamGeometry(seg) {
  const g = new THREE.CylinderGeometry(1, 0.03, 1, seg, 1, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - pos.getZ(i) * 0.75;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Unit disc on the ground, bright in the middle and fading to nothing at the rim. */
function poolGeometry(seg) {
  const g = new THREE.CircleGeometry(1, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const k = r < 0.01 ? 1 : 0;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
