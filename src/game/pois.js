import * as THREE from 'three';
import { bus } from '../core/events.js';
import { esc } from '../ui/html.js';
import { clamp, clamp01, damp, pointInRing } from '../core/math.js';
import facts from '../data/pois.json';
import { storefrontCategory } from '../world/storefronts.js';

// Building / landmark info cards, discovery tracking and floating 3D name labels.
//
// Places come from the researched facts (src/data/pois.json) joined to OSM features by exact
// name, plus every other named building (a small "generic" card, tier 4), plus storefronts
// (shops / restaurants, tier 5: short range, lowest weight, kept out of `places` and the landmark count).
// A ~5 Hz check scores nearby places by distance to their footprint edge, importance and whether
// they lie ahead; the winner gets a `poi:show` card. A landmark not found yet outranks any place
// already seen and takes the card over from one, so each can be found by walking up to it however
// big its neighbours are. Discovery persists in localStorage.

const STORAGE_KEY = 'gtsim.discovered';
const CHECK_INTERVAL = 0.2;
const COOLDOWN = 90; // s before the same place can pop up again
const MIN_CARD_GAP = 2.5; // s between two different cards
const NEW_HOLD = 5; // s a card gets before a landmark not found yet may replace it, and a first-time card before anything may
const RANGE = [0, 45, 32, 20, 16, 9]; // trigger range by tier (4 = named building without facts, 5 = storefront)
const WEIGHT = [0, 2.2, 1.45, 1.0, 0.5, 0.4];
const LEAVE = 1.45; // hysteresis: a place stays current until you are this many ranges away
const GRID = 64;

const SHOP_KEY = 'gtsim.shops';

const SORORITIES = /Alpha Chi Omega|Alpha Delta Pi|Alpha Gamma Delta|Alpha Omicron Pi|Alpha Phi\b|Alpha Xi Delta|Phi Mu|Zeta Tau Alpha|Kappa Alpha Theta|Kappa Delta|Sigma Kappa|Delta Gamma|Alpha Delta Chi|Panhellenic/i;
const GREEK = /\b(Alpha|Beta|Gamma|Delta|Epsilon|Zeta|Eta|Theta|Iota|Kappa|Lambda|Mu|Nu|Xi|Omicron|Pi|Rho|Sigma|Tau|Upsilon|Phi|Chi|Psi|Omega)\b/;

/** Friendly category for a named building that has no researched facts. */
function genericCategory(b) {
  const n = b.name;
  const k = b.kind;
  const midtown = b.x > 560;
  if (GREEK.test(n)) return SORORITIES.test(n) ? 'Sorority house' : 'Fraternity house';
  if (k === 'parking' || /Parking|Deck\b/i.test(n)) return 'Parking deck';
  if (k === 'dormitory' || /Residence Hall|Apartments|Hall$/i.test(n) && k === 'residential') return 'Residence hall';
  if (k === 'church' || /Church|Chapel/i.test(n)) return 'Church';
  if (k === 'hotel' || /Hotel|Inn\b/i.test(n)) return 'Hotel';
  if (midtown && b.height > 40) return 'Midtown high-rise';
  if (k === 'apartments' || k === 'residential') return midtown ? 'Midtown apartments' : 'Apartments';
  if (['retail', 'commercial', 'supermarket'].includes(k)) return 'Shops & food';
  if (k === 'office') return midtown ? 'Midtown offices' : 'Offices';
  if (['university', 'college', 'school'].includes(k) || /Lab|Laborator|Engineering|Science|Research|Institute|Center|Building/i.test(n)) return midtown ? 'Tech Square building' : 'Campus building';
  if (k === 'house' || k === 'detached') return 'House';
  return midtown ? 'Midtown building' : 'Campus building';
}

/** Short label text: nickname, or the name without parentheticals and filler words. */
function shortName(name) {
  let s = name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^The\s+/i, '').trim();
  s = s.replace(/\s+(Building|Hall of Fame)$/i, '');
  if (s.length > 26) s = s.split(/[,|:–-]/)[0].trim();
  if (s.length > 28) s = `${s.slice(0, 26).trim()}…`;
  return s;
}

