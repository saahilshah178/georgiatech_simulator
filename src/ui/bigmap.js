// Full-screen map (M). North-up, drag to pan, wheel / pinch to zoom, click to select a spot or a
// landmark, then fast-travel there. Redraws only on interaction — never per frame.
import { bus } from '../core/events.js';
import { findArea, findBuilding, findTallest } from '../game/geo.js';

const KEY_PLACES = [
  ['Tech Tower', (w) => findTallest(w, 'Tech Tower')],
  ['Tech Green', (w) => findArea(w, 'Tech Green')],
  ['Bobby Dodd Stadium', (w) => findArea(w, 'Bobby Dodd Stadium')],
  ['Klaus', (w) => findBuilding(w, 'Christopher W. Klaus Advanced Computing Building')],
  ['Student Center', (w) => findBuilding(w, 'John Lewis Student Center')],
  ['Tech Square', (w) => findBuilding(w, 'Georgia Tech Hotel & Conference Center')],
  ['CODA', (w) => findTallest(w, 'CODA')],
  ['Bank of America Plaza', (w) => findTallest(w, 'Bank of America Plaza')],
  ['North Ave Apartments', (w) => findBuilding(w, 'North Avenue Apartments North')],
];

export class BigMap {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.hud = hud;
    this.open = false;
    this.el = document.createElement('div');
    this.el.className = 'overlay bigmap hidden';
    this.el.innerHTML = `
      <canvas></canvas>
      <div class="mapbar panel">
        <b>Campus map</b>
        <span class="legend"><i class="lg-poi"></i>Discovered <i class="lg-dim"></i>Undiscovered <i class="lg-ms"></i>Missions <i class="lg-t"></i>T nearby</span>
        <span class="counts"></span>
        <button class="btn ghost close">Close <kbd>M</kbd></button>
      </div>
      <div class="mapsel panel hidden"><div class="ms-name"></div><div class="ms-sub"></div><button class="btn travel">Fast travel here</button></div>
      <div class="maptip panel hidden"></div>
      <div class="maphelp">Drag to pan · scroll to zoom · click to pick a spot</div>`;
    hud.root.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.selEl = this.el.querySelector('.mapsel');
    this.tipEl = this.el.querySelector('.maptip');
    this.countsEl = this.el.querySelector('.counts');
    this.el.querySelector('.close').addEventListener('click', () => game.toggleMap(false));
    this.el.querySelector('.travel').addEventListener('click', () => this._travel());
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1;
    this.sel = null;
    this.labels = null;
    this._bindInput();
    window.addEventListener('resize', () => this.open && this._resize());
  }

  toggle(on) {
    this.open = on;
    this.el.classList.toggle('hidden', !on);
    if (!on) return;
    const p = this.world.player.pos;
    this.cx = p.x;
    this.cz = p.z;
    this.sel = null;
    this.selEl.classList.add('hidden');
    if (!this.labels) this.labels = KEY_PLACES.map(([name, f]) => ({ name, at: f(this.world) })).filter((l) => l.at);
    this._resize();
    this.zoom = Math.min(this.W, this.H) / 1100;
    const g = this.game;
    const pois = this.world.pois;
    this.countsEl.innerHTML = `<span>T ${g.collectibles?.count ?? 0}/${g.collectibles?.total ?? 0}</span>${pois ? `<span>★ ${pois.discoveredCount ?? 0}/${pois.total ?? 0}</span>` : ''}`;
    this.draw();
  }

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
      } else {
        this._hover(e.offsetX, e.offsetY);
      }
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
    this.zoom = Math.max(0.15, Math.min(6, this.zoom * f));
    this.cx = wx - (sx - this.W / 2) / this.zoom;
    this.cz = wz - (sy - this.H / 2) / this.zoom;
    this.draw();
  }

  _pick(sx, sy) {
    let best = null, bd = 12 * 12;
    for (const p of this.world.pois?.places || []) {
      const [x, y] = this.toScreen(p.x, p.z);
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = { name: p.nick || p.name, sub: p.discovered ? p.name : 'Undiscovered landmark', x: p.x, z: p.z };
      }
    }
    for (const m of this.game.missions?.list || []) {
      const [x, y] = this.toScreen(m.beacon.x, m.beacon.z);
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = { name: `${m.def.icon} ${m.def.title}`, sub: m.def.night ? 'Mission · night only' : 'Mission start', x: m.beacon.x, z: m.beacon.z };
      }
    }
    return best;
  }

  _hover(sx, sy) {
    const hit = this._pick(sx, sy);
    this.tipEl.classList.toggle('hidden', !hit);
    if (!hit) return;
    this.tipEl.textContent = hit.name;
    this.tipEl.style.transform = `translate(${sx + 14}px, ${sy - 10}px)`;
  }

  _click(sx, sy) {
    const hit = this._pick(sx, sy);
    if (hit) this.sel = hit;
    else {
      const [x, z] = this.toWorld(sx, sy);
      const b = this.world.collision.buildingAt(x, z);
      this.sel = { name: b?.name || (b ? 'Rooftop' : 'This spot'), sub: `${Math.round(x)}, ${Math.round(z)}`, x, z };
    }
    this.selEl.classList.remove('hidden');
    this.selEl.querySelector('.ms-name').textContent = this.sel.name;
    this.selEl.querySelector('.ms-sub').textContent = this.sel.sub;
    const busy = !!this.game.missions?.active;
    const btn = this.selEl.querySelector('.travel');
    btn.disabled = busy;
    btn.textContent = busy ? 'Finish your mission first' : 'Fast travel here';
    bus.emit('sfx', { name: 'click' });
    this.draw();
  }

  _travel() {
    if (!this.sel || this.game.missions?.active) return;
    this.game.fastTravel(this.sel.x, this.sel.z, this.sel.name);
  }

  draw() {
    if (!this.open) return;
    const ctx = this.ctx;
    const w = this.world;
    const b = w.bounds;
    const S = this.hud.mapScale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0d2238';
    ctx.fillRect(0, 0, this.W, this.H);
    if (this.hud.mapCanvas) {
      const [x0, y0] = this.toScreen(b.minX, b.minZ);
      const mc = this.hud.mapCanvas;
      ctx.imageSmoothingEnabled = this.zoom < 2.5;
      ctx.drawImage(mc, x0, y0, (mc.width / S) * this.zoom, (mc.height / S) * this.zoom);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // interstate label
    if (this.zoom > 0.25) {
      const [ix, iy] = this.toScreen(600, 250);
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(-Math.PI / 2);
      this._text('DOWNTOWN CONNECTOR · I-75/85', 0, 0, '700 11px system-ui', 'rgba(255,255,255,0.75)');
      ctx.restore();
    }
    // key places
    for (const l of this.labels || []) {
      const [x, y] = this.toScreen(l.at.x, l.at.z);
      this._text(l.name, x, y - 12, '800 13px system-ui', '#fff');
    }
    // nearby T tokens
    const p = w.player;
    for (const t of this.game.collectibles?.near(p.pos.x, p.pos.z, 160) || []) {
      const [x, y] = this.toScreen(t.x, t.z);
      this._dot(x, y, 3.5, '#ffe28a', 'rgba(0,0,0,0.5)');
    }
    // landmarks
    for (const poi of w.pois?.places || []) {
      const [x, y] = this.toScreen(poi.x, poi.z);
      if (x < -10 || y < -10 || x > this.W + 10 || y > this.H + 10) continue;
      this._dot(x, y, poi.tier === 1 ? 5 : 4, poi.discovered ? '#eaaa00' : 'rgba(255,255,255,0.35)', '#00213d');
      if (poi.discovered && this.zoom > 1.4) this._text(poi.nick || poi.name, x, y + 12, '600 11px system-ui', '#f3e6b8');
    }
    // missions
    for (const m of this.game.missions?.list || []) {
      const [x, y] = this.toScreen(m.beacon.x, m.beacon.z);
      const ok = this.game.missions.available(m);
      this._dot(x, y, 9, ok ? m.def.color : 'rgba(120,120,140,0.8)', '#00213d');
      this._text(m.def.icon, x, y + 1, '11px system-ui', '#000');
    }
    // active checkpoint
    const a = this.game.missions?.active;
    if (a) {
      const c = a.course.cps[a.next];
      const [x, y] = this.toScreen(c.x, c.z);
      this._dot(x, y, 7, '#ffd84a', '#fff');
    }
    // selection
    if (this.sel) {
      const [x, y] = this.toScreen(this.sel.x, this.sel.z);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.moveTo(x - 18, y);
      ctx.lineTo(x - 6, y);
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + 18, y);
      ctx.moveTo(x, y - 18);
      ctx.lineTo(x, y - 6);
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x, y + 18);
      ctx.stroke();
    }
    // player arrow (north-up map: heading h points along (sin h, cos h) = screen (x, y))
    const [px, py] = this.toScreen(p.pos.x, p.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)));
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 10);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fillStyle = '#eaaa00';
    ctx.strokeStyle = '#00213d';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    // north
    this._text('N ▲', this.W - 36, 84, '800 14px system-ui', '#fff');
  }

  _dot(x, y, r, fill, stroke) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  _text(s, x, y, font, color) {
    const ctx = this.ctx;
    ctx.font = font;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,25,45,0.85)';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
}
