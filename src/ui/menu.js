// Pause menu: Resume · Controls · Settings · Avatar · Stats · Achievements · Photo mode · Credits.
// Built once; each tab's content is (re)rendered only when the tab is shown.
import { bus } from '../core/events.js';
import { MPH } from '../core/math.js';
import { fmtTime, MISSIONS } from '../game/missions.js';
import { formatHour } from '../game/timeofday.js';
import { AvatarEditor, saveAvatar } from './avatar.js';
import { BRAND_MARK, emojiIcon, icon, MISSION_ICONS, modeIcon } from './icons.js';

export const GENERAL_CONTROLS = [
  ['W A S D', 'Move / steer'],
  ['Mouse', 'Look around (click to capture)'],
  ['Wheel', 'Camera zoom'],
  ['F / V', 'First / third person (any time, even mid-swing)'],
  ['Shift', 'Sprint / boost'],
  ['Space', 'Jump · hop · handbrake · web'],
  ['Click', 'Web where you look (Swing)'],
  ['Q / R-Click', 'Web-zip where you look (Swing)'],
  ['G', 'Glide (Swing, hold in the air)'],
  ['1 – 6', 'Walk · Scooter · Bike · Wreck · Swing · Drone'],
  ['Tab', 'Next ride'],
  ['E', 'Interact · get on / off · cars · buses · blue-light phones · grab a GTPD helicopter’s skid (Swing)'],
  ['H', 'Horn (in rides) · help (on foot)'],
  ['M', 'Campus map'],
  ['B', 'Stinger bus tracker'],
  ['P', 'Photo mode'],
  ['X', 'Smoke bomb (hides you from GTPD)'],
  ['Z', 'Missile (at a GTPD helicopter you hold the crosshair on)'],
  ['T', 'Time of day'],
  ['N', 'Mute sound'],
  ['Backspace', 'Abandon mission'],
  ['Esc', 'Pause & settings'],
];

