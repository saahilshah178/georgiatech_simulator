import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp, damp } from '../../core/math.js';
import { VehicleMode, G, isRoadVehicle, yawLimit } from './vehicle.js';
import { isSolidForCars, resolveThin } from './street.js';

const GEARS = [0, 9, 18, 28, 52];
const _tmp = new THREE.Vector3();
const _thin = { hit: false, nx: 0, nz: 0, circle: null, smashed: null };

/**
 * Car tuning. accel / boostAccel: peak engine thrust (m/s²); vTop / vBoost: where the torque curve
 * runs out (the real top speed settles a little lower against drag); grip: tyre grip that scrubs
 * sideways sliding (m/s²).
 * Steering (arcade, see update()): lock = full road-wheel angle (rad, sets the low-speed turning
 * circle); aLat = lateral acceleration the steering may ask for at speed (m/s², well above real
 * tyres so a fast car still turns into a campus street); minYaw = yaw rate (rad/s) always available
 * at full lock however fast; slew / slewBack = full locks per second the hands move toward lock /
 * back to centre. dyn = body circle offsets for moving obstacles (default: axles + centre).
 */
const ARCADE = { lock: 0.7, aLat: 20, minYaw: 0.72, slew: 7, slewBack: 11, revAccel: 5.5 };
export const CAR_SPECS = {
  // 1930 Model A, hot-rodded for the game: ~36 m/s, overdrive ~46 m/s
  wreck: { ...ARCADE, wheelbase: 2.63, track: 1.44, axle: 1.25, axleR: 0.95, radius: 0.85, height: 1.7, drag: 0.00087, accel: 7, vTop: 42.5, boostAccel: 9.5, vBoost: 58, brake: 11, reverse: 7, grip: 10, runOverKeep: 0.95, mass: 1100, aLat: 19 },
  sedan: { ...ARCADE, wheelbase: 2.8, track: 1.55, axle: 1.45, axleR: 0.92, radius: 0.92, height: 1.45, drag: 0.0007, accel: 6.8, vTop: 42, boostAccel: 9, vBoost: 56, brake: 12, reverse: 8, grip: 10.5, runOverKeep: 0.96, mass: 1400 },
  suv: { ...ARCADE, wheelbase: 2.9, track: 1.65, axle: 1.5, axleR: 0.98, radius: 0.98, height: 1.8, drag: 0.0008, accel: 6.2, vTop: 39, boostAccel: 8.2, vBoost: 51, brake: 11, reverse: 7, grip: 9, runOverKeep: 0.97, mass: 2000, aLat: 18, minYaw: 0.68 },
  pickup: { ...ARCADE, wheelbase: 3.5, track: 1.7, axle: 1.8, axleR: 1.0, radius: 1.0, height: 1.9, drag: 0.0009, accel: 5.8, vTop: 37, boostAccel: 7.8, vBoost: 48, brake: 10, reverse: 7, grip: 8.5, runOverKeep: 0.97, mass: 2300, aLat: 17, minYaw: 0.65, lock: 0.72 },
  van: { ...ARCADE, wheelbase: 3.3, track: 1.7, axle: 1.65, axleR: 1.0, radius: 1.0, height: 2.15, drag: 0.001, accel: 5.4, vTop: 35, boostAccel: 7.2, vBoost: 45, brake: 10, reverse: 6, grip: 8, runOverKeep: 0.97, mass: 2400, aLat: 16, minYaw: 0.65 },
  police: { ...ARCADE, wheelbase: 2.9, track: 1.6, axle: 1.45, axleR: 0.95, radius: 0.95, height: 1.5, drag: 0.0007, accel: 7.6, vTop: 46, boostAccel: 10, vBoost: 60, brake: 13, reverse: 8, grip: 11.5, runOverKeep: 0.96, mass: 1800, aLat: 22, minYaw: 0.78 },
  // a 12 m Stinger: slow, heavy, a wide but usable turning circle, slower hands on a big wheel
  bus: { wheelbase: 7.4, track: 2.3, axle: 4.3, axleR: 1.3, radius: 1.35, height: 3.2, drag: 0.0012, accel: 2.8, vTop: 21, boostAccel: 3.4, vBoost: 24, brake: 7.5, reverse: 5, revAccel: 2.6, grip: 9, runOverKeep: 0.99, mass: 12000, lock: 0.72, aLat: 8.5, minYaw: 0.32, slew: 3.2, slewBack: 5, pitch: 0.55, dyn: [-4.3, -2.15, 0, 2.15, 4.3] },
};
CAR_SPECS.truck = CAR_SPECS.pickup;
CAR_SPECS.cruiser = CAR_SPECS.police;

