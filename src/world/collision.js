import { pointInRing } from '../core/math.js';

const CELL = 40;

/**
 * Static world collision.
 *
 *  - Buildings are vertical prisms (footprint rings, `bottom`..`top`). You can stand on roofs.
 *  - Decks are bridge surfaces (quads) you can stand on / pass under.
 *  - Circles are thin vertical obstacles (tree trunks, poles).
 *  - The terrain height field is the floor everywhere else.
 *  - Walkable interiors (src/world/interiors) hang off the building they are in. They change nothing
 *    unless a caller opts in with `walkIn` (the player on foot, officers on foot): then the room's
 *    floor, walls, doorways and furniture replace the solid footprint there.
 *
 * Everything is in a uniform grid so queries only look at nearby geometry.
 */
export class Collision {
  constructor(terrain, bounds) {
    this.terrain = terrain;
    this.bounds = bounds;
    this.gx0 = terrain.x0;
    this.gz0 = terrain.z0;
    this.cols = Math.ceil((terrain.maxX - terrain.x0) / CELL) + 1;
    this.rows = Math.ceil((terrain.maxZ - terrain.z0) / CELL) + 1;
    const n = this.cols * this.rows;
    this.bCells = Array.from({ length: n }, () => []);
    this.dCells = Array.from({ length: n }, () => []);
    this.cCells = Array.from({ length: n }, () => []);
    this.buildings = [];
    this.decks = [];
    this.circles = [];
    this.interiors = [];
    this._claimed = [];
    this._stamp = 1;
    this._hit = { hit: false, nx: 0, nz: 0, building: null, circle: null, depth: 0 };
    this._ray = { point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, dist: 0, building: null, type: '' };
  }

  _cellRange(minX, minZ, maxX, maxZ) {
    const c0 = Math.max(0, Math.floor((minX - this.gx0) / CELL));
    const c1 = Math.min(this.cols - 1, Math.floor((maxX - this.gx0) / CELL));
    const r0 = Math.max(0, Math.floor((minZ - this.gz0) / CELL));
    const r1 = Math.min(this.rows - 1, Math.floor((maxZ - this.gz0) / CELL));
    return [c0, r0, c1, r1];
  }

  addBuilding(b) {
    if (b.hidden) return;
    b._stamp = 0;
    this.buildings.push(b);
    const [c0, r0, c1, r1] = this._cellRange(b.minX, b.minZ, b.maxX, b.maxZ);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.bCells[r * this.cols + c].push(b);
  }

  /** A walkable interior (InteriorCollider) inside building record `b`. */
  addInterior(I, b) {
    b.interior = I;
    if (!this.interiors.includes(I)) this.interiors.push(I);
  }

  /** The interior whose room holds a body with its feet at y at (x, z), or null. */
  interiorAt(x, z, y) {
    for (let i = 0; i < this.interiors.length; i++) if (this.interiors[i].inRoom(x, z, y)) return this.interiors[i];
    return null;
  }

  /** Like buildingAt, for a body with its feet at y that may walk into interiors: null inside a room or doorway. */
  solidAt(x, z, y) {
    const b = this.buildingAt(x, z);
    if (b && b.interior && b.interior.claims(x, z, y)) return null;
    return b;
  }

  /**
   * Walkable quad strip segment. Corners a0,a1 (start left/right) and b0,b1 (end left/right);
   * surface height runs linearly from ya (start) to yb (end).
   */
  addDeck(ax, az, bx, bz, halfWidth, ya, yb, thickness = 1.0) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1e-6;
    const d = { ax, az, bx, bz, ux: dx / len, uz: dz / len, len, hw: halfWidth, ya, yb, thickness, _stamp: 0 };
    this.decks.push(d);
    const m = halfWidth + 0.5;
    const [c0, r0, c1, r1] = this._cellRange(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.dCells[r * this.cols + c].push(d);
    return d;
  }

