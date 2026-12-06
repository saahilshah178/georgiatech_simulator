// Full-screen map (M). North-up vector map (crisp at any zoom / DPI): drag / pinch / wheel to move,
// labels for districts, streets, greens and buildings that appear with zoom, every mission start,
// landmarks, shops, Stinger routes, nearby T's and GTPD. Click to drop a waypoint (shown on the
// minimap and as an on-screen marker), search for a place, fast travel. Redraws only on interaction.
import { bus } from '../core/events.js';
import { icon, iconImage, MISSION_ICONS } from './icons.js';

// ── shared map style (the minimap paints the same layers into a raster) ────────────────────
export const MAP_BG = '#112b47';
const AREA_FILL = {
  grass: '#1d4a40', pitch: '#22604a', stadium: '#1f3f5f', wood: '#19443a', shrub: '#1c473d', water: '#1b5786',
  parking: '#183857', plaza: '#1c3b5b', bikepark: '#183857', playground: '#22524a', track: '#6a3a35', sand: '#4a4a3a', dirt: '#3a3d38',
};
const ROAD_STYLE = {
  // [width m, colour]
  motorway: [15, '#d9a521'], motorway_link: [7, '#d9a521'], trunk: [12, '#b3a369'], trunk_link: [7, '#b3a369'],
  primary: [11, '#b3a369'], secondary: [10, '#8ea2b7'], tertiary: [8.5, '#7d93ab'], tertiary_link: [6, '#7d93ab'],
  residential: [7, '#5f7892'], unclassified: [7, '#5f7892'], pedestrian: [5, '#3f5c7a'], service: [4, '#46607c'],
};
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);

/** Path2D layers of the whole map in world metres, built once. */
export function buildMapLayers(data) {
  const ring = (path, r) => {
    for (let i = 0; i < r.length; i += 2) {
      if (i === 0) path.moveTo(r[0], r[1]);
      else path.lineTo(r[i], r[i + 1]);
    }
    path.closePath();
  };
  const poly = (path, pts) => {
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) path.moveTo(pts[0], pts[1]);
      else path.lineTo(pts[i], pts[i + 1]);
    }
  };
  const areas = {};
  for (const a of data.areas) {
    if (a.ring.length < 6 || !AREA_FILL[a.kind]) continue;
    ring((areas[a.kind] ||= new Path2D()), a.ring);
  }
  const pitchLines = new Path2D();
  for (const a of data.areas) if (a.kind === 'pitch' || a.kind === 'track') ring(pitchLines, a.ring);
  const roads = {};
  for (const r of data.roads) poly((roads[r.kind in ROAD_STYLE ? r.kind : 'service'] ||= new Path2D()), r.pts);
  const paths = new Path2D();
  for (const p of data.paths) if (!p.passage) poly(paths, p.pts);
  const rail = new Path2D();
  for (const l of data.lines) if (l.kind === 'rail' || l.kind === 'light_rail' || l.kind === 'subway') poly(rail, l.pts);
  const named = new Path2D();
  const plain = new Path2D();
  for (const b of data.buildings) {
    if (b.hidden) continue;
    const p = b.name ? named : plain;
    ring(p, b.ring);
    for (const h of b.holes) ring(p, h);
  }
  return { areas, pitchLines, roads, paths, rail, named, plain };
}

/** Paint the layers with the current transform (world metres → pixels, `ppm` pixels per metre). */
export function paintMap(ctx, L, ppm, opts = {}) {
  const px = (v) => v / ppm; // a width in screen pixels, in metres
  for (const k in L.areas) {
    ctx.fillStyle = AREA_FILL[k];
    ctx.fill(L.areas[k]);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = px(1);
  ctx.stroke(L.pitchLines);
  if (ppm > 0.5 || opts.minimap) {
    ctx.strokeStyle = '#2b4a69';
    ctx.lineWidth = Math.max(2.2, px(1));
    ctx.stroke(L.paths);
  }
  ctx.setLineDash([px(5), px(4)]);
  ctx.strokeStyle = '#5d7590';
  ctx.lineWidth = px(1.6);
  ctx.stroke(L.rail);
  ctx.setLineDash([]);
  ctx.fillStyle = '#233f5d';
  ctx.fill(L.plain, 'evenodd');
  ctx.fillStyle = '#2f5276';
  ctx.fill(L.named, 'evenodd');
  if (ppm > 1.2) {
    ctx.strokeStyle = 'rgba(179,163,105,0.45)';
    ctx.lineWidth = px(1);
    ctx.stroke(L.named);
  }
  // roads: dark casing under all of them, then the fills (minor first, major on top)
  const order = ['service', 'pedestrian', 'unclassified', 'residential', 'tertiary_link', 'tertiary', 'secondary', 'trunk_link', 'primary', 'trunk', 'motorway_link', 'motorway'];
  const minW = opts.minimap ? 1.6 : 1.1;
  for (const k of order) {
    if (!L.roads[k]) continue;
    const [w] = ROAD_STYLE[k];
    if (k === 'service' && ppm < 0.35) continue;
    ctx.strokeStyle = '#0b1f35';
    ctx.lineWidth = Math.max(w + 2.4, px(minW + 1.6));
    ctx.stroke(L.roads[k]);
  }
  for (const k of order) {
    if (!L.roads[k]) continue;
    const [w, c] = ROAD_STYLE[k];
    if (k === 'service' && ppm < 0.35) continue;
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(w, px(MAJOR.has(k) ? minW + 0.8 : minW));
    ctx.stroke(L.roads[k]);
  }
}

// ── labels ────────────────────────────────────────────────────────────────────────────────
const DISTRICTS = [
  ['GEORGIA TECH', -120, 40], ['TECH SQUARE', 700, -230], ['MIDTOWN', 1060, -420], ['HOME PARK', -520, -760],
  ['SONO', 1000, 760], ['CENTENNIAL PLACE', 330, 760], ['ENGLISH AVENUE', -880, 760], ['WEST MIDTOWN', -1060, -300],
];

const shortStreet = (n) => n.replace(/ (Northwest|Northeast|Southwest|Southeast)$/, (m) => ` ${m.trim().replace(/orth|outh|est|ast/g, '')}`).replace(/ Street\b/, ' St').replace(/ Avenue\b/, ' Ave').replace(/ Drive\b/, ' Dr').replace(/ Boulevard\b/, ' Blvd').replace(/ Road\b/, ' Rd');
const shortName = (n) => n.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^(The )?Georgia Tech /, '').trim();