/**
 * Four-wheeled driving shared by the Wreck and any car the player takes.
 * Arcade bicycle-model car: the keys set a yaw rate (kinematic at low speed, a generous lateral-g
 * budget at speed), lateral grip removes sideways velocity so the car follows its nose, and the
 * handbrake drops grip for drifts.
 * A centre circle (integrate) plus two axle circles collide with the world so the long body bounces
 * off walls; thin street furniture gives way with a jolt; pedestrians go over the bonnet.
 * Subclasses provide the model and animate(dt, throttle, handbrake, stalled, overdrive).
 */
export class CarBase extends VehicleMode {
  constructor(player, world) {
    super(player, world);
    this.loopName = 'engine';
    this.hornSound = 'horn';
    this.ploughSpeed = 1.5;
    this.yawRate = 0;
    this.grip = 1;
    this.slip = 0;
    this.stall = 0;
    this.offroad = false;
    this.roadT = 0;
    this.susY = 0;
    this.susV = 0;
    this.prevVf = 0;
    this.aLong = 0;
    this.skidT = 0;
    this.rpm = 0.25;
    this.lean = 0;
    this.pitchLean = 0;
    this.setSpec(CAR_SPECS.wreck);
  }

  setSpec(spec) {
    this.spec = spec;
    this.radius = spec.radius;
    this.bodyHalfWidth = spec.track * 0.5 + 0.15;
    this.bodyHalfLength = spec.wheelbase * 0.5 + 0.7;
    this.dynOffsets = spec.dyn || [-spec.axle, 0, spec.axle];
    this.runOverKeep = spec.runOverKeep;
  }

  enter(prev, opts) {
    super.enter(prev, opts);
    this.yawRate = 0;
    this.grip = 1;
    this.stall = 0;
    this.susY = 0;
    this.susV = 0;
    this.prevVf = this.v;
    this.roadT = 0;
  }

  /** Engine thrust (m/s²): a torque curve that fades towards vTop (vBoost with Shift). */
  engine(v, overdrive) {
    const s = this.spec;
    const vE = overdrive ? s.vBoost : s.vTop;
    if (v >= vE) return 0;
    return (overdrive ? s.boostAccel : s.accel) * (1 - Math.pow(v / vE, 1.6));
  }

