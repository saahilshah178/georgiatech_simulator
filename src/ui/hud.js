import { bus } from '../core/events.js';
import { input, requestPointerLock } from '../core/input.js';
import { MPH } from '../core/math.js';
import { drawMapLayers } from '../world/ground.js';
import facts from '../data/pois.json';

const h = (tag, cls, html) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html != null) el.innerHTML = html;
  return el;
};

const START_MODES = [
  ['1', '🚶', 'Walk', 'Sprint, jump, explore'],
  ['2', '🛴', 'Scooter', 'Zip down the walkways'],
  ['3', '🚲', 'Bike', 'Ferst Drive has hills'],
  ['4', '🚗', 'The Wreck', '1930 Model A · ah-OO-gah'],
  ['5', '🕸️', 'Swing', 'Tech Tower to Midtown'],
];

const START_CONTROLS = [
  ['WASD', 'Move'],
  ['Mouse', 'Look'],
  ['Shift', 'Sprint / boost'],
  ['Space', 'Jump / web'],
  ['E', 'Interact · missions'],
  ['M', 'Map'],
  ['T', 'Time of day'],
  ['Esc', 'Pause'],
];

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** All on-screen UI. Game code talks to it through the event bus ('toast', 'poi:show', 'hint', ...). */
export class Hud {
  constructor(root) {
    this.root = root;
    this.world = null;
    this.tips = facts.tips || [];

    // loading screen
    this.loading = h('div', 'screen');
    this.loading.innerHTML = `
      <div>
        <div class="brand"><div class="gt">GEORGIA <b>TECH</b></div><div class="sim">SIMULATOR</div></div>
        <div class="bar"><i></i></div>
        <div class="loadmsg">Loading…</div>
        <div class="tip"></div>
      </div>
      <div class="credit">Map data © OpenStreetMap contributors · A fan project, not affiliated with Georgia Tech</div>`;
    root.appendChild(this.loading);
    this.loadBar = this.loading.querySelector('.bar > i');
    this.loadMsg = this.loading.querySelector('.loadmsg');
    const tipEl = this.loading.querySelector('.tip');
    const showTip = () => {
      if (this.tips.length) tipEl.textContent = this.randomTip();
    };
    showTip();
    this._tipTimer = setInterval(showTip, 4200);

    // HUD
    this.hud = h('div', 'hud');
    root.appendChild(this.hud);

    const tl = h('div', 'topleft');
    this.clock = h('div', 'clock panel', '<span class="t">3:30 PM</span><span class="cmp">N</span><span class="mute hidden">🔇</span><span class="fps"></span>');
    tl.appendChild(this.clock);
    this.clockT = this.clock.querySelector('.t');
    this.cmpEl = this.clock.querySelector('.cmp');
    this.muteEl = this.clock.querySelector('.mute');
    this.fpsEl = this.clock.querySelector('.fps');
    this.chips = h('div', 'chips', '<span class="chip panel tok"><b class="tl">T</b><span>0/0</span></span><span class="chip panel lm hidden">★ <span>0/0</span></span>');
    tl.appendChild(this.chips);
    this.tokEl = this.chips.querySelector('.tok span');
    this.lmChip = this.chips.querySelector('.lm');
    this.lmEl = this.lmChip.querySelector('span');
    this.tracker = h('div', 'tracker panel hidden');
    tl.appendChild(this.tracker);
    this.hud.appendChild(tl);

    this.modebar = h('div', 'modebar panel click');
    this.hud.appendChild(this.modebar);

    this.speedo = h('div', 'speedo panel', `
      <div class="m">Walk</div>
      <div><span class="v">0</span><span class="u">MPH</span></div>
      <div class="gauge"><i></i></div>
      <div class="gauge extra hidden"><i></i></div><div class="gaugeLabel"></div>`);
    this.hud.appendChild(this.speedo);
    this.spV = this.speedo.querySelector('.v');
    this.spM = this.speedo.querySelector('.m');
    this.spG = this.speedo.querySelector('.gauge > i');
    this.exG = this.speedo.querySelector('.gauge.extra');
    this.exGi = this.exG.querySelector('i');
    this.exL = this.speedo.querySelector('.gaugeLabel');

    this.hint = h('div', 'hint panel');
    this.hud.appendChild(this.hint);
    this._hintT = 0;

    this.arrow = h('div', 'navarrow hidden', '<div class="ar">➤</div><div class="ad"></div>');
    this.hud.appendChild(this.arrow);
    this.arrowIcon = this.arrow.querySelector('.ar');
    this.arrowDist = this.arrow.querySelector('.ad');

    this.center = h('div', 'centerflash');
    this.hud.appendChild(this.center);

    this.heat = h('div', 'heat hidden', '<div class="heatbar panel"><b>GTPD</b><span class="stars"></span></div>');
    this.hud.appendChild(this.heat);
    this.heatStars = this.heat.querySelector('.stars');
    this.edge = h('div', 'edgeflash');
    root.appendChild(this.edge);

    const mw = h('div', 'mapwrap');
    this.mini = h('div', 'minimap');
    this.miniCanvas = document.createElement('canvas');
    this.miniCanvas.width = 220;
    this.miniCanvas.height = 220;
    this.mini.appendChild(this.miniCanvas);
    mw.appendChild(this.mini);
    this.where = h('div', 'where panel', 'Georgia Tech');
    mw.appendChild(this.where);
    this.hud.appendChild(mw);
    this._miniT = 0;
    this._whereT = 0;
    this._chipT = 0;
    this.markers = []; // {x,z,color,label,pulse}

    this.toasts = h('div', 'toasts');
    this.hud.appendChild(this.toasts);

    // the info card sits in the top-left column under the mission tracker
    this.card = h('div', 'card panel');
    tl.appendChild(this.card);
    this._cardT = 0;

    this._last = {}; // last values written to the DOM

    bus.on('toast', (t) => this.toast(t));
    bus.on('hint', (t) => this.showHint(t.text, t.time));
    bus.on('poi:show', (p) => this.showCard(p));
    bus.on('poi:hide', () => this.hideCard());
    bus.on('player:mode', () => this.refreshModes());
    bus.on('map:marker', (m) => this.markers.push(m));
    bus.on('map:clear', (m) => {
      this.markers = this.markers.filter((k) => k.group !== m.group);
    });
    bus.on('police:chase', (e) => this.setHeat(e.active ? e.level || 1 : 0));
    bus.on('traffic:redlight', () => this.flashEdge('red'));
    bus.on('player:knockdown', () => this.flashEdge('hit'));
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
        <div class="brand"><div class="gt">GEORGIA <b>TECH</b></div><div class="sim">SIMULATOR</div></div>
        <div class="tagline">The whole campus, Tech Square and Midtown — walk it, scoot it, bike it, drive the Wreck, or swing it.</div>
        <div class="modes">${START_MODES.map(([k, i, l, d]) => `<div class="mcard"><kbd>${k}</kbd><span class="mi">${i}</span><b>${l}</b><small>${d}</small></div>`).join('')}</div>
        <button class="play">Start exploring</button>
        <div class="loadtip"><b>Tip of the load</b> <span>${this.randomTip()}</span></div>
        <div class="keys">${START_CONTROLS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div>
      </div>
      <div class="credit">Map data © OpenStreetMap contributors · Elevation: USGS 3DEP · A fan project, not affiliated with Georgia Tech</div>`;
    this.root.appendChild(s);
    this.startEl = s;
    this.loading.classList.add('fade');
    setTimeout(() => this.loading.remove(), 700);
    const go = () => {
      s.classList.add('fade');
      setTimeout(() => s.remove(), 700);
      this.hud.classList.add('on');
      if (this.world && !this.world.isMobile) requestPointerLock(this.world.canvas);
      onStart();
    };
    s.querySelector('.play').addEventListener('click', go, { once: true });
    this._start = go;
    if (this.world?.params.has('autostart')) go();
  }

  attach(world) {
    this.world = world;
    this.refreshModes();
    // minimap base layer (1 px = 1.25 m)
    const b = world.bounds;
    const S = 0.8;
    const c = document.createElement('canvas');
    c.width = Math.ceil((b.maxX - b.minX) * S);
    c.height = Math.ceil((b.maxZ - b.minZ) * S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9fb08c';
    ctx.fillRect(0, 0, c.width, c.height);
    drawMapLayers(ctx, world.data, (x, z) => [(x - b.minX) * S, (z - b.minZ) * S], S, { forMinimap: true });
    this.mapCanvas = c;
    this.mapScale = S;
    world.canvas.addEventListener('click', () => {
      if (world.started && !world.paused && !world.isMobile) requestPointerLock(world.canvas);
    });
    if (world.params.has('fps')) this.showFps = true;
  }

  refreshModes() {
    const w = this.world;
    if (!w || !w.player) return;
    const p = w.player;
    this.modebar.innerHTML = '';
    for (const m of p.modeList) {
      if (!m.selectable) continue;
      const s = h('div', `slot${p.mode === m ? ' active' : ''}`, `<span class="k">${m.key.replace('Digit', '')}</span><span class="ic">${m.icon}</span><span class="l">${m.label}</span>`);
      s.addEventListener('click', () => {
        if (!p.locked) p.setMode(m.name);
      });
      this.modebar.appendChild(s);
    }
    this.spM.textContent = p.mode ? p.mode.label : '';
  }

  toast({ text, icon = '', time = 3.2, big = false, bad = false, kind = '' }) {
    const t = h('div', `toast panel${big ? ' big' : ''}${bad ? ' bad' : ''}${kind ? ` ${kind}` : ''}`, `${icon ? `<span class="ti">${icon}</span>` : ''}<span class="tx">${text}</span>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 360);
    }, time * 1000);
  }

  showHint(text, time = 3) {
    this.hint.innerHTML = text;
    this.hint.classList.add('on');
    this._hintT = time;
    this._last.hint = null;
  }

  showCard(p) {
    const yr = p.year ? ` · ${p.year}` : '';
    this.card.innerHTML = `
      <div class="cat"><span>${(p.cat || 'campus').replace('-', ' ')}${yr}</span>${p.isNew ? '<span class="new">★ NEW</span>' : ''}</div>
      <h3>${p.name}</h3>
      ${p.nick ? `<div class="nick">a.k.a. ${p.nick}</div>` : ''}
      ${p.blurb ? `<p>${p.blurb}</p>` : ''}
      ${p.fact ? `<p class="fact"><b>Did you know?</b> ${p.fact}</p>` : ''}`;
    this.card.classList.add('on');
    this.root.classList.add('cardon');
    this._cardT = p.time || 9;
  }

  hideCard() {
    this.card.classList.remove('on');
    this.root.classList.remove('cardon');
  }

  // ── game-layer widgets ──────────────────────────────────────────────────────────────────
  /** Mission tracker: {title, objective, medals:[g,s,b], best} or null to hide. */
  setTracker(t) {
    this.tracker.classList.toggle('hidden', !t);
    this._last.tr = null;
    if (!t) return;
    this.tracker.innerHTML = `
      <div class="trt">${t.title}<span class="bk">⌫ abandon</span></div>
      <div class="tro">${t.objective}</div>
      <div class="trrow"><span class="trtime">0:00.0</span><span class="trcp"></span></div>
      <div class="trwarn"></div>
      <div class="trm"><span>🥇 ${t.medals[0]}</span><span>🥈 ${t.medals[1]}</span><span>🥉 ${t.medals[2]}</span></div>
      ${t.best ? `<div class="trb">Your best ${t.best}</div>` : ''}`;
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
      this._last.arrow = null;
      return;
    }
    this.arrow.classList.remove('hidden');
    // quantise so the DOM is only touched when something visibly changes
    const deg = Math.round((-angle * 180) / Math.PI / 3) * 3;
    const d = dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist / 5) * 5} m`;
    const up = dy > 0 ? ` · ▲ ${Math.round(dy)} m` : dy < 0 ? ` · ▼ ${Math.round(-dy)} m` : '';
    if (deg !== this._last.arrowDeg) {
      this._last.arrowDeg = deg;
      this.arrowIcon.style.transform = `rotate(${deg - 90}deg)`;
    }
    const txt = d + up;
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

  setHeat(level) {
    const on = level > 0;
    this.heat.classList.toggle('hidden', !on);
    this.root.classList.toggle('chase', on);
    if (on) this.heatStars.textContent = '★'.repeat(Math.min(5, Math.max(1, Math.round(level)))) + '☆'.repeat(Math.max(0, 5 - Math.round(level)));
  }

  setCounts(tokens, total) {
    const s = `${tokens}/${total}`;
    if (s === this._last.tok) return;
    this._last.tok = s;
    this.tokEl.textContent = s;
    this.chips.querySelector('.tok').classList.remove('pop');
    void this.tokEl.offsetWidth;
    this.chips.querySelector('.tok').classList.add('pop');
  }

  setMuted(m) {
    this.muteEl.classList.toggle('hidden', !m);
  }

  _set(key, el, prop, value) {
    if (this._last[key] === value) return;
    this._last[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else el.style[prop] = value;
  }

  update(dt, world) {
    const p = world.player;
    if (!p || !world.started) return;
    const L = this._last;
    const mph = p.speed * MPH;
    this._set('mph', this.spV, 'text', String(Math.round(mph)));
    const mode = p.mode;
    this._set('gauge', this.spG, 'width', `${Math.round(Math.min(100, (p.speed / (mode.topSpeed || 10)) * 100))}%`);
    const extra = mode.hud ? mode.hud() : null;
    const hasGauge = !!(extra && extra.gauge != null);
    if (hasGauge !== L.hasGauge) {
      L.hasGauge = hasGauge;
      this.exG.classList.toggle('hidden', !hasGauge);
    }
    if (hasGauge) this._set('exg', this.exGi, 'width', `${Math.round(extra.gauge * 100)}%`);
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
        this.hint.innerHTML = extra.hint;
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

    // clock + compass
    const hr = world.sky ? world.sky.hour : 12;
    const hh = Math.floor(hr);
    const mm = Math.floor((hr - hh) * 60);
    this._set('clock', this.clockT, 'text', `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`);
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
    }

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
    let label = '';
    const b = world.collision.buildingAt(p.pos.x, p.pos.z);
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
    label = label || 'Georgia Tech';
    if (label !== this._where) {
      this._where = label;
      this.where.textContent = label;
    }
  }

  drawMinimap(world) {
    const ctx = this.miniCanvas.getContext('2d');
    const W = this.miniCanvas.width;
    const p = world.player;
    const b = world.bounds;
    const S = this.mapScale;
    const zoom = 1.15 / (1 + Math.min(1.2, p.speed / 30)); // zoom out a little at speed
    const yaw = world.cameraRig.yaw;
    ctx.save();
    ctx.fillStyle = '#93a481';
    ctx.fillRect(0, 0, W, W);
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
    // markers (clamped to the rim)
    const t = world.time.elapsed;
    for (const m of this.markers) {
      toMini(m.x, m.z, pt);
      let mx = pt[0], my = pt[1];
      const dx = mx - W / 2, dy = my - W / 2;
      const d = Math.hypot(dx, dy);
      const R = W / 2 - 10;
      if (d > R) {
        mx = W / 2 + (dx / d) * R;
        my = W / 2 + (dy / d) * R;
      }
      ctx.beginPath();
      ctx.fillStyle = m.color || '#eaaa00';
      ctx.strokeStyle = '#00213d';
      ctx.lineWidth = 2;
      ctx.arc(mx, my, (m.size || 5) + (m.pulse ? Math.sin(t * 5) * 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // moving things nearby (traffic)
    const dyn = world.dynamics.list;
    for (let i = 0; i < dyn.length; i++) {
      const o = dyn[i];
      if (o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'police') continue;
      toMini(o.x, o.z, pt);
      if (pt[0] < 0 || pt[1] < 0 || pt[0] > W || pt[1] > W) continue;
      ctx.fillStyle = o.kind === 'bus' ? '#eaaa00' : o.kind === 'police' ? '#4aa3ff' : 'rgba(20,30,45,0.85)';
      ctx.fillRect(pt[0] - 2, pt[1] - 2, 4, 4);
    }
    // player arrow (heading relative to camera)
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.rotate(-(p.heading - yaw));
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fillStyle = '#eaaa00';
    ctx.strokeStyle = '#00213d';
    ctx.lineWidth = 2.2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // north tick: project a far point north (-z) and clamp it to the rim
    ctx.fillStyle = '#fff';
    ctx.font = '800 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    toMini(p.pos.x, p.pos.z - 1000, pt);
    const ddx = pt[0] - W / 2, ddy = pt[1] - W / 2;
    const dl = Math.hypot(ddx, ddy) || 1;
    const nx = W / 2 + (ddx / dl) * (W / 2 - 13), ny = W / 2 + (ddy / dl) * (W / 2 - 13);
    ctx.strokeStyle = 'rgba(0,33,61,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText('N', nx, ny);
    ctx.fillText('N', nx, ny);
  }
}

export { input };
