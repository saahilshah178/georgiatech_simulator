import { clamp } from '../../core/math.js';
import { SWING as K } from './tuning.js';

// Finds where a web can stick: points sampled along real building roof edges / walls and on tall
// tree tops, with the companion drone as a stand-in where campus is too low. Runs on key press and
// at ~10 Hz for the aim marker, never per sub-step.

const MAX_CAND = 6000;
const cX = new Float32Array(MAX_CAND);
const cY = new Float32Array(MAX_CAND);
const cZ = new Float32Array(MAX_CAND);
const cNX = new Float32Array(MAX_CAND);
const cNY = new Float32Array(MAX_CAND);
const cNZ = new Float32Array(MAX_CAND);
const cS = new Float32Array(MAX_CAND);
const cRef = new Array(MAX_CAND).fill(null);
const VERIFY = 12; // how many of the best-scored candidates get the expensive checks
const TREE = 2; // marker for tree anchors in cRef

// per-building cached ring orientation (+1 / -1) and perimeter
const ringInfo = new WeakMap();
function infoOf(b) {
  let inf = ringInfo.get(b);
  if (!inf) {
    const r = b.ring;
    const n = r.length;
    let area = 0;
    let perim = 0;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      area += r[j] * r[i + 1] - r[i] * r[j + 1];
      perim += Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]);
    }
    inf = { sign: area > 0 ? 1 : -1, perim };
    ringInfo.set(b, inf);
  }
  return inf;
}

const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };
const _dir = { x: 0, y: 0, z: 0 };

export class AnchorFinder {
  constructor(world) {
    this.world = world;
    this.col = world.collision;
    this._near = [];
    this.count = 0;
  }

  /**
   * Longest rope that keeps the body centre `clearance` above the surface at (sx,sz) when hanging
   * from anchor (ax,ay,az): the lowest reachable point there is ay - sqrt(L² - d²).
   */
  _ropeLimitAt(ax, ay, az, sx, sz) {
    const g = this.col.groundAt(sx, sz);
    const dq = Math.hypot(sx - ax, sz - az);
    const H = ay - K.center - K.clearance - g;
    if (H > 0) return Math.sqrt(H * H + dq * dq);
    return Math.max(0, dq - 0.8);
  }

  /**
   * Max rope length so the arc through (under-anchor) and on along (dirx,dirz) clears the ground,
   * roofs and bridge decks. (ux,uz) is the point under the anchor nudged out from its wall.
   */
  safeLength(ax, ay, az, ux, uz, px, pz, dirx, dirz) {
    let L = this._ropeLimitAt(ax, ay, az, ux, uz);
    L = Math.min(L, this._ropeLimitAt(ax, ay, az, (px + ux) * 0.5, (pz + uz) * 0.5));
    for (let k = 6; k <= 22; k += 8) L = Math.min(L, this._ropeLimitAt(ax, ay, az, ux + dirx * k, uz + dirz * k));
    return L;
  }

  /** Same check while already swinging: samples ahead along the current travel direction. */
  safeLengthAhead(ax, ay, az, nx, nz, px, pz, dirx, dirz) {
    let L = this._ropeLimitAt(ax, ay, az, ax + nx * 1.2, az + nz * 1.2);
    for (let k = 4; k <= 22; k += 6) L = Math.min(L, this._ropeLimitAt(ax, ay, az, px + dirx * k, pz + dirz * k));
    return L;
  }

  _push(x, y, z, nx, ny, nz, s, ref) {
    const i = this.count;
    if (i >= MAX_CAND) return;
    cX[i] = x; cY[i] = y; cZ[i] = z;
    cNX[i] = nx; cNY[i] = ny; cNZ[i] = nz;
    cS[i] = s;
    cRef[i] = ref;
    this.count++;
  }

