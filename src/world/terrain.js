import * as THREE from 'three';

/**
 * Height field. The collision query and the rendered mesh use the exact same
 * triangulation, so anything placed with heightAt() sits on the visible ground.
 */
export class Terrain {
  constructor(meta, heightsInt16) {
    const g = meta.grid;
    this.x0 = g.x0;
    this.z0 = g.z0;
    this.nx = g.nx;
    this.nz = g.nz;
    this.cell = g.cell;
    this.inv = 1 / g.cell;
    this.h = new Float32Array(g.nx * g.nz);
    for (let i = 0; i < this.h.length; i++) this.h[i] = heightsInt16[i] * g.scale;
    this.maxX = this.x0 + (this.nx - 1) * this.cell;
    this.maxZ = this.z0 + (this.nz - 1) * this.cell;
  }

  /** Ground height (m) at world x,z. */
  heightAt(x, z) {
    let gx = (x - this.x0) * this.inv;
    let gz = (z - this.z0) * this.inv;
    if (gx < 0) gx = 0; else if (gx > this.nx - 1.0001) gx = this.nx - 1.0001;
    if (gz < 0) gz = 0; else if (gz > this.nz - 1.0001) gz = this.nz - 1.0001;
    const ix = gx | 0;
    const iz = gz | 0;
    const fx = gx - ix;
    const fz = gz - iz;
    const i = iz * this.nx + ix;
    const h = this.h;
    const hb = h[i + 1];
    const hc = h[i + this.nx];
    if (fx + fz <= 1) {
      const ha = h[i];
      return ha + (hb - ha) * fx + (hc - ha) * fz;
    }
    const hd = h[i + this.nx + 1];
    return hd + (hc - hd) * (1 - fx) + (hb - hd) * (1 - fz);
  }

  /** Surface normal (written to out: THREE.Vector3). */
  normalAt(x, z, out) {
    const e = 1.5;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    out.set(-hx, 2 * e, -hz).normalize();
    return out;
  }

  /** Signed grade (rise/run) along a horizontal direction; positive = uphill. */
  slopeAlong(x, z, dx, dz) {
    const e = 1.2;
    return (this.heightAt(x + dx * e, z + dz * e) - this.heightAt(x - dx * e, z - dz * e)) / (2 * e);
  }

  /** Chunked ground mesh. UVs map the whole field to 0..1 (for the painted ground texture). */
  buildMesh(material, chunkCells = 40) {
    const group = new THREE.Group();
    group.name = 'terrain';
    const { nx, nz, cell, x0, z0, h } = this;
    const spanX = (nx - 1) * cell;
    const spanZ = (nz - 1) * cell;
    for (let cz = 0; cz < nz - 1; cz += chunkCells) {
      for (let cx = 0; cx < nx - 1; cx += chunkCells) {
        const w = Math.min(chunkCells, nx - 1 - cx);
        const d = Math.min(chunkCells, nz - 1 - cz);
        const vw = w + 1;
        const vd = d + 1;
        const pos = new Float32Array(vw * vd * 3);
        const nor = new Float32Array(vw * vd * 3);
        const uv = new Float32Array(vw * vd * 2);
        let p = 0;
        let u = 0;
        for (let j = 0; j < vd; j++) {
          for (let i = 0; i < vw; i++) {
            const gx = cx + i;
            const gz = cz + j;
            const hh = h[gz * nx + gx];
            pos[p] = x0 + gx * cell;
            pos[p + 1] = hh;
            pos[p + 2] = z0 + gz * cell;
            const hl = h[gz * nx + Math.max(gx - 1, 0)];
            const hr = h[gz * nx + Math.min(gx + 1, nx - 1)];
            const hu = h[Math.max(gz - 1, 0) * nx + gx];
            const hd = h[Math.min(gz + 1, nz - 1) * nx + gx];
            const nxv = hl - hr;
            const nzv = hu - hd;
            const il = 1 / Math.hypot(nxv, 2 * cell, nzv);
            nor[p] = nxv * il;
            nor[p + 1] = 2 * cell * il;
            nor[p + 2] = nzv * il;
            p += 3;
            uv[u++] = (gx * cell) / spanX;
            uv[u++] = 1 - (gz * cell) / spanZ;
          }
        }
        const idx = new Uint32Array(w * d * 6);
        let k = 0;
        for (let j = 0; j < d; j++) {
          for (let i = 0; i < w; i++) {
            const a = j * vw + i;
            const b = a + 1;
            const c = a + vw;
            const dd = c + 1;
            idx[k++] = a; idx[k++] = c; idx[k++] = b;
            idx[k++] = b; idx[k++] = c; idx[k++] = dd;
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        const mesh = new THREE.Mesh(geo, material);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
    }
    return group;
  }
}
