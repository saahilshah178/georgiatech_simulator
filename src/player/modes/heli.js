import { input } from '../../core/input.js';
import { bus } from '../../core/events.js';
import { clamp, damp, dampAngle } from '../../core/math.js';
import { Mode, cameraMoveDir } from '../player.js';

const CLIMB_T = 2.6; // s on the skid before you are in the seat
const HANG = 2.05; // m from the hands on the skid down to the feet
const CRUISE = 36; // m/s; GTPD's own pilots do 95, so there is no outrunning them
const BOOST = 54;
const UP = 12;
const UP_BOOST = 17;
const DOWN = 10;
const DOWN_BOOST = 16;
const MAX_ALT = 420; // m above the street
const RADIUS = 2.4;
const HEIGHT = 3.3; // skids to rotor hub
const STEP = 0.8; // max distance per collision sub-step
const TRAFFIC_AGL = 2.4; // below this it is in world.dynamics (cars brake for it)
const HARD_WALL = 14; // m/s into a wall that costs a point of hull
const HARD_LAND = 11; // m/s onto the ground that does
const BAIL_AGL = 8; // m: lower than this E means "get out", and that needs a landing
const CAM_CLIMB = { dist: 8.5, height: 1.1, eye: { y: 1.62, z: 0.1 } };
// looks over the top of the helicopter, so the crosshair is on what is beyond it and not on the rotor;
// first person: from the nose
const CAM_FLY = { dist: 15, height: 6.2, eye: { y: 1.9, z: 2.95 } };

const _dir = { x: 0, z: 0 };

/**
 * A stolen GTPD helicopter. Entered from Swing with player.setMode('heli', { heli }) when the player
 * grabs a skid (src/traffic/helicopters.js offers that), or beside one they left parked.
 *
 * Two phases. 'climb': CLIMB_T s hanging on the skid and pulling up into the cabin while the pilot
 * still flies it and tries to shake them off; a GTPD shot that lands knocks them off. 'fly': the
 * helicopter is theirs. WASD flies where the camera faces, Space / C climb and descend, Shift boosts,
 * E bails out in the air (the helicopter comes down on its own) or gets out once landed (it stays
 * parked). GTPD shoots at it like at anyone: each hit, and each hard knock against a wall or the
 * ground, takes a point of hull, and at none it goes down and throws the player out.
 *
 * The helicopter itself is an entry in the GTPD fleet (drawn there with the others); this mode moves it.
 */
