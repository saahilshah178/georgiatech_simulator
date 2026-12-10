// The way between the buildings where no footpath leads: shortest paths over a 1 m grid of open
// ground, searched on demand, for something of a given width. GTPD officers on foot use it to get
// through gaps the footpath graph doesn't know, like the slots between the stands into the stadium
// bowl; without it they run at the wall and give up.
//
// The grid is a window that follows the search; each cell is tested the first time a search touches it.

const N = 512; // cells a side (m)
const NEAR_COST = 2.5; // a cell within 2 m of a wall costs this much more, so routes keep off walls where they can
const HEAP = 1 << 16;
const KNOWN = 1, OPEN = 2, NEAR_KNOWN = 4, NEAR = 8;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export class Overland {
  /**
   * `fit`: m clear all round a cell centre to pass; `height` / `stepUp` / `walkIn` as for
   * Collision.blockedAt (walkIn: through open doors into walkable interiors, on their floors).
   */
  constructor(world, { fit = 0.42, height = 1.8, stepUp = 0.65, walkIn = false } = {}) {
    this.world = world;
    this.walkIn = walkIn;
    this.fit = fit;
    this.height = height;
    this.stepUp = stepUp;
    this.x0 = NaN;
    this.z0 = NaN;
    this.flags = null;
  }

  _alloc() {
    this.flags = new Uint8Array(N * N);
    this.dist = new Float32Array(N * N);
    this.from = new Int8Array(N * N); // the step (index into DX / DZ) that reached each cell, -1 at the source
    this.seen = new Uint32Array(N * N);
    this.heap = new Int32Array(HEAP);
    this.keys = new Float32Array(HEAP);
    this.stamp = 0;
  }

  /** Put the window where both ends of a search sit `edge` m inside it. False if they are too far apart. */
  _frame(ax, az, bx, bz, edge) {
    if (Math.abs(ax - bx) > N - 2 * edge || Math.abs(az - bz) > N - 2 * edge) return false;
    if (!this.flags) this._alloc();
    const inside = (x, z) => x > this.x0 + edge && x < this.x0 + N - edge && z > this.z0 + edge && z < this.z0 + N - edge;
    if (inside(ax, az) && inside(bx, bz)) return true;
    this.x0 = Math.round((ax + bx) / 2 - N / 2);
    this.z0 = Math.round((az + bz) / 2 - N / 2);
    this.flags.fill(0);
    return true;
  }

  /** Does it fit with its centre on this cell? */
  _open(c) {
    const f = this.flags[c];
    if (f & KNOWN) return (f & OPEN) !== 0;
    const col = this.world.collision;
    const x = this.x0 + (c % N) + 0.5, z = this.z0 + ((c / N) | 0) + 0.5;
    let y = this.world.terrain.heightAt(x, z);
    const walkIn = this.walkIn;
    // in a walkable interior the cell is on the room's floor; everywhere else the terrain, as before
    const I = walkIn ? col.buildingAt(x, z)?.interior : null;
    if (I) {
      const f = I.floorAt(x, z, y, I.floorY + 0.05);
      if (f === f) y = f;
    }
    const fit = this.fit, h = this.height, up = this.stepUp;
    let open = !col.blockedAt(x, z, y, h, up, walkIn);
    for (let k = 0; k < 8 && open; k++) {
      const s = k < 4 ? fit : fit * 0.7071;
      open = !col.blockedAt(x + DX[k] * s, z + DZ[k] * s, y, h, up, walkIn);
    }
    this.flags[c] = f | KNOWN | (open ? OPEN : 0);
    return open;
  }

  /** Is there a wall within two cells of this one? */
  _near(c) {
    const f = this.flags[c];
    if (f & NEAR_KNOWN) return (f & NEAR) !== 0;
    const cx = c % N, cz = (c / N) | 0;
    let near = false;
    for (let k = 0; k < 8 && !near; k++) {
      const x = cx + DX[k] * 2, z = cz + DZ[k] * 2;
      near = x < 0 || z < 0 || x >= N || z >= N || !this._open(z * N + x);
    }
    this.flags[c] |= NEAR_KNOWN | (near ? NEAR : 0);
    return near;
  }

  /** The cell at (x, z), or the nearest open one within 3 m; -1 if there is none. */
  _cell(x, z) {
    const cx = Math.floor(x - this.x0), cz = Math.floor(z - this.z0);
    let best = -1, bd = Infinity;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const d = dx * dx + dz * dz;
        const ix = cx + dx, iz = cz + dz;
        if (d >= bd || ix < 0 || iz < 0 || ix >= N || iz >= N || !this._open(iz * N + ix)) continue;
        bd = d;
        best = iz * N + ix;
      }
    }
    return best;
  }

  /** A* from cell `src` to `target`. Returns `target`, or -1 if it gave up after `maxPops` cells. */
  _flood(src, target, maxPops) {
    const { dist, from, seen, heap, keys } = this;
    const stamp = (this.stamp += 2);
    const tx = target % N, tz = (target / N) | 0;
    // octile distance to the target: never more than the real cost, so the first path found is the shortest
    const h = (x, z) => {
      const ax = Math.abs(x - tx), az = Math.abs(z - tz);
      return Math.max(ax, az) + 0.4142 * Math.min(ax, az);
    };
    let n = 0;
    const push = (c, d) => {
      if (n >= HEAP) return;
      let i = n++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= d) break;
        heap[i] = heap[p];
        keys[i] = keys[p];
        i = p;
      }
      heap[i] = c;
      keys[i] = d;
    };
    dist[src] = 0;
    from[src] = -1;
    seen[src] = stamp;
    push(src, 0);
    for (let pops = 0; n > 0 && pops < maxPops; pops++) {
      const c = heap[0];
      n--;
      if (n > 0) {
        const lc = heap[n], lk = keys[n];
        let i = 0;
        for (;;) {
          let k = i * 2 + 1;
          if (k >= n) break;
          if (k + 1 < n && keys[k + 1] < keys[k]) k++;
          if (keys[k] >= lk) break;
          heap[i] = heap[k];
          keys[i] = keys[k];
          i = k;
        }
        heap[i] = lc;
        keys[i] = lk;
      }
      if (seen[c] === stamp + 1) continue;
      seen[c] = stamp + 1;
      const cx = c % N, cz = (c / N) | 0;
      const d = dist[c];
      if (c === target) return c;
      for (let k = 0; k < 8; k++) {
        const x = cx + DX[k], z = cz + DZ[k];
        if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const q = z * N + x;
        if (seen[q] === stamp + 1 || !this._open(q)) continue;
        // no squeezing diagonally past a corner
        if (k >= 4 && (!this._open(cz * N + x) || !this._open(z * N + cx))) continue;
        const nd = d + (k < 4 ? 1 : 1.4142) * (this._near(q) ? NEAR_COST : 1);
        if (seen[q] >= stamp && dist[q] <= nd) continue;
        seen[q] = stamp;
        dist[q] = nd;
        from[q] = k;
        push(q, nd + h(x, z));
      }
    }
    return -1;
  }

  /** Write the cells from `c` back to the flood's source into `out` as x, z, every third one. */
  _trace(c, out) {
    let n = 0;
    for (let i = 0; n + 2 <= out.length; i++) {
      const k = this.from[c];
      if (i % 3 === 0 || k < 0) {
        out[n++] = this.x0 + (c % N) + 0.5;
        out[n++] = this.z0 + ((c / N) | 0) + 0.5;
      }
      if (k < 0) break;
      c -= DX[k] + DZ[k] * N;
    }
    return n;
  }

  /** The way from (fx, fz) to (tx, tz) over open ground, (fx, fz) end first; 0 if none is found nearby. */
  between(fx, fz, tx, tz, out) {
    if (!this._frame(fx, fz, tx, tz, 60)) return 0;
    const src = this._cell(tx, tz), dst = this._cell(fx, fz);
    if (src < 0 || dst < 0) return 0;
    const end = this._flood(src, dst, 30000);
    return end < 0 ? 0 : this._trace(end, out);
  }
}
