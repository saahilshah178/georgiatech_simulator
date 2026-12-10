// The game layer: settings, time of day, progress + achievements, missions, collectibles,
// easter eggs, and the menus / map / photo mode / touch controls that sit on top of the HUD.
//
//   world.game = { progress, time, missions, collectibles, pause(), resume(), toggleMap(), toggleTransloc(),
//                  photo(), set(k, v), fastTravel(x, z) }
//
// Keys: Esc pause menu · M map · B bus tracker · P photo mode (all three freeze the world) · T time · N mute
import { bus } from '../core/events.js';
import { esc } from '../ui/html.js';
import { input, requestPointerLock } from '../core/input.js';
import { BigMap } from '../ui/bigmap.js';
import { HelpOverlay } from '../ui/help.js';
import { Menu } from '../ui/menu.js';
import { TouchControls } from '../ui/touch.js';
import { Transloc } from '../ui/transloc.js';
import { Collectibles } from './collectibles.js';
import { EasterEggs } from './easter.js';
import { Missions } from './missions.js';
import { PhotoMode } from './photo.js';
import { Progress } from './progress.js';
import { SavedSpot } from './resume.js';
import { loadSettings, saveSettings } from './settings.js';
import { TimeOfDay } from './timeofday.js';

const BASE_SENSITIVITY = 0.0026;
const RENDER_SCALES = { low: 0.75, medium: 1.0 };

export function createGame(world) {
  return new Game(world);
}

class Game {
  constructor(world) {
    this.world = world;
    this.hud = world.hud;
    loadSettings(world);
    this.progress = new Progress(world);
    this.time = new TimeOfDay(world);
    this.collectibles = new Collectibles(world, this.progress);
    this.missions = new Missions(world, this.progress, this.hud);
    this.easter = new EasterEggs(world, this.progress);
    this.menu = new Menu(world, this, this.hud);
    this.map = new BigMap(world, this, this.hud);
    this.transloc = new Transloc(world, this, this.hud);
    this.help = new HelpOverlay(world, this.hud);
    this.photoMode = new PhotoMode(world, this.hud, () => this._relock());
    this.savedSpot = new SavedSpot(world, world.resumed);
    if (world.isMobile || world.params.has('touch')) this.touch = new TouchControls(world, this, this.hud);

    this.collectibles.onChange = (n, t) => this.hud.setCounts(n, t);
    this.hud.setCounts(this.collectibles.count, this.collectibles.total);
    this._applied = false;
    this._hornT = 0;
    this._idleT = 0;
    this._suggestT = 40;
    this._suggestI = 0;
    this._onboardT = 0;
    this._swallow = null;

    this._bindKeys();
    bus.on('player:mode', (e) => this._modeHint(e));
    bus.on('game:start', () => {
      this._applySettings();
      this._onboardT = 1.5;
    });
    bus.on('poi:discovered', () => {
      if (this.progress.data.onboard === 2) this._advanceOnboarding();
    });
  }

  // ── settings ────────────────────────────────────────────────────────────────────────────
  _applySettings() {
    const w = this.world;
    const s = w.settings;
    w.sky?.setShadows(!!s.shadows);
    if (w.cameraRig) {
      w.cameraRig.sensitivity = BASE_SENSITIVITY * s.sensitivity;
      w.cameraRig.invertY = !!s.invertY;
    }
    this._applyRenderScale();
    this.hud.setMuted(s.muted);
    this._applied = true;
  }

  _applyRenderScale() {
    const q = this.world.quality;
    if (!q || this.world.params.has('ratio')) return;
    const v = this.world.settings.renderScale;
    q.auto = v === 'auto';
    if (v === 'high') q.setRatio(q.maxRatio);
    else if (RENDER_SCALES[v]) q.setRatio(RENDER_SCALES[v]);
  }

  /** Change one setting, apply it and persist. */
  set(key, value) {
    const w = this.world;
    const s = w.settings;
    if (key === 'hour') {
      this.time.set(value);
      return;
    }
    if (key === 'cycle') {
      this.time.setCycle(value);
      return;
    }
    s[key] = value;
    switch (key) {
      case 'shadows':
        w.sky?.setShadows(value);
        if (w.quality) w.quality.lowTriggered = !value;
        break;
      case 'renderScale':
        this._applyRenderScale();
        break;
      case 'sensitivity':
        if (w.cameraRig) w.cameraRig.sensitivity = BASE_SENSITIVITY * value;
        break;
      case 'invertY':
        if (w.cameraRig) w.cameraRig.invertY = value;
        break;
      case 'volume':
        w.audio?.setVolume(value);
        break;
      case 'muted':
        w.audio?.applyVolume();
        this.hud.setMuted(value);
        break;
      case 'npcDensity':
        w.npcs?.setDensity?.(value);
        break;
      case 'trafficDensity':
        w.traffic?.setDensity?.(value);
        break;
      default:
    }
    saveSettings(w);
  }

