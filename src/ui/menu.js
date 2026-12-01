// Pause menu: Resume · Controls · Settings · Stats · Achievements · Photo mode · Credits.
// Built once; each tab's content is (re)rendered only when the tab is shown.
import { bus } from '../core/events.js';
import { MPH } from '../core/math.js';
import { fmtTime, MISSIONS } from '../game/missions.js';
import { formatHour } from '../game/timeofday.js';

export const GENERAL_CONTROLS = [
  ['W A S D', 'Move / steer'],
  ['Mouse', 'Look around (click to capture)'],
  ['Shift', 'Sprint / boost'],
  ['Space', 'Jump · hop · handbrake · web'],
  ['1 – 5', 'Walk · Scooter · Bike · Wreck · Swing'],
  ['Tab', 'Next ride'],
  ['E', 'Interact / start mission'],
  ['H', 'Horn (in rides) · help (on foot)'],
  ['M', 'Big map'],
  ['T', 'Time of day'],
  ['N', 'Mute sound'],
  ['F2', 'Photo mode'],
  ['Backspace', 'Abandon mission'],
  ['Esc / P', 'Pause & settings'],
];

/** Typical controls per ride (the ride's own on-screen hint has the details). */
export const MODE_HELP = {
  walk: ['<kbd>WASD</kbd> walk', '<kbd>Shift</kbd> sprint', '<kbd>Space</kbd> jump', '<kbd>E</kbd> interact'],
  scooter: ['<kbd>W</kbd>/<kbd>S</kbd> throttle / brake, then reverse', '<kbd>A</kbd>/<kbd>D</kbd> steer (lean too hard at speed and you low-side)', '<kbd>Shift</kbd> turbo — drains the battery, braking recharges it', '<kbd>Space</kbd> hop · <kbd>H</kbd> beep'],
  bike: ['<kbd>W</kbd> pedal · <kbd>S</kbd> brake', '<kbd>A</kbd>/<kbd>D</kbd> steer', '<kbd>Shift</kbd> sprint (uses stamina)', '<kbd>Space</kbd> bunny hop · <kbd>H</kbd> bell'],
  wreck: ['<kbd>W</kbd>/<kbd>S</kbd> gas / brake, then reverse', '<kbd>A</kbd>/<kbd>D</kbd> steer', '<kbd>Shift</kbd> overdrive · <kbd>Space</kbd> handbrake drift', '<kbd>H</kbd> ah-OO-gah (hold it for the fight song)'],
  swing: [
    'Hold <kbd>Space</kbd> or click in the air: shoot a web · let go to release (release on the upswing for a boost)',
    'On a web: <kbd>W</kbd> pump · <kbd>S</kbd> brake · <kbd>A</kbd>/<kbd>D</kbd> steer · <kbd>Shift</kbd> reel in',
    '<kbd>Q</kbd> / right click: web-zip to the marked ledge · hold <kbd>F</kbd>: glide · <kbd>S</kbd>/<kbd>C</kbd> in free fall: dive',
    'On the ground: tap <kbd>Space</kbd> to jump, hold to charge a super jump · run into a wall to climb it',
  ],
};

const h = (tag, cls, html) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html != null) el.innerHTML = html;
  return el;
};

const TABS = [
  ['resume', '▶', 'Resume'],
  ['controls', '🎮', 'Controls'],
  ['settings', '⚙️', 'Settings'],
  ['stats', '📊', 'Stats'],
  ['achievements', '🏆', 'Achievements'],
  ['photo', '📸', 'Photo mode'],
  ['credits', 'ℹ️', 'Credits'],
];

export class Menu {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.open = false;
    this.el = h('div', 'overlay menu hidden');
    this.el.innerHTML = `
      <div class="menuwrap panel">
        <div class="side">
          <div class="brand small"><div class="gt">GEORGIA <b>TECH</b></div><div class="sim">PAUSED</div></div>
          <nav></nav>
        </div>
        <div class="pane"></div>
      </div>`;
    hud.root.appendChild(this.el);
    this.nav = this.el.querySelector('nav');
    this.pane = this.el.querySelector('.pane');
    this.buttons = {};
    for (const [id, icon, label] of TABS) {
      const b = h('button', `tab${id === 'resume' ? ' primary' : ''}`, `<span>${icon}</span>${label}`);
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
    if (on) this.show(this.tab || tab);
  }

  show(tab) {
    this.tab = tab;
    for (const id in this.buttons) this.buttons[id].classList.toggle('on', id === tab);
    this.pane.innerHTML = '';
    this.pane.scrollTop = 0;
    this[`_${tab}`]?.();
  }

  _controls() {
    const p = this.world.player;
    const modes = p.modeList.filter((m) => m.selectable);
    this.pane.innerHTML = `
      <h2>Controls</h2>
      <div class="grid keysgrid">${GENERAL_CONTROLS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div>
      <h4>Rides</h4>
      <div class="modehelp">${modes
        .map((m) => {
          const live = p.mode === m ? m.hud?.()?.hint : '';
          const lines = MODE_HELP[m.name] || [];
          return `<div class="mh"><div class="mt"><kbd>${m.key.replace('Digit', '')}</kbd> ${m.icon} <b>${m.label}</b></div>
            <ul>${lines.map((l) => `<li>${l}</li>`).join('')}${live ? `<li class="live">${live}</li>` : ''}</ul></div>`;
        })
        .join('')}</div>
      ${this.world.isMobile ? '<p class="note">On touch screens: left stick moves, drag the right side to look, buttons on the right for jump / boost / interact / horn.</p>' : ''}`;
  }

