import { pointInRing } from '../../core/math.js';

// What you bump into inside a walkable interior. Built once at boot from the interior spec
// (prepare.js) and always present, but only callers that opt in (`walkIn`: the player on foot,
// GTPD officers on foot) ever see it: for everyone else the building stays the solid block it was.
//
// Inside the room or in a doorway's "throat" the building's own footprint stops pushing a walk-in
// body out, and this takes over: the room's walls with gaps at the doors, short stubs of the outer
// wall either side of each door, columns, counters, tables and sofas. Chairs and stools are not solid.
// An interior may have wings (a corridor off a lobby): more outlines on the same floor, each with
// its own ceiling. The first area is the main room.

const _o = { x: 0, z: 0 };

export class InteriorCollider {
  /**
   * @param {object} o
   *   ring    room outline (world x/z, flat array)
   *   floorY, ceilY
   *   building  the building record the room is in
   */
  constructor({ ring, floorY, ceilY, building }) {
    this.ring = ring;
    this.floorY = floorY;
    this.ceilY = ceilY;
    this.building = building;
    this.areas = [{ ring, ceilY, index: 0 }];
    this.segs = []; // {ax, az, bx, bz, y0, y1, ht, nx, nz, room}
    this.boxes = []; // {cx, cz, c, s, hx, hz, y0, y1}
    this.circles = []; // {x, z, r, y0, y1}
    this.throats = []; // {cx, cz, ux, uz, nx, nz, hw, inD, outD}
    this.minX = this.minZ = Infinity;
    this.maxX = this.maxZ = -Infinity;
    this._grow(ring);
  }

  _grow(ring) {
    for (let i = 0; i < ring.length; i += 2) {
      this.minX = Math.min(this.minX, ring[i] - 3); this.maxX = Math.max(this.maxX, ring[i] + 3);
      this.minZ = Math.min(this.minZ, ring[i + 1] - 3); this.maxZ = Math.max(this.maxZ, ring[i + 1] + 3);
    }
  }

  /** A wing on the room's floor: another outline with its own ceiling. Returns its index. */
  addArea(ring, ceilY) {
    this.areas.push({ ring, ceilY, index: this.areas.length });
    this._grow(ring);
    return this.areas.length - 1;
  }

  /** The area (main room or wing) that holds (x, z), or null. */
  areaAt(x, z) {
    if (!this.near(x, z)) return null;
    for (const a of this.areas) if (pointInRing(x, z, a.ring)) return a;
    return null;
  }

  /** The ceiling over (x, z): its area's, or the main room's (doorways). */
  ceilAt(x, z) {
    const a = this.areaAt(x, z);
    return a ? a.ceilY : this.ceilY;
  }

