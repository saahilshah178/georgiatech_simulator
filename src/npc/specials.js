import * as THREE from 'three';
import { bus } from '../core/events.js';
import { angleDiff, makeRng, pointInRing } from '../core/math.js';
import { buzzGeometries, burdellGeometry, puffGeometry, squirrelGeometry } from './models.js';

// Special campus characters: Buzz the mascot, the elusive George P. Burdell, and squirrels.

const RIDES = new Set(['scooter', 'bike', 'wreck', 'car']);
const CARS = new Set(['wreck', 'car']);
const BUZZ_DOWN = 5; // s on the ground after being run over
const BUZZ_GETUP = 1.1;

const vcMat = () => new THREE.MeshLambertMaterial({ vertexColors: true });

function ringCentroid(ring) {
  let x = 0, z = 0;
  const n = ring.length / 2;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    z += ring[i + 1];
  }
  return { x: x / n, z: z / n };
}

/** Nearest outdoor footpath point to (x,z), or the point itself. */
function pathPointNear(world, places, x, z, maxDist = 90) {
  const g = world.graph.ped;
  const ne = g.nearestEdge(x, z, maxDist, (e) => !places.indoor[e.index] && !places.crossing[e.index] && (e.kind === 'footway' || e.kind === 'pedestrian' || e.kind === 'path'));
  if (!ne) return { x, z };
  return { x: ne.x, z: ne.z };
}

// ── Buzz ─────────────────────────────────────────────────────────────────────────────────────
class Buzz {
  constructor(world, crowd, bubbles) {
    this.world = world;
    this.bubbles = bubbles;
    const geo = buzzGeometries();
    const mat = vcMat();
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const torso = new THREE.Mesh(geo.body, mat);
    torso.castShadow = true;
    this.body.add(torso);
    const limb = (g, x, y, parent) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      pivot.add(m);
      parent.add(pivot);
      return pivot;
    };
    this.armL = limb(geo.arm, 0.38, 1.28, this.body);
    this.armR = limb(geo.arm, -0.38, 1.28, this.body);
    this.legL = limb(geo.leg, 0.15, 0.62, this.group);
    this.legR = limb(geo.leg, -0.15, 0.62, this.group);
    world.scene.add(this.group);

