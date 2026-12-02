import { bus } from '../../core/events.js';
import { clamp, damp } from '../../core/math.js';
import { CarBase, CAR_SPECS } from '../vehicles/carbase.js';
import { buildWreck, WRECK_DIM } from '../vehicles/models.js';
import { Puffs } from '../vehicles/fx.js';

/**
 * The Ramblin' Wreck (1930 Ford Model A Sport Coupe). Driving physics live in CarBase; this adds
 * the Wreck's own model: spoked wheels, steering knuckles, a hood that pops after a big crash,
 * exhaust / steam puffs and lamps.
 */
export class WreckMode extends CarBase {
  constructor(player, world) {
    super(player, world);
    this.name = 'wreck';
    this.label = 'Wreck';
    this.icon = '🚗';
    this.key = 'Digit4';
    this.camera = { dist: 8.2, height: 2.3, fov: 62, pitch: 0.2, fovSpeed: 0.42, maxFov: 86, vehicle: true, eye: { x: 0.33, y: 1.32, z: -0.3 } };
    this.topSpeed = 46;
    this.hintText = '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer · <b>Shift</b> overdrive · <b>Space</b> handbrake · <b>H</b> ahooga! · <b>E</b> get out';
    this.setSpec(CAR_SPECS.wreck);
    this.hoodT = 0;
    this.hoodA = 0;
    this.puffT = 0;
    this.puffs = null;
    this.pose = { steer: 0 };
  }

  buildModel() {
    if (!this.puffs) this.puffs = new Puffs(this.world.scene, 48);
    return buildWreck();
  }

  enter(prev, opts) {
    super.enter(prev, opts);
    this.hoodT = 0;
    this.hoodA = 0;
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

  /** A huge hit also pops the hood and stalls the engine for a moment. */
  bump(impact, nx, nz) {
    super.bump(impact, nx, nz);
    if (impact > 12 && this.hoodT <= 0) {
      this.hoodT = 4;
      this.stall = 2.2;
      bus.emit('sfx', { name: 'crash', volume: 1 });
    }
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

    this.bodyLean();
    m.body.rotation.set(this.pitchLean, 0, this.lean);
    m.body.position.y = this.susY;
    const c = p.character;
    c.group.rotation.set(this.pitchLean, 0, this.lean);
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
      if (throttle > 0 && !stalled && vs < 25 && this.puffT <= 0) {
        this.puffT = 0.07 + vs * 0.008;
        const e = m.exhaust;
        const x = p.pos.x - rx * e.x + fx * e.z;
        const z = p.pos.z - rz * e.x + fz * e.z;
        this.puffs.emit(x, p.pos.y + e.y, z, p.vel.x * 0.3 - fx * 1.2, 0.5, p.vel.z * 0.3 - fz * 1.2, 0.12 + throttle * 0.07, 0.9, '#8f8f8f');
      }
    }
    m.hood.rotation.x = this.hoodA;
    this.puffs.update(dt);

    // lamps + headlight pool at night
    const night = this.world.sky?.night ?? 0;
    m.lampMat.emissiveIntensity = 0.25 + night * 2.2;
    m.glow.visible = night > 0.4;
    if (m.glow.visible) m.glow.material.opacity = ((night - 0.4) / 0.6) * 0.55;

    this.hudInfo(this.rpm, stalled ? 'Stalled!' : overdrive ? 'Overdrive' : 'RPM', dt);
  }
}
