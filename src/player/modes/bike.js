import { input } from '../../core/input.js';
import { clamp } from '../../core/math.js';
import { TwoWheelerMode } from '../vehicles/twowheeler.js';
import { buildBike } from '../vehicles/models.js';

const WHEEL_R = 0.34;
const GEAR = 2.9; // wheel turns per crank turn

/**
 * Bicycle: a momentum machine. Pedal power is constant-power style (strong off the line, tapering
 * to an ~16.5 m/s cruise: game legs), Shift = out-of-the-saddle sprint to ~23 m/s on stamina. Very
 * low rolling resistance, so it coasts a long way and runs 30 m/s down a real hill.
 */
export class BikeMode extends TwoWheelerMode {
  constructor(player, world) {
    super(player, world);
    this.name = 'bike';
    this.label = 'Bike';
    this.icon = '🚲';
    this.key = 'Digit3';
    this.camera = { dist: 5.6, height: 1.8, fov: 63, pitch: 0.22, fovSpeed: 0.65, maxFov: 88, vehicle: true, eye: { y: 1.6, z: 0.15 } };
    this.topSpeed = 23;
    this.radius = 0.36;
    this.bodyHalfWidth = 0.3;
    this.bodyHalfLength = 0.85;
    Object.assign(this.P, {
      wheelbase: 1.04,
      steerMax: 0.6,
      aLat: 17,
      minYaw: 0.9,
      slew: 8,
      slewBack: 11,
      crr: 0.006,
      drag: 0.0025, // CdA ≈ 0.36 m², 85 kg
      brake: 5.5,
      reverse: 1.0,
      hop: 5.6, // clears a kerb / low wall
      stepUp: 0.3,
      crashImpact: 5.3,
      landCrash: 14,
      leanScale: 1,
      vMax: 32,
    });
    this.loopName = 'chain';
    this.hornSound = 'bell';
    this.parkLean = 0.14;
    this.hintText = '<b>W</b> pedal · <b>S</b> brake · <b>A/D</b> steer · <b>Shift</b> sprint · <b>Space</b> bunny hop · <b>H</b> bell · <b>E</b> get off';
    this.stamina = 1;
    this.sprinting = false;
    this.pose = { lean: 0, cadence: 0, stand: 0 };
  }

  buildModel() {
    return buildBike();
  }

  energy(dt, throttle) {
    const on = input.sprint && throttle > 0 && this.stamina > 0.02;
    this.sprinting = on;
    if (on) this.stamina -= dt / 10;
    else this.stamina += throttle > 0 ? dt / 14 : dt / 8;
    this.stamina = clamp(this.stamina, 0, 1);
    return on;
  }

  drive(v, throttle, sprint) {
    const aMax = sprint ? 6 : 4;
    const power = sprint ? 40 : 18; // W/kg
    const cruise = sprint ? 25 : 17.8; // legs spin out above this
    return Math.min(aMax, power / Math.max(v, 1)) * throttle * clamp((cruise - v) / 1.6, 0, 1);
  }

  dragFactor() {
    return this.sprinting ? 0.88 : 1;
  }

  animate(dt, vs, sprint) {
    const p = this.player;
    const pose = this.pose;
    const pedalling = this.throttle > 0 && p.onGround && this.v > -0.2 && this.v < (sprint ? 25 : 17.8);
    pose.cadence = pedalling ? Math.max(4, vs / WHEEL_R / GEAR) : 0;
    pose.stand = sprint || !p.onGround ? 1 : 0;
    p.character.setAnim('bike', pose);
    p.character.speed = vs;
    this.model.crank.rotation.x = p.character.phase;
    // freewheel ticking while coasting, quieter while pedalling
    this.sound(clamp(vs / 4, 0, 1) * (pedalling ? 0.12 : 0.28), 0.4 + vs / 9);
    this.hudInfo(this.stamina, sprint ? 'Sprint' : 'Stamina', dt);
  }
}
