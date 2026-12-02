// Stinger buses: the real Georgia Tech routes (baked from TransLoc by tools/build_stinger.py into
// src/data/stinger.json), a shelter + named sign at every stop, boarding / riding / getting off.
//
// ── world.buses ────────────────────────────────────────────────────────────────────────────
//  routes        [{ id, name, color, stopList: [{ id, name, x, z, ... }], path: Float32Array [x, z, ...], length }]
//  buses         [{ route, label, x, y, z, yaw, speed, atStop, nextStop, veh }]   updated in place each frame
//  stops         physical stops: [{ id, name, x, z, yaw, routes: [route], entries: [route stop] }]
//  eta(bus, stop)       seconds until `bus` reaches `stop` (a physical or route stop); null if it doesn't serve it
//  arrivals(stop, max)  [{ bus, route, eta }] soonest first
//  nearestStop(x, z)    the closest physical stop
//  riding               the bus the player is on, or null
//  board(bus)           get on (the player is seated, mode 'busride')
//  alight(keepPos)      get off now (on the kerb by the stop, or beside the bus)
//  requested            true while the player has asked for the next stop
// Events: bus:board {route, stop} · bus:alight {route, stop} · bus:stop {route, stop, next} (the
//   player's bus reached a stop) · toast · hint · sfx.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus as events } from '../core/events.js';
import stinger from '../data/stinger.json';
import { T_BUS } from './models.js';

const START_RATE = 3; // m/s: first guess at a route's average progress (lights, turns and dwells included)
const RATE_TAU = 240; // s over which the measured progress rate is averaged
const BOARD_R = 7;
const MAX_HOLD = 20; // s a bus waits for a player standing at its stop

export function createBuses(world) {
  const sim = world.traffic?.sim;
  if (!sim) return null;
  return new Buses(world, sim);
}

class Buses {
  constructor(world, sim) {
    this.world = world;
    this.sim = sim;
    this._grown = ensureBusSlots(sim, stinger.routes.reduce((n, r) => n + r.buses, 0));
    this.routes = sim.addBusRoutes(stinger.routes);
    for (const r of this.routes) r.rate = START_RATE;
    this.stops = mergeStops(this.routes);
    this.buses = [];
    for (const v of sim.vehicles) {
      if (!v.route) continue;
      const n = this.buses.filter((b) => b.route === v.route).length + 1;
      this.buses.push({ route: v.route, label: `${v.route.name} ${n}`, x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: 0, atStop: null, nextStop: null, veh: v, pos: v.route.stepStart[v.ri] + v.s });
    }
    this.riding = null;
    this.requested = false;
    this._seen = null; // stop the player's bus was last announced at
    this._hintT = 0;
    this.props = buildStopProps(world, this.stops);
    if (this.props) world.scene.add(this.props);

    // E at a stop with a bus dwelling there: board it
    for (const stop of this.stops) {
      stop.board = null;
      stop.spot = world.interact?.add({
        x: stop.x, z: stop.z, r: BOARD_R, label: 'Board',
        enabled: () => !this.riding && !!stop.board,
        onUse: () => stop.board && this.board(stop.board),
      });
    }
    // while riding, E requests the next stop (or gets off right away at a stop)
    this.rideSpot = world.interact?.add({
      x: 0, z: 0, r: 3, label: 'Request stop',
      enabled: () => !!this.riding && world.player.modeName === 'busride',
      onUse: () => this._request(),
    });
  }

  // ── queries ──────────────────────────────────────────────────────────────────────────────
  _entry(route, stop) {
    if (stop.route) return stop.route === route ? stop : null;
    return stop.entries.find((e) => e.route === route) || null;
  }

  eta(b, stop) {
    const e = this._entry(b.route, stop);
    if (!e) return null;
    const v = b.veh;
    if (v.atStop === e) return 0;
    const L = b.route.length;
    const d = (((e.pos - b.pos) % L) + L) % L;
    return d / b.route.rate;
  }

  arrivals(stop, max = 6) {
    const out = [];
    for (const b of this.buses) {
      const t = this.eta(b, stop);
      if (t != null) out.push({ bus: b, route: b.route, eta: t });
    }
    out.sort((a, b) => a.eta - b.eta);
    return out.slice(0, max);
  }

