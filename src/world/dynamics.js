// Registry of moving obstacles (cars, buses, NPC riders, pedestrians, ...).
// Systems register a plain object and keep its fields up to date every frame:
//
//   { kind:'car'|'bus'|'bike'|'scooter'|'ped'|..., x, z, y, yaw, hx (half width), hz (half length),
//     height, vx, vz, solid:true, ref }
//
// The player (and anything else) queries overlaps with overlapCircle().

export class Dynamics {
  constructor() {
    this.list = [];
    this._hits = [];
    this._pool = [];
  }

  add(obj) {
    obj.solid = obj.solid !== false;
    obj.vx = obj.vx || 0;
    obj.vz = obj.vz || 0;
    obj.height = obj.height || 1.6;
    this.list.push(obj);
    return obj;
  }

  remove(obj) {
    const i = this.list.indexOf(obj);
    if (i >= 0) {
      this.list[i] = this.list[this.list.length - 1];
      this.list.pop();
    }
  }

  /**
   * Oriented boxes overlapping a circle. Returns a shared array of
   * {obj, nx, nz (push direction for the circle), depth}.
   * `ignore` is skipped (e.g. the object the caller owns).
   */
  overlapCircle(x, z, r, y = 0, height = 1.8, ignore = null) {
    const hits = this._hits;
    for (let i = 0; i < hits.length; i++) this._pool.push(hits[i]);
    hits.length = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === ignore || !o.solid) continue;
      const dx = x - o.x;
      const dz = z - o.z;
      const reach = r + o.hx + o.hz;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      if (y > o.y + o.height || y + height < o.y) continue;
      // into the box frame (box forward = +z rotated by yaw)
      const c = Math.cos(o.yaw);
      const s = Math.sin(o.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const qx = lx < -o.hx ? -o.hx : lx > o.hx ? o.hx : lx;
      const qz = lz < -o.hz ? -o.hz : lz > o.hz ? o.hz : lz;
      let ex = lx - qx;
      let ez = lz - qz;
      let d2 = ex * ex + ez * ez;
      let depth;
      if (d2 > r * r) continue;
      if (d2 < 1e-8) {
        // centre is inside the box: push out through the nearest face
        const px = o.hx - Math.abs(lx);
        const pz = o.hz - Math.abs(lz);
        if (px < pz) {
          ex = lx < 0 ? -1 : 1;
          ez = 0;
          depth = px + r;
        } else {
          ex = 0;
          ez = lz < 0 ? -1 : 1;
          depth = pz + r;
        }
      } else {
        const d = Math.sqrt(d2);
        ex /= d;
        ez /= d;
        depth = r - d;
      }
      const h = this._pool.pop() || {};
      h.obj = o;
      h.nx = ex * c + ez * s;
      h.nz = -ex * s + ez * c;
      h.depth = depth;
      hits.push(h);
    }
    return hits;
  }

  /** Objects whose centre is within r of (x,z). Fills and returns `out`. */
  near(x, z, r, out = []) {
    out.length = 0;
    const r2 = r * r;
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i];
      const dx = o.x - x;
      const dz = o.z - z;
      if (dx * dx + dz * dz <= r2) out.push(o);
    }
    return out;
  }
}