/** Typical controls per ride (the ride's own on-screen hint has the details). */
export const MODE_HELP = {
  walk: ['<kbd>WASD</kbd> walk', '<kbd>Shift</kbd> sprint', '<kbd>Space</kbd> jump', '<kbd>E</kbd> interact · get in a car', 'On a court, pitch, diamond or track where people play: <kbd>E</kbd> joins the game, <kbd>Space</kbd> swings, kicks, shoots or bats', 'Some doors stand open (the Peterson Hall lobby, the West Village dining hall): walk in. Rides stay outside'],
  scooter: ['<kbd>W</kbd>/<kbd>S</kbd> throttle / brake, then reverse', '<kbd>A</kbd>/<kbd>D</kbd> steer (lean too hard at speed and you low-side)', '<kbd>Shift</kbd> turbo — drains the battery, braking recharges it', '<kbd>Space</kbd> hop · <kbd>H</kbd> beep'],
  bike: ['<kbd>W</kbd> pedal · <kbd>S</kbd> brake', '<kbd>A</kbd>/<kbd>D</kbd> steer', '<kbd>Shift</kbd> sprint (uses stamina)', '<kbd>Space</kbd> bunny hop · <kbd>H</kbd> bell'],
  wreck: ['<kbd>W</kbd>/<kbd>S</kbd> gas / brake, then reverse', '<kbd>A</kbd>/<kbd>D</kbd> steer', '<kbd>Shift</kbd> overdrive · <kbd>Space</kbd> handbrake drift', '<kbd>H</kbd> ah-OO-gah (hold it for the fight song)'],
  swing: [
    'Aim with the camera: the web sticks where the crosshair points (gold ring), or to the drone when nothing is there (blue ring)',
    'Click, or hold <kbd>Space</kbd> in the air: shoot a web · let go to release (release on the upswing for a boost)',
    'On a web: <kbd>W</kbd> pump · <kbd>S</kbd> brake · <kbd>A</kbd>/<kbd>D</kbd> steer · <kbd>Shift</kbd> reel in',
    '<kbd>Q</kbd> / right click: web-zip where you look · hold <kbd>G</kbd>: glide (look to steer) · <kbd>S</kbd> / <kbd>C</kbd> in free fall: dive',
    'On the ground: tap <kbd>Space</kbd> to jump, hold to charge a super jump · run into a wall to climb it',
    'A web sticks to a GTPD helicopter too: it carries you, and the pilot tries to shake you off',
    'Reel in, and press <kbd>E</kbd> at the top of a swing, level with its skids, to grab one and climb in: the helicopter is yours',
  ],
  drone: ['<kbd>WASD</kbd> fly', '<kbd>Space</kbd> climb · <kbd>C</kbd> descend', '<kbd>Shift</kbd> boost · <kbd>F</kbd> gimbal camera', '<kbd>1</kbd> or <kbd>Tab</kbd> to land and walk', 'GTPD jams take-off at three stars or more'],
  car: ['<kbd>W</kbd>/<kbd>S</kbd> gas / brake, then reverse', '<kbd>A</kbd>/<kbd>D</kbd> steer', '<kbd>Shift</kbd> boost · <kbd>Space</kbd> handbrake', '<kbd>E</kbd> get out · <kbd>H</kbd> horn'],
  heli: ['A stolen GTPD helicopter: <kbd>WASD</kbd> fly · <kbd>Space</kbd> climb · <kbd>C</kbd> descend · <kbd>Shift</kbd> boost', '<kbd>E</kbd> in the air: bail out · landed: get out (<kbd>E</kbd> beside it flies it again)', 'GTPD shoots at it; every hit and every hard knock costs hull, and with none left it goes down', '<kbd>Z</kbd> missiles lock onto helicopters, and onto cruisers when you fly low · <kbd>X</kbd> smoke'],
  busride: ['Ride a Stinger along its real route', '<kbd>B</kbd> tracker: next stops and arrival times', '<kbd>E</kbd> get off at a stop'],
};

const h = (tag, cls, html) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html != null) el.innerHTML = html;
  return el;
};

const TABS = [
  ['resume', 'play', 'Resume'],
  ['controls', 'keyboard', 'Controls'],
  ['settings', 'gear', 'Settings'],
  ['avatar', 'user', 'Avatar'],
  ['stats', 'chart', 'Stats'],
  ['achievements', 'trophy', 'Achievements'],
  ['photo', 'camera', 'Photo mode'],
  ['credits', 'info', 'Credits'],
];

const kbd = (k) => k.split(' / ').map((p) => `<kbd>${p}</kbd>`).join('<i>/</i>');

