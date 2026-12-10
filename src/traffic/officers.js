// GTPD officers on foot: they get out of a stopped unit, sprint after the player, spread out so they
// close in from different sides, find their way round buildings (over open ground through any gap a
// person fits, else the footpath graph), hop street furniture, fire telegraphed tasers / bean-bags /
// nets (src/traffic/weapons.js), throw spike strips in front of a ride where no cruiser can follow it,
// and make the arrest by reaching the player. Drawn with the crowd's rigged figure (src/npc/rig.js) in a navy uniform.
//
// Modes: 'ticket' walk to the window · 'chase' run at the player · 'aim' stand and shoot ·
//        'search' head where the player was going · 'cuff' the arrest beat · 'return' back to the unit ·
//        'leave' walk off and disappear (the unit has gone) · 'errand' a call-out, no arrest: walk to
//        o.ex, o.ez and stand there facing o.lx, o.lz (set by src/traffic/bluelight.js) ·
//        'down' run over by the player's ride: knocked flying, lying there, getting up, then 'chase' ·
//        'rope' on a helicopter's rope, moved by src/traffic/helicopters.js (then 'chase' on the roof).
// Arrest: an officer within arm's reach of the player for GRAB_T seconds while the player is down,
// on foot, or sitting in / on a ride that has (nearly) stopped → police.catchBy(officer). A bus
// passenger is reached at the door of the stopped bus instead (src/traffic/passenger.js board()).
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { personGeometries, createCrowdMaterial, RIG } from '../npc/models.js';
import { newFrame, rootFrame, child, put, P, POSE_SIZE, poseWalk, poseIdle, poseTumble, poseDown, poseGetUp } from '../npc/rig.js';
import { routeInto, advancePath } from './pathing.js';
import { Overland } from './overland.js';
import { KIT } from './weapons.js';
import { BUS_SEE_R, BOARD_T } from './passenger.js';

export const MAX_OFFICERS = 10;
const PATH_CAP = 1200;
const GRAB_T = 0.3; // s within reach before the grab lands
const REACH = 1.05; // m, centre to centre on foot
const SIGHT = 110; // m
const RUN = [6.6, 7.4, 8.0, 8.4, 8.8, 9.2]; // sprint speed by stars (the player sprints 15 m/s for ~14 s, walks 6.6)
const ROAD_VEHICLES = new Set(['car', 'wreck', 'scooter', 'bike']);
const KNOCK = 3; // m/s closing speed at which a ride knocks an officer over
const BODY_R = 0.3;
const DOWN_T = 4; // s on the ground before getting up
const GETUP_T = 1.1;
const RIMS_GRAB = 3; // m/s: a car on its rims (slowing to a crawl) can be reached into while it still rolls
const SOFT = { soft: true }; // asked of the ride: would you plough through a person right now?
const DOWN_TEXT = ['Officer down. GTPD takes that personally.', 'You ran over a GTPD officer. Every unit heard that.', 'That was a GTPD officer. Now it’s personal.'];

// uniform colours (A = cloth, B = skin / boots), as flat RGB triples
const NAVY = [0.05, 0.11, 0.22];
const SHIRT = [0.09, 0.17, 0.3];
const SKINS = [[0.87, 0.67, 0.53], [0.62, 0.44, 0.32], [0.42, 0.29, 0.2], [0.76, 0.56, 0.42]];
const HAIR = [0.12, 0.09, 0.07];
const BOOT = [0.06, 0.06, 0.07];
const BRIM = [0.04, 0.04, 0.05];

export class Officers {
  constructor(world, police) {
    this.world = world;
    this.police = police;
    this.list = [];
    for (let i = 0; i < MAX_OFFICERS; i++) {
      this.list.push({
        active: false, idx: i, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, air: false, unit: null, mode: 'chase', purpose: 'arrest',
        t: 0, phase: 0, slot: 0, path: new Float32Array(PATH_CAP), pathN: 0, pathI: 0, routeT: 0, graph: false, blockT: 0,
        progT: 0, progX: 0, progZ: 0, stuck: 0, los: false, losT: 0, seenT: 0, cool: 0, grab: 0, leaveT: 0,
        skin: SKINS[i % SKINS.length], pose: new Float32Array(POSE_SIZE), tp: new Float32Array(POSE_SIZE), gun: null, shown: false,
      });
    }
    this._pos = { x: 0, y: 0, z: 0 };
    this._ray = { o: { x: 0, y: 0, z: 0 }, d: { x: 0, y: 0, z: 0 } };
    this._eye = { x: 0, y: 0, z: 0 };
    this._tgt = { x: 0, y: 0, z: 0 };
    this._goal = { x: 0, z: 0 };
    this._hit = { obj: null, nx: 0, nz: 0, depth: 0 };
    this.offRoad = false; // the player is out of a cruiser's reach (no road nearby)
    this._roadT = 0;
    this._stripT = 0;
    this.ground = new Overland(world, { walkIn: true });
    this._F = Array.from({ length: 11 }, newFrame);
    this._build();
  }

  get active() {
    let n = 0;
    for (const o of this.list) if (o.active) n++;
    return n;
  }