/** Neighbourhood name for a storefront card. */
function shopArea(x, z) {
  if (x > 560 && x < 900 && z > -320 && z < 80) return 'Tech Square';
  if (x > 560) return 'Midtown';
  if (x < -950) return 'West Midtown';
  if (z < -640) return 'Home Park';
  return 'near campus';
}

function loadDiscovered(key = STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveDiscovered(set, key = STORAGE_KEY) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    /* storage unavailable (private mode): discovery just lasts for the session */
  }
}

function ringCentroid(ring) {
  let a = 0, cx = 0, cz = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const f = ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    a += f;
    cx += (ring[j] + ring[i]) * f;
    cz += (ring[j + 1] + ring[i + 1]) * f;
  }
  if (Math.abs(a) < 1e-6) return { x: ring[0], z: ring[1], area: 0 };
  return { x: cx / (3 * a), z: cz / (3 * a), area: Math.abs(a / 2) };
}

const _near = { d: 0, x: 0, z: 0 };
/** Horizontal distance from (x,z) to a place's nearest edge (0 when inside); nearest point in _near. */
function edgeDistance(place, x, z) {
  let best = Infinity;
  for (const ring of place.rings) {
    if (pointInRing(x, z, ring)) {
      _near.d = 0;
      _near.x = x;
      _near.z = z;
      return _near;
    }
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1];
      const ex = ring[i] - ax, ez = ring[i + 1] - az;
      const l2 = ex * ex + ez * ez;
      let t = l2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t, qz = az + ez * t;
      const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
      if (d2 < best) {
        best = d2;
        _near.x = qx;
        _near.z = qz;
      }
    }
  }
  best = Math.sqrt(best);
  for (const p of place.points) {
    const d = Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r);
    if (d < best) {
      best = d;
      _near.x = p.x;
      _near.z = p.z;
    }
  }
  _near.d = best;
  return _near;
}

