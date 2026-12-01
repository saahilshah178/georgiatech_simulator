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

  /**
   * Chunked ground mesh with three levels of detail per chunk (full, 1/2 and 1/4 resolution).
   * UVs map the whole field to 0..1 (for the painted ground texture). Call updateLod() as the camera moves.
   */
  buildMesh(material, chunkCells = 40) {
    const group = new THREE.Group();
    group.name = 'terrain';
    this.chunks = [];
    const { nx, nz, cell, x0, z0 } = this;
    for (let cz = 0; cz < nz - 1; cz += chunkCells) {
      for (let cx = 0; cx < nx - 1; cx += chunkCells) {
        const w = Math.min(chunkCells, nx - 1 - cx);
        const d = Math.min(chunkCells, nz - 1 - cz);
        const meshes = [1, 2, 4].map((step, li) => {
          const mesh = new THREE.Mesh(this._chunkGeometry(cx, cz, w, d, step), material);
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.visible = li === 0;
          group.add(mesh);
          return mesh;
        });
        this.chunks.push({
          x: x0 + (cx + w / 2) * cell,
          z: z0 + (cz + d / 2) * cell,
          r: (Math.max(w, d) * cell) / 2,
          meshes,
          lod: 0,
        });
      }
    }
    return group;
  }

  /** Pick each chunk's level of detail from the camera position (cheap; call every frame). */
  updateLod(cam) {
    const chunks = this.chunks;
    if (!chunks) return;
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const dist = Math.hypot(cam.x - c.x, cam.z - c.z) - c.r;
      // hysteresis so chunks on a boundary do not flip-flop
      const lod = dist < (c.lod === 0 ? 330 : 290) ? 0 : dist < (c.lod <= 1 ? 780 : 720) ? 1 : 2;
      if (lod !== c.lod) {
        c.meshes[c.lod].visible = false;
        c.meshes[lod].visible = true;
        c.lod = lod;
      }
    }
  }

  _chunkGeometry(cx, cz, w, d, step) {
    const { nx, nz, cell, x0, z0, h } = this;
    const spanX = (nx - 1) * cell;
    const spanZ = (nz - 1) * cell;
    const axis = (n) => {
      const a = [];
      for (let i = 0; i < n; i += step) a.push(i);
      a.push(n);
      return a;
    };
    const xs = axis(w);
    const zs = axis(d);
    const vw = xs.length;
    const vd = zs.length;
    const skirtVerts = step > 1 ? 2 * (vw + vd) : 0;
    const count = vw * vd + skirtVerts;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    let p = 0;
    let u = 0;
    for (let j = 0; j < vd; j++) {
      for (let i = 0; i < vw; i++) {
        const gx = cx + xs[i];
        const gz = cz + zs[j];
        pos[p] = x0 + gx * cell;
        pos[p + 1] = h[gz * nx + gx];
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
    const idx = [];
    for (let j = 0; j < vd - 1; j++) {
      for (let i = 0; i < vw - 1; i++) {
        const a = j * vw + i;
        const b = a + 1;
        const c = a + vw;
        const dd = c + 1;
        idx.push(a, c, b, b, c, dd);
      }
    }
    if (step > 1) {
      // skirts: a dropped copy of the border hides cracks against neighbours at another level of detail
      const drop = 1.2 * step;
      let next = vw * vd;
      const border = (list) => {
        let prevTop = -1;
        let prevBot = -1;
        for (const top of list) {
          const bot = next++;
          pos[bot * 3] = pos[top * 3];
          pos[bot * 3 + 1] = pos[top * 3 + 1] - drop;
          pos[bot * 3 + 2] = pos[top * 3 + 2];
          nor[bot * 3] = nor[top * 3];
          nor[bot * 3 + 1] = nor[top * 3 + 1];
          nor[bot * 3 + 2] = nor[top * 3 + 2];
          uv[bot * 2] = uv[top * 2];
          uv[bot * 2 + 1] = uv[top * 2 + 1];
          if (prevTop >= 0) idx.push(prevTop, prevBot, top, top, prevBot, bot, prevTop, top, prevBot, top, bot, prevBot);
          prevTop = top;
          prevBot = bot;
        }
      };
      const row = (j) => xs.map((_, i) => j * vw + i);
      const col = (i) => zs.map((_, j) => j * vw + i);
      border(row(0));
      border(row(vd - 1));
      border(col(0));
      border(col(vw - 1));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }

  /**
   * Flat apron that continues the edge of the height field out to the horizon, so the world does not
   * end in a cliff. Plain colour; the fog hides it.
   */
  buildApron(material, reach = 3200) {
    const { nx, nz, cell, x0, z0, h } = this;
    const pos = [];
    const idx = [];
    const ring = [];
    // boundary vertices, clockwise
    for (let i = 0; i < nx; i++) ring.push([x0 + i * cell, h[i], z0, 0, -1]);
    for (let j = 1; j < nz; j++) ring.push([this.maxX, h[j * nx + nx - 1], z0 + j * cell, 1, 0]);
    for (let i = nx - 2; i >= 0; i--) ring.push([x0 + i * cell, h[(nz - 1) * nx + i], this.maxZ, 0, 1]);
    for (let j = nz - 2; j >= 1; j--) ring.push([x0, h[j * nx], z0 + j * cell, -1, 0]);
    const cx = (x0 + this.maxX) / 2;
    const cz = (z0 + this.maxZ) / 2;
    for (let k = 0; k < ring.length; k++) {
      const [x, y, z] = ring[k];
      // push outwards radially from the centre so corners fan out cleanly
      const dx = x - cx, dz = z - cz;
      const l = Math.hypot(dx, dz) || 1;
      pos.push(x, y, z, x + (dx / l) * reach, y, z + (dz / l) * reach);
    }
    const n = ring.length;
    for (let k = 0; k < n; k++) {
      const a = k * 2, b = ((k + 1) % n) * 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.name = 'apron';
    return mesh;
  }
}
