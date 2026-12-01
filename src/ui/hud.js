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

const CONTROLS = [
  ['W A S D', 'Move / steer'],
  ['Mouse', 'Look around'],
  ['Shift', 'Sprint / boost'],
  ['Space', 'Jump / brake / web'],
  ['1 – 5', 'Switch ride'],
  ['Tab', 'Next ride'],
  ['E', 'Interact'],
  ['H', 'Horn / help'],
  ['M', 'Big map'],
  ['T', 'Time of day'],
  ['Esc', 'Pause & settings'],
];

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
      if (this.tips.length) tipEl.textContent = this.tips[Math.floor(Math.random() * this.tips.length)];
    };
    showTip();
    this._tipTimer = setInterval(showTip, 4200);

    // HUD
    this.hud = h('div', 'hud');
    root.appendChild(this.hud);

    this.clock = h('div', 'clock panel', '<span class="t">3:30 PM</span><span class="fps"></span>');
    this.hud.appendChild(this.clock);
    this.clockT = this.clock.querySelector('.t');
    this.fpsEl = this.clock.querySelector('.fps');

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
    this.markers = []; // {x,z,color,label,pulse}

    this.toasts = h('div', 'toasts');
    this.hud.appendChild(this.toasts);

    this.card = h('div', 'card panel');
    this.hud.appendChild(this.card);
    this._cardT = 0;

    bus.on('toast', (t) => this.toast(t));
    bus.on('hint', (t) => this.showHint(t.text, t.time));
    bus.on('poi:show', (p) => this.showCard(p));
    bus.on('poi:hide', () => this.hideCard());
    bus.on('player:mode', () => this.refreshModes());
    bus.on('map:marker', (m) => this.markers.push(m));
    bus.on('map:clear', (m) => {
      this.markers = this.markers.filter((k) => k.group !== m.group);
    });
  }

  setLoading(p, msg) {
    this.loadBar.style.width = `${Math.round(p * 100)}%`;
    if (msg) this.loadMsg.textContent = msg;
  }

  showStart(onStart) {
    clearInterval(this._tipTimer);
    const s = h('div', 'screen start');
    s.innerHTML = `
      <div>
        <div class="brand"><div class="gt">GEORGIA <b>TECH</b></div><div class="sim">SIMULATOR</div></div>
        <div class="tagline">The whole campus, Tech Square and Midtown — walk it, scoot it, bike it, drive the Wreck, or swing it.</div>
        <button class="play">Start exploring</button>
        <div class="keys">${CONTROLS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div>
      </div>
      <div class="credit">Map data © OpenStreetMap contributors · Elevation: USGS 3DEP · A fan project, not affiliated with Georgia Tech</div>`;
    this.root.appendChild(s);
    this.loading.classList.add('fade');
    setTimeout(() => this.loading.remove(), 700);
    const go = () => {
      s.classList.add('fade');
      setTimeout(() => s.remove(), 700);
      this.hud.classList.add('on');
      if (this.world && !this.world.isMobile) requestPointerLock(this.world.canvas);
      onStart();
    };
    s.querySelector('.play').addEventListener('click', go);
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
    this.spM.textContent = p.mode && p.mode.selectable ? p.mode.label : p.mode ? p.mode.label : '';
  }

  toast({ text, icon = '', time = 3.2, big = false, bad = false }) {
    const t = h('div', `toast panel${big ? ' big' : ''}${bad ? ' bad' : ''}`, `${icon ? `<span class="ti">${icon}</span>` : ''}<span>${text}</span>`);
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
    this._cardT = p.time || 9;
  }

  hideCard() {
    this.card.classList.remove('on');
  }

  update(dt, world) {
    const p = world.player;
    if (!p || !world.started) return;
    const mph = p.speed * MPH;
    this.spV.textContent = String(Math.round(mph));
    const mode = p.mode;
    this.spG.style.width = `${Math.min(100, (p.speed / (mode.topSpeed || 10)) * 100)}%`;
    const extra = mode.hud ? mode.hud() : null;
    if (extra && extra.gauge != null) {
      this.exG.classList.remove('hidden');
      this.exGi.style.width = `${Math.round(extra.gauge * 100)}%`;
      this.exL.textContent = extra.gaugeLabel || '';
    } else {
      this.exG.classList.add('hidden');
      this.exL.textContent = '';
    }
    if (extra && extra.hint && this._hintT <= 0) {
      this.hint.innerHTML = extra.hint;
      this.hint.classList.add('on');
    } else if (this._hintT > 0) {
      this._hintT -= dt;
      if (this._hintT <= 0) this.hint.classList.remove('on');
    } else if (!extra || !extra.hint) {
      this.hint.classList.remove('on');
    }
    if (this._cardT > 0) {
      this._cardT -= dt;
      if (this._cardT <= 0) this.hideCard();
    }

    // clock
    const hr = world.sky ? world.sky.hour : 12;
    const hh = Math.floor(hr);
    const mm = Math.floor((hr - hh) * 60);
    const label = `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
    if (label !== this._clockLabel) {
      this._clockLabel = label;
      this.clockT.textContent = label;
    }
    if (this.showFps && world.quality) this.fpsEl.textContent = `${Math.round(world.quality.fps)} fps · ${world.quality.ratio.toFixed(2)}x · ${world.renderer.info.render.calls} calls · ${(world.renderer.info.render.triangles / 1000) | 0}k tris`;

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
      for (const a of world.data.areas) {
        if (!a.name) continue;
        const r = a.ring;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i < r.length; i += 2) {
          if (r[i] < minX) minX = r[i];
          if (r[i] > maxX) maxX = r[i];
          if (r[i + 1] < minZ) minZ = r[i + 1];
          if (r[i + 1] > maxZ) maxZ = r[i + 1];
        }
        if (p.pos.x > minX && p.pos.x < maxX && p.pos.z > minZ && p.pos.z < maxZ) {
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

    const toMini = (x, z) => {
      const dx = (x - p.pos.x) * zoom, dz = (z - p.pos.z) * zoom;
      const a = yaw + Math.PI;
      const c = Math.cos(a), s = Math.sin(a);
      return [W / 2 + dx * c - dz * s, W / 2 + dx * s + dz * c];
    };
    // markers (clamped to the rim)
    const t = world.time.elapsed;
    for (const m of this.markers) {
      let [mx, my] = toMini(m.x, m.z);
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
    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    for (let i = 0; i < dyn.length; i++) {
      const o = dyn[i];
      if (o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'police') continue;
      const [mx, my] = toMini(o.x, o.z);
      if (mx < 0 || my < 0 || mx > W || my > W) continue;
      ctx.fillStyle = o.kind === 'bus' ? '#eaaa00' : o.kind === 'police' ? '#4aa3ff' : 'rgba(20,30,45,0.85)';
      ctx.fillRect(mx - 2, my - 2, 4, 4);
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
    // north tick
    const a = yaw + Math.PI;
    const nx = W / 2 + Math.sin(a) * 0 - Math.cos(a) * 0;
    void nx;
    ctx.fillStyle = '#fff';
    ctx.font = '800 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // north is -z: project a far point north and clamp to the rim
    const [ux, uy] = toMini(p.pos.x, p.pos.z - 1000);
    const ddx = ux - W / 2, ddy = uy - W / 2;
    const dl = Math.hypot(ddx, ddy) || 1;
    ctx.strokeStyle = 'rgba(0,33,61,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText('N', W / 2 + (ddx / dl) * (W / 2 - 13), W / 2 + (ddy / dl) * (W / 2 - 13));
    ctx.fillText('N', W / 2 + (ddx / dl) * (W / 2 - 13), W / 2 + (ddy / dl) * (W / 2 - 13));
  }
}

export { input };
