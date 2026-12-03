// Day / night cycle. A full day takes ~24 real minutes (one in-game hour per real minute),
// nights run twice as fast. T cycles presets. Emits `time:hour` when the integer hour changes,
// and the steam whistle marks class changes on weekday-ish daytime hours.
//
// With the cycle switched off (Settings) the clock stands still at `settings.holdHour`: the hour it
// was switched off at, or daytime if that was after dark, until the player picks another with the
// time slider or T. Nothing else moves a stopped clock, and it is the same hour after a reload.
import { bus } from '../core/events.js';
import { saveSettings } from './settings.js';

const DAY_FROM = 7.5; // a clock stopped outside these hours would leave the player in the dark
const DAY_TO = 18;
const DAY_HOLD = 15.5;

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
    if (!world.settings.cycle) this._show(this._held());
  }

  /** The hour a stopped clock sits at (a saved value is used only if it is a real hour). */
  _held() {
    const h = this.world.settings.holdHour;
    return typeof h === 'number' && h >= 0 && h < 24 ? h : DAY_HOLD;
  }

  /** Switch the cycle on or off. Off keeps the present hour, or goes back to daytime when it is dark. */
  setCycle(on) {
    const s = this.world.settings;
    s.cycle = !!on;
    if (!on) this.set(this.hour < DAY_FROM || this.hour > DAY_TO ? DAY_HOLD : this.hour);
    saveSettings(this.world);
  }

  /** Time passes (an arrest costs two hours). A stopped clock stays where the player put it. */
  skip(hours) {
    if (this.world.settings.cycle) this.set(this.hour + hours);
  }

  /** In-game hours per real second. */
  rate(h) {
    return (isNight(h) ? 2 : 1) / 60;
  }

  set(hour, announce = false) {
    this._show(hour);
    const s = this.world.settings;
    if (!s.cycle && s.holdHour !== this.hour) {
      s.holdHour = this.hour;
      saveSettings(this.world);
    }
    this._checkHour(false);
    if (announce) bus.emit('toast', { text: formatHour(this.hour), icon: '🕒', time: 1.6 });
  }

  _show(hour) {
    const w = this.world;
    this.hour = ((hour % 24) + 24) % 24;
    w.time.hour = this.hour;
    w.sky?.setHour(this.hour);
    // lit windows follow at once, also while a menu has the world paused
    if (w.sky && w.buildingUniforms) w.buildingUniforms.uNight.value = w.sky.night;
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
    } else if (!s.cycle) {
      if (world.time.hour !== this.hour) this._show(this.hour);
    } else if (world.time.hour !== this.hour) {
      // someone else moved the clock before the game started
      this.set(world.time.hour);
    }
  }
}
