import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp, damp } from '../../core/math.js';
import { VehicleMode, G, isRoadVehicle, yawLimit } from './vehicle.js';

/**
 * Physics shared by the scooter and the bike.
 *
 * Longitudinal: a = drive(v) - brake - Crr·g - k·v|v| - g·sin(grade)   (per unit mass)
 * Lateral (arcade): yaw rate = share of yawLimit() — the kinematic bicycle model at walking pace,
 * then a generous lateral-acceleration budget so a path corner can be made at cruising speed.
 * The rider leans into turns by atan(a_lat / g).
 *
 * Subclasses set `this.P` (tuning) and implement drive(), energy(), animate().
 */
export class TwoWheelerMode extends VehicleMode {
  constructor(player, world) {
    super(player, world);
    this.P = {
      wheelbase: 1,
      steerMax: 0.6, // rad: bar angle at walking pace (sets the tightest circle)
      aLat: 16, // lateral acceleration the steering may ask for once rolling (m/s², arcade)
      minYaw: 0.9, // rad/s always available at full lock, however fast
      slew: 9, // full locks per second toward lock / back to centre
      slewBack: 12,
      crr: 0.01, // rolling resistance coefficient
      drag: 0.003, // ½ρCdA/m (1/m)
      brake: 6,
      reverse: 1.2, // walk-it-backwards speed
      hop: 4.5,
      stepUp: 0.28,
      crashImpact: 5, // m/s into a wall that throws the rider
      landCrash: 13.5,
      leanScale: 1,
      vMax: 17, // hard cap (extra drag above it)
      airYaw: 1.2,
    };
    this.radius = 0.36;
    this.bodyHalfWidth = 0.3;
    this.bodyHalfLength = 0.6;
    this.lean = 0;
    this.aLat = 0;
    this.throttle = 0;
    this.braking = 0;
    this.skidded = false;
    this.squash = 0;
    this.pose = { lean: 0 };
    this.runOverKeep = 0.8; // light vehicle: a pedestrian costs real speed, but no wall
  }

  enter(prev, opts) {
    super.enter(prev, opts);
    this.lean = 0;
    this.aLat = 0;
    this.squash = 0;
  }

  /** Propulsive acceleration (m/s²) for the current speed / throttle. */
  drive() {
    return 0;
  }

  /** Battery / stamina bookkeeping. Returns true if the boost is active this frame. */
  energy() {
    return false;
  }

  /** Extra drag factor (e.g. tucked sprint) — 1 = normal. */
  dragFactor() {
    return 1;
  }

  /** Handlebar wobble hook (rad of extra bar angle; the scooter overrides). */
  wobble() {
    return 0;
  }
  /** Returns true if the rider lost it (subclass applies the knockdown). */
  checkLoss() {
    return false;
  }

  animate() {}

