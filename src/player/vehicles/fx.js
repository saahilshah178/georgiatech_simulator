import * as THREE from 'three';

// Pooled puffs (exhaust smoke, radiator steam, dust) drawn as one InstancedMesh.

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export class Puffs {
  constructor(scene, count = 64) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, _c.set('#ffffff'));
    scene.add(this.mesh);
    this.n = count;
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.age = new Float32Array(count);
    this.life = new Float32Array(count); // 0 = free
    this.size = new Float32Array(count);
    this.next = 0;
    this.alive = 0;
  }

  /** Spawn one puff at (x,y,z) drifting with (vx,vy,vz). */
  emit(x, y, z, vx, vy, vz, size, life, color) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    if (this.life[i] === 0) this.alive++;
    this.p[i * 3] = x;
    this.p[i * 3 + 1] = y;
    this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx;
    this.v[i * 3 + 1] = vy;
    this.v[i * 3 + 2] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.mesh.setColorAt(i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.alive = 0;
    this.mesh.count = 0;
  }

  update(dt) {
    if (this.alive === 0) {
      this.mesh.count = 0;
      return;
    }
    let alive = 0;
    const drag = Math.exp(-1.8 * dt);
    for (let i = 0; i < this.n; i++) {
      const life = this.life[i];
      let k = 0;
      if (life > 0) {
        const a = (this.age[i] += dt);
        if (a >= life) this.life[i] = 0;
        else {
          alive++;
          const j = i * 3;
          this.v[j] *= drag;
          this.v[j + 2] *= drag;
          this.v[j + 1] = this.v[j + 1] * drag + 0.6 * dt;
          this.p[j] += this.v[j] * dt;
          this.p[j + 1] += this.v[j + 1] * dt;
          this.p[j + 2] += this.v[j + 2] * dt;
          const t = a / life;
          k = this.size[i] * (0.45 + t * 1.6) * (1 - t * t);
        }
      }
      _p.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]);
      _s.set(k, k, k);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    }
    this.alive = alive;
    this.mesh.count = alive > 0 ? this.n : 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
