// "Resume where you left off": the player's spot, ride and time of day are kept in localStorage
// (`gtsim.resume`) and restored on the next visit. `?fresh` or an explicit `?x=&z=` spawn skips it.
import { bus } from '../core/events.js';
import { readStore, writeStore } from './settings.js';

const KEY = 'gtsim.resume';
const SAVE_EVERY = 3; // seconds
const RESUMABLE = new Set(['walk', 'scooter', 'bike', 'wreck', 'swing', 'drone']);

/** The saved spot, or null when there is none / it should be ignored. */
export function loadResume(params, bounds) {
  if (params?.has('fresh') || (params?.has('x') && params?.has('z'))) return null;
  const r = readStore(KEY);
  if (!r || ![r.x, r.y, r.z, r.h, r.hour].every(Number.isFinite)) return null;
  if (bounds && (r.x < bounds.minX + 10 || r.x > bounds.maxX - 10 || r.z < bounds.minZ + 10 || r.z > bounds.maxZ - 10)) return null;
  return r;
}

export class SavedSpot {
  constructor(world, restored) {
    this.world = world;
    this._t = SAVE_EVERY;
    this._rec = { x: 0, y: 0, z: 0, h: 0, mode: 'walk', hour: 12 };
    if (restored) {
      bus.on('game:start', () => {
        const p = world.player;
        if (RESUMABLE.has(restored.mode) && restored.mode !== 'walk') p.setMode(restored.mode);
        bus.emit('toast', { text: 'Welcome back — you\'re right where you left off', icon: '📍', time: 3.5 });
      });
    }
    // the tab is going away: don't lose the last few seconds
    window.addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.save();
    });
  }

  save() {
    const w = this.world;
    const p = w.player;
    if (!w.started || !p || w.game?.missions?.active) return;
    const pos = p.pos;
    if (![pos.x, pos.y, pos.z].every(Number.isFinite)) return;
    const r = this._rec;
    r.x = Math.round(pos.x * 10) / 10;
    r.z = Math.round(pos.z * 10) / 10;
    // remember the surface you stood on (a roof stays a roof), never a point in mid-air
    r.y = Math.round(w.collision.groundAt(pos.x, pos.z, pos.y + 0.6) * 10) / 10;
    r.h = Math.round(p.heading * 100) / 100;
    r.mode = RESUMABLE.has(p.modeName) ? p.modeName : 'walk';
    r.hour = Math.round(w.time.hour * 100) / 100;
    writeStore(KEY, r);
  }

  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch { /* storage unavailable */ }
  }

  update(dt) {
    this._t -= dt;
    if (this._t > 0) return;
    this._t = SAVE_EVERY;
    this.save();
  }
}