function buildLabels(world) {
  const out = [];
  for (const [t, x, z] of DISTRICTS) out.push({ t, x, z, kind: 'district', min: 0, max: 1.1, pri: 0 });
  // streets: one label per ~380 m of each named street, rotated along it
  const seen = new Map();
  for (const r of world.data.roads) {
    if (!r.name || !(r.kind in ROAD_STYLE) || r.kind === 'service' || r.kind.endsWith('_link')) continue;
    const name = shortStreet(r.name);
    const pts = r.pts;
    const n = pts.length / 2;
    let acc = seen.get(name) ?? 200;
    for (let i = 1; i < n; i++) {
      const len = Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
      acc += len;
      if (acc < 400 || i === n - 1) continue;
      // direction from a chord a couple of vertices either side, so short kinks don't tilt the text
      const a0 = Math.max(0, i - 2), a1 = Math.min(n - 1, i + 1);
      const dx = pts[a1 * 2] - pts[a0 * 2], dz = pts[a1 * 2 + 1] - pts[a0 * 2 + 1];
      const chord = Math.hypot(dx, dz);
      if (chord < 50) continue;
      let a = Math.atan2(dz, dx);
      if (a > Math.PI / 2) a -= Math.PI;
      if (a < -Math.PI / 2) a += Math.PI;
      out.push({ t: name, x: pts[i * 2], z: pts[i * 2 + 1], a, kind: 'street', min: MAJOR.has(r.kind) ? 0.4 : 0.85, pri: MAJOR.has(r.kind) ? 2 : 5, segLen: chord });
      acc = 0;
    }
    seen.set(name, acc);
  }
  // greens, fields, plazas
  for (const a of world.data.areas) {
    if (!a.name || a.kind === 'bikepark' || a.ring.length < 6) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) {
      minX = Math.min(minX, a.ring[i]); maxX = Math.max(maxX, a.ring[i]);
      minZ = Math.min(minZ, a.ring[i + 1]); maxZ = Math.max(maxZ, a.ring[i + 1]);
    }
    const size = (maxX - minX) * (maxZ - minZ);
    const park = a.kind === 'parking';
    out.push({ t: shortName(a.name), x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, kind: park ? 'minor' : 'green', min: park ? 2.6 : size > 25000 ? 0.55 : size > 6000 ? 1.0 : 1.7, pri: park ? 9 : size > 25000 ? 3 : 6 });
  }
  // named buildings (a landmark's nickname when it has one)
  const nick = new Map();
  for (const p of world.pois?.places || []) if (p.nick) nick.set(p.name, p.nick);
  for (const b of world.data.buildings) {
    if (!b.name || b.hidden) continue;
    const big = b.area > 7000, mid = b.area > 2200;
    out.push({ t: nick.get(b.name) || shortName(b.name), x: b.x, z: b.z, kind: 'bldg', min: big ? 0.6 : mid ? 1.05 : 1.8, pri: big ? 4 : mid ? 7 : 8, b });
  }
  out.sort((p, q) => p.pri - q.pri);
  return out;
}

const PRES_LABEL = 'Photo with the President';
const FONTS = {
  district: '800 15px "Barlow Condensed", Inter, system-ui, sans-serif',
  street: 'italic 600 11px Inter, system-ui, sans-serif',
  green: '600 11px Inter, system-ui, sans-serif',
  bldg: '600 11px Inter, system-ui, sans-serif',
  minor: '500 10px Inter, system-ui, sans-serif',
  marker: '700 12px Inter, system-ui, sans-serif',
  sub: '600 10.5px Inter, system-ui, sans-serif',
};
const COLORS = { district: 'rgba(214,201,150,0.85)', street: '#c6d3e1', green: '#9fd6b7', bldg: '#eef2f6', minor: '#9fb2c6' };