  /** Thin vertical obstacle (tree trunk, pole). `top` is absolute y. */
  addCircle(x, z, radius, top, kind = 'tree') {
    const c = { x, z, r: radius, top, kind };
    this.circles.push(c);
    const [c0, r0, c1, r1] = this._cellRange(x - radius, z - radius, x + radius, z + radius);
    for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) this.cCells[r * this.cols + cc].push(c);
    return c;
  }

  _cellAt(x, z) {
    const c = Math.floor((x - this.gx0) / CELL);
    const r = Math.floor((z - this.gz0) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  static insideBuilding(b, x, z) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return false;
    if (!pointInRing(x, z, b.ring)) return false;
    for (let i = 0; i < b.holes.length; i++) if (pointInRing(x, z, b.holes[i])) return false;
    return true;
  }

  /** Building whose footprint contains (x,z), preferring the tallest. */
  buildingAt(x, z) {
    const ci = this._cellAt(x, z);
    if (ci < 0) return null;
    let best = null;
    const list = this.bCells[ci];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (Collision.insideBuilding(b, x, z) && (!best || b.top > best.top)) best = b;
    }
    return best;
  }

  /**
   * True if something with its feet at y and this tall, centred on (x,z), would be inside a building.
   * `walkIn`: rooms and doorways of walkable interiors are open (their walls and furniture are not).
   */
  blockedAt(x, z, y, height = 1.8, stepUp = 0.45, walkIn = false) {
    const ci = this._cellAt(x, z);
    if (ci < 0) return true;
    const list = this.bCells[ci];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (walkIn && b.interior && b.interior.claims(x, z, y)) {
        if (b.interior.blockedAt(x, z, y, height, stepUp)) return true;
        continue;
      }
      if (y < b.top - stepUp && y + height > b.bottom && Collision.insideBuilding(b, x, z)) return true;
    }
    return false;
  }

  _deckHeight(d, x, z) {
    const rx = x - d.ax;
    const rz = z - d.az;
    const t = rx * d.ux + rz * d.uz;
    if (t < -0.01 || t > d.len + 0.01) return NaN;
    const s = Math.abs(rx * -d.uz + rz * d.ux);
    if (s > d.hw) return NaN;
    return d.ya + (d.yb - d.ya) * (t / d.len);
  }

  /**
   * Highest walkable surface at (x,z) that is not above `y + stepUp`.
   * Pass y = Infinity for the topmost surface. Returns the terrain when nothing else qualifies.
   */
  groundAt(x, z, y = Infinity, stepUp = 0.55) {
    let h = this.terrain.heightAt(x, z);
    const ci = this._cellAt(x, z);
    if (ci < 0) return h;
    const limit = y + stepUp;
    const bl = this.bCells[ci];
    // inside a walkable interior (below its ceiling) the room's floor replaces the terrain
    if (y !== Infinity) {
      for (let i = 0; i < bl.length; i++) {
        const I = bl[i].interior;
        if (!I) continue;
        const f = I.floorAt(x, z, y, limit);
        if (f === f) {
          h = f;
          break;
        }
      }
    }
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (b.top <= limit && (b.top > h || b.roofApex) && Collision.insideBuilding(b, x, z)) {
        let s = b.top;
        if (b.roofApex) {
          const sloped = s + Collision.roofRise(b, x, z);
          if (sloped <= limit) s = sloped;
        }
        if (s > h) h = s;
      }
    }
    const dl = this.dCells[ci];
    for (let i = 0; i < dl.length; i++) {
      const dh = this._deckHeight(dl[i], x, z);
      if (dh > h && dh <= limit) h = dh;
    }
    return h;
  }

  /**
   * Height of a pitched / pyramidal roof above the eaves at (x,z) (0 for flat roofs).
   * Buildings meshed by world/buildings.js carry the exact surface (`roofFn`); anything else rises
   * linearly from the footprint edge toward the centroid, optionally to a flat top.
   */
  static roofRise(b, x, z) {
    if (!b.roofApex) return 0;
    if (b.roofFn) return Math.max(0, b.roofFn(x, z)); // the mesher's own roof surface
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz < 1e-6) return b.roofApex;
    let uMin = Infinity;
    const ring = b.ring;
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = ring[j] - b.x, az = ring[j + 1] - b.z;
      const ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1];
      const den = dx * ez - dz * ex;
      if (den > -1e-9 && den < 1e-9) continue;
      const u = (ax * ez - az * ex) / den;
      if (u <= 0 || u >= uMin) continue;
      const s = (ax * dz - az * dx) / den;
      if (s >= 0 && s <= 1) uMin = u;
    }
    if (uMin === Infinity || uMin < 1) return 0;
    const k = (1 - 1 / uMin) / (1 - (b.roofInset || 0));
    return b.roofApex * (k > 1 ? 1 : k);
  }

  /** Lowest ceiling above y at (x,z) (underside of decks / floating building parts, interior ceilings), or Infinity. */
  ceilingAt(x, z, y) {
    let c = Infinity;
    const ci = this._cellAt(x, z);
    if (ci < 0) return c;
    for (let i = 0; i < this.interiors.length; i++) {
      const I = this.interiors[i];
      if (y < I.floorY - 1.5 || !I.inRing(x, z)) continue;
      const ic = I.ceilAt(x, z);
      if (ic > y && ic < c) c = ic;
    }
    const dl = this.dCells[ci];
    for (let i = 0; i < dl.length; i++) {
      const dh = this._deckHeight(dl[i], x, z) - dl[i].thickness;
      if (dh > y && dh < c) c = dh;
    }
    const bl = this.bCells[ci];
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (b.bottom > y && b.bottom < c && Collision.insideBuilding(b, x, z)) c = b.bottom;
    }
    return c;
  }

  /**
   * Push a vertical cylinder (centre x/z of `pos`, feet at pos.y, given radius/height) out of
   * building walls and thin obstacles. Mutates pos.x / pos.z.
   * Returns a shared result object {hit, nx, nz, building, circle, depth} (normal points away from the wall).
   * `walkIn`: a body that may walk into interiors (on foot): inside a room or doorway the building's
   * footprint lets it be and the interior's own walls and furniture push instead.
   */
  resolveCircle(pos, radius, height = 1.8, stepUp = 0.45, includeCircles = true, walkIn = false) {
    const res = this._hit;
    res.hit = false;
    res.building = null;
    res.circle = null;
    res.depth = 0;
    res.nx = 0;
    res.nz = 0;
    const feet = pos.y;
    const head = pos.y + height;
    const stamp = ++this._stamp;
    const claimed = this._claimed;
    claimed.length = 0;
    const [c0, r0, c1, r1] = this._cellRange(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ci = r * this.cols + c;
        const list = this.bCells[ci];
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (b._stamp === stamp) continue;
          b._stamp = stamp;
          if (walkIn && b.interior && b.interior.claims(pos.x, pos.z, feet)) {
            if (!claimed.includes(b.interior)) claimed.push(b.interior);
            continue;
          }
          if (feet >= b.top - stepUp || head <= b.bottom) continue;
          if (pos.x < b.minX - radius || pos.x > b.maxX + radius || pos.z < b.minZ - radius || pos.z > b.maxZ + radius) continue;
          this._pushOutOfBuilding(pos, radius, b, res);
        }
        if (includeCircles) {
          const cl = this.cCells[ci];
          for (let i = 0; i < cl.length; i++) {
            const o = cl[i];
            if (feet >= o.top) continue;
            const dx = pos.x - o.x;
            const dz = pos.z - o.z;
            const rr = radius + o.r;
            const d2 = dx * dx + dz * dz;
            if (d2 < rr * rr) {
              const d = Math.sqrt(d2) || 1e-4;
              const push = rr - d;
              pos.x += (dx / d) * push;
              pos.z += (dz / d) * push;
              if (push > res.depth) {
                res.hit = true;
                res.depth = push;
                res.nx = dx / d;
                res.nz = dz / d;
                res.circle = o;
                res.building = null;
              }
            }
          }
        }
      }
    }
    for (let i = 0; i < claimed.length; i++) claimed[i].resolve(pos, radius, feet, head, stepUp, res);
    return res;
  }

  _pushOutOfBuilding(pos, radius, b, res) {
    // closest point on any wall
    let bestD2 = Infinity;
    let bx = 0;
    let bz = 0;
    const rings = b.holes.length ? [b.ring, ...b.holes] : null;
    const nRings = rings ? rings.length : 1;
    for (let ri = 0; ri < nRings; ri++) {
      const ring = rings ? rings[ri] : b.ring;
      const n = ring.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const ax = ring[j], az = ring[j + 1];
        const ex = ring[i] - ax, ez = ring[i + 1] - az;
        const l2 = ex * ex + ez * ez;
        let t = l2 > 1e-9 ? ((pos.x - ax) * ex + (pos.z - az) * ez) / l2 : 0;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const qx = ax + ex * t;
        const qz = az + ez * t;
        const dx = pos.x - qx;
        const dz = pos.z - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bx = qx;
          bz = qz;
        }
      }
    }
    const inside = Collision.insideBuilding(b, pos.x, pos.z);
    if (!inside && bestD2 >= radius * radius) return;
    const d = Math.sqrt(bestD2) || 1e-4;
    let nx = (pos.x - bx) / d;
    let nz = (pos.z - bz) / d;
    let push;
    if (inside) {
      nx = -nx;
      nz = -nz;
      push = d + radius;
    } else {
      push = radius - d;
    }
    pos.x += nx * push;
    pos.z += nz * push;
    if (push > res.depth) {
      res.hit = true;
      res.depth = push;
      res.nx = nx;
      res.nz = nz;
      res.building = b;
      res.circle = null;
    }
  }

  /** Collect buildings whose bounding box is within r of (x,z). Returns `out`. */
  buildingsNear(x, z, r, out = []) {
    out.length = 0;
    const stamp = ++this._stamp;
    const [c0, r0, c1, r1] = this._cellRange(x - r, z - r, x + r, z + r);
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const list = this.bCells[rr * this.cols + c];
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (b._stamp === stamp) continue;
          b._stamp = stamp;
          if (b.minX - x > r || x - b.maxX > r || b.minZ - z > r || z - b.maxZ > r) continue;
          out.push(b);
        }
      }
    }
    return out;
  }

  /** Collect thin obstacles (trees/poles) within r. */
  circlesNear(x, z, r, out = []) {
    out.length = 0;
    const [c0, r0, c1, r1] = this._cellRange(x - r, z - r, x + r, z + r);
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const list = this.cCells[rr * this.cols + c];
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          const dx = o.x - x;
          const dz = o.z - z;
          if (dx * dx + dz * dz <= r * r && !out.includes(o)) out.push(o);
        }
      }
    }
    return out;
  }

  /**
   * Ray cast against buildings (walls + roofs + undersides), bridge decks and optionally terrain.
   * origin/dir are {x,y,z}; dir must be normalised. Returns a shared hit object or null:
   *   {point:{x,y,z}, normal:{x,y,z}, dist, building, type:'wall'|'roof'|'ceiling'|'deck'|'terrain'}
   */
  raycast(origin, dir, maxDist = 200, includeTerrain = true) {
    const out = this._ray;
    let best = maxDist;
    let found = false;
    // from inside a room: its walls, ceiling and floor first; the terrain is under its floor
    let room = null;
    for (let i = 0; i < this.interiors.length; i++) {
      const I = this.interiors[i];
      if (origin.y > I.floorY - 0.3 && I.inRing(origin.x, origin.z) && origin.y < I.ceilAt(origin.x, origin.z)) room = I;
    }
    if (room) {
      const d = room.raycast(origin, dir, best, out);
      if (d < best) {
        best = d;
        found = true;
      }
      includeTerrain = false;
    }
    const stamp = ++this._stamp;
    const hl = Math.hypot(dir.x, dir.z);
    // walk the grid cells under the ray
    const steps = Math.max(1, Math.ceil((hl * maxDist) / (CELL * 0.5)));
    let lastCi = -2;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * maxDist;
      if (t > best + CELL) break;
      const px = origin.x + dir.x * t;
      const pz = origin.z + dir.z * t;
      const ci = this._cellAt(px, pz);
      if (ci < 0 || ci === lastCi) continue;
      lastCi = ci;
      // also test the 4-neighbourhood so diagonal crossings are not skipped
      const col = ci % this.cols;
      const row = (ci / this.cols) | 0;
      for (let rr = Math.max(0, row - 1); rr <= Math.min(this.rows - 1, row + 1); rr++) {
        for (let cc = Math.max(0, col - 1); cc <= Math.min(this.cols - 1, col + 1); cc++) {
          const cell = rr * this.cols + cc;
          const list = this.bCells[cell];
          for (let i = 0; i < list.length; i++) {
            const b = list[i];
            if (b._stamp === stamp) continue;
            b._stamp = stamp;
            // the room's own walls stand in for the buildings it is in
            if (room && b.interior === room) continue;
            const d = this._rayBuilding(origin, dir, best, b, out);
            if (d < best) {
              best = d;
              found = true;
            }
          }
          const dl = this.dCells[cell];
          for (let i = 0; i < dl.length; i++) {
            const dk = dl[i];
            if (dk._stamp === stamp) continue;
            dk._stamp = stamp;
            const d = this._rayDeck(origin, dir, best, dk, out);
            if (d < best) {
              best = d;
              found = true;
            }
          }
        }
      }
    }
    if (includeTerrain) {
      const d = this._rayTerrain(origin, dir, best);
      if (d < best) {
        best = d;
        found = true;
        out.point.x = origin.x + dir.x * d;
        out.point.z = origin.z + dir.z * d;
        out.point.y = this.terrain.heightAt(out.point.x, out.point.z);
        out.normal.x = 0;
        out.normal.y = 1;
        out.normal.z = 0;
        out.building = null;
        out.type = 'terrain';
      }
    }
    if (!found) return null;
    out.dist = best;
    return out;
  }

  _rayBuilding(o, d, best, b, out) {
    let hitT = best;
    // quick reject against the bounding box (slab test in x/z)
    let tmin = 0;
    let tmax = best;
    if (Math.abs(d.x) > 1e-9) {
      let t1 = (b.minX - o.x) / d.x;
      let t2 = (b.maxX - o.x) / d.x;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
    } else if (o.x < b.minX || o.x > b.maxX) return best;
    if (Math.abs(d.z) > 1e-9) {
      let t1 = (b.minZ - o.z) / d.z;
      let t2 = (b.maxZ - o.z) / d.z;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
    } else if (o.z < b.minZ || o.z > b.maxZ) return best;
    if (tmin > tmax) return best;
    const bottom = b.bottom === -Infinity ? b.base - 2 : b.bottom;

    // walls
    const rings = b.holes.length ? [b.ring, ...b.holes] : null;
    const nRings = rings ? rings.length : 1;
    for (let ri = 0; ri < nRings; ri++) {
      const ring = rings ? rings[ri] : b.ring;
      const n = ring.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const ax = ring[j], az = ring[j + 1];
        const ex = ring[i] - ax, ez = ring[i + 1] - az;
        const den = d.x * ez - d.z * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - o.x) * ez - (az - o.z) * ex) / den;
        if (t <= 0.001 || t >= hitT) continue;
        const s = ((ax - o.x) * d.z - (az - o.z) * d.x) / den;
        if (s < 0 || s > 1) continue;
        const y = o.y + d.y * t;
        if (y < bottom || y > b.top) continue;
        hitT = t;
        const l = Math.hypot(ex, ez) || 1;
        let nx = ez / l;
        let nz = -ex / l;
        if (nx * d.x + nz * d.z > 0) { nx = -nx; nz = -nz; }
        out.point.x = o.x + d.x * t;
        out.point.y = y;
        out.point.z = o.z + d.z * t;
        out.normal.x = nx;
        out.normal.y = 0;
        out.normal.z = nz;
        out.building = b;
        out.type = 'wall';
      }
    }
    // roof (from above) / underside (from below)
    if (d.y < -1e-6 && o.y > b.top) {
      const t = (b.top - o.y) / d.y;
      if (t > 0 && t < hitT) {
        const x = o.x + d.x * t;
        const z = o.z + d.z * t;
        if (Collision.insideBuilding(b, x, z)) {
          hitT = t;
          out.point.x = x; out.point.y = b.top; out.point.z = z;
          out.normal.x = 0; out.normal.y = 1; out.normal.z = 0;
          out.building = b;
          out.type = 'roof';
        }
      }
    } else if (d.y > 1e-6 && b.bottom !== -Infinity && o.y < b.bottom) {
      const t = (b.bottom - o.y) / d.y;
      if (t > 0 && t < hitT) {
        const x = o.x + d.x * t;
        const z = o.z + d.z * t;
        if (Collision.insideBuilding(b, x, z)) {
          hitT = t;
          out.point.x = x; out.point.y = b.bottom; out.point.z = z;
          out.normal.x = 0; out.normal.y = -1; out.normal.z = 0;
          out.building = b;
          out.type = 'ceiling';
        }
      }
    }
    return hitT;
  }

  _rayDeck(o, d, best, dk, out) {
    // treat the deck as a (near) horizontal plane at its mean height, then refine
    const ym = (dk.ya + dk.yb) / 2;
    if (Math.abs(d.y) < 1e-6) return best;
    let t = (ym - o.y) / d.y;
    for (let k = 0; k < 2; k++) {
      if (t <= 0 || t >= best) return best;
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      const h = this._deckHeight(dk, x, z);
      if (Number.isNaN(h)) return best;
      t = (h - o.y) / d.y;
    }
    if (t <= 0 || t >= best) return best;
    const x = o.x + d.x * t;
    const z = o.z + d.z * t;
    const h = this._deckHeight(dk, x, z);
    if (Number.isNaN(h)) return best;
    out.point.x = x; out.point.y = h; out.point.z = z;
    out.normal.x = 0; out.normal.y = d.y < 0 ? 1 : -1; out.normal.z = 0;
    out.building = null;
    out.type = 'deck';
    return t;
  }

  _rayTerrain(o, d, best) {
    const terrain = this.terrain;
    let prevT = 0;
    let prevAbove = o.y - terrain.heightAt(o.x, o.z);
    if (prevAbove < 0) return best;
    const step = 2.5;
    for (let t = step; t <= best + step; t += step) {
      const tt = Math.min(t, best);
      const x = o.x + d.x * tt;
      const z = o.z + d.z * tt;
      const above = o.y + d.y * tt - terrain.heightAt(x, z);
      if (above < 0) {
        let lo = prevT;
        let hi = tt;
        for (let k = 0; k < 6; k++) {
          const m = (lo + hi) / 2;
          const a = o.y + d.y * m - terrain.heightAt(o.x + d.x * m, o.z + d.z * m);
          if (a < 0) hi = m; else lo = m;
        }
        return (lo + hi) / 2;
      }
      prevT = tt;
      prevAbove = above;
      if (tt >= best) break;
    }
    return best;
  }

  /** True if the straight segment a->b is unobstructed by buildings / decks / terrain. */
  lineOfSight(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return true;
    _d.x = dx / len;
    _d.y = dy / len;
    _d.z = dz / len;
    const hit = this.raycast(a, _d, len - 0.05, true);
    return !hit;
  }
}

const _d = { x: 0, y: 0, z: 0 };
