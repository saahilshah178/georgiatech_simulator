import { bus } from '../../core/events.js';
import { clamp, damp } from '../../core/math.js';
import { Mode } from '../player.js';

const TAU = Math.PI * 2;
const CENTRE = 0.9; // body pivot height used for somersaults (≈ the hips)
const LIE = -Math.PI / 2; // flat on the back, feet towards the direction of travel

/**
 * Knocked down: the rider is launched along the impulse, flails through the air, bounces once,
 * slides to a stop, lies there for a comic beat, then sits up and gets back on their feet.
 * Entered through player.knockdown(impulse, info). Returns to walking when done.
 */
export class TumbleMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'tumble';
    this.label = 'Ouch';
    this.selectable = false;
    this.indoor = true; // walks through open doors into interiors
    this.camera = { dist: 7.5, height: 1.2, fov: 66, pitch: 0.4, fovSpeed: 0.2, firstPerson: false };
    this.t = 0;
    this.rest = 0;
    this.spin = 0;
    this.angle = 0;
    this.twist = 0;
    this.centre = CENTRE;
    this.bounces = 0;
    this.phase = 'air';
  }

  enter(prev, opts = {}) {
    const p = this.player;
    const imp = opts.impulse || { x: 0, y: 3, z: 0 };
    const impact = opts.info?.impact || 0;
    p.locked = true;
    p.vel.set(imp.x, Math.max(imp.y, 2.2), imp.z);
    p.onGround = false;
    // face along the throw so the forward somersault reads correctly
    const hs = Math.hypot(imp.x, imp.z);
    if (hs > 0.5) p.heading = Math.atan2(imp.x, imp.z);
    this.t = 0;
    this.rest = 0;
    this.angle = 0;
    this.twist = (Math.random() - 0.5) * 3;
    this.spin = 6 + Math.min(10, hs * 0.7);
    this.centre = CENTRE;
    this.bounces = 0;
    this.phase = 'air';
    p.character.setAnim('tumble');
    p.character.blend = 18;
    this.world.cameraRig?.addShake(0.5 + Math.min(0.7, impact * 0.05));
    bus.emit('sfx', { name: 'crash', volume: clamp(0.5 + impact / 20, 0.5, 1), x: p.pos.x, z: p.pos.z });
  }

  exit() {
    const p = this.player;
    p.locked = false;
    p.character.body.rotation.set(0, 0, 0);
    p.character.body.position.set(0, 0, 0);
    p.tilt.rotation.set(0, 0, 0);
  }

  update(dt) {
    const p = this.player;
    const c = p.character;
    this.t += dt;

    if (p.onGround) {
      // kinetic friction while sliding on the ground (μ ≈ 0.6)
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (sp > 1e-3) {
        const k = Math.max(0, sp - 8 * dt) / sp;
        p.vel.x *= k;
        p.vel.z *= k;
      }
    }
    const res = p.integrate(dt, { gravity: 24, radius: 0.4, stepUp: 0.3, snapDown: 0.35 });
    if (res.hit && res.impact > 3) {
      p.vel.x += res.nx * res.impact * 0.3;
      p.vel.z += res.nz * res.impact * 0.3;
      bus.emit('sfx', { name: 'thud', volume: clamp(res.impact / 10, 0.3, 0.9) });
      this.world.cameraRig?.addShake(0.25);
    }
    if (res.landed) {
      if (this.bounces === 0 && res.landSpeed > 3.5) {
        // one bounce
        p.vel.y = Math.min(4.5, res.landSpeed * 0.35);
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
        p.onGround = false;
        this.bounces++;
        this.world.cameraRig?.addShake(0.3);
      }
      bus.emit('sfx', { name: 'thud', volume: clamp(res.landSpeed / 12, 0.3, 0.9) });
    }

    const sp = Math.hypot(p.vel.x, p.vel.z);
    const body = c.body;
    if (this.phase !== 'rest' && (!p.onGround || sp > 0.8)) {
      if (!p.onGround) {
        // flailing somersault
        this.angle += this.spin * dt;
        this.centre = damp(this.centre, CENTRE, 6, dt);
        c.setAnim('tumble');
      } else {
        // sliding on the back: settle to the nearest lying angle
        this.angle = damp(this.angle, nearest(this.angle, LIE), 10, dt);
        this.centre = damp(this.centre, 0.22, 10, dt);
        c.setAnim(sp > 2.5 ? 'tumble' : 'down');
      }
      this.twist = damp(this.twist, 0, p.onGround ? 6 : 1, dt);
      this.rest = 0;
    } else {
      this.phase = 'rest';
      this.rest += dt;
      if (this.rest < 1.2) {
        // lie there for a comic beat
        this.angle = damp(this.angle, nearest(this.angle, LIE), 12, dt);
        this.centre = damp(this.centre, 0.18, 12, dt);
        this.twist = damp(this.twist, 0, 8, dt);
        c.setAnim('down');
      } else {
        // sit up, crouch, stand
        this.angle = damp(this.angle, nearest(this.angle, 0), 7, dt);
        this.centre = damp(this.centre, CENTRE, 6, dt);
        c.setAnim('crouch');
      }
      if (this.rest > 2.0) {
        bus.emit('player:recovered', {});
        p.setMode('walk');
        return;
      }
    }
    // rotate the body about its centre (not the feet)
    const a = this.angle;
    body.rotation.set(a, 0, this.twist * 0.3);
    body.position.set(0, this.centre - CENTRE * Math.cos(a), -CENTRE * Math.sin(a));
    p.tilt.rotation.x = damp(p.tilt.rotation.x, 0, 8, dt);
    p.tilt.rotation.z = damp(p.tilt.rotation.z, 0, 8, dt);
    if (this.t > 9) {
      bus.emit('player:recovered', {});
      p.setMode('walk');
    }
  }
}

/** The angle equivalent to `target` (mod 2π) closest to `a`. */
function nearest(a, target) {
  return target + Math.round((a - target) / TAU) * TAU;
}
