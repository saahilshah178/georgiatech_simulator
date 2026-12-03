// Timed missions: start beacons (press E), checkpoint gates, a HUD tracker, medals, best times.
// Every position is resolved from real map data (building / area / POI names + the road and
// footpath graphs); a mission whose lookups fail is simply not offered.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { esc } from '../ui/html.js';
import { input } from '../core/input.js';
import { findArea, findBuilding, findPoi, findTallest, polyLength, resample, roofPoint, routeBetween, snapToGraph } from './geo.js';
import { isNight } from './timeofday.js';

const FERST = 'Ferst Drive Northwest';
const GROUND_MODES = ['walk', 'scooter', 'bike', 'wreck'];

/**
 * Mission definitions. `resolve(world)` → { start:{x,y,z,h}, cps:[{x,y,z,r,air,label}], length } or null.
 * `pace` = average speeds (m/s) for [gold, silver, bronze]; bronze also sets the time limit (+25%).
 * `times` = explicit [gold, silver, bronze] seconds and `limit` = time limit, where a mission is
 * built around a fixed duration instead of a pace.
 */
export const MISSIONS = [
  {
    id: 'late',
    title: 'Late for Class',
    icon: '⏰',
    color: '#eaaa00',
    blurb: 'Your 8 AM is across campus. North Avenue Apartments to Klaus — go, go, go! (No swinging.)',
    allowed: GROUND_MODES,
    pace: [13.8, 9.4, 6.1],
    resolve(world) {
      const home = findBuilding(world, 'North Avenue Apartments North');
      const klaus = findBuilding(world, 'Christopher W. Klaus Advanced Computing Building');
      if (!home || !klaus) return null;
      return groundCourse(world, [home, klaus], { step: 150, r: 4.5, labels: { last: 'Klaus — CS 1301, Room 1443' } });
    },
  },
  {
    id: 'scooter',
    title: 'Scooter Dash',
    icon: '🛴',
    color: '#58c7ff',
    blurb: 'Slalom the gates down Skiles Walkway and the Tech Walkway to Tech Tower lawn.',
    mode: 'scooter',
    pace: [11, 8.5, 6],
    resolve(world) {
      const ped = world.graph?.ped;
      const skiles = world.data.paths.filter((p) => p.name === 'Skiles Walkway');
      const lawn = findArea(world, 'Tech Tower Lawn');
      if (!ped || !skiles.length || !lawn) return null;
      // west end of the walkway
      let sx = Infinity, sz = 0;
      for (const w of skiles) for (let i = 0; i < w.pts.length; i += 2) if (w.pts[i] < sx) { sx = w.pts[i]; sz = w.pts[i + 1]; }
      const walkways = new Set(['footway', 'cycleway', 'pedestrian', 'path']);
      const route = routeBetween(ped, sx, sz, lawn.x, lawn.z, (e) => e.len * (walkways.has(e.kind) ? 0.7 : 2.5));
      if (!route) return null;
      const pts = resample(route.pts, 26);
      // alternate gates left/right of the walkway centre line (unless that would put one in a wall)
      const cps = pts.map((p, i) => {
        const side = i === pts.length - 1 ? 0 : i % 2 ? 1.7 : -1.7;
        let x = p.x - p.dz * side, z = p.z + p.dx * side;
        if (world.collision.buildingAt(x, z)) {
          x = p.x;
          z = p.z;
        }
        return { x, y: p.y, z, r: 2.8, air: false, h: Math.atan2(p.dx, p.dz) };
      });
      cps[cps.length - 1].label = 'Tech Tower lawn';
      cps[cps.length - 1].r = 5;
      return { start: { x: route.pts[0], y: route.pts[1], z: route.pts[2], h: cps[0].h }, cps, length: route.len };
    },
  },
  {
    id: 'ferst',
    title: 'Tour de Tech',
    icon: '🚲',
    color: '#7dffb0',
    blurb: 'A mile of Ferst Drive, the long way round campus — you have two minutes. Mind the hills.',
    mode: 'bike',
    times: [80, 95, 110],
    limit: 120,
    resolve(world) {
      const road = world.graph?.road;
      if (!road) return null;
      const isFerst = (e) => e.name === FERST;
      const ends = ferstEnds(road, isFerst);
      if (!ends) return null;
      const [a, b] = ends;
      // one pass along Ferst (no ride back), cut to a length the bike covers in well under two minutes
      const out = routeBetween(road, a.x, a.z, b.x, b.z, (e) => e.len * (isFerst(e) ? 1 : 30), isFerst);
      if (!out) return null;
      const pts = trimPts(out.pts, 1500);
      const cps = resample(pts, 150).map((p) => ({ x: p.x, y: p.y, z: p.z, r: 7, air: false, h: Math.atan2(p.dx, p.dz) }));
      cps[cps.length - 1].label = 'Finish line';
      return { start: { x: pts[0], y: pts[1], z: pts[2], h: cps[0].h }, cps, length: polyLength(pts) };
    },
  },
  {
    id: 'parade',
    title: 'Wreck Parade',
    icon: '🚗',
    color: '#ff9b4a',
    blurb: 'Drive the Ramblin\' Wreck from the Reck Garage past Bobby Dodd Stadium to Tech Tower. Red lights and crashes cost time!',
    mode: 'wreck',
    penalties: true,
    pace: [19, 13.5, 8.5],
    resolve(world) {
      const road = world.graph?.road;
      const garage = findBuilding(world, 'Reck Garage');
      const stadium = findArea(world, 'Bobby Dodd Stadium');
      const tower = findTallest(world, 'Tech Tower');
      if (!road || !garage || !stadium || !tower) return null;
      const noService = (e) => e.kind !== 'service' || e.name;
      const cost = (e) => e.len * (e.kind === 'service' && !e.name ? 4 : 1);
      const legs = [];
      const stops = [garage, stadium, tower];
      for (let i = 0; i + 1 < stops.length; i++) {
        const r = routeBetween(road, stops[i].x, stops[i].z, stops[i + 1].x, stops[i + 1].z, cost, i === 0 ? null : noService);
        if (!r) return null;
        legs.push(r);
      }
      const cps = [];
      const labels = ['Bobby Dodd Stadium', 'Tech Tower'];
      legs.forEach((leg, li) => {
        const pts = resample(leg.pts, 170);
        pts.forEach((p, i) => cps.push({ x: p.x, y: p.y, z: p.z, r: 8, air: false, h: Math.atan2(p.dx, p.dz), label: i === pts.length - 1 ? labels[li] : undefined }));
      });
      const p0 = legs[0].pts;
      return { start: { x: p0[0], y: p0[1], z: p0[2], h: cps[0].h }, cps, length: legs.reduce((s, l) => s + l.len, 0) };
    },
  },
  {
    id: 'hill',
    title: 'Hill to the Square',
    icon: '🕸️',
    color: '#c58bff',
    blurb: 'From the roof of Tech Tower, swing across the Downtown Connector and land on top of CODA.',
    mode: 'swing',
    pace: [24, 16, 9],
    resolve(world) {
      const tower = findTallest(world, 'Tech Tower');
      const coda = findTallest(world, 'CODA');
      if (!tower || !coda) return null;
      const s = roofPoint(world, tower);
      const e = roofPoint(world, coda);
      const cps = [];
      for (const t of [0.18, 0.36, 0.54, 0.72, 0.88]) {
        const x = s.x + (e.x - s.x) * t;
        const z = s.z + (e.z - s.z) * t;
        const surface = world.collision.groundAt(x, z, Infinity);
        const y = Math.max(surface + 16, s.y + 8 + (e.y + 6 - s.y - 8) * t * t);
        cps.push({ x, y, z, r: 9, air: true });
      }
      cps.push({ x: e.x, y: e.y, z: e.z, r: 9, air: false, label: 'CODA rooftop' });
      orientAir(cps, s);
      const ground = snapToGraph(world.graph.ped, tower.x, tower.z, 60);
      return { start: { x: s.x, y: s.y, z: s.z, h: Math.atan2(e.x - s.x, e.z - s.z) }, beacon: ground, cps, length: chainLength(s, cps) };
    },
  },
  {
    id: 'highline',
    title: 'Midtown High Line',
    icon: '🏙️',
    color: '#ff6bb5',
    blurb: 'Climb the Midtown skyline roof by roof to the very top of Bank of America Plaza — 312 m up.',
    mode: 'swing',
    pace: [20, 13, 7],
    resolve(world) {
      const plaza = findArea(world, 'Coda Linear Plaza');
      const boa = findTallest(world, 'Bank of America Plaza');
      if (!plaza || !boa) return null;
      const s = snapToGraph(world.graph.ped, plaza.x, plaza.z, 80) || { x: plaza.x, z: plaza.z, y: world.terrain.heightAt(plaza.x, plaza.z) };
      const e = roofPoint(world, boa);
      const dx = e.x - s.x, dz = e.z - s.z;
      const len = Math.hypot(dx, dz);
      const ux = dx / len, uz = dz / len;
      // tall buildings near the line, ordered along it
      const cands = [];
      for (const b of world.data.buildings) {
        if (b.hidden || b === boa || b.top - b.base < 45) continue;
        const t = (b.x - s.x) * ux + (b.z - s.z) * uz;
        const off = Math.abs((b.x - s.x) * -uz + (b.z - s.z) * ux);
        if (t < 50 || t > len - 50 || off > 120) continue;
        cands.push({ b, t });
      }
      cands.sort((p, q) => p.t - q.t);
      const cps = [];
      let lastT = 0, lastTop = 0;
      for (const { b, t } of cands) {
        if (t - lastT < 55 || b.top < lastTop + 4) continue;
        const rp = roofPoint(world, b);
        cps.push({ x: rp.x, y: rp.y + 7, z: rp.z, r: 9, air: true, t, label: b.name || undefined });
        lastT = t;
        lastTop = b.top;
        if (cps.length >= 6) break;
      }
      // the last stretch climbs the tower itself: rings spiralling up its flank
      const top = e.y;
      const from = cps.length ? cps[cps.length - 1] : { x: s.x, y: s.y + 20, z: s.z };
      for (const k of [0.35, 0.65, 0.88]) {
        const a = k * Math.PI * 1.2;
        const rad = boa.radius + 14;
        cps.push({
          x: e.x - ux * rad * Math.cos(a) + uz * rad * Math.sin(a),
          y: from.y + (top - 20 - from.y) * k,
          z: e.z - uz * rad * Math.cos(a) - ux * rad * Math.sin(a),
          r: 10,
          air: true,
        });
      }
      if (cps.length < 4) return null;
      cps.push({ x: e.x, y: e.y, z: e.z, r: 8, air: false, label: 'Bank of America Plaza — the top!' });
      orientAir(cps, s);
      return { start: { x: s.x, y: s.y, z: s.z, h: Math.atan2(ux, uz) }, cps, length: chainLength(s, cps) };
    },
  },
  {
    id: 'waffle',
    title: 'Waffle House Run',
    icon: '🧇',
    color: '#ffd84a',
    blurb: 'It\'s late and you\'re starving. Tech Green to the Tech Square Waffle House and back. Night only.',
    allowed: GROUND_MODES,
    night: true,
    pace: [14.5, 10, 6.5],
    resolve(world) {
      const green = findArea(world, 'Tech Green');
      const wh = findPoi(world, 'Waffle House');
      if (!green || !wh) return null;
      return groundCourse(world, [green, wh, green], { step: 170, r: 5, labels: { 1: 'Waffle House — scattered, smothered, covered', last: 'Back on Tech Green' } });
    },
  },
];