  resetProgress() {
    this.progress.reset();
    this.collectibles.reset();
    this.savedSpot.clear();
    bus.emit('toast', { text: 'Progress reset — fresh start, freshman', icon: '🔄' });
  }

  // ── pause / menus ───────────────────────────────────────────────────────────────────────
  pause(tab) {
    const w = this.world;
    if (!w.started || this.photoMode.active) return;
    if (this.map.open) this.map.toggle(false);
    if (this.transloc.open) this.transloc.toggle(false);
    w.paused = true;
    input.releaseAll();
    w.audio?.duck(true);
    this.menu.toggle(true, tab);
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  resume() {
    const w = this.world;
    this.menu.toggle(false);
    if (this.map.open) this.map.toggle(false);
    if (this.transloc.open) this.transloc.toggle(false);
    w.paused = false;
    w.audio?.duck(false);
    this._relock();
  }

  _relock() {
    const w = this.world;
    if (!w.isMobile) requestPointerLock(w.canvas);
  }

  toggleMap(on = !this.map.open) {
    const w = this.world;
    if (!w.started || this.photoMode.active) return;
    if (on) {
      if (this.menu.open) this.menu.toggle(false);
      if (this.transloc.open) this.transloc.toggle(false);
      w.paused = true;
      input.releaseAll();
      w.audio?.duck(true);
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.map.toggle(true);
      bus.emit('sfx', { name: 'ui' });
    } else {
      this.map.toggle(false);
      this.resume();
    }
  }

  /** The bus tracker: pauses the player like the map does, but keeps the buses running (see Transloc.tick). */
  toggleTransloc(on = !this.transloc.open) {
    const w = this.world;
    if (!w.started || this.photoMode.active) return;
    if (on) {
      if (this.menu.open) this.menu.toggle(false);
      if (this.map.open) this.map.toggle(false);
      w.paused = true;
      input.releaseAll();
      w.audio?.duck(true);
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.transloc.toggle(true);
      bus.emit('sfx', { name: 'ui' });
    } else {
      this.transloc.toggle(false);
      this.resume();
    }
  }

  photo() {
    if (!this.world.started) return;
    if (this.menu.open) this.menu.toggle(false);
    if (this.map.open) this.map.toggle(false);
    if (this.transloc.open) this.transloc.toggle(false);
    input.releaseAll();
    this.world.audio?.duck(true);
    this.photoMode.enter();
  }

  /** Why fast travel is off right now, or ''. GTPD does not let you vanish once the pursuit is serious. */
  travelBlocked() {
    if (this.missions.active) return 'Finish your mission first';
    if ((this.world.traffic?.wanted?.stars || 0) >= 3) return 'No fast travel at 3 stars or more';
    return '';
  }

  fastTravel(x, z, name) {
    const p = this.world.player;
    if (!p || this.travelBlocked()) return;
    if (p.locked) p.setMode('walk');
    p.teleport(x, z, p.heading);
    this.toggleMap(false);
    bus.emit('sfx', { name: 'whoosh' });
    bus.emit('toast', { text: `Fast travelled to ${esc(name)}`, icon: '🧭', time: 2 });
  }

  _bindKeys() {
    const w = this.world;
    // keys that must work while the simulation is paused (it doesn't run update())
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F1' || e.code === 'F2') e.preventDefault();
      if (!w.paused || e.repeat) return;
      const c = e.code;
      if (this.photoMode.active) {
        if (c === 'Escape' || c === 'KeyP' || c === 'F2') this.photoMode.exit();
      } else if (this.map.open) {
        if (c === 'KeyM' || c === 'Escape') this.toggleMap(false);
        else if (c === 'KeyB') this.toggleTransloc(true);
      } else if (this.transloc.open) {
        if (c === 'KeyB' || c === 'Escape') this.toggleTransloc(false);
        else if (c === 'KeyM') this.toggleMap(true);
      } else if (this.menu.open) {
        if (c === 'Escape') this.resume();
      }
      this._swallow = c;
    });
    // losing pointer lock (Esc, alt-tab) pauses the game
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && w.started && !w.paused && !this.photoMode.active && !w.isMobile) this.pause();
    });
    window.addEventListener('blur', () => {
      if (w.started && !w.paused && !this.photoMode.active && !w.params.has('autostart')) this.pause();
    });
  }

  /** True once per key press (ignores the press that just closed a menu). */
  _key(code) {
    return input.pressed(code) && this._swallow !== code;
  }

  // ── hints ───────────────────────────────────────────────────────────────────────────────
  // (a ride's key bindings are on the always-on controls panel, src/ui/controls.js)
  _modeHint(e) {
    const prog = this.progress;
    const m = e.mode;
    if (!this.world.started || !m?.selectable || prog.data.seenModes[e.name]) return;
    prog.data.seenModes[e.name] = true;
    prog.save();
    if (prog.data.onboard === 1 && e.name !== 'walk') this._advanceOnboarding();
  }

  _onboardingText(step) {
    const mobile = this.world.isMobile || this.touch;
    return [
      mobile ? '👋 <b>1/3</b> Drag the left stick to move · drag the right side to look around' : '👋 <b>1/3</b> Move with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · look with the mouse · <kbd>Shift</kbd> to sprint',
      mobile ? '🛴 <b>2/3</b> Tap <b>⇄ Ride</b> or a slot in the bar to hop on a ride' : '🛴 <b>2/3</b> Press <kbd>2</kbd>–<kbd>5</kbd> (or <kbd>Tab</kbd>) to hop on a ride',
      '📍 <b>3/3</b> Find a landmark — gold dots on the map <kbd>M</kbd> · glowing beacons are missions <kbd>E</kbd>',
    ][step];
  }

  _advanceOnboarding() {
    const prog = this.progress;
    prog.data.onboard++;
    prog.save();
    this._onboardT = 0.6;
    if (prog.data.onboard >= 3) bus.emit('toast', { text: 'You\'re all set — go explore! <kbd>Esc</kbd> for settings', icon: '🐝' });
  }

  _updateOnboarding(dt, w) {
    const prog = this.progress;
    const step = prog.data.onboard;
    if (step >= 3) return;
    if (step === 0 && w.player.stats.distance > 25) {
      this._advanceOnboarding();
      return;
    }
    this._stepT = (this._stepT || 0) + dt;
    if (step === 2 && this._stepT > 60) {
      this._advanceOnboarding();
      return;
    }
    // rides cannot be taken indoors: the ride hint waits until the player is outside
    if (step === 1 && w.interiors?.current) return;
    this._onboardT -= dt;
    if (this._onboardT <= 0 && !this.missions.active) {
      this._onboardT = 14;
      if (this._shownStep !== step) this._stepT = 0;
      this._shownStep = step;
      bus.emit('hint', { text: this._onboardingText(step), time: 8 });
    }
  }

  /** When the player is idle, suggest something to do. */
  _updateSuggestions(dt, w) {
    if (this.missions.active || this.progress.data.onboard < 3) return;
    const p = w.player;
    this._idleT = p.speed < 0.3 ? this._idleT + dt : 0;
    this._suggestT -= dt;
    if (this._idleT < 20 || this._suggestT > 0) return;
    this._suggestT = 75;
    const ideas = [];
    const pois = w.pois;
    if (pois?.total && pois.discoveredCount < pois.total) ideas.push(`Next: discover ${Math.min(3, pois.total - pois.discoveredCount)} more landmarks (${pois.discoveredCount}/${pois.total})`);
    const left = this.collectibles.total - this.collectibles.count;
    if (left > 0) ideas.push(`Next: ${left} golden T's still hidden — try the rooftops`);
    const todo = this.missions.list.find((m) => !this.progress.data.best[m.def.id] && this.missions.available(m));
    if (todo) ideas.push(`Next: try the <b>${todo.def.title}</b> mission — beacons are on the map <kbd>M</kbd>`);
    if (!ideas.length) return;
    bus.emit('hint', { text: `💡 ${ideas[this._suggestI++ % ideas.length]}`, time: 6 });
  }

  // ── per frame ───────────────────────────────────────────────────────────────────────────
  update(dt, world) {
    if (!this._applied && world.quality) this._applySettings();
    const p = world.player;
    if (world.started) {
      if (this._key('Escape')) this.pause();
      else if (this._key('KeyM')) this.toggleMap(true);
      else if (this._key('KeyB')) this.toggleTransloc(true);
      else if (this._key('KeyP') || this._key('F2')) this.photo();
      if (this._key('KeyN')) {
        const muted = world.audio ? world.audio.toggleMute() : (world.settings.muted = !world.settings.muted);
        this.hud.setMuted(muted);
        bus.emit('toast', { text: muted ? 'Sound off' : 'Sound on', icon: muted ? '🔇' : '🔊', time: 1.4 });
      }
      if (this._key('KeyT')) this.time.cyclePreset();
      const onFoot = p.modeName === 'walk' || p.modeName === 'swing';
      if (this._key('F1') || this._key('Slash') || (onFoot && this._key('KeyH'))) this.help.toggle();

      // hold the Wreck's horn for the fight song
      if (p.modeName === 'wreck' && input.down('KeyH')) {
        this._hornT += dt;
        if (this._hornT > 1 && this._hornT - dt <= 1) {
          world.audio?.playFightSong();
          this.progress.unlock('fight_song');
        }
      } else this._hornT = 0;

      this._updateOnboarding(dt, world);
      this._updateSuggestions(dt, world);
    }
    this._swallow = null;
    this.progress.update(dt, world);
    this.time.update(dt, world);
    this.collectibles.update(dt, world);
    this.missions.update(dt, world);
    this.easter.update(dt, world);
    this.help.update(dt);
    this.savedSpot.update(dt);
  }
}
