import { input } from '../../core/input.js';
import { clamp, damp, dampAngle } from '../../core/math.js';
import { bus } from '../../core/events.js';
import { Mode, cameraMoveDir } from '../player.js';

const _dir = { x: 0, z: 0 };

/** On foot: camera-relative movement, sprint, jump. */
export class WalkMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'walk';
    this.label = 'Walk';
    this.icon = '🚶';
    this.key = 'Digit1';
    this.indoor = true; // walks through open doors into interiors
    this.camera = { dist: 5.6, height: 1.75, fov: 62, pitch: 0.24, fovSpeed: 0.45, maxFov: 76 };
    this.walkSpeed = 6.6;
    this.sprintSpeed = 15;
    this.topSpeed = this.sprintSpeed;
    this.jumpSpeed = 7.6;
    this.coyote = 0;
    this.stamina = 1;
  }

  enter() {
    this.player.character.setOutfit('student');
    this.player.character.blend = 14;
  }

  update(dt) {
    const p = this.player;
    const c = p.character;
    const mag = cameraMoveDir(this.world, _dir);
    const wantSprint = input.sprint && mag > 0.1 && this.stamina > 0.02;
    const target = (wantSprint ? this.sprintSpeed : this.walkSpeed) * mag;
    // sprint stamina: ~14 s of flat-out sprinting, recovers when not sprinting
    this.stamina = clamp(this.stamina + (wantSprint ? -dt / 14 : dt / 6), 0, 1);

    const accel = p.onGround ? (mag > 0.05 ? (wantSprint ? 34 : 40) : 44) : 9;
    const tvx = _dir.x * target;
    const tvz = _dir.z * target;
    const dvx = tvx - p.vel.x;
    const dvz = tvz - p.vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-4) {
      const step = Math.min(dv, accel * dt);
      p.vel.x += (dvx / dv) * step;
      p.vel.z += (dvz / dv) * step;
    }
    if (mag > 0.05) p.heading = dampAngle(p.heading, Math.atan2(_dir.x, _dir.z), 12, dt);

    this.coyote = p.onGround ? 0.12 : this.coyote - dt;
    // in a pickup game Space is the swing / kick (src/game/pickup.js), not a jump
    if (input.pressed('Space') && this.coyote > 0 && !p.world.pickup?.venue) {
      p.vel.y = this.jumpSpeed;
      p.onGround = false;
      this.coyote = 0;
      bus.emit('sfx', { name: 'jump' });
    }

    const res = p.integrate(dt, { gravity: 23 });
    if (res.landed && res.landSpeed > 16) {
      // a long fall hurts
      p.knockdown({ x: p.vel.x * 0.4, y: 2.5, z: p.vel.z * 0.4 }, { cause: 'fall', impact: res.landSpeed });
      return;
    }
    if (res.landed && res.landSpeed > 5) bus.emit('sfx', { name: 'land', volume: clamp(res.landSpeed / 14, 0.2, 1) });

    const sp = Math.hypot(p.vel.x, p.vel.z);
    c.speed = sp;
    if (!p.onGround) c.setAnim(p.vel.y > 0 ? 'jump' : 'fall');
    else c.setAnim(sp > 0.4 ? 'walk' : 'idle');
    p.tilt.rotation.x = damp(p.tilt.rotation.x, 0, 10, dt);
  }

  hud() {
    return this.stamina < 0.995 ? { gauge: this.stamina, gaugeLabel: 'Stamina' } : null;
  }
}
