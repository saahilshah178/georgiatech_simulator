// Smoke bombs (X): tossed a few metres ahead on foot (you stand in the edge of it), dropped behind you on wheels. Each one bursts into
// a cloud that GTPD can't see through: a unit, officer or helicopter whose line of sight to the player
// crosses a cloud loses it, officers caught inside stagger about coughing, and a burst near the player
// sends the search to the smoke instead of after them and blinds the helicopters for a few seconds
// (src/traffic/police.js listens for 'smoke:burst').
// You carry MAX; each one thrown comes back RELOAD seconds later, one at a time.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';

export const MAX = 5;
export const RELOAD = 14; // s for one bomb to come back
const GAP = 0.8; // s between throws
const R = 10; // m: a cloud at full size
const GROW = 1; // s to full size
const LIFE = 22; // s at full size
const FADE = 5; // s to thin out and vanish
const TALL = 0.5; // the cloud stands this much of its radius high above its middle, so it hides you from above too
const PUFFS = 14;
const MAX_CLOUDS = MAX + 1;
const GRAVITY = 18;
const NO_THROW = new Set(['drone', 'busride', 'tumble']);
const ON_WHEELS = new Set(['scooter', 'bike', 'wreck', 'car']);

const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _c = new THREE.Color();

export class SmokeBombs {
  constructor(world) {
    this.world = world;
    this.count = MAX;
    this.reload = 0; // s until the next bomb is back
    this._gap = 0;
    this.cans = [];
    this.clouds = [];
    for (let i = 0; i < MAX_CLOUDS; i++) {
      this.cans.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 });
      const puffs = [];
      for (let k = 0; k < PUFFS; k++) puffs.push({ ox: 0, oy: 0, oz: 0, s: 1, spin: 0, shade: 1 });
      this.clouds.push({ active: false, x: 0, y: 0, z: 0, t: 0, r: 0, puffs });
    }
    this._build();
  }

  _build() {
    // a soft round puff drawn once into a small canvas (no image files); an alpha map is read from
    // the green channel, so the falloff is painted in grey on black
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, '#e6e6e6');
    grad.addColorStop(0.4, '#b0b0b0');
    grad.addColorStop(0.75, '#404040');
    grad.addColorStop(1, '#000');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a3d42, alphaMap: tex, transparent: true, depthWrite: false });
    this.puffMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX_CLOUDS * PUFFS);
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CLOUDS * PUFFS * 3), 3);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.castShadow = false;
    this.puffMesh.renderOrder = 5;
    this.puffMesh.count = 0;
    this.canMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), new THREE.MeshLambertMaterial({ color: 0x4a5560 }), MAX_CLOUDS);
    this.canMesh.frustumCulled = false;
    this.canMesh.count = 0;
    this.world.scene.add(this.puffMesh, this.canMesh);
  }

  /** Throw one if there is one to throw. True if it went. */
  throw() {
    const w = this.world;
    const pl = w.player;
    const police = w.traffic?.police;
    if (this.count <= 0 || this._gap > 0 || pl.locked || NO_THROW.has(pl.modeName) || pl.mode?.busy || police?.seq) {
      if (this.count <= 0 && this._gap <= 0) {
        this._gap = GAP;
        bus.emit('toast', { text: `Out of smoke. Next one in ${Math.ceil(this.reload)} s`, icon: '💨', time: 1.6 });
      }
      return false;
    }
    const can = this.cans.find((c) => !c.active);
    if (!can) return false;
    const p = pl.pos;
    can.active = true;
    can.t = 0;
    if (ON_WHEELS.has(pl.modeName)) {
      // out of the window: it lands behind the ride, between you and whoever is following
      const hx = Math.sin(pl.heading), hz = Math.cos(pl.heading);
      can.x = p.x - hx * 2.2;
      can.z = p.z - hz * 2.2;
      can.y = p.y + 1;
      can.vx = pl.vel.x * 0.35 - hx * 3;
      can.vz = pl.vel.z * 0.35 - hz * 3;
      can.vy = 2;
    } else {
      w.camera.getWorldDirection(_dir);
      const l = Math.hypot(_dir.x, _dir.z) || 1;
      const hx = _dir.x / l, hz = _dir.z / l;
      can.x = p.x + hx * 0.5;
      can.z = p.z + hz * 0.5;
      can.y = p.y + 1.5;
      can.vx = pl.vel.x * 0.5 + hx * 6;
      can.vz = pl.vel.z * 0.5 + hz * 6;
      can.vy = 4.5;
    }
    if (this.count === MAX) this.reload = RELOAD;
    this.count--;
    this._gap = GAP;
    bus.emit('sfx', { name: 'whoosh', volume: 0.5, rate: 1.6 });
    bus.emit('smoke:thrown', { left: this.count });
    return true;
  }

  _burst(x, y, z) {
    const cl = this.clouds.find((c) => !c.active) || this.clouds.reduce((a, b) => (a.t > b.t ? a : b));
    cl.active = true;
    cl.x = x;
    cl.y = y;
    cl.z = z;
    cl.t = 0;
    cl.r = 0;
    for (const f of cl.puffs) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random());
      f.ox = Math.sin(a) * d * 0.75;
      f.oz = Math.cos(a) * d * 0.75;
      f.oy = 0.1 + Math.random() * 0.8;
      f.s = 0.75 + Math.random() * 0.6;
      f.spin = Math.random() * 6.28;
      f.shade = 0.8 + Math.random() * 0.2;
    }
    bus.emit('sfx', { name: 'smoke', volume: 1, x, z });
    bus.emit('smoke:burst', { x, y, z, r: R });
  }

  /** How big a cloud is right now (m): grows, holds, then thins out. */
  _radius(cl) {
    if (cl.t < GROW) return R * (1 - (1 - cl.t / GROW) ** 2);
    if (cl.t < GROW + LIFE) return R;
    return R * Math.max(0, 1 - (cl.t - GROW - LIFE) / FADE);
  }

  /** Is (x, y, z) inside a cloud thick enough to hide in? */
  inside(x, y, z) {
    for (const cl of this.clouds) {
      if (!cl.active || cl.r < 2) continue;
      const r = cl.r * 0.85;
      const dy = Math.max(0, Math.abs(y - (cl.y + r * TALL)) - r * TALL);
      if ((x - cl.x) ** 2 + (z - cl.z) ** 2 + dy * dy < r * r) return true;
    }
    return false;
  }

  /** Does the sight line from a to b pass through smoke? */
  blocks(a, b) {
    for (const cl of this.clouds) {
      if (!cl.active || cl.r < 2) continue;
      const r = cl.r * 0.85;
      const cy = cl.y + r * TALL;
      // nearest point on the segment to the cloud's centre
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const len2 = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cl.x - a.x) * dx + (cy - a.y) * dy + (cl.z - a.z) * dz) / len2));
      const px = a.x + dx * t - cl.x, py = (a.y + dy * t - cy) * 1.15, pz = a.z + dz * t - cl.z;
      if (px * px + py * py + pz * pz < r * r) return true;
    }
    return false;
  }

  get any() {
    for (const cl of this.clouds) if (cl.active) return true;
    return false;
  }

  update(dt) {
    const w = this.world;
    if (w.started && !w.paused && input.pressed('KeyX')) this.throw();
    this._gap -= dt;
    if (this.count < MAX) {
      this.reload -= dt;
      if (this.reload <= 0) {
        this.count++;
        this.reload = this.count < MAX ? RELOAD : 0;
      }
    }
    const col = w.collision;
    for (const can of this.cans) {
      if (!can.active) continue;
      can.t += dt;
      can.vy -= GRAVITY * dt;
      const nx = can.x + can.vx * dt, nz = can.z + can.vz * dt;
      // a can thrown indoors flies in the room, bouncing off its walls rather than the building's
      if (col.solidAt(nx, nz, can.y - 0.3) || (col.interiorAt(nx, nz, can.y - 0.3)?.blockedAt(nx, nz, can.y - 0.3, 0.6, 0.1, 0.1))) {
        can.vx *= -0.3;
        can.vz *= -0.3;
      } else {
        can.x = nx;
        can.z = nz;
      }
      can.y += can.vy * dt;
      const gy = col.groundAt(can.x, can.z, can.y + 0.5, 0.6);
      if (can.y <= gy + 0.08 || can.t > 1.6) {
        can.active = false;
        this._burst(can.x, Math.max(gy, can.y - 0.5), can.z);
      }
    }
    for (const cl of this.clouds) {
      if (!cl.active) continue;
      cl.t += dt;
      cl.r = this._radius(cl);
      if (cl.t > GROW + LIFE + FADE) cl.active = false;
    }
    this._render();
  }

  _render() {
    const cam = this.world.camera;
    const P = this.puffMesh;
    let n = 0;
    for (const cl of this.clouds) {
      if (!cl.active) continue;
      const fade = cl.t > GROW + LIFE ? cl.r / R : 1;
      for (const f of cl.puffs) {
        // puffs drift up and outward as the cloud ages; each is a billboard turned to face the camera
        const rise = Math.min(1.5, cl.t * 0.08);
        _p.set(cl.x + f.ox * cl.r, cl.y + f.oy * cl.r * 0.75 + rise, cl.z + f.oz * cl.r);
        const s = Math.max(0.01, cl.r * f.s * (0.9 + 0.25 * fade));
        _q.copy(cam.quaternion);
        _s.set(s, s, s);
        _m.compose(_p, _q, _s);
        P.setMatrixAt(n, _m);
        _c.setScalar(f.shade);
        P.setColorAt(n, _c);
        n++;
      }
    }
    P.count = n;
    P.visible = n > 0;
    if (n) {
      P.instanceMatrix.needsUpdate = true;
      P.instanceColor.needsUpdate = true;
    }
    const C = this.canMesh;
    let k = 0;
    for (const can of this.cans) {
      if (!can.active) continue;
      _p.set(can.x, can.y, can.z);
      _q.setFromAxisAngle(_s.set(1, 0, 0), can.t * 14);
      _m.compose(_p, _q, _s.set(1, 1, 1));
      C.setMatrixAt(k++, _m);
    }
    C.count = k;
    C.visible = k > 0;
    if (k) C.instanceMatrix.needsUpdate = true;
  }

  /** For the HUD: bombs in hand, and seconds until the next one is back. */
  hud() {
    return { count: this.count, max: MAX, wait: this.count < MAX ? this.reload : 0 };
  }
}
