// A wanted player riding a Stinger as a passenger (mode 'busride', src/traffic/buses.js). Riding is no
// immunity, but it is a fair way to lie low:
//   seen      while GTPD knows where the player is, a passenger is seen like anyone else (a cop who
//             watched them board keeps them in sight through the windows); once GTPD has lost them, a
//             passenger is only noticed from within BUS_SEE_R (someone looking in the windows) or NEAR_R.
//   pulled    a pursuit unit within PULL_R of the bus with line of sight for PULL_T seconds (any side,
//   over      ahead or behind) while GTPD knows where the player is: the driver pulls over right there,
//             to the kerb, and waits while the player is aboard and wanted (buses.holdForGtpd()).
//   boarding  officers on foot head for the bus door; one that stands at it for BOARD_T while the bus
//             is stopped (pulled over, at a stop, at a light, in a queue) boards: at 1★ the ticket is written
//             aboard (police.ticketBy) and the bus carries on; at 2★+ the player is taken off and
//             cuffed beside the bus (police.catchBy).
// Until then the player can still get off (E, a ride key) or take the wheel (R).
import { bus } from '../core/events.js';

export const BUS_SEE_R = 30; // m: how close a lost passenger can be noticed through the bus windows
const PULL_R = 25; // m from the bus
const PULL_T = 1.5; // s close and in sight before the driver is waved over
const DOOR_R = 1.5; // m from the door: close enough to board
export const BOARD_T = 1; // s at the door of the stopped bus to get aboard: the player's last moment to get off
const STILL = 0.6; // m/s: the bus has stopped

export class Passenger {
  constructor(world, police) {
    this.world = world;
    this.police = police;
    this._closeT = 0;
    this._door = { x: 0, z: 0 };
  }

  /** The bus the player is riding as a passenger, or null. */
  get bus() {
    const b = this.world.buses?.riding;
    return b && this.world.player.modeName === 'busride' ? b : null;
  }

  /** A passenger GTPD has lost track of: only noticed from close by. */
  get hidden() {
    return !this.police.known && this.world.player.modeName === 'busride';
  }

  update(dt) {
    const buses = this.world.buses;
    const police = this.police;
    const b = this.bus;
    if (!b || police.seq || police.wanted.stars === 0) {
      this._closeT = 0;
      if (buses?.gtpd && !police.seq) buses.release();
      return;
    }
    if (buses.gtpd) return;
    let close = false;
    if (police.known) {
      for (const v of police.cruisers) {
        if (!v.leaving && v.los && Math.hypot(v.x - b.x, v.z - b.z) < PULL_R) {
          close = true;
          break;
        }
      }
    }
    this._closeT = close ? this._closeT + dt : Math.max(0, this._closeT - dt);
    if (this._closeT < PULL_T) return;
    this._closeT = 0;
    buses.holdForGtpd();
    bus.emit('toast', { text: 'GTPD is pulling the bus over', icon: '🚔', bad: true, time: 2.6 });
    bus.emit('sfx', { name: 'siren', volume: 0.6 });
  }

  /** Where officer o boards the bus (written into out), or null if the player is not a passenger. */
  door(o, out) {
    return this.bus ? this.world.buses.door(o.x, o.z, out) : null;
  }

  /** Officer o is at the door of a stopped bus. */
  atDoor(o) {
    const b = this.bus;
    if (!b || b.speed > STILL || Math.abs(o.y - b.y) > 1.5) return false;
    const d = this.world.buses.door(o.x, o.z, this._door);
    return Math.hypot(d.x - o.x, d.z - o.z) < DOOR_R;
  }

  /** Officer o boarded: the 1★ ticket is written aboard; at 2★+ the player is taken off and arrested. */
  board(o) {
    const police = this.police;
    if (police.seq) return;
    if (police.wanted.stars < 2) {
      o.mode = 'return';
      police.ticketBy(o);
      return;
    }
    const b = this.bus;
    const pl = this.world.player;
    // off through the door the officer came in by (open ground, and nothing parked on it but them)
    const d = this.world.buses.door(o.x, o.z, this._door);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    this.world.buses.alight(true, true);
    pl.teleport(d.x, d.z, b.yaw + Math.PI, this.world.collision.groundAt(d.x, d.z, b.y + 1));
    // the officer has them by the arm, just behind along the side of the bus
    o.x = d.x - fx * 0.8;
    o.z = d.z - fz * 0.8;
    o.y = pl.pos.y;
    o.yaw = Math.atan2(fx, fz);
    police.catchBy(o);
  }
}
