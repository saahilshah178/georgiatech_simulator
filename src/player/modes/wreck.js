import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp, damp } from '../../core/math.js';
import { VehicleMode, G, isRoadVehicle } from '../vehicles/vehicle.js';
import { buildWreck, WRECK_DIM } from '../vehicles/models.js';
import { Puffs } from '../vehicles/fx.js';

const L = WRECK_DIM.wheelbase;
const AXLE = 1.25; // collision circle offset from the centre (front / rear)
const AXLE_R = 0.95;
const DRAG = 0.00087; // ½ρCdA/m: CdA ≈ 1.6 m², 1100 kg
const GEARS = [0, 7, 14, 22, 40];
const _tmp = new THREE.Vector3();

/**
 * The Ramblin' Wreck (1930 Ford Model A Sport Coupe).
 * Bicycle-model car: kinematic yaw from the front wheels, lateral grip that removes sideways
 * velocity up to the tyres' friction limit (so it can slide), handbrake drops rear grip for drifts.
 * Two axle circles + a centre circle collide with the world so the long body bounces off walls.
 */
export class WreckMode extends VehicleMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'wreck';
    this.label = 'Wreck';
    this.icon = '🚗';
    this.key = 'Digit4';
    this.camera = { dist: 8.2, height: 2.3, fov: 62, follow: 1.0, pitch: 0.2, fovSpeed: 0.5, maxFov: 82 };
    this.topSpeed = 31;
    this.radius = 0.85;
    this.bodyHalfWidth = 0.9;
    this.bodyHalfLength = 2.0;
    this.loopName = 'engine';
    this.hornSound = 'horn';
    this.hintText = '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer · <b>Shift</b> overdrive · <b>Space</b> handbrake · <b>H</b> ahooga!';
    this.yawRate = 0;
    this.grip = 1;
    this.slip = 0;
    this.stall = 0;
    this.hoodT = 0;
    this.hoodA = 0;
    this.offroad = false;
    this.roadT = 0;
    this.susY = 0;
    this.susV = 0;
    this.prevVf = 0;
    this.aLong = 0;
    this.puffT = 0;
    this.skidT = 0;
    this.rpm = 0.25;
    this.puffs = null;
    this.pose = { steer: 0 };
  }

  buildModel() {
    if (!this.puffs) this.puffs = new Puffs(this.world.scene, 48);
    return buildWreck();
  }

  enter(prev, opts) {
    super.enter(prev, opts);
    this.yawRate = 0;
    this.grip = 1;
    this.stall = 0;
    this.hoodT = 0;
    this.hoodA = 0;
    this.susY = 0;
    this.susV = 0;
    this.prevVf = this.v;
    this.roadT = 0;
    this.player.character.setAnim('drive', this.pose);
    this.player.character.blend = 30;
  }

  exit(next) {
    super.exit(next);
    this.puffs.clear();
  }

  onLeave() {
    const m = this.model;
    m.lampMat.emissiveIntensity = 0.05;
    m.glow.visible = false;
    m.body.rotation.set(0, 0, 0);
    m.body.position.y = 0;
    m.hood.rotation.x = 0;
    for (const k of m.knuckles) k.rotation.y = 0;
  }

  /** Engine thrust (m/s²): a torque curve that fades towards ~24.5 m/s (overdrive ~30.5). */
  engine(v, overdrive) {
    const vE = overdrive ? 35.5 : 27;
    if (v >= vE) return 0;
    return (overdrive ? 5.2 : 5.0) * (1 - Math.pow(v / vE, 1.6));
  }

  update(dt) {
    const p = this.player;
    const m = this.model;
    const col = this.world.collision;
    this.updatePop(dt);
    let h = p.heading;
    let fx = Math.sin(h);
    let fz = Math.cos(h);
    let rx = -Math.cos(h);
    let rz = Math.sin(h);
    const ay = input.axisY;
    const throttle = ay > 0 ? ay : 0;
    const brake = ay < 0 ? -ay : 0;
    const steerIn = input.axisX;
    const handbrake = input.down('Space');
    if (this.stall > 0) this.stall -= dt;
    const stalled = this.stall > 0;
    const overdrive = input.sprint && throttle > 0 && !stalled;

    let vf = p.vel.x * fx + p.vel.z * fz;
    let vl = p.vel.x * rx + p.vel.z * rz;

    // off-road check (a few times a second)
    this.roadT -= dt;
    if (this.roadT <= 0) {
      this.roadT = 0.2;
      const e = this.world.graph?.road?.nearestEdge(p.pos.x, p.pos.z, 18);
      this.offroad = !e || e.dist > (e.edge.width || 7) * 0.5 + 2.5;
    }

    if (p.onGround) {
      this.slope = damp(this.slope, this.groundSlope(fx, fz, L * 0.5), 8, dt);
      const grade = this.slope / Math.sqrt(1 + this.slope * this.slope);
      let a = 0;
      let braking = false;
      if (throttle > 0 && !stalled) a += this.engine(Math.max(vf, 0), overdrive) * throttle;
      if (brake > 0) {
        if (vf > 0.5) {
          a -= 8.5 * brake;
          braking = true;
        } else if (!stalled && vf > -6) a -= 3.2 * brake; // reverse, max ~6 m/s
      }
      if (handbrake && Math.abs(vf) > 0.3) {
        a -= 3 * Math.sign(vf);
        braking = true;
      }
      a -= G * grade;
      a -= DRAG * vf * Math.abs(vf);
      const before = vf;
      vf += a * dt;
      const fr = (this.offroad ? 0.07 : 0.015) * G * dt;
      vf = Math.abs(vf) <= fr ? 0 : vf - Math.sign(vf) * fr;
      if (braking && Math.sign(before) !== Math.sign(vf)) vf = 0;
      // in gear with the foot off: creep to a stop rather than roll on gentle grades
      if (throttle === 0 && brake === 0 && Math.abs(vf) < 0.5 && Math.abs(grade) < 0.15) vf = damp(vf, 0, 4, dt);
    }
    const vs = Math.abs(vf);

    // steering: lock shrinks with speed so the car stays under its grip limit
    const lim = (this.offroad ? 6 : 8.5) * (handbrake ? 1.7 : 1);
    const dMax = Math.min(0.62, Math.atan((L * lim) / Math.max(vf * vf, 0.01)));
    this.steer = damp(this.steer, steerIn * dMax, 6, dt);
    if (p.onGround) {
      let target = (vf * Math.tan(this.steer)) / L;
      if (handbrake && vs > 4) target *= 1.35; // the tail steps out
      this.yawRate = damp(this.yawRate, target, handbrake ? 3.5 : 9, dt);
      this.grip = damp(this.grip, handbrake ? 0.3 : this.offroad ? 0.75 : 1, handbrake ? 10 : 3.5, dt);
    } else this.yawRate *= Math.exp(-dt);
    h -= this.yawRate * dt;
    p.heading = h;

    if (p.onGround) {
      // world velocity -> new car frame; tyres scrub lateral velocity up to the friction limit
      const wx = fx * vf + rx * vl;
      const wz = fz * vf + rz * vl;
      fx = Math.sin(h);
      fz = Math.cos(h);
      rx = -Math.cos(h);
      rz = Math.sin(h);
      vf = wx * fx + wz * fz;
      vl = wx * rx + wz * rz;
      const remove = Math.min(Math.abs(vl) * (1 - Math.exp(-14 * this.grip * dt)), 9.5 * this.grip * dt + 0.02);
      vl -= Math.sign(vl) * remove;
      p.vel.x = fx * vf + rx * vl;
      p.vel.z = fz * vf + rz * vl;
    } else {
      fx = Math.sin(h);
      fz = Math.cos(h);
      rx = -Math.cos(h);
      rz = Math.sin(h);
    }
    this.slip = vl;
    this.v = vf;

    // move: centre circle via integrate (also does ground following), then the two axle circles
    const res = p.integrate(dt, { gravity: 22, stepUp: 0.38, snapDown: Math.min(0.9, 0.35 + vs * 0.03), radius: 0.85, height: 1.7 });
    let impact = res.hit ? res.impact : 0;
    let nx = res.nx;
    let nz = res.nz;
    for (let s = -1; s <= 1; s += 2) {
      const ox = p.pos.x + fx * AXLE * s;
      const oz = p.pos.z + fz * AXLE * s;
      _tmp.set(ox, p.pos.y, oz);
      const hit = col.resolveCircle(_tmp, AXLE_R, 1.6, p.onGround ? 0.38 : 0.15, true);
      if (!hit.hit) continue;
      const dx = _tmp.x - ox;
      const dz = _tmp.z - oz;
      p.pos.x += dx * 0.7;
      p.pos.z += dz * 0.7;
      // rotate the body about its centre so the touching end moves out of the wall
      p.heading += (((dx * Math.cos(h) - dz * Math.sin(h)) * s) / AXLE) * 0.5;
      const vn = p.vel.x * hit.nx + p.vel.z * hit.nz;
      if (vn < 0) {
        p.vel.x -= vn * hit.nx;
        p.vel.z -= vn * hit.nz;
        if (-vn > impact) {
          impact = -vn;
          nx = hit.nx;
          nz = hit.nz;
        }
      }
    }
    if (impact > 2) this.bump(impact, nx, nz);

    if (res.landed) {
      this.susV -= res.landSpeed * 0.12;
      if (res.landSpeed > 6) {
        bus.emit('sfx', { name: 'thud', volume: clamp(res.landSpeed / 14, 0.3, 1) });
        this.world.cameraRig?.addShake(Math.min(0.6, res.landSpeed * 0.04));
      }
    }

    this.animate(dt, throttle, handbrake, stalled, overdrive);
    this.updateHorn();
  }

  /** Solid hit on a wall / tree / car: bounce back, shake, lose speed; a huge one pops the hood. */
  bump(impact, nx, nz) {
    const p = this.player;
    p.vel.x += nx * impact * 0.3;
    p.vel.z += nz * impact * 0.3;
    const keep = clamp(1 - impact * 0.03, 0.4, 1);
    p.vel.x *= keep;
    p.vel.z *= keep;
    this.yawRate *= -0.3;
    this.world.cameraRig?.addShake(Math.min(1, impact / 14));
    bus.emit('sfx', { name: 'crashMetal', volume: clamp(impact / 12, 0.3, 1), x: p.pos.x, z: p.pos.z });
    this.susV += impact * 0.04;
    if (impact > 12 && this.hoodT <= 0) {
      this.hoodT = 4;
      this.stall = 2.2;
      bus.emit('sfx', { name: 'crash', volume: 1 });
    }
  }

  onDynamicHit(hit, impact) {
    const o = hit.obj;
    if (!isRoadVehicle(o.kind) || impact < 1.5) return;
    // push both apart (the traffic system owns the other car; this is a nudge)
    o.x -= hit.nx * 0.25;
    o.z -= hit.nz * 0.25;
    this.trafficCrash(o.kind, impact);
    const p = this.player;
    p.vel.x *= 0.5;
    p.vel.z *= 0.5;
    this.bump(impact, hit.nx, hit.nz);
  }

  animate(dt, throttle, handbrake, stalled, overdrive) {
    const p = this.player;
    const m = this.model;
    const h = p.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const rx = -Math.cos(h);
    const rz = Math.sin(h);
    const vf = this.v;
    const vs = Math.abs(vf);
    const col = this.world.collision;

    // ground attitude from the four contact patches (works on bridge decks too)
    if (p.onGround) {
      const ht = WRECK_DIM.track * 0.5;
      const yl = col.groundAt(p.pos.x - rx * ht, p.pos.z - rz * ht, p.pos.y, 0.9);
      const yr = col.groundAt(p.pos.x + rx * ht, p.pos.z + rz * ht, p.pos.y, 0.9);
      const roll = Math.atan(clamp((yl - yr) / WRECK_DIM.track, -0.4, 0.4));
      p.tilt.rotation.z = damp(p.tilt.rotation.z, roll, 10, dt);
      p.tilt.rotation.x = damp(p.tilt.rotation.x, -Math.atan(this.slope), 10, dt);
    }

    // suspension: spring-damper, kicked by landings and rough ground
    if (this.offroad && p.onGround && vs > 2) this.susV += (Math.random() - 0.5) * vs * 0.045;
    this.susV += (-140 * this.susY - 11 * this.susV) * dt;
    this.susY = clamp(this.susY + this.susV * dt, -0.12, 0.1);
    this.aLong = damp(this.aLong, (vf - this.prevVf) / Math.max(dt, 1e-4), 6, dt);
    this.prevVf = vf;
    const aLat = vf * this.yawRate;
    const bodyRoll = clamp(-aLat * 0.009, -0.08, 0.08);
    const bodyPitch = clamp(-this.aLong * 0.007, -0.05, 0.06);
    m.body.rotation.set(bodyPitch, 0, bodyRoll);
    m.body.position.y = this.susY;
    const c = p.character;
    c.group.rotation.set(bodyPitch, 0, bodyRoll);
    c.group.position.y = m.rider.y + this.susY;

    // wheels: rear ones lock under the handbrake
    const spin = (vf * dt) / WRECK_DIM.R;
    m.wheels[0].mesh.rotation.x += spin;
    m.wheels[1].mesh.rotation.x += spin;
    if (!handbrake) {
      m.wheels[2].mesh.rotation.x += spin;
      m.wheels[3].mesh.rotation.x += spin;
    }
    m.knuckles[0].rotation.y = -this.steer;
    m.knuckles[1].rotation.y = -this.steer;
    this.pose.steer = clamp(this.steer / 0.5, -1, 1);
    c.setAnim('drive', this.pose);

    // hood popped after a big crash: steam for a few seconds, then it drops shut
    if (this.hoodT > 0) {
      this.hoodT -= dt;
      this.hoodA = damp(this.hoodA, -0.95 + Math.sin(this.world.time.elapsed * 14) * 0.05, 14, dt);
      this.puffT -= dt;
      if (this.puffT <= 0) {
        this.puffT = 0.05;
        const s = m.steam;
        this.puffs.emit(p.pos.x + fx * s.z, p.pos.y + s.y, p.pos.z + fz * s.z, (Math.random() - 0.5) * 1.2, 2.2, (Math.random() - 0.5) * 1.2, 0.35, 1.3, '#f2f4f6');
      }
    } else {
      this.hoodA = damp(this.hoodA, 0, 9, dt);
      // exhaust puffs under acceleration
      this.puffT -= dt;
      if (throttle > 0 && !stalled && vs < 20 && this.puffT <= 0) {
        this.puffT = 0.07 + vs * 0.008;
        const e = m.exhaust;
        const x = p.pos.x - rx * e.x + fx * e.z;
        const z = p.pos.z - rz * e.x + fz * e.z;
        this.puffs.emit(x, p.pos.y + e.y, z, p.vel.x * 0.3 - fx * 1.2, 0.5, p.vel.z * 0.3 - fz * 1.2, 0.12 + throttle * 0.07, 0.9, '#8f8f8f');
      }
    }
    m.hood.rotation.x = this.hoodA;
    this.puffs.update(dt);

    // tyre squeal while sliding
    this.skidT -= dt;
    if (Math.abs(this.slip) > 3 && vs > 4 && p.onGround && this.skidT <= 0) {
      this.skidT = 0.45;
      bus.emit('sfx', { name: 'skid', volume: clamp(Math.abs(this.slip) / 10, 0.3, 0.9) });
    }

    // engine note through a 4-speed box
    let g = 1;
    while (g < GEARS.length - 1 && vs > GEARS[g]) g++;
    const inGear = clamp((vs - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1]), 0, 1);
    const rpmT = stalled ? 0 : vs < 0.5 && throttle === 0 ? 0.22 : 0.3 + inGear * 0.7 * (overdrive ? 0.9 : 1);
    this.rpm = damp(this.rpm, rpmT + throttle * 0.08, 8, dt);
    this.sound(stalled ? 0 : 0.25 + throttle * 0.35, 0.5 + this.rpm * 1.1);

    // lamps + headlight pool at night
    const night = this.world.sky?.night ?? 0;
    m.lampMat.emissiveIntensity = 0.25 + night * 2.2;
    m.glow.visible = night > 0.4;
    if (m.glow.visible) m.glow.material.opacity = ((night - 0.4) / 0.6) * 0.55;

    this.hudInfo(this.rpm, stalled ? 'Stalled!' : overdrive ? 'Overdrive' : 'RPM', dt);
  }
}