function chainLength(s, cps) {
  let len = 0, px = s.x, py = s.y, pz = s.z;
  for (const c of cps) {
    len += Math.hypot(c.x - px, c.y - py, c.z - pz);
    px = c.x;
    py = c.y;
    pz = c.z;
  }
  return len;
}

/** Point each aerial gate along the direction of travel. */
function orientAir(cps, s) {
  let px = s.x, pz = s.z;
  for (const c of cps) {
    c.h = Math.atan2(c.x - px, c.z - pz);
    px = c.x;
    pz = c.z;
  }
}

/** The two ends of Ferst Drive (nodes touching exactly one Ferst edge, farthest apart). */
/** The first `max` metres of a flat [x, y, z, ...] polyline. */
function trimPts(pts, max) {
  let len = 0;
  for (let i = 3; i < pts.length; i += 3) {
    const d = Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1]);
    if (len + d >= max) {
      const t = (max - len) / d;
      const out = Array.from(pts.slice(0, i));
      out.push(pts[i - 3] + (pts[i] - pts[i - 3]) * t, pts[i - 2] + (pts[i + 1] - pts[i - 2]) * t, pts[i - 1] + (pts[i + 2] - pts[i - 1]) * t);
      return out;
    }
    len += d;
  }
  return pts;
}

function ferstEnds(road, isFerst) {
  const count = new Map();
  for (const e of road.edges) {
    if (!isFerst(e)) continue;
    count.set(e.a, (count.get(e.a) || 0) + 1);
    count.set(e.b, (count.get(e.b) || 0) + 1);
  }
  const ends = [...count].filter(([, c]) => c === 1).map(([i]) => road.nodes[i]);
  if (ends.length < 2) return null;
  let best = null, bd = 0;
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const d = Math.hypot(ends[i].x - ends[j].x, ends[i].z - ends[j].z);
      if (d > bd) {
        bd = d;
        best = [ends[i], ends[j]];
      }
    }
  }
  return best;
}

