import * as THREE from 'three';

// Wind streaks at speed: a fixed pool of motes hanging still in the air around the flight path.
// The player rushes past them, and each is drawn as a short line along the velocity, so they read
// as speed lines. One draw call, additive, no allocations per frame.

const COUNT = 32;
const START = 16; // m/s: streaks start to show
const FULL = 40; // m/s: full strength

export class SpeedLines {
  constructor(scene) {
    this.pts = new Float32Array(COUNT * 3);
    this.alive = new Uint8Array(COUNT);
    const pos = new Float32Array(COUNT * 2 * 3);
    const col = new Float32Array(COUNT * 2 * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(pos, 3);
    this.colAttr = new THREE.BufferAttribute(col, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.mesh = new THREE.LineSegments(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.strength = 0;
  }

  clear() {
    this.alive.fill(0);
    this.strength = 0;
    this.mesh.visible = false;
  }

  _spawn(i, cam, vx, vy, vz, inv, near) {
    // somewhere ahead along the flight path, off to the side of the camera's view line
    const ux = vx * inv, uy = vy * inv, uz = vz * inv;
    let ax = -uz, ay = 0, az = ux; // a perpendicular
    const al = Math.hypot(ax, az);
    if (al < 1e-3) { ax = 1; az = 0; } else { ax /= al; az /= al; }
    const bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax; // second perpendicular
    const ang = Math.random() * Math.PI * 2;
    const r = 2.5 + Math.random() * 6;
    const ahead = near ? 2 + Math.random() * 30 : 18 + Math.random() * 16;
    const ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
    const o = i * 3;
    this.pts[o] = cam.x + ux * ahead + ax * ca + bx * sa;
    this.pts[o + 1] = cam.y + uy * ahead + ay * ca + by * sa;
    this.pts[o + 2] = cam.z + uz * ahead + az * ca + bz * sa;
    this.alive[i] = 1;
  }

  update(dt, cam, vel) {
    const sp = vel.length();
    const target = Math.max(0, Math.min(1, (sp - START) / (FULL - START)));
    this.strength += (target - this.strength) * Math.min(1, dt * 4);
    if (this.strength < 0.02) {
      if (this.mesh.visible) this.clear();
      return;
    }
    this.mesh.visible = true;
    const inv = 1 / Math.max(sp, 1e-3);
    const ux = vel.x * inv, uy = vel.y * inv, uz = vel.z * inv;
    const len = Math.min(6, sp * 0.07);
    const pos = this.posAttr.array;
    const col = this.colAttr.array;
    const fresh = !this.alive[0];
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3;
      if (!this.alive[i]) this._spawn(i, cam, vel.x, vel.y, vel.z, inv, fresh);
      const dx = this.pts[o] - cam.x, dy = this.pts[o + 1] - cam.y, dz = this.pts[o + 2] - cam.z;
      const along = dx * ux + dy * uy + dz * uz;
      if (along < 0.5 || along > 40) {
        this._spawn(i, cam, vel.x, vel.y, vel.z, inv, false);
      }
      const px = this.pts[o], py = this.pts[o + 1], pz = this.pts[o + 2];
      const q = i * 6;
      pos[q] = px; pos[q + 1] = py; pos[q + 2] = pz;
      pos[q + 3] = px - ux * len; pos[q + 4] = py - uy * len; pos[q + 5] = pz - uz * len;
      // fade in with distance so streaks do not pop
      const fade = Math.min(1, (40 - along) / 12) * this.strength * 0.4;
      col[q] = col[q + 1] = col[q + 2] = fade;
      col[q + 3] = col[q + 4] = col[q + 5] = 0;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }
}
