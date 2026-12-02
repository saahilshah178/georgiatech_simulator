import { dampAngle } from '../../core/math.js';
import { Mode } from '../player.js';

// Seat: right-hand window, a little behind the middle of the bus (bus-local metres).
const SEAT_RIGHT = 0.7;
const SEAT_BACK = 1.2;

/**
 * Riding a Stinger bus as a passenger. Entered by boarding at a stop (world.buses.board), left with
 * E (request stop) or world.buses.alight(). The player is hidden and carried along in a window seat.
 * Player velocity stays zero: a passenger never trips red-light or collision logic.
 */
export class BusRideMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'busride';
    this.label = 'Stinger';
    this.icon = '🚌';
    this.key = '';
    this.selectable = false;
    this.lockModes = true; // mode keys must not drop the player out of a moving bus
    this.camera = { dist: 15, height: 2.4, fov: 60, follow: 0, pitch: 0.2, fovSpeed: 0, maxFov: 60, eye: { y: 2.1, z: 0 } };
    this.radius = 0.01;
    this.bodyHalfWidth = 0.05;
    this.bodyHalfLength = 0.05;
    this.topSpeed = 11;
    this.bus = null;
    this._sx = 0;
    this._sz = 0;
  }

  enter(prev, opts = {}) {
    this.bus = opts.bus || null;
    const p = this.player;
    p.group.visible = false;
    p.vel.set(0, 0, 0);
    p.onGround = true;
    this.seat();
  }

  exit() {
    this.player.group.visible = true;
    this.bus = null;
  }

  /** Put the player in the seat of the (moving) bus. */
  seat() {
    const b = this.bus;
    if (!b) return;
    const p = this.player;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    p.pos.set(b.x - fx * SEAT_BACK - fz * SEAT_RIGHT, b.y, b.z - fz * SEAT_BACK + fx * SEAT_RIGHT);
    p.heading = b.yaw;
    p.vel.set(0, 0, 0);
    this._sx = p.pos.x;
    this._sz = p.pos.z;
    p.syncVisual();
  }

  update(dt) {
    const p = this.player;
    if (!this.bus) return;
    // moved away by something else (fast travel, a mission): the ride is over
    if (Math.hypot(p.pos.x - this._sx, p.pos.z - this._sz) > 15) {
      this.world.buses?.alight(true);
      return;
    }
    this.seat();
    // ease the camera behind the bus when the mouse is idle
    const rig = this.world.cameraRig;
    if (rig && rig.idle > 1.5 && this.bus.speed > 1) rig.yaw = dampAngle(rig.yaw, this.bus.yaw, 1.2, dt);
  }

  onDynamicHit() {}

  hud() {
    const b = this.bus;
    if (!b) return null;
    const next = b.atStop || b.nextStop;
    return { gauge: Math.min(1, b.speed / this.topSpeed), gaugeLabel: 'Bus', hint: `🚌 <b style="color:${b.route.color}">${b.route.name}</b> · next stop <b>${next?.name ?? '—'}</b> · <kbd>E</kbd> request stop` };
  }
}