    // hangs around Tech Green and the Campanile
    const green = world.data.areas.find((a) => a.name === 'Tech Green');
    const rng = makeRng(77);
    this.points = [];
    if (green) {
      const c = ringCentroid(green.ring);
      this.points.push({ x: c.x + 9, z: c.z - 7 }); // not right on the default spawn point
      for (let i = 0; i < 12 && this.points.length < 4; i++) {
        const x = c.x + (rng() - 0.5) * 60, z = c.z + (rng() - 0.5) * 60;
        if (pointInRing(x, z, green.ring) && !world.collision.circlesNear(x, z, 1.5).length) this.points.push({ x, z });
      }
    } else {
      this.points.push({ x: -77, z: 115 });
    }
    this.points.push(pathPointNear(world, crowd.places, -150, 158, 40)); // Kessler Campanile
    this.wp = 0;
    this.x = this.points[0].x;
    this.z = this.points[0].z;
    this.y = world.collision.groundAt(this.x, this.z);
    this.yaw = 0;
    this.state = 'dance';
    this.t = 0;
    this.dur = 14;
    this.time = 0;
    this.jumpT = -1;
    this.highFives = 0;
    this.dyn = null;
    this.fly = null; // knocked flying by a ride: { vx, vy, vz }
    this.lie = 0; // 0 standing .. 1 flat on his back
    this.spot = world.interact?.add({
      x: this.x, y: this.y + 1, z: this.z, r: 3.2, label: 'High-five Buzz',
      enabled: () => this.group.visible && this.jumpT < 0 && this.state !== 'down',
      onUse: () => this.highFive(),
    });
    bus.on('player:bump', (e) => this._onBump(e));
  }

  /** Run over by the player's ride: Buzz goes flying. A car doing it is reported as its own crime. */
  _onBump({ hit, impact }) {
    if (hit?.obj?.ref !== this || this.state === 'down') return;
    const pl = this.world.player;
    if (!RIDES.has(pl.modeName) || impact < 3) return;
    const l = Math.hypot(pl.vel.x, pl.vel.z) || 1;
    const carry = Math.min(22, impact * 0.75);
    this.fly = { vx: (pl.vel.x / l) * carry - hit.nx * 2, vy: Math.min(9, 3 + impact * 0.24), vz: (pl.vel.z / l) * carry - hit.nz * 2 };
    this.state = 'down';
    this.t = 0;
    this.jumpT = -1;
    bus.emit('sfx', { name: 'thud', volume: Math.min(1, 0.5 + impact * 0.06), x: this.x, z: this.z });
    if (CARS.has(pl.modeName)) {
      bus.emit('buzz:hit', { x: this.x, z: this.z, impact });
      bus.emit('achievement', { id: 'buzzkill', title: 'Buzzkill', text: 'Ran Buzz over with a car', icon: '🚗' });
    } else bus.emit('npc:hit', { x: this.x, z: this.z, kind: 'ped', impact });
  }

  /** Flying, lying there, getting back up. Returns true while Buzz is out of action. */
  _updateDown(dt, world) {
    const f = this.fly;
    if (f) {
      const nx = this.x + f.vx * dt, nz = this.z + f.vz * dt;
      if (world.collision.buildingAt(nx, nz)) f.vx = f.vz = 0;
      else {
        this.x = nx;
        this.z = nz;
      }
      f.vy -= 24 * dt;
      this.y += f.vy * dt;
      this.lie = Math.min(1, this.lie + dt * 4);
      const ground = world.collision.groundAt(this.x, this.z, this.y + 0.6);
      if (this.y <= ground && f.vy < 0) {
        this.y = ground;
        this.fly = null;
        this.t = 0;
      }
      return;
    }
    this.y = world.collision.groundAt(this.x, this.z, this.y + 0.6);
    if (this.t > BUZZ_DOWN) this.lie = Math.max(0, 1 - (this.t - BUZZ_DOWN) / BUZZ_GETUP);
    if (this.t > BUZZ_DOWN + BUZZ_GETUP) {
      this.lie = 0;
      this.state = 'dance';
      this.t = 0;
      this.dur = 10;
      this.bubbles.say(this, 'Bzz… I felt that one.', true);
    }
  }

  highFive() {
    this.jumpT = 0;
    this.highFives++;
    bus.emit('sfx', { name: 'cheer', volume: 0.8, x: this.x, z: this.z });
    bus.emit('achievement', { id: 'buzz-high-five', title: 'Buzz Buddy', text: 'High-fived Buzz', icon: '🐝' });
    const lines = ['Bzzzt! Go Jackets!', 'THWg!', 'Up top! 🐝', 'Sting \'em!'];
    this.bubbles.say(this, lines[this.highFives % lines.length], true);
  }

  get headY() {
    return 2.25;
  }

  update(dt, world) {
    const pl = world.player.pos;
    const dx = pl.x - this.x, dz = pl.z - this.z;
    const d2 = dx * dx + dz * dz;
    const vis = d2 < 230 * 230;
    this.group.visible = vis;
    this._syncDyn(world, d2 < 45 * 45 && this.state !== 'down');
    if (!vis) return;
    this.time += dt;
    this.t += dt;
    const near = d2 < 10 * 10;
    let walkSpeed = 0;
    if (this.state === 'down') {
      this._updateDown(dt, world);
    } else if (near && this.state !== 'walk') {
      this.state = 'greet';
    } else if (this.state === 'greet' && !near) {
      this.state = 'dance';
      this.t = 0;
    }
    if (this.state === 'dance' && this.t > this.dur) {
      this.state = 'walk';
      this.wp = (this.wp + 1) % this.points.length;
      this.t = 0;
    }
    if (this.state === 'walk') {
      const p = this.points[this.wp];
      const wx = p.x - this.x, wz = p.z - this.z;
      const l = Math.hypot(wx, wz);
      if (l < 0.5 || this.t > 90) {
        this.state = 'dance';
        this.t = 0;
        this.dur = 12 + Math.random() * 10;
      } else if (d2 < 2.2 * 2.2) {
        walkSpeed = 0; // the player is in the way
      } else {
        walkSpeed = 1.6;
        this.x += (wx / l) * walkSpeed * dt;
        this.z += (wz / l) * walkSpeed * dt;
        this.yaw += angleDiff(this.yaw, Math.atan2(wx, wz)) * Math.min(1, dt * 5);
      }
      this.y = world.collision.groundAt(this.x, this.z, this.y + 0.6);
    }
    if (this.state === 'greet') this.yaw += angleDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 4);

    // animation
    const t = this.time;
    let hop = 0, aL = 0, aR = 0, aLz = 0.25, aRz = -0.25, lL = 0, lR = 0, sway = 0, spin = 0;
    if (this.jumpT >= 0) {
      this.jumpT += dt;
      const k = Math.min(1, this.jumpT / 1.1);
      hop = Math.sin(k * Math.PI) * 0.6;
      aR = -3.0;
      aRz = -0.2;
      aL = -1.2;
      aLz = 0.8;
      lL = -0.4 * Math.sin(k * Math.PI);
      lR = -0.6 * Math.sin(k * Math.PI);
      if (this.jumpT > 1.1) this.jumpT = -1;
    } else if (this.state === 'down') {
      aLz = 1.3;
      aRz = -1.3;
    } else if (this.state === 'dance') {
      const b = t * 7;
      hop = Math.abs(Math.sin(b)) * 0.12;
      aL = -2.4 + Math.sin(b) * 0.6;
      aR = -0.4 - Math.sin(b) * 0.6;
      aLz = 0.5 + Math.sin(b * 0.5) * 0.3;
      aRz = -0.5 - Math.cos(b * 0.5) * 0.3;
      lL = Math.sin(b) * 0.35;
      lR = -Math.sin(b) * 0.35;
      sway = Math.sin(b * 0.5) * 0.18;
      const cyc = (t % 8) / 8; // a spin every few beats
      spin = cyc > 0.85 ? (cyc - 0.85) / 0.15 * Math.PI * 2 : 0;
    } else if (this.state === 'greet') {
      aR = -2.7;
      aRz = -0.4 - Math.sin(t * 9) * 0.35; // waving
      aL = 0.1;
      hop = Math.abs(Math.sin(t * 4)) * 0.05;
    } else {
      const p = t * walkSpeed * 3.6;
      lL = Math.sin(p) * 0.5;
      lR = -Math.sin(p) * 0.5;
      aL = -Math.sin(p) * 0.5;
      aR = Math.sin(p) * 0.5;
      hop = Math.abs(Math.sin(p)) * 0.05;
    }
    // on his back, feet toward where he was facing; tumbling while in the air
    const lie = this.lie;
    this.group.position.set(this.x, this.y + hop + lie * 0.32, this.z);
    this.group.rotation.set(-lie * Math.PI / 2 + (this.fly ? this.t * 9 : 0), this.yaw + spin, 0, 'YXZ');
    this.body.rotation.z = sway;
    this.armL.rotation.set(aL, 0, aLz);
    this.armR.rotation.set(aR, 0, aRz);
    this.legL.rotation.x = lL;
    this.legR.rotation.x = lR;
    if (this.spot) {
      this.spot.x = this.x;
      this.spot.y = this.y + 1;
      this.spot.z = this.z;
    }
  }

  _syncDyn(world, want) {
    if (want && !this.dyn) {
      this.dyn = world.dynamics.add({ kind: 'ped', x: this.x, z: this.z, y: this.y, yaw: 0, hx: 0.42, hz: 0.38, height: 2.1, vx: 0, vz: 0, solid: true, soft: true, ref: this });
    } else if (!want && this.dyn) {
      world.dynamics.remove(this.dyn);
      this.dyn = null;
    }
    if (this.dyn) {
      this.dyn.x = this.x;
      this.dyn.z = this.z;
      this.dyn.y = this.y;
      this.dyn.yaw = this.yaw;
    }
  }
}