/** Route through a list of places on the footpath graph (road graph as a fallback). */
function groundCourse(world, places, { step, r, labels = {} }) {
  const graphs = [world.graph?.ped, world.graph?.road].filter(Boolean);
  const cps = [];
  let start = null;
  let length = 0;
  for (let i = 0; i + 1 < places.length; i++) {
    const a = places[i], b = places[i + 1];
    let leg = null;
    for (const g of graphs) if ((leg = routeBetween(g, a.x, a.z, b.x, b.z))) break;
    if (!leg) return null;
    if (!start) start = { x: leg.pts[0], y: leg.pts[1], z: leg.pts[2] };
    length += leg.len;
    const pts = resample(leg.pts, step);
    pts.forEach((p, k) => {
      const last = k === pts.length - 1;
      cps.push({ x: p.x, y: p.y, z: p.z, r: last ? r * 1.4 : r, air: false, h: Math.atan2(p.dx, p.dz), label: last ? labels[i + 1] : undefined });
    });
  }
  if (labels.last) cps[cps.length - 1].label = labels.last;
  start.h = cps[0].h;
  return { start, cps, length };
}

export function fmtTime(s) {
  if (!isFinite(s)) return '--:--';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
}

// ── visuals ────────────────────────────────────────────────────────────────────────────────
const BEAM_VS = /* glsl */ `
  varying float vY;
  varying vec3 vColor;
  uniform vec3 uColor;
  void main() {
    vY = uv.y;
    vColor = uColor;
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #endif
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }`;
const BEAM_FS = /* glsl */ `
  varying float vY;
  varying vec3 vColor;
  uniform float uTime;
  uniform float uOpacity;
  void main() {
    float fade = pow(1.0 - vY, 1.6);
    float bands = 0.75 + 0.25 * sin(vY * 120.0 - uTime * 4.0);
    gl_FragColor = vec4(vColor * (0.6 + 0.6 * fade), fade * bands * uOpacity);
  }`;

