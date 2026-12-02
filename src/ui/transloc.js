// The bus tracker screen in the spirit of the TransLoc app: campus map with every Stinger route in
// its colour, stops, live buses with headings and the player; a route list with toggles; click a
// stop for the routes serving it and the next arrivals. Opened with B. The player is paused while it
// is up, but the buses are not: world.pausedTick runs the signals + traffic + bus fleet, the map
// redraws ~30 times a second and the arrival list refreshes in place twice a second.
// Same shape as BigMap: { open, toggle(on) }.
import { bus } from '../core/events.js';
import { fmtEta } from '../traffic/buses.js';
import { drawMapLayers } from '../world/ground.js';
import { esc } from './html.js';
import './transloc.css';

const STORE = 'gtsim.transloc';

export class Transloc {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.hud = hud;
    this.open = false;
    this.hidden = new Set(load());
    this.sel = null;
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1;
    this._tick = (dt) => this.tick(dt);
    this._drawT = 0;
    this._panelT = 0;
    this._rowEls = new Map(); // arrival rows by key, reused between refreshes
    this._counts = '';
    this.el = document.createElement('div');
    this.el.className = 'overlay transloc hidden';
    this.el.innerHTML = `
      <canvas></canvas>
      <div class="tl-side panel">
        <div class="tl-head"><b>Stinger <span>TransLoc</span></b><button class="btn ghost tl-close">Close <kbd>B</kbd></button></div>
        <div class="tl-routes"></div>
        <button class="btn tl-near">Nearest stop</button>
        <div class="tl-stop hidden"></div>
      </div>
      <div class="tl-tip panel hidden"></div>
      <div class="tl-help">Drag to pan · scroll to zoom · click a stop or a bus</div>`;
    hud.root.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.routesEl = this.el.querySelector('.tl-routes');
    this.stopEl = this.el.querySelector('.tl-stop');
    this.tipEl = this.el.querySelector('.tl-tip');
    this.el.querySelector('.tl-close').addEventListener('click', () => game.toggleTransloc(false));
    this.el.querySelector('.tl-near').addEventListener('click', () => this._nearest());
    this.routesEl.addEventListener('click', (e) => {
      const row = e.target.closest('[data-route]');
      if (!row) return;
      const id = row.dataset.route;
      if (this.hidden.has(id)) this.hidden.delete(id);
      else this.hidden.add(id);
      save([...this.hidden]);
      bus.emit('sfx', { name: 'click' });
      this._renderRoutes();
      this._fillRows();
      this.draw();
    });
    this._bindInput();
    window.addEventListener('resize', () => this.open && this._resize());
  }

  get buses() {
    return this.world.buses;
  }

  toggle(on = !this.open) {
    this.open = on;
    this.el.classList.toggle('hidden', !on);
    const w = this.world;
    if (!on) {
      if (w.pausedTick === this._tick) w.pausedTick = null;
      return;
    }
    // the world is paused for the player; this keeps the buses running underneath
    w.pausedTick = this._tick;
    const p = this.world.player.pos;
    this._resize();
    this.zoom = Math.min(this.W, this.H) / 1300;
    this.cx = p.x;
    this.cz = p.z;
    this._renderRoutes();
    // most useful first: the stop you are on or the closest one
    const B = this.buses;
    if (B?.riding) this._select(null, B.riding);
    else {
      const s = B?.nearestStop(p.x, p.z);
      if (s && Math.hypot(s.x - p.x, s.z - p.z) < 250) this._select(s);
      else this._select(null);
    }
  }

  /**
   * One frame while open (main.js calls it in place of the paused simulation): the clock, signals,
   * traffic and buses advance; the player, GTPD and the crowd stay frozen, so nothing can happen to
   * the player while they read. Then the markers move and the arrivals count down.
   */
  tick(dt) {
    const w = this.world;
    if (!this.open || !w.started) return;
    const step = Math.min(dt, 0.05);
    if (step > 0) {
      w.time.elapsed += step;
      w.time.dt = step;
      w.traffic?.tickVehicles?.(step);
      w.buses?.update(step, w);
    }
    this._drawT -= dt;
    if (this._drawT <= 0) {
      this._drawT = 1 / 30;
      this.draw();
    }
    this._panelT -= dt;
    if (this._panelT <= 0) {
      this._panelT = 0.5;
      this._fillRows();
      const B = this.buses;
      const counts = B ? B.routes.map((r) => B.buses.filter((b) => b.route === r).length).join() : '';
      if (counts !== this._counts) this._renderRoutes();
    }
  }

  // ── view ───────────────────────────────────────────────────────────────────────────────
  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = this.el.clientWidth;
    this.H = this.el.clientHeight;
    this.dpr = dpr;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.draw();
  }

  toScreen(x, z) {
    return [(x - this.cx) * this.zoom + this.W / 2, (z - this.cz) * this.zoom + this.H / 2];
  }

  toWorld(sx, sy) {
    return [(sx - this.W / 2) / this.zoom + this.cx, (sy - this.H / 2) / this.zoom + this.cz];
  }

  _bindInput() {
    const c = this.canvas;
    let drag = null;
    let moved = 0;
    const pinch = new Map();
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pinch.set(e.pointerId, [e.clientX, e.clientY]);
      drag = [e.clientX, e.clientY];
      moved = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (pinch.size === 2 && pinch.has(e.pointerId)) {
        const [a, b] = [...pinch.values()];
        const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
        pinch.set(e.pointerId, [e.clientX, e.clientY]);
        const [a2, b2] = [...pinch.values()];
        const d1 = Math.hypot(a2[0] - b2[0], a2[1] - b2[1]);
        if (d0 > 0) this._zoomAt((a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2, d1 / d0);
        moved = 99;
        return;
      }
      if (pinch.has(e.pointerId)) pinch.set(e.pointerId, [e.clientX, e.clientY]);
      if (drag) {
        const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
        moved += Math.abs(dx) + Math.abs(dy);
        this.cx -= dx / this.zoom;
        this.cz -= dy / this.zoom;
        drag = [e.clientX, e.clientY];
        this.draw();
      } else this._hover(e.offsetX, e.offsetY);
    });
    const up = (e) => {
      pinch.delete(e.pointerId);
      if (drag && moved < 6) this._click(e.offsetX, e.offsetY);
      drag = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  _zoomAt(sx, sy, f) {
    const [wx, wz] = this.toWorld(sx, sy);
    this.zoom = Math.max(0.2, Math.min(8, this.zoom * f));
    this.cx = wx - (sx - this.W / 2) / this.zoom;
    this.cz = wz - (sy - this.H / 2) / this.zoom;
    this.draw();
  }

  _visible(route) {
    return !this.hidden.has(String(route.id));
  }

  /** Bus or stop under the pointer. */
  _pick(sx, sy) {
    const B = this.buses;
    if (!B) return null;
    let best = null;
    let bd = 14 * 14;
    for (const b of B.buses) {
      if (!this._visible(b.route)) continue;
      const [x, y] = this.toScreen(b.x, b.z);
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = { bus: b };
      }
    }
    for (const s of B.stops) {
      if (!s.routes.some((r) => this._visible(r))) continue;
      const [x, y] = this.toScreen(s.x, s.z);
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = { stop: s };
      }
    }
    return best;
  }

  _hover(sx, sy) {
    const hit = this._pick(sx, sy);
    this.tipEl.classList.toggle('hidden', !hit);
    if (!hit) return;
    this.tipEl.textContent = hit.stop ? hit.stop.name : `${hit.bus.label} → ${hit.bus.nextStop?.name ?? ''}`;
    this.tipEl.style.transform = `translate(${sx + 14}px, ${sy - 10}px)`;
  }

  _click(sx, sy) {
    const hit = this._pick(sx, sy);
    this._select(hit?.stop || null, hit?.bus || null);
    bus.emit('sfx', { name: 'click' });
  }

  _nearest() {
    const p = this.world.player.pos;
    const s = this.buses?.nearestStop(p.x, p.z);
    if (!s) return;
    this.cx = s.x;
    this.cz = s.z;
    this.zoom = Math.max(this.zoom, 2.2);
    this._select(s);
    bus.emit('sfx', { name: 'click' });
  }

  // ── side panel ─────────────────────────────────────────────────────────────────────────
  _renderRoutes() {
    const B = this.buses;
    if (!B?.routes.length) {
      this.routesEl.innerHTML = '<div class="tl-empty">No buses are running.</div>';
      return;
    }
    this._counts = B.routes.map((r) => B.buses.filter((b) => b.route === r).length).join();
    this.routesEl.innerHTML = B.routes
      .map((r) => {
        const n = B.buses.filter((b) => b.route === r).length;
        const on = this._visible(r);
        return `<button class="tl-route${on ? ' on' : ''}" data-route="${esc(r.id)}" style="--rc:${esc(r.color)}">
          <i></i><span class="tl-rn">${esc(r.name)}</span><small>${n} bus${n === 1 ? '' : 'es'} · ${r.stopList.length} stops</small><em>${on ? 'ON' : 'OFF'}</em></button>`;
      })
      .join('');
  }

  _select(stop, theBus = null) {
    const B = this.buses;
    this.sel = stop;
    this.selBus = theBus;
    const el = this.stopEl;
    if (!B || (!stop && !theBus)) {
      el.classList.add('hidden');
      this.draw();
      return;
    }
    el.classList.remove('hidden');
    if (stop) {
      const chips = stop.routes.map((r) => `<span class="tl-chip" style="--rc:${esc(r.color)}">${esc(r.name)}</span>`).join('');
      el.innerHTML = `<div class="tl-sname">🚏 ${esc(stop.name)}</div><div class="tl-chips">${chips}</div><h4>Next arrivals</h4><div class="tl-rows"></div>`;
    } else {
      const b = theBus;
      const riding = B.riding === b ? ' · <b>you are on it</b>' : '';
      el.innerHTML = `<div class="tl-sname">🚌 ${esc(b.label)}${riding}</div><div class="tl-chips"><span class="tl-chip" style="--rc:${esc(b.route.color)}">${esc(b.route.name)}</span></div>
        <h4>Upcoming stops</h4><div class="tl-rows"></div>`;
    }
    this._rowsEl = el.querySelector('.tl-rows');
    this._rowEls.clear();
    this._fillRows();
    this.draw();
  }

  /** (Re)fill the arrival rows of the selection in place: rows are reused by key and re-ordered. */
  _fillRows() {
    const B = this.buses;
    const box = this._rowsEl;
    if (!B || !box || !box.isConnected) return;
    const rows = [];
    if (this.sel) {
      for (const a of B.arrivals(this.sel, 6)) {
        if (this._visible(a.route)) rows.push({ key: a.bus.label, color: a.route.color, name: a.bus.label, eta: a.eta });
      }
    } else if (this.selBus) {
      const b = this.selBus;
      if (B.buses.includes(b)) {
        const list = b.route.stopList;
        const start = b.atStop ? b.atStop.index : (b.nextStop?.index ?? 0);
        for (let k = 0; k < Math.min(5, list.length); k++) {
          const s = list[(start + k) % list.length];
          rows.push({ key: s.id ?? s.name, color: b.route.color, name: s.name, eta: B.eta(b, s) });
        }
      }
    }
    if (!rows.length) {
      const msg = this.sel ? 'No buses on the routes shown.' : 'Out of service.';
      if (box.dataset.empty !== msg) {
        box.innerHTML = `<div class="tl-empty">${msg}</div>`;
        box.dataset.empty = msg;
        this._rowEls.clear();
      }
      return;
    }
    if (box.dataset.empty) {
      box.innerHTML = '';
      delete box.dataset.empty;
    }
    const keep = new Set();
    rows.forEach((r, i) => {
      let row = this._rowEls.get(r.key);
      if (!row) {
        const el = document.createElement('div');
        el.className = 'tl-arr';
        el.innerHTML = '<i></i><span></span><b></b>';
        row = { el, i: el.firstChild, name: el.children[1], eta: el.children[2] };
        row.i.style.background = r.color;
        row.name.textContent = r.name;
        this._rowEls.set(r.key, row);
      }
      const t = fmtLive(r.eta);
      if (row.eta.textContent !== t) row.eta.textContent = t;
      if (box.children[i] !== row.el) box.insertBefore(row.el, box.children[i] || null);
      keep.add(r.key);
    });
    for (const [key, row] of this._rowEls) {
      if (keep.has(key)) continue;
      row.el.remove();
      this._rowEls.delete(key);
    }
  }

  // ── drawing ────────────────────────────────────────────────────────────────────────────
  _baseMap() {
    if (this.hud.mapCanvas) return { canvas: this.hud.mapCanvas, scale: this.hud.mapScale };
    if (!this._own) {
      // the HUD normally shares its pre-drawn campus map; build one if it doesn't
      const w = this.world;
      const b = w.bounds;
      const S = 0.5;
      const c = document.createElement('canvas');
      c.width = Math.ceil((b.maxX - b.minX) * S);
      c.height = Math.ceil((b.maxZ - b.minZ) * S);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#9fb08c';
      ctx.fillRect(0, 0, c.width, c.height);
      drawMapLayers(ctx, w.data, (x, z) => [(x - b.minX) * S, (z - b.minZ) * S], S, { forMinimap: true });
      this._own = { canvas: c, scale: S };
    }
    return this._own;
  }

  draw() {
    if (!this.open) return;
    const ctx = this.ctx;
    const w = this.world;
    const b = w.bounds;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0d2238';
    ctx.fillRect(0, 0, this.W, this.H);
    const base = this._baseMap();
    const [x0, y0] = this.toScreen(b.minX, b.minZ);
    ctx.imageSmoothingEnabled = this.zoom < 2.5;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(base.canvas, x0, y0, (base.canvas.width / base.scale) * this.zoom, (base.canvas.height / base.scale) * this.zoom);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(6, 22, 40, 0.35)';
    ctx.fillRect(0, 0, this.W, this.H);

    const B = this.buses;
    if (B) {
      const lw = Math.max(3, Math.min(8, 4 * this.zoom));
      const routes = B.routes.filter((r) => this._visible(r));
      const focus = this.selBus?.route;
      // casing, then colour; the selected bus's route on top
      const order = focus ? routes.filter((r) => r !== focus).concat(routes.includes(focus) ? [focus] : []) : routes;
      // routes sharing a street run side by side, like the TransLoc app draws them
      const off = (r) => (B.routes.indexOf(r) - (B.routes.length - 1) / 2) * lw * 0.8;
      for (const r of order) this._line(r.path, lw + 3, 'rgba(0, 18, 36, 0.8)', off(r));
      for (const r of order) this._line(r.path, lw, r.color, off(r));
      if (this.zoom > 0.9) for (const r of order) this._arrows(r, lw, off(r));
      // stops
      const rad = Math.max(3, Math.min(7, 2.6 * this.zoom));
      for (const s of B.stops) {
        const rs = s.routes.filter((r) => this._visible(r));
        if (!rs.length) continue;
        const [x, y] = this.toScreen(s.x, s.z);
        if (x < -20 || y < -20 || x > this.W + 20 || y > this.H + 20) continue;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rs[0].color;
        ctx.stroke();
        if (this.zoom > 2.4 || s === this.sel) this._text(s.name, x, y - rad - 9, '700 12px system-ui', '#fff');
      }
      // buses
      for (const bb of B.buses) {
        if (!this._visible(bb.route)) continue;
        const [x, y] = this.toScreen(bb.x, bb.z);
        this._busMarker(x, y, bb.yaw, bb.route.color, bb === B.riding || bb === this.selBus);
      }
    }
    // selection ring
    if (this.sel) {
      const [x, y] = this.toScreen(this.sel.x, this.sel.z);
      ctx.strokeStyle = '#eaaa00';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    // player
    const p = w.player;
    if (!B?.riding) {
      const [px, py] = this.toScreen(p.pos.x, p.pos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)));
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(8, 9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fillStyle = '#eaaa00';
      ctx.strokeStyle = '#00213d';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
      this._text('You', px, py + 20, '800 11px system-ui', '#ffe28a');
    }
    this._text('N ▲', 34, this.H - 30, '800 14px system-ui', '#fff');
  }

  /** Polyline shifted `off` px to the right of its direction (vertex normals averaged). */
  _line(path, width, color, off = 0) {
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    const n = path.length / 2;
    for (let i = 0; i < n; i++) {
      const [x, y] = this.toScreen(path[i * 2], path[i * 2 + 1]);
      let nx = 0, ny = 0;
      for (const j of [i - 1, i]) {
        if (j < 0 || j + 1 >= n) continue;
        const dx = path[j * 2 + 2] - path[j * 2], dz = path[j * 2 + 3] - path[j * 2 + 1];
        const l = Math.hypot(dx, dz) || 1;
        nx -= dz / l;
        ny += dx / l;
      }
      const l = Math.hypot(nx, ny) || 1;
      const px = x + (nx / l) * off, py = y + (ny / l) * off;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  /** Small chevrons every ~140 px showing the direction of travel. */
  _arrows(route, lw, off) {
    const ctx = this.ctx;
    const p = route.path;
    let acc = 70;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, ay] = this.toScreen(p[i], p[i + 1]);
      const [bx, by] = this.toScreen(p[i + 2], p[i + 3]);
      const l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-3) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l;
      for (let t = 140 - acc; t < l; t += 140) {
        const x = ax + ux * t - uy * off, y = ay + uy * t + ux * off;
        const s = lw * 0.55;
        ctx.beginPath();
        ctx.moveTo(x + ux * s * 1.4, y + uy * s * 1.4);
        ctx.lineTo(x - ux * s - uy * s, y - uy * s + ux * s);
        ctx.lineTo(x - ux * s + uy * s, y - uy * s - ux * s);
        ctx.closePath();
        ctx.fill();
      }
      acc = (acc + l) % 140;
    }
  }

  _busMarker(x, y, yaw, color, hi) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
    const r = hi ? 12 : 10;
    ctx.beginPath();
    ctx.moveTo(0, -r - 7);
    ctx.lineTo(r * 0.75, -r + 2);
    ctx.arc(0, 0, r, -Math.PI / 2 + 0.85, Math.PI * 1.5 - 0.85);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = hi ? 3.5 : 2.5;
    ctx.strokeStyle = hi ? '#eaaa00' : '#fff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }

  _text(s, x, y, font, color) {
    const ctx = this.ctx;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0, 25, 45, 0.85)';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
}

/** Arrival time for the live list: "now", seconds when close, else minutes (like the TransLoc app). */
function fmtLive(t) {
  if (t == null) return '—';
  if (t < 20) return 'now';
  if (t < 90) return `${Math.max(20, Math.round(t / 5) * 5)} s`;
  return fmtEta(t);
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '[]').map(String);
  } catch (e) {
    return [];
  }
}

function save(list) {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch (e) {
    /* private mode: toggles just don't persist */
  }
}
