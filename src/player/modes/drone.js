import { input } from '../../core/input.js';
import { bus } from '../../core/events.js';
import { clamp, damp, dampAngle } from '../../core/math.js';
import { Mode, cameraMoveDir } from '../player.js';
import { DroneModel, SCALE } from '../drone/model.js';
import { TreeCanopies } from '../drone/canopy.js';

const CRUISE = 28; // m/s
const BOOST = 76;
const CLIMB = 12;
const CLIMB_BOOST = 26;
const MAX_AGL = 460; // well above Bank of America Plaza (312 m)
const RADIUS = 0.7;
const HEIGHT = 0.55;
const CENTRE = 0.3; // collision sphere centre above the skids (tree crowns)
const STEP = 0.4; // max distance per collision sub-step
const TRAFFIC_AGL = 2.4; // below this the drone stays in world.dynamics (cars brake for it)
const JAM_STARS = 3; // GTPD jams take-off from this wanted level up

const _dir = { x: 0, z: 0 };

/**
 * Quadcopter: the player turns into a GT-coloured camera drone.
 * Level flight: WASD moves relative to the camera at constant altitude, Space / C climb and
 * descend, Shift boosts. Hovers in place when nothing is held. Slides gently off walls, roofs,
 * bridge decks and tree crowns, lands on anything flat.
 */
