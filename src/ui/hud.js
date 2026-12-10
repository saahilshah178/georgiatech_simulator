import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input, requestPointerLock } from '../core/input.js';
import { MPH } from '../core/math.js';
import facts from '../data/pois.json';
import { AvatarEditor, loadAvatar } from './avatar.js';
import { buildMapLayers, drawPlayerArrow, drawWaypoint, MAP_BG, paintMap } from './bigmap.js';
import { ControlsPanel } from './controls.js';
import { BRAND_MARK, emojiIcon, icon, MODE_ICONS, modeIcon, splitEmoji } from './icons.js';
import { esc, safeHtml } from './html.js';
import { Reticle } from './reticle.js';

const h = (tag, cls, html) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html != null) el.innerHTML = html;
  return el;
};

const START_MODES = [
  ['1', 'walk', 'Walk', 'Sprint, jump, explore'],
  ['2', 'scooter', 'Scooter', 'Zip down the walkways'],
  ['3', 'bike', 'Bike', 'Ferst Drive has hills'],
  ['4', 'wreck', 'The Wreck', '1930 Model A'],
  ['5', 'swing', 'Swing', 'Tech Tower to Midtown'],
  ['6', 'drone', 'Drone', 'Fly anywhere'],
];

const START_CONTROLS = [
  ['WASD', 'Move'],
  ['Mouse', 'Look'],
  ['Shift', 'Boost'],
  ['Space', 'Jump / web'],
  ['E', 'Interact · get in'],
  ['F', 'First person'],
  ['M', 'Map'],
  ['B', 'Bus tracker'],
  ['P', 'Photo mode'],
  ['X', 'Smoke bomb'],
  ['Z', 'Missile (helicopters)'],
  ['Esc', 'Pause'],
];

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const STAR = icon('star');
// speedometer dial: a 270° arc (and a thinner inner one for battery / stamina)
const ARC = (r) => `M ${60 - r * 0.7071} ${60 + r * 0.7071} A ${r} ${r} 0 1 1 ${60 + r * 0.7071} ${60 + r * 0.7071}`;

/** An icon for a toast / hint emoji: the matching SVG, or the emoji in a tile. */
const iconFor = (e) => (e ? emojiIcon(e) || `<span class="emoji">${e}</span>` : '');
/** Swap a leading emoji in some HUD text for its icon. */
const withIcon = (text) => {
  const [e, rest] = splitEmoji(text);
  return e ? `<span class="lead">${iconFor(e)}</span>${safeHtml(rest)}` : safeHtml(text);
};

const _v = new THREE.Vector3();