function buildPlaces(world) {
  const data = world.data;
  const terrain = world.terrain;
  const byName = (list) => {
    const m = new Map();
    for (const f of list) {
      if (!f.name) continue;
      if (!m.has(f.name)) m.set(f.name, []);
      m.get(f.name).push(f);
    }
    return m;
  };
  const bMap = byName(data.buildings);
  const aMap = byName(data.areas);
  const pMap = byName(data.pois);
  const usedBuildings = new Set();
  const places = [];

  const finish = (place, buildings, list = places) => {
    let sx = 0, sz = 0, sw = 0, top = -Infinity;
    for (const ring of place.rings) {
      const c = ringCentroid(ring);
      const w = c.area + 1;
      sx += c.x * w;
      sz += c.z * w;
      sw += w;
    }
    for (const p of place.points) {
      sx += p.x * 50;
      sz += p.z * 50;
      sw += 50;
    }
    place.x = sx / sw;
    place.z = sz / sw;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    const grow = (x, z, r) => {
      minX = Math.min(minX, x - r);
      maxX = Math.max(maxX, x + r);
      minZ = Math.min(minZ, z - r);
      maxZ = Math.max(maxZ, z + r);
    };
    for (const ring of place.rings) for (let i = 0; i < ring.length; i += 2) grow(ring[i], ring[i + 1], 0);
    for (const p of place.points) grow(p.x, p.z, p.r);
    place.minX = minX;
    place.minZ = minZ;
    place.maxX = maxX;
    place.maxZ = maxZ;
    place.radius = 0.5 * Math.hypot(maxX - minX, maxZ - minZ);
    for (const b of buildings) if (!b.hidden) top = Math.max(top, b.top + (b.roofShape === 'pyramidal' ? b.roofHeight || 0 : 0));
    const ground = terrain.heightAt(place.x, place.z);
    place.labelY = (top > -Infinity ? top : ground + 3) + 5;
    list.push(place);
  };

  const make = (src, tier) => ({
    name: src.name,
    nick: src.nick || null,
    cat: src.cat || 'campus',
    tier,
    year: src.year || null,
    blurb: src.blurb || '',
    fact: src.fact || '',
    rings: [],
    points: [],
    discovered: false,
    lastShown: -Infinity,
    x: 0, z: 0, radius: 0, labelY: 0,
  });

  for (const f of facts.pois) {
    const place = make(f, clamp(f.tier || 3, 1, 3));
    const buildings = [];
    for (const m of f.match) {
      for (const b of bMap.get(m) || []) {
        buildings.push(b);
        usedBuildings.add(b);
        place.rings.push(b.ring);
      }
      for (const a of aMap.get(m) || []) place.rings.push(a.ring);
      for (const p of pMap.get(m) || []) place.points.push({ x: p.x, z: p.z, r: 4 });
    }
    if (place.rings.length || place.points.length) finish(place, buildings);
  }

  const { lat0, lon0, mx, mz } = world.meta;
  for (const e of facts.extra_landmarks) {
    const place = make(e, clamp(e.tier || 3, 1, 3));
    place.points.push({ x: (e.lon - lon0) * mx, z: -(e.lat - lat0) * mz, r: /Bridge|Walkway|Hill/i.test(e.name) ? 18 : 6 });
    finish(place, []);
  }

  // named buildings without researched facts: union per name, small card, no discovery toast
  for (const [name, list] of bMap) {
    const own = list.filter((b) => !usedBuildings.has(b));
    if (!own.length || own.length < list.length) continue;
    const main = own.reduce((a, b) => (b.area > a.area ? b : a));
    const place = make({ name, cat: genericCategory(main) }, 4);
    place.generic = true;
    for (const b of own) place.rings.push(b.ring);
    finish(place, own);
  }

  // storefronts: one small card each, unless a researched fact card already covers the name
  const factNames = new Set(facts.pois.flatMap((f) => [f.name, ...f.match]));
  const shops = [];
  for (const s of data.shops || []) {
    if (factNames.has(s.name)) continue;
    const area = shopArea(s.x, s.z);
    const place = make({ name: s.name, cat: storefrontCategory(s), blurb: area === 'near campus' ? 'Just off campus.' : `In ${area}.` }, 5);
    place.shop = true;
    place.points.push({ x: s.x, z: s.z, r: 3 });
    finish(place, [], shops);
  }
  return { places, shops };
}

/** Spatial hash of places, each inserted into every cell its trigger range can reach. */
function buildGrid(places, bounds) {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / GRID) + 1;
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / GRID) + 1;
  const cells = Array.from({ length: cols * rows }, () => []);
  for (const p of places) {
    const r = RANGE[p.tier] * 1.9 * LEAVE;
    const c0 = Math.max(0, Math.floor((p.minX - r - bounds.minX) / GRID));
    const c1 = Math.min(cols - 1, Math.floor((p.maxX + r - bounds.minX) / GRID));
    const r0 = Math.max(0, Math.floor((p.minZ - r - bounds.minZ) / GRID));
    const r1 = Math.min(rows - 1, Math.floor((p.maxZ + r - bounds.minZ) / GRID));
    for (let rr = r0; rr <= r1; rr++) for (let c = c0; c <= c1; c++) cells[rr * cols + c].push(p);
  }
  return {
    at(x, z) {
      const c = Math.floor((x - bounds.minX) / GRID);
      const r = Math.floor((z - bounds.minZ) / GRID);
      if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
      return cells[r * cols + c];
    },
  };
}

// ── floating name labels: one instanced billboard draw call over a canvas atlas ─────────────
const SLOT_W = 512, SLOT_H = 96, SLOT_COLS = 2, SLOT_ROWS = 8;
const MAX_LABELS = 7;
const NEAR = 32; // m: closer than this the info card does the job
const FAR = [0, 420, 240]; // m, by tier
const SCALE = [0, 0.034, 0.027]; // label height per metre of distance (~constant on-screen size), by tier
const MAX_H = 8; // m
const GAP = 6; // px kept between two labels on screen
// keep-out box around the player (screen fractions): labels never cover the character
const CENTRE_X = 0.17, CENTRE_Y0 = 0.3, CENTRE_Y1 = 0.8;
const PICK_INTERVAL = 0.25;