export class HeliMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'heli';
    this.label = 'Helicopter';
    this.icon = '🚁';
    this.key = '';
    this.selectable = false;
    this.lockModes = true; // the number keys would be a way to fall out of the sky by accident
    this.camera = { ...CAM_FLY, fov: 62, pitch: 0.24, fovSpeed: 0.2, maxFov: 80 };
    this.radius = RADIUS;
    this.bodyHalfWidth = 1.2;
    this.bodyHalfLength = 2.6;
    this.topSpeed = BOOST;

    this.h = null;
    this.phase = 'fly';
    this.t = 0;
    this.agl = 0;
    this.ground = 0;
    this.impact = 0;
    this.landed = 0;
    this.pitch = 0;
    this.roll = 0;
    this.jolt = 0;
    this.pvx = 0;
    this.pvz = 0;
    this.bumpCd = 0;
    this.smokeT = 0;
    this.alarmT = 0;
    this.inTraffic = true;
    this.savedHeight = player.height;
    this.pose = { climb: 2 };
    this._wind = { id: 'heli-wind', name: 'wind', volume: 0, rate: 1 };
    this._hud = { gauge: 0, gaugeLabel: '' };
    this._shown = '';
  }

  get helis() {
    return this.world.traffic?.police?.helis;
  }

  /** Hanging on the skid: no hands free for smoke or missiles. */
  get busy() {
    return this.phase === 'climb';
  }

  /** Where GTPD aims (m above the player's position) and how much bigger a target than a person it is. */
  get aimY() {
    return this.phase === 'fly' ? this.helis?.seat ?? 1.7 : 0.95;
  }
  get aimPad() {
    return this.phase === 'fly' ? 1.5 : 0;
  }

  blocked() {
    return 'Steal one first: swing up to the skids of a GTPD helicopter';
  }

  enter(prev, opts = {}) {
    const p = this.player;
    const helis = this.helis;
    const h = opts.heli && helis ? opts.heli : null;
    this.h = h;
    this.t = 0;
    this.pitch = this.roll = this.jolt = 0;
    this.bumpCd = 0;
    this.savedHeight = p.height;
    p.onGround = false;
    this._setTraffic(false);
    if (!h) return;
    if (helis.unpark(h)) this._sit();
    else if (helis.hold(h, true)) {
      this.phase = 'climb';
      Object.assign(this.camera, CAM_CLIMB);
      p.character.setAnim('climb', this.pose);
      p.character.blend = 14;
      bus.emit('sfx', { name: 'thud', volume: 0.6 });
      this.world.cameraRig?.addShake(0.25);
    } else this.h = null;
  }

  /** Into the pilot's seat: the character is out of sight in the cabin from here. */
  _sit() {
    const p = this.player;
    const h = this.h;
    this.phase = 'fly';
    Object.assign(this.camera, CAM_FLY);
    p.tilt.visible = false;
    p.height = HEIGHT;
    p.pos.set(h.x, h.y - this.helis.seat, h.z);
    p.vel.set(h.vx, h.vy, h.vz);
    p.heading = h.yaw;
    this.pitch = h.pitch;
    this.roll = h.roll;
    this.pvx = h.vx;
    this.pvz = h.vz;
    this.ground = this.world.collision.groundAt(p.pos.x, p.pos.z, p.pos.y, 1.4);
    this.agl = p.pos.y - this.ground;
    p.onGround = this.agl < 0.05;
  }

  exit() {
    const p = this.player;
    const h = this.h;
    const helis = this.helis;
    if (h && helis && h.active && !h.down) {
      if (this.phase === 'climb') helis.hold(h, false);
      // left without E (busted, or a debug mode switch): parked if it is down, lost if it is not
      else if (h.stolen && !h.parked) this.agl > 1.5 ? helis.ditch(h) : helis.park(h);
    }
    this.h = null;
    p.tilt.visible = true;
    p.height = this.savedHeight;
    this._setTraffic(true);
    bus.emit('sfx:stop', { id: this._wind.id });
  }

  /** Keep the player's dynamics body out of ground traffic while airborne. */
  _setTraffic(on) {
    if (on === this.inTraffic) return;
    this.inTraffic = on;
    const dyn = this.world.dynamics;
    if (on) dyn.add(this.player.body);
    else dyn.remove(this.player.body);
  }

  update(dt) {
    const p = this.player;
    const h = this.h;
    this.t += dt;
    this.bumpCd -= dt;
    if (!h || !h.active || h.down) {
      // it went from under them
      this.h = null;
      p.onGround = false;
      p.setMode(p.pos.y - this.world.collision.groundAt(p.pos.x, p.pos.z, p.pos.y, 0.5) > 2 ? 'swing' : 'walk', { force: true });
      return;
    }
    if (this.phase === 'climb') this._climb(dt);
    else this._fly(dt);
  }

  // ───────────────────────────────────────────────────────── climbing in ──
  _climb(dt) {
    const p = this.player;
    const h = this.h;
    const k = clamp(this.t / CLIMB_T, 0, 1);
    const e = k * k * (3 - 2 * k);
    // on the left skid (the marksman has the right-hand door); where it will be when this frame is drawn
    const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw);
    const lx = 1.0 - 0.45 * e, lz = 0.25;
    p.pos.set(h.x + h.vx * dt + lx * cy + lz * sy, h.y + h.vy * dt - 1.62 - HANG * (1 - e), h.z + h.vz * dt - lx * sy + lz * cy);
    p.vel.set(h.vx, h.vy, h.vz);
    p.heading = h.yaw - Math.PI / 2;
    p.onGround = false;
    p.tilt.rotation.z = damp(p.tilt.rotation.z, -h.roll * 0.6, 8, dt);
    this.pose.climb = 2;
    p.character.setAnim('climb', this.pose);
    const col = this.world.collision;
    this.agl = p.pos.y - col.groundAt(p.pos.x, p.pos.z, p.pos.y, 0.5);
    const n = Math.round(e * 6);
    bus.emit('hint', { text: `🚁 Climbing in ${'▰'.repeat(n)}${'▱'.repeat(6 - n)} hold on`, time: 0.25 });
    if (this.t < CLIMB_T) return;
    if (!this.helis.steal(h)) return;
    this._sit();
    bus.emit('sfx', { name: 'click', volume: 0.9, rate: 0.7 });
  }

  // ────────────────────────────────────────────────────────────── flying ──
  _fly(dt) {
    const p = this.player;
    const w = this.world;
    const col = w.collision;
    const h = this.h;
    const vel = p.vel;
    const pos = p.pos;
    const seat = this.helis.seat;

    if (input.pressed('KeyE')) {
      if (p.onGround && Math.hypot(vel.x, vel.z) < 3) return this._getOut();
      if (this.agl > BAIL_AGL) return this._bail();
      bus.emit('hint', { text: 'Land to get out, or climb higher to bail out', time: 1.8 });
    }

    const mag = cameraMoveDir(w, _dir);
    const boost = input.sprint;
    let up = (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0);
    if (p.onGround && mag > 0.05 && up <= 0) up = 0.35; // lifts off when flown away

    // it is heavy: slow to get going, and it coasts when the stick is let go
    const target = (boost ? BOOST : CRUISE) * mag;
    const sp = Math.hypot(vel.x, vel.z);
    const accel = mag > 0.05 ? (boost ? 22 : 16) : 9 + sp * 0.25;
    const dvx = _dir.x * target - vel.x, dvz = _dir.z * target - vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-4) {
      const s = Math.min(dv, accel * dt);
      vel.x += (dvx / dv) * s;
      vel.z += (dvz / dv) * s;
    }
    let tvy = up > 0 ? up * (boost ? UP_BOOST : UP) : up * (boost ? DOWN_BOOST : DOWN);
    const alt = pos.y - w.terrain.heightAt(pos.x, pos.z);
    if (tvy > 0 && alt > MAX_ALT - 40) tvy *= clamp((MAX_ALT - alt) / 40, 0, 1);
    const ay = 22 * dt;
    vel.y += clamp(tvy - vel.y, -ay, ay);

    // the nose comes round to where the camera looks while it is being flown
    const camYaw = w.cameraRig ? w.cameraRig.yaw : p.heading;
    if (mag > 0.05 || (up !== 0 && !p.onGround)) p.heading = dampAngle(p.heading, camYaw, 2.6, dt);

    // move + collide in short sub-steps: roofs and decks first, then walls
    const dist = Math.hypot(vel.x, vel.y, vel.z) * dt;
    const n = Math.min(16, Math.max(1, Math.ceil(dist / STEP)));
    const sdt = dt / n;
    this.impact = 0;
    this.landed = 0;
    for (let i = 0; i < n; i++) {
      pos.y += vel.y * sdt;
      this._settle();
      const ox = pos.x, oz = pos.z;
      pos.x += vel.x * sdt;
      pos.z += vel.z * sdt;
      const hit = col.resolveCircle(pos, RADIUS, HEIGHT, 0.15, false);
      if (hit.hit) this._bounce(hit.nx, hit.nz);
      // no room between a deck and what is under it: that is a wall too
      if (col.ceilingAt(pos.x, pos.z, pos.y + 0.05) - col.groundAt(pos.x, pos.z, pos.y, 1.4) < HEIGHT + 0.1) {
        const l = Math.hypot(vel.x, vel.z) || 1;
        pos.x = ox;
        pos.z = oz;
        this._bounce(-vel.x / l, -vel.z / l);
      }
      p.clampToWorld();
      this._settle();
    }
    let ground = this.ground;
    if (ground > pos.y + 0.01) ground = col.groundAt(pos.x, pos.z, pos.y, 0.3);
    this.agl = pos.y - ground;
    p.onGround = this.agl < 0.02 && vel.y <= 0.01;
    if (p.onGround && mag < 0.05) {
      const k = Math.exp(-6 * dt);
      vel.x *= k;
      vel.z *= k;
    }
    this._setTraffic(this.agl < TRAFFIC_AGL);

    this._attitude(dt);
    h.x = pos.x;
    h.y = pos.y + seat;
    h.z = pos.z;
    h.vx = vel.x;
    h.vy = vel.y;
    h.vz = vel.z;
    h.yaw = p.heading;
    h.pitch = this.pitch;
    h.roll = this.roll;

    const hs = Math.hypot(vel.x, vel.z);
    this.camera.dist = CAM_FLY.dist + Math.min(6, hs * 0.1);
    const W = this._wind;
    W.volume = clamp((hs - 12) / 60, 0, 0.7);
    W.rate = 0.5 + hs / 70;
    bus.emit('sfx:loop', W);

    // knocks: a wall or the ground taken too fast costs hull (after everything above, since the last
    // point of it ends this mode)
    const wall = this.impact, land = this.landed;
    if ((wall > 5 || land > 5) && this.bumpCd <= 0) {
      this.bumpCd = 0.6;
      bus.emit('sfx', { name: 'thud', volume: clamp(Math.max(wall, land) / 25, 0.2, 0.8), x: pos.x, z: pos.z });
      w.cameraRig?.addShake(clamp(Math.max(wall, land) / 50, 0.1, 0.5));
      if (wall > HARD_WALL || land > HARD_LAND) this._damage(1, 0, 0, wall > HARD_WALL ? 'Into a wall.' : 'Hard landing.');
    }
    if (this.h && h.hp <= 2) this._limp(dt);
  }

  /** Lose the speed into a wall, and remember how hard it was hit. */
  _bounce(nx, nz) {
    const vel = this.player.vel;
    const vn = vel.x * nx + vel.z * nz;
    if (vn >= 0) return;
    this.impact = Math.max(this.impact, -vn);
    vel.x -= vn * nx * 1.3;
    vel.z -= vn * nz * 1.3;
  }

  /** Keep it between the ground / roofs / deck tops below and deck undersides above. */
  _settle() {
    const col = this.world.collision;
    const pos = this.player.pos;
    const vel = this.player.vel;
    const ceil = col.ceilingAt(pos.x, pos.z, pos.y + 0.05);
    if (pos.y + HEIGHT > ceil) {
      pos.y = ceil - HEIGHT;
      if (vel.y > 0) vel.y = 0;
    }
    const s = col.groundAt(pos.x, pos.z, pos.y, 1.4);
    this.ground = s;
    if (s <= pos.y) return;
    if (vel.y < 0) {
      this.landed = Math.max(this.landed, -vel.y);
      vel.y = 0;
    }
    pos.y = s;
  }

  /** Bank into turns, nose down to speed up; a hit throws it over for a moment. */
  _attitude(dt) {
    const p = this.player;
    const vel = p.vel;
    const ax = (vel.x - this.pvx) / Math.max(dt, 1e-4);
    const az = (vel.z - this.pvz) / Math.max(dt, 1e-4);
    this.pvx = vel.x;
    this.pvz = vel.z;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const fwdV = vel.x * fx + vel.z * fz, sideV = vel.x * -fz + vel.z * fx; // side: + = to its right
    const fwdA = ax * fx + az * fz, sideA = ax * -fz + az * fx;
    this.jolt = damp(this.jolt, 0, 3, dt);
    const tp = p.onGround ? 0 : clamp(fwdA * 0.012 + fwdV * 0.006, -0.3, 0.4);
    const tr = p.onGround ? 0 : clamp(sideA * 0.014 + sideV * 0.007, -0.5, 0.5) + this.jolt;
    this.pitch = damp(this.pitch, tp, 4, dt);
    this.roll = damp(this.roll, tr, 4, dt);
  }

  /** Two points of hull left: it smokes and the alarm goes. */
  _limp(dt) {
    const h = this.h;
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.1;
      bus.emit('fx:smoke', { x: h.x - Math.sin(h.yaw) * 1.5, y: h.y + 0.9, z: h.z - Math.cos(h.yaw) * 1.5, size: h.hp <= 1 ? 1.5 : 1 });
    }
    this.alarmT -= dt;
    if (this.alarmT <= 0) {
      this.alarmT = h.hp <= 1 ? 0.45 : 0.9;
      bus.emit('sfx', { name: 'beep', volume: 0.5, rate: 0.75 });
    }
  }

  // ─────────────────────────────────────────────────── hits and ways out ──
  /** A GTPD shot landed (police.onShotHit). True if the helicopter took it; hanging on the skid, the player does. */
  takeHit(kind, dx, dz) {
    if (this.phase !== 'fly' || !this.h) return false;
    this._damage(1, dx, dz, kind === 'net' ? 'A net in the rotor.' : 'Hit.');
    return true;
  }

  _damage(n, dx, dz, what) {
    const p = this.player;
    const h = this.h;
    h.hp = Math.max(0, h.hp - n);
    p.vel.x += dx * 4;
    p.vel.z += dz * 4;
    this.jolt = (Math.random() < 0.5 ? -1 : 1) * 0.35;
    this.world.cameraRig?.addShake(0.6);
    bus.emit('sfx', { name: 'crashMetal', volume: 0.9, rate: 1.2 });
    if (h.hp <= 0) {
      this.helis.ditch(h, dx, dz);
      bus.emit('toast', { text: 'Your helicopter is going down!', icon: '🚁', big: true, bad: true, time: 3 });
      p.pos.y += 1;
      p.knockdown({ x: p.vel.x * 0.4 + dx * 4, y: 5, z: p.vel.z * 0.4 + dz * 4 }, { cause: 'heli', impact: 9 });
      return;
    }
    const left = `${what} Hull ${h.hp}/${h.hull}`;
    bus.emit('toast', { text: h.hp <= 2 ? `${left}: land it or bail out` : left, icon: '🚁', bad: true, time: 2.2 });
  }

  /** Landed: step out beside it. It stays where it is, and E beside it flies it again. */
  _getOut() {
    const p = this.player;
    const h = this.h;
    const col = this.world.collision;
    const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw);
    let x = p.pos.x, z = p.pos.z;
    for (const side of [2.1, -2.1]) {
      const sx = p.pos.x + side * cy, sz = p.pos.z - side * sy;
      if (col.blockedAt(sx, sz, p.pos.y) || Math.abs(col.groundAt(sx, sz, p.pos.y, 0.6) - p.pos.y) > 0.8) continue;
      x = sx;
      z = sz;
      break;
    }
    this.helis.park(h);
    p.pos.set(x, col.groundAt(x, z, p.pos.y, 0.6), z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.setMode('walk', { force: true });
    bus.emit('hint', { text: 'It will wait here for a while. <kbd>E</kbd> beside it to fly it again.', time: 3 });
  }

  /** Out of the door in mid-air, back in the suit; the helicopter comes down on its own. */
  _bail() {
    const p = this.player;
    const h = this.h;
    this.helis.ditch(h);
    p.pos.y += 0.6;
    p.vel.y = Math.max(p.vel.y, 0) + 5;
    p.onGround = false;
    p.setMode('swing', { force: true });
    bus.emit('toast', { text: 'You bailed out. The helicopter is on its own.', icon: '🚁', time: 2.6 });
  }

  /** A car against a landed helicopter is a knock, not a reason to fall out of it. */
  onDynamicHit(hit, impact) {
    if (impact < 3 || this.bumpCd > 0 || this.phase !== 'fly') return;
    this.bumpCd = 0.6;
    bus.emit('sfx', { name: 'thud', volume: 0.5 });
    if (impact > 9) this._damage(1, 0, 0, 'Rammed.');
  }

  hud() {
    const H = this._hud;
    const h = this.h;
    if (this.phase === 'climb' || !h) {
      H.gauge = clamp(this.t / CLIMB_T, 0, 1);
      H.gaugeLabel = 'CLIMBING IN';
      this._shown = '';
      return H;
    }
    H.gauge = h.hp / (h.hull || 1);
    const key = `${h.hp}/${h.hull}`;
    if (key !== this._shown) {
      this._shown = key;
      H.gaugeLabel = `HULL ${key}`;
    }
    return H;
  }
}