  forUnit(v) {
    let n = 0;
    for (const o of this.list) if (o.active && o.unit === v && o.mode !== 'leave') n++;
    return n;
  }

  /** Out of a unit's door. `side` 0 = driver (left), 1 = passenger. */
  spawn(v, purpose, side = 0) {
    const o = this.list.find((q) => !q.active);
    if (!o) return null;
    const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw); // right of the car
    const sgn = side ? 1 : -1;
    o.active = true;
    o.unit = v;
    o.purpose = purpose;
    o.mode = purpose === 'ticket' ? 'ticket' : 'chase';
    o.x = v.x + rx * sgn * (v.hw + 0.55);
    o.z = v.z + rz * sgn * (v.hw + 0.55);
    // out of a wall: step back to the car's centreline
    if (this.world.collision.solidAt(o.x, o.z, v.y)) {
      o.x = v.x + Math.sin(v.yaw) * (v.hz + 0.6);
      o.z = v.z + Math.cos(v.yaw) * (v.hz + 0.6);
    }
    o.y = this.world.collision.groundAt(o.x, o.z, v.y + 1, 1.2);
    o.yaw = v.yaw;
    o.vx = 0;
    o.vy = 0;
    o.vz = 0;
    o.air = false;
    o.t = 0;
    o.phase = Math.random() * 6;
    o.pathN = 0;
    o.pathI = 0;
    o.routeT = 0;
    o.graph = false;
    o.blockT = 0;
    o.progT = 0;
    o.progX = o.x;
    o.progZ = o.z;
    o.stuck = 0;
    o.retT = 0;
    o.los = false;
    o.losT = 0;
    o.seenT = 0;
    o.cool = 0.6 + Math.random() * 0.8; // never a shot straight out of the door
    o.grab = 0;
    o.daze = 0;
    o.leaveT = 0;
    o.gun = null;
    o.shown = false;
    o.searchT = 0;
    o.sx = undefined;
    o.sz = undefined;
    // spread out: each officer takes a different side of the player
    let used = 0;
    for (const q of this.list) if (q.active && q !== o && q.mode !== 'leave') used |= 1 << (q.slot % 6);
    let slot = 0;
    while (slot < 5 && used & (1 << slot)) slot++;
    o.slot = slot;
    v.holdT = Math.max(v.holdT, 1);
    return o;
  }

  /** Everyone heads back to their car (the chase is over). */
  standDown() {
    for (const o of this.list) {
      // one lying in the road gets up first; update() sends them back to the car then
      if (!o.active || o.mode === 'cuff' || o.mode === 'down') continue;
      this.police.weapons.cancel(o);
      o.mode = o.unit && o.unit.active ? 'return' : 'leave';
      o.leaveT = 0;
    }
  }

  clear() {
    for (const o of this.list) {
      o.active = false;
      o.unit = null;
    }
    this._render();
  }

  /** A unit left: its officers walk off (or keep chasing if they are on the player). */
  orphan(v) {
    for (const o of this.list) {
      if (!o.active || o.unit !== v) continue;
      o.unit = null;
      if (o.mode === 'return' || o.mode === 'ticket') {
        o.mode = 'leave';
        o.leaveT = 0;
      }
    }
  }

  /** True if any active officer has eyes on the player right now. */
  get seeing() {
    for (const o of this.list) if (o.active && o.los && o.mode !== 'return' && o.mode !== 'leave') return true;
    return false;
  }

  update(dt) {
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    const stars = police.wanted.stars;
    let any = false;
    if (!this.world.smoke?.any) this._dazedToast = false;
    this._stripT -= dt;
    this._roadT -= dt;
    if (this._roadT <= 0) {
      this._roadT = 0.5;
      this.offRoad = !this.world.graph.road.nearestEdge(p.x, p.z, 22);
    }
    for (const o of this.list) {
      if (!o.active) continue;
      any = true;
      o.t += dt;
      o.cool -= dt;
      if (o.mode === 'down') {
        this._down(o, dt);
        continue;
      }
      if (o.mode === 'rope') continue; // on a helicopter's rope: src/traffic/helicopters.js moves them
      const dxp = p.x - o.x, dzp = p.z - o.z;
      const dp = Math.hypot(dxp, dzp);
      if (o.mode !== 'cuff' && dp < 12 && this._runOver(o)) continue;
      // eyes
      o.losT -= dt;
      if (o.losT <= 0) {
        o.losT = 0.3;
        o.los = dp < (police.passenger.hidden ? BUS_SEE_R : SIGHT) && this._sees(o, p);
      }
      // caught in a smoke cloud: blind, coughing, stumbling about until a couple of seconds after it
      const smoke = this.world.smoke;
      if (smoke?.any && smoke.inside(o.x, o.y + 1.2, o.z)) {
        if (!(o.daze > 0) && !this._dazedToast && (o.mode === 'chase' || o.mode === 'search' || o.mode === 'aim')) {
          this._dazedToast = true;
          bus.emit('toast', { text: 'Officers lost in the smoke. Go!', icon: '💨', time: 2 });
        }
        o.daze = 4;
      }
      if (o.daze > 0) {
        o.daze -= dt;
        o.los = false;
        if (o.mode === 'chase' || o.mode === 'search' || o.mode === 'aim') {
          if (o.mode === 'aim') {
            police.weapons.cancel(o);
            o.mode = 'chase';
          }
          o.seenT = 0;
          o.grab = 0;
          const a = o.t * 0.9 + o.idx * 2.1;
          this._move(o, o.x + Math.sin(a) * 4, o.z + Math.cos(a) * 4, 1.3, dp, dt);
          if (Math.random() < dt * 0.6) bus.emit('sfx', { name: 'cough', volume: 0.5, rate: 0.9 + Math.random() * 0.3, x: o.x, z: o.z });
          continue;
        }
      }
      o.seenT = o.los ? o.seenT + dt : 0;
      if (o.mode === 'errand') {
        this._errand(o, dp, dt);
        continue;
      }
      if (o.mode !== 'cuff' && o.mode !== 'return' && o.mode !== 'leave' && o.mode !== 'ticket') {
        if (stars < 2 && !police.seq) {
          o.mode = o.unit ? 'return' : 'leave';
        } else if (o.mode === 'aim') {
          if (!police.weapons.aiming(o)) o.mode = 'chase';
        } else if (o.los || police.known) o.mode = 'chase';
        else if (o.mode === 'chase') o.mode = 'search';
      }
      if (o.mode === 'search' && o.t > 40) o.mode = o.unit ? 'return' : 'leave';
      // where to?
      let speed = 0;
      let gx = p.x, gz = p.z;
      const run = RUN[stars] || RUN[2];
      switch (o.mode) {
        case 'ticket': {
          // the driver's window (left side); someone on foot is handed the ticket in person
          const h = pl.heading;
          const win = ROAD_VEHICLES.has(pl.modeName) ? 1.6 : 0;
          gx = p.x + Math.cos(h) * win;
          gz = p.z - Math.sin(h) * win;
          speed = 2.3;
          if (police.passenger.door(o, this._goal)) {
            gx = this._goal.x;
            gz = this._goal.z;
          }
          break;
        }
        case 'chase': {
          // a passenger is reached through the bus door
          if (!((police.known || o.los) && police.passenger.door(o, this._goal))) this._chaseGoal(o, dp, this._goal);
          gx = this._goal.x;
          gz = this._goal.z;
          speed = run;
          if (pl.speed < 2 && dp < 6) speed = Math.min(run, 2 + dp * 1.2); // ease in for the grab
          this._maybeStrip(o, dp, stars);
          this._maybeShoot(o, dp, stars);
          break;
        }
        case 'search': {
          o.searchT = (o.searchT || 0) - dt;
          if (o.searchT <= 0 || Math.hypot((o.sx ?? o.x) - o.x, (o.sz ?? o.z) - o.z) < 3) {
            o.searchT = 7;
            police.searchPoint(o.slot + 5, this._goal);
            o.sx = this._goal.x;
            o.sz = this._goal.z;
          }
          gx = o.sx;
          gz = o.sz;
          speed = run * 0.65;
          if (Math.hypot(gx - o.x, gz - o.z) < 3) speed = 0;
          break;
        }
        case 'aim':
        case 'cuff':
          speed = 0;
          break;
        case 'return': {
          const v = o.unit;
          if (!v || !v.active) {
            o.mode = 'leave';
            o.leaveT = 0;
            break;
          }
          gx = v.x;
          gz = v.z;
          speed = 5;
          o.retT = (o.retT || 0) + dt;
          // back at the car, or (so nobody lingers) out of the camera's sight: either way they are
          // back in and the unit can go; one in plain view keeps walking (a minute at most, for one stuck)
          const sim = this.police.sim;
          if (Math.hypot(gx - o.x, gz - o.z) < v.hw + 1.4 || (o.retT > 1 && !sim.inView(o.x, o.z)) || (o.retT > 20 && dp > 90) || o.retT > 60) {
            o.retT = 0;
            o.active = false; // got back in
            v.holdT = Math.min(v.holdT, 0.2);
            continue;
          }
          v.holdT = Math.max(v.holdT, 0.3);
          break;
        }
        case 'leave': {
          o.leaveT += dt;
          gx = o.x - dxp;
          gz = o.z - dzp;
          speed = 3;
          if ((o.leaveT > 2 && !this.police.sim.inView(o.x, o.z)) || (o.leaveT > 14 && dp > 90) || o.leaveT > 60 || dp > 160) {
            o.active = false;
            continue;
          }
          break;
        }
        default:
      }
      // grab
      if (o.mode === 'chase' || o.mode === 'ticket') this._tryGrab(o, dp, dt);
      if (!o.active || o.mode === 'cuff') {
        this._face(o, dxp, dzp, dt);
        o.vx = 0;
        o.vz = 0;
        continue;
      }
      this._move(o, gx, gz, speed, dp, dt);
      if (o.mode === 'aim' || (o.mode === 'ticket' && dp < 2.2)) this._face(o, dxp, dzp, dt);
    }
    if (any || this._shown) this._render();
    this._shown = any;
  }

  /**
   * The player's ride driving into an officer fast enough to plough through a person: the officer is
   * knocked flying and it goes on the charge sheet as its own, dearer, offence. True if it happened.
   */
  _runOver(o) {
    const pl = this.world.player;
    const m = pl.mode;
    if (this.police.seq || !ROAD_VEHICLES.has(pl.modeName) || !m.ploughs(SOFT)) return false;
    if (Math.abs(pl.pos.y - o.y) > 1.6) return false;
    const fx = Math.sin(pl.heading), fz = Math.cos(pl.heading);
    const reach = m.radius + BODY_R;
    const offs = m.dynOffsets;
    for (let k = 0; k < offs.length; k++) {
      const dx = o.x - (pl.pos.x + fx * offs[k]), dz = o.z - (pl.pos.z + fz * offs[k]);
      const d = Math.hypot(dx, dz);
      if (d > reach) continue;
      const nx = d > 1e-3 ? dx / d : fx, nz = d > 1e-3 ? dz / d : fz;
      const rvx = pl.vel.x - o.vx, rvz = pl.vel.z - o.vz;
      const impact = rvx * nx + rvz * nz;
      if (impact < KNOCK) continue;
      // thrown along the ride's motion and off to the side they were hit on, like anyone else
      const l = Math.hypot(rvx, rvz) || 1;
      const carry = Math.min(28, impact * 0.75);
      o.vx = (rvx / l) * carry + nx * 2;
      o.vz = (rvz / l) * carry + nz * 2;
      o.vy = Math.min(9, 2.5 + impact * 0.24);
      o.air = true;
      o.mode = 'down';
      o.t = 0;
      o.grab = 0;
      o.los = false;
      o.seenT = 0;
      o.speedNow = 0;
      this.police.weapons.cancel(o);
      const hit = this._hit;
      hit.obj = o;
      hit.nx = -nx;
      hit.nz = -nz;
      hit.depth = reach - d;
      m.onRunOver(hit, impact);
      bus.emit('sfx', { name: 'thud', volume: Math.min(1, 0.4 + impact * 0.06), x: o.x, z: o.z });
      this.police.offence('officer', { seen: true, text: DOWN_TEXT[(Math.random() * DOWN_TEXT.length) | 0] });
      return true;
    }
    return false;
  }

  /** Knocked flying, lying there, getting up; then back after the player (or to the car if it is over). */
  _down(o, dt) {
    const col = this.world.collision;
    o.los = false;
    o.seenT = 0;
    if (o.air) {
      const nx = o.x + o.vx * dt, nz = o.z + o.vz * dt;
      if (col.solidAt(nx, nz, o.y)) o.vx = o.vz = 0;
      else {
        o.x = nx;
        o.z = nz;
      }
      o.vy -= 24 * dt;
      o.y += o.vy * dt;
      const ground = col.groundAt(o.x, o.z, o.y + 0.6);
      if (o.y <= ground && o.vy < 0) {
        o.y = ground;
        o.air = false;
        o.vx = 0;
        o.vz = 0;
        o.t = 0;
      }
      return;
    }
    o.y = col.groundAt(o.x, o.z, o.y + 0.6);
    if (o.t < DOWN_T + GETUP_T) return;
    o.mode = 'chase';
    o.purpose = 'arrest';
    o.t = 0;
    o.cool = 1;
    o.stuck = 0;
    o.progT = 0;
    o.progX = o.x;
    o.progZ = o.z;
  }

  /** A call-out: out of the unit's door to walk to (x, z). Returns the officer or null. */
  errand(v, x, z) {
    const o = this.spawn(v, 'errand');
    if (!o) return null;
    o.mode = 'errand';
    o.ex = x;
    o.ez = z;
    o.er = 1.5;
    o.lx = x;
    o.lz = z;
    o.arrived = false;
    return o;
  }

  /** Walk (jog when far) to the errand spot, then stand facing the look point; the unit waits. */
  _errand(o, dp, dt) {
    const v = o.unit;
    if (!v || !v.active) {
      o.mode = 'leave';
      o.leaveT = 0;
      return;
    }
    v.holdT = Math.max(v.holdT, 0.3);
    const gd = Math.hypot(o.ex - o.x, o.ez - o.z);
    o.arrived = gd < o.er + 0.4;
    const speed = gd < o.er ? 0 : gd > 18 ? 5 : 2.3;
    this._move(o, o.ex, o.ez, speed, dp, dt);
    if (o.arrived && o.mode === 'errand') this._face(o, o.lx - o.x, o.lz - o.z, dt);
  }

  /** Where a chasing officer runs: the player's near future, spread to their own side of the player. */
  _chaseGoal(o, dp, out) {
    const pl = this.world.player;
    const p = this.police.known || o.los ? pl.pos : null;
    const bx = p ? p.x : this.police.lastX, bz = p ? p.z : this.police.lastZ;
    const lead = Math.min(0.9, dp / 10);
    let gx = bx + (p ? pl.vel.x * lead : 0);
    let gz = bz + (p ? pl.vel.z * lead : 0);
    if (dp > 4) {
      // slot 0 straight in; the others swing wide to the sides and the front so they converge
      const ang = [0, 1.1, -1.1, 2.0, -2.0, Math.PI][o.slot] || 0;
      // the player's heading; standing still, "heading" is away from this officer
      const hx = pl.speed > 1 ? pl.vel.x / pl.speed : (bx - o.x) / (dp || 1);
      const hz = pl.speed > 1 ? pl.vel.z / pl.speed : (bz - o.z) / (dp || 1);
      // around the player's heading: 0 = behind (where we come from), π = in front
      const back = Math.atan2(-hx, -hz) + ang;
      const r = Math.min(7, (dp - 4) * 0.5);
      gx += Math.sin(back) * r;
      gz += Math.cos(back) * r;
    }
    out.x = gx;
    out.z = gz;
  }

  /** Off the roads, where no cruiser can box a ride in, officers throw a spike strip across its path. */
  _maybeStrip(o, dp, stars) {
    const police = this.police;
    const pl = this.world.player;
    if (!this.offRoad || this._stripT > 0 || !o.los || o.seenT < 0.5 || o.cool > 0 || police.seq || stars < 2) return;
    if (!ROAD_VEHICLES.has(pl.modeName) || pl.speed < 3 || dp > 30) return;
    // where the ride will be in about a second
    const hx = pl.vel.x / pl.speed, hz = pl.vel.z / pl.speed;
    const lead = Math.max(6, Math.min(14, pl.speed * 0.9));
    const x = pl.pos.x + hx * lead, z = pl.pos.z + hz * lead;
    const col = this.world.collision;
    if (Math.hypot(x - o.x, z - o.z) > 18 || col.buildingAt(x, z)) return;
    this._stripT = 2.5; // one strip at a time from the whole squad
    o.cool = 5;
    police.weapons.dropStrip(x, col.groundAt(x, z, pl.pos.y + 1, 1.5), z, Math.atan2(hx, hz), 7);
    this._face(o, x - o.x, z - o.z, 1);
    bus.emit('sfx', { name: 'whistle', volume: 0.4, rate: 1.1, x: o.x, z: o.z });
  }

  _maybeShoot(o, dp, stars) {
    const police = this.police;
    const pl = this.world.player;
    if (!o.los || o.seenT < 0.5 || o.cool > 0 || pl.locked || police.seq || stars < 2) return;
    const mode = pl.modeName;
    if (mode === 'car' || mode === 'wreck' || mode === 'busride' || mode === 'tumble') return;
    // grabbing beats shooting
    if (dp < 2.4 && pl.speed < 4) return;
    let kind = null;
    const dy = pl.pos.y - o.y;
    const d3 = Math.hypot(dp, dy);
    if (mode === 'drone') {
      if (stars >= 2 && d3 <= KIT.net.max && d3 >= KIT.net.min) kind = 'net';
    } else if (mode === 'heli') {
      // nobody tases a helicopter
      if (stars >= 3 && d3 >= KIT.beanbag.min && d3 <= KIT.beanbag.max) kind = 'beanbag';
    } else if (d3 >= KIT.taser.min && d3 <= KIT.taser.max) kind = 'taser';
    else if (stars >= 3 && d3 > KIT.taser.max && d3 <= KIT.beanbag.max) kind = 'beanbag';
    if (!kind) return;
    if (police.shotsAtPlayer() >= police.maxShots()) return;
    if (police.weapons.aim(o, kind, 1.35)) {
      o.mode = 'aim';
      o.gun = kind;
      o.cool = KIT[kind].cool * (0.85 + Math.random() * 0.3) * (stars >= 4 ? 0.8 : 1);
      if (kind !== 'taser' || Math.random() < 0.5) bus.emit('sfx', { name: 'whistle', volume: 0.35, rate: 1.3, x: o.x, z: o.z });
    }
  }

  _tryGrab(o, dp, dt) {
    const police = this.police;
    const pl = this.world.player;
    if (police.seq) return;
    const mode = pl.modeName;
    const inCar = mode === 'car' || mode === 'wreck';
    const reach = REACH + (inCar ? 1.1 : ROAD_VEHICLES.has(mode) ? 0.3 : 0);
    const dy = pl.pos.y - o.y;
    let ok = dp < reach && dy > -1.2 && dy < 1.7;
    if (mode === 'busride') ok = police.passenger.atDoor(o); // boards once the bus has stopped
    else if (ok) {
      if (o.purpose === 'ticket') ok = pl.speed < 2.5;
      else if (mode === 'tumble') ok = true;
      else if (mode === 'walk') ok = true; // on foot: reaching you is enough (a sprinter is through the reach in a blink)
      else ok = pl.speed < (inCar ? (police.rims ? RIMS_GRAB : 2) : 3);
    }
    o.grab = ok ? o.grab + dt : Math.max(0, o.grab - dt * 2);
    if (o.grab >= (mode === 'busride' ? BOARD_T : o.purpose === 'ticket' ? 0.6 : GRAB_T)) {
      o.grab = 0;
      if (mode === 'busride') police.passenger.board(o);
      else if (o.purpose === 'ticket') {
        o.mode = 'return';
        police.ticketBy(o);
      } else police.catchBy(o);
    }
  }

  _face(o, dx, dz, dt) {
    if (Math.abs(dx) + Math.abs(dz) < 1e-3) return;
    const want = Math.atan2(dx, dz);
    let e = want - o.yaw;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    o.yaw += e * Math.min(1, dt * 10);
  }

  _move(o, gx, gz, speed, dp, dt) {
    const col = this.world.collision;
    let tx = gx, tz = gz;
    const gd = Math.hypot(gx - o.x, gz - o.z);
    // walls in the way: go round over the footpath graph
    o.blockT -= dt;
    if (o.blockT <= 0 && speed > 0) {
      o.blockT = 0.45;
      const blocked = gd > 2 && this._wallAhead(o, gx, gz, Math.min(gd, 40));
      if (blocked && !o.graph) {
        o.graph = true;
        o.routeT = 0;
      } else if (!blocked && o.graph && o.stuck === 0) o.graph = false;
    }
    if (o.graph && speed > 0) {
      o.routeT -= dt;
      const end = o.pathN ? Math.hypot(o.path[o.pathN - 2] - gx, o.path[o.pathN - 1] - gz) : 99;
      if (o.routeT <= 0 || (end > 12 && o.routeT < 1.5)) {
        o.routeT = 2 + Math.random() * 0.5;
        o.pathN = gd < 180 ? this.ground.between(o.x, o.z, gx, gz, o.path) : 0;
        if (!o.pathN) o.pathN = routeInto(this.world.graph.ped, o.x, o.z, gx, gz, o.path, 0, 40);
        o.pathI = 0;
      }
      if (o.pathN) {
        o.pathI = advancePath(o.path, o.pathN, o.pathI, o.x, o.z, 1.6);
        tx = o.path[o.pathI];
        tz = o.path[o.pathI + 1];
      }
    }
    // steer: velocity toward the target, a little separation from the other officers
    let dx = tx - o.x, dz = tz - o.z;
    const d = Math.hypot(dx, dz);
    let wx = 0, wz = 0;
    if (d > 0.05 && speed > 0) {
      const stop = o.mode === 'chase' && dp < 0.8 ? 0 : 1;
      const s = Math.min(speed, (d / 0.35) * stop + (o.mode === 'chase' ? 0 : 0.6));
      wx = (dx / d) * s;
      wz = (dz / d) * s;
    }
    for (const q of this.list) {
      if (q === o || !q.active) continue;
      const sx = o.x - q.x, sz = o.z - q.z;
      const s2 = sx * sx + sz * sz;
      if (s2 < 1.6 && s2 > 1e-6) {
        const k = (1.26 - Math.sqrt(s2)) * 3;
        wx += (sx / Math.sqrt(s2)) * k;
        wz += (sz / Math.sqrt(s2)) * k;
      }
    }
    // accelerate (they are quick off the mark but not instant)
    const acc = 22 * dt;
    const ex = wx - o.vx, ez = wz - o.vz;
    const el = Math.hypot(ex, ez);
    if (el > acc) {
      o.vx += (ex / el) * acc;
      o.vz += (ez / el) * acc;
    } else {
      o.vx = wx;
      o.vz = wz;
    }
    const pos = this._pos;
    pos.x = o.x + o.vx * dt;
    pos.z = o.z + o.vz * dt;
    pos.y = o.y;
    // walls stop them; benches, bins, bollards and trees are hopped or squeezed past; open doors let them in
    const hit = col.resolveCircle(pos, 0.34, 1.8, 0.65, false, true);
    if (hit.hit) {
      const vn = o.vx * hit.nx + o.vz * hit.nz;
      if (vn < 0) {
        o.vx -= vn * hit.nx;
        o.vz -= vn * hit.nz;
      }
    }
    const step = Math.hypot(pos.x - o.x, pos.z - o.z);
    o.x = pos.x;
    o.z = pos.z;
    o.y = col.groundAt(o.x, o.z, o.y + 0.65, 0.65);
    o.phase += step * 2.3;
    const sp = Math.hypot(o.vx, o.vz);
    if (sp > 0.3) {
      const want = Math.atan2(o.vx, o.vz);
      let e = want - o.yaw;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      o.yaw += e * Math.min(1, dt * 12);
    }
    o.speedNow = sp;
    // stuck: no progress while trying to move
    o.progT += dt;
    if (o.progT > 1.2) {
      const moved = Math.hypot(o.x - o.progX, o.z - o.progZ);
      if (speed > 1 && gd > 2.5 && moved < 0.9) {
        o.stuck++;
        o.graph = true;
        o.routeT = 0;
        if (o.stuck >= 3) this._unstick(o, tx, tz);
        if (o.stuck >= 7) {
          // hopeless: give up on foot
          this.police.weapons.cancel(o);
          o.mode = o.unit && o.unit.active ? 'return' : 'leave';
          o.leaveT = 0;
          if (o.stuck >= 9) o.active = false;
        }
      } else if (moved > 2) o.stuck = 0;
      o.progT = 0;
      o.progX = o.x;
      o.progZ = o.z;
    }
  }

  /** Vault: jump a metre and a half toward the next waypoint if that spot is open ground. */
  _unstick(o, tx, tz) {
    const col = this.world.collision;
    const dx = tx - o.x, dz = tz - o.z;
    const d = Math.hypot(dx, dz) || 1;
    for (const k of [1.6, 1, 2.4]) {
      for (const turn of [0, 0.8, -0.8, 1.6, -1.6]) {
        const c = Math.cos(turn), s = Math.sin(turn);
        const ux = (dx / d) * c - (dz / d) * s, uz = (dx / d) * s + (dz / d) * c;
        const x = o.x + ux * k, z = o.z + uz * k;
        if (col.solidAt(x, z, o.y)) continue;
        const y = col.groundAt(x, z, o.y + 1.4, 1.4);
        if (Math.abs(y - o.y) > 1.5) continue;
        o.x = x;
        o.z = z;
        o.y = y;
        return true;
      }
    }
    return false;
  }

  _wallAhead(o, gx, gz, len) {
    const r = this._ray;
    r.o.x = o.x;
    r.o.y = o.y + 1;
    r.o.z = o.z;
    const dx = gx - o.x, dz = gz - o.z;
    const d = Math.hypot(dx, dz) || 1;
    r.d.x = dx / d;
    r.d.y = 0;
    r.d.z = dz / d;
    const hit = this.world.collision.raycast(r.o, r.d, len, false);
    return !!hit && hit.type === 'wall';
  }

  _sees(o, p) {
    const e = this._eye, t = this._tgt;
    e.x = o.x;
    e.y = o.y + 1.65;
    e.z = o.z;
    t.x = p.x;
    t.y = p.y + 1.1;
    t.z = p.z;
    return this.world.collision.lineOfSight(e, t) && !this.world.smoke?.blocks(e, t);
  }

  // ---------------------------------------------------------------- figures
  _build() {
    const mat = createCrowdMaterial();
    const geos = personGeometries();
    this.group = new THREE.Group();
    this.group.name = 'gtpd-officers';
    const N = MAX_OFFICERS;
    const mk = (geo, cap) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      geo.setAttribute('aColorB', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    this.meshes = {
      torso: mk(geos.torso, N),
      head: mk(geos.head, N),
      cap: mk(geos.cap, N),
      arm: mk(geos.arm, N * 2),
      thigh: mk(geos.thigh, N * 2),
      shin: mk(geos.shin, N * 2),
    };
    // duty belt + badge, and the gun in the right hand
    const gear = new THREE.BoxGeometry(0.4, 0.07, 0.26).translate(0, 0.02, 0);
    const gun = new THREE.BoxGeometry(0.07, 0.1, 0.32).translate(0, -0.6, 0.1);
    this.belt = new THREE.InstancedMesh(gear, new THREE.MeshLambertMaterial({ color: 0x111317 }), N);
    this.gun = new THREE.InstancedMesh(gun, new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
    this.gun.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    for (const m of [this.belt, this.gun]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  _pose(o, t) {
    const time = this.world.time.elapsed;
    const sp = o.speedNow || 0;
    switch (o.mode) {
      case 'down':
        if (o.air) poseTumble(t, time, Math.min(1, o.t / 0.45));
        else if (o.t < DOWN_T) poseDown(t, time);
        else poseGetUp(t, Math.min(1, (o.t - DOWN_T) / GETUP_T));
        break;
      case 'aim': {
        poseIdle(t, time, false, false);
        // two-handed aim straight at the player
        const pl = this.world.player;
        const dy = pl.pos.y + 1 - (o.y + 1.4);
        const dh = Math.hypot(pl.pos.x - o.x, pl.pos.z - o.z) || 1;
        const up = Math.atan2(dy, dh);
        t[P.aRx] = -Math.PI / 2 - up;
        t[P.aRz] = 0.05;
        t[P.aLx] = -Math.PI / 2 - up + 0.15;
        t[P.aLz] = -0.42;
        t[P.torsoY] = 0.12;
        t[P.headX] = -up * 0.5;
        t[P.tLx] = -0.25;
        t[P.tRx] = 0.2;
        t[P.kL] = 0.25;
        t[P.kR] = 0.1;
        break;
      }
      case 'cuff': {
        // reaching down to cuff someone on the ground, or grabbing at shoulder height
        const low = this.world.player.modeName === 'tumble';
        poseIdle(t, time, false, false);
        t[P.aLx] = low ? -0.9 : -1.35;
        t[P.aRx] = low ? -0.8 : -1.25;
        t[P.aLz] = -0.25;
        t[P.aRz] = 0.25;
        t[P.torsoX] = low ? 0.75 : 0.18;
        t[P.hipY] = RIG.hipY - (low ? 0.32 : 0);
        t[P.kL] = low ? 1.5 : 0.1;
        t[P.kR] = low ? 0.4 : 0.1;
        t[P.tLx] = low ? -1.0 : 0;
        t[P.tRx] = low ? 0.4 : 0;
        break;
      }
      case 'ticket':
        if (sp < 0.4) {
          poseIdle(t, time, false, false);
          t[P.aRx] = -1.0; // writing the ticket
          t[P.aLx] = -0.8;
          t[P.aLz] = -0.3;
          t[P.headX] = 0.3;
        } else poseWalk(t, o.phase, sp, false);
        break;
      case 'search':
        if (sp < 0.4) poseIdle(t, time + o.idx, false, true);
        else poseWalk(t, o.phase, sp, false);
        break;
      default:
        if (sp < 0.4) poseIdle(t, time + o.idx, false, false);
        else poseWalk(t, o.phase, sp, false);
    }
  }

  _render() {
    const ms = this.meshes;
    const [R0, Bd, H, To, Hd, AL, AR, TL, TR, SL, SR] = this._F;
    const dt = Math.max(this.world.time.dt || 0.016, 1e-3);
    let n = 0;
    const gunArr = this.gun.instanceMatrix.array;
    let ng = 0;
    for (const o of this.list) {
      if (!o.active) continue;
      this._pose(o, o.tp);
      const pose = o.pose;
      const k = o.shown ? 1 - Math.exp(-16 * dt) : 1;
      o.shown = true;
      for (let i = 0; i < POSE_SIZE; i++) pose[i] += (o.tp[i] - pose[i]) * k;
      rootFrame(R0, o.x, o.y + pose[P.lift], o.z, o.yaw, 1.04);
      child(Bd, R0, 0, 0, pose[P.bodyZ], pose[P.pitch], 0, pose[P.roll]);
      child(H, Bd, 0, pose[P.hipY], 0, 0, 0, 0);
      child(To, H, 0, RIG.torsoY, 0, pose[P.torsoX], pose[P.torsoY], pose[P.torsoZ]);
      child(Hd, To, 0, RIG.neckY, 0, pose[P.headX], pose[P.headY], 0);
      child(AL, To, RIG.shoulderX, RIG.shoulderY, 0, pose[P.aLx], 0, pose[P.aLz]);
      child(AR, To, -RIG.shoulderX, RIG.shoulderY, 0, pose[P.aRx], 0, pose[P.aRz]);
      child(TL, H, RIG.legX, RIG.legY, 0, pose[P.tLx], 0, pose[P.tLz]);
      child(TR, H, -RIG.legX, RIG.legY, 0, pose[P.tRx], 0, pose[P.tRz]);
      child(SL, TL, 0, RIG.knee, 0, pose[P.kL], 0, 0);
      child(SR, TR, 0, RIG.knee, 0, pose[P.kR], 0, 0);
      put(ms.torso.instanceMatrix.array, n, To);
      put(ms.head.instanceMatrix.array, n, Hd);
      put(ms.cap.instanceMatrix.array, n, Hd);
      put(ms.arm.instanceMatrix.array, n * 2, AL);
      put(ms.arm.instanceMatrix.array, n * 2 + 1, AR);
      put(ms.thigh.instanceMatrix.array, n * 2, TL);
      put(ms.thigh.instanceMatrix.array, n * 2 + 1, TR);
      put(ms.shin.instanceMatrix.array, n * 2, SL);
      put(ms.shin.instanceMatrix.array, n * 2 + 1, SR);
      put(this.belt.instanceMatrix.array, n, H);
      col(ms.torso, n, SHIRT, o.skin);
      col(ms.head, n, o.skin, HAIR);
      col(ms.cap, n, NAVY, BRIM);
      col(ms.arm, n * 2, SHIRT, o.skin);
      col(ms.arm, n * 2 + 1, SHIRT, o.skin);
      col(ms.thigh, n * 2, NAVY, NAVY);
      col(ms.thigh, n * 2 + 1, NAVY, NAVY);
      col(ms.shin, n * 2, NAVY, BOOT);
      col(ms.shin, n * 2 + 1, NAVY, BOOT);
      if (o.mode === 'aim' && o.gun) {
        put(gunArr, ng, AR);
        const c = KIT[o.gun].color;
        this.gun.instanceColor.setXYZ(ng, c[0], c[1], c[2]);
        ng++;
      }
      n++;
    }
    for (const key in ms) {
      const m = ms[key];
      const per = key === 'arm' || key === 'thigh' || key === 'shin' ? 2 : 1;
      m.count = n * per;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.geometry.attributes.aColorB.needsUpdate = true;
    }
    this.belt.count = n;
    this.belt.instanceMatrix.needsUpdate = true;
    this.gun.count = ng;
    this.gun.instanceMatrix.needsUpdate = true;
    this.gun.instanceColor.needsUpdate = true;
  }
}

function col(mesh, i, a, b) {
  const A = mesh.instanceColor.array, B = mesh.geometry.attributes.aColorB.array;
  const o = i * 3;
  A[o] = a[0];
  A[o + 1] = a[1];
  A[o + 2] = a[2];
  B[o] = b[0];
  B[o + 1] = b[1];
  B[o + 2] = b[2];
}
