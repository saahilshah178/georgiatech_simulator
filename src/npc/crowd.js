import * as THREE from 'three';
import { bus } from '../core/events.js';
import { makeRng, angleDiff } from '../core/math.js';
import * as M from './models.js';
import { RIG } from './models.js';
import { buildPlaces, buildLawns, sampleLawn } from './places.js';
import {
  newFrame, rootFrame, child, put, P, POSE_SIZE,
  poseWalk, poseIdle, poseChat, poseBench, poseLounge, poseScooter, poseBike, poseBoard,
  poseTumble, poseDown, poseGetUp, poseFist, poseFlinch,
} from './rig.js';

// The campus crowd: pedestrians and riders that live on the pedestrian graph near the player,
// drawn with a handful of InstancedMeshes posed on the CPU.

export const TYPE = { WALK: 0, SCOOTER: 1, BIKE: 2, BOARD: 3, LOUNGE: 4 };
const DYN_KIND = ['ped', 'scooter', 'bike', 'ped', 'ped'];
const HIT_KIND = ['ped', 'scooter', 'bike', 'skateboard', 'ped'];
const S = { WALK: 0, WAIT: 1, STOP: 2, CHAT: 3, SIT_GO: 4, SIT: 5, LOUNGE: 6, FLINCH: 7, TUMBLE: 8, DOWN: 9, GETUP: 10, FIST: 11 };

const CAP = 420; // pool size (max simultaneously active figures)
const BASE_COUNT = 140;
const SPAWN_MIN = 45, SPAWN_MAX = 230, DESPAWN = 270;
const NEAR_LOD = 70; // full-rate simulation inside this radius
const DYN_RADIUS = 45, DYN_MAX = 40;
const GRID_CELL = 3, GRID_SIZE = 2048;
const RIDE_MODES = new Set(['scooter', 'bike', 'wreck', 'car']);
const FOOT_KNOCK = 7; // m/s: on foot you only knock people over at a full sprint

// palettes (sRGB hex); repeats weight the pick
const SKIN = ['#f3d3b8', '#ecc19c', '#e0ac83', '#cf9668', '#b67a4f', '#9a6440', '#7a4a2c', '#5e3a22', '#f0c8a8', '#c68863'];
const HAIR = ['#1d1915', '#1d1915', '#2a1d14', '#3b2a1e', '#3b2a1e', '#5a3d24', '#7b5532', '#b58a50', '#d4b27a', '#7a3b1f', '#8d8d8d'];
const SHIRTS = [
  '#b3a369', '#b3a369', '#b3a369', '#eaaa00', '#eaaa00', '#003057', '#003057', '#003057', '#003057',
  '#f4f4f0', '#f4f4f0', '#f4f4f0', '#8a8f96', '#24272c', '#24272c', '#a83232', '#2a8a8a', '#8fb7d9',
  '#4c7a3f', '#6b2a3a', '#d98aa8', '#e0773a', '#6a5acd', '#c9c2b0', '#355c7d',
];
const PANTS = ['#3a4f73', '#3a4f73', '#2d3b57', '#25272b', '#25272b', '#b9a57a', '#6a6d72', '#6f8fb5', '#4a4036', '#003057', '#1f2a20'];
const SHOES = ['#f2f2f2', '#f2f2f2', '#f2f2f2', '#222222', '#222222', '#7a7a7a', '#b03030', '#2a4a8a', '#c9a45c'];
const PACKS = ['#003057', '#003057', '#1c1c1c', '#1c1c1c', '#5a5f66', '#b3a369', '#8a2a2a', '#2f5d3a', '#2a6f8a', '#c46a1e'];
const SCOOTERS = ['#2b2b2b', '#e9e9e9', '#3aa655', '#e2672a', '#1d6fd1', '#2b2b2b'];
const BIKES = ['#003057', '#b3a369', '#c0392b', '#2c3e50', '#16a085', '#ecf0f1', '#1a1a1a', '#8e44ad'];
const BOARDS = ['#c49a6c', '#333333', '#b3a369', '#a83232'];

// colour slots in Npc.col (3 floats each, linear)
const C_SKIN = 0, C_HAIR = 3, C_SHIRT = 6, C_PANTS = 9, C_SHOES = 12, C_PACK = 15, C_STRAP = 18, C_CAP = 21, C_BRIM = 24, C_VEH = 27, C_VEHB = 30;

const _c = new THREE.Color();
function setCol(arr, o, hex) {
  _c.set(hex);
  arr[o] = _c.r;
  arr[o + 1] = _c.g;
  arr[o + 2] = _c.b;
}

class Npc {
  constructor(id) {
    this.id = id;
    this.col = new Float32Array(33);
    this.pose = new Float32Array(POSE_SIZE);
    this.dyn = null;
    this.dynOn = false;
    this.reset();
  }
  reset() {
    this.type = TYPE.WALK;
    this.state = S.WALK;
    this.t = 0; // time in state
    this.dur = 0; // state duration
    this.edge = null;
    this.d = 0;
    this.dir = 1;
    this.pending = -1; // next edge while waiting at a kerb
    this.waitT = 0;
    this.patience = 20;
    this.vPref = 1.5;
    this.speed = 0;
    this.hurry = 1;
    this.hurryT = 0;
    this.lat = 0;
    this.latBase = 0.6;
    this.latK = 1;
    this.avoid = 0;
    this.vcap = 99;
    this.x = 0; this.y = 0; this.z = 0;
    this.bx = 0; this.by = 0; this.bz = 0; // base point (path point or lounge spot)
    this.vx = 0; this.vz = 0;
    this.py = 0; // smoothed path yaw
    this.yaw = 0; // body yaw
    this.faceYaw = null; // yaw override while stopped
    this.ox = 0; this.oz = 0; this.ovx = 0; this.ovz = 0; this.oy = 0; this.oyv = 0;
    this.otx = 0; this.otz = 0; // offset target (walking to a bench)
    this.phase = Math.random() * 6.28;
    this.scale = 1;
    this.hasPack = false;
    this.cap = false;
    this.phone = false;
    this.phoneStop = false;
    this.look = false;
    this.loungeKind = 0;
    this.partner = null;
    this.bench = -1;
    this.group = null; // lawn / tour group this NPC belongs to (managed outside the normal spawner)
    this.guide = false;
    this.leader = null; // tour guide being followed
    this.slot = 0;
    this.lines = null; // own speech lines
    this.thinkT = 1 + Math.random() * 3;
    this.speakCd = 4 + Math.random() * 8;
    this.saidWreck = false;
    this.saidSwing = false;
    this.flinchCd = 0;
    this.bellCd = 0;
    this.push = 0;
    this.lean = 0;
    this.vehFree = false;
    this.vehX = 0; this.vehY = 0; this.vehZ = 0; this.vehYaw = 0; this.vehRoll = 0;
    this.acc = 0;
    this.dist2 = 0;
    this.visible = false;
    this.headY = 1.95;
    this.gone = false;
    this.downCount = 0;
    this.gc = 0; // ground height correction
  }
}

export class Crowd {
  constructor(world, lines) {
    this.world = world;
    this.g = world.graph.ped;
    this.rng = makeRng(0x6a7e5);
    this.lines = lines;
    this.places = buildPlaces(world);
    this.lawns = buildLawns(world);
    const tt = world.data.buildings.find((b) => b.name === 'Tech Tower');
    this.tour = { x: tt ? tt.x : 166, z: tt ? tt.z + 25 : 393, r: 80, members: [], populated: false };
    this.pool = [];
    for (let i = 0; i < CAP; i++) this.pool.push(new Npc(i));
    this.free = this.pool.slice().reverse();
    this.active = [];
    this.time = 0;
    this.frame = 0;
    this.rush = 1;
    this.rushBias = false;
    this.bubbles = null; // set by index.js
    this.stats = { active: 0, drawn: 0, dyn: 0, ms: 0 };

    // spawn candidates (edges near the player, cumulative weights)
    const n = this.places.n;
    this.candE = new Int32Array(n);
    this.candP = new Float32Array(n);
    this.candR = new Float32Array(n);
    this.candN = 0;
    this.candX = Infinity;
    this.candZ = Infinity;
    this.candT = 0;
    this.lastPX = null;
    this.lastPZ = null;

    // neighbour grid (linked lists in typed arrays)
    this.gHead = new Int32Array(GRID_SIZE);
    this.gNext = new Int32Array(CAP);

    // benches
    this.benches = world.data.props.filter((p) => p.kind === 'bench').map((b) => ({ x: b.x, z: b.z, y: world.collision.groundAt(b.x, b.z), busy: false }));

    this._p = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };
    this._pt = new Float32Array(POSE_SIZE);
    this._F = Array.from({ length: 12 }, newFrame);
    this._frustum = new THREE.Frustum();
    this._m4 = new THREE.Matrix4();
    this._sphere = new THREE.Sphere();
    this._buildMeshes(world.scene);