/** All on-screen UI. Game code talks to it through the event bus ('toast', 'poi:show', 'hint', ...). */
export class Hud {
  constructor(root) {
    this.root = root;
    this.world = null;
    this.tips = facts.tips || [];
    this.waypoint = null;

    // loading screen
    this.loading = h('div', 'screen loading');
    this.loading.innerHTML = `
      <div class="loadcol">
        ${BRAND_MARK}
        <div class="brand"><div class="gt">Georgia Tech</div><div class="sim">Simulator</div></div>
        <div class="bar"><i></i></div>
        <div class="loadmsg">Loading…</div>
        <div class="tip"><b>Did you know</b><span></span></div>
      </div>
      <div class="credit">Map data © OpenStreetMap contributors · A fan project, not affiliated with Georgia Tech</div>`;
    root.appendChild(this.loading);
    this.loadBar = this.loading.querySelector('.bar > i');
    this.loadMsg = this.loading.querySelector('.loadmsg');
    const tipEl = this.loading.querySelector('.tip span');
    const showTip = () => {
      if (this.tips.length) tipEl.textContent = this.randomTip();
    };
    showTip();
    this._tipTimer = setInterval(showTip, 4200);

    // HUD
    this.hud = h('div', 'hud');
    root.appendChild(this.hud);

    const tl = h('div', 'topleft');
    this.clock = h('div', 'clock panel', `<span class="sky">${icon('sun')}</span><span class="t">3:30 PM</span><span class="sep"></span><span class="cmp">N</span><span class="mute hidden">${icon('mute')}</span>`);
    tl.appendChild(this.clock);
    this.clockT = this.clock.querySelector('.t');
    this.skyEl = this.clock.querySelector('.sky');
    this.cmpEl = this.clock.querySelector('.cmp');
    this.muteEl = this.clock.querySelector('.mute');
    this.fpsEl = h('div', 'fps');
    tl.appendChild(this.fpsEl);
    this.chips = h('div', 'chips', `<span class="chip panel tok">${icon('token')}<span>0/0</span></span><span class="chip panel lm hidden">${icon('star', 'gold')}<span>0/0</span></span><span class="chip panel smk hidden" title="Smoke bombs (X)">${icon('smoke')}<span>5</span></span><span class="chip panel msl hidden" title="Missiles (Z)">${icon('missile')}<span>3</span></span>`);
    tl.appendChild(this.chips);
    this.tokChip = this.chips.querySelector('.tok');
    this.tokEl = this.tokChip.querySelector('span');
    this.lmChip = this.chips.querySelector('.lm');
    this.lmEl = this.lmChip.querySelector('span');
    this.smkChip = this.chips.querySelector('.smk');
    this.smkEl = this.smkChip.querySelector('span');
    this.mslChip = this.chips.querySelector('.msl');
    this.mslEl = this.mslChip.querySelector('span');
    this.tracker = h('div', 'tracker panel hidden');
    tl.appendChild(this.tracker);
    this.hud.appendChild(tl);

    this.modebar = h('div', 'modebar panel click');
    this.hud.appendChild(this.modebar);

    this.speedo = h('div', 'speedo panel', `
      <svg class="dial" viewBox="0 0 120 120" aria-hidden="true">
        <path class="trk" d="${ARC(50)}" pathLength="100"/>
        <path class="ticks" d="${ARC(50)}" pathLength="100"/>
        <path class="val" d="${ARC(50)}" pathLength="100"/>
        <path class="trk2 hidden" d="${ARC(41)}" pathLength="100"/>
        <path class="val2 hidden" d="${ARC(41)}" pathLength="100"/>
      </svg>
      <div class="read"><span class="v">0</span><span class="u">mph</span></div>
      <div class="m">Walk</div>
      <div class="gaugeLabel"></div>`);
    this.hud.appendChild(this.speedo);
    this.spV = this.speedo.querySelector('.v');
    this.spM = this.speedo.querySelector('.m');
    this.spG = this.speedo.querySelector('.val');
    this.exT = this.speedo.querySelector('.trk2');
    this.exG = this.speedo.querySelector('.val2');
    this.exL = this.speedo.querySelector('.gaugeLabel');

    this.hint = h('div', 'hint panel');
    this.hud.appendChild(this.hint);
    this._hintT = 0;
    this.controls = new ControlsPanel(this.hud);
    this.reticle = new Reticle(this.hud);

    // top centre: mission direction, then the toast stack
    const tc = h('div', 'topcenter');
    this.arrow = h('div', 'navarrow panel hidden', `<span class="ar">${icon('arrow')}</span><span class="ad"></span>`);
    tc.appendChild(this.arrow);
    this.arrowIcon = this.arrow.querySelector('.ar');
    this.arrowDist = this.arrow.querySelector('.ad');
    this.toasts = h('div', 'toasts');
    tc.appendChild(this.toasts);
    this.hud.appendChild(tc);

    this.center = h('div', 'centerflash');
    this.hud.appendChild(this.center);

    // on-screen waypoint marker
    this.wpEl = h('div', 'wpmark hidden', `<span class="wpd">${icon('waypoint')}</span><span class="wpc">${icon('arrow')}</span><span class="wpt"></span>`);
    this.wpDist = this.wpEl.querySelector('.wpt');
    this.wpChev = this.wpEl.querySelector('.wpc');
    this.hud.appendChild(this.wpEl);

    this.heat = h('div', 'heat hidden');
    this.hud.appendChild(this.heat);
    this.edge = h('div', 'edgeflash');
    root.appendChild(this.edge);

    const mw = h('div', 'mapwrap');
    this.mini = h('div', 'minimap');
    this.miniCanvas = document.createElement('canvas');
    this.mini.appendChild(this.miniCanvas);
    mw.appendChild(this.mini);
    this.where = h('div', 'where panel', `${icon('pin')}<span>Georgia Tech</span>`);
    this.whereT = this.where.querySelector('span');
    mw.appendChild(this.where);
    this.wanted = h('div', 'wanted', `<span class="wl">${icon('police')}</span>${STAR.repeat(5)}`);
    this.wantedStars = [...this.wanted.querySelectorAll(':scope > svg')];
    mw.appendChild(this.wanted);
    this.hud.appendChild(mw);
    this._miniT = 0;
    this._whereT = 0;
    this._chipT = 0;
    this.markers = []; // {x,z,color,label,pulse}

    // landmark info card: fixed to the bottom left on wide screens, under the tracker on phones
    this.card = h('div', 'card panel');
    tl.appendChild(this.card);
    this._cardT = 0;

    this._last = {}; // last values written to the DOM
    this._heatLevel = 0;

    bus.on('toast', (t) => this.toast(t));
    bus.on('hint', (t) => this.showHint(t.text, t.time));
    bus.on('poi:show', (p) => this.showCard(p));
    bus.on('poi:hide', () => this.hideCard());
    bus.on('player:mode', () => this.refreshModes());
    // rides grey out indoors; the place label changes at once
    bus.on('player:interior', () => {
      this.refreshModes();
      this._whereT = 0;
    });
    bus.on('map:marker', (m) => this.markers.push(m));
    bus.on('map:clear', (m) => {
      this.markers = this.markers.filter((k) => k.group !== m.group);
    });
    bus.on('police:chase', (e) => this.setHeat(e.active ? e.level || 1 : 0));
    bus.on('traffic:redlight', () => this.flashEdge('red'));
    bus.on('player:knockdown', () => this.flashEdge('hit'));
    window.addEventListener('resize', () => this._sizeMinimap());
  }

