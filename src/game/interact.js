import { bus } from '../core/events.js';
import { input } from '../core/input.js';

/**
 * "Press E" interactions. Any system can register a spot:
 *   world.interact.add({ x, y, z, r, label: 'Steal the T', onUse(world) {}, enabled: () => true })
 * `y` is optional (omit for "any height"); `r` is the trigger radius in metres.
 */
export class Interact {
  constructor(world) {
    this.world = world;
    this.spots = [];
    this.current = null;
    this._t = 0;
  }
  add(spot) {
    this.spots.push(spot);
    return spot;
  }
  remove(spot) {
    const i = this.spots.indexOf(spot);
    if (i >= 0) this.spots.splice(i, 1);
    if (this.current === spot) this.current = null;
  }
  update(dt, world) {
    const p = world.player;
    // the keys are off (GTPD has the player in cuffs): don't offer what can't be pressed
    if (!input.enabled) {
      this.current = null;
      return;
    }
    this._t -= dt;
    if (this._t <= 0) {
      this._t = 0.12;
      let best = null;
      let bd = Infinity;
      for (const s of this.spots) {
        if (s.enabled && !s.enabled(world)) continue;
        const dx = s.x - p.pos.x, dz = s.z - p.pos.z;
        const dy = s.y == null ? 0 : s.y - (p.pos.y + 1);
        const d = Math.hypot(dx, dy, dz);
        if (d < (s.r || 3) && d < bd) {
          bd = d;
          best = s;
        }
      }
      this.current = best;
      if (best) bus.emit('hint', { text: `<kbd>E</kbd> ${best.label}`, time: 0.3 });
    }
    if (this.current && input.pressed('KeyE') && !p.locked) {
      const s = this.current;
      this.current = null;
      s.onUse(world, s);
    }
  }
}
