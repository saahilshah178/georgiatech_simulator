// Procedural WebAudio sound: one-shots, engine loops, an ambient bed and the fight song. Zero assets.
//
//   bus 'sfx'      {name, volume, rate, x, z}   one-shot (positional when x,z given)
//   bus 'sfx:loop' {id, name, volume, rate, x?, z?}   start / update a loop
//   bus 'sfx:stop' {id}
//   bus 'whistle'                               the Tech steam whistle
//   world.audio.play(name, opts), .playFightSong(), .toggleMute(), .setVolume(v), .duck(on)
//
// Everything is created lazily on the first user gesture (browsers keep the context suspended
// before that). All calls are no-ops when WebAudio is unavailable.
import { bus } from '../core/events.js';
import { loadSettings, saveSettings } from './settings.js';

const MAX_VOICES = 16;
const LOOP_GAIN = { engine: 0.32, scooter: 0.16, chain: 0.22, wind: 0.3, siren: 0.22, rotor: 0.5 };

export function createAudio(world) {
  return new GameAudio(world);
}

class GameAudio {
  constructor(world) {
    this.world = world;
    this.settings = loadSettings(world);
    this.ctx = null;
    this.failed = false;
    this.voices = 0;
    this.loops = new Map();
    this._ambT = 0;
    this._birdT = 2;
    this._songUntil = 0;
    this._ducked = false;

    const wake = () => this.resume();
    bus.on('game:start', wake);
    // any later gesture also resumes a context the browser suspended (tab switch, iOS)
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });

    bus.on('sfx', (e) => this.play(e.name, e));
    bus.on('sfx:loop', (e) => this.loop(e));
    bus.on('sfx:stop', (e) => this.stop(e.id));
    // several systems may blow the whistle for the same moment: play it once
    bus.on('whistle', () => {
      const now = performance.now();
      if (now - (this._whistleAt || -1e9) < 4000) return;
      this._whistleAt = now;
      this.play('whistle');
    });
  }

  // ── context ─────────────────────────────────────────────────────────────────────────────
  resume() {
    if (this.failed) return;
    try {
      if (!this.ctx) this._init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.failed = true;
      this.ctx = null;
    }
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.failed = true;
      return;
    }
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.sfxBus = this._gain(1, this.master);
    this.loopBus = this._gain(1, this.master);
    this.ambBus = this._gain(1, this.master);
    this.musicBus = this._gain(0.5, this.master);
    // one shared white-noise buffer (2 s) for every noisy sound
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
    this._initAmbient();
  }

  get live() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  applyVolume() {
    if (!this.ctx) return;
    const s = this.settings;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.volume, this.ctx.currentTime, 0.05);
  }

  setVolume(v) {
    this.settings.volume = Math.max(0, Math.min(1, v));
    this.applyVolume();
    saveSettings(this.world);
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.applyVolume();
    saveSettings(this.world);
    return this.settings.muted;
  }

  /** Quiet the loops + ambience while paused (menus keep their clicks). */
  duck(on) {
    this._ducked = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.loopBus.gain.setTargetAtTime(on ? 0 : 1, t, 0.08);
    this.ambBus.gain.setTargetAtTime(on ? 0.25 : 1, t, 0.2);
  }

  // ── node helpers ────────────────────────────────────────────────────────────────────────
  _gain(v, dest) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  }

  _filter(type, freq, q, dest) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }

  _noise(t, dur, dest, loop = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.connect(dest);
    s.start(t, Math.random() * 1.5);
    if (!loop) s.stop(t + dur);
    return s;
  }

  /** Oscillator with a pitch slide and a percussive envelope. */
  _tone(dest, { type = 'sine', f0, f1 = f0, t, dur, gain = 0.3, attack = 0.005, slide = 1 }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur * slide);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
    return o;
  }

  /** Filtered noise burst; the filter can sweep from f0 to f1. */
  _hiss(dest, { type = 'bandpass', f0, f1 = f0, q = 1, t, dur, gain = 0.3, attack = 0.005 }) {
    const g = this._gain(0, dest);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = this._filter(type, f0, q, g);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this._noise(t, dur + 0.02, f);
    return g;
  }

  /** Distance attenuation (0..1) and stereo pan (-1..1) for a world position. */
  _spatial(x, z, out) {
    const cam = this.world.camera?.position;
    const p = this.world.player?.pos;
    const lx = cam ? cam.x : p ? p.x : 0;
    const lz = cam ? cam.z : p ? p.z : 0;
    const dx = x - lx, dz = z - lz;
    const d = Math.hypot(dx, dz);
    out.att = 1 / (1 + (d * d) / 500);
    const yaw = this.world.cameraRig?.yaw ?? 0;
    // camera right vector = (-cos yaw, sin yaw)
    out.pan = d > 0.5 ? Math.max(-1, Math.min(1, (dx * -Math.cos(yaw) + dz * Math.sin(yaw)) / d)) * 0.85 : 0;
    return out;
  }

  // ── one-shots ───────────────────────────────────────────────────────────────────────────
  play(name, opts = {}) {
    if (!this.live) return;
    const recipe = SOUNDS[name];
    if (!recipe) return;
    if (this.voices >= MAX_VOICES && name !== 'ui' && name !== 'click') return;
    let vol = opts.volume ?? 1;
    let pan = 0;
    if (opts.x != null && opts.z != null) {
      const s = this._spatial(opts.x, opts.z, _sp);
      vol *= s.att;
      pan = s.pan;
      if (vol < 0.015) return;
    }
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.005;
    const out = this._gain(vol, null);
    let tail = out;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out.connect(p);
      tail = p;
    }
    tail.connect(this.sfxBus);
    const dur = recipe.call(this, out, t, opts.rate ?? 1);
    this.voices++;
    setTimeout(() => {
      this.voices--;
      tail.disconnect();
    }, (dur + 0.15) * 1000);
  }

  // ── loops ───────────────────────────────────────────────────────────────────────────────
  loop(e) {
    if (!this.live || !e || e.id == null) return;
    let L = this.loops.get(e.id);
    if (!L) {
      const build = LOOPS[e.name];
      if (!build) return;
      L = { name: e.name, out: this._gain(0, null), nodes: [], x: null, z: null };
      L.pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (L.pan) L.out.connect(L.pan).connect(this.loopBus);
      else L.out.connect(this.loopBus);
      build.call(this, L);
      this.loops.set(e.id, L);
    }
    L.volume = e.volume ?? L.volume ?? 1;
    L.rate = e.rate ?? L.rate ?? 1;
    if (e.x != null) {
      L.x = e.x;
      L.z = e.z;
    }
    this._updateLoop(L);
  }

  _updateLoop(L) {
    const t = this.ctx.currentTime;
    let vol = L.volume * (LOOP_GAIN[L.name] || 0.2);
    if (L.x != null) {
      const s = this._spatial(L.x, L.z, _sp);
      vol *= s.att;
      if (L.pan) L.pan.pan.setTargetAtTime(s.pan, t, 0.1);
    }
    L.out.gain.setTargetAtTime(vol, t, 0.06);
    L.setRate?.(L.rate, t);
  }

  stop(id) {
    const L = this.loops.get(id);
    if (!L) return;
    this.loops.delete(id);
    const t = this.ctx.currentTime;
    L.out.gain.setTargetAtTime(0, t, 0.05);
    setTimeout(() => {
      for (const n of L.nodes) {
        try {
          n.stop();
        } catch { /* already stopped */ }
      }
      L.out.disconnect();
      L.pan?.disconnect();
    }, 400);
  }

  _src(L, node) {
    node.start();
    L.nodes.push(node);
    return node;
  }

  _osc(L, type, freq, dest) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(dest);
    return this._src(L, o);
  }

  _noiseLoop(L, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.connect(dest);
    return this._src(L, s);
  }

  // ── ambient bed ─────────────────────────────────────────────────────────────────────────
  _initAmbient() {
    const A = { nodes: [] };
    this.amb = A;
    // wind: always a little, more up high
    A.wind = this._gain(0, this.ambBus);
    A.windF = this._filter('lowpass', 420, 0.7, A.wind);
    this._noiseLoop(A, A.windF);
    // city / interstate rumble
    A.rumble = this._gain(0, this.ambBus);
    this._noiseLoop(A, this._filter('lowpass', 130, 0.8, A.rumble));
    // crickets: a 4.4 kHz tone pulsed at ~30 Hz, gated in chirp groups, faded in at night
    A.crickets = this._gain(0, this.ambBus);
    const tone = this._gain(0, A.crickets);
    this._osc(A, 'sine', 4400, tone);
    const pulse = this._gain(0.5, tone.gain);
    this._osc(A, 'square', 31, pulse);
    const chirp = this._gain(0.5, null);
    this._osc(A, 'square', 2.3, chirp);
    // modulate the pulse depth with the chirp gate so the crickets come in bursts
    chirp.connect(pulse.gain);
  }

  _updateAmbient() {
    const w = this.world;
    const A = this.amb;
    if (!A || !w.player) return;
    const t = this.ctx.currentTime;
    const p = w.player.pos;
    const night = w.sky?.night ?? 0;
    const ground = w.terrain ? w.terrain.heightAt(p.x, p.z) : p.y;
    const alt = Math.max(0, p.y - ground);
    A.wind.gain.setTargetAtTime(0.03 + Math.min(0.12, alt / 600), t, 0.6);
    A.windF.frequency.setTargetAtTime(380 + Math.min(900, alt * 6), t, 0.6);
    const near = Math.max(0, 1 - Math.abs(p.x - 600) / 380);
    A.rumble.gain.setTargetAtTime(0.05 + near * near * 0.32, t, 0.6);
    A.crickets.gain.setTargetAtTime(Math.max(0, night - 0.4) * 0.025 * (alt < 30 ? 1 : 0.3), t, 1.0);
    A.dayBirds = (1 - night) * (alt < 40 ? 1 : 0.2);
  }

  _maybeBird(dt) {
    this._birdT -= dt;
    if (this._birdT > 0) return;
    this._birdT = 0.8 + Math.random() * 3.5;
    const k = this.amb?.dayBirds ?? 0;
    if (k < 0.3 || this.voices > 10) return;
    const p = this.world.player.pos;
    const a = Math.random() * Math.PI * 2;
    const r = 8 + Math.random() * 18;
    this.play('bird', { volume: 0.5 * k, x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, rate: 0.85 + Math.random() * 0.4 });
  }

  update(dt) {
    if (!this.live) return;
    this._ambT -= dt;
    if (this._ambT <= 0) {
      this._ambT = 0.25;
      this._updateAmbient();
      for (const L of this.loops.values()) if (L.x != null) this._updateLoop(L);
    }
    this._maybeBird(dt);
  }

  // ── music ───────────────────────────────────────────────────────────────────────────────
  /** Opening bars of "Ramblin' Wreck from Georgia Tech" (tune: "Son of a Gambolier", public domain). */
  playFightSong() {
    if (!this.live) return 0;
    const ctx = this.ctx;
    if (ctx.currentTime < this._songUntil) return 0;
    const E = 0.19; // one eighth note (6/8, dotted quarter ≈ 105 bpm)
    let t = ctx.currentTime + 0.05;
    const t0 = t;
    const out = this._gain(1, this.musicBus);
    for (const [m, len] of SONG) {
      const d = len * E;
      if (m) {
        const f = 440 * Math.pow(2, (m + 12 - 69) / 12);
        this._tone(out, { type: 'square', f0: f, t, dur: d * 0.92, gain: 0.16, attack: 0.008 });
        this._tone(out, { type: 'triangle', f0: f * 2, t, dur: d * 0.5, gain: 0.05 });
      }
      t += d;
    }
    // oom-pah bass: root on beat 1, fifth on beat 2 of each 6/8 bar
    let bt = t0 + E; // after the pickup
    for (const root of SONG_BASS) {
      const f = 440 * Math.pow(2, (root - 24 - 69) / 12);
      this._tone(out, { type: 'triangle', f0: f, t: bt, dur: E * 2.6, gain: 0.32 });
      this._tone(out, { type: 'triangle', f0: f * 1.5, t: bt + 3 * E, dur: E * 2.6, gain: 0.26 });
      this._hiss(out, { type: 'highpass', f0: 6000, t: bt + 3 * E, dur: 0.06, gain: 0.05 });
      bt += 6 * E;
    }
    const total = t - t0;
    this._songUntil = ctx.currentTime + total;
    setTimeout(() => out.disconnect(), (total + 0.5) * 1000);
    return total;
  }
}