    this._onBump = this._onBump.bind(this);
    bus.on('player:bump', this._onBump);
  }

  // ── meshes ─────────────────────────────────────────────────────────────────────────────────
  _buildMeshes(scene) {
    const mat = M.createCrowdMaterial();
    const geos = M.personGeometries();
    const mk = (geo, cap, opts = {}) => {
      const m = new THREE.InstancedMesh(geo, opts.material || mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (!opts.material) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        const cb = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        cb.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aColorB', cb);
      }
      m.count = 0;
      m.frustumCulled = false;
      m.receiveShadow = !opts.material;
      m.castShadow = false;
      m.matrixAutoUpdate = false;
      m.name = 'npc-' + (opts.name || '');
      scene.add(m);
      return m;
    };
    this.meshes = {
      torso: mk(geos.torso, CAP, { name: 'torso' }),
      head: mk(geos.head, CAP, { name: 'head' }),
      cap: mk(geos.cap, CAP, { name: 'cap' }),
      pack: mk(geos.pack, CAP, { name: 'pack' }),
      arm: mk(geos.arm, CAP * 2, { name: 'arm' }),
      thigh: mk(geos.thigh, CAP * 2, { name: 'thigh' }),
      shin: mk(geos.shin, CAP * 2, { name: 'shin' }),
      scooter: mk(M.scooterGeometry(), 80, { name: 'scooter' }),
      bike: mk(M.bikeGeometry(), 80, { name: 'bike' }),
      board: mk(M.boardGeometry(), 16, { name: 'board' }),
    };
    const blobMat = new THREE.MeshBasicMaterial({
      map: M.blobTexture(), transparent: true, depthWrite: false, opacity: 0.55, color: 0x000000,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.meshes.blob = mk(M.blobGeometry(), CAP, { material: blobMat, name: 'blob' });
    this.meshes.blob.renderOrder = 1;
    this.meshList = Object.values(this.meshes);
  }

  // ── spawning ───────────────────────────────────────────────────────────────────────────────
  _rebuildCandidates(px, pz, night) {
    const t = this.places;
    let cp = 0, cr = 0, n = 0;
    const rush = this.rushBias;
    t.forEachNear(px, pz, SPAWN_MAX + 15, (i) => {
      if (t.crossing[i]) return;
      const wp = rush ? t.rush[i] : t.day[i] * (1 - night) + t.night[i] * night;
      const wr = t.wRide[i] * Math.min(this.g.edges[i].len, 120) * (0.08 + t.core[i]) * (1 - night * 0.6);
      if (wp <= 0 && wr <= 0) return;
      cp += wp;
      cr += wr;
      this.candE[n] = i;
      this.candP[n] = cp;
      this.candR[n] = cr;
      n++;
    });
    this.candN = n;
    this.candX = px;
    this.candZ = pz;
  }

  _pick(cum) {
    const n = this.candN;
    if (!n || cum[n - 1] <= 0) return -1;
    const r = this.rng() * cum[n - 1];
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < r) lo = mid + 1; else hi = mid;
    }
    return this.candE[lo];
  }

  _inView(x, y, z, r) {
    this._sphere.center.set(x, y, z);
    this._sphere.radius = r;
    return this._frustum.intersectsSphere(this._sphere);
  }

  _alloc() {
    const npc = this.free.pop();
    if (!npc) return null;
    npc.reset();
    this.active.push(npc);
    return npc;
  }

  _dress(npc) {
    const r = this.rng, c = npc.col;
    setCol(c, C_SKIN, r.pick(SKIN));
    setCol(c, C_HAIR, r() < 0.05 ? '#8a6a55' : r.pick(HAIR));
    setCol(c, C_SHIRT, r.pick(SHIRTS));
    setCol(c, C_PANTS, r.pick(PANTS));
    setCol(c, C_SHOES, r.pick(SHOES));
    const pk = r.pick(PACKS);
    setCol(c, C_PACK, pk);
    _c.set(pk).multiplyScalar(0.6);
    c[C_STRAP] = _c.r; c[C_STRAP + 1] = _c.g; c[C_STRAP + 2] = _c.b;
    npc.hasPack = r() < (npc.type === TYPE.WALK ? 0.62 : 0.45);
    const capRoll = r();
    npc.cap = capRoll < 0.16;
    if (capRoll < 0.06) {
      // freshman RAT cap
      setCol(c, C_CAP, '#eaaa00');
      setCol(c, C_BRIM, '#eaaa00');
    } else {
      const cc = r.pick(['#003057', '#b3a369', '#f4f4f0', '#1c1c1c', '#a83232']);
      setCol(c, C_CAP, cc);
      setCol(c, C_BRIM, r() < 0.5 ? cc : '#003057');
    }
    npc.scale = 0.9 + r() * 0.17;
    npc.headY = 1.92 * npc.scale;
    if (npc.type === TYPE.SCOOTER) {
      setCol(c, C_VEH, r.pick(SCOOTERS));
      setCol(c, C_VEHB, '#1a1a1a');
    } else if (npc.type === TYPE.BIKE) {
      setCol(c, C_VEH, r.pick(BIKES));
      setCol(c, C_VEHB, '#151515');
    } else if (npc.type === TYPE.BOARD) {
      setCol(c, C_VEH, r.pick(BOARDS));
      setCol(c, C_VEHB, '#d8d8d0');
    }
  }

  _spawnWalker(px, pz, fill) {
    const r = this.rng;
    const roll = r();
    const type = roll < 0.12 ? TYPE.SCOOTER : roll < 0.2 ? TYPE.BIKE : roll < 0.215 ? TYPE.BOARD : TYPE.WALK;
    const rider = type !== TYPE.WALK;
    const g = this.g, p = this._p;
    const minR = fill ? 6 : SPAWN_MIN;
    for (let attempt = 0; attempt < 6; attempt++) {
      const ei = this._pick(rider ? this.candR : this.candP);
      if (ei < 0) return false;
      const e = g.edges[ei];
      const d = r() * e.len;
      g.pointAt(e, d, p);
      const dx = p.x - px, dz = p.z - pz;
      const dist2 = dx * dx + dz * dz;
      if (dist2 < minR * minR || dist2 > SPAWN_MAX * SPAWN_MAX) continue;
      if (!fill && dist2 < 130 * 130 && this._inView(p.x, p.y + 1, p.z, 1.5)) continue;
      const npc = this._alloc();
      if (!npc) return false;
      npc.type = type;
      this._dress(npc);
      npc.edge = e;
      npc.d = d;
      npc.dir = r() < 0.5 ? 1 : -1;
      npc.vPref = type === TYPE.WALK ? 1.2 + r() * 0.7 : type === TYPE.SCOOTER ? 4 + r() * 2.5 : type === TYPE.BIKE ? 4.5 + r() * 3.5 : 3 + r() * 1.6;
      npc.speed = npc.vPref;
      npc.latK = 0.65 + r() * 0.5;
      npc.phone = type === TYPE.WALK && r() < 0.14;
      npc.patience = r() < 0.25 ? 4 + r() * 6 : 25 + r() * 40;
      this._setLat(npc);
      npc.lat = npc.latBase;
      npc.py = Math.atan2(p.dx * npc.dir, p.dz * npc.dir);
      npc.yaw = npc.py;
      this._place(npc, 0);
      return true;
    }
    return false;
  }

  _setLat(npc) {
    const i = npc.edge.index, t = this.places;
    const hw = t.halfWidth[i];
    let lat;
    if (t.road[i]) lat = hw * (npc.type === TYPE.WALK ? 0.78 : 0.55);
    else if (t.crossing[i]) lat = 0.4;
    else lat = Math.min(0.9, Math.max(0.25, hw * 0.5)) * (npc.type === TYPE.WALK ? 1 : 0.7);
    npc.latBase = lat * npc.latK;
  }

  _despawn(npc, k) {
    if (npc.dyn && npc.dynOn) {
      this.world.dynamics.remove(npc.dyn);
      npc.dynOn = false;
    }
    if (npc.partner) {
      const o = npc.partner;
      o.partner = null;
      if (o.state === S.CHAT) this._setState(o, S.WALK);
    }
    if (npc.bench >= 0) this.benches[npc.bench].busy = false;
    if (npc.group) {
      const m = npc.group.members;
      const j = m.indexOf(npc);
      if (j >= 0) m.splice(j, 1);
    }
    npc.gone = true;
    this.bubbles?.release(npc);
    const a = this.active;
    a[k] = a[a.length - 1];
    a.pop();
    this.free.push(npc);
  }

  _populateLawns(px, pz, night) {
    for (const lawn of this.lawns) {
      const dx = lawn.x - px, dz = lawn.z - pz;
      const d2 = dx * dx + dz * dz;
      if (!lawn.populated && d2 < 235 * 235) {
        lawn.populated = true;
        const count = Math.round(lawn.count * (1 - night * 0.8) * this.density);
        for (let i = 0; i < count; i++) {
          const pt = sampleLawn(lawn, this.rng, this.world.collision);
          if (!pt) continue;
          const npc = this._alloc();
          if (!npc) return;
          npc.type = TYPE.LOUNGE;
          this._dress(npc);
          npc.state = S.LOUNGE;
          npc.loungeKind = this.rng.int(0, 2);
          npc.bx = pt.x;
          npc.bz = pt.z;
          npc.by = this.world.collision.groundAt(pt.x, pt.z);
          npc.yaw = npc.py = this.rng() * Math.PI * 2;
          npc.group = lawn;
          lawn.members.push(npc);
          this._place(npc, 0);
        }
      } else if (lawn.populated && d2 > 285 * 285) {
        lawn.populated = false;
        while (lawn.members.length) {
          const npc = lawn.members[lawn.members.length - 1];
          this._despawn(npc, this.active.indexOf(npc));
        }
      }
    }
  }

  /** Campus tour near Tech Tower: a guide walking backwards and 8 followers. */
  _updateTour(px, pz, night) {
    const tour = this.tour;
    if (!tour) return;
    const d2 = (tour.x - px) ** 2 + (tour.z - pz) ** 2;
    if (!tour.populated && d2 < 230 * 230 && night < 0.5) {
      const ne = this.g.nearestEdge(tour.x, tour.z, 60, (e) => this.places.wPed[e.index] >= 0.8 && !this.places.crossing[e.index]);
      if (!ne) return;
      tour.populated = true;
      const guide = this._alloc();
      if (!guide) return;
      guide.type = TYPE.WALK;
      this._dress(guide);
      setCol(guide.col, C_SHIRT, '#eaaa00');
      setCol(guide.col, C_CAP, '#003057');
      setCol(guide.col, C_BRIM, '#003057');
      guide.cap = true;
      guide.hasPack = false;
      guide.phone = false;
      guide.guide = true;
      guide.group = tour;
      guide.lines = TOUR_LINES;
      guide.edge = ne.edge;
      guide.d = ne.d;
      guide.dir = 1;
      guide.vPref = 0.8;
      guide.latK = 0.3;
      this._setLat(guide);
      this._place(guide, 0);
      tour.members.push(guide);
      const fx = Math.sin(guide.py), fz = Math.cos(guide.py);
      for (let i = 0; i < 8; i++) {
        const f = this._alloc();
        if (!f) break;
        f.type = TYPE.WALK;
        this._dress(f);
        f.leader = guide;
        f.slot = i;
        f.group = tour;
        f.bx = guide.x - fx * (2.2 + Math.floor(i / 3) * 1.1) - fz * ((i % 3) - 1) * 0.9;
        f.bz = guide.z - fz * (2.2 + Math.floor(i / 3) * 1.1) + fx * ((i % 3) - 1) * 0.9;
        f.by = guide.y;
        f.py = f.yaw = guide.py;
        this._place(f, 0);
        tour.members.push(f);
      }
    } else if (tour.populated && d2 > 285 * 285) {
      tour.populated = false;
      while (tour.members.length) {
        const npc = tour.members[tour.members.length - 1];
        this._despawn(npc, this.active.indexOf(npc));
      }
    }
  }

  /** Tour follower: keep a loose formation behind the guide. */
  _follow(npc, dt) {
    const L = npc.leader;
    if (L.gone) {
      npc.leader = null;
      return;
    }
    const fx = Math.sin(L.py), fz = Math.cos(L.py);
    const row = 2.2 + Math.floor(npc.slot / 3) * 1.1, col = ((npc.slot % 3) - 1) * 0.9 + (npc.slot >= 6 ? 0.45 : 0);
    const tx = L.x - fx * row - fz * col, tz = L.z - fz * row + fx * col;
    const dx = tx - npc.bx, dz = tz - npc.bz;
    const dist = Math.hypot(dx, dz);
    const want = dist < 0.25 ? 0 : Math.min(1.9, dist * 1.3);
    npc.speed += (want - npc.speed) * Math.min(1, dt * 3);
    if (dist > 0.01 && npc.speed > 0.05) {
      const step = Math.min(dist, npc.speed * dt);
      npc.bx += (dx / dist) * step;
      npc.bz += (dz / dist) * step;
      npc.py += angleDiff(npc.py, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
    }
    npc.faceYaw = npc.speed < 0.3 ? Math.atan2(L.x - npc.x, L.z - npc.z) : null;
    npc.phase += (npc.speed / (1.38 * npc.scale)) * Math.PI * 2 * dt;
  }

  // ── graph navigation ───────────────────────────────────────────────────────────────────────
  _pickNext(npc, nodeIdx) {
    const g = this.g, t = this.places;
    const node = g.nodes[nodeIdx];
    const cur = npc.edge;
    const rider = npc.type !== TYPE.WALK;
    const W = rider ? t.wRide : t.wPed;
    // current travel direction at the node
    const fx = Math.sin(npc.py), fz = Math.cos(npc.py);
    let total = 0;
    const list = node.edges;
    const ws = this._ws || (this._ws = new Float32Array(64));
    for (let k = 0; k < list.length && k < 64; k++) {
      const ei = list[k];
      ws[k] = 0;
      if (ei === cur.index) continue;
      let w = W[ei];
      if (w <= 0) continue;
      const e = g.edges[ei];
      const p = e.pts, m = p.length;
      let dx, dz;
      if (e.a === nodeIdx) {
        dx = p[2] - p[0];
        dz = p[3] - p[1];
      } else {
        dx = p[m - 4] - p[m - 2];
        dz = p[m - 3] - p[m - 1];
      }
      const l = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / l;
      w *= 0.12 + (dot + 1) * (dot + 1);
      const other = e.a === nodeIdx ? e.b : e.a;
      if (t.degree[other] === 1) w *= 0.06; // dead end
      w *= 0.3 + t.core[ei];
      if (npc.guide) {
        // tour guides stay around their landmark
        const n2 = g.nodes[other];
        if (Math.hypot(n2.x - this.tour.x, n2.z - this.tour.z) > this.tour.r) w *= 0.01;
        if (t.road[ei]) w *= 0.05;
      }
      ws[k] = w;
      total += w;
    }
    if (total <= 0) return cur.index; // dead end: turn around
    let r = this.rng() * total;
    for (let k = 0; k < list.length && k < 64; k++) {
      r -= ws[k];
      if (r <= 0 && ws[k] > 0) return list[k];
    }
    return cur.index;
  }

  _enter(npc, ei, nodeIdx, over) {
    const e = this.g.edges[ei];
    npc.edge = e;
    if (e.a === nodeIdx) {
      npc.dir = 1;
      npc.d = Math.min(e.len, over);
    } else {
      npc.dir = -1;
      npc.d = Math.max(0, e.len - over);
    }
    this._setLat(npc);
  }

  /** Should this NPC wait at the kerb before entering crossing edge ei? */
  _mustWait(npc, ei) {
    const t = this.places;
    const cx = t.crossX[ei], cz = t.crossZ[ei];
    if (t.signal[ei]) {
      const s = this.world.traffic?.pedSignal?.(cx, cz);
      if (s !== 'dontwalk') return false;
      // impatient ones jaywalk when no car is close
      return !(npc.waitT > npc.patience && !this._carNear(cx, cz, 25, 0));
    }
    if (npc.waitT > 7) return false;
    return this._carNear(cx, cz, npc.type === TYPE.WALK ? 14 : 18, 1.5);
  }

  _carNear(x, z, r, minSpeed) {
    const list = this.world.dynamics.list;
    const r2 = r * r;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const k = o.kind;
      if (k === 'ped' || k === 'scooter' || k === 'bike') continue;
      if (k === 'player' && this.world.player?.modeName !== 'wreck') continue;
      const dx = o.x - x, dz = o.z - z;
      if (dx * dx + dz * dz > r2) continue;
      if (minSpeed > 0 && o.vx * o.vx + o.vz * o.vz < minSpeed * minSpeed) continue;
      return true;
    }
    return false;
  }

  _arrive(npc) {
    const e = npc.edge;
    const over = npc.dir > 0 ? npc.d - e.len : -npc.d;
    const nodeIdx = npc.dir > 0 ? e.b : e.a;
    if (npc.pending >= 0) {
      // finished waiting at the kerb: cross now
      const next = npc.pending;
      npc.pending = -1;
      this._enter(npc, next, nodeIdx, Math.max(0, over));
      return;
    }
    const next = this._pickNext(npc, nodeIdx);
    if (this.places.crossing[next] && next !== e.index) {
      npc.waitT = 0;
      if (this._mustWait(npc, next)) {
        npc.pending = next;
        npc.d = npc.dir > 0 ? Math.max(0, e.len - 0.2 - this.rng() * 1.0) : Math.min(e.len, 0.2 + this.rng() * 1.0);
        this._setState(npc, S.WAIT);
        return;
      }
    }
    this._enter(npc, next, nodeIdx, Math.max(0, over));
  }

  _setState(npc, s, dur = 0) {
    npc.state = s;
    npc.t = 0;
    npc.dur = dur;
    npc.faceYaw = null;
  }

  // ── neighbour grid ─────────────────────────────────────────────────────────────────────────
  _cellKey(x, z) {
    const cx = Math.floor(x / GRID_CELL), cz = Math.floor(z / GRID_CELL);
    return ((cx * 73856093) ^ (cz * 19349663)) & (GRID_SIZE - 1);
  }

  _buildGrid() {
    this.gHead.fill(-1);
    const a = this.active;
    for (let k = 0; k < a.length; k++) {
      const npc = a[k];
      if (npc.dist2 > NEAR_LOD * NEAR_LOD) continue;
      const key = this._cellKey(npc.x, npc.z);
      this.gNext[npc.id] = this.gHead[key];
      this.gHead[key] = npc.id;
    }
  }

  /** Lateral shift + speed cap to avoid neighbours ahead and the player. */
  _avoid(npc, px, pz, pvx, pvz) {
    const fx = Math.sin(npc.py), fz = Math.cos(npc.py);
    const rx = -fz, rz = fx;
    const rider = npc.type !== TYPE.WALK;
    const look = rider ? 5 : 2.4;
    let shift = 0, vcap = 99;
    const cx0 = Math.floor(npc.x / GRID_CELL), cz0 = Math.floor(npc.z / GRID_CELL);
    const reach = rider ? 2 : 1;
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const key = (((cx0 + i) * 73856093) ^ ((cz0 + j) * 19349663)) & (GRID_SIZE - 1);
        for (let id = this.gHead[key]; id >= 0; id = this.gNext[id]) {
          if (id === npc.id) continue;
          const o = this.pool[id];
          const dx = o.x - npc.x, dz = o.z - npc.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 36) continue;
          const along = dx * fx + dz * fz;
          const side = dx * rx + dz * rz;
          const aside = side < 0 ? -side : side;
          if (along > -0.2 && along < look && aside < 0.8) {
            const ov = o.vx * fx + o.vz * fz;
            if (ov > 0.3) {
              // same direction, slower: follow or (riders) overtake on the left
              if (ov < npc.speed - 0.2) {
                if (rider) {
                  shift -= 1.3;
                  if (along < 2.2) vcap = Math.min(vcap, ov + 0.6);
                } else if (along < 1.1) vcap = Math.min(vcap, ov);
              }
            } else {
              // oncoming or standing: keep right
              shift += (0.8 - aside) * (rider ? 1.4 : 0.9);
              if (along < 0.7 && aside < 0.45) vcap = Math.min(vcap, rider ? 1.5 : 0.4);
            }
          }
          if (d2 < 0.36 && along > -0.3) shift -= (side > 0 ? 0.5 : -0.5);
        }
      }
    }
    // the player: step aside, never walk into them (a drone or swinger passing overhead is no obstacle)
    const dx = px - npc.x, dz = pz - npc.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 64 && this.world.player.pos.y - npc.y < 3) {
      const along = dx * fx + dz * fz;
      const side = dx * rx + dz * rz;
      const aside = side < 0 ? -side : side;
      const pv = Math.hypot(pvx, pvz);
      const lk = rider ? 7 : 3 + Math.min(4, pv * 0.6);
      if (along > -0.4 && along < lk && aside < 1.4) {
        shift += side > 0 ? -(1.5 - aside) * 1.2 : (1.5 - aside) * 1.2;
        if (along < (rider ? 3 : 1.0) && aside < 0.75) vcap = Math.min(vcap, rider ? 1.2 : 0);
      }
    }
    npc.avoid = shift < -2.2 ? -2.2 : shift > 2.2 ? 2.2 : shift;
    npc.vcap = vcap;
  }

  // ── per-NPC simulation ─────────────────────────────────────────────────────────────────────
  _sim(npc, dt, near) {
    npc.t += dt;
    npc.speakCd -= dt;
    npc.flinchCd -= dt;
    npc.bellCd -= dt;
    if (npc.hurryT > 0) {
      npc.hurryT -= dt;
      if (npc.hurryT <= 0) npc.hurry = 1;
    }
    const rider = npc.type !== TYPE.WALK && npc.type !== TYPE.LOUNGE;
    let target = 0;
    switch (npc.state) {
      case S.WALK:
        target = Math.min(npc.vPref * npc.hurry, near ? npc.vcap : 99);
        break;
      case S.WAIT:
        npc.waitT += dt;
        if (npc.t > 0.3) {
          npc.t = 0;
          if (!this._mustWait(npc, npc.pending)) this._setState(npc, S.WALK); // walks on to the kerb, then crosses
        }
        break;
      case S.STOP:
      case S.CHAT:
        if (npc.t > npc.dur) {
          if (npc.partner) {
            npc.partner.partner = null;
            npc.partner = null;
          }
          this._setState(npc, S.WALK);
        } else if (npc.state === S.CHAT && npc.partner) {
          npc.faceYaw = Math.atan2(npc.partner.x - npc.x, npc.partner.z - npc.z);
        }
        break;
      case S.SIT_GO: {
        const dx = npc.otx - npc.ox, dz = npc.otz - npc.oz;
        const l = Math.hypot(dx, dz);
        const step = 1.1 * dt;
        if (l <= step || npc.t > 6) {
          npc.ox = npc.otx;
          npc.oz = npc.otz;
          this._setState(npc, S.SIT, 12 + this.rng() * 25);
          const b = this.benches[npc.bench];
          npc.faceYaw = Math.atan2(npc.bx - b.x, npc.bz - b.z);
        } else {
          npc.ox += (dx / l) * step;
          npc.oz += (dz / l) * step;
          npc.faceYaw = Math.atan2(dx, dz);
          npc.phase += (1.1 / 1.4) * Math.PI * 2 * dt;
        }
        break;
      }
      case S.SIT:
        if (npc.t > npc.dur) {
          this.benches[npc.bench].busy = false;
          npc.bench = -1;
          this._setState(npc, S.WALK);
        } else {
          const b = this.benches[npc.bench];
          npc.faceYaw = Math.atan2(npc.bx - b.x, npc.bz - b.z);
        }
        break;
      case S.FLINCH:
        if (npc.t > 0.7) this._setState(npc, npc.type === TYPE.LOUNGE ? S.LOUNGE : S.WALK);
        target = rider ? npc.speed * 0.6 : 0;
        break;
      case S.TUMBLE:
        if (npc.t > 0.35 && npc.oy <= 0) this._setState(npc, S.DOWN, 1.8 + this.rng() * 1.8);
        break;
      case S.DOWN:
        if (npc.t > npc.dur) this._setState(npc, S.GETUP, 1.2);
        break;
      case S.GETUP:
        if (npc.t > npc.dur) {
          this._setState(npc, S.FIST, 1.4 + this.rng() * 0.6);
          if (npc.dist2 < 400 && this.rng() < 0.8) this.bubbles?.say(npc, this.rng.pick(ANGRY), true);
        }
        break;
      case S.FIST: {
        const pl = this.world.player.pos;
        npc.faceYaw = Math.atan2(pl.x - npc.x, pl.z - npc.z);
        if (npc.t > npc.dur) {
          npc.vehFree = false;
          if (npc.type === TYPE.LOUNGE) this._setState(npc, S.LOUNGE);
          else {
            this._setState(npc, S.WALK);
            if (this.rng() < 0.4) npc.dir = -npc.dir; // storm off the other way
            npc.hurry = 1.3;
            npc.hurryT = 4;
          }
        }
        break;
      }
      default:
        break;
    }
    const moving = npc.state === S.WALK || (npc.state === S.FLINCH && rider);
    // speed + progress along the edge
    const acc = rider ? 2.5 : 3;
    if (npc.speed < target) npc.speed = Math.min(target, npc.speed + acc * dt);
    else npc.speed = Math.max(target, npc.speed - acc * 2 * dt);
    if (npc.edge && npc.speed > 0) {
      npc.d += npc.dir * npc.speed * dt;
      if (npc.d >= npc.edge.len || npc.d <= 0) {
        if (moving) this._arrive(npc);
        else npc.d = Math.max(0, Math.min(npc.edge.len, npc.d));
      }
    }
    // gait / pedalling
    if (npc.type === TYPE.WALK) npc.phase += (npc.speed / (1.38 * npc.scale)) * Math.PI * 2 * dt;
    else if (npc.type === TYPE.BIKE) npc.phase += npc.speed * (npc.speed > 6.5 ? 0.6 : 1.25) * dt;
    else if (npc.type === TYPE.BOARD) {
      if (npc.push > 0) npc.push = Math.max(0, npc.push - dt * 1.4);
      else if (npc.speed < npc.vPref * 0.92 && moving) npc.push = 1;
      npc.phase += dt;
    } else npc.phase += dt;

    // random life: stops, phone checks, chats, benches
    if (npc.leader && npc.state === S.WALK) this._follow(npc, dt);
    if (npc.type === TYPE.WALK && npc.state === S.WALK && npc.edge) {
      npc.thinkT -= dt;
      if (npc.thinkT <= 0) {
        npc.thinkT = 1 + this.rng() * 1.5;
        if (!this.places.crossing[npc.edge.index]) this._think(npc);
      }
    }

    // off-path offset (knock-downs, jumps aside, benches) and hop
    if (npc.ovx !== 0 || npc.ovz !== 0) {
      if (npc.ovx * npc.ovx + npc.ovz * npc.ovz > 9 && this.world.collision.buildingAt(npc.x + npc.ovx * dt * 2, npc.z + npc.ovz * dt * 2)) {
        // flung into a wall: stop dead against it
        npc.ovx *= -0.15;
        npc.ovz *= -0.15;
      }
      npc.ox += npc.ovx * dt;
      npc.oz += npc.ovz * dt;
      const f = Math.exp(-(npc.oy > 0 ? 0.6 : 5) * dt);
      npc.ovx *= f;
      npc.ovz *= f;
      if (Math.abs(npc.ovx) + Math.abs(npc.ovz) < 0.02) npc.ovx = npc.ovz = 0;
    }
    if (npc.oy > 0 || npc.oyv > 0) {
      npc.oyv -= 12 * dt;
      npc.oy += npc.oyv * dt;
      if (npc.oy <= 0) {
        npc.oy = 0;
        npc.oyv = 0;
      }
    }
    if ((npc.state === S.WALK || npc.state === S.WAIT || npc.state === S.LOUNGE) && (npc.ox !== 0 || npc.oz !== 0) && npc.ovx === 0 && npc.ovz === 0) {
      const l = Math.hypot(npc.ox, npc.oz);
      const step = (l > 3 ? 1.4 : 0.9) * dt;
      if (l <= step) npc.ox = npc.oz = 0;
      else {
        npc.ox -= (npc.ox / l) * step;
        npc.oz -= (npc.oz / l) * step;
      }
    }
    this._place(npc, dt);
  }

  _think(npc) {
    const r = this.rng();
    if (npc.guide) {
      // the guide pauses to tell the group about the landmark
      if (r < 0.08) {
        this._setState(npc, S.STOP, 5 + this.rng() * 5);
        npc.look = true;
        npc.phoneStop = false;
      }
      return;
    }
    if (npc.group) return;
    if (r < 0.012) {
      this._setState(npc, S.STOP, 4 + this.rng() * 6);
      npc.phoneStop = true;
      npc.look = false;
    } else if (r < 0.02) {
      this._setState(npc, S.STOP, 2 + this.rng() * 3);
      npc.phoneStop = false;
      npc.look = true;
    } else if (r < 0.04 && this.benches.length) {
      for (let i = 0; i < this.benches.length; i++) {
        const b = this.benches[i];
        if (b.busy) continue;
        const dx = b.x - npc.x, dz = b.z - npc.z;
        if (dx * dx + dz * dz > 30) continue;
        b.busy = true;
        npc.bench = i;
        const rx = -Math.cos(npc.py), rz = Math.sin(npc.py);
        npc.otx = b.x - (npc.bx + rx * npc.lat);
        npc.otz = b.z - (npc.bz + rz * npc.lat);
        npc.ovx = npc.ovz = 0;
        this._setState(npc, S.SIT_GO);
        npc.speed = 0;
        return;
      }
    } else if (r < 0.06 && npc.dist2 < NEAR_LOD * NEAR_LOD) {
      // chat with a passer-by
      const cx0 = Math.floor(npc.x / GRID_CELL), cz0 = Math.floor(npc.z / GRID_CELL);
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const key = (((cx0 + i) * 73856093) ^ ((cz0 + j) * 19349663)) & (GRID_SIZE - 1);
          for (let id = this.gHead[key]; id >= 0; id = this.gNext[id]) {
            const o = this.pool[id];
            if (o === npc || o.type !== TYPE.WALK || o.state !== S.WALK || o.partner || o.group) continue;
            const dx = o.x - npc.x, dz = o.z - npc.z;
            if (dx * dx + dz * dz > 6.25) continue;
            const dur = 6 + this.rng() * 12;
            this._setState(npc, S.CHAT, dur);
            this._setState(o, S.CHAT, dur);
            npc.partner = o;
            o.partner = npc;
            npc.speed = o.speed = 0;
            return;
          }
        }
      }
    }
  }

  /** World position / yaw from the path point, lateral offset and off-path offset. */
  _place(npc, dt) {
    const p = this._p;
    if (npc.edge) {
      this.g.pointAt(npc.edge, npc.d, p);
      npc.bx = p.x;
      npc.bz = p.z;
      npc.by = p.y;
      const tyaw = Math.atan2(p.dx * npc.dir, p.dz * npc.dir);
      if (dt > 0) {
        const rate = npc.type === TYPE.WALK ? 7 : 4;
        npc.py += angleDiff(npc.py, tyaw) * (1 - Math.exp(-rate * dt));
      } else npc.py = tyaw;
      const latT = npc.latBase + npc.avoid;
      npc.lat += (latT - npc.lat) * (1 - Math.exp(-2.5 * dt));
    }
    const rx = -Math.cos(npc.py), rz = Math.sin(npc.py);
    const lat = npc.edge ? npc.lat : 0;
    const nx = npc.bx + rx * lat + npc.ox;
    const nz = npc.bz + rz * lat + npc.oz;
    let ny;
    if (npc.ox * npc.ox + npc.oz * npc.oz > 0.16) ny = this.world.collision.groundAt(nx, nz, npc.by + 0.6);
    else {
      // edge heights are interpolated between sparse map points: correct against the real
      // ground every few frames (staggered) and keep the smoothed difference
      if (dt === 0 || ((this.frame + npc.id) & 7) === 0) {
        const col = this.world.collision;
        const d = col.groundAt(nx, nz, npc.by + 0.8) - npc.by;
        npc.gc = dt === 0 ? d : npc.gc + (d - npc.gc) * 0.6;
        // sidewalks hugging a wall: don't let the keep-right offset push into the building
        if (npc.edge && npc.latBase > 0.05) {
          const b = col.buildingAt(nx, nz);
          if (b && !(b.bottom > -Infinity) && b.top > npc.by + 1) npc.latBase *= 0.3;
        }
      }
      ny = npc.by + npc.gc;
    }
    if (dt > 0) {
      npc.vx = (nx - npc.x) / dt;
      npc.vz = (nz - npc.z) / dt;
      if (npc.vx * npc.vx + npc.vz * npc.vz > 400) npc.vx = npc.vz = 0; // teleport guard
    }
    npc.x = nx;
    npc.z = nz;
    npc.y = ny + npc.oy;
    // body yaw
    const want = npc.faceYaw ?? npc.py;
    if (dt > 0) {
      npc.yaw += angleDiff(npc.yaw, want) * (1 - Math.exp(-8 * dt));
      if (npc.type !== TYPE.WALK && npc.type !== TYPE.LOUNGE) {
        const turn = angleDiff(npc.py, Math.atan2(p.dx * npc.dir, p.dz * npc.dir));
        npc.lean += (Math.max(-0.4, Math.min(0.4, turn * npc.speed * 0.25)) - npc.lean) * Math.min(1, 4 * dt);
      }
    } else npc.yaw = want;
  }

  // ── reactions ──────────────────────────────────────────────────────────────────────────────
  /** Make NPCs within r of (x,z) jump out of the way. Returns how many reacted. */
  scare(x, z, r, shout = true) {
    const pl = this.world.player.pos;
    let best = null, bestD = 14 * 14;
    let n = 0;
    for (const npc of this.active) {
      const dx = npc.x - x, dz = npc.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r * r) continue;
      if (npc.state >= S.TUMBLE && npc.state <= S.FIST) continue;
      if (npc.flinchCd > 0) continue;
      npc.flinchCd = 1.2;
      n++;
      if (npc.type === TYPE.WALK || npc.type === TYPE.LOUNGE) {
        const rx = -Math.cos(npc.py), rz = Math.sin(npc.py);
        let side = dx * rx + dz * rz >= 0 ? 1 : -1;
        if (npc.type === TYPE.LOUNGE) side = 0;
        if (side && this.world.collision.buildingAt(npc.x + rx * side * 1.4, npc.z + rz * side * 1.4)) side = -side;
        const away = Math.hypot(dx, dz) || 1;
        const jx = side ? rx * side : dx / away, jz = side ? rz * side : dz / away;
        npc.ovx = jx * 3.2;
        npc.ovz = jz * 3.2;
        npc.oyv = 2.6;
        npc.oy = 0.01;
        if (npc.partner) {
          npc.partner.partner = null;
          npc.partner = null;
        }
        if (npc.bench >= 0) {
          this.benches[npc.bench].busy = false;
          npc.bench = -1;
        }
        this._setState(npc, S.FLINCH);
        npc.hurry = 1.5;
        npc.hurryT = 4;
      } else {
        npc.avoid = (dx * -Math.cos(npc.py) + dz * Math.sin(npc.py)) > 0 ? 2.2 : -2.2;
        npc.speed *= 0.6;
        this._setState(npc, S.FLINCH);
      }
      const pdx = npc.x - pl.x, pdz = npc.z - pl.z;
      const pd = pdx * pdx + pdz * pdz;
      if (pd < bestD) {
        bestD = pd;
        best = npc;
      }
    }
    if (shout && best && this.rng() < 0.85) this.bubbles?.say(best, this.rng.pick(SHOUT), true);
    return n;
  }

  /** Knock an NPC over: launched with velocity (ix, iy, iz) m/s, tumbles, lies there, gets up. */
  knockDown(npc, ix, iz, impact, iy = 2 + Math.min(4, impact * 0.3)) {
    if (npc.state >= S.TUMBLE && npc.state <= S.GETUP) return;
    if (npc.partner) {
      const o = npc.partner;
      o.partner = null;
      npc.partner = null;
      if (o.state === S.CHAT) this._setState(o, S.STOP, 2);
    }
    if (npc.bench >= 0) {
      this.benches[npc.bench].busy = false;
      npc.bench = -1;
    }
    if (npc.type !== TYPE.WALK && npc.type !== TYPE.LOUNGE) {
      npc.vehFree = true;
      npc.vehX = npc.x;
      npc.vehY = npc.y;
      npc.vehZ = npc.z;
      npc.vehYaw = npc.yaw;
      npc.vehRoll = 0;
    }
    npc.ovx = ix;
    npc.ovz = iz;
    npc.oyv = iy;
    npc.oy = 0.01;
    npc.speed = 0;
    npc.downCount++;
    this._setState(npc, S.TUMBLE);
    if (npc.dyn) npc.dyn.solid = false;
    bus.emit('npc:hit', { x: npc.x, z: npc.z, kind: HIT_KIND[npc.type], impact });
    bus.emit('sfx', { name: 'thud', volume: Math.min(1, 0.4 + impact * 0.06), x: npc.x, z: npc.z });
    if (npc.type === TYPE.SCOOTER || npc.type === TYPE.BIKE) bus.emit('sfx', { name: 'crashMetal', volume: 0.5, x: npc.x, z: npc.z });
    this.bubbles?.say(npc, this.rng.pick(OUCH), true);
  }

  _onBump({ hit, impact }) {
    const o = hit?.obj;
    const npc = o?.ref;
    if (!npc || !(npc instanceof Npc) || npc.gone) return;
    const pl = this.world.player;
    const riding = RIDE_MODES.has(pl.modeName);
    if (impact > (riding ? 3 : FOOT_KNOCK)) {
      // thrown along the player's motion and away from the contact; a vehicle sends them over the hood
      let vx = pl.vel.x - npc.vx, vz = pl.vel.z - npc.vz;
      const l = Math.hypot(vx, vz) || 1;
      const carry = riding ? Math.min(28, impact * 0.75) : Math.min(7, impact * 0.6);
      vx = (vx / l) * carry - hit.nx * 2;
      vz = (vz / l) * carry - hit.nz * 2;
      const up = riding ? Math.min(9, 2.5 + impact * 0.24) : 2.2;
      this.knockDown(npc, vx, vz, impact, up);
    } else if (npc.state < S.TUMBLE) {
      // slow contact: a nudge
      npc.ovx -= hit.nx * 1.2;
      npc.ovz -= hit.nz * 1.2;
      if (npc.speakCd < 0 && npc.dist2 < 100 && this.rng() < 0.3) {
        npc.speakCd = 6;
        this.bubbles?.say(npc, this.rng.pick(NUDGE));
      }
    }
  }

  /**
   * A fast ride is heading for this NPC: most dive out of its path (to the side it is already on),
   * some freeze. Returns true if the NPC reacted.
   */
  _dodge(npc, px, pz, pvx, pvz, pSpeed) {
    const ux = pvx / pSpeed, uz = pvz / pSpeed;
    const dx = npc.x - px, dz = npc.z - pz;
    const along = dx * ux + dz * uz;
    if (along < 1 || along > pSpeed * 1.3 + 4) return false;
    const side = dx * -uz + dz * ux; // signed distance from the ride's path
    if (side > 2.6 || side < -2.6) return false;
    npc.flinchCd = 2.5;
    if (npc.partner) {
      npc.partner.partner = null;
      npc.partner = null;
    }
    if (npc.bench >= 0) {
      this.benches[npc.bench].busy = false;
      npc.bench = -1;
    }
    this._setState(npc, S.FLINCH);
    // about one in four freezes like a deer in the headlights
    if (((npc.id * 2654435761) >>> 0) % 4 !== 0) {
      let dir = side >= 0 ? 1 : -1; // further out on the side they are already on
      if (this.world.collision.buildingAt(npc.x - uz * dir * 2, npc.z + ux * dir * 2)) dir = -dir;
      npc.ovx = -uz * dir * 5.5;
      npc.ovz = ux * dir * 5.5;
      npc.oyv = 3.2;
      npc.oy = 0.01;
      npc.hurry = 1.6;
      npc.hurryT = 4;
    }
    if (npc.speakCd < 0 && this.rng() < 0.5) {
      npc.speakCd = 5;
      this.bubbles?.say(npc, this.rng.pick(WHOA), true);
    }
    return true;
  }

  // ── main update ────────────────────────────────────────────────────────────────────────────
  update(dt, world) {
    const t0 = performance.now();
    this.time += dt;
    this.frame++;
    const pl = world.player;
    const px = pl.pos.x, pz = pl.pos.z;
    const night = world.sky?.night || 0;
    this.density = world.settings?.npcDensity ?? 1;
    const cam = world.camera;
    this._m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._m4);

    // teleport / first frame → fill the crowd at once
    let fill = this.lastPX === null;
    if (!fill) {
      const jx = px - this.lastPX, jz = pz - this.lastPZ;
      if (jx * jx + jz * jz > 80 * 80) fill = true;
    }
    this.lastPX = px;
    this.lastPZ = pz;

    // spawn candidates follow the player
    this.candT -= dt;
    const cdx = px - this.candX, cdz = pz - this.candZ;
    if (fill || this.candT <= 0 || cdx * cdx + cdz * cdz > 25 * 25) {
      this._rebuildCandidates(px, pz, night);
      this.candT = 4;
    }
    this._populateLawns(px, pz, night);
    this._updateTour(px, pz, night);

    // despawn far ones / trim the excess
    const target = Math.min(CAP - 60, Math.round(BASE_COUNT * this.density * (1 - 0.5 * night) * this.rush));
    let walkers = 0;
    for (let k = this.active.length - 1; k >= 0; k--) {
      const npc = this.active[k];
      const dx = npc.x - px, dz = npc.z - pz;
      npc.dist2 = dx * dx + dz * dz;
      if (npc.group) continue;
      if (npc.dist2 > DESPAWN * DESPAWN || (fill && npc.dist2 > (SPAWN_MAX + 20) * (SPAWN_MAX + 20))) {
        this._despawn(npc, k);
        continue;
      }
      walkers++;
    }
    if (walkers > target + 4) {
      for (let k = this.active.length - 1; k >= 0 && walkers > target + 4; k--) {
        const npc = this.active[k];
        if (npc.group || npc.dist2 < 90 * 90 || npc.visible) continue;
        this._despawn(npc, k);
        walkers--;
      }
    }
    let budget = fill ? 400 : walkers < target * 0.5 ? 12 : 3;
    while (walkers < target && budget-- > 0) {
      if (this._spawnWalker(px, pz, fill)) walkers++;
    }

    // simulate
    this._buildGrid();
    const pvx = pl.vel.x, pvz = pl.vel.z;
    const pSpeed = Math.hypot(pvx, pvz);
    const dodgeRide = pSpeed > 6 && RIDE_MODES.has(pl.modeName);
    const dodgeR2 = (pSpeed * 1.3 + 6) ** 2;
    const a = this.active;
    for (let k = 0; k < a.length; k++) {
      const npc = a[k];
      const near = npc.dist2 < NEAR_LOD * NEAR_LOD;
      if (npc.type === TYPE.LOUNGE && npc.state === S.LOUNGE && npc.ox === 0 && npc.oz === 0 && npc.oy === 0) {
        npc.t += dt;
        continue;
      }
      if (near) {
        if (npc.state === S.WALK && npc.edge) this._avoid(npc, px, pz, pvx, pvz);
        else npc.avoid *= 0.98;
        this._sim(npc, dt + npc.acc, true);
        npc.acc = 0;
        // a fast ride heading their way: dive aside (or freeze)
        if (dodgeRide && npc.dist2 < dodgeR2 && npc.flinchCd <= 0 && npc.state <= S.SIT && npc.type === TYPE.WALK) this._dodge(npc, px, pz, pvx, pvz, pSpeed);
        // riders ring at the player ahead of them
        if (npc.type !== TYPE.WALK && npc.type !== TYPE.LOUNGE && npc.state === S.WALK && npc.bellCd <= 0 && npc.dist2 < 100) {
          const fx = Math.sin(npc.py), fz = Math.cos(npc.py);
          const dx = px - npc.x, dz = pz - npc.z;
          const along = dx * fx + dz * fz;
          if (along > 2 && Math.abs(dx * -fz + dz * fx) < 1.8) {
            npc.bellCd = 8 + this.rng() * 6;
            bus.emit('sfx', { name: npc.type === TYPE.BIKE ? 'bell' : 'beep', volume: 0.6, x: npc.x, z: npc.z });
            if (this.rng() < 0.4) this.bubbles?.say(npc, this.rng.pick(PASSING));
          }
        }
      } else {
        npc.avoid = 0;
        npc.vcap = 99;
        npc.acc += dt;
        if ((this.frame + npc.id) % 3 === 0) {
          this._sim(npc, npc.acc, false);
          npc.acc = 0;
        }
      }
    }

    this._syncDynamics(world);
    this._render();
    this.stats.active = a.length;
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  _syncDynamics(world) {
    const dyn = world.dynamics;
    let count = 0;
    const r2 = DYN_RADIUS * DYN_RADIUS, r2o = (DYN_RADIUS + 3) * (DYN_RADIUS + 3);
    for (const npc of this.active) {
      const want = npc.dynOn ? npc.dist2 < r2o : npc.dist2 < r2 && count < DYN_MAX;
      if (want) {
        // soft: a vehicle runs through it (see Mode.ploughs)
        if (!npc.dyn) npc.dyn = { kind: 'ped', x: 0, z: 0, y: 0, yaw: 0, hx: 0.25, hz: 0.25, height: 1.7, vx: 0, vz: 0, solid: true, soft: true, ref: npc };
        const o = npc.dyn;
        if (!npc.dynOn) {
          o.kind = DYN_KIND[npc.type];
          const veh = npc.type === TYPE.BIKE ? 0.85 : npc.type === TYPE.SCOOTER ? 0.5 : npc.type === TYPE.BOARD ? 0.42 : 0.22;
          o.hz = veh;
          o.hx = npc.type === TYPE.BIKE ? 0.32 : 0.26;
          dyn.add(o);
          npc.dynOn = true;
        }
        o.x = npc.x;
        o.z = npc.z;
        o.y = npc.y - npc.oy;
        o.yaw = npc.yaw;
        o.vx = npc.vx;
        o.vz = npc.vz;
        const lying = npc.state >= S.TUMBLE && npc.state <= S.GETUP;
        o.solid = !lying;
        o.height = npc.state === S.LOUNGE || npc.state === S.SIT ? 1.0 : 1.75 * npc.scale;
        count++;
      } else if (npc.dynOn) {
        dyn.remove(npc.dyn);
        npc.dynOn = false;
      }
    }
    this.stats.dyn = count;
  }

  // ── rendering ──────────────────────────────────────────────────────────────────────────────
  _pose(npc, t) {
    switch (npc.state) {
      case S.WALK:
      case S.SIT_GO:
        if (npc.type === TYPE.SCOOTER) poseScooter(t, this.time + npc.id, npc.lean);
        else if (npc.type === TYPE.BIKE) poseBike(t, npc.phase, npc.lean);
        else if (npc.type === TYPE.BOARD) poseBoard(t, this.time + npc.id, npc.push);
        else if (npc.speed < 0.15 && npc.state === S.WALK) poseIdle(t, this.time + npc.id, npc.phone, false);
        else poseWalk(t, npc.guide ? -npc.phase : npc.phase, npc.state === S.SIT_GO ? 1.1 : npc.speed, npc.phone);
        if (npc.guide) {
          // walking backwards, facing the group, pointing out the sights
          t[P.yawOff] = Math.PI;
          t[P.aRx] = -1.5 + Math.sin(this.time * 1.3) * 0.2;
          t[P.aRz] = -0.5;
        }
        break;
      case S.WAIT:
        if (npc.type === TYPE.SCOOTER) {
          poseScooter(t, this.time + npc.id, 0);
          t[P.tLz] = 0.25; // one foot down
        } else if (npc.type === TYPE.BIKE) {
          poseBike(t, 0.8, 0);
          t[P.tLz] = 0.3;
        } else if (npc.type === TYPE.BOARD) poseBoard(t, this.time + npc.id, 0);
        else poseIdle(t, this.time + npc.id, npc.phone, false);
        break;
      case S.STOP:
        poseIdle(t, this.time + npc.id, npc.phoneStop, npc.look);
        if (npc.guide) {
          poseChat(t, this.time, 0.9);
          t[P.yawOff] = Math.PI;
        }
        break;
      case S.CHAT:
        poseChat(t, this.time, (npc.id * 0.618) % 1);
        break;
      case S.SIT:
        poseBench(t);
        break;
      case S.LOUNGE:
        poseLounge(t, npc.loungeKind, this.time + npc.id);
        break;
      case S.FLINCH:
        if (npc.type === TYPE.WALK || npc.type === TYPE.LOUNGE) poseFlinch(t);
        else {
          npc.state = S.WALK;
          this._pose(npc, t);
          npc.state = S.FLINCH;
        }
        break;
      case S.TUMBLE:
        poseTumble(t, this.time, Math.min(1, npc.t / 0.45));
        break;
      case S.DOWN:
        poseDown(t, this.time);
        break;
      case S.GETUP:
        poseGetUp(t, Math.min(1, npc.t / npc.dur));
        break;
      case S.FIST:
        poseFist(t, this.time);
        break;
      default:
        poseIdle(t, this.time, false, false);
    }
  }

  _render() {
    const ms = this.meshes;
    const F = this._F;
    const [R0, Bd, H, To, Hd, AL, AR, TL, TR, SL, SR, V] = F;
    const mT = ms.torso.instanceMatrix.array, mH = ms.head.instanceMatrix.array, mC = ms.cap.instanceMatrix.array;
    const mP = ms.pack.instanceMatrix.array, mA = ms.arm.instanceMatrix.array, mTh = ms.thigh.instanceMatrix.array;
    const mS = ms.shin.instanceMatrix.array, mB = ms.blob.instanceMatrix.array;
    const col = (mesh) => [mesh.instanceColor.array, mesh.geometry.attributes.aColorB.array];
    const cols = this._cols || (this._cols = {
      torso: col(ms.torso), head: col(ms.head), cap: col(ms.cap), pack: col(ms.pack), arm: col(ms.arm),
      thigh: col(ms.thigh), shin: col(ms.shin), scooter: col(ms.scooter), bike: col(ms.bike), board: col(ms.board),
    });
    let n = 0, nc = 0, np = 0, nsc = 0, nbk = 0, nbd = 0;
    const pt = this._pt;
    for (let k = 0; k < this.active.length; k++) {
      const npc = this.active[k];
      if (npc.dist2 > 250 * 250 || !this._inView(npc.x, npc.y + 0.9, npc.z, npc.type === TYPE.BIKE ? 2 : 1.4)) {
        npc.visible = false;
        continue;
      }
      const wasVisible = npc.visible;
      npc.visible = true;
      // pose: damp toward the target pose (snap when far or just appeared)
      this._pose(npc, pt);
      const pose = npc.pose;
      const near = npc.dist2 < NEAR_LOD * NEAR_LOD;
      const kk = near && wasVisible ? 1 - Math.exp(-14 * Math.max(this.world.time.dt, 1e-3)) : 1;
      for (let i = 0; i < POSE_SIZE; i++) pose[i] += (pt[i] - pose[i]) * kk;

      const s = npc.scale;
      rootFrame(R0, npc.x, npc.y + pose[P.lift], npc.z, npc.yaw + pose[P.yawOff], s);
      child(Bd, R0, 0, 0, pose[P.bodyZ], pose[P.pitch], 0, pose[P.roll]);
      child(H, Bd, 0, pose[P.hipY], 0, 0, 0, 0);
      child(To, H, 0, RIG.torsoY, 0, pose[P.torsoX], pose[P.torsoY], pose[P.torsoZ]);
      child(Hd, To, 0, RIG.neckY, 0, pose[P.headX], pose[P.headY], 0);
      child(AL, To, RIG.shoulderX, RIG.shoulderY, 0, pose[P.aLx], 0, pose[P.aLz]);
      child(AR, To, -RIG.shoulderX, RIG.shoulderY, 0, pose[P.aRx], 0, pose[P.aRz]);
      child(TL, H, RIG.legX, RIG.legY, 0, pose[P.tLx], 0, pose[P.tLz]);
      child(TR, H, -RIG.legX, RIG.legY, 0, pose[P.tRx], 0, pose[P.tRz]);
      child(SL, TL, 0, RIG.knee, 0, pose[P.kL], 0, 0);
      child(SR, TR, 0, RIG.knee, 0, pose[P.kR], 0, 0);
      put(mT, n, To);
      put(mH, n, Hd);
      put(mA, n * 2, AL);
      put(mA, n * 2 + 1, AR);
      put(mTh, n * 2, TL);
      put(mTh, n * 2 + 1, TR);
      put(mS, n * 2, SL);
      put(mS, n * 2 + 1, SR);
      const c = npc.col;
      wc(cols.torso, n, c, C_SHIRT, C_SKIN);
      wc(cols.head, n, c, C_SKIN, C_HAIR);
      wc(cols.arm, n * 2, c, C_SHIRT, C_SKIN);
      wc(cols.arm, n * 2 + 1, c, C_SHIRT, C_SKIN);
      wc(cols.thigh, n * 2, c, C_PANTS, C_PANTS);
      wc(cols.thigh, n * 2 + 1, c, C_PANTS, C_PANTS);
      wc(cols.shin, n * 2, c, C_PANTS, C_SHOES);
      wc(cols.shin, n * 2 + 1, c, C_PANTS, C_SHOES);
      if (npc.cap) {
        put(mC, nc, Hd);
        wc(cols.cap, nc++, c, C_CAP, C_BRIM);
      }
      if (npc.hasPack) {
        put(mP, np, To);
        wc(cols.pack, np++, c, C_PACK, C_STRAP);
      }
      // vehicle
      const vt = npc.type;
      if (vt === TYPE.SCOOTER || vt === TYPE.BIKE || vt === TYPE.BOARD) {
        if (npc.vehFree) {
          npc.vehRoll += (1.45 - npc.vehRoll) * Math.min(1, this.world.time.dt * 8);
          rootFrame(R0, npc.vehX, npc.vehY + 0.04, npc.vehZ, npc.vehYaw, 1);
          child(V, R0, 0, vt === TYPE.BIKE ? 0.03 : 0, 0, 0, 0, npc.vehRoll);
        } else {
          rootFrame(V, npc.x, npc.y - npc.oy, npc.z, npc.yaw, 1);
          if (vt !== TYPE.BOARD && npc.lean !== 0) child(V, V, 0, 0, 0, 0, 0, -npc.lean * 0.5);
        }
        if (vt === TYPE.SCOOTER && nsc < 80) {
          put(ms.scooter.instanceMatrix.array, nsc, V);
          wc(cols.scooter, nsc++, c, C_VEH, C_VEHB);
        } else if (vt === TYPE.BIKE && nbk < 80) {
          put(ms.bike.instanceMatrix.array, nbk, V);
          wc(cols.bike, nbk++, c, C_VEH, C_VEHB);
        } else if (vt === TYPE.BOARD && nbd < 16) {
          put(ms.board.instanceMatrix.array, nbd, V);
          wc(cols.board, nbd++, c, C_VEH, C_VEHB);
        }
      }
      // soft blob shadow
      const lying = pose[P.pitch] < -0.5;
      const bl = vt === TYPE.BIKE ? 1.9 : vt === TYPE.SCOOTER ? 1.35 : lying ? 2.0 : 1;
      const bw = (vt === TYPE.BIKE ? 0.7 : 0.8) * s;
      const o = n * 16;
      const cy = Math.cos(npc.yaw), sy = Math.sin(npc.yaw);
      mB[o] = cy * bw; mB[o + 1] = 0; mB[o + 2] = -sy * bw; mB[o + 3] = 0;
      mB[o + 4] = 0; mB[o + 5] = 1; mB[o + 6] = 0; mB[o + 7] = 0;
      mB[o + 8] = sy * bl * bw; mB[o + 9] = 0; mB[o + 10] = cy * bl * bw; mB[o + 11] = 0;
      const off = lying ? -0.7 * s : 0;
      mB[o + 12] = npc.x + sy * off; mB[o + 13] = npc.y - npc.oy + 0.04; mB[o + 14] = npc.z + cy * off; mB[o + 15] = 1;
      n++;
    }
    const fin = (mesh, count) => {
      mesh.count = count;
      if (!count) return;
      const im = mesh.instanceMatrix;
      im.clearUpdateRanges();
      im.addUpdateRange(0, count * 16);
      im.needsUpdate = true;
      if (mesh.instanceColor) {
        const ca = mesh.instanceColor, cb = mesh.geometry.attributes.aColorB;
        ca.clearUpdateRanges();
        ca.addUpdateRange(0, count * 3);
        ca.needsUpdate = true;
        cb.clearUpdateRanges();
        cb.addUpdateRange(0, count * 3);
        cb.needsUpdate = true;
      }
    };
    fin(ms.torso, n);
    fin(ms.head, n);
    fin(ms.arm, n * 2);
    fin(ms.thigh, n * 2);
    fin(ms.shin, n * 2);
    fin(ms.cap, nc);
    fin(ms.pack, np);
    fin(ms.scooter, nsc);
    fin(ms.bike, nbk);
    fin(ms.board, nbd);
    fin(ms.blob, n);
    this.stats.drawn = n;
  }

  /** NPCs within r of (x,z), for context reactions. Fills `out`. */
  near(x, z, r, out) {
    out.length = 0;
    const r2 = r * r;
    for (const npc of this.active) {
      const dx = npc.x - x, dz = npc.z - z;
      if (dx * dx + dz * dz <= r2) out.push(npc);
    }
    return out;
  }

  canTalk(npc) {
    return npc.state <= S.LOUNGE || npc.state === S.FIST;
  }
}

