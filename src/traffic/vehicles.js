// NPC vehicle simulation: lane following on the road graph, Intelligent-Driver-Model car following,
// signals / stop signs / junction reservations, braking for anything in the path, spawning around the
// player, Stinger bus loops and instanced rendering.
// Cars hit hard by the player come off their lane and slide / spin as free bodies ("loose"), then
// either rejoin the nearest lane or sit with hazards on until they can be quietly removed.
// A cruiser blown up by a missile (wreck()) is a loose body too: burnt black, lights out, cleared away later.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { TYPES, T_BUS, T_POLICE, lampGeometry, lightbarGeometry, typeGeometry } from './models.js';
import { buildBusRoutes, busStopAccel, spawnRouteBus } from './busroutes.js';
import { chordsCross } from './roadnet.js';
import { GREEN, YELLOW, RED } from './signals.js';

const A_MAX = 1.8; // comfortable acceleration (m/s²)
export const B_COMF = 2.8; // comfortable braking
const B_MAX = 8.5; // emergency braking
const S0 = 2.0; // standstill gap
const HEADWAY = 1.25;
const CELL = 16; // dynamics grid cell (m)
const SIG_GO = 1;
const SIG_STOP = 2;
const FAR2 = 230 * 230; // beyond this, simulate at a reduced rate
const TYPE_MIX = [0.46, 0.28, 0.13, 0.13]; // sedan, suv, pickup, van
const DYN_CAP = [70, 46, 26, 26, 16, 9]; // moving instances per type (buses: the Stinger fleet; police: 6 units + patrol + 2 leaving)
const PARKED_CAP = [140, 140, 140, 140, 4, 8]; // instances reserved for parked cars per type (buses: ones the player stole and left)
const LOOSE_FRICTION = 6.5; // m/s² of sliding friction for a knocked car
const WRECK_T = 18; // s a burnt-out wreck stays at least; after that it goes once nobody is looking
const WRECK_MAX = 50; // s: or anyway by then
const COP_TAKE_V = 9; // m/s: a GTPD cruiser still rolling slower than this can be taken
export const BUS_V = 11; // m/s: a Stinger's cruising cap
export const BUS_RIDE_V = 21; // m/s: the bus the player rides runs a good deal brisker
const A_RIDE = 4.0; // m/s²: and pulls away harder
const _ep = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

const _lp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _lp2 = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _col = new THREE.Color();

class Reservation {
  constructor(veh) {
    this.veh = veh;
    this.node = -1;
    this.inKey = -1;
    this.outKey = -1;
    this.lane = 0;
    this.aIn = 0;
    this.aOut = 0;
  }
}

export class Vehicle {
  constructor(id) {
    this.id = id;
    this.isVeh = true;
    this.type = 0;
    this.colour = '#ffffff';
    this.slot = -1;
    this.lamp = -1;
    this.hw = 0.9;
    this.hz = 2.3;
    this.h = 1.45;
    this.active = false;
    this.fw = false; // freeway vehicle
    // lane state
    this.e = null;
    this.dir = 1;
    this.key = -1;
    this.li = -1;
    this.s = 0;
    this.lane = 0;
    this.lat = 0;
    this.latBump = 0;
    this.v = 0;
    this.acc = 0;
    // plan for the end of the current edge
    this.endNode = -1;
    this.ne = null;
    this.ndir = 1;
    this.nlane = 0;
    this.wantLane = 0;
    this.vTurn = 99;
    this.lc = 5;
    this.aIn = 0;
    this.aOut = 0;
    this.deadEnd = false;
    this.cleared = false;
    this.sig = 0;
    this.stopT = 0;
    this.res = new Reservation(this);
    this.held = new Reservation(this); // reservation of the junction we are leaving
    // connector (Bezier through the junction) — active while s < sStart of the current edge
    this.inConn = false;
    this.c = new Float32Array(10); // x0 z0 x1 z1 x2 z2 x3 z3 y0 y3
    this.cs0 = 0;
    this.clen = 1;
    this.cBridge = false;
    // pose
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.yaw = 0;
    this.pitch = 0;
    // behaviour
    this.speedF = 1;
    this.aggressive = false;
    this.blocker = null;
    this.playerBlockT = 0;
    this.stuckT = 0;
    this.hitT = 0;
    this.lampCode = -1;
    this.acc_dt = 0;
    this.wreck = false; // blown up: a burnt shell that only slides to a stop
    this.wreckT = 0;
    // bus
    this.route = null;
    this.ri = 0;
    this.laps = 0;
    this.dwell = 0;
    this.servedStop = -1; // the stop object last served on the current route step
    this.atStop = null;
    this.lastStop = null;
    this.hold = 0;
    this.fast = false; // the player is riding it: brisker driving, shorter dwells (see busroutes.js)
    this.pullOver = false; // a rider asked to get off between stops: brake to a halt where it is
    // police
    this.pursuit = false;
    this.siren = false;
    this.dyn = null;
    this._kill = false;
    this._playerBlock = false;
    this._softBlock = false; // braking for a pedestrian / NPC rider
    this.honkT = 0;
    // pursuit state (police only, see police.js)
    this.path = null;
    this.pathN = 0;
    this.pathI = 0;
    this.routeT = 0;
    this.losT = 0;
    this.los = false;
    this.leaving = false;
    this.leaveT = 0;
    this.blockT = 0;
    this.slowT = 0;
    this.progX = 0;
    this.progZ = 0;
    this.holdT = 0;
    this.stunT = 0;
    this.stuck = 0;
    this.revT = 0;
    this.role = 0;
    this.sx = 0; // search goal
    this.sz = 0;
    this._lbCode = -1;
    // knocked loose by the player (free sliding body, see VehicleSim._stepLoose)
    this.loose = false;
    this.lvx = 0;
    this.lvz = 0;
    this.lw = 0;
    this.looseT = 0;
    this.ryaw = null; // heading the stopped car turns to before rejoining (NaN = no lane nearby)
    // reactions to a speeding / wanted player
    this.reactT = 0;
    this.fleeT = 0;
    this.yieldT = 0;
  }
}

export class VehicleSim {
  constructor(world, net, signals) {
    this.world = world;
    this.net = net;
    this.signals = signals;
    this.graph = world.graph.road;
    const g = this.graph;
    this.lists = new Array(g.edges.length * 2).fill(null);
    this.activeLists = [];
    this.occ = new Array(g.nodes.length).fill(null); // junction reservations per node
    this.vehicles = [];
    this._pool = [];
    this._nextId = 1;
    this.frame = 0;
    this._manageT = 0;
    this._filled = false;
    this.camX = 0;
    this.camZ = 0;
    this.camFx = 0;
    this.camFz = 1;
    this._spot = { e: null, dir: 1, s: 0, lane: 0 };
    this._take = { kind: null, v: null, rec: null, d: 0 };
    this._lpos = { x: 0, y: 0, z: 0 };
    /** Set by police.js every frame: the player as a hazard drivers react to ({x, z, vx, vz, speed, wanted}) or null. */
    this.threat = null;

    // spawn candidates
    this.cityEdges = [];
    this.freewayEdges = [];
    for (const e of g.edges) {
      if (e.a === e.b || e.len < 25) continue;
      if (e.kind === 'motorway') {
        this.freewayEdges.push(e);
        continue;
      }
      if (e.kind === 'motorway_link' || (e.kind === 'service' && e.sub)) continue;
      this.cityEdges.push(e);
    }

    // dynamics grid (linked lists in typed arrays, rebuilt every frame)
    const b = world.bounds;
    this.gx0 = b.minX - 50;
    this.gz0 = b.minZ - 50;
    this.gcols = Math.ceil((b.maxX - b.minX + 100) / CELL);
    this.grows = Math.ceil((b.maxZ - b.minZ + 100) / CELL);
    this.gHead = new Int32Array(this.gcols * this.grows).fill(-1);
    this.gNext = new Int32Array(1024);
    this.gItems = [];

    this._buildMeshes();
  }