  /**
   * Best swing anchor seen from body centre (px,py,pz).
   * (dirx,dirz): unit horizontal travel/aim direction. prefSide: +1 right, -1 left, 0 either.
   * Fills `out` {x,y,z,nx,ny,nz,length,dist,side,kind,building} and returns true when one is found.
   */
  findSwing(px, py, pz, dirx, dirz, speed, prefSide, out) {
    const R = K.maxRange;
    const rx = -dirz;
    const rz = dirx;
    const rise = clamp(14 + speed * 0.9, 14, 55);
    const idealDist = clamp(24 + speed * 0.9, 24, 75);
    const street = this.col.terrain.heightAt(px, pz);
    this.count = 0;

    const scoreOf = (dx, dy, dz, dh, dist) => {
      const fwd = (dx * dirx + dz * dirz) / dh;
      if (fwd < 0.2) return -Infinity;
      // rope that would clear the street under the anchor; low roofs only allow short, quick swings
      const reach = py + dy - street - K.center - K.clearance;
      if (reach < 5 || dist > reach * 3.2) return -Infinity;
      const ideal = Math.min(idealDist, reach * 1.15);
      const lat = dx * rx + dz * rz;
      const el = Math.atan2(dy, dh);
      let s = 2 * fwd - Math.abs(el - 0.85) * 1.5 - Math.abs(dist - ideal) / 25 + Math.min(dy, 40) / 80;
      const along = dh * fwd;
      const latA = Math.abs(lat);
      if (latA > along * 1.1) s -= (latA - along * 1.1) / 15;
      if (prefSide && lat * prefSide > 3) s += 0.3;
      return s;
    };

    const near = this.col.buildingsNear(px, pz, R, this._near);
    for (let bi = 0; bi < near.length; bi++) {
      const b = near[bi];
      if (b.top < py + 3) continue;
      const inf = infoOf(b);
      // anchor on the roof edge, or part-way up the wall of a tower
      const y = b.top - (py + rise) < 3 ? b.top : py + rise;
      const spacing = Math.max(4, inf.perim / 40);
      const ring = b.ring;
      const n = ring.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const ax = ring[j], az = ring[j + 1];
        const ex = ring[i] - ax, ez = ring[i + 1] - az;
        const len = Math.hypot(ex, ez);
        if (len < 0.5) continue;
        const nx = (inf.sign * ez) / len;
        const nz = (-inf.sign * ex) / len;
        // only walls facing the player can be seen
        if ((px - ax) * nx + (pz - az) * nz <= 0.5) continue;
        const cnt = Math.max(1, Math.round(len / spacing));
        for (let k = 0; k < cnt; k++) {
          const t = (k + 0.5) / cnt;
          const qx = ax + ex * t;
          const qz = az + ez * t;
          const dx = qx - px;
          const dz = qz - pz;
          const dh = Math.hypot(dx, dz);
          if (dh > R || dh < 1) continue;
          const dy = y - py;
          const dist = Math.hypot(dh, dy);
          if (dist < 10 || dist > R) continue;
          const s = scoreOf(dx, dy, dz, dh, dist);
          if (s > -Infinity) this._push(qx + nx * 0.05, y, qz + nz * 0.05, nx, 0, nz, s, b);
        }
      }
    }

