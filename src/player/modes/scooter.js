import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp } from '../../core/math.js';
import { TwoWheelerMode } from '../vehicles/twowheeler.js';
import { buildScooter } from '../vehicles/models.js';

const WOBBLE_SPEED = 21.5; // m/s: above this the bars start to shake
const HEAT_BUDGET = 60; // J/kg of above-continuous motor work before full derating
const CONT_POWER = 11; // W/kg the controller can sustain

/**
 * Campus rental e-scooter (game-tuned, quicker than the real thing): punchy hub motor governed at
 * ~12.9 m/s, Shift = turbo to ~19.5 m/s off the battery, regen on braking / downhill. Downhill it
 * can run away past ~21.5 m/s, where the bars wobble and a hard turn means a low-side.
 */
export class ScooterMode extends TwoWheelerMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'scooter';
    this.label = 'Scooter';
    this.icon = '🛴';
    this.key = 'Digit2';
    this.camera = { dist: 5.2, height: 1.7, fov: 63, pitch: 0.22, fovSpeed: 0.75, maxFov: 86, vehicle: true, eye: { y: 1.78, z: 0.05 } };
    this.topSpeed = 19.5;
    this.radius = 0.34;
    this.bodyHalfWidth = 0.28;
    this.bodyHalfLength = 0.55;
    Object.assign(this.P, {
      wheelbase: 0.86,
      steerMax: 0.6,
      aLat: 17,
      minYaw: 1.0,
      slew: 9,
      slewBack: 12,
      lowSide: 12.5, // m/s² of cornering that washes the wheels out above wobble speed
      crr: 0.018,
      drag: 0.0032, // standing rider: CdA ≈ 0.55 m², 90 kg
      brake: 6.5,
      reverse: 1.2,
      hop: 4.6,
      stepUp: 0.26,
      crashImpact: 4.8,
      landCrash: 13,
      leanScale: 0.85,
      vMax: 25,
    });
    this.loopName = 'scooter';
    this.hornSound = 'beep';
    this.parkLean = 0.12;
    this.hintText = '<b>W</b> go · <b>S</b> brake · <b>A/D</b> steer · <b>Shift</b> turbo · <b>Space</b> hop · <b>H</b> beep · <b>E</b> get off';
    this.battery = 1;
    this.boosting = false;
    this.kickT = 0;
    this.risk = 0;
    this.heat = 0;
    this.pose = { lean: 0, kick: 0, tuck: 0 };
  }

  buildModel() {
    return buildScooter();
  }

  enter(prev, opts) {
    super.enter(prev, opts);
    this.risk = 0;
    this.kickT = 0;
  }

  energy(dt, throttle, brake) {
    const want = input.sprint && throttle > 0 && this.player.onGround;
    const on = want && this.battery > 0.02;
    if (on && !this.boosting) bus.emit('sfx', { name: 'boost', volume: 0.7 });
    this.boosting = on;
    if (on) this.battery -= dt / 9;
    else {
      let charge = dt / 14;
      // regenerative braking and downhill coasting
      if (brake > 0 && this.v > 1) charge += brake * this.v * 0.006 * dt;
      if (this.slope < -0.03 && this.v > 4) charge += -this.slope * 0.4 * dt;
      this.battery += charge;
    }
    this.battery = clamp(this.battery, 0, 1);
    this.heat = Math.max(0, this.heat - dt * (throttle === 0 ? 0.2 : 0.03));
    return on;
  }

  drive(v, throttle, boost) {
    // hub motor: torque falls linearly with speed (back-EMF), capped by the controller current.
    // Climbing therefore settles below the governor, and on a long climb the controller heats
    // up and derates further.
    const aMax = boost ? 7.5 : 6;
    const stall = boost ? 14 : 11; // m/s² torque intercept
    const noLoad = boost ? 24 : 14.2; // m/s
    const limit = boost ? 19.6 : 12.9; // speed governor
    if (v >= limit) return 0;
    const derate = 1 - 0.5 * clamp((this.heat - 0.4) / 0.6, 0, 1);
    const a = Math.min(aMax, stall * (1 - v / noLoad)) * derate * throttle * clamp((limit - v) / 0.5, 0, 1);
    const used = a * Math.max(v, 0.5); // W/kg
    this.heat = clamp(this.heat + ((used - CONT_POWER) * this.world.time.dt) / HEAT_BUDGET, 0, 1);
    return Math.max(0, a);
  }

  wobble(vs) {
    if (vs < WOBBLE_SPEED) return 0;
    const t = this.world.time.elapsed;
    return Math.sin(t * 9.3) * Math.min(0.05, (vs - WOBBLE_SPEED) * 0.012) * (1 + 0.4 * Math.sin(t * 2.1));
  }

  checkLoss(dt, vs) {
    const p = this.player;
    // only a runaway downhill scooter thrown hard into a turn for a while loses it
    if (vs > WOBBLE_SPEED - 0.5 && p.onGround && Math.abs(this.aLat) > this.P.lowSide) this.risk += dt;
    else this.risk = Math.max(0, this.risk - dt * 2);
    if (this.risk < 0.45) return false;
    // low-side: the wheels wash out and the rider slides out of the turn
    const out = this.aLat > 0 ? 1 : -1;
    const rx = -Math.cos(p.heading);
    const rz = Math.sin(p.heading);
    this.crashed = true;
    p.knockdown({ x: p.vel.x * 0.8 - rx * out * 2.5, y: 2, z: p.vel.z * 0.8 - rz * out * 2.5 }, { cause: 'lowside', impact: vs });
    return true;
  }

  animate(dt, vs, boost) {
    const p = this.player;
    // a couple of kicks to get going from a standstill
    if (this.throttle > 0 && vs < 1.5) this.kickT = Math.max(this.kickT, 0.8);
    this.kickT = Math.max(0, this.kickT - dt);
    const pose = this.pose;
    pose.kick = this.kickT > 0 ? Math.max(0, Math.sin((0.8 - this.kickT) * Math.PI * 2.5)) : 0;
    pose.tuck = boost ? 1 : 0;
    p.character.setAnim('scooter', pose);
    p.character.speed = vs;
    this.sound(this.throttle > 0 ? 0.25 + 0.35 * clamp(vs / 6, 0, 1) : 0.1 * clamp(vs / 5, 0, 1), 0.6 + vs / 10 + (boost ? 0.2 : 0));
    this.hudInfo(this.battery, boost ? 'Turbo' : 'Battery', dt);
  }
}
