// Tree crowns as solid shapes for the drone (world collision only knows the trunks).
// Broadleaf crowns are spheres, pines are cones, matching how src/world/vegetation.js places them.

const CELL = 16;

export class TreeCanopies {
  /** @param trees world.vegetation.trees: [{x, z, y, s, type}] */
  constructor(trees, bounds) {
    this.x0 = bounds.minX - CELL;
    this.z0 = bounds.minZ - CELL;
    this.cols = Math.ceil((bounds.maxX - this.x0) / CELL) + 2;
    this.rows = Math.ceil((bounds.maxZ - this.z0) / CELL) + 2;
    const n = trees.length;
    // per tree: x, z, centre / base y, radius, height (0 = sphere), top
    this.data = new Float32Array(n * 6);
    this.maxTop = -Infinity;
    const cellOf = new Int32Array(n);
    const counts = new Int32Array(this.cols * this.rows + 1);
    for (let i = 0; i < n; i++) {
      const t = trees[i];
      const o = i * 6;
      this.data[o] = t.x;
      this.data[o + 1] = t.z;
      if (t.type === 1) {
        this.data[o + 2] = t.y + 2.2 * t.s; // cone base
        this.data[o + 3] = 2.1 * t.s;
        this.data[o + 4] = 7.8 * t.s;
        this.data[o + 5] = this.data[o + 2] + this.data[o + 4];
      } else {
        const r = 3.3 * t.s;
        this.data[o + 2] = t.y + 2.4 * t.s + r * 0.75; // sphere centre
        this.data[o + 3] = r * 0.92;
        this.data[o + 4] = 0;
        this.data[o + 5] = this.data[o + 2] + r * 0.92;
      }
      if (this.data[o + 5] > this.maxTop) this.maxTop = this.data[o + 5];
      const c = this._cell(t.x, t.z);
      cellOf[i] = c;
      if (c >= 0) counts[c + 1]++;
    }
    // compressed cell lists
    for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1];
    this.start = counts;
    this.items = new Int32Array(n);
    const fill = counts.slice();
    for (let i = 0; i < n; i++) if (cellOf[i] >= 0) this.items[fill[cellOf[i]]++] = i;
    this.hit = { hit: false, nx: 0, ny: 0, nz: 0, depth: 0 };
  }

  _cell(x, z) {
    const c = Math.floor((x - this.x0) / CELL);
    const r = Math.floor((z - this.z0) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  /**
   * Push a sphere (centre p.x, p.y + cy, p.z, radius rad) out of any crown it overlaps. Mutates p.
   * Returns a shared {hit, nx, ny, nz, depth} for the deepest contact.
   */
  push(p, cy, rad) {
    const h = this.hit;
    h.hit = false;
    h.depth = 0;
    const py = p.y + cy;
    if (py - rad > this.maxTop) return h;
    const c0 = Math.floor((p.x - this.x0) / CELL) - 1;
    const r0 = Math.floor((p.z - this.z0) / CELL) - 1;
    const D = this.data;
    for (let r = r0; r <= r0 + 2; r++) {
      if (r < 0 || r >= this.rows) continue;
      for (let c = c0; c <= c0 + 2; c++) {
        if (c < 0 || c >= this.cols) continue;
        const ci = r * this.cols + c;
        for (let k = this.start[ci]; k < this.start[ci + 1]; k++) {
          const o = this.items[k] * 6;
          const y = p.y + cy;
          if (y - rad > D[o + 5]) continue;
          const dx = p.x - D[o], dz = p.z - D[o + 1];
          let nx, ny, nz, depth;
          if (D[o + 4] === 0) {
            const dy = y - D[o + 2];
            const d2 = dx * dx + dy * dy + dz * dz;
            const rr = D[o + 3] + rad;
            if (d2 >= rr * rr) continue;
            const d = Math.sqrt(d2) || 1e-4;
            nx = dx / d; ny = dy / d; nz = dz / d;
            depth = rr - d;
          } else {
            // cone: radius shrinks linearly from the base to the tip; push sideways, or up off the tip
            const u = (y - D[o + 2]) / D[o + 4];
            if (u < -0.05 || u > 1) continue;
            const cr = D[o + 3] * (1 - Math.max(0, u)) + rad;
            const d2 = dx * dx + dz * dz;
            if (d2 >= cr * cr) continue;
            const d = Math.sqrt(d2) || 1e-4;
            const side = cr - d;
            const up = D[o + 5] - (y - rad);
            if (up < side) {
              nx = 0; ny = 1; nz = 0;
              depth = up;
            } else {
              nx = dx / d; ny = 0; nz = dz / d;
              depth = side;
            }
          }
          p.x += nx * depth;
          p.y += ny * depth;
          p.z += nz * depth;
          if (depth > h.depth) {
            h.hit = true;
            h.depth = depth;
            h.nx = nx;
            h.ny = ny;
            h.nz = nz;
          }
        }
      }
    }
    return h;
  }
}