export class Menu {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.open = false;
    this.el = h('div', 'overlay menu hidden');
    this.el.innerHTML = `
      <div class="menuwrap panel">
        <div class="side">
          <div class="brandrow small">${BRAND_MARK}<div class="brand"><div class="gt">Georgia Tech</div><div class="sim">Paused</div></div></div>
          <nav></nav>
          <div class="sidefoot"><kbd>Esc</kbd> resume</div>
        </div>
        <div class="pane"></div>
      </div>`;
    hud.root.appendChild(this.el);
    this.nav = this.el.querySelector('nav');
    this.pane = this.el.querySelector('.pane');
    this.buttons = {};
    for (const [id, ic, label] of TABS) {
      const b = h('button', `tab${id === 'resume' ? ' primary' : ''}`, `${icon(ic)}<span>${label}</span>`);
      b.addEventListener('click', () => {
        bus.emit('sfx', { name: 'ui' });
        if (id === 'resume') game.resume();
        else if (id === 'photo') game.photo();
        else this.show(id);
      });
      this.nav.appendChild(b);
      this.buttons[id] = b;
    }
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) game.resume();
    });
  }

  toggle(on, tab = 'settings') {
    this.open = on;
    this.el.classList.toggle('hidden', !on);
    if (on) this.show(tab && tab !== 'settings' ? tab : this.tab || tab);
    else this._cleanup();
  }

  show(tab) {
    this._cleanup();
    this.tab = tab;
    for (const id in this.buttons) this.buttons[id].classList.toggle('on', id === tab);
    this.pane.innerHTML = '';
    this.pane.className = `pane pane-${tab}`;
    this.pane.scrollTop = 0;
    this[`_${tab}`]?.();
  }

  _cleanup() {
    this._editor?.dispose();
    this._editor = null;
  }

  _controls() {
    const p = this.world.player;
    const modes = p.modeList.filter((m) => m.selectable || MODE_HELP[m.name]).filter((m) => m.name !== 'tumble');
    this.pane.innerHTML = `
      <h2>Controls</h2>
      <div class="keysgrid">${GENERAL_CONTROLS.map(([k, d]) => `<div>${kbd(k)}<span>${d}</span></div>`).join('')}</div>
      <h4>Rides</h4>
      <div class="modehelp">${modes
        .map((m) => {
          const live = p.mode === m ? m.hud?.()?.hint : '';
          const lines = MODE_HELP[m.name] || [];
          return `<div class="mh${p.mode === m ? ' cur' : ''}"><div class="mt">${modeIcon(m)}<b>${m.label}</b>${m.key ? `<kbd>${m.key.replace('Digit', '')}</kbd>` : '<small>via E</small>'}</div>
            <ul>${lines.map((l) => `<li>${l}</li>`).join('')}${live ? `<li class="live">${live}</li>` : ''}</ul></div>`;
        })
        .join('')}</div>
      ${this.world.isMobile || this.game.touch ? '<p class="note">On touch screens: the left stick moves, drag the right side to look, and the buttons on the right jump, boost, use, switch view and change ride; while swinging, Zip and Glide buttons appear.</p>' : ''}`;
  }

  _settings() {
    const g = this.game;
    const s = this.world.settings;
    const pane = this.pane;
    pane.innerHTML = '<h2>Settings</h2>';
    let group;
    const section = (title) => {
      pane.appendChild(h('h4', '', title));
      group = pane.appendChild(h('div', 'group'));
    };
    const row = (label, control, sub = '') => {
      const r = h('div', 'row', `<span>${label}${sub ? `<small>${sub}</small>` : ''}</span>`);
      r.appendChild(control);
      group.appendChild(r);
      return r;
    };
    const toggle = (on, apply) => {
      const b = h('button', `switch${on ? ' on' : ''}`, '<i></i>');
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(!!on));
      b.addEventListener('click', () => {
        const v = !b.classList.contains('on');
        b.classList.toggle('on', v);
        b.setAttribute('aria-checked', String(v));
        apply(v);
        bus.emit('sfx', { name: 'click' });
      });
      return b;
    };
    const slider = (min, max, step, value, apply, fmt = (v) => v) => {
      const wrap = h('span', 'slider');
      const i = h('input');
      i.type = 'range';
      i.min = min;
      i.max = max;
      i.step = step;
      i.value = value;
      const out = h('output', '', fmt(+value));
      const fill = () => i.style.setProperty('--p', `${((i.value - min) / (max - min)) * 100}%`);
      fill();
      i.addEventListener('input', () => {
        out.textContent = fmt(+i.value);
        fill();
        apply(+i.value);
      });
      // show a value that something else changed (the clock, when the cycle is switched off)
      wrap.show = (v) => {
        i.value = v;
        out.textContent = fmt(+i.value);
        fill();
      };
      wrap.append(i, out);
      return wrap;
    };
    const select = (opts, value, apply) => {
      const wrap = h('span', 'seg');
      for (const [v, label] of opts) {
        const b = h('button', v === value ? 'on' : '', label);
        b.addEventListener('click', () => {
          for (const c of wrap.children) c.classList.toggle('on', c === b);
          apply(v);
          bus.emit('sfx', { name: 'click' });
        });
        wrap.appendChild(b);
      }
      return wrap;
    };
    section('Graphics');
    row('Visual effects', toggle(s.effects !== false, (v) => g.set('effects', v)), 'Bloom, colour grading and other post-processing');
    row('Shadows', toggle(s.shadows, (v) => g.set('shadows', v)));
    row('Render scale', select([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']], s.renderScale, (v) => g.set('renderScale', v)), 'Auto adapts to keep 60 fps');
    section('Camera & controls');
    row('Mouse sensitivity', slider(0.3, 2.5, 0.05, s.sensitivity, (v) => g.set('sensitivity', v), (v) => `${v.toFixed(2)}×`));
    row('Invert Y', toggle(s.invertY, (v) => g.set('invertY', v)));
    row('Auto-centre camera', toggle(!!s.autoCenter, (v) => g.set('autoCenter', v)), 'Camera eases back behind you on rides');
    row('Controls panel', toggle(s.showControls !== false, (v) => g.set('showControls', v)), 'Keys for what you are doing, bottom right');
    section('Sound');
    row('Master volume', slider(0, 1, 0.05, s.volume, (v) => g.set('volume', v), (v) => `${Math.round(v * 100)}%`));
    row('Mute', toggle(s.muted, (v) => g.set('muted', v)), 'Shortcut: N');
    section('World');
    const hour = slider(0, 23.75, 0.25, this.world.time.hour, (v) => g.set('hour', v), formatHour);
    row('Time of day', hour);
    row('Day / night cycle', toggle(s.cycle, (v) => {
      g.set('cycle', v);
      hour.show(this.world.time.hour);
    }), 'Off: the clock stays at the time above. Switched off after dark, it goes back to daytime.');
    row('Crowd density', slider(0, 1.5, 0.05, s.npcDensity, (v) => g.set('npcDensity', v), (v) => `${Math.round(v * 100)}%`));
    row('Traffic density', slider(0, 1.5, 0.05, s.trafficDensity, (v) => g.set('trafficDensity', v), (v) => `${Math.round(v * 100)}%`));
    section('Progress');
    const reset = h('button', 'btn danger', 'Reset progress');
    reset.addEventListener('click', () => {
      if (reset.dataset.armed) {
        g.resetProgress();
        reset.textContent = 'Progress reset';
        delete reset.dataset.armed;
      } else {
        reset.dataset.armed = '1';
        reset.textContent = 'Click again to confirm';
      }
    });
    row('Reset progress', reset, 'Achievements, best times, T tokens');
  }

  _avatar() {
    const ch = this.world.player.character;
    this._editor = new AvatarEditor(this.pane, {
      title: 'Avatar',
      subtitle: 'Saved automatically · the swing suit is worn over this look',
      onChange: (look) => {
        ch.applyAvatar(look);
        this._saveSoon(look);
      },
    });
  }

  _saveSoon(look) {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => saveAvatar(look), 300);
  }

  _stats() {
    const w = this.world;
    const p = w.player;
    const prog = this.game.progress.data;
    const st = p.stats;
    const mi = (m) => `${(m / 1609.34).toFixed(2)} mi`;
    const L = prog.life;
    const hms = (s) => `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
    const rides = p.modeList.filter((m) => m.selectable || st.byMode[m.name]);
    const maxD = Math.max(1, ...rides.map((m) => st.byMode[m.name] || 0));
    const byMode = rides
      .map((m) => `<div class="bar"><span class="bl">${modeIcon(m)}${m.label}</span><span class="bt"><i style="width:${((st.byMode[m.name] || 0) / maxD) * 100}%"></i></span><b>${mi(st.byMode[m.name] || 0)}</b></div>`)
      .join('');
    const pois = w.pois;
    const ach = this.game.progress.list();
    const stat = (ic, v, label) => `<div class="stat">${icon(ic)}<b>${v}</b><span>${label}</span></div>`;
    this.pane.innerHTML = `
      <h2>Stats</h2>
      <div class="statgrid">
        ${stat('route', mi(st.distance), 'this session')}
        ${stat('map', mi(L.distance), 'all time')}
        ${stat('boost', `${Math.round(Math.max(st.topSpeed, L.topSpeed) * MPH)} mph`, 'top speed')}
        ${stat('clock', hms(L.playtime), 'play time')}
        ${stat('swap', L.crashes, 'wipeouts')}
        ${stat('police', L.redLights, 'red lights run')}
        ${stat('police', L.escapes, 'GTPD escapes')}
        ${stat('trophy', `$${Math.round(L.bestFine).toLocaleString('en-US')}`, 'biggest fine')}
        ${stat('clock', `${Math.floor(L.longestEvade / 60)}:${String(Math.floor(L.longestEvade % 60)).padStart(2, '0')}`, 'longest chase')}
        ${stat('token', `${this.game.collectibles?.count ?? 0}/${this.game.collectibles?.total ?? 0}`, "golden T's")}
        ${stat('star', `${pois?.discoveredCount ?? 0}/${pois?.total ?? '–'}`, 'landmarks')}
        ${stat('trophy', `${ach.filter((a) => a.unlocked).length}/${ach.length}`, 'achievements')}
      </div>
      <h4>Distance by ride (this session)</h4>
      <div class="bars">${byMode}</div>
      <h4>Missions</h4>
      <div class="kv">${MISSIONS.map((m) => {
        const best = prog.best[m.id];
        const medal = prog.medals[m.id];
        const ok = this.game.missions?.get(m.id);
        return `<div><span>${icon(MISSION_ICONS[m.id] || 'flag')}${m.title}${ok ? '' : ' <small>(unavailable)</small>'}</span><b>${best ? `<span class="medal ${medal || ''}">${icon('medal')}</span>${fmtTime(best)}` : '<small>—</small>'}</b></div>`;
      }).join('')}</div>`;
  }

  _achievements() {
    const list = this.game.progress.list().sort((a, b) => b.unlocked - a.unlocked);
    const n = list.filter((a) => a.unlocked).length;
    this.pane.innerHTML = `<h2>Achievements <small>${n} / ${list.length}</small></h2>
      <div class="achprog"><i style="width:${(n / Math.max(1, list.length)) * 100}%"></i></div>
      <div class="achgrid">${list
        .map((a) => a.unlocked
          ? `<div class="ach on"><span class="ai">${emojiIcon(a.icon) || `<span class="emoji">${a.icon}</span>`}</span><div><b>${a.title}</b><small>${a.text}</small></div></div>`
          : `<div class="ach"><span class="ai">${icon('lock')}</span><div><b>Locked</b><small>Keep exploring</small></div></div>`)
        .join('')}</div>`;
  }

  _credits() {
    this.pane.innerHTML = `
      <h2>Credits</h2>
      <p>A love letter to the Georgia Tech campus, Tech Square and Midtown Atlanta — built in the browser with three.js and procedural everything: no downloaded models, textures or audio.</p>
      <h4>Data</h4>
      <p>Map data © <b>OpenStreetMap</b> contributors, available under the Open Database License (ODbL).<br>
      Elevation: USGS 3DEP via Mapzen / AWS Terrain Tiles.</p>
      <h4>Music</h4>
      <p>"Ramblin' Wreck from Georgia Tech" is sung to the 19th-century tune "Son of a Gambolier" (public domain), played here as a homemade chiptune.</p>
      <h4>Disclaimer</h4>
      <p class="note">This is an unofficial <b>fan project</b> and is <b>not affiliated with, sponsored or endorsed by the Georgia Institute of Technology</b>. Names of buildings and places come from public map data. Please don't actually steal the T.</p>`;
  }
}