  _settings() {
    const g = this.game;
    const s = this.world.settings;
    const pane = this.pane;
    pane.innerHTML = '<h2>Settings</h2>';
    const row = (label, control, sub = '') => {
      const r = h('div', 'row', `<span>${label}${sub ? `<small>${sub}</small>` : ''}</span>`);
      r.appendChild(control);
      pane.appendChild(r);
      return r;
    };
    const toggle = (on, apply) => {
      const b = h('button', `switch${on ? ' on' : ''}`, '<i></i>');
      b.addEventListener('click', () => {
        const v = !b.classList.contains('on');
        b.classList.toggle('on', v);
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
      i.addEventListener('input', () => {
        out.textContent = fmt(+i.value);
        apply(+i.value);
      });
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
    pane.appendChild(h('h4', '', 'Graphics'));
    row('Shadows', toggle(s.shadows, (v) => g.set('shadows', v)));
    row('Render scale', select([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], s.renderScale, (v) => g.set('renderScale', v)), 'Auto adapts to keep 60 fps');
    pane.appendChild(h('h4', '', 'Controls'));
    row('Mouse sensitivity', slider(0.3, 2.5, 0.05, s.sensitivity, (v) => g.set('sensitivity', v), (v) => `${v.toFixed(2)}×`));
    row('Invert Y', toggle(s.invertY, (v) => g.set('invertY', v)));
    pane.appendChild(h('h4', '', 'Sound'));
    row('Master volume', slider(0, 1, 0.05, s.volume, (v) => g.set('volume', v), (v) => `${Math.round(v * 100)}%`));
    row('Mute', toggle(s.muted, (v) => g.set('muted', v)), 'Shortcut: N');
    pane.appendChild(h('h4', '', 'World'));
    row('Time of day', slider(0, 23.75, 0.25, this.world.time.hour, (v) => g.set('hour', v), formatHour));
    row('Day / night cycle', toggle(s.cycle, (v) => g.set('cycle', v)), 'Off = freeze time');
    row('Crowd density', slider(0, 1.5, 0.05, s.npcDensity, (v) => g.set('npcDensity', v), (v) => `${Math.round(v * 100)}%`));
    row('Traffic density', slider(0, 1.5, 0.05, s.trafficDensity, (v) => g.set('trafficDensity', v), (v) => `${Math.round(v * 100)}%`));
    pane.appendChild(h('h4', '', 'Progress'));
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
    row('Achievements, best times, T tokens', reset);
  }

  _stats() {
    const w = this.world;
    const p = w.player;
    const prog = this.game.progress.data;
    const st = p.stats;
    const mi = (m) => `${(m / 1609.34).toFixed(2)} mi`;
    const L = prog.life;
    const hms = (s) => `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
    const byMode = p.modeList
      .filter((m) => m.selectable)
      .map((m) => `<div><span>${m.icon} ${m.label}</span><b>${mi(st.byMode[m.name] || 0)}</b></div>`)
      .join('');
    const pois = w.pois;
    const ach = this.game.progress.list();
    this.pane.innerHTML = `
      <h2>Stats</h2>
      <div class="statgrid">
        <div class="stat"><b>${mi(st.distance)}</b><span>this session</span></div>
        <div class="stat"><b>${mi(L.distance)}</b><span>all time</span></div>
        <div class="stat"><b>${Math.round(Math.max(st.topSpeed, L.topSpeed) * MPH)} mph</b><span>top speed</span></div>
        <div class="stat"><b>${hms(L.playtime)}</b><span>play time</span></div>
        <div class="stat"><b>${L.crashes}</b><span>wipeouts</span></div>
        <div class="stat"><b>${L.redLights}</b><span>red lights run</span></div>
        <div class="stat"><b>${this.game.collectibles?.count ?? 0}/${this.game.collectibles?.total ?? 0}</b><span>golden T's</span></div>
        <div class="stat"><b>${pois?.discoveredCount ?? 0}/${pois?.total ?? '–'}</b><span>landmarks</span></div>
        <div class="stat"><b>${ach.filter((a) => a.unlocked).length}/${ach.length}</b><span>achievements</span></div>
      </div>
      <h4>Distance by ride (this session)</h4>
      <div class="kv">${byMode}</div>
      <h4>Missions</h4>
      <div class="kv">${MISSIONS.map((m) => {
        const best = prog.best[m.id];
        const medal = { gold: '🥇', silver: '🥈', bronze: '🥉' }[prog.medals[m.id]] || '';
        const ok = this.game.missions?.get(m.id);
        return `<div><span>${m.icon} ${m.title}${ok ? '' : ' <small>(unavailable)</small>'}</span><b>${best ? `${medal} ${fmtTime(best)}` : '—'}</b></div>`;
      }).join('')}</div>`;
  }

  _achievements() {
    const list = this.game.progress.list().sort((a, b) => b.unlocked - a.unlocked);
    const n = list.filter((a) => a.unlocked).length;
    this.pane.innerHTML = `<h2>Achievements <small>${n} / ${list.length}</small></h2>
      <div class="achgrid">${list
        .map((a) => a.unlocked
          ? `<div class="ach on"><span class="ai">${a.icon}</span><div><b>${a.title}</b><small>${a.text}</small></div></div>`
          : '<div class="ach"><span class="ai">🔒</span><div><b>???</b><small>Keep exploring</small></div></div>')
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
