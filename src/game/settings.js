// Persistent player settings (localStorage `gtsim.settings`) merged into world.settings.
// Both the audio system (created early) and the game layer call loadSettings(); it only reads once.

const KEY = 'gtsim.settings';

export const DEFAULT_SETTINGS = {
  volume: 0.8,
  muted: false,
  sensitivity: 1, // multiplier on the camera's base sensitivity
  invertY: false,
  renderScale: 'auto', // auto | low | medium | high
  cycle: true,
  holdHour: null, // the hour a stopped clock sits at (see game/timeofday.js)
  npcDensity: 1,
  trafficDensity: 1,
  effects: true, // post-processing (bloom, grade); switches itself off when the frame rate struggles
  autoCenter: false, // camera eases back behind vehicles when you stop steering it
  showControls: true, // the always-on key bindings panel (src/ui/controls.js)
};

export function readStore(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* private mode / quota: settings just won't persist */ }
}

/** Merge saved settings into world.settings (idempotent). */
export function loadSettings(world) {
  const s = world.settings;
  if (s._loaded) return s;
  const saved = readStore(KEY) || {};
  for (const k in DEFAULT_SETTINGS) if (s[k] === undefined) s[k] = DEFAULT_SETTINGS[k];
  for (const k in saved) if (k in DEFAULT_SETTINGS || k === 'shadows') s[k] = saved[k];
  // explicit URL flags win over saved values (used by tests / debugging)
  if (world.params?.get('shadows') === '0') s.shadows = false;
  Object.defineProperty(s, '_loaded', { value: true, enumerable: false });
  return s;
}

export function saveSettings(world) {
  const s = world.settings;
  const out = {};
  for (const k in DEFAULT_SETTINGS) out[k] = s[k];
  out.shadows = s.shadows;
  writeStore(KEY, out);
}