  update(dt) {
    const p = this.player;
    const S = this.spec;
    const L = S.wheelbase;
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
    this.jolt = Math.max(0, this.jolt - dt * 2);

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
          a -= S.brake * brake;
          braking = true;
        } else if (!stalled && vf > -S.reverse) a -= S.revAccel * brake;
      }
      if (handbrake && Math.abs(vf) > 0.3) {
        a -= 4 * Math.sign(vf);
        braking = true;
      }
      a -= G * grade;
      a -= S.drag * vf * Math.abs(vf);
      const before = vf;
      vf += a * dt;
      const fr = (this.offroad ? 0.07 : 0.015) * G * dt;
      vf = Math.abs(vf) <= fr ? 0 : vf - Math.sign(vf) * fr;
      if (braking && Math.sign(before) !== Math.sign(vf)) vf = 0;
      // in gear with the foot off: creep to a stop rather than roll on gentle grades
      if (throttle === 0 && brake === 0 && Math.abs(vf) < 0.5 && Math.abs(grade) < 0.15) vf = damp(vf, 0, 4, dt);
    }
    const vs = Math.abs(vf);

    // steering: the keys ask for a share of the yaw rate available at this speed (full lock when
    // slow, an arcade lateral-g budget when fast); the car follows within a few hundredths of a
    // second, so it goes where it is pointed. Hands are a touch calmer at motorway speeds.
    const amt = this.slewSteer(steerIn, dt, S.slew * (vs > 25 ? 0.75 : 1), S.slewBack);
    const lim = (this.offroad ? S.aLat * 0.8 : S.aLat) * (handbrake ? 1.4 : 1);
    const yMax = yawLimit(vs, L, S.lock, lim, S.minYaw);
    this.steer = amt * Math.min(S.lock, Math.atan((yMax * L) / Math.max(vs, 0.01)));
    if (p.onGround) {
      let target = amt * yMax * Math.sign(vf);
      if (handbrake && vs > 4) target *= 1.35; // the tail steps out
      this.yawRate = damp(this.yawRate, target, handbrake ? 4 : 20, dt);
      this.grip = damp(this.grip, handbrake ? 0.3 : this.offroad ? 0.8 : 1, handbrake ? 10 : 3.5, dt);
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
      // enough grip for anything the steering asks for, so only the handbrake makes it slide
      const cap = Math.max(S.grip, lim * 1.25, vs * S.minYaw * 1.25) * this.grip;
      const remove = Math.min(Math.abs(vl) * (1 - Math.exp(-20 * this.grip * dt)), cap * dt + 0.02);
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
    const res = p.integrate(dt, { gravity: 22, stepUp: 0.38, snapDown: Math.min(0.9, 0.35 + vs * 0.03), radius: S.radius, height: S.height, circles: isSolidForCars });
    let impact = res.hit ? res.impact : 0;
    let nx = res.nx;
    let nz = res.nz;
    let smashed = res.smashed;
    const now = this.world.time.elapsed;
    for (let s = -1; s <= 1; s += 2) {
      const ox = p.pos.x + fx * S.axle * s;
      const oz = p.pos.z + fz * S.axle * s;
      _tmp.set(ox, p.pos.y, oz);
      const wall = col.resolveCircle(_tmp, S.axleR, S.height, p.onGround ? 0.38 : 0.15, false);
      let hx = wall.hit ? wall.nx : 0;
      let hz = wall.hit ? wall.nz : 0;
      const thin = resolveThin(col, _tmp, S.axleR, isSolidForCars, now, _thin);
      if (thin.smashed) smashed = thin.smashed;
      if (!wall.hit && thin.hit) {
        hx = thin.nx;
        hz = thin.nz;
      }
      if (!wall.hit && !thin.hit) continue;
      const dx = _tmp.x - ox;
      const dz = _tmp.z - oz;
      p.pos.x += dx * 0.7;
      p.pos.z += dz * 0.7;
      // rotate the body about its centre so the touching end moves out of the wall
      p.heading += (((dx * Math.cos(h) - dz * Math.sin(h)) * s) / S.axle) * 0.5;
      const vn = p.vel.x * hx + p.vel.z * hz;
      if (vn < 0) {
        p.vel.x -= vn * hx;
        p.vel.z -= vn * hz;
        if (-vn > impact) {
          impact = -vn;
          nx = hx;
          nz = hz;
        }
      }
    }
    if (impact > 2) this.bump(impact, nx, nz);
    if (smashed && vs > 2) this.smash(smashed, vs);

    if (res.landed) {
      this.susV -= res.landSpeed * 0.12;
      if (res.landSpeed > 6) {
        bus.emit('sfx', { name: 'thud', volume: clamp(res.landSpeed / 14, 0.3, 1) });
        this.world.cameraRig?.addShake(Math.min(0.6, res.landSpeed * 0.04));
      }
    }

    this.attitude(dt);
    this.animate(dt, throttle, handbrake, stalled, overdrive);
    this.engineSound(dt, throttle, stalled, overdrive);
    this.updateHorn();
  }

  /** Solid hit on a wall / tree / car: bounce back, shake, lose speed. */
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
  }

  /** Clipped a light pole / hydrant / bin: it gives way, the car lurches and drives on. */
  smash(circle, speed) {
    const p = this.player;
    const keep = clamp(1 - 0.9 / Math.max(speed, 1), 0.85, 0.97);
    p.vel.x *= keep;
    p.vel.z *= keep;
    this.yawRate += (Math.random() - 0.5) * 0.25;
    this.susV += 0.5;
    this.jolt = 1;
    this.world.cameraRig?.addShake(Math.min(0.45, 0.12 + speed * 0.012));
    bus.emit('sfx', { name: 'crashMetal', volume: clamp(speed / 20, 0.35, 0.9), rate: 1.3, x: circle.x, z: circle.z });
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

  /** Body attitude from the four contact patches (works on bridge decks too) + suspension spring. */
  attitude(dt) {
    const p = this.player;
    const S = this.spec;
    const h = p.heading;
    const rx = -Math.cos(h);
    const rz = Math.sin(h);
    const vs = Math.abs(this.v);
    if (p.onGround) {
      const col = this.world.collision;
      const ht = S.track * 0.5;
      const yl = col.groundAt(p.pos.x - rx * ht, p.pos.z - rz * ht, p.pos.y, 0.9);
      const yr = col.groundAt(p.pos.x + rx * ht, p.pos.z + rz * ht, p.pos.y, 0.9);
      const roll = Math.atan(clamp((yl - yr) / S.track, -0.4, 0.4));
      p.tilt.rotation.z = damp(p.tilt.rotation.z, roll, 10, dt);
      p.tilt.rotation.x = damp(p.tilt.rotation.x, -Math.atan(this.slope), 10, dt);
    }
    if (this.offroad && p.onGround && vs > 2) this.susV += (Math.random() - 0.5) * Math.min(vs, 25) * 0.045;
    this.susV += (-140 * this.susY - 11 * this.susV) * dt;
    this.susY = clamp(this.susY + this.susV * dt, -0.12, 0.1);
    this.aLong = damp(this.aLong, (this.v - this.prevVf) / Math.max(dt, 1e-4), 6, dt);
    this.prevVf = this.v;
    // tyre squeal while sliding
    this.skidT -= dt;
    if (Math.abs(this.slip) > 3 && vs > 4 && p.onGround && this.skidT <= 0) {
      this.skidT = 0.45;
      bus.emit('sfx', { name: 'skid', volume: clamp(Math.abs(this.slip) / 10, 0.3, 0.9) });
    }
  }

  /** Body roll / pitch from the cornering and braking forces (rad), for the subclass's model. */
  bodyLean() {
    const aLat = this.v * this.yawRate;
    this.lean = clamp(-aLat * 0.008, -0.08, 0.08);
    this.pitchLean = clamp(-this.aLong * 0.006, -0.05, 0.06);
  }

  /** Engine note through a 4-speed box. */
  engineSound(dt, throttle, stalled, overdrive) {
    const vs = Math.abs(this.v);
    let g = 1;
    while (g < GEARS.length - 1 && vs > GEARS[g]) g++;
    const inGear = clamp((vs - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1]), 0, 1);
    const rpmT = stalled ? 0 : vs < 0.5 && throttle === 0 ? 0.22 : 0.3 + inGear * 0.7 * (overdrive ? 0.9 : 1);
    this.rpm = damp(this.rpm, rpmT + throttle * 0.08, 8, dt);
    this.sound(stalled ? 0 : 0.25 + throttle * 0.35, (0.5 + this.rpm * 1.1) * (this.spec.pitch || 1));
  }
}
