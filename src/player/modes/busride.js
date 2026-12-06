import { input } from '../../core/input.js';
import { dampAngle } from '../../core/math.js';
import { esc } from '../../ui/html.js';
import { Mode } from '../player.js';

// Seat: right-hand window, a little behind the middle of the bus (bus-local metres).
const SEAT_RIGHT = 0.7;
const SEAT_BACK = 1.2;
const FAST_FORWARD = 3;

/**
 * Riding a Stinger bus as a passenger. Entered by boarding at a stop (world.buses.board). The player
 * is hidden and carried along in a window seat; player velocity stays zero so a passenger never
 * trips red-light or collision logic. Wanted, a passenger can still be pulled over and taken off the
 * bus by GTPD (src/traffic/passenger.js).
 *  E           get off (world.interact → buses.leave): now if stopped, else the bus pulls over
 *  Space       ring for the next stop
 *  Shift       (hold) fast-forward the ride: the whole world runs at FAST_FORWARD× while held
 *  R           take the wheel (hijack the bus)
 *  1-6 / Tab   get off onto that ride (the bus pulls over first if it is moving)
 */
export class BusRideMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'busride';
    this.label = 'Stinger';
    this.icon = '🚌';
    this.key = '';
    this.selectable = false;
    // the player's own mode switching is off; update() turns ride keys into "get off onto it"
    this.lockModes = true;
    this.camera = { dist: 15, height: 2.4, fov: 60, follow: 0, pitch: 0.2, fovSpeed: 0, maxFov: 60, eye: { y: 2.1, z: 0 } };
    this.radius = 0.01;
    this.bodyHalfWidth = 0.05;
    this.bodyHalfLength = 0.05;
    this.topSpeed = 15;
    this.bus = null;
    this._sx = 0;
    this._sz = 0;
    this.controls = [
      ['E', 'Get off (the bus pulls over)'],
      ['Space', 'Ring for the next stop'],
      ['Shift', 'Fast-forward (hold)'],
      ['R', 'Take the wheel (hijack)'],
      ['1–6', 'Get off onto a ride'],
      ['B', 'Bus tracker'],
      ['F', 'First / third person'],
    ];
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
    this._fastForward(false);
  }

  /** Hold Shift to skip ahead: the world clock runs faster (only ever undoes its own setting). */
  _fastForward(on) {
    const t = this.world.time;
    if (on && t.scale === 1) t.scale = FAST_FORWARD;
    else if (!on && t.scale === FAST_FORWARD) t.scale = 1;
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
    const buses = this.world.buses;
    if (!this.bus || !buses || buses.riding !== this.bus) {
      // the ride ended without us (should not happen): never leave the player stuck in a seat
      p.setMode('walk');
      return;
    }
    // moved away by something else (fast travel, a mission): the ride is over
    if (Math.hypot(p.pos.x - this._sx, p.pos.z - this._sz) > 15) {
      buses.alight(true);
      return;
    }
    if (input.enabled && !p.locked) {
      if (input.pressed('KeyR')) {
        buses.steal(this.bus);
        return;
      }
      if (input.pressed('Space')) buses.request();
      this._fastForward(input.sprint);
      // a ride key: get off onto that ride
      let next = null;
      for (const m of p.modeList) if (m.selectable && m.key && input.pressed(m.key)) next = m.name;
      if (input.pressed('Tab')) next = p.prevModeName && p.modes[p.prevModeName]?.selectable ? p.prevModeName : 'walk';
      if (next) {
        buses.leave(next);
        if (p.mode !== this) return;
      }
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
    const req = this.world.buses?.requested ? ' · <b>stop requested</b>' : ' · <kbd>Space</kbd> ring';
    const ff = this.world.time.scale === FAST_FORWARD ? ' · <b>⏩ fast-forward</b>' : ' · <kbd>Shift</kbd> fast-forward';
    return { gauge: Math.min(1, b.speed / this.topSpeed), gaugeLabel: 'Bus', hint: `🚌 <b style="color:${b.route.color}">${esc(b.route.name)}</b> · next stop <b>${esc(next?.name ?? '—')}</b> · <kbd>E</kbd> get off${req}${ff} · <kbd>R</kbd> take the wheel` };
  }
}