const LAYERS = [
  ['missions', 'flag', 'Missions'],
  ['landmarks', 'star', 'Landmarks'],
  ['shops', 'food', 'Food & shops'],
  ['buses', 'bus', 'Stinger routes'],
  ['tokens', 'token', "T's nearby"],
  ['police', 'police', 'GTPD'],
  ['labels', 'building', 'Place names'],
];
const LAYER_KEY = 'gtsim.maplayers';
const MEDAL_RING = { gold: '#eaaa00', silver: '#d5dbe2', bronze: '#c8814a' };

export class BigMap {
  constructor(world, game, hud) {
    this.world = world;
    this.game = game;
    this.hud = hud;
    this.open = false;
    this.layers = { missions: true, landmarks: true, shops: true, buses: true, tokens: true, police: true, labels: true };
    try {
      Object.assign(this.layers, JSON.parse(localStorage.getItem(LAYER_KEY) || '{}'));
    } catch { /* defaults */ }
    this.el = document.createElement('div');
    this.el.className = 'overlay bigmap hidden';
    this.el.innerHTML = `
      <canvas></canvas>
      <div class="mapbar panel">
        <span class="mb-title">${icon('map')}<b>Campus Map</b></span>
        <label class="mapsearch">${icon('search')}<input type="search" placeholder="Search buildings, streets, food…" autocomplete="off" spellcheck="false"><ul class="results hidden"></ul></label>
        <span class="counts"></span>
        <button class="iconbtn layersbtn" title="Layers">${icon('layers')}</button>
        <button class="btn ghost close">Close <kbd>M</kbd></button>
      </div>
      <div class="maplegend panel">
        <h4>Layers</h4>
        ${LAYERS.map(([k, ic, t]) => `<button class="lyr" data-layer="${k}">${icon(ic)}<span>${t}</span><i class="tick"></i></button>`).join('')}
      </div>
      <div class="mapzoom panel"><button data-z="in" title="Zoom in">${icon('plus')}</button><button data-z="out" title="Zoom out">${icon('minus')}</button><button data-z="me" title="Centre on me">${icon('crosshair')}</button></div>
      <div class="mapsel panel hidden">
        <div class="ms-top"><span class="ms-ic"></span><div><div class="ms-name"></div><div class="ms-sub"></div></div></div>
        <div class="ms-extra"></div>
        <div class="ms-btns"><button class="btn ghost wp"></button><button class="btn travel"></button></div>
      </div>
      <div class="maptip panel hidden"></div>
      <div class="maphelp">${icon('waypoint')} Click to set a waypoint · drag to pan · scroll or pinch to zoom</div>`;
    hud.root.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.selEl = this.el.querySelector('.mapsel');
    this.tipEl = this.el.querySelector('.maptip');
    this.countsEl = this.el.querySelector('.counts');
    this.legendEl = this.el.querySelector('.maplegend');
    this.searchEl = this.el.querySelector('.mapsearch input');
    this.resultsEl = this.el.querySelector('.results');
    this.el.querySelector('.close').addEventListener('click', () => game.toggleMap(false));
    this.el.querySelector('.travel').addEventListener('click', () => this._travel());
    this.el.querySelector('.wp').addEventListener('click', () => this._toggleWaypoint());
    this.el.querySelector('.layersbtn').addEventListener('click', () => this.legendEl.classList.toggle('show'));
    this.legendEl.addEventListener('click', (e) => {
      const b = e.target.closest('.lyr');
      if (!b) return;
      const k = b.dataset.layer;
      this.layers[k] = !this.layers[k];
      try {
        localStorage.setItem(LAYER_KEY, JSON.stringify(this.layers));
      } catch { /* not persisted */ }
      this._syncLegend();
      this.draw();
    });
    this.el.querySelector('.mapzoom').addEventListener('click', (e) => {
      const z = e.target.closest('button')?.dataset.z;
      if (z === 'in') this._animateTo(this.cx, this.cz, this.zoom * 1.6);
      else if (z === 'out') this._animateTo(this.cx, this.cz, this.zoom / 1.6);
      else if (z === 'me') this._animateTo(this.world.player.pos.x, this.world.player.pos.z, Math.max(this.zoom, 1.2));
    });
    this._bindSearch();
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1;
    this.sel = null;
    this._bindInput();
    this._syncLegend();
    window.addEventListener('resize', () => this.open && this._resize());
  }

  toggle(on) {
    this.open = on;
    this.el.classList.toggle('hidden', !on);
    if (!on) {
      this.resultsEl.classList.add('hidden');
      this.searchEl.blur();
      return;
    }
    const w = this.world;
    if (!this.L) {
      this.L = buildMapLayers(w.data);
      this.labels = buildLabels(w);
    }
    const p = w.player.pos;
    this.cx = p.x;
    this.cz = p.z;
    this.sel = null;
    this.selEl.classList.add('hidden');
    this._resize();
    this.zoom = Math.min(this.W, this.H) / 1000;
    const g = this.game;
    const pois = w.pois;
    this.countsEl.innerHTML = `<span class="chip">${icon('token')}${g.collectibles?.count ?? 0}/${g.collectibles?.total ?? 0}</span>${pois ? `<span class="chip">${icon('star', 'gold')}${pois.discoveredCount ?? 0}/${pois.total ?? 0}</span>` : ''}`;
    // re-show the waypoint's card so it can be cleared / travelled to
    const wp = this.hud.waypoint;
    if (wp) this._select({ ...wp, sub: wp.sub || 'Waypoint' }, false);
    this.draw();
  }