  nearestStop(x, z) {
    let best = null;
    let bd = Infinity;
    for (const s of this.stops) {
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  // ── riding ───────────────────────────────────────────────────────────────────────────────
  board(b) {
    const p = this.world.player;
    if (this.riding || !b || p.locked) return;
    this.riding = b;
    this.requested = false;
    this._seen = b.veh.atStop;
    b.veh.hold = Math.max(b.veh.hold, 1.5);
    b.veh.dyn.solid = false; // the player sits inside its box
    p.setMode('busride', { bus: b });
    const next = this._nextAfter(b);
    events.emit('bus:board', { route: b.route, stop: b.veh.atStop });
    events.emit('sfx', { name: 'beep', volume: 0.6 });
    events.emit('toast', { text: `On the <b style="color:${b.route.color}">${b.route.name}</b> route · next stop <b>${next?.name ?? '—'}</b>`, icon: '🚌', time: 3.4 });
  }

  /** Get off now. keepPos: the player was moved away (fast travel) — leave them where they are. */
  alight(keepPos = false) {
    const b = this.riding;
    if (!b) return;
    const p = this.world.player;
    const v = b.veh;
    const stop = v.atStop;
    this.riding = null;
    this.requested = false;
    v.dyn.solid = true;
    if (p.modeName === 'busride') p.setMode('walk');
    if (!keepPos) {
      if (stop) p.teleport(stop.ax, stop.az, v.yaw);
      else {
        // beside the front door, on the kerb side
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
        p.teleport(v.x + fx * 3.5 - fz * (v.hw + 1.1), v.z + fz * 3.5 + fx * (v.hw + 1.1), v.yaw);
      }
    }
    events.emit('bus:alight', { route: b.route, stop });
    if (stop) events.emit('toast', { text: `Got off at <b>${stop.name}</b>`, icon: '🚏', time: 2.4 });
  }

  _request() {
    const b = this.riding;
    if (!b) return;
    if (b.veh.atStop) {
      this.alight();
      return;
    }
    this.requested = true;
    events.emit('sfx', { name: 'bell', volume: 0.7 });
    events.emit('toast', { text: `Stop requested · <b>${b.nextStop?.name ?? 'next stop'}</b>`, icon: '🔔', time: 2.4 });
  }

  _nextAfter(b) {
    const list = b.route.stopList;
    if (!list.length) return null;
    return b.veh.atStop ? list[(b.veh.atStop.index + 1) % list.length] : b.nextStop;
  }

  // ── per frame ────────────────────────────────────────────────────────────────────────────
  update(dt, world) {
    if (this._grown) this._grown.instanceMatrix.addUpdateRange(0, this._grown.count * 16);
    for (const b of this.buses) {
      const v = b.veh;
      b.x = v.x;
      b.y = v.y;
      b.z = v.z;
      b.yaw = v.yaw;
      b.speed = v.v;
      b.atStop = v.atStop;
      const r = b.route;
      const pos = r.stepStart[v.ri] + v.s;
      // measured progress along the loop feeds the arrival estimates
      const moved = (((pos - b.pos) % r.length) + r.length) % r.length;
      if (dt > 0 && moved < 50) r.rate += (moved / dt - r.rate) * Math.min(1, dt / RATE_TAU);
      b.pos = pos;
      if (v.atStop) b.nextStop = v.atStop;
      else {
        let best = null;
        let bd = Infinity;
        for (const s of r.stopList) {
          const d = (((s.pos - b.pos) % r.length) + r.length) % r.length;
          if (d < bd && s !== v.lastStop) {
            bd = d;
            best = s;
          }
        }
        b.nextStop = best;
      }
    }
    if (this.riding) this._updateRide(world);
    else this._updateStops(dt, world);
  }

  _updateRide(world) {
    const b = this.riding;
    const p = world.player;
    if (p.modeName !== 'busride') {
      // a mode key or the mode bar: allowed at a stop, not while the bus is moving
      if (b.veh.atStop) {
        this.alight(); // keeps the chosen mode, steps out on the kerb
      } else {
        p.setMode('busride', { bus: b });
        events.emit('hint', { text: '🚌 The bus is moving — <kbd>E</kbd> to request the next stop', time: 2.5 });
      }
      return;
    }
    p.mode.seat?.();
    const stop = b.veh.atStop;
    if (stop && stop !== this._seen) {
      const next = b.route.stopList[(stop.index + 1) % b.route.stopList.length];
      events.emit('bus:stop', { route: b.route, stop, next });
      events.emit('toast', { text: `<b>${stop.name}</b>${next ? ` · next: ${next.name}` : ''}`, icon: '🚏', time: 2.6 });
      events.emit('sfx', { name: 'beep', volume: 0.4 });
      if (this.requested) {
        this.alight();
        return;
      }
    }
    this._seen = stop;
    const spot = this.rideSpot;
    if (spot) {
      spot.x = p.pos.x;
      spot.z = p.pos.z;
      const c = b.route.color;
      const next = this._nextAfter(b);
      spot.label = stop
        ? `Get off at <b>${stop.name}</b>`
        : this.requested
          ? `<b style="color:${c}">${b.route.name}</b> · stopping at <b>${next?.name ?? 'the next stop'}</b>`
          : `Request stop · <b style="color:${c}">${b.route.name}</b> → <b>${next?.name ?? '—'}</b>`;
    }
  }

  _updateStops(dt, world) {
    const p = world.player.pos;
    let near = null;
    let nd = 12 * 12;
    for (const stop of this.stops) {
      const d = (stop.x - p.x) ** 2 + (stop.z - p.z) ** 2;
      if (d > 60 * 60) {
        stop.board = null;
        continue;
      }
      if (d < nd) {
        nd = d;
        near = stop;
      }
      // a bus dwelling at this stop?
      let found = null;
      for (const b of this.buses) {
        const e = b.veh.atStop;
        if (e && e.stop === stop) {
          found = b;
          break;
        }
      }
      stop.board = found;
      if (found && stop.spot) {
        const next = this._nextAfter(found);
        stop.spot.label = `Board the <b style="color:${found.route.color}">${found.route.name}</b> bus → <b>${next?.name ?? ''}</b>`;
        // hold it while the player is right there
        const v = found.veh;
        if (d < BOARD_R * BOARD_R && v.dwell + v.hold < MAX_HOLD) v.hold = Math.max(v.hold, 0.3);
      }
    }
    // waiting at a stop: what is coming and when
    this._hintT -= dt;
    if (near && !near.board && this._hintT <= 0) {
      this._hintT = 0.5;
      const list = this.arrivals(near, 3);
      const txt = list.map((a) => `<b style="color:${a.route.color}">${a.route.name}</b> ${fmtEta(a.eta)}`).join(' · ');
      events.emit('hint', { text: `🚏 <b>${near.name}</b> · ${txt || 'no buses'} · <kbd>B</kbd> TransLoc`, time: 0.7 });
    }
  }
}

export function fmtEta(t) {
  if (t < 25) return 'now';
  return `${Math.max(1, Math.round(t / 60))} min`;
}

/** The traffic sim reserves a few bus instances; make room for the real fleet. */
function ensureBusSlots(sim, n) {
  const m = sim.meshes?.[T_BUS];
  const free = sim.free?.[T_BUS];
  if (!m || !free || m.count >= n) return null;
  const old = m.count;
  const g = new THREE.InstancedMesh(m.geometry, m.material, n);
  g.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  g.instanceMatrix.array.set(m.instanceMatrix.array);
  for (let i = old; i < n; i++) g.instanceMatrix.array.fill(0, i * 16, i * 16 + 16);
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < n; i++) g.setColorAt(i, white);
  g.frustumCulled = false;
  g.castShadow = m.castShadow;
  g.receiveShadow = m.receiveShadow;
  m.parent?.add(g);
  m.parent?.remove(m);
  sim.meshes[T_BUS] = g;
  for (let i = n - 1; i >= old; i--) free.unshift(i);
  return g;
}

/** Route stops that share a kerb become one physical stop (one shelter, several routes). */
function mergeStops(routes) {
  const stops = [];
  for (const r of routes) {
    for (const e of r.stopList) {
      let s = stops.find((o) => Math.hypot(o.x - e.x, o.z - e.z) < 25 && Math.cos(o.yaw - e.yaw) > 0.5);
      if (!s) {
        s = { id: `stop${stops.length}`, name: e.name, x: e.x, z: e.z, yaw: e.yaw, routes: [], entries: [] };
        stops.push(s);
      }
      if (!s.routes.includes(r)) s.routes.push(r);
      s.entries.push(e);
      e.stop = s;
    }
  }
  return stops;
}

// ── stop props: one shelter mesh + one sign-board mesh (names from a canvas atlas) ─────────────
const CELL_W = 256, CELL_H = 176, COLS = 8;

function box(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Shelter facing +Z (the road), sign pole at +x. Origin on the ground. */
function shelterGeometry() {
  const navy = '#14365a', steel = '#7d8790', glass = '#a9c4cf', wood = '#b3a369';
  return mergeGeometries([
    box(3.3, 0.12, 1.6, 0, 2.6, -0.1, navy),
    box(3.3, 0.06, 1.62, 0, 2.52, -0.1, '#eaaa00'),
    box(0.09, 2.55, 0.09, -1.55, 1.28, -0.75, steel),
    box(0.09, 2.55, 0.09, 1.55, 1.28, -0.75, steel),
    box(0.09, 2.55, 0.09, -1.55, 1.28, 0.55, steel),
    box(0.09, 2.55, 0.09, 1.55, 1.28, 0.55, steel),
    box(3.05, 1.75, 0.04, 0, 1.25, -0.75, glass),
    box(0.04, 1.75, 1.0, -1.55, 1.25, -0.25, glass),
    box(2.1, 0.07, 0.42, 0, 0.47, -0.45, wood),
    box(0.06, 0.45, 0.3, -0.9, 0.23, -0.45, steel),
    box(0.06, 0.45, 0.3, 0.9, 0.23, -0.45, steel),
    box(0.1, 3.1, 0.1, 2.15, 1.55, 0.55, steel), // sign pole
    box(0.05, 0.74, 1.04, 2.15, 2.62, 0.55, navy), // board backing
  ]);
}

function boardGeometry() {
  const front = new THREE.PlaneGeometry(1.0, 0.68);
  front.rotateY(Math.PI / 2);
  front.translate(2.18, 2.62, 0.55);
  const back = new THREE.PlaneGeometry(1.0, 0.68);
  back.rotateY(-Math.PI / 2);
  back.translate(2.12, 2.62, 0.55);
  return mergeGeometries([front, back]);
}

function drawBoard(ctx, x0, y0, stop) {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.fillStyle = '#003057';
  ctx.fillRect(0, 0, CELL_W, CELL_H);
  ctx.fillStyle = '#eaaa00';
  ctx.fillRect(0, 0, CELL_W, 30);
  ctx.fillStyle = '#003057';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('STINGER  BUS STOP', 12, 16);
  // name, wrapped to three lines
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  const words = stop.name.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > CELL_W - 22 && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 11, 50 + i * 26));
  // route chips
  let x = 10;
  ctx.font = '800 15px system-ui, sans-serif';
  for (const r of stop.routes) {
    const label = r.name.replace(/^Weekend /, 'Wknd ');
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = r.color;
    ctx.fillRect(x, CELL_H - 34, w, 24);
    ctx.fillStyle = luminance(r.color) > 0.55 ? '#002040' : '#ffffff';
    ctx.fillText(label, x + 8, CELL_H - 21);
    x += w + 6;
  }
  ctx.restore();
}