  randomTip() {
    return this.tips[Math.floor(Math.random() * this.tips.length)] || '';
  }

  setLoading(p, msg) {
    this.loadBar.style.width = `${Math.round(p * 100)}%`;
    if (msg) this.loadMsg.textContent = msg;
  }

  showStart(onStart) {
    clearInterval(this._tipTimer);
    const s = h('div', 'screen start');
    s.innerHTML = `
      <div class="startcol">
        <div class="brandrow">${BRAND_MARK}<div class="brand"><div class="gt">Georgia Tech</div><div class="sim">Simulator</div></div></div>
        <p class="tagline">The whole campus, Tech Square and Midtown. Walk it, scoot it, bike it, drive the Wreck, swing it or fly it.</p>
        <div class="cta">
          <button class="play">${icon('play')}<span>Play</span></button>
          <button class="btn ghost edit">${icon('user')}<span>Edit avatar</span></button>
        </div>
        <div class="modes">${START_MODES.map(([k, m, l, d]) => `<div class="mcard"><kbd>${k}</kbd>${MODE_ICONS[m]}<b>${l}</b><small>${d}</small></div>`).join('')}</div>
        <div class="keys">${START_CONTROLS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div>
        <div class="loadtip"><b>Did you know</b><span>${this.randomTip()}</span></div>
      </div>
      <div class="editslot"></div>
      <div class="credit">Map data © OpenStreetMap contributors · Elevation: USGS 3DEP · A fan project, not affiliated with Georgia Tech</div>`;
    this.root.appendChild(s);
    this.startEl = s;
    this.loading.classList.add('fade');
    setTimeout(() => this.loading.remove(), 700);
    const firstTime = !loadAvatar();
    s.querySelector('.edit span').textContent = firstTime ? 'Create avatar' : 'Edit avatar';
    const go = () => {
      this._closeEditor();
      s.classList.add('fade');
      setTimeout(() => s.remove(), 700);
      this.hud.classList.add('on');
      if (this.world && !this.world.isMobile) requestPointerLock(this.world.canvas);
      onStart();
    };
    const edit = (first) => {
      s.classList.add('editing');
      this._editor = new AvatarEditor(s.querySelector('.editslot'), {
        title: first ? 'Create your Yellow Jacket' : 'Your Yellow Jacket',
        subtitle: first ? 'Pick a look. You can change it any time from the pause menu.' : 'Changes show up on your character right away.',
        confirm: first ? 'Start exploring' : 'Save look',
        onChange: (look) => this.world?.player?.character.applyAvatar(look),
        onDone: (look) => {
          this.world?.player?.character.applyAvatar(look);
          if (first) go();
          else {
            this._closeEditor();
            s.querySelector('.edit span').textContent = 'Edit avatar';
          }
        },
        onCancel: () => {
          this.world?.player?.character.applyAvatar(loadAvatar());
          this._closeEditor();
        },
      });
    };
    // first-time players pass through the editor on the way in
    s.querySelector('.play').addEventListener('click', () => (loadAvatar() ? go() : edit(true)));
    s.querySelector('.edit').addEventListener('click', () => edit(!loadAvatar()));
    this._start = go;
    if (this.world?.params.has('autostart')) go();
  }

  _closeEditor() {
    this._editor?.dispose();
    this._editor = null;
    this.startEl?.classList.remove('editing');
  }