  // ---------------------------------------------------------------- rendering
  _buildMeshes() {
    this.group = new THREE.Group();
    this.group.name = 'traffic-vehicles';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = [];
    this.free = [];
    this.parkedCount = [0, 0, 0, 0, 0, 0];
    this.parked = [];
    this._parkedAt = null;
    this._repacked = TYPES.map(() => false);
    for (let t = 0; t < TYPES.length; t++) {
      const cap = DYN_CAP[t] + PARKED_CAP[t];
      const m = new THREE.InstancedMesh(typeGeometry(t), mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceMatrix.onUpload(() => {
        this._repacked[t] = false;
      });
      m.instanceMatrix.array.fill(0);
      m.setColorAt(0, _col.set(1, 1, 1));
      for (let i = 0; i < cap; i++) m.setColorAt(i, _col);
      m.count = DYN_CAP[t];
      m.frustumCulled = false;
      m.castShadow = true;
      this.meshes.push(m);
      this.group.add(m);
      const fr = [];
      for (let i = DYN_CAP[t] - 1; i >= 0; i--) fr.push(i);
      this.free.push(fr);
    }
    const nl = DYN_CAP.reduce((a, b) => a + b, 0);
    this.lampFree = [];
    for (let i = nl - 1; i >= 0; i--) this.lampFree.push(i);
    this.headMat = new THREE.MeshBasicMaterial({ color: 0xd8d8cc, toneMapped: false });
    this.heads = new THREE.InstancedMesh(lampGeometry(true), this.headMat, nl);
    this.tails = new THREE.InstancedMesh(lampGeometry(false), new THREE.MeshBasicMaterial({ toneMapped: false }), nl);
    for (const m of [this.heads, this.tails]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceMatrix.array.fill(0);
      m.frustumCulled = false;
      this.group.add(m);
    }
    for (let i = 0; i < nl; i++) this.tails.setColorAt(i, _col.set(0.3, 0.02, 0.02));
    this.lightbar = new THREE.InstancedMesh(lightbarGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true }), DYN_CAP[T_POLICE]);
    this.lightbar.instanceMatrix.array.fill(0);
    this.lightbar.frustumCulled = false;
    for (let i = 0; i < DYN_CAP[T_POLICE]; i++) this.lightbar.setColorAt(i, _col.setRGB(0.15, 0.15, 0.15));
    this.group.add(this.lightbar);
    this._night = -1;
  }

  /**
   * Add a static parked car. Returns its record { type, i, x, y, z, yaw, colour, circles } (the
   * caller attaches collision circles) or null when that type's parked buffer is full.
   */
  addParked(type, x, y, z, yaw, pitch, colour) {
    const room = PARKED_CAP[type];
    let P = this.parked[type];
    if (!P) P = this.parked[type] = { n: 0, mat: new Float32Array(room * 16), col: new Float32Array(room * 3), recs: [] };
    if (P.n >= room) return null;
    writeMatrix(P.mat, P.n * 16, x, y, z, yaw, pitch, 1, 1, 1);
    _col.set(colour);
    P.col[P.n * 3] = _col.r;
    P.col[P.n * 3 + 1] = _col.g;
    P.col[P.n * 3 + 2] = _col.b;
    const rec = { type, i: P.n, x, y, z, yaw, colour, circles: null };
    P.recs.push(rec);
    P.n++;
    this.parkedCount[type]++;
    this._parkedAt = null;
    return rec;
  }

  /** Remove a parked car (swap-remove) and switch off its collision circles. */
  removeParked(rec) {
    const P = this.parked[rec.type];
    if (!P || P.recs[rec.i] !== rec) return false;
    const last = P.n - 1;
    if (rec.i !== last) {
      P.mat.copyWithin(rec.i * 16, last * 16, last * 16 + 16);
      P.col.copyWithin(rec.i * 3, last * 3, last * 3 + 3);
      const moved = P.recs[last];
      P.recs[rec.i] = moved;
      moved.i = rec.i;
    }
    P.recs.pop();
    P.n--;
    this.parkedCount[rec.type]--;
    if (rec.circles) for (const c of rec.circles) c.top = -Infinity; // the collision grid has no removal
    rec.i = -1;
    this._parkedAt = null;
    return true;
  }

  /** Room left in a type's parked buffer. */
  parkedRoom(type) {
    return PARKED_CAP[type] - (this.parked[type]?.n || 0);
  }

  /** Parked record of `type` furthest from (x,z) (to make room), or null. */
  farthestParked(type, x, z) {
    const P = this.parked[type];
    let best = null, bd = -1;
    if (P) for (let i = 0; i < P.n; i++) {
      const r = P.recs[i];
      const d = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (d > bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  /**
   * Closest takeable vehicle within r of (x,z): a parked car, or a nearly stopped traffic car / cruiser
   * (never a bus). A GTPD cruiser can be taken from further off (copR) and while still rolling
   * (under COP_TAKE_V), since one chasing the player on foot seldom stops before it runs them down.
   * Returns a shared { kind: 'parked' | 'traffic', v, rec, d } or null.
   */
  nearestTakeable(x, z, r, copR = r) {
    const out = this._take;
    out.kind = null;
    let best = r;
    let bestK = 1; // distance as a share of the reach that applies to it
    const vs = this.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      const cop = v.type === T_POLICE;
      const vMax = cop ? COP_TAKE_V : 1.5;
      if (v.route || v.type === T_BUS || v.wreck || v.v > vMax || (v.loose && Math.hypot(v.lvx, v.lvz) > vMax)) continue;
      const reach = cop ? copR : r;
      const d = boxDist(x, z, v.x, v.z, v.yaw, v.hw, v.hz);
      if (d < reach && d / reach < bestK) {
        best = d;
        bestK = d / reach;
        out.kind = 'traffic';
        out.v = v;
        out.rec = null;
      }
    }
    for (let t = 0; t < this.parked.length; t++) {
      const P = this.parked[t];
      if (!P) continue;
      const T = TYPES[t];
      for (let i = 0; i < P.n; i++) {
        const rec = P.recs[i];
        if (Math.abs(rec.x - x) > r + 3 || Math.abs(rec.z - z) > r + 3) continue;
        const d = boxDist(x, z, rec.x, rec.z, rec.yaw, T.hw, T.hz);
        if (d < r && d / r < bestK) {
          best = d;
          bestK = d / r;
          out.kind = 'parked';
          out.rec = rec;
          out.v = null;
        }
      }
    }
    out.d = best;
    return out.kind ? out : null;
  }

  /**
   * Parked cars never move, so only the ones near the camera are kept in the instance buffers
   * (after the moving cars). Re-packed when the camera has travelled a little.
   */
  cullParked(cam, range = 420) {
    const at = this._parkedAt;
    if (at && Math.abs(at.x - cam.x) < 40 && Math.abs(at.z - cam.z) < 40) return;
    this._parkedAt = { x: cam.x, z: cam.z };
    const r2 = range * range;
    for (let t = 0; t < this.meshes.length; t++) {
      const P = this.parked[t];
      if (!P) continue;
      const m = this.meshes[t];
      const dst = m.instanceMatrix.array;
      const dcol = m.instanceColor.array;
      let k = DYN_CAP[t];
      for (let i = 0; i < P.n; i++) {
        const dx = P.mat[i * 16 + 12] - cam.x;
        const dz = P.mat[i * 16 + 14] - cam.z;
        if (dx * dx + dz * dz > r2) continue;
        for (let j = 0; j < 16; j++) dst[k * 16 + j] = P.mat[i * 16 + j];
        dcol[k * 3] = P.col[i * 3];
        dcol[k * 3 + 1] = P.col[i * 3 + 1];
        dcol[k * 3 + 2] = P.col[i * 3 + 2];
        k++;
      }
      m.count = k;
      this._repacked[t] = true;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }

  _writeVehicle(v) {
    const T = TYPES[v.type];
    const m = this.meshes[v.type];
    writeMatrix(m.instanceMatrix.array, v.slot * 16, v.x, v.y, v.z, v.yaw, v.pitch, 1, 1, 1);
    if (v.wreck) this.heads.instanceMatrix.array.fill(0, v.lamp * 16, v.lamp * 16 + 16);
    else writeMatrix(this.heads.instanceMatrix.array, v.lamp * 16, v.x, v.y, v.z, v.yaw, v.pitch, T.hw, T.lampY, T.hz);
    writeMatrix(this.tails.instanceMatrix.array, v.lamp * 16, v.x, v.y, v.z, v.yaw, v.pitch, T.hw, T.lampY, T.hz);
    if (v.type === T_POLICE) writeMatrix(this.lightbar.instanceMatrix.array, v.slot * 16, v.x, v.y, v.z, v.yaw, v.pitch, 1, 1, 1);
  }

  _hide(v) {
    this.meshes[v.type].instanceMatrix.array.fill(0, v.slot * 16, v.slot * 16 + 16);
    this.heads.instanceMatrix.array.fill(0, v.lamp * 16, v.lamp * 16 + 16);
    this.tails.instanceMatrix.array.fill(0, v.lamp * 16, v.lamp * 16 + 16);
    if (v.type === T_POLICE) this.lightbar.instanceMatrix.array.fill(0, v.slot * 16, v.slot * 16 + 16);
  }

  _uploadMatrices() {
    for (let t = 0; t < this.meshes.length; t++) {
      const a = this.meshes[t].instanceMatrix;
      a.clearUpdateRanges();
      // the moving cars every frame; the parked block after it too until a re-pack has reached the
      // GPU, or parked cars away from where the game started collide without being drawn
      a.addUpdateRange(0, (this._repacked[t] ? Math.max(DYN_CAP[t], this.meshes[t].count) : DYN_CAP[t]) * 16);
      a.needsUpdate = true;
    }
    this.heads.instanceMatrix.needsUpdate = true;
    this.tails.instanceMatrix.needsUpdate = true;
    this.lightbar.instanceMatrix.needsUpdate = true;
  }

  _updateLamps() {
    const night = this.world.sky?.night ?? 0;
    const nightChanged = Math.abs(night - this._night) > 0.05;
    if (nightChanged) {
      this._night = night;
      const k = night;
      this.headMat.color.setRGB(0.72 + 0.28 * k, 0.72 + 0.26 * k, 0.66 + 0.2 * k);
    }
    const blink = (this.world.time.elapsed * 2.2) % 1 < 0.5;
    let dirty = false;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const code = v.wreck ? 3 : v.hitT > 0 ? (blink ? 2 : 3) : v.acc < -1.2 || (v.v < 0.2 && v.cleared === false) ? 1 : 0;
      if (code === v.lampCode && !nightChanged) continue;
      v.lampCode = code;
      if (code === 2) _col.setRGB(1, 0.55, 0.05);
      else if (code === 1) _col.setRGB(1, 0.1, 0.06);
      else if (code === 3) _col.setRGB(0.25, 0.04, 0.02);
      else _col.setRGB(0.28 + 0.62 * night, 0.03 + 0.04 * night, 0.03 + 0.02 * night);
      this.tails.setColorAt(v.lamp, _col);
      dirty = true;
    }
    if (dirty) this.tails.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- lists / reservations
  _list(key) {
    let l = this.lists[key];
    if (!l) {
      l = this.lists[key] = [];
      l.key = key;
      l.inActive = false;
    }
    if (!l.inActive) {
      l.inActive = true;
      this.activeLists.push(l);
    }
    return l;
  }

  _insert(v, key) {
    const l = this._list(key);
    let i = l.length;
    l.push(v);
    while (i > 0 && l[i - 1].s > v.s) {
      l[i] = l[i - 1];
      l[i].li = i;
      i--;
    }
    l[i] = v;
    v.li = i;
    v.key = key;
  }

  _removeFromList(v) {
    const l = this.lists[v.key];
    if (!l) return;
    const i = l.indexOf(v);
    if (i >= 0) {
      l.splice(i, 1);
      for (let j = i; j < l.length; j++) l[j].li = j;
    }
    v.key = -1;
    v.li = -1;
  }

  _reserve(r, v, node) {
    r.node = node;
    r.inKey = v.key;
    r.outKey = v.ne ? v.ne.index * 2 + (v.ndir > 0 ? 1 : 0) : -1;
    r.lane = v.nlane;
    r.aIn = v.aIn;
    r.aOut = v.aOut;
    let o = this.occ[node];
    if (!o) o = this.occ[node] = [];
    o.push(r);
  }

  _release(r) {
    if (r.node < 0) return;
    const o = this.occ[r.node];
    const i = o.indexOf(r);
    if (i >= 0) {
      o[i] = o[o.length - 1];
      o.pop();
    }
    r.node = -1;
  }

  /** Take a vehicle off the lane system (despawn, pursuit). */
  detach(v) {
    this._removeFromList(v);
    this._release(v.res);
    this._release(v.held);
    v.cleared = false;
    v.inConn = false;
  }

  // ---------------------------------------------------------------- spawning
  /** Create a vehicle on edge e (direction dir) at s in lane `lane`. Returns the vehicle or null. */
  spawn(type, e, dir, s, lane, opts = {}) {
    const fr = this.free[type];
    if (!fr.length || !this.lampFree.length) return null;
    const v = this._pool.pop() || new Vehicle(0);
    v.id = this._nextId++;
    const T = TYPES[type];
    v.type = type;
    v.slot = fr.pop();
    v.lamp = this.lampFree.pop();
    v.hw = T.hw;
    v.hz = T.hz;
    v.h = T.h;
    v.active = true;
    v.route = opts.route || null;
    v.ri = opts.ri || 0;
    v.laps = 0;
    v.dwell = 0;
    v.servedStop = -1;
    v.atStop = null;
    v.lastStop = null;
    v.hold = 0;
    v.fast = false;
    v.pullOver = false;
    v.pursuit = false;
    v.siren = false;
    v.leaving = false;
    v.loose = false;
    v.looseT = 0;
    v.reactT = 0;
    v.fleeT = 0;
    v.yieldT = 0;
    v.stunT = 0;
    v.wreck = false;
    v.wreckT = 0;
    v._lbCode = -1;
    v.speedF = opts.speedF ?? 0.88 + Math.random() * 0.22;
    v.aggressive = opts.aggressive ?? Math.random() < 0.12;
    v.hitT = 0;
    v.stuckT = 0;
    v.playerBlockT = 0;
    v.lampCode = -1;
    v.latBump = 0;
    v.blocker = null;
    v.acc_dt = 0;
    v.v = opts.v ?? 0;
    v.acc = 0;
    const colour = opts.colour || (T.colors ? T.colors[(Math.random() * T.colors.length) | 0] : '#ffffff');
    v.colour = colour;
    this.meshes[type].setColorAt(v.slot, _col.set(colour));
    this.meshes[type].instanceColor.needsUpdate = true;
    v.dyn = this.world.dynamics.add({ kind: type === T_BUS ? 'bus' : type === T_POLICE ? 'police' : 'car', x: 0, z: 0, y: 0, yaw: 0, hx: T.hw, hz: T.hz, height: T.h, vx: 0, vz: 0, ref: v });
    this.vehicles.push(v);
    this.attach(v, e, dir, s, lane);
    return v;
  }

  /** Put a vehicle onto a lane (mid-edge, no connector). */
  attach(v, e, dir, s, lane) {
    v.e = e;
    v.dir = dir;
    v.s = s;
    v.lane = Math.min(lane, Math.max(0, this.net.lanes(e, dir) - 1));
    v.lat = this.net.laneOffset(e, v.lane);
    v.inConn = false;
    v.fw = e.kind.startsWith('motorway');
    this._insert(v, e.index * 2 + (dir > 0 ? 1 : 0));
    this._plan(v);
    this._pose(v, 0);
  }

  despawn(v) {
    this.detach(v);
    this._hide(v);
    this.world.dynamics.remove(v.dyn);
    v.dyn = null;
    v.active = false;
    this.free[v.type].push(v.slot);
    this.lampFree.push(v.lamp);
    const i = this.vehicles.indexOf(v);
    if (i >= 0) {
      this.vehicles[i] = this.vehicles[this.vehicles.length - 1];
      this.vehicles.pop();
    }
    this._pool.push(v);
  }

  inView(x, z) {
    const dx = x - this.camX, dz = z - this.camZ;
    const d = Math.hypot(dx, dz) || 1;
    return (dx * this.camFx + dz * this.camFz) / d > 0.5;
  }

  _laneFree(key, lane, s, room) {
    const l = this.lists[key];
    if (!l) return true;
    for (let i = 0; i < l.length; i++) {
      const o = l[i];
      if (o.lane === lane && Math.abs(o.s - s) < room + o.hz) return false;
    }
    return true;
  }

  /**
   * Random free lane position on the road network minD..maxD from the player (out of the camera view
   * unless allowView). Returns a shared {e, dir, s, lane} or null.
   */
  findRoadSpot(minD, maxD, allowView, fw = false) {
    const cand = fw ? this.freewayEdges : this.cityEdges;
    if (!cand.length) return null;
    const p = this.world.player.pos;
    const net = this.net;
    for (let attempt = 0; attempt < 30; attempt++) {
      const e = cand[(Math.random() * cand.length) | 0];
      const r = net.rank[e.index];
      const w = fw ? 1 : r === 0 ? 0.08 : r === 1 ? 0.3 : r === 2 ? 0.75 : 1;
      if (Math.random() > w) continue;
      const dir = e.oneway || Math.random() < 0.5 ? 1 : -1;
      const nl = net.lanes(e, dir);
      if (!nl) continue;
      const s0 = net.sStart(e, dir) + 5;
      const s1 = net.sEnd(e, dir) - 12;
      if (s1 - s0 < 3) continue;
      const s = s0 + Math.random() * (s1 - s0);
      net.lanePoint(e, dir, s, 0, _lp);
      const d = Math.hypot(_lp.x - p.x, _lp.z - p.z);
      if (d < minD || d > maxD) continue;
      if (!allowView && d < 340 && this.inView(_lp.x, _lp.z)) continue;
      const lane = (Math.random() * nl) | 0;
      if (!this._laneFree(e.index * 2 + (dir > 0 ? 1 : 0), lane, s, 16)) continue;
      const spot = this._spot;
      spot.e = e;
      spot.dir = dir;
      spot.s = s;
      spot.lane = lane;
      return spot;
    }
    return null;
  }

  _trySpawn(fw, minD, maxD, allowView) {
    const spot = this.findRoadSpot(minD, maxD, allowView, fw);
    if (!spot) return false;
    let type = 0;
    let u = Math.random();
    while (type < 3 && u > TYPE_MIX[type]) u -= TYPE_MIX[type++];
    return !!this.spawn(type, spot.e, spot.dir, spot.s, spot.lane, { v: this.net.speed[spot.e.index] * 0.6 });
  }

  _manage(dt) {
    const p = this.world.player.pos;
    const density = this.world.settings?.trafficDensity ?? 1;
    const cityTarget = Math.round(64 * density);
    // freeway quota only while the Connector is nearby
    let fwNear = false;
    for (let i = 0; i < this.freewayEdges.length; i += 3) {
      const e = this.freewayEdges[i];
      if (Math.abs(e.pts[0] - p.x) < 520 && Math.abs(e.pts[1] - p.z) < 520) {
        fwNear = true;
        break;
      }
    }
    const fwTarget = fwNear ? Math.round(26 * density) : 0;
    let city = 0;
    let fw = 0;
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.route || v.pursuit || v.type === T_POLICE) continue;
      const d2 = (v.x - p.x) ** 2 + (v.z - p.z) ** 2;
      const stuck = v.stuckT > 35 && d2 > 60 * 60 && !this.inView(v.x, v.z);
      if (d2 > 440 * 440 || stuck) {
        this.despawn(v);
        continue;
      }
      if (v.fw) fw++;
      else city++;
    }
    if (!this._filled) {
      this._filled = true;
      for (let k = 0; k < 300 && city < cityTarget; k++) if (this._trySpawn(false, 20, 340, true)) city++;
      for (let k = 0; k < 200 && fw < fwTarget; k++) if (this._trySpawn(true, 25, 450, true)) fw++;
      return;
    }
    for (let k = 0; k < 2 && city < cityTarget; k++) if (this._trySpawn(false, 130, 330, false)) city++;
    for (let k = 0; k < 2 && fw < fwTarget; k++) if (this._trySpawn(true, 170, 450, false)) fw++;
    void dt;
  }

  // ---------------------------------------------------------------- planning
  _plan(v) {
    const g = this.graph;
    const net = this.net;
    const e = v.e;
    const node = v.dir > 0 ? e.b : e.a;
    v.endNode = node;
    v.ne = null;
    v.deadEnd = false;
    v.cleared = false;
    v.sig = 0;
    v.stopT = 0;
    if (v.route) {
      const step = v.route.steps[(v.ri + 1) % v.route.steps.length];
      v.ne = step.edge;
      v.ndir = step.forward ? 1 : -1;
    } else {
      const n = g.nodes[node];
      const myRank = net.rank[e.index];
      let total = 0;
      let fallback = null;
      let fbDir = 1;
      // two passes: sum weights, then pick
      for (let pass = 0; pass < 2 && !v.ne; pass++) {
        let pick = pass === 1 ? Math.random() * total : 0;
        for (let k = 0; k < n.edges.length; k++) {
          const e2 = g.edges[n.edges[k]];
          if (e2 === e || e2.a === e2.b) continue;
          const d2 = e2.a === node ? 1 : -1;
          if (!net.allowed(e2, d2)) continue;
          let w = this._weight(v, e, e2, d2, myRank);
          if (w <= 0) {
            if (!fallback && !(e2.kind === 'service' && e2.sub)) {
              fallback = e2;
              fbDir = d2;
            }
            continue;
          }
          if (pass === 0) total += w;
          else {
            pick -= w;
            if (pick <= 0) {
              v.ne = e2;
              v.ndir = d2;
              break;
            }
          }
        }
        if (total <= 0) break;
      }
      if (!v.ne && fallback) {
        v.ne = fallback;
        v.ndir = fbDir;
      }
      if (!v.ne) {
        if (!e.oneway && g.nodes[node].edges.length > 0) {
          v.ne = e; // dead end: U-turn
          v.ndir = -v.dir;
        } else {
          v.deadEnd = true;
        }
      }
    }
    if (!v.ne) {
      v.wantLane = v.lane;
      return;
    }
    // turn geometry
    const sE = net.sEnd(e, v.dir);
    net.lanePoint(e, v.dir, sE, 0, _lp);
    const ne = v.ne;
    const nsS = net.sStart(ne, v.ndir);
    net.lanePoint(ne, v.ndir, nsS, 0, _lp2);
    const hIn = Math.atan2(_lp.tx, _lp.tz);
    const hOut = Math.atan2(_lp2.tx, _lp2.tz);
    let turn = hOut - hIn;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const uturn = ne === e;
    const absT = uturn ? Math.PI : Math.abs(turn);
    v.vTurn = absT < 0.3 ? 99 : absT < 0.75 ? 9.5 : absT < 1.4 ? 6.2 : absT < 2.4 ? 4.5 : 3;
    const nIn = net.lanes(e, v.dir) || 1;
    const nOut = net.lanes(ne, v.ndir) || 1;
    if (uturn || turn > 0.5) {
      v.wantLane = nIn - 1; // left turn from the inside lane
      v.nlane = nOut - 1;
    } else if (turn < -0.5) {
      v.wantLane = 0;
      v.nlane = 0;
    } else {
      v.wantLane = v.lane;
      v.nlane = Math.min(v.lane, nOut - 1);
      if (nOut > nIn && Math.random() < 0.5) v.nlane = Math.min(nOut - 1, v.lane + 1);
    }
    if (v.route && !uturn && turn <= 0.5) {
      v.wantLane = 0; // buses keep to the kerb
      v.nlane = 0;
    }
    // junction chord angles (with lane offsets) for conflict tests
    const nd = this.graph.nodes[node];
    net.lanePoint(e, v.dir, sE, net.laneOffset(e, v.wantLane), _lp);
    net.lanePoint(ne, v.ndir, nsS, net.laneOffset(ne, v.nlane), _lp2);
    v.aIn = Math.atan2(_lp.z - nd.z, _lp.x - nd.x);
    v.aOut = Math.atan2(_lp2.z - nd.z, _lp2.x - nd.x);
    const chord = Math.hypot(_lp2.x - _lp.x, _lp2.z - _lp.z);
    v.lc = Math.max(1, chord * (1 + 0.12 * absT) + (uturn ? 3 : 0));
  }

  _weight(v, e, e2, d2, myRank) {
    const k = e2.kind;
    let w;
    if (v.fw) w = k === 'motorway' ? 1 : k === 'motorway_link' ? 0.06 : 0;
    else if (k === 'motorway' || k === 'motorway_link') return 0;
    else if (k === 'service') w = e2.sub ? 0.004 : 0.05;
    else {
      const r = this.net.rank[e2.index];
      w = (0.4 + 0.25 * r) / (1 + 0.6 * Math.abs(r - myRank));
    }
    if (w <= 0) return 0;
    if (e2.name && e2.name === e.name) w *= 2.5;
    // prefer going straight, avoid hairpins
    const p = e.pts;
    const L = p.length;
    const inX = v.dir > 0 ? p[L - 2] - p[L - 4] : p[0] - p[2];
    const inZ = v.dir > 0 ? p[L - 1] - p[L - 3] : p[1] - p[3];
    const q = e2.pts;
    const M = q.length;
    const outX = d2 > 0 ? q[2] - q[0] : q[M - 4] - q[M - 2];
    const outZ = d2 > 0 ? q[3] - q[1] : q[M - 3] - q[M - 1];
    const c = (inX * outX + inZ * outZ) / (Math.hypot(inX, inZ) * Math.hypot(outX, outZ) || 1);
    if (c > 0.8) w *= 1.7;
    else if (c < -0.6) w *= 0.15;
    // dead-end spurs are dull
    const other = d2 > 0 ? e2.b : e2.a;
    if (this.graph.nodes[other].edges.length === 1) w *= 0.15;
    return w;
  }

  // ---------------------------------------------------------------- junction control
  _conflicts(r, v) {
    if (r.inKey === v.key) return false;
    const outKey = v.ne ? v.ne.index * 2 + (v.ndir > 0 ? 1 : 0) : -1;
    if (r.outKey === outKey) return r.lane === v.nlane;
    return chordsCross(r.aIn, r.aOut, v.aIn, v.aOut);
  }

  /** May v enter the junction at the end of its edge now? Registers a reservation on success. */
  _tryClear(v, gapLine) {
    const node = v.endNode;
    const n = this.graph.nodes[node];
    const signalised = this.signals.ctrlOfNode[node] >= 0;
    const st = this.signals.stateOfKey(v.key);
    if (st >= 0) {
      if (st === GREEN) v.sig = 0;
      else if (st === YELLOW) {
        if (v.sig === 0) {
          const need = (v.v * v.v) / (2 * B_COMF);
          v.sig = gapLine < need || (v.aggressive && gapLine < v.v * 2.4) ? SIG_GO : SIG_STOP;
        }
        if (v.sig !== SIG_GO) return false;
      } else if (v.sig !== SIG_GO) {
        // red: only a car that physically cannot stop any more keeps going
        if (gapLine > (v.v * v.v) / (2 * B_MAX)) return false;
        v.sig = SIG_GO;
      }
    } else if (n.stop && v.stopT < 1.2) return false;
    if (v.deadEnd || !v.ne) return true;
    const o = this.occ[node];
    if (o) for (let i = 0; i < o.length; i++) if (o[i].veh !== v && this._conflicts(o[i], v)) return false;
    // unsignalised: yield to bigger roads
    if (!signalised && n.edges.length >= 3) {
      const myRank = this.net.rank[v.e.index];
      for (let k = 0; k < n.edges.length; k++) {
        const e2 = this.graph.edges[n.edges[k]];
        if (e2 === v.e || this.net.rank[e2.index] <= myRank) continue;
        const d2 = e2.b === node ? 1 : -1;
        const l = this.lists[e2.index * 2 + (d2 > 0 ? 1 : 0)];
        if (!l || !l.length) continue;
        const u = l[l.length - 1];
        if (u.cleared || u.v < 1) continue;
        const dist = this.net.sEnd(e2, d2) - u.s;
        if (dist > 0 && dist / u.v < 4.5 && this._planConflict(u, v)) return false;
      }
    }
    // don't block the box: room on the exit lane
    const nl = this.lists[v.ne.index * 2 + (v.ndir > 0 ? 1 : 0)];
    const nsS = this.net.sStart(v.ne, v.ndir);
    let room = 1e9;
    if (nl) {
      for (let i = 0; i < nl.length; i++) {
        const u = nl[i];
        if (u.lane === v.nlane) {
          room = u.s - u.hz - nsS;
          break;
        }
      }
    }
    if (room < 1e8 && v.ne.len - nsS > 2 * v.hz + 2 && room < 2 * v.hz + 1.5) return false;
    this._reserve(v.res, v, node);
    return true;
  }

  _planConflict(u, v) {
    if (u.endNode !== v.endNode || !u.ne) return true;
    const uOut = u.ne.index * 2 + (u.ndir > 0 ? 1 : 0);
    const vOut = v.ne.index * 2 + (v.ndir > 0 ? 1 : 0);
    if (uOut === vOut) return true;
    return chordsCross(u.aIn, u.aOut, v.aIn, v.aOut);
  }

  // ---------------------------------------------------------------- dynamics grid
  _buildGrid() {
    const list = this.world.dynamics.list;
    const head = this.gHead;
    head.fill(-1);
    if (this.gNext.length < list.length) this.gNext = new Int32Array(list.length * 2);
    const items = this.gItems;
    items.length = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const cx = Math.floor((o.x - this.gx0) / CELL);
      const cz = Math.floor((o.z - this.gz0) / CELL);
      if (cx < 0 || cz < 0 || cx >= this.gcols || cz >= this.grows) continue;
      const c = cz * this.gcols + cx;
      const idx = items.length;
      items.push(o);
      this.gNext[idx] = head[c];
      head[c] = idx;
    }
  }

  /** Strongest braking demanded by anything in the path corridor (other than own-lane leaders). */
  _obstacles(v, accIn) {
    let acc = accIn;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const look = Math.min(38, 6 + v.hz + (v.v * v.v) / 6 + v.v * 0.7);
    const cx = v.x + fx * look * 0.5;
    const cz = v.z + fz * look * 0.5;
    const r = look * 0.5 + 3;
    const c0 = Math.max(0, Math.floor((cx - r - this.gx0) / CELL));
    const c1 = Math.min(this.gcols - 1, Math.floor((cx + r - this.gx0) / CELL));
    const r0 = Math.max(0, Math.floor((cz - r - this.gz0) / CELL));
    const r1 = Math.min(this.grows - 1, Math.floor((cz + r - this.gz0) / CELL));
    const items = this.gItems;
    let blocker = null;
    let bestAcc = acc;
    let playerBlock = false;
    let softBlock = false;
    for (let gz = r0; gz <= r1; gz++) {
      for (let gx = c0; gx <= c1; gx++) {
        for (let idx = this.gHead[gz * this.gcols + gx]; idx >= 0; idx = this.gNext[idx]) {
          const o = items[idx];
          if (o === v.dyn) continue;
          const dy = o.y - v.y;
          if (dy > 3 || dy < -3) continue;
          const dx = o.x - v.x, dz = o.z - v.z;
          const along = dx * fx + dz * fz;
          if (along <= 0 || along > look + 4) continue;
          const lat = Math.abs(-dx * fz + dz * fx);
          const u = o.ref && o.ref.isVeh ? o.ref : null;
          let latT, ext;
          if (u) {
            if (u.key === v.key && u.key >= 0) continue; // own lane list handles it
            if (u.blocker === v && v.id < u.id) continue; // break mutual waits
            const ofx = Math.sin(o.yaw), ofz = Math.cos(o.yaw);
            const c = fx * ofx + fz * ofz;
            if (c < -0.5) continue; // oncoming, own lane
            const sn = Math.sqrt(Math.max(0, 1 - c * c));
            const ac = Math.abs(c);
            if (ac > 0.85) latT = v.hw * 0.8 + o.hx * 0.6;
            else latT = v.hw + 0.3 + sn * o.hz + ac * o.hx;
            ext = ac * o.hz + sn * o.hx;
          } else {
            const rad = o.hx > o.hz ? o.hx : o.hz;
            // the ridden bus keeps to its lane and does not wait for people on the walk beside it
            latT = v.hw + (v.fast ? 0.15 : 0.55) + rad;
            ext = rad;
          }
          if (lat > latT) continue;
          const gap = along - v.hz - ext;
          let ov = o.vx * fx + o.vz * fz;
          if (ov < 0) ov = 0;
          const a = idm(v.v, 30, gap, v.v - ov, 1.2, HEADWAY * 0.8);
          if (a < bestAcc) {
            bestAcc = a;
            blocker = u;
            playerBlock = o.kind === 'player';
            softBlock = !u && !playerBlock;
          }
        }
      }
    }
    v.blocker = blocker;
    v._playerBlock = playerBlock;
    v._softBlock = softBlock && bestAcc < acc;
    if (bestAcc < acc) acc = bestAcc;
    return acc;
  }

  // ---------------------------------------------------------------- main loop
  update(dt) {
    this.frame++;
    const cam = this.world.camera;
    if (cam) {
      const m = cam.matrixWorld.elements;
      this.camX = m[12];
      this.camZ = m[14];
      const l = Math.hypot(m[8], m[10]) || 1;
      this.camFx = -m[8] / l;
      this.camFz = -m[10] / l;
    }
    this._buildGrid();
    const p = this.world.player.pos;
    const list = this.vehicles;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v.pursuit) continue;
      if (v.loose) {
        this._stepLoose(v, dt);
        continue;
      }
      const d2 = (v.x - p.x) ** 2 + (v.z - p.z) ** 2;
      v.acc_dt += dt;
      if (d2 > FAR2 && (this.frame + v.id) % 3 !== 0) continue;
      const sdt = Math.min(v.acc_dt, 0.12);
      v.acc_dt = 0;
      this._step(v, sdt, d2 < 200 * 200);
    }
    // despawns requested by _step (dead ends)
    for (let i = list.length - 1; i >= 0; i--) if (list[i]._kill) {
      list[i]._kill = false;
      this.despawn(list[i]);
    }
    this._sortLists();
    for (let i = 0; i < list.length; i++) this._writeVehicle(list[i]);
    this._uploadMatrices();
    this._updateLamps();
    this._manageT -= dt;
    if (this._manageT <= 0) {
      this._manageT = 0.25;
      this._manage(dt);
    }
  }

  _sortLists() {
    const al = this.activeLists;
    for (let k = al.length - 1; k >= 0; k--) {
      const l = al[k];
      if (!l.length) {
        l.inActive = false;
        al[k] = al[al.length - 1];
        al.pop();
        continue;
      }
      for (let i = 1; i < l.length; i++) {
        const v = l[i];
        let j = i - 1;
        while (j >= 0 && l[j].s > v.s) {
          l[j + 1] = l[j];
          j--;
        }
        l[j + 1] = v;
      }
      for (let i = 0; i < l.length; i++) l[i].li = i;
    }
  }

  _step(v, dt, near) {
    const net = this.net;
    const e = v.e;
    const dir = v.dir;
    const sS = net.sStart(e, dir);
    const sE = net.sEnd(e, dir);
    const list = this.lists[v.key];

    // desired speed
    let v0 = net.speed[e.index] * v.speedF;
    if (v.route) v0 = Math.min(v.fast ? v0 * 1.85 : v0, v.fast ? BUS_RIDE_V : BUS_V);
    if (near && !v.route && this.threat) this._react(v, dt);
    if (v.fleeT > 0) {
      v.fleeT -= dt;
      v0 *= 1.4; // floor it away from a wanted maniac
    }
    if (v.yieldT > 0) {
      // a cruiser with lights on is behind us: ease over to the kerb and crawl
      v.yieldT -= dt;
      v0 = Math.min(v0, 2.5);
      if (!v.inConn) v.latBump += (1.4 - v.latBump) * Math.min(1, dt * 2);
    }
    // pulled over for GTPD: over to the kerb while it brakes, and kept there
    if (v.pullOver === 'gtpd' && !v.inConn) v.latBump += (1.4 - v.latBump) * Math.min(1, dt * 2);
    if (v.inConn) v0 = Math.min(v0, v.vTurn);
    v0 = Math.min(v0, net.curveLimit(e, dir, v.s, 45, B_COMF));
    if (v.ne && v.vTurn < 99) v0 = Math.min(v0, Math.sqrt(v.vTurn * v.vTurn + 2 * B_COMF * Math.max(0, sE - v.s - v.hz)));
    if (v.hitT > 0) {
      v.hitT -= dt;
      v0 = 0.01;
    }
    let acc = (v.fast ? A_RIDE : A_MAX) * (1 - Math.pow(Math.min(v.v / Math.max(v0, 0.1), 2), 4));
    if (v.hitT > 0) acc = Math.min(acc, -B_MAX * 0.8);
    let sMax = 1e9; // hard limit on s (no overlap / no passing a stop line)

    // leader in the same lane on this edge
    let lead = null;
    for (let j = v.li + 1; j < list.length; j++) {
      if (list[j].lane === v.lane) {
        lead = list[j];
        break;
      }
    }
    if (lead) {
      const gap = lead.s - lead.hz - v.s - v.hz;
      acc = Math.min(acc, idm(v.v, v0, gap, v.v - lead.v, S0, v.aggressive ? 0.9 : HEADWAY));
      sMax = lead.s - lead.hz - v.hz - 0.4;
    } else if (v.ne) {
      const nl = this.lists[v.ne.index * 2 + (v.ndir > 0 ? 1 : 0)];
      if (nl) {
        for (let j = 0; j < nl.length; j++) {
          const u = nl[j];
          if (u.lane !== v.nlane || u === v) continue;
          const nsS = net.sStart(v.ne, v.ndir);
          const gap = sE - v.s + (u.s - (nsS - v.lc)) - u.hz - v.hz;
          acc = Math.min(acc, idm(v.v, v0, gap, v.v - u.v, S0, HEADWAY));
          break;
        }
      }
    }

    // junction / signal / stop sign at the end of the edge
    const gapLine = sE - 1 - (v.s + v.hz);
    // the player's bus gets transit signal priority at the light ahead
    if (v.fast && !v.cleared && gapLine < 45 && (!v.inConn || v.s >= sS)) this.signals.requestPriority(v.key);
    if (!v.inConn || v.s >= sS) {
      if (v.cleared && v.res.node >= 0) {
        // re-check the light while still before the line
        const st = this.signals.stateOfKey(v.key);
        if (st >= 0 && st !== GREEN && gapLine > 0) {
          if (st === YELLOW && v.sig === 0) {
            v.sig = gapLine < (v.v * v.v) / (2 * B_COMF) || (v.aggressive && gapLine < v.v * 2.4) ? SIG_GO : SIG_STOP;
          }
          if (st === RED && v.sig !== SIG_GO && gapLine > (v.v * v.v) / (2 * B_MAX)) v.sig = SIG_STOP;
          if (v.sig === SIG_STOP) {
            this._release(v.res);
            v.cleared = false;
          }
        }
      }
      if (!v.cleared && !v.deadEnd) {
        const n = this.graph.nodes[v.endNode];
        if (n.stop && v.v < 0.4 && gapLine < 4) v.stopT += dt;
        if (sE - v.s < Math.max(10, v.v * 3 + 8)) v.cleared = this._tryClear(v, gapLine);
        if (!v.cleared) {
          acc = Math.min(acc, idm(v.v, v0, gapLine + 0.6, v.v, 0.5, 0.6));
          sMax = Math.min(sMax, sE - 1 - v.hz + 0.3);
        }
      } else if (v.deadEnd) {
        acc = Math.min(acc, idm(v.v, v0, sE - v.s - v.hz, v.v, 0.5, 0.6));
      }
    }

    // bus stops
    if (v.route) acc = busStopAccel(v, acc, dt);

    // anything else in the way (player, pedestrians, cross traffic)
    if (near || v.inConn) acc = this._obstacles(v, acc);
    else v.blocker = null;
    // people on foot clear the lane ahead of the bus the player is riding
    if (v.fast && (v.v > 0.5 || v._softBlock)) {
      v.wayT = (v.wayT || 0) - dt;
      if (v.wayT <= 0) {
        v.wayT = 0.4;
        bus.emit('npc:way', { x: v.x, z: v.z, fx: Math.sin(v.yaw), fz: Math.cos(v.yaw), len: v.hz + 10 + v.v * 2.2, half: v.hw + 0.9 });
      }
    }
    // and it leans on the horn for anyone still in front of it (a startled walker would freeze
    // there, so the horn is only heard)
    if (v.fast && v._softBlock && v.v < 4) {
      v.honkT -= dt;
      if (v.honkT <= 0) {
        v.honkT = 3;
        bus.emit('sfx', { name: 'honk', x: v.x, z: v.z, volume: 0.7, rate: 0.55 });
      }
    }

    if (acc < -B_MAX) acc = -B_MAX;
    v.acc = acc;
    let nv = v.v + acc * dt;
    if (nv < 0) nv = 0;
    v.v = nv;
    let ns = v.s + nv * dt;
    if (ns > sMax) {
      ns = Math.max(v.s, sMax);
      if (v.v > 2) v.v *= 0.5;
    }
    v.s = ns;
    v.stuckT = v.v < 0.1 ? v.stuckT + dt : 0;

    // honk at a player standing in the road
    if (v._playerBlock && v.v < 0.5) {
      v.playerBlockT += dt;
      if (v.playerBlockT > 2.2) {
        v.playerBlockT = -4;
        bus.emit('sfx', { name: 'honk', x: v.x, z: v.z, volume: 0.8 });
      }
    } else if (v.playerBlockT > 0) v.playerBlockT = 0;

    // lane change toward the lane needed for the next turn
    const want = v.wantLane;
    if (want !== v.lane && !v.inConn && sE - v.s > 6 && (this.frame + v.id) % 8 === 0) {
      const tgt = v.lane + (want > v.lane ? 1 : -1);
      if (this._laneFree(v.key, tgt, v.s, v.hz + 5)) v.lane = tgt;
    }

    // hand over to the next edge
    if (v.inConn && v.s >= sS) {
      v.inConn = false;
    }
    if (v.held.node >= 0 && v.s >= sS + v.hz + 1) this._release(v.held);
    if (v.s >= sE) {
      if (v.deadEnd || !v.ne) {
        v._kill = true;
        return;
      }
      this._transition(v, v.s - sE);
    }
    this._pose(v, dt);
  }

  _transition(v, over) {
    const net = this.net;
    // connector start: current pose at the end of the old edge
    net.lanePoint(v.e, v.dir, net.sEnd(v.e, v.dir), v.lat, _lp);
    const ne = v.ne;
    const ndir = v.ndir;
    const nsS = net.sStart(ne, ndir);
    const lat3 = net.laneOffset(ne, v.nlane);
    net.lanePoint(ne, ndir, nsS, lat3, _lp2);
    const c = v.c;
    const chord = Math.hypot(_lp2.x - _lp.x, _lp2.z - _lp.z);
    const k = Math.max(chord * 0.42, ne === v.e ? 3.5 : 0.3);
    c[0] = _lp.x;
    c[1] = _lp.z;
    c[2] = _lp.x + _lp.tx * k;
    c[3] = _lp.z + _lp.tz * k;
    c[4] = _lp2.x - _lp2.tx * k;
    c[5] = _lp2.z - _lp2.tz * k;
    c[6] = _lp2.x;
    c[7] = _lp2.z;
    c[8] = _lp.y;
    c[9] = _lp2.y;
    v.cBridge = !!(v.e.bridge || ne.bridge);
    // approximate arc length
    let len = 0;
    let px = c[0], pz = c[1];
    for (let i = 1; i <= 6; i++) {
      bezier(c, i / 6, _lp);
      len += Math.hypot(_lp.x - px, _lp.z - pz);
      px = _lp.x;
      pz = _lp.z;
    }
    v.clen = Math.max(0.3, len);
    // swap reservations: the one we hold now covers the junction we are inside
    this._release(v.held);
    const r = v.held;
    v.held = v.res;
    v.res = r;
    this._removeFromList(v);
    if (v.route) {
      v.ri = (v.ri + 1) % v.route.steps.length;
      v.servedStop = -1;
      if (v.ri === 0) v.laps++;
    }
    v.e = ne;
    v.dir = ndir;
    v.lane = v.nlane;
    v.lat = lat3;
    v.cs0 = nsS - v.clen;
    v.s = v.cs0 + over;
    v.inConn = v.s < nsS;
    v.fw = ne.kind.startsWith('motorway');
    this._insert(v, ne.index * 2 + (ndir > 0 ? 1 : 0));
    this._plan(v);
  }

  _pose(v, dt) {
    const net = this.net;
    const terrain = this.world.terrain;
    let x, z, y, tx, tz, slope;
    if (v.inConn) {
      const t = Math.min(1, Math.max(0, (v.s - v.cs0) / v.clen));
      bezier(v.c, t, _lp);
      x = _lp.x;
      z = _lp.z;
      tx = _lp.tx;
      tz = _lp.tz;
      if (v.cBridge) {
        y = v.c[8] + (v.c[9] - v.c[8]) * t;
        slope = (v.c[9] - v.c[8]) / v.clen;
      } else {
        y = terrain.heightAt(x, z) + 0.1;
        slope = (terrain.heightAt(x + tx * 1.5, z + tz * 1.5) - terrain.heightAt(x - tx * 1.5, z - tz * 1.5)) / 3;
      }
    } else {
      // smooth lane changes and bump shoves
      const target = net.laneOffset(v.e, v.lane);
      const dl = target - v.lat;
      const step = 1.4 * dt;
      v.lat += dl > step ? step : dl < -step ? -step : dl;
      net.lanePoint(v.e, v.dir, v.s, v.lat + v.latBump, _lp);
      x = _lp.x;
      z = _lp.z;
      tx = _lp.tx;
      tz = _lp.tz;
      if (v.e.bridge) {
        y = _lp.y + 0.02;
        slope = (net.heightAt(v.e, v.dir, v.s + 2) - net.heightAt(v.e, v.dir, v.s - 2)) / 4;
      } else {
        y = terrain.heightAt(x, z) + 0.1;
        slope = (terrain.heightAt(x + tx * 1.5, z + tz * 1.5) - terrain.heightAt(x - tx * 1.5, z - tz * 1.5)) / 3;
      }
    }
    if (v.latBump !== 0) {
      v.latBump *= Math.max(0, 1 - dt * 0.6);
      if (Math.abs(v.latBump) < 0.01) v.latBump = 0;
    }
    v.x = x;
    v.z = z;
    v.y = y;
    v.yaw = Math.atan2(tx, tz);
    const pitch = Math.atan(slope);
    v.pitch += (pitch - v.pitch) * Math.min(1, dt * 8 + (dt === 0 ? 1 : 0));
    const d = v.dyn;
    d.x = x;
    d.z = z;
    d.y = y;
    d.yaw = v.yaw;
    d.vx = tx * v.v;
    d.vz = tz * v.v;
  }

  /**
   * Struck by the player or a cruiser. (jx, jz) is the velocity change in m/s, `spin` the yaw-rate
   * change in rad/s. Small knocks nudge the car within its lane; big ones knock it loose.
   */
  onHit(v, jx = 0, jz = 0, spin = 0) {
    if (v.hitT <= 0 && !v.wreck) bus.emit('sfx', { name: 'honk', x: v.x, z: v.z, volume: 1 });
    v.hitT = 3;
    if (v.pursuit) return;
    if (v.route && !v.loose) {
      // a 12 t bus shrugs it off and stays on its route (knocked loose it would lose its loop)
      const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw);
      v.latBump = Math.max(-0.8, Math.min(0.8, v.latBump + (jx * rx + jz * rz) * 0.12));
      return;
    }
    if (v.loose) {
      v.lvx += jx;
      v.lvz += jz;
      v.lw += spin;
      v.looseT = 0;
      v.ryaw = null;
      return;
    }
    if (Math.hypot(jx, jz) < 2.2 && Math.abs(spin) < 0.6) {
      const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw); // right of the car
      v.latBump = Math.max(-1.6, Math.min(1.6, v.latBump + (jx * rx + jz * rz) * 0.45));
      return;
    }
    this.detach(v);
    v.loose = true;
    v.looseT = 0;
    v.ryaw = null;
    v.lvx = Math.sin(v.yaw) * v.v + jx;
    v.lvz = Math.cos(v.yaw) * v.v + jz;
    v.lw = spin;
    v.v = 0;
    v.acc = 0;
    v.latBump = 0;
  }

  /**
   * Blown up (a missile): thrown off its lane by (jx, jz) m/s spinning at `spin` rad/s, burnt black, lights
   * out. It slides to a stop as a loose body, stays in the way for WRECK_T s and is then cleared away.
   */
  wreck(v, jx, jz, spin) {
    this.detach(v);
    v.pursuit = false;
    v.siren = false;
    v.leaving = false;
    v.loose = true;
    v.looseT = 0;
    v.ryaw = null;
    v.lvx = Math.sin(v.yaw) * v.v * 0.5 + jx;
    v.lvz = Math.cos(v.yaw) * v.v * 0.5 + jz;
    v.lw = spin;
    v.v = 0;
    v.acc = 0;
    v.latBump = 0;
    v.hitT = 0;
    v.wreck = true;
    v.wreckT = 0;
    const m = this.meshes[v.type];
    m.setColorAt(v.slot, _col.setRGB(0.045, 0.043, 0.04));
    m.instanceColor.needsUpdate = true;
  }

  /** Free sliding body: friction, spin damping, walls; once settled, rejoin a lane or wait to be removed. */
  _stepLoose(v, dt) {
    const sp = Math.hypot(v.lvx, v.lvz);
    if (sp > 1e-3) {
      const k = Math.max(0, sp - LOOSE_FRICTION * dt) / sp;
      v.lvx *= k;
      v.lvz *= k;
    }
    v.lw *= Math.exp(-2.2 * dt);
    if (Math.abs(v.lw) < 0.02) v.lw = 0;
    const pos = this._lpos;
    pos.x = v.x + v.lvx * dt;
    pos.z = v.z + v.lvz * dt;
    pos.y = v.y;
    const col = this.world.collision;
    const hit = col.resolveCircle(pos, v.hw + 0.25, v.h, 0.6, true);
    if (hit.hit) {
      const vn = v.lvx * hit.nx + v.lvz * hit.nz;
      if (vn < 0) {
        v.lvx -= 1.4 * vn * hit.nx; // bounce off walls / poles with a little restitution
        v.lvz -= 1.4 * vn * hit.nz;
        if (-vn > 4) bus.emit('sfx', { name: 'crashMetal', x: v.x, z: v.z, volume: Math.min(1, -vn / 14) });
      }
    }
    v.x = pos.x;
    v.z = pos.z;
    v.y = col.groundAt(v.x, v.z, v.y + 1.2, 1.2) + 0.05;
    v.yaw += v.lw * dt;
    v.pitch *= Math.max(0, 1 - dt * 4);
    if (!v.wreck) v.hitT = Math.max(v.hitT, 1); // hazards stay on
    const d = v.dyn;
    d.x = v.x;
    d.z = v.z;
    d.y = v.y;
    d.yaw = v.yaw;
    d.vx = v.lvx;
    d.vz = v.lvz;
    if (v.wreck) {
      // nobody drives it back onto a lane
      v.wreckT += dt;
      const pp = this.world.player.pos;
      if (v.wreckT > WRECK_MAX || (v.wreckT > WRECK_T && Math.hypot(v.x - pp.x, v.z - pp.z) > 40 && !this.inView(v.x, v.z))) v._kill = true;
      return;
    }
    if (sp > 0.4 || Math.abs(v.lw) > 0.1) {
      v.looseT = 0;
      return;
    }
    v.looseT += dt;
    if (v.looseT > 2.5) {
      if ((this.frame + v.id) % 10 === 0 && this._rejoin(v)) return;
      // the shaken driver straightens up toward the nearest lane before rejoining
      if (v.ryaw === null && (this.frame + v.id) % 10 === 5) {
        const near = this.graph.nearestEdge(v.x, v.z, 12);
        if (near && !near.edge.bridge) {
          this.graph.pointAt(near.edge, near.d, _ep);
          const h = Math.atan2(_ep.dx, _ep.dz);
          const e1 = Math.atan2(Math.sin(h - v.yaw), Math.cos(h - v.yaw));
          const alt = Math.atan2(Math.sin(h + Math.PI - v.yaw), Math.cos(h + Math.PI - v.yaw));
          v.ryaw = v.yaw + (Math.abs(e1) < Math.abs(alt) || near.edge.oneway ? e1 : alt);
        } else v.ryaw = NaN;
      }
      const err = v.ryaw === null ? 0 : v.ryaw - v.yaw; // NaN: no road nearby
      if (Math.abs(err) > 0.05 && v.looseT < 12) {
        const step = Math.sign(err) * Math.min(Math.abs(err), 0.5 * dt);
        v.yaw += step;
        // creep forward while turning, like a slow three-point shuffle
        v.x += Math.sin(v.yaw) * 0.8 * dt;
        v.z += Math.cos(v.yaw) * 0.8 * dt;
      }
    }
    const p = this.world.player.pos;
    if (v.looseT > 12 && Math.hypot(v.x - p.x, v.z - p.z) > 40 && !this.inView(v.x, v.z)) v._kill = true;
  }

  /** Put a settled loose car back on the closest lane it roughly faces; it eases sideways into the lane. */
  _rejoin(v) {
    const g = this.graph;
    const near = g.nearestEdge(v.x, v.z, 12);
    if (!near) return false;
    const e = near.edge;
    if (e.a === e.b || e.kind.startsWith('motorway') || e.bridge) return false;
    g.pointAt(e, near.d, _ep);
    const c = Math.sin(v.yaw) * _ep.dx + Math.cos(v.yaw) * _ep.dz;
    if (Math.abs(c) < 0.75) return false;
    const dir = c > 0 ? 1 : -1;
    if (!this.net.allowed(e, dir) || !this.net.lanes(e, dir)) return false;
    const s = dir > 0 ? near.d : e.len - near.d;
    if (s < this.net.sStart(e, dir) + 2 || s > this.net.sEnd(e, dir) - 6) return false;
    if (!this._laneFree(e.index * 2 + (dir > 0 ? 1 : 0), 0, s, v.hz + 3)) return false;
    const x0 = v.x, z0 = v.z;
    v.loose = false;
    v.v = 0;
    this.attach(v, e, dir, s, 0);
    // stay where it stopped: the lateral gap becomes a bump that decays back into the lane
    const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw);
    v.latBump = Math.max(-3, Math.min(3, (x0 - v.x) * rx + (z0 - v.z) * rz));
    this._pose(v, 0);
    return true;
  }

  /** Swerve away from (and honk at) a player bearing down on this car; flee a wanted one. */
  _react(v, dt) {
    if (v.reactT > 0) {
      v.reactT -= dt;
      return;
    }
    const t = this.threat;
    const dx = v.x - t.x, dz = v.z - t.z;
    if (dx > 40 || dx < -40 || dz > 40 || dz < -40) return;
    const d = Math.hypot(dx, dz) || 1;
    if (t.wanted >= 2 && d < 30 && v.fleeT <= 0 && Math.random() < 0.02) {
      v.fleeT = 6;
      v.aggressive = true;
    }
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const closing = ((t.vx - fx * v.v) * dx + (t.vz - fz * v.v) * dz) / d;
    if (closing < 7 || d / closing > 2.2) return;
    // the player's line passes close to us: dodge to the far side of it and lean on the horn
    const ux = t.vx / t.speed, uz = t.vz / t.speed;
    const miss = ux * dz - uz * dx; // signed distance of this car from the player's line
    if (Math.abs(miss) > v.hw + 3) return;
    const away = miss >= 0 ? 1 : -1;
    const rx = -fz, rz = fx;
    const side = (rx * -uz + rz * ux) * away; // component of "away from the line" on our right vector
    v.latBump = Math.max(-1.8, Math.min(1.8, v.latBump + (side >= 0 ? 1.3 : -1.3)));
    v.reactT = 3;
    bus.emit('sfx', { name: 'honk', x: v.x, z: v.z, volume: 0.9 });
  }

  // ---------------------------------------------------------------- Stinger buses
  /** Build bus loops and put buses on them; see busroutes.js. Returns the route objects. */
  addBusRoutes(defs) {
    return buildBusRoutes(this, defs);
  }

  /** One more bus on `route` (replacing a stolen one), out of sight of (px, pz). Vehicle or null. */
  addRouteBus(route, px, pz) {
    return spawnRouteBus(this, route, px, pz);
  }
}