function luminance(hex) {
  const c = new THREE.Color(hex);
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}

function buildStopProps(world, stops) {
  if (!stops.length || typeof document === 'undefined') return null;
  const group = new THREE.Group();
  group.name = 'stinger-stops';
  const rows = Math.ceil(stops.length / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS;
  canvas.height = CELL_H * rows;
  const ctx = canvas.getContext('2d');
  const cells = new Float32Array(stops.length * 4);
  const shelters = new THREE.InstancedMesh(shelterGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), stops.length);
  const board = boardGeometry();
  board.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 4));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * aCell.zw + aCell.xy;');
  };
  const boards = new THREE.InstancedMesh(board, mat, stops.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  stops.forEach((s, i) => {
    const cx = i % COLS, cy = Math.floor(i / COLS);
    drawBoard(ctx, cx * CELL_W, cy * CELL_H, s);
    cells.set([(cx * CELL_W) / canvas.width, 1 - ((cy + 1) * CELL_H) / canvas.height, CELL_W / canvas.width, CELL_H / canvas.height], i * 4);
    pos.set(s.x, world.collision.groundAt(s.x, s.z, Infinity), s.z);
    q.setFromAxisAngle(up, s.yaw);
    m.compose(pos, q, one);
    shelters.setMatrixAt(i, m);
    boards.setMatrixAt(i, m);
  });
  shelters.castShadow = true;
  shelters.receiveShadow = true;
  shelters.computeBoundingSphere();
  boards.computeBoundingSphere();
  group.add(shelters, boards);
  return group;
}