export class DroneMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'drone';
    this.label = 'Drone';
    this.icon = '🛸';
    this.key = 'Digit6';
    // `dist` / `fov` are eased with speed every frame; `eye` is the gimbal camera for first person
    this.camera = { dist: 6.5, height: 0.9, fov: 64, follow: 0.3, followVelocity: true, pitch: 0.3, fovSpeed: 0.24, maxFov: 86, eye: { y: 0.14, z: 0.46 } };
    this.radius = RADIUS;
    this.bodyHalfWidth = 0.45;
    this.bodyHalfLength = 0.45;
    this.topSpeed = BOOST;

    this.model = null;
    this.canopies = null;
    this.t = 0;
    this.lift = 0; // remaining auto take-off time
    this.agl = 0;
    this.spinRate = 0;
    this.throttle = 0;
    this.bumpCd = 0;
    this.impact = 0; // per-frame collision results
    this.landed = 0;
    this.ground = 0;
    this.pvx = 0;
    this.pvz = 0;
    this.pitch = 0;
    this.roll = 0;
    this.inTraffic = true;
    this.savedHeight = player.height;
    this._loop = { id: 'drone-rotor', name: 'scooter', volume: 0, rate: 1 };
    this._wind = { id: 'drone-wind', name: 'wind', volume: 0, rate: 1 };
    this._hud = { gauge: 0, gaugeLabel: '' }; // key bindings are on the HUD controls panel
    this._altShown = -1;
  }

  /** At three stars GTPD jams the launch; a drone already in the air is left to the jammer. */
  blocked() {
    return (this.world.traffic?.wanted?.stars || 0) >= JAM_STARS ? 'GTPD is jamming drones. Lose some stars first.' : '';
  }

  enter() {
    const p = this.player;
    const w = this.world;
    if (!this.model) {
      this.model = new DroneModel();
      p.group.add(this.model.root);
      this.canopies = new TreeCanopies(w.vegetation?.trees || [], w.bounds);
    }
    this.model.root.visible = true;
    this.model.root.scale.setScalar(0.01);
    p.tilt.visible = false; // the character is gone; the drone takes its place
    this.savedHeight = p.height;
    p.height = HEIGHT; // the body traffic / NPC overlap tests see
    const ground = w.collision.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.5, 0.5);
    this.agl = p.pos.y - ground;
    this.lift = this.agl < 1.5 ? 1.2 : 0;
    p.vel.y = clamp(p.vel.y, -8, 8); // keep a bit of momentum when changing mid-air
    p.onGround = false;
    this.t = 0;
    this.pvx = p.vel.x;
    this.pvz = p.vel.z;
    this.pitch = 0;
    this.roll = 0;
    this.spinRate = 0;
    bus.emit('sfx', { name: 'whoosh', volume: 0.6 });
  }

  exit() {
    const p = this.player;
    this.model.root.visible = false;
    p.tilt.visible = true;
    p.height = this.savedHeight;
    this._setTraffic(true);
    bus.emit('sfx:stop', { id: this._loop.id });
    bus.emit('sfx:stop', { id: this._wind.id });
    // drop back as the character: keep some drift, start the fall from rest
    p.onGround = this.agl < 0.25;
    p.vel.x *= 0.5;
    p.vel.z *= 0.5;
    p.vel.y = Math.min(0, p.vel.y);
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
    const w = this.world;
    const col = w.collision;
    const vel = p.vel;
    const pos = p.pos;
    this.t += dt;
    this.bumpCd -= dt;

    // ── controls ───────────────────────────────────────────────
    const mag = cameraMoveDir(w, _dir);
    const boost = input.sprint;
    let up = (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0);
    if (this.lift > 0) {
      // take-off: rise to about 3 m unless the player is already steering the altitude
      this.lift -= dt;
      if (up === 0 && this.agl < 3) up = clamp((3.2 - this.agl) / 2, 0.15, 0.7);
    }
    if (p.onGround && mag > 0.05 && up <= 0) up = 0.4; // nudge off the ground when flying away

    // horizontal: accelerate toward the stick, brake firmly (harder at speed) when released
    const target = (boost ? BOOST : CRUISE) * mag;
    const tvx = _dir.x * target;
    const tvz = _dir.z * target;
    const sp = Math.hypot(vel.x, vel.z);
    const accel = mag > 0.05 ? (boost ? 42 : 26) + sp * 0.25 : 22 + sp * 0.6;
    const dvx = tvx - vel.x;
    const dvz = tvz - vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-4) {
      const s = Math.min(dv, accel * dt);
      vel.x += (dvx / dv) * s;
      vel.z += (dvz / dv) * s;
    }
    // vertical: no gravity, hover holds altitude
    let tvy = up * (boost ? CLIMB_BOOST : CLIMB);
    if (tvy > 0 && this.agl > MAX_AGL - 40) tvy *= clamp((MAX_AGL - this.agl) / 40, 0, 1);
    const ay = 34 * dt;
    vel.y += clamp(tvy - vel.y, -ay, ay);

    // the drone faces where the camera looks while it is being flown
    const camYaw = w.cameraRig ? w.cameraRig.yaw : p.heading;
    if (mag > 0.05 || up !== 0) p.heading = dampAngle(p.heading, camYaw, 5, dt);

    // ── move + collide in short sub-steps (no tunnelling at boost speed) ──
    const dist = Math.hypot(vel.x, vel.y, vel.z) * dt;
    const n = Math.min(16, Math.max(1, Math.ceil(dist / STEP)));
    const sdt = dt / n;
    this.impact = 0;
    this.landed = 0;
    for (let i = 0; i < n; i++) {
      // vertical first, so a fast descent lands on a roof before the walls are tested
      pos.y += vel.y * sdt;
      this._settle();
      pos.x += vel.x * sdt;
      pos.z += vel.z * sdt;
      // walls, trunks and poles
      const h = col.resolveCircle(pos, RADIUS, HEIGHT, 0.15, true);
      if (h.hit) {
        const vn = vel.x * h.nx + vel.z * h.nz;
        if (vn < 0) {
          this.impact = Math.max(this.impact, -vn);
          vel.x -= vn * h.nx;
          vel.z -= vn * h.nz;
        }
      }
      // tree crowns
      const c = this.canopies.push(pos, CENTRE, RADIUS * 0.8);
      if (c.hit) {
        const vn = vel.x * c.nx + vel.y * c.ny + vel.z * c.nz;
        if (vn < 0) {
          this.impact = Math.max(this.impact, -vn);
          vel.x -= vn * c.nx;
          vel.y -= vn * c.ny;
          vel.z -= vn * c.nz;
        }
      }
      p.clampToWorld();
      this._settle();
    }
    let ground = this.ground;
    if (ground > pos.y + 0.01) ground = col.groundAt(pos.x, pos.z, pos.y, 0.3);
    this.agl = pos.y - ground;
    p.onGround = this.agl < 0.02 && vel.y <= 0.01;
    if (p.onGround && mag < 0.05) {
      // parked: skids grip
      const k = Math.exp(-8 * dt);
      vel.x *= k;
      vel.z *= k;
    }
    this._setTraffic(this.agl < TRAFFIC_AGL);

    const hit = Math.max(this.impact, this.landed > 4 ? this.landed * 0.6 : 0);
    if (hit > 4 && this.bumpCd <= 0) {
      this.bumpCd = 0.35;
      bus.emit('sfx', { name: 'thud', volume: clamp(hit / 30, 0.15, 0.6), x: pos.x, z: pos.z });
      w.cameraRig?.addShake(clamp(hit / 80, 0.05, 0.3));
    }

    this._animate(dt, mag, up, boost);
    this._sound(dt, mag, up, boost);

    // camera pulls back and widens at speed
    const hs = Math.hypot(vel.x, vel.z);
    this.camera.dist = 6.2 + Math.min(7, hs * 0.085);
    this.camera.height = 0.9 + Math.min(1.2, hs * 0.015);
  }

  /** Keep the body between the ground / roofs / deck tops below and deck undersides above. */
  _settle() {
    const col = this.world.collision;
    const pos = this.player.pos;
    const vel = this.player.vel;
    const ceil = col.ceilingAt(pos.x, pos.z, pos.y + 0.05);
    if (pos.y + HEIGHT > ceil) {
      pos.y = ceil - HEIGHT;
      if (vel.y > 0) {
        this.impact = Math.max(this.impact, vel.y);
        vel.y = 0;
      }
    }
    // a surface more than 0.9 m above the skids means we clipped the edge of a deck: drop below it
    const s = col.groundAt(pos.x, pos.z, pos.y, 1.4);
    this.ground = s;
    if (s <= pos.y) return;
    const under = s - pos.y > 0.9 ? col.ceilingAt(pos.x, pos.z, pos.y - 1.4) : Infinity;
    if (under < pos.y + HEIGHT) {
      pos.y = under - HEIGHT;
      return;
    }
    if (vel.y < 0) {
      this.landed = Math.max(this.landed, -vel.y);
      vel.y = 0;
    }
    pos.y = s;
  }

  _animate(dt, mag, up, boost) {
    const p = this.player;
    const m = this.model;
    const vel = p.vel;
    // pop in like a toy unfolding
    const pop = clamp(this.t / 0.35, 0, 1);
    const s = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.25 - (1 - pop) * 0.9 : 1;
    m.root.scale.setScalar(SCALE * Math.max(0.05, s));
    m.root.visible = !this.world.cameraRig?.firstPerson;

    // bank into acceleration and motion, in the drone's own frame
    const ax = (vel.x - this.pvx) / Math.max(dt, 1e-4);
    const az = (vel.z - this.pvz) / Math.max(dt, 1e-4);
    this.pvx = vel.x;
    this.pvz = vel.z;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const fwdV = vel.x * fx + vel.z * fz;
    const sideV = vel.x * -fz + vel.z * fx; // + = toward the drone's right
    const fwdA = ax * fx + az * fz;
    const sideA = ax * -fz + az * fx;
    const tp = clamp(fwdA * 0.012 + fwdV * 0.0045, -0.5, 0.5);
    const tr = clamp(sideA * 0.012 + sideV * 0.0045, -0.55, 0.55);
    this.pitch = damp(this.pitch, p.onGround ? 0 : tp, 6, dt);
    this.roll = damp(this.roll, p.onGround ? 0 : tr, 6, dt);
    m.bank.rotation.set(this.pitch, 0, this.roll);
    const hover = p.onGround ? 0 : Math.sin(this.t * 2.3) * 0.035 * (1 - clamp(Math.hypot(fwdV, sideV) / 10, 0, 1));
    m.bank.position.y = 0.26 + hover / SCALE;

    // rotors: idle on the ground, faster with throttle
    const idle = p.onGround && mag < 0.05 && up <= 0;
    const want = idle ? 10 : 70 + (mag + Math.abs(up)) * 25 + (boost ? 25 : 0);
    this.spinRate = damp(this.spinRate, want, 3, dt);
    m.setRotors((m.spin + this.spinRate * dt) % 1000);
    const night = this.world.sky?.night ?? 0;
    m.setNight(night, (this.t % 1.1) < 0.08);
  }

  _sound(dt, mag, up, boost) {
    const p = this.player;
    const idle = p.onGround && mag < 0.05 && up <= 0;
    const hs = Math.hypot(p.vel.x, p.vel.z);
    const want = idle ? 0.12 : 0.55 + mag * 0.25 + Math.abs(up) * 0.15 + (boost ? 0.3 : 0) + Math.min(0.3, hs / 250);
    this.throttle = damp(this.throttle, want, 8, dt);
    const L = this._loop;
    L.volume = idle ? 0.25 : 0.5;
    L.rate = this.throttle;
    bus.emit('sfx:loop', L);
    const W = this._wind;
    W.volume = clamp((hs - 10) / 60, 0, 0.9);
    W.rate = 0.5 + hs / 60;
    bus.emit('sfx:loop', W);
  }

  /** Cars and riders only nudge the drone; there is no knock-down from the air. */
  onDynamicHit(hit, impact) {
    if (impact > 3 && this.bumpCd <= 0) {
      this.bumpCd = 0.35;
      bus.emit('sfx', { name: 'thud', volume: 0.3 });
    }
  }

  hud() {
    const H = this._hud;
    const alt = Math.max(0, this.agl);
    H.gauge = clamp(alt / 300, 0, 1);
    const r = Math.round(alt);
    if (r !== this._altShown) {
      this._altShown = r;
      H.gaugeLabel = `ALT ${r} m`;
    }
    return H;
  }
}