const _sp = { att: 1, pan: 0 };

// Melody as [MIDI note (C4 = 60, key of F), length in eighth notes]; 0 = rest.
//   "I'm a | ram-blin' wreck from | Geor-gia Tech and a | hell of an en-gi- | neer, a |
//    hel-luva hel-luva | hel-luva hel-luva | hell of an en-gi- | neer!"
const C4 = 60, E4 = 64, F4 = 65, G4 = 67, A4 = 69;
const SONG = [
  [C4, 0.5], [C4, 0.5],
  [F4, 2], [F4, 1], [F4, 2], [G4, 1],
  [A4, 2], [A4, 1], [A4, 2], [F4, 0.5], [F4, 0.5],
  [G4, 2], [G4, 1], [G4, 2], [E4, 1],
  [F4, 5], [C4, 1],
  [F4, 1], [F4, 1], [F4, 1], [G4, 1], [G4, 1], [G4, 1],
  [A4, 1], [A4, 1], [A4, 1], [F4, 1], [F4, 1], [F4, 1],
  [G4, 2], [G4, 1], [G4, 2], [E4, 1],
  [F4, 6],
];
const SONG_BASS = [F4, F4, C4 + 7, F4, F4, F4, C4 + 7, F4];

// Each recipe: (out GainNode, start time, rate) → duration in seconds. `this` is the GameAudio.
const SOUNDS = {
  jump(o, t, r) {
    this._tone(o, { f0: 240 * r, f1: 460 * r, t, dur: 0.14, gain: 0.18 });
    this._hiss(o, { f0: 1800, t, dur: 0.08, gain: 0.05 });
    return 0.15;
  },
  land(o, t, r) {
    this._hiss(o, { type: 'lowpass', f0: 500 * r, t, dur: 0.14, gain: 0.35 });
    this._tone(o, { f0: 110 * r, f1: 60, t, dur: 0.12, gain: 0.3 });
    return 0.15;
  },
  thud(o, t, r) {
    this._tone(o, { f0: 90 * r, f1: 40, t, dur: 0.22, gain: 0.5 });
    this._hiss(o, { type: 'lowpass', f0: 350, t, dur: 0.16, gain: 0.35 });
    return 0.23;
  },
  crash(o, t, r) {
    this._hiss(o, { f0: 1400 * r, f1: 300, q: 0.6, t, dur: 0.65, gain: 0.55 });
    this._tone(o, { f0: 70 * r, f1: 35, t, dur: 0.35, gain: 0.55 });
    this._tone(o, { type: 'square', f0: 180 * r, f1: 90, t, dur: 0.12, gain: 0.08 });
    return 0.66;
  },
  crashMetal(o, t, r) {
    this._hiss(o, { type: 'highpass', f0: 1800, t, dur: 0.5, gain: 0.4 });
    this._tone(o, { f0: 60 * r, f1: 30, t, dur: 0.4, gain: 0.6 });
    for (const f of [523, 761, 1187, 1693]) this._tone(o, { type: 'square', f0: f * r, f1: f * r * 0.97, t, dur: 0.7 + Math.random() * 0.3, gain: 0.035 });
    return 1.0;
  },
  // Model A klaxon: "ah-OO-gah"
  horn(o, t, r) {
    const ctx = this.ctx;
    const g = this._gain(0, o);
    const v = g.gain;
    v.setValueAtTime(0, t);
    v.linearRampToValueAtTime(0.42, t + 0.05);
    v.setValueAtTime(0.42, t + 0.5);
    v.linearRampToValueAtTime(0.25, t + 0.55);
    v.linearRampToValueAtTime(0.42, t + 0.6);
    v.setValueAtTime(0.42, t + 0.8);
    v.linearRampToValueAtTime(0, t + 0.92);
    const bp = this._filter('bandpass', 700, 1.8, g);
    bp.frequency.setValueAtTime(600, t);
    bp.frequency.linearRampToValueAtTime(1500, t + 0.34);
    bp.frequency.linearRampToValueAtTime(900, t + 0.64);
    const growl = ctx.createOscillator();
    growl.frequency.value = 27;
    const gd = this._gain(9 * r, null);
    growl.connect(gd);
    for (const [type, k] of [['sawtooth', 1], ['square', 1.012]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      const f = osc.frequency;
      f.setValueAtTime(150 * r * k, t);
      f.linearRampToValueAtTime(330 * r * k, t + 0.32);
      f.setValueAtTime(330 * r * k, t + 0.52);
      f.linearRampToValueAtTime(235 * r * k, t + 0.64);
      gd.connect(f);
      osc.connect(bp);
      osc.start(t);
      osc.stop(t + 0.95);
    }
    growl.start(t);
    growl.stop(t + 0.95);
    return 0.95;
  },
  bell(o, t, r) {
    for (const dt of [0, 0.17]) {
      for (const [f, gn] of [[2380, 0.12], [3310, 0.06], [1620, 0.05]]) this._tone(o, { f0: f * r, t: t + dt, dur: 0.9, gain: gn, attack: 0.002 });
    }
    return 1.1;
  },
  beep(o, t, r) {
    this._tone(o, { type: 'square', f0: 1760 * r, t, dur: 0.07, gain: 0.08 });
    this._tone(o, { type: 'square', f0: 1760 * r, t: t + 0.11, dur: 0.07, gain: 0.08 });
    return 0.2;
  },
  // A blue-light phone: the button's chirp, then the line ringing out.
  callbox(o, t, r) {
    for (let i = 0; i < 3; i++) this._tone(o, { type: 'square', f0: (i % 2 ? 1400 : 950) * r, t: t + i * 0.16, dur: 0.12, gain: 0.07 });
    for (const k of [0, 1.1]) {
      for (const f of [440, 480]) this._tone(o, { f0: f * r, t: t + 0.6 + k, dur: 0.8, gain: 0.07, attack: 0.02 });
    }
    return 2.6;
  },
  thwip(o, t, r) {
    this._hiss(o, { f0: 3400 * r, f1: 700, q: 2, t, dur: 0.14, gain: 0.45, attack: 0.002 });
    this._tone(o, { f0: 1400 * r, f1: 350, t, dur: 0.1, gain: 0.1 });
    return 0.15;
  },
  webRelease(o, t, r) {
    this._hiss(o, { type: 'highpass', f0: 3000, t, dur: 0.05, gain: 0.25 });
    this._tone(o, { f0: 600 * r, f1: 950 * r, t, dur: 0.07, gain: 0.08 });
    return 0.08;
  },
  whoosh(o, t, r) {
    this._hiss(o, { f0: 350 * r, q: 1.2, t, dur: 0.55, gain: 0.4, attack: 0.18 });
    this._hiss(o, { f0: 1200 * r, f1: 500, q: 1.5, t: t + 0.05, dur: 0.45, gain: 0.15, attack: 0.15 });
    return 0.56;
  },
  zip(o, t, r) {
    this._tone(o, { type: 'sawtooth', f0: 300 * r, f1: 1700 * r, t, dur: 0.18, gain: 0.07 });
    this._hiss(o, { f0: 1500, f1: 5000, q: 3, t, dur: 0.18, gain: 0.15 });
    return 0.2;
  },
  boost(o, t, r) {
    this._hiss(o, { type: 'lowpass', f0: 300, f1: 2400, t, dur: 0.45, gain: 0.3, attack: 0.08 });
    this._tone(o, { type: 'sawtooth', f0: 90 * r, f1: 220 * r, t, dur: 0.42, gain: 0.08 });
    return 0.46;
  },
  skid(o, t, r) {
    const g = this._hiss(o, { f0: 2600 * r, q: 7, t, dur: 0.55, gain: 0.3, attack: 0.02 });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 23;
    const d = this._gain(0.12, g.gain);
    lfo.connect(d);
    lfo.start(t);
    lfo.stop(t + 0.56);
    return 0.56;
  },
  pickup(o, t, r) {
    [880, 1175, 1568, 2093].forEach((f, i) => this._tone(o, { type: 'triangle', f0: f * r, t: t + i * 0.055, dur: 0.22, gain: 0.16 }));
    this._tone(o, { type: 'square', f0: 2093 * r, t: t + 0.22, dur: 0.25, gain: 0.04 });
    return 0.5;
  },
  success(o, t, r) {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(o, { type: 'square', f0: f * r, t: t + i * 0.09, dur: i === 3 ? 0.55 : 0.16, gain: 0.08 }));
    [523, 659, 784, 1047].forEach((f, i) => this._tone(o, { type: 'triangle', f0: f * r, t: t + i * 0.09, dur: 0.4, gain: 0.1 }));
    return 0.9;
  },
  fail(o, t, r) {
    this._tone(o, { type: 'sawtooth', f0: 330 * r, f1: 300 * r, t, dur: 0.28, gain: 0.1 });
    this._tone(o, { type: 'sawtooth', f0: 262 * r, f1: 160 * r, t: t + 0.3, dur: 0.55, gain: 0.1, slide: 0.8 });
    return 0.9;
  },
  honk(o, t, r) {
    const lp = this._filter('lowpass', 2200, 0.8, o);
    for (const f of [405, 510]) this._tone(lp, { type: 'square', f0: f * r, t, dur: 0.38, gain: 0.12, attack: 0.01 });
    return 0.4;
  },
  siren(o, t, r) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const f = osc.frequency;
    f.setValueAtTime(700 * r, t);
    f.linearRampToValueAtTime(1350 * r, t + 0.22);
    f.linearRampToValueAtTime(700 * r, t + 0.42);
    f.linearRampToValueAtTime(1350 * r, t + 0.64);
    f.linearRampToValueAtTime(800 * r, t + 0.85);
    const g = this._gain(0, o);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.03);
    g.gain.setValueAtTime(0.12, t + 0.75);
    g.gain.linearRampToValueAtTime(0, t + 0.88);
    osc.connect(this._filter('lowpass', 2600, 0.7, g));
    osc.start(t);
    osc.stop(t + 0.9);
    return 0.9;
  },
  // The Holland plant's steam whistle: a breathy chord that rises into pitch, holds, sags off.
  whistle(o, t, r) {
    const ctx = this.ctx;
    const end = t + 2.6;
    const g = this._gain(0, o);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.4, t + 0.35);
    g.gain.setValueAtTime(0.4, t + 2.0);
    g.gain.linearRampToValueAtTime(0, end);
    for (const f of [392, 494, 587]) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(f * r * 0.78, t);
      osc.frequency.exponentialRampToValueAtTime(f * r, t + 0.45);
      osc.frequency.setValueAtTime(f * r, t + 2.0);
      osc.frequency.exponentialRampToValueAtTime(f * r * 0.94, end);
      const og = this._gain(0.14, g);
      osc.connect(og);
      osc.start(t);
      osc.stop(end + 0.02);
    }
    const breath = this._filter('bandpass', 900, 3, this._gain(0.5, g));
    breath.frequency.setValueAtTime(600, t);
    breath.frequency.exponentialRampToValueAtTime(1100, t + 0.45);
    this._noise(t, 2.62, breath);
    this._hiss(o, { type: 'highpass', f0: 3000, t, dur: 0.5, gain: 0.12, attack: 0.05 });
    return 2.65;
  },
  smoke(o, t, r) {
    this._tone(o, { f0: 160 * r, f1: 70, t, dur: 0.12, gain: 0.35 });
    this._hiss(o, { f0: 2200 * r, f1: 700, q: 0.8, t, dur: 2.2, gain: 0.35, attack: 0.05 });
    return 2.25;
  },
  rocket(o, t, r) {
    this._hiss(o, { type: 'bandpass', f0: 500 * r, f1: 2600 * r, q: 0.9, t, dur: 0.9, gain: 0.5, attack: 0.03 });
    this._tone(o, { type: 'sawtooth', f0: 140 * r, f1: 60, t, dur: 0.5, gain: 0.12 });
    return 0.92;
  },
  boom(o, t, r) {
    this._tone(o, { f0: 110 * r, f1: 28, t, dur: 0.9, gain: 0.8 });
    this._hiss(o, { type: 'lowpass', f0: 1800 * r, f1: 180, t, dur: 1.5, gain: 0.7, attack: 0.004 });
    this._hiss(o, { f0: 3000, f1: 800, q: 0.7, t, dur: 0.35, gain: 0.3, attack: 0.002 });
    return 1.55;
  },
  cough(o, t, r) {
    for (let i = 0; i < 2; i++) this._hiss(o, { f0: 750 * r, f1: 420 * r, q: 1.6, t: t + i * 0.22, dur: 0.14, gain: 0.4, attack: 0.01 });
    return 0.4;
  },
  splash(o, t, r) {
    this._hiss(o, { type: 'lowpass', f0: 2600 * r, f1: 250, t, dur: 0.8, gain: 0.5, attack: 0.01 });
    for (let i = 0; i < 4; i++) this._tone(o, { f0: 500 + Math.random() * 700, f1: 1400, t: t + 0.15 + i * 0.08, dur: 0.06, gain: 0.05 });
    return 0.82;
  },
  cheer(o, t, r) {
    const g = this._gain(0, o);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.4);
    g.gain.setValueAtTime(0.5, t + 1.3);
    g.gain.linearRampToValueAtTime(0, t + 2.2);
    for (const f of [700, 1100, 1700, 2500]) {
      const bp = this._filter('bandpass', f * r, 4, g);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 3 + Math.random() * 5;
      lfo.connect(this._gain(f * 0.15, bp.frequency));
      lfo.start(t);
      lfo.stop(t + 2.25);
      this._noise(t, 2.25, bp);
    }
    return 2.3;
  },
  ui(o, t, r) {
    this._tone(o, { f0: 740 * r, f1: 990 * r, t, dur: 0.06, gain: 0.07 });
    return 0.07;
  },
  click(o, t) {
    this._hiss(o, { type: 'highpass', f0: 4000, t, dur: 0.025, gain: 0.15, attack: 0.001 });
    return 0.03;
  },
  // ambient only
  bird(o, t, r) {
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 2600 * r;
    for (let i = 0; i < n; i++) this._tone(o, { f0: base, f1: base * 1.45, t: t + i * 0.13, dur: 0.07, gain: 0.05, attack: 0.01 });
    return n * 0.13 + 0.1;
  },
};