/** Distance from (x,z) to a box (centre cx,cz, heading yaw, half sizes hw,hz); 0 inside. */
export function boxDist(x, z, cx, cz, yaw, hw, hz) {
  const dx = x - cx, dz = z - cz;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = Math.abs(dx * c - dz * s) - hw;
  const lz = Math.abs(dx * s + dz * c) - hz;
  return Math.hypot(Math.max(0, lx), Math.max(0, lz));
}

/** IDM acceleration toward a leader at `gap` (bumper to bumper) closing at dv. */
export function idm(v, v0, gap, dv, s0, T) {
  const sStar = s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(A_MAX * B_COMF)));
  const g = gap > 0.05 ? gap : 0.05;
  const r = sStar / g;
  const free = v0 > 0.1 ? v / v0 : 1;
  return A_MAX * (1 - free * free * free * free - r * r);
}

/** Cubic Bezier through c[0..7] at t; writes x, z and unit tangent tx, tz. */
function bezier(c, t, out) {
  const u = 1 - t;
  const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
  out.x = b0 * c[0] + b1 * c[2] + b2 * c[4] + b3 * c[6];
  out.z = b0 * c[1] + b1 * c[3] + b2 * c[5] + b3 * c[7];
  const d0 = 3 * u * u, d1 = 6 * u * t, d2 = 3 * t * t;
  let tx = d0 * (c[2] - c[0]) + d1 * (c[4] - c[2]) + d2 * (c[6] - c[4]);
  let tz = d0 * (c[3] - c[1]) + d1 * (c[5] - c[3]) + d2 * (c[7] - c[5]);
  const l = Math.hypot(tx, tz);
  if (l > 1e-6) {
    tx /= l;
    tz /= l;
  } else {
    tx = c[6] - c[0];
    tz = c[7] - c[1];
    const l2 = Math.hypot(tx, tz) || 1;
    tx /= l2;
    tz /= l2;
  }
  out.tx = tx;
  out.tz = tz;
  return out;
}

/** Column-major matrix: translate(x,y,z) · rotY(yaw) · rotX(-pitch) · scale(sx,sy,sz), written at a[o]. */
export function writeMatrix(a, o, x, y, z, yaw, pitch, sx, sy, sz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = -Math.sin(pitch);
  a[o] = c * sx;
  a[o + 1] = 0;
  a[o + 2] = -s * sx;
  a[o + 3] = 0;
  a[o + 4] = s * sp * sy;
  a[o + 5] = cp * sy;
  a[o + 6] = c * sp * sy;
  a[o + 7] = 0;
  a[o + 8] = s * cp * sz;
  a[o + 9] = -sp * sz;
  a[o + 10] = c * cp * sz;
  a[o + 11] = 0;
  a[o + 12] = x;
  a[o + 13] = y;
  a[o + 14] = z;
  a[o + 15] = 1;
}