    const trees = this.world.vegetation?.trees;
    if (trees) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        if (Math.abs(t.x - px) > 60 || Math.abs(t.z - pz) > 60 || !t.top) continue;
        const y = t.top - 0.6;
        const dy = y - py;
        if (dy < 3) continue;
        const dx = t.x - px;
        const dz = t.z - pz;
        const dh = Math.hypot(dx, dz);
        if (dh < 1) continue;
        const dist = Math.hypot(dh, dy);
        if (dist < 8) continue;
        const s = scoreOf(dx, dy, dz, dh, dist);
        if (s > -Infinity) this._push(t.x, y, t.z, 0, 1, 0, s - 0.3, TREE);
      }
    }

    // verify the best few: line of sight + an arc that clears what lies under it
    for (let tries = 0; tries < VERIFY; tries++) {
      let best = -1;
      let bestS = -Infinity;
      for (let i = 0; i < this.count; i++) {
        if (cS[i] > bestS) {
          bestS = cS[i];
          best = i;
        }
      }
      if (best < 0) break;
      cS[best] = -Infinity;
      const ax = cX[best], ay = cY[best], az = cZ[best];
      const nx = cNX[best], ny = cNY[best], nz = cNZ[best];
      const dist = Math.hypot(ax - px, ay - py, az - pz);
      _a.x = px; _a.y = py + 0.8; _a.z = pz;
      _b.x = ax + nx * 0.3; _b.y = ay + 0.15 + ny * 0.3; _b.z = az + nz * 0.3;
      if (!this.col.lineOfSight(_a, _b)) continue;
      const ux = ax + nx * 1.2;
      const uz = az + nz * 1.2;
      const Lmax = this.safeLength(ax, ay, az, ux, uz, px, pz, dirx, dirz);
      const L = Math.min(dist, Lmax);
      if (L < 6 || L < dist * 0.3) continue;
      const ref = cRef[best];
      out.x = ax; out.y = ay; out.z = az;
      out.nx = nx; out.ny = ny; out.nz = nz;
      out.length = L;
      out.dist = dist;
      out.side = (ax - px) * rx + (az - pz) * rz >= 0 ? 1 : -1;
      out.building = ref === TREE ? null : ref;
      out.kind = ref === TREE ? 'tree' : ay >= ref.top - 0.01 ? 'roof' : 'wall';
      return true;
    }
    return this._droneAnchor(px, py, pz, dirx, dirz, speed, prefSide, street, out);
  }

  /**
   * Nothing real in reach (most of campus is too low for an arc): park the companion drone up and
   * ahead, where a rooftop would have been. It only works below `droneCeiling` above the ground, so
   * the towers of Midtown stay the way to get really high.
   */
  _droneAnchor(px, py, pz, dirx, dirz, speed, prefSide, street, out) {
    if (!K.drone) return false;
    const rx = -dirz;
    const rz = dirx;
    const rise = clamp(15 + speed * 0.55, 15, 36);
    const ahead = clamp(12 + speed * 0.6, 12, 32);
    const first = prefSide || 1;
    for (let t = 0; t < 3; t++) {
      const side = t === 0 ? first : t === 1 ? -first : 0;
      const ax = px + dirx * ahead + rx * side * 6;
      const az = pz + dirz * ahead + rz * side * 6;
      const g = this.col.groundAt(ax, az);
      let ay = Math.max(py + rise, g + K.droneMin);
      ay = Math.min(ay, Math.max(g, street) + K.droneCeiling);
      if (ay < py + 9 || ay < g + 8) continue; // already above where the drone can fly
      _a.x = px; _a.y = py + 0.8; _a.z = pz;
      _b.x = ax; _b.y = ay; _b.z = az;
      if (!this.col.lineOfSight(_a, _b)) continue;
      const dist = Math.hypot(ax - px, ay - py, az - pz);
      const L = Math.min(dist, this.safeLength(ax, ay, az, ax, az, px, pz, dirx, dirz));
      if (L < 7) continue;
      out.x = ax; out.y = ay; out.z = az;
      out.nx = 0; out.ny = 1; out.nz = 0;
      out.length = L;
      out.dist = dist;
      out.side = side || first;
      out.building = null;
      out.kind = 'drone';
      return true;
    }
    return false;
  }

  /**
   * Web-zip target along an aim ray from the eye. Fills `out`:
   *  kind 'perch' -> land on a roof at (x,y,z); kind 'wall' -> cling to a wall with feet at (x,y,z).
   *  (wx,wy,wz) is where the web sticks; (apx,apy,apz) is where the straight-line pull aims.
   */
  findZip(ex, ey, ez, adx, ady, adz, out) {
    const col = this.col;
    _a.x = ex; _a.y = ey; _a.z = ez;
    _dir.x = adx; _dir.y = ady; _dir.z = adz;
    const hit = col.raycast(_a, _dir, K.zipRange, true);
    if (hit && hit.building && hit.dist > 2.5) {
      const b = hit.building;
      const hx = hit.point.x, hy = hit.point.y, hz = hit.point.z;
      if (hit.type === 'roof') {
        return this._setPerch(out, hx, b.top, hz, hx, b.top, hz, hx, b.top + 0.4, hz, 0, 0, b);
      }
      if (hit.type === 'wall') {
        const nx = hit.normal.x, nz = hit.normal.z;
        if (b.top - hy <= 40 && this._roofAt(b, hx - nx * 0.9, hz - nz * 0.9)) {
          return this._setPerch(out, hx - nx * 0.9, b.top, hz - nz * 0.9, hx, b.top, hz, hx + nx * 0.7, b.top + 0.9, hz + nz * 0.7, nx, nz, b);
        }
        out.kind = 'wall';
        const off = K.radius + 0.05;
        out.x = hx + nx * off; out.y = hy - K.center; out.z = hz + nz * off;
        out.wx = hx; out.wy = hy; out.wz = hz;
        out.apx = out.x; out.apy = out.y; out.apz = out.z;
        out.nx = nx; out.nz = nz;
        out.building = b;
        return true;
      }
    }

    // nothing directly under the aim: snap to the roof edge closest to the aim ray
    const cosMax = Math.cos(0.2);
    let best = null;
    let bestS = Infinity;
    let bx = 0, bz = 0, bnx = 0, bnz = 0;
    const near = col.buildingsNear(ex, ez, K.zipRange, this._near);
    for (let bi = 0; bi < near.length; bi++) {
      const b = near[bi];
      const inf = infoOf(b);
      const ring = b.ring;
      const n = ring.length;
      const above = ey > b.top;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const ax = ring[j], az = ring[j + 1];
        const ex2 = ring[i] - ax, ez2 = ring[i + 1] - az;
        const len = Math.hypot(ex2, ez2);
        if (len < 0.5) continue;
        const nx = (inf.sign * ez2) / len;
        const nz = (-inf.sign * ex2) / len;
        if (!above && (ex - ax) * nx + (ez - az) * nz <= 0) continue;
        const cnt = Math.max(1, Math.round(len / 4));
        for (let k = 0; k < cnt; k++) {
          const t = (k + 0.5) / cnt;
          const qx = ax + ex2 * t, qz = az + ez2 * t;
          const vx = qx - ex, vy = b.top - ey, vz = qz - ez;
          const d = Math.hypot(vx, vy, vz);
          if (d < 4 || d > K.zipRange) continue;
          const c = (vx * adx + vy * ady + vz * adz) / d;
          if (c < cosMax) continue;
          const s = Math.acos(Math.min(1, c)) + d / 600;
          if (s < bestS) {
            bestS = s;
            best = b;
            bx = qx; bz = qz; bnx = nx; bnz = nz;
          }
        }
      }
    }
    if (!best) return false;
    _b.x = bx + bnx * 0.3; _b.y = best.top + 0.3; _b.z = bz + bnz * 0.3;
    if (!col.lineOfSight(_a, _b)) return false;
    if (!this._roofAt(best, bx - bnx * 0.9, bz - bnz * 0.9)) return false;
    return this._setPerch(out, bx - bnx * 0.9, best.top, bz - bnz * 0.9, bx, best.top, bz, bx + bnx * 0.7, best.top + 0.9, bz + bnz * 0.7, bnx, bnz, best);
  }

  _roofAt(b, x, z) {
    return Math.abs(this.col.groundAt(x, z, b.top + 0.1, 0.2) - b.top) < 0.3;
  }

  _setPerch(out, x, y, z, wx, wy, wz, apx, apy, apz, nx, nz, b = null) {
    out.kind = 'perch';
    out.x = x; out.y = y; out.z = z;
    out.wx = wx; out.wy = wy; out.wz = wz;
    out.apx = apx; out.apy = apy; out.apz = apz;
    out.nx = nx; out.nz = nz;
    out.building = b;
    return true;
  }
}