// Each loop builder wires sources into L.out and sets L.setRate(rate, t).
const LOOPS = {
  // Ramblin' Wreck: a lumpy four-cylinder putter
  engine(L) {
    const lp = this._filter('lowpass', 520, 1.2, null);
    const am = this._gain(0.6, lp);
    lp.connect(L.out);
    const a = this._osc(L, 'sawtooth', 38, am);
    const b = this._osc(L, 'square', 19, am);
    const putt = this._gain(0.4, am.gain);
    const lfo = this._osc(L, 'square', 13, putt);
    L.setRate = (r, t) => {
      a.frequency.setTargetAtTime(32 + 48 * r, t, 0.08);
      b.frequency.setTargetAtTime(16 + 24 * r, t, 0.08);
      lfo.frequency.setTargetAtTime(9 + 30 * r, t, 0.08);
      lp.frequency.setTargetAtTime(380 + 700 * r, t, 0.1);
    };
  },
  // electric scooter: motor whine + tyre hiss
  scooter(L) {
    const bp = this._filter('bandpass', 700, 2, L.out);
    const a = this._osc(L, 'sine', 220, bp);
    const b = this._osc(L, 'sawtooth', 440, this._gain(0.15, bp));
    const hiss = this._filter('bandpass', 2500, 1, this._gain(0.25, L.out));
    this._noiseLoop(L, hiss);
    L.setRate = (r, t) => {
      a.frequency.setTargetAtTime(160 + 520 * r, t, 0.08);
      b.frequency.setTargetAtTime(320 + 1040 * r, t, 0.08);
      bp.frequency.setTargetAtTime(400 + 1600 * r, t, 0.08);
    };
  },
  // bike freewheel tick
  chain(L) {
    const tick = this._gain(0, L.out);
    this._noiseLoop(L, this._filter('bandpass', 4200, 3, tick));
    const lfo = this._osc(L, 'square', 10, this._gain(0.5, tick.gain));
    L.setRate = (r, t) => lfo.frequency.setTargetAtTime(4 + 22 * r, t, 0.1);
  },
  wind(L) {
    const lp = this._filter('lowpass', 500, 0.8, L.out);
    this._noiseLoop(L, lp);
    L.setRate = (r, t) => lp.frequency.setTargetAtTime(250 + 1800 * Math.min(1.5, r), t, 0.1);
  },
  // helicopter: low filtered noise chopped by the blades, over a deep thump
  rotor(L) {
    const chop = this._gain(0.35, L.out);
    const lp = this._filter('lowpass', 260, 1.4, chop);
    this._noiseLoop(L, lp);
    const blades = this._osc(L, 'square', 11, this._gain(0.32, chop.gain));
    const thump = this._gain(0.25, L.out);
    const low = this._osc(L, 'sine', 48, thump);
    const beat = this._osc(L, 'sine', 11, this._gain(0.22, thump.gain));
    L.setRate = (r, t) => {
      blades.frequency.setTargetAtTime(10 * r, t, 0.2);
      beat.frequency.setTargetAtTime(10 * r, t, 0.2);
      low.frequency.setTargetAtTime(44 * r, t, 0.2);
      lp.frequency.setTargetAtTime(200 + 160 * r, t, 0.2);
    };
  },
  // two-tone wail
  siren(L) {
    const lp = this._filter('lowpass', 2600, 0.7, L.out);
    const osc = this._osc(L, 'sawtooth', 950, lp);
    const lfo = this._osc(L, 'sine', 0.35, this._gain(330, osc.frequency));
    L.setRate = (r, t) => lfo.frequency.setTargetAtTime(0.3 * r, t, 0.2);
  },
};
