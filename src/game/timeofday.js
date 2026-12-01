// Day / night cycle. A full day takes ~24 real minutes (one in-game hour per real minute),
// nights run twice as fast. T cycles presets. Emits `time:hour` when the integer hour changes,
// and the steam whistle marks class changes on weekday-ish daytime hours.
import { bus } from '../core/events.js';

const PRESETS = [
  { h: 8, label: 'Morning · 8:00 AM', icon: '🌅' },
  { h: 12, label: 'Noon', icon: '☀️' },
  { h: 18.5, label: 'Golden hour · 6:30 PM', icon: '🌇' },
  { h: 22, label: 'Night · 10:00 PM', icon: '🌙' },
];

export function formatHour(hr) {
  const hh = Math.floor(hr) % 24;
  const mm = Math.floor((hr - Math.floor(hr)) * 60);
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}

export function isNight(hour) {
  return hour >= 21 || hour < 5;
}

export class TimeOfDay {
  constructor(world) {
    this.world = world;
    this.hour = world.time.hour;
    this._lastInt = Math.floor(this.hour);
    this._skyT = 0;
    this._preset = -1;
  }

  /** In-game hours per real second. */
  rate(h) {
    return (isNight(h) ? 2 : 1) / 60;
  }

  set(hour, announce = false) {
    this.hour = ((hour % 24) + 24) % 24;
    this.world.time.hour = this.hour;
    this.world.sky?.setHour(this.hour);
    this._checkHour(false);
    if (announce) bus.emit('toast', { text: formatHour(this.hour), icon: '🕒', time: 1.6 });
  }

  cyclePreset() {
    // next preset after the current hour
    let i = PRESETS.findIndex((p) => p.h > this.hour + 0.01);
    if (i < 0) i = 0;
    const p = PRESETS[i];
    this.set(p.h);
    bus.emit('toast', { text: p.label, icon: p.icon, time: 1.8 });
  }

  _checkHour(whistle) {
    const hi = Math.floor(this.hour);
    if (hi === this._lastInt) return;
    this._lastInt = hi;
    bus.emit('time:hour', { hour: hi });
    // the steam whistle itself belongs to the Holland plant (world/landmarks), which blows it at five to the hour
    if (whistle && !this.world.landmarks?.whistle && hi >= 8 && hi <= 17 && hi % 2 === 0) bus.emit('whistle', {});
  }

  update(dt, world) {
    const s = world.settings;
    if (s.cycle && world.started) {
      this.hour = (this.hour + dt * this.rate(this.hour)) % 24;
      world.time.hour = this.hour;
      this._checkHour(true);
      // the sky is cheap but there's no need to re-light it every frame
      this._skyT -= dt;
      if (this._skyT <= 0) {
        this._skyT = 0.1;
        world.sky?.setHour(this.hour);
      }
    } else if (world.time.hour !== this.hour) {
      // someone else moved the clock
      this.set(world.time.hour);
    }
  }
}