  update(dt) {
    const p = this.player;
    const P = this.P;
    this.updatePop(dt);
    let fx = Math.sin(p.heading);
    let fz = Math.cos(p.heading);
    const ay = input.axisY;
    const throttle = ay > 0 ? ay : 0;
    const brake = ay < 0 ? -ay : 0;
    const steerIn = input.axisX;
    this.throttle = throttle;
    this.braking = 0;

    if (p.onGround) {
      // collisions / bumps feed back into the scalar speed
      this.v = p.vel.x * fx + p.vel.z * fz;
      this.slope = damp(this.slope, this.groundSlope(fx, fz, P.wheelbase * 0.5 + 0.25), 10, dt);
    }
    const boost = this.energy(dt, throttle, brake);
    let v = this.v;
    const vs = Math.abs(v);

    if (p.onGround) {
      let a = 0;
      if (throttle > 0 && v > -0.3) a += this.drive(Math.max(v, 0), throttle, boost);
      if (brake > 0) {
        if (v > 0.4) {
          a -= P.brake * brake;
          this.braking = brake;
        } else {
          a += (-P.reverse * brake - v) * 3; // walk it backwards
        }
      }
      const grade = this.slope / Math.sqrt(1 + this.slope * this.slope);
      a -= G * grade;
      a -= P.drag * this.dragFactor() * v * vs;
      if (vs > P.vMax) a -= (vs - P.vMax) * 4 * Math.sign(v);
      const before = v;
      v += a * dt;
      // rolling resistance never reverses the motion
      const fr = P.crr * G * dt;
      v = Math.abs(v) <= fr ? 0 : v - Math.sign(v) * fr;
      if (this.braking && before > 0 && v < 0) v = 0;
      // stopped with nothing pressed: foot down
      if (throttle === 0 && brake === 0 && Math.abs(v) < 0.6 && Math.abs(grade) < 0.12) v = damp(v, 0, 5, dt);
      // skid chirp on a hard stop
      if (this.braking > 0.8 && vs > 6) {
        if (!this.skidded) bus.emit('sfx', { name: 'skid', volume: clamp(vs / 14, 0.3, 0.9) });
        this.skidded = true;
      } else if (!this.braking) this.skidded = false;
    } else {
      v -= P.drag * v * vs * dt;
    }
    this.v = v;

    // steering: the keys ask for a share of the yaw rate available at this speed (bicycle model at
    // walking pace, an arcade lean budget once rolling); wobble / knocks shake the bars on top
    const amt = this.slewSteer(steerIn, dt, P.slew, P.slewBack);
    const yMax = yawLimit(vs, P.wheelbase, P.steerMax, P.aLat, P.minYaw);
    this.steer = amt * Math.min(P.steerMax, Math.atan((yMax * P.wheelbase) / Math.max(vs, 0.01)));
    let yawRate;
    // running someone over shakes the bars for a moment
    this.jolt = Math.max(0, this.jolt - dt * 1.6);
    const knock = this.jolt * 0.07 * Math.sin(this.world.time.elapsed * 19);
    if (p.onGround) yawRate = amt * yMax * Math.sign(v) + (v * Math.tan(this.wobble(vs) + knock)) / P.wheelbase;
    else yawRate = steerIn * P.airYaw;
    p.heading -= yawRate * dt;
    this.aLat = p.onGround ? v * yawRate : this.aLat * 0.9;
    fx = Math.sin(p.heading);
    fz = Math.cos(p.heading);

    if (p.onGround) {
      p.vel.x = fx * v;
      p.vel.z = fz * v;
      if (input.pressed('Space')) {
        p.vel.y = P.hop;
        p.onGround = false;
        bus.emit('sfx', { name: 'jump', volume: 0.6 });
      }
    }

    if (this.checkLoss(dt, vs)) return;

    const res = p.integrate(dt, { gravity: 24, stepUp: P.stepUp, snapDown: 0.3 + vs * 0.04 });
    if (res.hit && res.impact > 0.5) {
      const cause = res.circle ? res.circle.kind || 'tree' : 'wall';
      if (res.impact > P.crashImpact) {
        this.throwRider(cause, res.impact, fx, fz);
        return;
      }
      // a glancing knock: bounce off and scrub speed
      p.vel.x += res.nx * res.impact * 0.35;
      p.vel.z += res.nz * res.impact * 0.35;
      if (res.impact > 1.5) {
        bus.emit('sfx', { name: 'thud', volume: clamp(res.impact / P.crashImpact, 0.2, 0.8) });
        this.world.cameraRig?.addShake(res.impact * 0.05);
      }
    }
    if (res.landed) {
      if (res.landSpeed > P.landCrash) {
        this.throwRider('landing', res.landSpeed, fx, fz);
        return;
      }
      if (res.landSpeed > 3) {
        this.squash = Math.min(0.12, res.landSpeed * 0.012);
        bus.emit('sfx', { name: 'land', volume: clamp(res.landSpeed / 12, 0.2, 0.9) });
      }
    }

    // visuals: lean into the turn, pitch with the ground, wheels, steering
    const leanT = p.onGround ? Math.atan(this.aLat / G) * P.leanScale : this.lean;
    this.lean = damp(this.lean, clamp(leanT, -0.75, 0.75), 9, dt);
    p.tilt.rotation.z = this.lean;
    const pitchT = p.onGround ? -Math.atan(this.slope) : -Math.atan2(p.vel.y, Math.max(3, vs)) * 0.4;
    p.tilt.rotation.x = damp(p.tilt.rotation.x, pitchT, 10, dt);
    this.squash = damp(this.squash, 0, 10, dt);
    p.tilt.position.y = -this.squash;
    const m = this.model;
    for (let i = 0; i < m.wheels.length; i++) m.wheels[i].mesh.rotation.x += (v * dt) / m.wheels[i].r;
    m.steer.rotation.y = -clamp(this.steer * 1.6 + (this.wobble(vs) + knock) * 3, -0.7, 0.7);
    this.pose.lean = this.lean;
    this.animate(dt, vs, boost);
    this.updateHorn();
  }

  /** Over the handlebars: throw the rider forward and up, leave the vehicle lying here. */
  throwRider(cause, impact, fx, fz) {
    const sp = Math.max(Math.abs(this.v), impact);
    this.crashed = true;
    this.player.knockdown({ x: fx * sp * 0.75, y: 2.8 + sp * 0.33, z: fz * sp * 0.75 }, { cause, impact });
  }

  onDynamicHit(hit, impact) {
    const o = hit.obj;
    const k = o.kind;
    if (k === 'ped' || k === 'player') return;
    const heavy = isRoadVehicle(k);
    if (heavy && impact > 1.5) this.trafficCrash(k, impact);
    if (impact > (heavy ? 2.5 : this.P.crashImpact * 0.8)) {
      const fx = Math.sin(this.player.heading);
      const fz = Math.cos(this.player.heading);
      const fwd = this.v * 0.3;
      this.crashed = true;
      this.player.knockdown(
        { x: o.vx * 0.8 + hit.nx * (2 + impact * 0.35) + fx * fwd, y: 3 + impact * 0.3, z: o.vz * 0.8 + hit.nz * (2 + impact * 0.35) + fz * fwd },
        { cause: k, impact },
      );
    }
  }
}
