import { bus } from '../../core/events.js';
import { damp } from '../../core/math.js';
import { Mode } from '../player.js';

/**
 * Knocked down: the player flies off, tumbles, slides to a stop, lies there, then gets back up.
 * Entered through player.knockdown(impulse, info). Returns to walking when done.
 */
export class TumbleMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'tumble';
    this.label = 'Ouch';
    this.selectable = false;
    this.camera = { dist: 7.5, height: 1.2, fov: 66, follow: 0, pitch: 0.4, fovSpeed: 0.2 };
    this.t = 0;
    this.rest = 0;
    this.spin = 0;
    this.angle = 0;
  }

  enter(prev, opts = {}) {
    const p = this.player;
    const imp = opts.impulse || { x: 0, y: 3, z: 0 };
    p.locked = true;
    p.vel.set(imp.x, Math.max(imp.y, 2.2), imp.z);
    p.onGround = false;
    this.t = 0;
    this.rest = 0;
    this.angle = 0;
    this.spin = 7 + Math.min(10, Math.hypot(imp.x, imp.z) * 0.6);
    this.phase = 'air';
    p.character.setAnim('tumble');
    p.character.blend = 18;
    this.world.cameraRig?.addShake(0.8);
    bus.emit('sfx', { name: 'crash', volume: 1 });
  }

  exit() {
    const p = this.player;
    p.locked = false;
    p.character.body.rotation.set(0, 0, 0);
    p.character.body.position.set(0, 0, 0);
  }

  update(dt) {
    const p = this.player;
    const body = p.character.body;
    this.t += dt;
    if (p.onGround) {
      // slide to a stop
      const f = Math.exp(-3.2 * dt);
      p.vel.x *= f;
      p.vel.z *= f;
    }
    const res = p.integrate(dt, { gravity: 24, radius: 0.45 });
    if (res.landed && res.landSpeed > 4 && this.phase === 'air') {
      // one small bounce
      p.vel.y = Math.min(4, res.landSpeed * 0.28);
      p.onGround = false;
      this.phase = 'bounce';
      bus.emit('sfx', { name: 'thud', volume: 0.7 });
    }
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (!p.onGround || sp > 1.2) {
      this.angle += this.spin * dt * (p.onGround ? 0.6 : 1);
      body.rotation.x = this.angle;
      body.position.y = 0.55;
      p.character.setAnim('tumble');
      this.rest = 0;
    } else {
      // flat on the back
      this.rest += dt;
      p.character.setAnim('down');
      const lie = -Math.PI / 2;
      body.rotation.x = damp(body.rotation.x % (Math.PI * 2), this.rest > 1.3 ? 0 : lie, this.rest > 1.3 ? 6 : 12, dt);
      body.position.y = damp(body.position.y, this.rest > 1.3 ? 0 : 0.16, 8, dt);
      if (this.rest > 1.3) p.character.setAnim('crouch');
      if (this.rest > 1.9) {
        bus.emit('player:recovered', {});
        p.setMode('walk');
      }
    }
    if (this.t > 9) p.setMode('walk');
  }
}