  _syncLegend() {
    for (const b of this.legendEl.querySelectorAll('.lyr')) b.classList.toggle('on', !!this.layers[b.dataset.layer]);
  }

  _resize() {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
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
    const pts = new Map();
    let pinchD = 0;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
      drag = [e.clientX, e.clientY];
      moved = pts.size > 1 ? 99 : 0;
      this._anim = null;
      this.resultsEl.classList.add('hidden');
      this.searchEl.blur();
    });
    c.addEventListener('pointermove', (e) => {
      if (pts.size === 2 && pts.has(e.pointerId)) {
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const r = c.getBoundingClientRect();
        if (pinchD > 0) this._zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinchD);
        pinchD = d;
        return;
      }
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (drag && pts.size === 1) {
        const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
        moved += Math.abs(dx) + Math.abs(dy);
        this.cx -= dx / this.zoom;
        this.cz -= dy / this.zoom;
        drag = [e.clientX, e.clientY];
        this.tipEl.classList.add('hidden');
        this.draw();
      } else if (!drag) this._hover(e.offsetX, e.offsetY);
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (drag && moved < 6 && e.type === 'pointerup') this._click(e.offsetX, e.offsetY);
      if (!pts.size) drag = null;
      else drag = [...pts.values()][0];
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => this.tipEl.classList.add('hidden'));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._anim = null;
      // trackpad: ctrl+wheel is a pinch, a sideways swipe pans; a mouse wheel zooms
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        this.cx += e.deltaX / this.zoom;
        this.cz += e.deltaY / this.zoom;
        this.draw();
        return;
      }
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      this._zoomAt(e.offsetX, e.offsetY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)));
    }, { passive: false });
  }

  _zoomAt(sx, sy, f) {
    const [wx, wz] = this.toWorld(sx, sy);
    this.zoom = Math.max(0.2, Math.min(8, this.zoom * f));
    this.cx = wx - (sx - this.W / 2) / this.zoom;
    this.cz = wz - (sy - this.H / 2) / this.zoom;
    this.draw();
  }

  /** Smoothly move the view (instant with reduced motion). */
  _animateTo(x, z, zoom) {
    zoom = Math.max(0.2, Math.min(8, zoom));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(this, { cx: x, cz: z, zoom });
      this.draw();
      return;
    }
    const a = { x0: this.cx, z0: this.cz, l0: Math.log(this.zoom), x, z, l1: Math.log(zoom), t: 0 };
    this._anim = a;
    let last = performance.now();
    const tick = (now) => {
      if (this._anim !== a || !this.open) return;
      a.t = Math.min(1, a.t + (now - last) / 450);
      last = now;
      const k = 1 - (1 - a.t) ** 3;
      this.cx = a.x0 + (a.x - a.x0) * k;
      this.cz = a.z0 + (a.z - a.z0) * k;
      this.zoom = Math.exp(a.l0 + (a.l1 - a.l0) * k);
      this._paint();
      if (a.t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ── picking ─────────────────────────────────────────────────────────────────────────────
  _pick(sx, sy) {
    let best = null, bd = 14 * 14;
    const test = (x, z, make, r = 14) => {
      const [px, py] = this.toScreen(x, z);
      const d = (px - sx) ** 2 + (py - sy) ** 2;
      if (d < Math.min(bd, r * r)) {
        bd = d;
        best = make;
      }
    };
    const L = this.layers;
    if (L.landmarks) {
      for (const p of this.world.pois?.places || []) {
        if (p.tier > 3) continue;
        test(p.x, p.z, () => ({ name: p.discovered ? p.nick || p.name : 'Undiscovered landmark', sub: p.discovered ? (p.nick ? p.name : 'Landmark') : 'Go take a look', icon: 'star', x: p.x, z: p.z }), 10);
      }
    }
    if (L.shops) for (const s of this._shops()) test(s.x, s.z, () => ({ name: s.name, sub: s.kind || 'Shop', icon: shopIcon(s.kind), x: s.x, z: s.z }), 9);
    if (L.buses) {
      for (const r of this.world.buses?.routes || []) {
        for (const s of r.stopList || []) test(s.x, s.z, () => ({ name: s.name, sub: `Stinger stop · ${r.name}`, icon: 'stop', x: s.x, z: s.z }), 8);
      }
    }
    if (L.missions) {
      for (const m of this.game.missions?.list || []) test(m.beacon.x, m.beacon.z, () => this._missionSel(m), 18);
    }
    return best ? best() : null;
  }

  _missionSel(m) {
    const prog = this.game.progress?.data;
    const best = prog?.best?.[m.def.id];
    const medal = prog?.medals?.[m.def.id];
    return {
      name: m.def.title,
      sub: m.def.night ? 'Mission · night only' : 'Mission start',
      icon: MISSION_ICONS[m.def.id] || 'flag',
      extra: `${m.def.blurb ? `<p>${m.def.blurb}</p>` : ''}<div class="ms-medals">${(m.medals || []).map((t, i) => `<span class="md md${i}">${icon('medal')}${fmt(t)}</span>`).join('')}</div>${best ? `<div class="ms-best">${icon('trophy')} Best ${fmt(best)}${medal ? ` · ${medal}` : ''}</div>` : ''}`,
      x: m.beacon.x,
      z: m.beacon.z,
    };
  }

  _hover(sx, sy) {
    const hit = this._pick(sx, sy);
    this.tipEl.classList.toggle('hidden', !hit);
    this.canvas.style.cursor = hit ? 'pointer' : '';
    if (!hit) return;
    this.tipEl.textContent = hit.name;
    this.tipEl.style.transform = `translate(${Math.min(sx + 16, this.W - 220)}px, ${sy - 12}px)`;
  }

  _click(sx, sy) {
    let hit = this._pick(sx, sy);
    if (!hit) {
      const [x, z] = this.toWorld(sx, sy);
      const b = this.world.collision.buildingAt(x, z);
      const rn = !b && this.world.graph?.road.nearestEdge(x, z, 14, (ed) => !!ed.name)?.edge.name;
      hit = { name: b?.name ? shortName(b.name) : rn ? shortStreet(rn) : b ? 'Building' : 'Dropped pin', sub: b?.name && shortName(b.name) !== b.name ? b.name : 'Waypoint', icon: b ? 'building' : 'pin', x, z, b };
    }
    this._select(hit, true);
    bus.emit('sfx', { name: 'click' });
  }

  /** Show the selection card; with `setWp` also make it the waypoint. */
  _select(hit, setWp) {
    this.sel = hit;
    if (setWp) this.hud.setWaypoint({ x: hit.x, z: hit.z, name: hit.name, sub: hit.sub, icon: hit.icon });
    this.selEl.classList.remove('hidden');
    this.selEl.querySelector('.ms-ic').innerHTML = icon(hit.icon || 'pin');
    this.selEl.querySelector('.ms-name').textContent = hit.name;
    this.selEl.querySelector('.ms-sub').textContent = hit.sub || '';
    this.selEl.querySelector('.ms-extra').innerHTML = hit.extra || '';
    const p = this.world.player.pos;
    const d = Math.hypot(hit.x - p.x, hit.z - p.z);
    this.selEl.querySelector('.ms-sub').textContent = `${hit.sub ? `${hit.sub} · ` : ''}${d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`} away`;
    this._syncSel();
    this.draw();
  }

  _syncSel() {
    const wp = this.hud.waypoint;
    const isWp = wp && this.sel && wp.x === this.sel.x && wp.z === this.sel.z;
    this.selEl.querySelector('.wp').innerHTML = isWp ? `${icon('close')} Clear waypoint` : `${icon('waypoint')} Set waypoint`;
    const why = this.game.travelBlocked();
    const btn = this.selEl.querySelector('.travel');
    btn.disabled = !!why;
    btn.innerHTML = why || `${icon('boost')} Fast travel`;
  }

  _toggleWaypoint() {
    if (!this.sel) return;
    const wp = this.hud.waypoint;
    if (wp && wp.x === this.sel.x && wp.z === this.sel.z) this.hud.setWaypoint(null);
    else this.hud.setWaypoint({ x: this.sel.x, z: this.sel.z, name: this.sel.name, sub: this.sel.sub, icon: this.sel.icon });
    this._syncSel();
    this.draw();
  }

  _travel() {
    if (!this.sel || this.game.travelBlocked()) return;
    const wp = this.hud.waypoint;
    if (wp && wp.x === this.sel.x && wp.z === this.sel.z) this.hud.setWaypoint(null);
    this.game.fastTravel(this.sel.x, this.sel.z, this.sel.name);
  }

  // ── search ──────────────────────────────────────────────────────────────────────────────
  _index() {
    if (this._idx) return this._idx;
    const w = this.world;
    const out = [];
    const seen = new Set();
    const add = (name, sub, ic, x, z, extra = {}) => {
      if (!name) return;
      const key = `${name}|${Math.round(x / 40)}|${Math.round(z / 40)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ name, sub, icon: ic, x, z, lc: name.toLowerCase(), ...extra });
    };
    for (const m of this.game.missions?.list || []) add(m.def.title, 'Mission', MISSION_ICONS[m.def.id] || 'flag', m.beacon.x, m.beacon.z, { rank: 0, mission: m });
    const pr = w.president;
    if (pr) add(PRES_LABEL, 'Photo stall · Tech Tower Lawn', 'camera', pr.px, pr.pz, { rank: 0, alt: 'president lieuwen photo stall picture' });
    for (const p of w.pois?.places || []) {
      if (p.tier > 3) continue;
      add(p.nick || shortName(p.name), p.nick ? p.name : 'Landmark', 'star', p.x, p.z, { rank: 1, alt: p.name.toLowerCase() });
    }
    for (const b of w.data.buildings) if (b.name && !b.hidden) add(shortName(b.name), 'Building', 'building', b.x, b.z, { rank: 2, b, alt: b.name.toLowerCase() });
    for (const a of w.data.areas) {
      if (!a.name || a.kind === 'parking') continue;
      let x = 0, z = 0;
      const n = a.ring.length / 2;
      for (let i = 0; i < a.ring.length; i += 2) {
        x += a.ring[i];
        z += a.ring[i + 1];
      }
      add(shortName(a.name), a.kind === 'pitch' ? 'Field' : a.kind === 'grass' ? 'Green' : 'Place', 'tree', x / n, z / n, { rank: 3 });
    }
    for (const s of this._shops()) add(s.name, s.kind || 'Shop', shopIcon(s.kind), s.x, s.z, { rank: 3 });
    for (const r of w.buses?.routes || []) for (const s of r.stopList || []) add(s.name, `Stinger stop · ${r.name}`, 'stop', s.x, s.z, { rank: 4 });
    const streets = new Map();
    for (const l of this.labels) if (l.kind === 'street' && (!streets.has(l.t) || l.segLen > streets.get(l.t).segLen)) streets.set(l.t, l);
    for (const l of streets.values()) add(l.t, 'Street', 'route', l.x, l.z, { rank: 5 });
    this._idx = out;
    return out;
  }

  _bindSearch() {
    const inp = this.searchEl;
    let items = [];
    let active = 0;
    const render = () => {
      this.resultsEl.classList.toggle('hidden', !items.length);
      this.resultsEl.innerHTML = items.map((r, i) => `<li class="${i === active ? 'on' : ''}" data-i="${i}">${icon(r.icon)}<span><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></span></li>`).join('');
    };
    const go = (r) => {
      if (!r) return;
      items = [];
      render();
      inp.value = r.name;
      inp.blur();
      this._animateTo(r.x, r.z, Math.max(this.zoom, r.b ? 2.4 : 1.6));
      this._select(r.mission ? this._missionSel(r.mission) : { name: r.name, sub: r.sub, icon: r.icon, x: r.x, z: r.z, b: r.b }, true);
    };
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      active = 0;
      if (q.length < 2) {
        items = [];
        render();
        return;
      }
      const score = (r) => {
        const i = r.lc.indexOf(q);
        const j = i < 0 && r.alt ? r.alt.indexOf(q) : -1;
        if (i < 0 && j < 0) return -1;
        const pos = i >= 0 ? i : j + 0.5;
        return (pos === 0 ? 0 : /\s|-/.test((r.lc[pos - 1] || ' ')) ? 1 : 2) * 10 + r.rank;
      };
      items = this._index().map((r) => [score(r), r]).filter((s) => s[0] >= 0).sort((a, b) => a[0] - b[0]).slice(0, 8).map((s) => s[1]);
      render();
    });
    // typing must not reach the game's key handlers (M closes the map, WASD, ...)
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length);
        render();
      } else if (e.key === 'Enter') go(items[active]);
      else if (e.key === 'Escape') {
        inp.value = '';
        items = [];
        render();
        inp.blur();
      }
    });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
    this.resultsEl.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      e.preventDefault();
      go(items[+li.dataset.i]);
    });
  }

  _shops() {
    if (this.world.storefronts?.places) return this.world.storefronts.places;
    if (!this._fallbackShops) {
      this._fallbackShops = this.world.data.pois.filter((p) => p.name && /food|cafe|restaurant|fast_food|bank|pharmacy|hotel|post_office|bar|pub/.test(p.kind + ' ' + (p.amenity || ''))).map((p) => ({ name: p.name, kind: p.amenity || p.kind, x: p.x, z: p.z }));
    }
    return this._fallbackShops;
  }

  // ── drawing ─────────────────────────────────────────────────────────────────────────────
  draw() {
    if (!this.open || this._queued) return;
    this._queued = true;
    requestAnimationFrame(() => {
      this._queued = false;
      this._paint();
    });
  }

  _paint() {
    if (!this.open || !this.L) return;
    const ctx = this.ctx;
    const w = this.world;
    const z = this.zoom, dpr = this.dpr;
    const W = this.W, H = this.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = MAP_BG;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - this.cx * z), dpr * (H / 2 - this.cz * z));
    paintMap(ctx, this.L, z);
    const sb = this.sel?.b;
    if (sb) {
      ctx.beginPath();
      for (let i = 0; i < sb.ring.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](sb.ring[i], sb.ring[i + 1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(234,170,0,0.55)';
      ctx.fill();
      ctx.strokeStyle = '#eaaa00';
      ctx.lineWidth = 2 / z;
      ctx.stroke();
    }
    const L = this.layers;
    if (L.buses) this._drawRoutes(ctx, z);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // markers first; they reserve space so labels keep clear of them
    const boxes = [];
    const onScreen = (x, y, m = 30) => x > -m && y > -m && x < W + m && y < H + m;
    const p = w.player;
    if (L.buses && z > 0.75) {
      for (const r of w.buses?.routes || []) {
        for (const s of r.stopList || []) {
          const [x, y] = this.toScreen(s.x, s.z);
          if (!onScreen(x, y)) continue;
          this._dot(x, y, 3.6, '#fff', r.color || '#eaaa00', 2);
          if (z > 2.2) this._label(s.name, x, y + 11, FONTS.sub, '#fff', boxes, 'top');
        }
      }
      for (const b of w.buses?.buses || []) {
        const [x, y] = this.toScreen(b.x, b.z);
        if (onScreen(x, y)) this._iconPin(x, y, 'busride', b.route?.color || '#eaaa00', 11, boxes, false);
      }
    }
    if (L.shops && z > 1.7) {
      for (const s of this._shops()) {
        const [x, y] = this.toScreen(s.x, s.z);
        if (!onScreen(x, y)) continue;
        this._iconPin(x, y, shopIcon(s.kind), '#c8643c', 8, boxes, true);
        if (z > 3.2) this._label(s.name, x, y + 13, FONTS.sub, '#ffd9c2', boxes, 'top');
      }
    }
    if (L.landmarks) {
      for (const poi of w.pois?.places || []) {
        if (poi.tier > 3) continue;
        const [x, y] = this.toScreen(poi.x, poi.z);
        if (!onScreen(x, y)) continue;
        if (poi.discovered) {
          const img = iconImage('star', '#eaaa00', () => this.draw());
          const s = poi.tier === 1 ? 16 : 12;
          ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
          boxes.push([x - s / 2, y - s / 2, x + s / 2, y + s / 2]);
          if (z > 1.5 && (poi.tier === 1 || z > 2.4)) this._label(poi.nick || shortName(poi.name), x, y + 12, FONTS.sub, '#f3e3a6', boxes, 'top');
        } else if (z > [0, 0, 0.9, 1.6][poi.tier]) {
          this._dot(x, y, poi.tier === 1 ? 4 : 3, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.45)', 1.25);
        }
      }
    }
    if (L.tokens) {
      const img = iconImage('token', '#fff', () => this.draw());
      for (const t of this.game.collectibles?.near(p.pos.x, p.pos.z, 180) || []) {
        const [x, y] = this.toScreen(t.x, t.z);
        ctx.drawImage(img, x - 7, y - 7, 14, 14);
      }
    }
    if (L.police) {
      const dyn = w.dynamics.list;
      for (let i = 0; i < dyn.length; i++) {
        if (dyn[i].kind !== 'police') continue;
        const [x, y] = this.toScreen(dyn[i].x, dyn[i].z);
        if (onScreen(x, y)) this._iconPin(x, y, 'police', '#2f7de1', 9, boxes, true);
      }
      for (const hc of w.traffic?.police?.helis?.list || []) {
        if (!hc.active || hc.leaving) continue;
        const [x, y] = this.toScreen(hc.x, hc.z);
        if (onScreen(x, y)) this._iconPin(x, y, 'heli', '#0b1622', 10, boxes, true, '#f4f7fb');
      }
    }
    if (L.missions) {
      const prog = this.game.progress?.data;
      for (const m of this.game.missions?.list || []) {
        const [x, y] = this.toScreen(m.beacon.x, m.beacon.z);
        if (!onScreen(x, y, 80)) continue;
        const ok = this.game.missions.available(m);
        const medal = prog?.medals?.[m.def.id];
        this._iconPin(x, y, MISSION_ICONS[m.def.id] || 'flag', ok ? m.def.color : '#5c6878', 13, boxes, true, MEDAL_RING[medal]);
        const best = prog?.best?.[m.def.id];
        const sub = best ? `${medal ? `${medal[0].toUpperCase()}${medal.slice(1)} · ` : ''}best ${fmt(best)}` : m.def.night && !ok ? 'night only' : '';
        const below = this._label(m.def.title, x, y + 19, FONTS.marker, '#fff', boxes, 'top');
        const placed = below || this._label(m.def.title, x, y - (sub ? 49 : 35), FONTS.marker, '#fff', boxes, 'top');
        if (placed && sub && z > 0.5) this._label(sub, x, below ? y + 34 : y - 34, FONTS.sub, MEDAL_RING[medal] || '#c9d4df', boxes, 'top', true);
      }
    }
    // the president's photo stall: always shown, like the missions
    const pr = w.president;
    if (pr) {
      const [x, y] = this.toScreen(pr.px, pr.pz);
      if (onScreen(x, y, 80)) {
        this._iconPin(x, y, 'camera', '#003057', 12, boxes, true, '#b3a369');
        if (z > 0.6) this._label(PRES_LABEL, x, y + 18, FONTS.marker, '#fff', boxes, 'top') || this._label(PRES_LABEL, x, y - 32, FONTS.marker, '#fff', boxes, 'top');
      }
    }
    // active mission checkpoint
    const a = this.game.missions?.active;
    if (a) {
      const c = a.course.cps[a.next];
      const [x, y] = this.toScreen(c.x, c.z);
      this._dot(x, y, 7, '#ffd84a', '#fff', 2.5);
    }
    // waypoint + selection
    const wp = this.hud.waypoint;
    if (wp) {
      const [x, y] = this.toScreen(wp.x, wp.z);
      drawWaypoint(ctx, x, y, 1);
      boxes.push([x - 10, y - 26, x + 10, y]);
    }
    if (this.sel && !(wp && wp.x === this.sel.x && wp.z === this.sel.z)) {
      const [x, y] = this.toScreen(this.sel.x, this.sel.z);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    // player
    const [px, py] = this.toScreen(p.pos.x, p.pos.z);
    drawPlayerArrow(ctx, px, py, Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)), 1.15);
    boxes.push([px - 12, py - 12, px + 12, py + 12]);

    // place names, in priority order, skipping any that would overlap
    if (L.labels) {
      for (const l of this.labels) {
        if (z < l.min || (l.max && z > l.max)) continue;
        const [x, y] = this.toScreen(l.x, l.z);
        if (!onScreen(x, y, 60)) continue;
        if (l.kind === 'street') {
          this._label(l.t, x, y, FONTS.street, COLORS.street, boxes, 'middle', false, l.a);
        } else if (l.kind === 'district') {
          this._label(spaced(l.t), x, y, FONTS.district, COLORS.district, boxes, 'middle');
        } else this._label(l.t, x, y, FONTS[l.kind], COLORS[l.kind], boxes, 'middle');
      }
    }
  }

  _drawRoutes(ctx, z) {
    const routes = this.world.buses?.routes;
    if (!routes) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      routes.forEach((r, ri) => {
        const pts = r.path;
        if (!pts || pts.length < 4) return;
        // offset each route a little so shared streets show every colour
        const off = (ri - (routes.length - 1) / 2) * 3.2 / z;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const j = Math.min(i + 2, pts.length - 2), k = Math.max(i - 2, 0);
          const dx = pts[j] - pts[k], dz = pts[j + 1] - pts[k + 1];
          const d = Math.hypot(dx, dz) || 1;
          const x = pts[i] - (dz / d) * off, y = pts[i + 1] + (dx / d) * off;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = pass ? r.color || '#eaaa00' : 'rgba(5,16,30,0.75)';
        ctx.lineWidth = (pass ? 3 : 5.4) / z;
        ctx.stroke();
      });
    }
  }

  _dot(x, y, r, fill, stroke, lw = 2) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  /** A round pin with an icon in it; `ring` adds an outer medal ring. */
  _iconPin(x, y, name, color, r, boxes, shadow, ring) {
    const ctx = this.ctx;
    if (shadow) {
      ctx.fillStyle = 'rgba(0,10,22,0.45)';
      ctx.beginPath();
      ctx.arc(x, y + 1.5, r + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ring) this._dot(x, y, r + 3.5, ring, 'rgba(0,10,22,0.8)', 1.5);
    this._dot(x, y, r, color, '#fff', Math.max(1.5, r / 6));
    const s = r * 1.25;
    ctx.drawImage(iconImage(name, '#fff', () => this.draw()), x - s / 2, y - s / 2, s, s);
    boxes.push([x - r - 3, y - r - 3, x + r + 3, y + r + 3]);
  }

  /** Haloed text; skipped when it would overlap something already placed (unless `force`). */
  _label(s, x, y, font, color, boxes, base = 'middle', force = false, angle = 0) {
    const ctx = this.ctx;
    ctx.font = font;
    const w = ctx.measureText(s).width;
    const h = parseFloat(/(\d+(\.\d+)?)px/.exec(font)[1]) + 2;
    const cy = base === 'top' ? y + h / 2 : y;
    // rotated labels: test their axis-aligned bounds
    const ca = Math.abs(Math.cos(angle)), sa = Math.abs(Math.sin(angle));
    const hw = (w * ca + h * sa) / 2 + 2, hh = (w * sa + h * ca) / 2 + 1;
    const box = [x - hw, cy - hh, x + hw, cy + hh];
    if (!force) for (const b of boxes) if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return false;
    boxes.push(box);
    ctx.save();
    ctx.translate(x, cy);
    if (angle) ctx.rotate(angle);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(6,20,36,0.88)';
    ctx.strokeText(s, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(s, 0, 0);
    ctx.restore();
    return true;
  }
}

/** The player's arrow (shared with the minimap). `rot` = screen rotation, 0 = up. */
export function drawPlayerArrow(ctx, x, y, rot, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(234,170,0,0.18)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7.5, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7.5, 8);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#06182b';
  ctx.stroke();
  ctx.fillStyle = '#eaaa00';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.restore();
}

/** The waypoint flag (shared with the minimap): a gold diamond on a stalk, tip at (x, y). */
export function drawWaypoint(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,10,22,0.5)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -12);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(8, -18);
  ctx.lineTo(0, -10);
  ctx.lineTo(-8, -18);
  ctx.closePath();
  ctx.fillStyle = '#eaaa00';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#06182b';
  ctx.stroke();
  ctx.restore();
}

function shopIcon(kind = '') {
  return /cafe|coffee/.test(kind) ? 'coffee' : /food|restaurant|fast|bar|pub|ice|bakery|waffle/.test(kind) ? 'food' : 'shop';
}

function fmt(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

const spaced = (s) => s.split('').join(' ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