function beamMaterial(color, opacity, uTime) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime, uOpacity: { value: opacity } },
    vertexShader: BEAM_VS,
    fragmentShader: BEAM_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export class Missions {
  constructor(world, progress, hud) {
    this.world = world;
    this.progress = progress;
    this.hud = hud;
    this.active = null; // running mission state
    this.list = [];
    this.uTime = { value: 0 };

    // register the mission achievements so they show (locked) in the menu
    for (const m of MISSIONS) progress.defs.set(`mission_${m.id}`, { id: `mission_${m.id}`, icon: m.icon, title: m.title, text: `Finish "${m.title}"` });

    // start beacons: one instanced light column per mission
    const beamGeo = new THREE.CylinderGeometry(1.6, 1.6, 90, 14, 1, true);
    beamGeo.translate(0, 45, 0);
    this.beacons = new THREE.InstancedMesh(beamGeo, beamMaterial('#ffffff', 0.55, this.uTime), MISSIONS.length);
    this.beacons.frustumCulled = false;
    this.beacons.count = 0;
    world.scene.add(this.beacons);

    // the active checkpoint gate (+ a dimmer one after it) and a beam marking the next gate
    const ringGeo = new THREE.TorusGeometry(1, 0.07, 8, 48);
    this.gate = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.95, fog: false, toneMapped: false }));
    this.gate2 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, fog: false, depthWrite: false }));
    this.gateBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 140, 10, 1, true).translate(0, 70, 0), beamMaterial('#ffd84a', 0.7, this.uTime));
    for (const m of [this.gate, this.gate2, this.gateBeam]) {
      m.visible = false;
      m.frustumCulled = false;
      world.scene.add(m);
    }

    for (const def of MISSIONS) this._prepare(def);
    this._refreshBeacons();

    bus.on('time:hour', () => this._refreshBeacons());
    bus.on('player:mode', (e) => this._onMode(e));
    const penalty = (secs, why) => {
      const a = this.active;
      if (!a || a.phase !== 'run' || !a.def.penalties) return;
      a.penalty += secs;
      bus.emit('toast', { text: `+${secs}s · ${why}`, icon: '⏱️', bad: true, time: 1.6 });
    };
    bus.on('traffic:redlight', () => penalty(5, 'Ran a red light'));
    bus.on('traffic:crash', () => penalty(10, 'Fender bender'));
    bus.on('player:knockdown', () => penalty(10, 'Crashed'));
  }

  /** Resolve the course once at load; missions whose lookups fail are skipped. */
  _prepare(def) {
    const entry = { def, course: undefined, beacon: null, spot: null };
    let course = null;
    try {
      course = def.resolve(this.world);
    } catch {
      course = null;
    }
    if (!course) return;
    entry.course = course;
    const b = course.beacon || course.start;
    const y = this.world.collision.groundAt(b.x, b.z, (b.y ?? this.world.terrain.heightAt(b.x, b.z)) + 1);
    entry.beacon = { x: b.x, y, z: b.z };
    entry.medals = def.times ? def.times.slice() : def.pace.map((v) => Math.ceil(course.length / v / 5) * 5);
    entry.limit = def.limit || Math.ceil(entry.medals[2] * 1.25);
    entry.spot = this.world.interact?.add({
      x: b.x,
      z: b.z,
      r: 4.5,
      label: `Start mission · <b>${def.title}</b>`,
      enabled: () => !this.active && this.available(entry),
      onUse: () => this.start(def.id),
    });
    this.list.push(entry);
  }

  available(entry) {
    return !entry.def.night || isNight(this.world.time.hour);
  }

  get(id) {
    return this.list.find((e) => e.def.id === id);
  }

  _refreshBeacons() {
    const color = new THREE.Color();
    let n = 0;
    bus.emit('map:clear', { group: 'missions' });
    for (const e of this.list) {
      if (!this.available(e) || this.active) continue;
      _p.set(e.beacon.x, e.beacon.y, e.beacon.z);
      _m.compose(_p, _q.identity(), _s.set(1, 1, 1));
      this.beacons.setMatrixAt(n, _m);
      this.beacons.setColorAt(n, color.set(e.def.color));
      n++;
      bus.emit('map:marker', { x: e.beacon.x, z: e.beacon.z, color: e.def.color, size: 5, group: 'missions', label: e.def.title });
    }
    this.beacons.count = n;
    this.beacons.instanceMatrix.needsUpdate = true;
    if (this.beacons.instanceColor) this.beacons.instanceColor.needsUpdate = true;
  }

  start(id) {
    const e = this.get(id);
    const w = this.world;
    const p = w.player;
    if (!e || this.active || !p) return false;
    if (!this.available(e)) {
      bus.emit('toast', { text: `${e.def.title} only runs at night`, icon: '🌙' });
      return false;
    }
    const c = e.course;
    const def = e.def;
    if (def.mode) p.setMode(def.mode, { force: true });
    else if (def.allowed && !def.allowed.includes(p.modeName)) p.setMode('walk');
    p.teleport(c.start.x, c.start.z, c.start.h, c.start.y);
    this.active = { entry: e, def, course: c, phase: 'countdown', t: 3.2, time: 0, penalty: 0, next: 0, beeps: 4 };
    this._refreshBeacons();
    this._showGates();
    this.hud.setTracker({
      title: `${def.icon} ${def.title}`,
      objective: def.blurb,
      medals: e.medals.map(fmtTime),
      best: this.progress.data.best[def.id] ? fmtTime(this.progress.data.best[def.id]) : null,
    });
    bus.emit('sfx', { name: 'ui' });
    return true;
  }

  /** Abandon / fail the current mission. */
  stop(reason = 'Mission abandoned', failed = true) {
    const a = this.active;
    if (!a) return;
    this.active = null;
    this.gate.visible = this.gate2.visible = this.gateBeam.visible = false;
    bus.emit('map:clear', { group: 'mission-cp' });
    this.hud.setTracker(null);
    this.hud.setArrow(null);
    this._refreshBeacons();
    if (failed) {
      bus.emit('toast', { text: reason, icon: '❌', bad: true, big: true });
      bus.emit('sfx', { name: 'fail' });
    }
  }

  _onMode(e) {
    const a = this.active;
    if (!a || e.name === 'tumble') return;
    const p = this.world.player;
    const want = a.def.mode;
    if (want && e.name !== want) {
      // knocked off: put them straight back on the ride
      if (e.prev === 'tumble') p.setMode(want);
      else this.stop(`You left the ${p.modes[want]?.label || want} — mission failed`);
    } else if (a.def.allowed && !a.def.allowed.includes(e.name)) {
      if (e.prev === 'tumble') p.setMode('walk');
      else this.stop('No swinging on this one — mission failed');
    }
  }

  _showGates() {
    const a = this.active;
    const cps = a.course.cps;
    this._placeGate(this.gate, cps[a.next]);
    this._placeGate(this.gate2, cps[a.next + 1]);
    const c = cps[a.next];
    this.gateBeam.visible = !!c;
    if (c) this.gateBeam.position.set(c.x, c.air ? c.y + c.r : c.y, c.z);
    this.gate.material.color.set(a.next === cps.length - 1 ? '#7dffb0' : '#ffd84a');
    bus.emit('map:clear', { group: 'mission-cp' });
    if (c) bus.emit('map:marker', { x: c.x, z: c.z, color: '#ffd84a', size: 6, pulse: true, group: 'mission-cp', label: c.label || `Checkpoint ${a.next + 1}` });
  }

  _placeGate(mesh, c) {
    mesh.visible = !!c;
    if (!c) return;
    const cy = c.air ? c.y : c.y + c.r;
    mesh.position.set(c.x, cy, c.z);
    mesh.rotation.set(0, c.h || 0, 0);
    mesh.scale.setScalar(c.r);
  }

  _passed(c, pos) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    if (c.air) {
      const dy = pos.y + 1 - c.y;
      return dx * dx + dy * dy + dz * dz < (c.r * 1.25) ** 2;
    }
    const dy = pos.y - c.y;
    return dx * dx + dz * dz < (c.r * 1.15) ** 2 && dy > -4 && dy < c.r * 2 + 6;
  }

  _finish() {
    const a = this.active;
    const e = a.entry;
    const total = a.time + a.penalty;
    const id = a.def.id;
    const prog = this.progress;
    const prevBest = prog.data.best[id];
    const medal = total <= e.medals[0] ? 'gold' : total <= e.medals[1] ? 'silver' : 'bronze';
    const medalIcon = { gold: '🥇', silver: '🥈', bronze: '🥉' }[medal];
    const record = !prevBest || total < prevBest;
    if (record) prog.data.best[id] = total;
    const rank = { gold: 3, silver: 2, bronze: 1 };
    if (!prog.data.medals[id] || rank[medal] > rank[prog.data.medals[id]]) prog.data.medals[id] = medal;
    prog.data.life.missions++;
    prog.save();
    this.stop('', false);
    const pen = a.penalty ? ` (incl. +${a.penalty}s penalties)` : '';
    bus.emit('toast', {
      text: `<small>${a.def.title} complete</small><b>${fmtTime(total)}</b>${pen} · ${medal.toUpperCase()}${record ? ' · NEW BEST!' : ` · best ${fmtTime(prevBest)}`}`,
      icon: medalIcon,
      big: true,
      time: 6,
    });
    bus.emit('sfx', { name: 'success' });
    bus.emit('sfx', { name: 'cheer', volume: 0.6 });
    this.world.audio?.playFightSong?.();
    prog.unlock('fight_song');
    prog.unlock(`mission_${id}`);
    if (MISSIONS.every((m) => prog.data.medals[m.id] === 'gold')) prog.unlock('gold_all');
  }

  update(dt, world) {
    this.uTime.value = world.time.elapsed;
    const a = this.active;
    if (!a) return;
    const p = world.player;
    if (input.pressed('Backspace')) {
      this.stop('Mission abandoned');
      return;
    }
    if (a.phase === 'countdown') {
      // hold the player on the start line
      const s = a.course.start;
      p.pos.set(s.x, s.y, s.z);
      p.vel.set(0, 0, 0);
      a.t -= dt;
      const n = Math.ceil(a.t);
      if (n < a.beeps && n >= 0) {
        a.beeps = n;
        this.hud.flashCenter(n > 0 ? String(n) : 'GO!');
        bus.emit('sfx', { name: n > 0 ? 'beep' : 'boost', rate: n > 0 ? 0.6 : 1 });
      }
      if (a.t <= 0) a.phase = 'run';
      this._track(world, true);
      return;
    }
    a.time += dt;
    const cps = a.course.cps;
    const c = cps[a.next];
    if (this._passed(c, p.pos)) {
      a.next++;
      if (a.next >= cps.length) {
        this._finish();
        return;
      }
      bus.emit('sfx', { name: 'zip', volume: 0.7 });
      if (c.label) bus.emit('toast', { text: esc(c.label), icon: '✅', time: 2 });
      this._showGates();
    }
    if (a.time + a.penalty > a.entry.limit) {
      this.stop(`Out of time! (${fmtTime(a.entry.limit)} limit)`);
      return;
    }
    this._track(world, false);
  }

  /** Tracker text + direction arrow (DOM writes only when the rounded values change). */
  _track(world, waiting) {
    const a = this.active;
    const cps = a.course.cps;
    const c = cps[a.next];
    const p = world.player.pos;
    const remain = a.entry.limit - a.time - a.penalty;
    this.hud.updateTracker(
      waiting ? 'Get ready…' : fmtTime(a.time + a.penalty),
      `Checkpoint ${Math.min(a.next + 1, cps.length)}/${cps.length}`,
      remain < 20 && !waiting ? `${Math.max(0, remain).toFixed(0)}s left!` : '',
    );
    const dx = c.x - p.x, dz = c.z - p.z;
    const bearing = Math.atan2(dx, dz);
    const dy = (c.air ? c.y : c.y + 1) - p.y;
    this.hud.setArrow(bearing - world.cameraRig.yaw, Math.hypot(dx, dz), Math.abs(dy) > 8 ? dy : 0);
  }
}