  /** A wall from a to b (world x/z), `ht` half its thickness, standing from y0 to y1. */
  addSeg(ax, az, bx, bz, y0, y1, ht = 0.04) {
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.02) return;
    this.segs.push({ ax, az, bx, bz, y0, y1, ht, dx: (bx - ax) / l, dz: (bz - az) / l, len: l });
  }

  /** An oriented box: centre, local x axis (c, s), half sizes, bottom and top. */
  addBox(cx, cz, c, s, hx, hz, y0, y1) {
    this.boxes.push({ cx, cz, c, s, hx, hz, y0, y1 });
  }

  addCircle(x, z, r, y0, y1) {
    this.circles.push({ x, z, r, y0, y1 });
  }

  /** A doorway: centre on the facade line, along-wall unit (ux, uz), outward normal, half width, depth inside / outside. */
  addThroat(cx, cz, ux, uz, nx, nz, hw, inD, outD) {
    this.throats.push({ cx, cz, ux, uz, nx, nz, hw, inD, outD });
  }

  near(x, z) {
    return x > this.minX && x < this.maxX && z > this.minZ && z < this.maxZ;
  }

  inRing(x, z) {
    return !!this.areaAt(x, z);
  }

  /** Which throat (doorway) holds (x, z); `inside` limits it to the part behind the facade line. */
  _throat(x, z, inside = false) {
    for (const t of this.throats) {
      const dx = x - t.cx, dz = z - t.cz;
      const a = dx * t.ux + dz * t.uz, n = dx * t.nx + dz * t.nz;
      if (Math.abs(a) <= t.hw && n >= -t.inD && n <= (inside ? 0 : t.outD)) return t;
    }
    return null;
  }

  /** Is a body with its feet at y standing in the room (between floor and ceiling)? */
  inRoom(x, z, y) {
    if (y <= this.floorY - 0.8) return false;
    const a = this.areaAt(x, z);
    return !!a && y < a.ceilY - 0.3;
  }

  /** True where this interior, not the building's footprint, decides what a walk-in body hits. */
  claims(x, z, feet) {
    if (feet < this.floorY - 0.9 || !this.near(x, z)) return false;
    const a = this.areaAt(x, z);
    if (a) return feet <= a.ceilY - 0.6;
    return feet <= this.ceilY - 0.6 && !!this._throat(x, z);
  }

  /** Walkable height at (x, z) for a body whose feet are at most at `limit`: the floor or a box top; NaN outside. */
  floorAt(x, z, y, limit) {
    if (y < this.floorY - 1.5 || !this.near(x, z)) return NaN;
    const a = this.areaAt(x, z);
    if (!a && !this._throat(x, z, true)) return NaN;
    if (y >= (a ? a.ceilY : this.ceilY) - 0.2) return NaN;
    let h = this.floorY;
    for (const b of this.boxes) {
      if (b.y1 <= h || b.y1 > limit) continue;
      if (this._inBox(b, x, z, 0)) h = b.y1;
    }
    return h;
  }

  _inBox(b, x, z, r) {
    const dx = x - b.cx, dz = z - b.cz;
    const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
    return Math.abs(lx) <= b.hx + r && Math.abs(lz) <= b.hz + r;
  }

  /** Would a body (feet y, this tall) at (x, z) overlap a wall or solid furniture? */
  blockedAt(x, z, y, height = 1.8, stepUp = 0.45, r = 0.3) {
    const top = y + stepUp, head = y + height;
    for (const s of this.segs) {
      if (s.y1 <= top || s.y0 >= head) continue;
      if (segDist(s, x, z, _o) < r + s.ht) return true;
    }
    for (const b of this.boxes) {
      if (b.y1 <= top || b.y0 >= head) continue;
      if (this._inBox(b, x, z, r * 0.7)) return true;
    }
    for (const c of this.circles) {
      if (c.y1 <= top || c.y0 >= head) continue;
      if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
    }
    return false;
  }

  /** Push a vertical cylinder out of walls and furniture. Mutates pos; records the deepest push in res. */
  resolve(pos, radius, feet, head, stepUp, res) {
    const top = feet + stepUp;
    for (const s of this.segs) {
      if (s.y1 <= top || s.y0 >= head) continue;
      const d = segDist(s, pos.x, pos.z, _o);
      const rr = radius + s.ht;
      if (d >= rr) continue;
      let nx, nz;
      if (d > 1e-5) {
        nx = (pos.x - _o.x) / d;
        nz = (pos.z - _o.z) / d;
      } else {
        nx = -s.dz;
        nz = s.dx;
      }
      push(pos, nx, nz, rr - d, res, this.building);
    }
    for (const b of this.boxes) {
      if (b.y1 <= top || b.y0 >= head) continue;
      const dx = pos.x - b.cx, dz = pos.z - b.cz;
      const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
      const qx = Math.max(-b.hx, Math.min(b.hx, lx)), qz = Math.max(-b.hz, Math.min(b.hz, lz));
      const ex = lx - qx, ez = lz - qz;
      const d = Math.hypot(ex, ez);
      let nlx, nlz, depth;
      if (d > 1e-5) {
        if (d >= radius) continue;
        nlx = ex / d; nlz = ez / d; depth = radius - d;
      } else {
        // centre inside the box: out through the nearest face
        const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
        if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; depth = px + radius; } else { nlx = 0; nlz = Math.sign(lz) || 1; depth = pz + radius; }
      }
      push(pos, nlx * b.c - nlz * b.s, nlx * b.s + nlz * b.c, depth, res, this.building);
    }
    for (const c of this.circles) {
      if (c.y1 <= top || c.y0 >= head) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const d = Math.hypot(dx, dz), rr = radius + c.r;
      if (d >= rr) continue;
      const k = d > 1e-5 ? 1 / d : 0;
      push(pos, d > 1e-5 ? dx * k : 1, dz * k, rr - d, res, this.building);
    }
  }

  /**
   * Ray from inside the room: its walls (with the door gaps), ceiling and floor. Returns the distance
   * to the first hit below `best` (and fills `out`), or `best`.
   */
  raycast(o, d, best, out) {
    let hit = best;
    for (const s of this.segs) {
      const ex = s.bx - s.ax, ez = s.bz - s.az;
      const den = d.x * ez - d.z * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.ax - o.x) * ez - (s.az - o.z) * ex) / den;
      if (t <= 0.001 || t >= hit) continue;
      const u = ((s.ax - o.x) * d.z - (s.az - o.z) * d.x) / den;
      if (u < 0 || u > 1) continue;
      const y = o.y + d.y * t;
      if (y < s.y0 || y > s.y1) continue;
      hit = t;
      let nx = -s.dz, nz = s.dx;
      if (nx * d.x + nz * d.z > 0) { nx = -nx; nz = -nz; }
      fill(out, o, d, t, nx, 0, nz, this.building, 'wall');
    }
    for (const a of this.areas) {
      for (const [plane, ny, type] of [[a.ceilY, -1, 'ceiling'], [this.floorY, 1, 'deck']]) {
        if (Math.abs(d.y) < 1e-6 || (ny < 0 ? d.y < 0 || o.y > plane : d.y > 0 || o.y < plane)) continue;
        const t = (plane - o.y) / d.y;
        if (t <= 0 || t >= hit) continue;
        const x = o.x + d.x * t, z = o.z + d.z * t;
        if (!pointInRing(x, z, a.ring)) continue;
        hit = t;
        fill(out, o, d, t, 0, ny, 0, this.building, type);
      }
    }
    return hit;
  }
}

function fill(out, o, d, t, nx, ny, nz, building, type) {
  out.point.x = o.x + d.x * t;
  out.point.y = o.y + d.y * t;
  out.point.z = o.z + d.z * t;
  out.normal.x = nx; out.normal.y = ny; out.normal.z = nz;
  out.building = building;
  out.type = type;
}

function push(pos, nx, nz, depth, res, building) {
  pos.x += nx * depth;
  pos.z += nz * depth;
  if (depth > res.depth) {
    res.hit = true;
    res.depth = depth;
    res.nx = nx;
    res.nz = nz;
    res.building = building;
    res.circle = null;
  }
}

/** Distance from (x, z) to segment s; the closest point goes in q. */
function segDist(s, x, z, q) {
  let t = (x - s.ax) * s.dx + (z - s.az) * s.dz;
  t = t < 0 ? 0 : t > s.len ? s.len : t;
  q.x = s.ax + s.dx * t;
  q.z = s.az + s.dz * t;
  return Math.hypot(x - q.x, z - q.z);
}