// ── George P. Burdell ─────────────────────────────────────────────────────────────────────────
const BURDELL_SPOTS = [
  ['Tech Tower', 166, 368],
  ['Kessler Campanile', -150, 158],
  ['Price Gilbert Library', 68, 148],
  ['Bobby Dodd Stadium', 342, 355],
  ['Klaus', 32, -160],
  ['Tech Square', 694, -133],
  ['Kendeda Building', -278, -340],
  ['Ferst Center', -250, 66],
];
const ROTATE = 180; // seconds at one spot

class Burdell {
  constructor(world, crowd) {
    this.world = world;
    this.mesh = new THREE.Mesh(burdellGeometry(), vcMat());
    this.mesh.castShadow = true;
    this.puff = new THREE.Mesh(puffGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    this.puff.visible = false;
    world.scene.add(this.mesh, this.puff);
    this.spots = BURDELL_SPOTS.map(([name, x, z]) => {
      const p = pathPointNear(world, crowd.places, x, z);
      return { name, x: p.x, z: p.z, y: world.collision.groundAt(p.x, p.z) };
    });
    this.seen = new Set();
    this.rng = makeRng(1927); // the year he "enrolled"
    this.spot = -1;
    this.t = 0;
    this.hidden = 0;
    this.puffT = -1;
    this._move(world.player.pos);
  }

  /** Pick a new spot that is not right next to the player (preferring ones not yet seen). */
  _move(pl) {
    const options = [];
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      if (i === this.spot || Math.hypot(s.x - pl.x, s.z - pl.z) < 90) continue;
      options.push(i);
      if (!this.seen.has(i)) options.push(i, i);
    }
    if (!options.length) return;
    this.spot = options[Math.floor(this.rng() * options.length)];
    const s = this.spots[this.spot];
    this.mesh.position.set(s.x, s.y, s.z);
    this.mesh.visible = true;
    this.t = 0;
  }