class Labels {
  constructor(world, places) {
    this.world = world;
    this.places = places.filter((p) => p.tier <= 2);
    const canvas = document.createElement('canvas');
    canvas.width = SLOT_W * SLOT_COLS;
    canvas.height = SLOT_H * SLOT_ROWS;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.anisotropy = 4;
    const nSlots = SLOT_COLS * SLOT_ROWS;
    // slot state: place, alpha, aspect, uv rect
    this.slots = Array.from({ length: nSlots }, (_, i) => ({ i, place: null, alpha: 0, want: false, aspect: 4, u0: 0, v0: 0, u1: 0, v1: 0 }));

    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    geo.setAttribute('uv', plane.getAttribute('uv'));
    this.aCenter = new THREE.InstancedBufferAttribute(new Float32Array(nSlots * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aUv = new THREE.InstancedBufferAttribute(new Float32Array(nSlots * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(nSlots * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCenter', this.aCenter);
    geo.setAttribute('aUv', this.aUv);
    geo.setAttribute('aSize', this.aSize);
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.texture } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aCenter; attribute vec4 aUv; attribute vec3 aSize;
        varying vec2 vUv; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(aCenter, 1.0);
          mv.xy += position.xy * aSize.xy;
          gl_Position = projectionMatrix * mv;
          vUv = mix(aUv.xy, aUv.zw, uv);
          vA = aSize.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; varying float vA;
        void main() {
          vec4 c = texture2D(uMap, vUv);
          float a = c.a * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(c.rgb, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    world.scene.add(this.mesh);
    this._t = 0;
    this._scored = [];
    this._chosen = [];
    // screen rects: one per chosen label plus a scratch one for the per-frame check
    this._rects = Array.from({ length: MAX_LABELS + 1 }, () => ({ x: 0, y: 0, hw: 0, hh: 0, centre: false }));
    this._vw = 1;
    this._vh = 1;
    this._tanHalf = 1;
    // label aspect (width / height) for the overlap test before a label is drawn
    const ctx = this.ctx;
    for (const p of this.places) {
      ctx.font = `700 ${p.tier === 1 ? 40 : 36}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const text = p.nick || shortName(p.name);
      p._aspect = (Math.min(SLOT_W - 40, ctx.measureText(text).width) + 40) / (p.tier === 1 ? 68 : 62);
    }
  }

  _draw(slot, place) {
    const ctx = this.ctx;
    const sx = (slot.i % SLOT_COLS) * SLOT_W;
    const sy = Math.floor(slot.i / SLOT_COLS) * SLOT_H;
    ctx.clearRect(sx, sy, SLOT_W, SLOT_H);
    const text = place.nick || shortName(place.name);
    const big = place.tier === 1;
    ctx.font = `700 ${big ? 40 : 36}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const tw = Math.min(SLOT_W - 40, ctx.measureText(text).width);
    const w = tw + 32, h = big ? 60 : 54;
    const x0 = sx + (SLOT_W - w) / 2, y0 = sy + (SLOT_H - h) / 2;
    ctx.fillStyle = big ? 'rgba(0,48,87,0.82)' : 'rgba(10,22,40,0.66)';
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, h, h / 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = big ? '#EAAA00' : 'rgba(179,163,105,0.85)';
    ctx.stroke();
    ctx.fillStyle = place.discovered ? '#ffffff' : '#f3e7b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sx + SLOT_W / 2, sy + SLOT_H / 2 + 2, SLOT_W - 40);
    const W = SLOT_W * SLOT_COLS, H = SLOT_H * SLOT_ROWS;
    const pad = 4;
    slot.u0 = (x0 - pad) / W;
    slot.u1 = (x0 + w + pad) / W;
    // canvas y grows down, texture v grows up (flipY)
    slot.v1 = 1 - (y0 - pad) / H;
    slot.v0 = 1 - (y0 + h + pad) / H;
    slot.aspect = (w + pad * 2) / (h + pad * 2);
    slot.hScale = (h + pad * 2) / h;
    this.texture.needsUpdate = true;
  }

  /** World-space label height at distance d. */
  _height(p, d) {
    return clamp(d * SCALE[p.tier], 0.9, MAX_H);
  }

  /**
   * Project a label to the screen (px, y down) into `out`; false when off screen or behind.
   * Also flags labels that would sit over the player (the centre keep-out box).
   */
  _screen(p, d, out) {
    const cam = this.world.camera;
    const h = this._height(p, d);
    _v.set(p.x, p.labelY + h * 0.5, p.z).project(cam);
    if (_v.z > 1 || _v.x < -1.1 || _v.x > 1.1 || _v.y < -1.1 || _v.y > 1.1) return false;
    const W = this._vw, H = this._vh;
    const hpx = (h / (d * this._tanHalf * 2)) * H;
    out.x = (_v.x * 0.5 + 0.5) * W;
    out.y = (0.5 - _v.y * 0.5) * H;
    out.hw = (hpx * (p._aspect || 4)) / 2;
    out.hh = hpx / 2;
    out.centre = Math.abs(out.x - W / 2) - out.hw < CENTRE_X * W && out.y + out.hh > CENTRE_Y0 * H && out.y - out.hh < CENTRE_Y1 * H;
    return true;
  }

  /** Re-pick which places get a label: by priority (tier, then distance), rejecting screen overlaps. */
  _pick(cam) {
    const scored = this._scored;
    scored.length = 0;
    for (const p of this.places) {
      const far = FAR[p.tier];
      const dx = p.x - cam.x, dy = p.labelY - cam.y, dz = p.z - cam.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < NEAR || d > far) continue;
      if (dx * this._fx + dy * this._fy + dz * this._fz < 0.2 * d) continue; // behind or far off to the side
      p._d = d;
      p._prio = p.tier * 1000 + d;
      scored.push(p);
    }
    scored.sort((a, b) => a._prio - b._prio);
    const rects = this._rects;
    let n = 0;
    const chosen = this._chosen;
    chosen.length = 0;
    for (const p of scored) {
      if (chosen.length >= MAX_LABELS) break;
      const r = rects[n];
      if (!this._screen(p, p._d, r) || r.centre) continue;
      let clash = false;
      for (let i = 0; i < n && !clash; i++) {
        const o = rects[i];
        clash = Math.abs(o.x - r.x) < o.hw + r.hw + GAP && Math.abs(o.y - r.y) < o.hh + r.hh + GAP;
      }
      if (clash) continue;
      n++;
      chosen.push(p);
    }
    for (const s of this.slots) s.want = s.place != null && chosen.includes(s.place);
    for (const p of chosen) {
      if (this.slots.some((s) => s.place === p)) continue;
      const free = this.slots.find((s) => !s.place) || null;
      if (!free) break;
      free.place = p;
      free.alpha = 0;
      free.want = true;
      this._draw(free, p);
    }
  }

  update(dt) {
    const cam = this.world.camera;
    const cp = cam.position;
    cam.getWorldDirection(_dir);
    this._fx = _dir.x;
    this._fy = _dir.y;
    this._fz = _dir.z;
    const size = this.world.renderer.getSize(_size);
    this._vw = size.x;
    this._vh = size.y;
    this._tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this._t -= dt;
    if (this._t <= 0) {
      this._t = PICK_INTERVAL;
      this._pick(cp);
    }
    const aC = this.aCenter.array, aU = this.aUv.array, aS = this.aSize.array;
    const r = this._rects[MAX_LABELS];
    let n = 0;
    for (const s of this.slots) {
      if (!s.place) continue;
      const p = s.place;
      const dx = p.x - cp.x, dy = p.labelY - cp.y, dz = p.z - cp.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const far = FAR[p.tier];
      // fade in past NEAR, out over the last third of the range, and away from the player's spot
      let fade = clamp01((d - NEAR) / 20) * clamp01((far - d) / (far * 0.33));
      if (this._screen(p, d, r) && r.centre) fade = 0;
      s.alpha = damp(s.alpha, s.want ? fade : 0, 6, dt);
      if (!s.want && s.alpha < 0.02) {
        s.place = null;
        continue;
      }
      const h = this._height(p, d) * s.hScale;
      aC[n * 3] = p.x;
      aC[n * 3 + 1] = p.labelY + h * 0.5;
      aC[n * 3 + 2] = p.z;
      aU[n * 4] = s.u0;
      aU[n * 4 + 1] = s.v0;
      aU[n * 4 + 2] = s.u1;
      aU[n * 4 + 3] = s.v1;
      aS[n * 3] = h * s.aspect;
      aS[n * 3 + 1] = h;
      aS[n * 3 + 2] = s.alpha * 0.92;
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) {
      this.aCenter.needsUpdate = true;
      this.aUv.needsUpdate = true;
      this.aSize.needsUpdate = true;
    }
  }

  /** Redraw a label after its place got discovered (text colour changes). */
  refresh(place) {
    const s = this.slots.find((k) => k.place === place);
    if (s) this._draw(s, place);
  }
}
const _dir = new THREE.Vector3();
const _v = new THREE.Vector3();
const _size = new THREE.Vector2();

export function createPois(world) {
  const { places, shops } = buildPlaces(world);
  const grid = buildGrid(places.concat(shops), world.bounds);
  const discoveredSet = loadDiscovered();
  const shopSet = loadDiscovered(SHOP_KEY);
  const counted = places.filter((p) => !p.generic);
  for (const p of places) p.discovered = discoveredSet.has(p.name);
  for (const p of shops) p.discovered = shopSet.has(p.name);
  const labels = new Labels(world, places);

  const state = {
    t: 0,
    now: 0,
    current: null,
    pending: null,
    pendingTicks: 0,
    lastCard: -Infinity,
    currentNew: false,
  };

  const api = {
    places,
    total: counted.length,
    discoveredCount: counted.filter((p) => p.discovered).length,
    /** Storefront cards (shops, restaurants, cafes): found / total, separate from the landmark count. */
    shops: { places: shops, total: shops.length, found: shops.filter((p) => p.discovered).length },
    /** The place whose card is showing (or was last shown and is still nearby). */
    get current() {
      return state.current;
    },
    /** Nearest place to (x,z) by footprint edge distance, for other systems (e.g. the map). */
    nearest(x, z, maxDist = 60) {
      let best = null, bd = maxDist;
      for (const p of grid.at(x, z) || []) {
        const d = edgeDistance(p, x, z).d;
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      return best;
    },
    update(dt, w) {
      labels.update(dt);
      state.now += dt;
      state.t -= dt;
      if (state.t > 0 || !w.started) return;
      state.t = CHECK_INTERVAL;
      check(w);
    },
  };

  function rangeFor(place, boost) {
    return RANGE[place.tier] * boost;
  }

  function check(w) {
    const p = w.player;
    const px = p.pos.x, pz = p.pos.z;
    const cands = grid.at(px, pz);
    const speed = p.speed || 0;
    const alt = p.pos.y - w.terrain.heightAt(px, pz);
    const boost = 1 + Math.min(0.4, speed / 30) + (alt > 12 ? Math.min(1, alt / 80) * 0.6 : 0);
    // look direction: velocity when moving, else facing
    let fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    if (speed > 1.5) {
      const vl = Math.hypot(p.vel.x, p.vel.z) || 1;
      fx = p.vel.x / vl;
      fz = p.vel.z / vl;
    }
    const cur = state.current;
    let curScore = 0;
    let curInRange = false;
    let best = null, bestScore = 0, bestNear = false, bestD = Infinity, bestFresh = false;
    if (cands) {
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        const R = rangeFor(c, boost);
        // cheap bounding-box reject before the exact footprint distance
        const bx = px < c.minX ? c.minX - px : px > c.maxX ? px - c.maxX : 0;
        const bz = pz < c.minZ ? c.minZ - pz : pz > c.maxZ ? pz - c.maxZ : 0;
        if (bx * bx + bz * bz > R * R * LEAVE * LEAVE) {
          if (c === cur) curInRange = false;
          continue;
        }
        const near = edgeDistance(c, px, pz);
        const d = near.d;
        if (c === cur) curInRange = d < R * LEAVE;
        if (d > R && c !== cur) continue;
        let dot = 1;
        if (d > 0.5) {
          dot = ((near.x - px) * fx + (near.z - pz) * fz) / d;
        }
        const score = WEIGHT[c.tier] * (1.08 - Math.min(d / R, 1)) * (0.8 + 0.2 * dot);
        if (c === cur) {
          curScore = d < R * LEAVE ? score : 0;
          continue;
        }
        if (state.now - c.lastShown < COOLDOWN) continue;
        // a landmark not found yet goes ahead of anything already seen, whatever the scores
        const fresh = !c.discovered && c.tier <= 3;
        if (fresh === bestFresh ? score > bestScore : fresh) {
          bestScore = score;
          best = c;
          bestNear = d < R * 0.75;
          bestD = d;
          bestFresh = fresh;
        }
      }
    }
    if (cur && !curInRange) {
      state.current = null;
      state.currentNew = false;
      bus.emit('poi:hide', {});
    }
    const held = state.now - state.lastCard;
    // a storefront you walk right up to may replace a landmark card that has been up a while
    const shopAtDoor = best && best.shop && bestD < 4 && held > 5;
    // the place whose card came first stays current while you are near it: without this it would keep
    // every smaller landmark beside or inside it from ever being found
    const freshTurn = bestFresh && held >= NEW_HOLD;
    const wants = best && (!state.current || (bestNear && bestScore > curScore * 1.6) || shopAtDoor || freshTurn);
    if (!wants) {
      state.pending = null;
      state.pendingTicks = 0;
      return;
    }
    if (state.pending === best) state.pendingTicks++;
    else {
      state.pending = best;
      state.pendingTicks = 1;
    }
    if (state.pendingTicks >= 2 && held >= (state.currentNew ? NEW_HOLD : MIN_CARD_GAP)) show(best, speed);
  }

  function show(place, speed) {
    state.current = place;
    state.pending = null;
    state.pendingTicks = 0;
    state.lastCard = state.now;
    place.lastShown = state.now;
    const isNew = !place.discovered && !place.generic;
    state.currentNew = isNew && !place.shop;
    if (!place.discovered) {
      place.discovered = true;
      if (place.shop) {
        shopSet.add(place.name);
        saveDiscovered(shopSet, SHOP_KEY);
        api.shops.found++;
      } else {
        discoveredSet.add(place.name);
        saveDiscovered(discoveredSet);
        labels.refresh(place);
      }
    }
    const small = place.generic || place.shop;
    const base = small ? 6 : 12;
    const time = clamp(base - Math.max(0, speed - 4) * 0.18, small ? 4 : 9, base);
    bus.emit('poi:show', {
      name: place.name,
      nick: place.nick,
      cat: place.cat,
      year: place.year,
      blurb: place.blurb,
      fact: place.fact,
      isNew,
      time,
    });
    if (isNew && !place.shop) {
      api.discoveredCount++;
      bus.emit('poi:discovered', { name: place.name, count: api.discoveredCount, total: api.total, tier: place.tier });
      if (place.tier <= 2) {
        bus.emit('toast', { text: `Discovered ${esc(place.nick || shortName(place.name))} (${api.discoveredCount}/${api.total})`, icon: '📍', time: 3 });
      }
    }
  }

  return api;
}