  attach(world) {
    this.world = world;
    world.player.character.applyAvatar(loadAvatar());
    this.refreshModes();
    // minimap base layer: the same vector style as the big map, rasterised once (1 px = 1 m)
    const b = world.bounds;
    const S = 1;
    const c = document.createElement('canvas');
    c.width = Math.ceil((b.maxX - b.minX) * S);
    c.height = Math.ceil((b.maxZ - b.minZ) * S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = MAP_BG;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(S, 0, 0, S, -b.minX * S, -b.minZ * S);
    paintMap(ctx, buildMapLayers(world.data), S, { minimap: true });
    this.mapCanvas = c;
    this.mapScale = S;
    this._sizeMinimap();
    world.canvas.addEventListener('click', () => {
      if (world.started && !world.paused && !world.isMobile) requestPointerLock(world.canvas);
    });
    if (world.params.has('fps')) this.showFps = true;
  }

  _sizeMinimap() {
    const css = this.mini.clientWidth || 180;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(css * dpr);
    if (this.miniCanvas.width !== px) {
      this.miniCanvas.width = this.miniCanvas.height = px;
      this._miniCss = css;
    }
  }

  refreshModes() {
    const w = this.world;
    if (!w || !w.player) return;
    const p = w.player;
    const cur = p.mode;
    // while knocked down the bar keeps showing the ride you came off
    const shown = cur && !cur.selectable && cur.name === 'tumble' ? p.modes[p.prevModeName] : cur;
    this.modebar.innerHTML = '';
    for (const m of p.modeList) {
      if (!m.selectable) continue;
      const s = h('button', `slot${shown === m ? ' active' : ''}${m !== cur && p.blockedReason(m) ? ' blocked' : ''}`, `<span class="k">${m.key.replace('Digit', '')}</span>${modeIcon(m)}<span class="l">${m.label}</span>`);
      s.title = `${m.label} (${m.key.replace('Digit', '')})`;
      s.dataset.mode = m.name;
      s.addEventListener('click', () => {
        if (!p.locked && !p.mode?.lockModes) p.setMode(m.name);
      });
      this.modebar.appendChild(s);
    }
    // cars and buses aren't in the bar: show them as the active ride while in use
    if (shown && !shown.selectable) {
      this.modebar.appendChild(h('span', 'divider'));
      this.modebar.appendChild(h('div', 'slot active temp', `<span class="k">E</span>${modeIcon(shown)}<span class="l">${shown.label}</span>`));
    }
    this.root.dataset.mode = cur ? cur.name : '';
    this._set('mlabel', this.spM, 'text', shown ? shown.label : '');
  }

  toast({ text, icon: ic = '', time = 3.2, big = false, bad = false, kind = '' }) {
    // the same toast again while it is still up (a key pressed several times) keeps the one there
    const key = `${ic}|${big}|${bad}|${kind}|${text}`;
    const live = this._toastLive?.get(key);
    if (live && live.isConnected && !live.classList.contains('out')) {
      clearTimeout(live._out);
      live._out = setTimeout(() => this._toastOut(live, key), time * 1000);
      return;
    }
    const t = h('div', `toast panel${big ? ' big' : ''}${bad ? ' bad' : ''}${kind ? ` ${kind}` : ''}`, `${ic ? `<span class="ti">${iconFor(ic)}</span>` : ''}<span class="tx">${safeHtml(text)}</span>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    (this._toastLive ||= new Map()).set(key, t);
    t._out = setTimeout(() => this._toastOut(t, key), time * 1000);
  }

  _toastOut(t, key) {
    t.classList.add('out');
    if (this._toastLive.get(key) === t) this._toastLive.delete(key);
    setTimeout(() => t.remove(), 360);
  }

  showHint(text, time = 3) {
    if (text !== this._last.hintTxt) {
      this._last.hintTxt = text;
      this.hint.innerHTML = withIcon(text);
    }
    this.hint.classList.add('on');
    this._hintT = time;
    this._last.hint = null;
  }

  showCard(p) {
    const yr = p.year ? ` · ${p.year}` : '';
    const time = Number(p.time) || 9;
    this.card.innerHTML = `
      <div class="cat">${icon(p.isNew ? 'sparkle' : 'pin')}<span>${esc((p.cat || 'campus').replace('-', ' '))}${esc(yr)}</span>${p.isNew ? '<span class="new">New</span>' : ''}</div>
      <h3>${esc(p.name)}</h3>
      ${p.nick ? `<div class="nick">a.k.a. ${esc(p.nick)}</div>` : ''}
      ${p.blurb ? `<p>${esc(p.blurb)}</p>` : ''}
      ${p.fact ? `<p class="fact"><b>Did you know?</b> ${esc(p.fact)}</p>` : ''}
      <i class="life" style="animation-duration:${time}s"></i>`;
    this.card.classList.remove('on');
    void this.card.offsetWidth; // restart the entrance + timer animations
    this.card.classList.add('on');
    this.root.classList.add('cardon');
    this._cardT = time;
  }

  hideCard() {
    this.card.classList.remove('on');
    this.root.classList.remove('cardon');
  }

  // ── waypoint ────────────────────────────────────────────────────────────────────────────
  /** Set ({x, z, name}) or clear (null) the waypoint shown on the minimap and on screen. */
  setWaypoint(wp) {
    this.waypoint = wp ? { ...wp, y: this.world.collision.groundAt(wp.x, wp.z, Infinity) } : null;
    this._last.wp = null;
    this.wpEl.classList.toggle('hidden', !wp);
    bus.emit('map:waypoint', this.waypoint);
  }

  _updateWaypoint(world) {
    const wp = this.waypoint;
    if (!wp) return;
    const p = world.player.pos;
    const d = Math.hypot(wp.x - p.x, wp.z - p.z);
    if (d < 12) {
      this.toast({ text: `Arrived · <b>${esc(wp.name)}</b>`, icon: '🏁', time: 2.4 });
      bus.emit('sfx', { name: 'ui' });
      this.setWaypoint(null);
      return;
    }
    const W = window.innerWidth, H = window.innerHeight;
    _v.set(wp.x, wp.y + 3, wp.z).project(world.camera);
    let nx = _v.x, ny = _v.y;
    const behind = _v.z > 1;
    if (behind) {
      nx = -nx;
      ny = -ny;
    }
    const onScreen = !behind && Math.abs(nx) < 0.9 && Math.abs(ny) < 0.8;
    if (!onScreen) {
      // pin it to the screen edge, pointing the way
      const m = Math.max(Math.abs(nx) / 0.9, Math.abs(ny) / 0.8);
      if (m < 1e-3) ny = -0.8;
      else {
        nx /= m;
        ny /= m;
      }
    }
    const sx = Math.round((nx * 0.5 + 0.5) * W), sy = Math.round((-ny * 0.5 + 0.5) * H);
    const L = this._last;
    if (sx !== L.wpx || sy !== L.wpy) {
      L.wpx = sx;
      L.wpy = sy;
      this.wpEl.style.transform = `translate(${sx}px, ${sy}px)`;
    }
    if (onScreen !== L.wpOn) {
      L.wpOn = onScreen;
      this.wpEl.classList.toggle('edge', !onScreen);
    }
    if (!onScreen) {
      const deg = Math.round((Math.atan2(-ny, nx) * 180) / Math.PI / 4) * 4 + 90;
      if (deg !== L.wpDeg) {
        L.wpDeg = deg;
        this.wpChev.style.transform = `rotate(${deg}deg)`;
      }
    }
    this._set('wpd', this.wpDist, 'text', fmtDist(d));
  }

  // ── game-layer widgets ──────────────────────────────────────────────────────────────────
  /** Mission tracker: {title, objective, medals:[g,s,b], best} or null to hide. */
  setTracker(t) {
    this.tracker.classList.toggle('hidden', !t);
    this._last.tr = null;
    if (!t) return;
    const [e, title] = splitEmoji(t.title);
    this.tracker.innerHTML = `
      <div class="trt"><span class="trn">${(e && emojiIcon(e)) || icon('flag')}${title}</span><span class="bk"><kbd>⌫</kbd> quit</span></div>
      <div class="tro">${t.objective}</div>
      <div class="trrow"><span class="trtime">0:00.0</span><span class="trcp"></span></div>
      <div class="trwarn"></div>
      <div class="trm"><span class="md0">${icon('medal')}${t.medals[0]}</span><span class="md1">${icon('medal')}${t.medals[1]}</span><span class="md2">${icon('medal')}${t.medals[2]}</span></div>
      ${t.best ? `<div class="trb">${icon('trophy')} Your best ${t.best}</div>` : ''}`;
    this.trTime = this.tracker.querySelector('.trtime');
    this.trCp = this.tracker.querySelector('.trcp');
    this.trWarn = this.tracker.querySelector('.trwarn');
  }

  updateTracker(time, cp, warn) {
    const key = time + cp + warn;
    if (key === this._last.tr) return;
    this._last.tr = key;
    this.trTime.textContent = time;
    this.trCp.textContent = cp;
    this.trWarn.textContent = warn;
  }

  /** Direction arrow to the next objective (angle relative to camera forward), or null. */
  setArrow(angle, dist, dy = 0) {
    if (angle == null) {
      this.arrow.classList.add('hidden');
      this._last.arrowDeg = this._last.arrowTxt = null;
      return;
    }
    this.arrow.classList.remove('hidden');
    // quantise so the DOM is only touched when something visibly changes
    const deg = Math.round((-angle * 180) / Math.PI / 3) * 3;
    const up = dy > 0 ? ` · ▲ ${Math.round(dy)} m` : dy < 0 ? ` · ▼ ${Math.round(-dy)} m` : '';
    if (deg !== this._last.arrowDeg) {
      this._last.arrowDeg = deg;
      this.arrowIcon.style.transform = `rotate(${deg}deg)`;
    }
    const txt = fmtDist(dist) + up;
    if (txt !== this._last.arrowTxt) {
      this._last.arrowTxt = txt;
      this.arrowDist.textContent = txt;
    }
  }

  /** Big centre text (countdowns). */
  flashCenter(text) {
    this.center.textContent = text;
    this.center.classList.remove('go');
    void this.center.offsetWidth; // restart the animation
    this.center.classList.add('go');
  }

  flashEdge(kind) {
    this.edge.className = 'edgeflash';
    void this.edge.offsetWidth;
    this.edge.className = `edgeflash ${kind}`;
  }

  flashScreen() {
    this.flashEdge('white');
  }

  /** Police pursuit level from the old `police:chase` event (used when world.traffic.wanted is absent). */
  setHeat(level) {
    this._heatLevel = level > 0 ? Math.min(5, Math.max(1, Math.round(level))) : 0;
  }

  setCounts(tokens, total) {
    const s = `${tokens}/${total}`;
    if (s === this._last.tok) return;
    const first = this._last.tok == null;
    this._last.tok = s;
    this.tokEl.textContent = s;
    if (first) return;
    this.tokChip.classList.remove('pop');
    void this.tokChip.offsetWidth;
    this.tokChip.classList.add('pop');
  }

  setMuted(m) {
    this.muteEl.classList.toggle('hidden', !m);
  }

  _set(key, el, prop, value) {
    if (this._last[key] === value) return;
    this._last[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else if (prop === 'dash') el.style.strokeDashoffset = value;
    else el.style[prop] = value;
  }

  _updateWanted(world) {
    const w = world.traffic?.wanted;
    const state = w ? w.state : this._heatLevel ? 'wanted' : 'clear';
    const stars = w ? (state === 'clear' ? 0 : Math.max(0, Math.min(5, w.stars | 0))) : this._heatLevel;
    const key = `${stars}|${state}`;
    if (key === this._last.wanted) return;
    this._last.wanted = key;
    // a ride GTPD has locked out (the drone at three stars) greys out in the bar
    const p = world.player;
    for (const s of this.modebar.querySelectorAll('.slot[data-mode]')) {
      const m = p.modes[s.dataset.mode];
      s.classList.toggle('blocked', !!m && m !== p.mode && !!p.blockedReason(m));
    }
    const on = stars > 0;
    this.wanted.classList.toggle('on', on);
    this.wanted.classList.toggle('searching', state === 'searching');
    this.wanted.classList.toggle('busted', state === 'busted');
    this.wantedStars.forEach((s, i) => s.classList.toggle('lit', i < stars));
    const chase = on && state === 'wanted';
    this.heat.classList.toggle('hidden', !chase);
    this.root.classList.toggle('chase', chase);
  }

  update(dt, world) {
    const p = world.player;
    if (!p || !world.started) return;
    const L = this._last;
    const mph = p.speed * MPH;
    this._set('mph', this.spV, 'text', String(Math.round(mph)));
    const mode = p.mode;
    const frac = Math.min(1, p.speed / (mode.topSpeed || 10));
    const pct = Math.round(frac * 100);
    this._set('gauge', this.spG, 'dash', String(100 - pct));
    if (pct === 0 !== L.zero) {
      L.zero = pct === 0;
      this.spG.classList.toggle('zero', L.zero); // a zero-length round-capped dash would draw a dot
    }
    const extra = mode.hud ? mode.hud() : null;
    const hasGauge = !!(extra && extra.gauge != null);
    if (hasGauge !== L.hasGauge) {
      L.hasGauge = hasGauge;
      this.exG.classList.toggle('hidden', !hasGauge);
      this.exT.classList.toggle('hidden', !hasGauge);
    }
    if (hasGauge) {
      const g = Math.round(Math.max(0, Math.min(1, extra.gauge)) * 100);
      this._set('exg', this.exG, 'dash', String(100 - g));
      if (g < 20 !== L.exlow) {
        L.exlow = g < 20;
        this.exG.classList.toggle('low', L.exlow);
      }
    }
    this._set('exl', this.exL, 'text', hasGauge ? extra.gaugeLabel || '' : '');
    if (this._hintT > 0) {
      this._hintT -= dt;
      if (this._hintT <= 0) {
        this.hint.classList.remove('on');
        L.hint = null;
      }
    } else if (extra && extra.hint) {
      if (L.hint !== extra.hint) {
        L.hint = extra.hint;
        L.hintTxt = null;
        this.hint.innerHTML = withIcon(extra.hint);
        this.hint.classList.add('on');
      }
    } else if (L.hint !== '') {
      L.hint = '';
      this.hint.classList.remove('on');
    }
    if (this._cardT > 0) {
      this._cardT -= dt;
      if (this._cardT <= 0) this.hideCard();
    }
    this.controls.update(dt, world);
    this.reticle.update(world);

    // clock + compass
    const hr = world.sky ? world.sky.hour : 12;
    const hh = Math.floor(hr);
    const mm = Math.floor((hr - hh) * 60);
    this._set('clock', this.clockT, 'text', `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`);
    this._set('sky', this.skyEl, 'html', hr >= 6.5 && hr < 19.5 ? icon('sun') : icon('moon'));
    // camera yaw: forward = (sin, cos); north = -z
    const bearing = ((Math.atan2(Math.sin(world.cameraRig.yaw), -Math.cos(world.cameraRig.yaw)) * 180) / Math.PI + 360) % 360;
    this._set('cmp', this.cmpEl, 'text', `${COMPASS[Math.round(bearing / 45) % 8]} ${Math.round(bearing)}°`);
    if (this.showFps && world.quality) this._set('fps', this.fpsEl, 'text', `${Math.round(world.quality.fps)} fps · ${world.quality.ratio.toFixed(2)}x · ${world.renderer.info.render.calls} calls · ${(world.renderer.info.render.triangles / 1000) | 0}k tris`);

    this._chipT -= dt;
    if (this._chipT <= 0) {
      this._chipT = 0.5;
      const pois = world.pois;
      if (pois && pois.total) {
        this.lmChip.classList.remove('hidden');
        this._set('lm', this.lmEl, 'text', `${pois.discoveredCount ?? 0}/${pois.total}`);
      }
      // smoke bombs: shown while GTPD is after you or one is coming back
      const sm = world.smoke?.hud();
      const stars = world.traffic?.police?.wanted.stars || 0;
      const showSmoke = !!sm && (stars > 0 || sm.count < sm.max);
      this.smkChip.classList.toggle('hidden', !showSmoke);
      if (showSmoke) this._set('smk', this.smkEl, 'text', sm.count < sm.max ? `${sm.count}/${sm.max} · +1 in ${Math.ceil(sm.wait)}s` : `${sm.count}/${sm.max}`);
      // missiles: shown while a helicopter is up or one is coming back
      const ms = world.missiles?.hud();
      const showMissiles = !!ms && (ms.armed || ms.count < ms.max);
      this.mslChip.classList.toggle('hidden', !showMissiles);
      if (showMissiles) this._set('msl', this.mslEl, 'text', ms.count < ms.max ? `${ms.count}/${ms.max} · +1 in ${Math.ceil(ms.wait)}s` : `${ms.count}/${ms.max}`);
      // the touch layout shows its missile button off this
      const air = ms?.armed ? '1' : '';
      if (this._air !== air) {
        this._air = air;
        this.root.dataset.air = air;
      }
    }
    this._updateWanted(world);
    this._updateWaypoint(world);

    this._miniT -= dt;
    if (this._miniT <= 0) {
      this._miniT = 1 / 30;
      this.drawMinimap(world);
    }
    this._whereT -= dt;
    if (this._whereT <= 0) {
      this._whereT = 0.5;
      this.updateWhere(world);
    }
  }

  updateWhere(world) {
    const p = world.player;
    let label = world.interiors?.name || '';
    const b = label ? null : world.collision.buildingAt(p.pos.x, p.pos.z);
    if (b && b.name && p.pos.y >= b.top - 1) label = `Roof · ${b.name}`;
    if (!label && world.graph) {
      const e = world.graph.road.nearestEdge(p.pos.x, p.pos.z, 26, (ed) => !!ed.name);
      if (e) label = e.edge.name.replace(/ North(west|east)$/, (m) => (m === ' Northwest' ? ' NW' : ' NE'));
    }
    if (!label) {
      if (!this._areaBoxes) {
        // bounding boxes of named areas, computed once
        this._areaBoxes = world.data.areas.filter((a) => a.name).map((a) => {
          const r = a.ring;
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let i = 0; i < r.length; i += 2) {
            minX = Math.min(minX, r[i]);
            maxX = Math.max(maxX, r[i]);
            minZ = Math.min(minZ, r[i + 1]);
            maxZ = Math.max(maxZ, r[i + 1]);
          }
          return { name: a.name, minX, maxX, minZ, maxZ };
        });
      }
      for (const a of this._areaBoxes) {
        if (p.pos.x > a.minX && p.pos.x < a.maxX && p.pos.z > a.minZ && p.pos.z < a.maxZ) {
          label = a.name;
          break;
        }
      }
    }
    // the named building you are standing next to, so the label places you on campus
    if (!label.startsWith('Roof') && !world.interiors?.current) {
      if (!this._named) this._named = world.data.buildings.filter((o) => o.name && !o.hidden && !o.partOf && o.area >= 110);
      let near = null, nd = 38;
      for (const o of this._named) {
        const d = Math.hypot(o.x - p.pos.x, o.z - p.pos.z) - o.radius * 0.8;
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        const short = near.name.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*[|;]\s*/)[0].trim();
        label = label ? `${short} · ${label}` : short;
      }
    }
    label = label || 'Georgia Tech';
    if (label !== this._where) {
      this._where = label;
      this.whereT.textContent = label;
    }
  }

  drawMinimap(world) {
    const ctx = this.miniCanvas.getContext('2d');
    const W = this._miniCss || 180; // drawn in CSS pixels, scaled to the backing store
    const k = this.miniCanvas.width / W;
    const p = world.player;
    const b = world.bounds;
    const S = this.mapScale;
    const zoom = (W / 180) * (1.05 / (1 + Math.min(1.4, p.speed / 28))); // zoom out at speed
    const yaw = world.cameraRig.yaw;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = MAP_BG;
    ctx.fillRect(0, 0, W, W);
    ctx.save();
    ctx.translate(W / 2, W / 2);
    // rotate so the camera's forward is up
    ctx.rotate(yaw + Math.PI);
    ctx.scale(zoom / S, zoom / S);
    ctx.drawImage(this.mapCanvas, -(p.pos.x - b.minX) * S, -(p.pos.z - b.minZ) * S);
    ctx.restore();

    const a = yaw + Math.PI;
    const ca = Math.cos(a), sa = Math.sin(a);
    const toMini = (x, z, out) => {
      const dx = (x - p.pos.x) * zoom, dz = (z - p.pos.z) * zoom;
      out[0] = W / 2 + dx * ca - dz * sa;
      out[1] = W / 2 + dx * sa + dz * ca;
      return out;
    };
    const pt = this._pt || (this._pt = [0, 0]);
    const R = W / 2 - 9;
    const clampRim = (out) => {
      const dx = out[0] - W / 2, dy = out[1] - W / 2;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        out[0] = W / 2 + (dx / d) * R;
        out[1] = W / 2 + (dy / d) * R;
      }
      return d > R;
    };
    // moving things nearby (traffic)
    const dyn = world.dynamics.list;
    for (let i = 0; i < dyn.length; i++) {
      const o = dyn[i];
      if (o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'police') continue;
      toMini(o.x, o.z, pt);
      if (pt[0] < 0 || pt[1] < 0 || pt[0] > W || pt[1] > W) continue;
      ctx.fillStyle = o.kind === 'bus' ? '#eaaa00' : o.kind === 'police' ? ((world.time.elapsed * 4) | 0) % 2 ? '#ff4d4d' : '#4aa3ff' : 'rgba(205,218,232,0.55)';
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], o.kind === 'car' ? 2 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // markers (clamped to the rim)
    const t = world.time.elapsed;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#06182b';
    for (const m of this.markers) {
      toMini(m.x, m.z, pt);
      // a `near` marker shows only once it is on the map, not as a pointer on the rim
      if (clampRim(pt) && m.near) continue;
      ctx.beginPath();
      ctx.fillStyle = m.color || '#eaaa00';
      ctx.arc(pt[0], pt[1], (m.size || 5) + (m.pulse ? Math.sin(t * 5) * 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (this.waypoint) {
      toMini(this.waypoint.x, this.waypoint.z, pt);
      const rim = clampRim(pt);
      drawWaypoint(ctx, pt[0], pt[1] + (rim ? 9 : 0), 0.62);
    }
    // player arrow (heading relative to camera)
    drawPlayerArrow(ctx, W / 2, W / 2, -(p.heading - yaw), 0.85);
    // north badge on the rim
    toMini(p.pos.x, p.pos.z - 1000, pt);
    const ddx = pt[0] - W / 2, ddy = pt[1] - W / 2;
    const dl = Math.hypot(ddx, ddy) || 1;
    const nx = W / 2 + (ddx / dl) * (W / 2 - 11), ny = W / 2 + (ddy / dl) * (W / 2 - 11);
    ctx.beginPath();
    ctx.arc(nx, ny, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#eaaa00';
    ctx.fill();
    ctx.fillStyle = '#06182b';
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }
}

function fmtDist(d) {
  return d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 5) * 5} m`;
}

export { input };