  get count() {
    return this.seen.size;
  }

  update(dt, world) {
    const pl = world.player.pos;
    this.t += dt;
    if (this.puffT >= 0) {
      this.puffT += dt;
      const k = this.puffT / 1.2;
      this.puff.scale.setScalar(0.6 + k * 1.2);
      this.puff.material.opacity = Math.max(0, 1 - k);
      this.puff.position.y += dt * 0.4;
      if (k >= 1) {
        this.puffT = -1;
        this.puff.visible = false;
      }
    }
    if (!this.mesh.visible) {
      this.hidden -= dt;
      if (this.hidden <= 0) this._move(pl);
      return;
    }
    const s = this.spots[this.spot];
    const dx = pl.x - s.x, dz = pl.z - s.z;
    const d2 = dx * dx + dz * dz;
    if (this.t > ROTATE && d2 > 120 * 120) {
      this._move(pl);
      return;
    }
    // he keeps an eye on you
    if (d2 < 60 * 60) this.mesh.rotation.y += angleDiff(this.mesh.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 2);
    if (d2 < 7 * 7 && Math.abs(pl.y - s.y) < 6) this.vanish(s);
  }

  vanish(s) {
    this.mesh.visible = false;
    this.hidden = 45 + this.rng() * 30;
    this.puff.position.set(s.x, s.y, s.z);
    this.puff.visible = true;
    this.puff.material.opacity = 1;
    this.puffT = 0;
    bus.emit('sfx', { name: 'whoosh', volume: 0.7, x: s.x, z: s.z });
    if (!this.seen.has(this.spot)) {
      this.seen.add(this.spot);
      const n = this.seen.size, total = this.spots.length;
      bus.emit('achievement', {
        id: `burdell-${n}`,
        title: n === total ? 'The Man, The Myth' : 'Mystery Student',
        text: `George P. Burdell spotted (${n}/${total})${n === total ? ' — every hideout found!' : ''}`,
        icon: '🎩',
      });
    } else {
      bus.emit('toast', { text: 'Burdell slipped away again…', icon: '🎩', time: 2.5 });
    }
  }
}