/** Write colour pair (A from slot a, B from slot b) of an NPC into instance i. */
function wc(pair, i, c, a, b) {
  const A = pair[0], B = pair[1];
  const o = i * 3;
  A[o] = c[a]; A[o + 1] = c[a + 1]; A[o + 2] = c[a + 2];
  B[o] = c[b]; B[o + 1] = c[b + 1]; B[o + 2] = c[b + 2];
}

const SHOUT = ['Hey!!', 'Whoa!', 'Watch it!', 'Rude!', 'I heard you the first time!', 'Okay, okay!'];
const OUCH = ['Ow!!', 'Seriously?!', 'My laptop!!', 'I have a midterm tomorrow!', 'Dude!!', 'Ugh, my coffee!'];
const ANGRY = ['Watch where you\'re going!', 'Learn to drive!', 'I\'m telling GTPD!', 'Unbelievable.', 'Not cool!'];
const NUDGE = ['Excuse you.', 'Oh—sorry.', 'Personal space?', 'Pardon me.'];
const WHOA = ['Whoa!', 'Slow down!', 'Yikes!', 'Too close!'];
const TOUR_LINES = [
  'On your left: Tech Tower, since 1888!',
  'Please don\'t try to steal the T.',
  'Fun fact: George P. Burdell never graduated. Or did he?',
  'Ramblin\' Wreck rides out every home game!',
  'Keep up, everyone — the Campanile is next!',
  'Yes, the whistle is real. Yes, it\'s loud.',
];
const PASSING = ['On your left!', 'Coming through!', 'Beep beep!', 'Excuse me!'];