// ── squirrels ─────────────────────────────────────────────────────────────────────────────────
const SQ_MAX = 8;
class Squirrels {
  constructor(world) {
    this.world = world;
    this.mesh = new THREE.InstancedMesh(squirrelGeometry(), vcMat(), SQ_MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    world.scene.add(this.mesh);
    this.list = [];
    for (let i = 0; i < SQ_MAX; i++) this.list.push({ on: false, x: 0, y: 0, z: 0, yaw: 0, state: 0, t: 0, hop: 0, tree: null, climb: 0 });
    this.trees = world.data.trees;
    this.rng = makeRng(31);
    this.spawnT = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this._up = new THREE.Vector3(0, 1, 0);
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  _spawn(pl) {
    const tr = this.trees;
    const n = tr.length / 2;
    if (!n) return;
    const col = this.world.collision;
    for (let attempt = 0; attempt < 20; attempt++) {
      const i = Math.floor(this.rng() * n);
      const tx = tr[i * 2], tz = tr[i * 2 + 1];
      const dx = tx - pl.x, dz = tz - pl.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 14 * 14 || d2 > 50 * 50) continue;
      const a = this.rng() * Math.PI * 2, r = 1 + this.rng() * 3;
      const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
      if (col.buildingAt(x, z)) continue;
      const s = this.list.find((q) => !q.on);
      if (!s) return;
      Object.assign(s, { on: true, x, z, y: col.groundAt(x, z), yaw: this.rng() * 6.28, state: 0, t: 0, hop: 0, tree: { x: tx, z: tz }, climb: 0 });
      return;
    }
  }

  update(dt, world) {
    const pl = world.player.pos;
    const pspeed = world.player.speed || 0;
    this.spawnT -= dt;
    let count = 0;
    for (const s of this.list) if (s.on) count++;
    if (this.spawnT <= 0 && count < 6) {
      this.spawnT = 1.5;
      this._spawn(pl);
    }
    const arr = this.mesh.instanceMatrix.array;
    let n = 0;
    const col = world.collision;
    for (const s of this.list) {
      if (!s.on) continue;
      s.t += dt;
      const dx = s.x - pl.x, dz = s.z - pl.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 75 * 75 || (s.state === 2 && s.climb > 7)) {
        s.on = false;
        continue;
      }
      let bob = 0;
      if (s.state === 0) {
        // nibbling, the occasional hop
        if (d2 < 36 || (pspeed > 4 && d2 < 144)) {
          s.state = 1;
          s.t = 0;
        } else if (s.hop > 0) {
          s.hop -= dt;
          s.x += Math.sin(s.yaw) * 1.6 * dt;
          s.z += Math.cos(s.yaw) * 1.6 * dt;
          bob = Math.abs(Math.sin(s.hop * 18)) * 0.06;
        } else if (this.rng() < dt * 0.4) {
          s.yaw += (this.rng() - 0.5) * 2.5;
          s.hop = 0.35;
        } else bob = Math.abs(Math.sin(s.t * 9)) * 0.012;
      } else if (s.state === 1) {
        // dart away from the player; scamper up the tree if one is close
        const l = Math.sqrt(d2) || 1;
        const tdx = s.tree.x - s.x, tdz = s.tree.z - s.z;
        const toTree = Math.hypot(tdx, tdz);
        const want = toTree < 5 && (tdx * dx + tdz * dz) > -1 ? Math.atan2(tdx, tdz) : Math.atan2(dx / l, dz / l);
        s.yaw += angleDiff(s.yaw, want) * Math.min(1, dt * 10);
        s.x += Math.sin(s.yaw) * 5.5 * dt;
        s.z += Math.cos(s.yaw) * 5.5 * dt;
        bob = Math.abs(Math.sin(s.t * 22)) * 0.1;
        if (toTree < 0.5) {
          s.state = 2;
          s.climb = 0;
        } else if (s.t > 2.5) {
          s.state = 0;
          s.t = 0;
        }
      } else {
        s.climb += dt * 2.2;
      }
      if (s.state !== 2) s.y = col.groundAt(s.x, s.z, s.y + 0.4);
      // matrix (climbing squirrels point up the trunk)
      this._v.set(s.x, s.y + bob + (s.state === 2 ? s.climb : 0), s.z);
      if (s.state === 2) this._q.setFromEuler(this._e.set(-Math.PI / 2, s.yaw, 0));
      else this._q.setFromAxisAngle(this._up, s.yaw);
      this._m.compose(this._v, this._q, this._s);
      this._m.toArray(arr, n * 16);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Specials {
  constructor(world, crowd, bubbles) {
    this.buzz = new Buzz(world, crowd, bubbles);
    this.burdell = new Burdell(world, crowd);
    this.squirrels = new Squirrels(world);
  }
  update(dt, world) {
    this.buzz.update(dt, world);
    this.burdell.update(dt, world);
    this.squirrels.update(dt, world);
  }
}
