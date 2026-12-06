import { clamp } from '../../core/math.js';
import { SWING as K } from './tuning.js';

// Where a web sticks. The camera's view is the aim: cast() follows the ray through the crosshair to
// the first solid thing (a wall, a roof, a tree crown). swingFrom() / zipFrom() then turn that into
// an anchor, in this order:
//   0. a GTPD helicopter the ray points at (within SNAP, or its body's width, and nearer than whatever
//      the ray hit): kind 'heli', the skids; the anchor then moves with it (src/traffic/helicopters.js);
//   1. the point under the crosshair, if a web can work from it (a wall point too low for an arc is
//      moved straight up the same wall; a roof hit moves to that roof's nearest edge);
//   2. otherwise the roof edge or tree top closest to the ray, within SNAP of it;
//   3. otherwise the companion drone, parked out along the look direction, so a web always goes
//      the way you are looking (it only flies below `droneCeiling`, so towers stay the way up).
// The reticle and the click use the same answer. Runs ~20 times a second and on the click, never
// per physics sub-step.

const SNAP = 0.1; // rad (~6°): how far off the ray a roof edge / tree top may be and still be picked
const MIN_ROPE = 5; // shortest working rope worth swinging on
const HELI_R = 3.5; // m: how wide a helicopter is as a target
const VERIFY = 10; // how many of the closest-to-the-ray candidates get the expensive checks
const MAX_CAND = 4000;
const cX = new Float32Array(MAX_CAND);
const cY = new Float32Array(MAX_CAND);
const cZ = new Float32Array(MAX_CAND);
const cNX = new Float32Array(MAX_CAND);
const cNZ = new Float32Array(MAX_CAND);
const cS = new Float32Array(MAX_CAND);
const cRef = new Array(MAX_CAND).fill(null);
const TREE = 2; // marker for tree tops in cRef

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

/** Crown sphere of a tree (approximate, matches vegetation.js proportions). */
const crownR = (t) => (t.type === 1 ? 1.9 : 2.5) * (t.s || 1);

const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };

export class AnchorFinder {
  constructor(world) {
    this.world = world;
    this.col = world.collision;
    this._near = [];
    this.count = 0;
    // the current look ray and what it hit (see cast)
    this.o = { x: 0, y: 0, z: 0 };
    this.d = { x: 0, y: 0, z: 1 };
    this.look = { type: '', x: 0, y: 0, z: 0, nx: 0, nz: 0, building: null, tree: null, dist: 0 };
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
    if (dirx || dirz) for (let k = 6; k <= 22; k += 8) L = Math.min(L, this._ropeLimitAt(ax, ay, az, ux + dirx * k, uz + dirz * k));
    return L;
  }

  /** Same check while already swinging: samples ahead along the current travel direction. */
  safeLengthAhead(ax, ay, az, nx, nz, px, pz, dirx, dirz) {
    let L = this._ropeLimitAt(ax, ay, az, ax + nx * 1.2, az + nz * 1.2);
    for (let k = 4; k <= 22; k += 6) L = Math.min(L, this._ropeLimitAt(ax, ay, az, px + dirx * k, pz + dirz * k));
    return L;
  }

  /**
   * Follow the look ray from `o` (already moved up to just short of the hero) along unit `d` for
   * `maxT` metres. `p` is the hero's body centre: look.dist is measured from there.
   */
  cast(o, d, maxT, p) {
    this.o.x = o.x; this.o.y = o.y; this.o.z = o.z;
    this.d.x = d.x; this.d.y = d.y; this.d.z = d.z;
    const L = this.look;
    L.type = '';
    L.building = null;
    L.tree = null;
    let best = maxT;
    const hit = this.col.raycast(o, d, maxT, true);
    if (hit) {
      best = hit.dist;
      L.type = hit.type === 'wall' || hit.type === 'roof' ? hit.type : 'ground';
      L.x = hit.point.x; L.y = hit.point.y; L.z = hit.point.z;
      L.nx = hit.normal.x; L.nz = hit.normal.z;
      L.building = hit.building;
    }
    // tree crowns are not in the collision grid: test them as spheres
    const trees = this.world.vegetation?.trees;
    if (trees) {
      const reach = Math.min(best, K.maxRange + 20);
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        if (!t.top) continue;
        const r = crownR(t);
        const cx = t.x - o.x, cz = t.z - o.z;
        if (Math.abs(cx) > reach + r || Math.abs(cz) > reach + r) continue;
        const cy = t.top - r - o.y;
        const b = cx * d.x + cy * d.y + cz * d.z;
        if (b < 0) continue;
        const c2 = cx * cx + cy * cy + cz * cz - b * b;
        if (c2 > r * r) continue;
        const tt = b - Math.sqrt(r * r - c2);
        if (tt < 0.3 || tt >= best) continue;
        best = tt;
        L.type = 'tree';
        L.x = o.x + d.x * tt; L.y = o.y + d.y * tt; L.z = o.z + d.z * tt;
        L.nx = 0; L.nz = 0;
        L.building = null;
        L.tree = t;
      }
    }
    if (L.type) L.dist = Math.hypot(L.x - p.x, L.y - p.y, L.z - p.z);
    return L;
  }

  // ───────────────────────────────────────────────────────────── swing ──
  /**
   * Swing anchor for body centre `p` from the last cast(). Fills `out`
   * {x,y,z,nx,ny,nz,length,dist,kind,building,reason} and returns kind: 'wall' | 'roof' | 'tree' |
   * 'drone', or '' with out.reason 'high' (above where the drone flies) / 'blocked'.
   */
  swingFrom(p, speed, out) {
    const L = this.look;
    out.reason = '';
    out.kind = '';
    out.heli = null;
    if (this._heliSwing(p, out)) return out.kind;
    if (L.type === 'wall' || L.type === 'roof' || L.type === 'tree') {
      if (L.dist <= K.maxRange) {
        if (this._solidSwing(p, out)) return out.kind;
      } else out.reason = 'far';
    }
    if (this._snapSwing(p, out)) return out.kind;
    if (this._droneSwing(p, speed, out)) return out.kind;
    out.kind = '';
    return '';
  }

  /** The thing under the crosshair, made swingable if it can be. */
  _solidSwing(p, out) {
    const L = this.look;
    if (L.type === 'tree') {
      // where you looked on the crown, else up near its top (a low branch may be too low to swing from)
      const t = L.tree;
      if (this._tryAnchor(p, L.x, L.y, L.z, 0, 1, 0, 'tree', null, out)) return true;
      const ay = Math.max(L.y, t.top - crownR(t) * 0.4);
      return ay > L.y + 0.2 && this._tryAnchor(p, L.x, ay, L.z, 0, 1, 0, 'tree', null, out);
    }
    const b = L.building;
    if (L.type === 'roof') {
      // a web can't hang from the middle of a flat roof: take the nearest point of its edge
      const e = this._nearestEdge(b, L.x, L.z);
      return this._tryAnchor(p, e.x + e.nx * 0.05, b.top, e.z + e.nz * 0.05, e.nx, 0, e.nz, 'roof', b, out);
    }
    // a wall: stick where you looked; if that is too low to swing from, slide up the same wall
    const nx = L.nx, nz = L.nz;
    const ax = L.x + nx * 0.05, az = L.z + nz * 0.05;
    const g = this.col.groundAt(L.x + nx * 1.2, L.z + nz * 1.2);
    let y = Math.min(b.top, Math.max(L.y, g + K.center + K.clearance + MIN_ROPE + 0.3));
    for (let k = 0; k < 12; k++) {
      if (this._tryAnchor(p, ax, y, az, nx, 0, nz, b.top - y < 0.5 ? 'roof' : 'wall', b, out)) return true;
      if (y >= b.top) break;
      y = Math.min(b.top, y + 3);
    }
    return false;
  }

  /** Nearest point on a building's outline to (x,z), with the outward normal of that edge. */
  _nearestEdge(b, x, z) {
    const inf = infoOf(b);
    const ring = b.ring;
    const n = ring.length;
    const e = this._edge || (this._edge = { x: 0, z: 0, nx: 0, nz: 0 });
    let bestD = Infinity;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1];
      const ex = ring[i] - ax, ez = ring[i + 1] - az;
      const l2 = ex * ex + ez * ez;
      if (l2 < 0.25) continue;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1);
      const qx = ax + ex * t, qz = az + ez * t;
      const dd = (qx - x) ** 2 + (qz - z) ** 2;
      if (dd < bestD) {
        bestD = dd;
        const len = Math.sqrt(l2);
        e.x = qx; e.z = qz;
        e.nx = (inf.sign * ez) / len;
        e.nz = (-inf.sign * ex) / len;
      }
    }
    return e;
  }

  /** Line of sight from the hand and an arc that clears what lies under it. */
  _tryAnchor(p, ax, ay, az, nx, ny, nz, kind, building, out) {
    const dx = ax - p.x, dy = ay - p.y, dz = az - p.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 4 || dist > K.maxRange) return false;
    _a.x = p.x; _a.y = p.y + 0.8; _a.z = p.z;
    _b.x = ax + nx * 0.3; _b.y = ay + 0.15 + ny * 0.3; _b.z = az + nz * 0.3;
    if (!this.col.lineOfSight(_a, _b)) return false;
    const dh = Math.hypot(dx, dz);
    let dirx = dh > 1 ? dx / dh : this.d.x;
    let dirz = dh > 1 ? dz / dh : this.d.z;
    if (!ny) {
      // swinging at a wall: the arc carries on along its face, not through the building
      const dn = dirx * nx + dirz * nz;
      if (dn < 0) {
        dirx -= nx * dn;
        dirz -= nz * dn;
        const l = Math.hypot(dirx, dirz);
        if (l > 0.3) {
          dirx /= l;
          dirz /= l;
        } else dirx = dirz = 0;
      }
    }
    const ux = ny ? ax : ax + nx * 1.2;
    const uz = ny ? az : az + nz * 1.2;
    const len = Math.min(dist, this.safeLength(ax, ay, az, ux, uz, p.x, p.z, dirx, dirz));
    if (len < MIN_ROPE) return false;
    out.x = ax; out.y = ay; out.z = az;
    out.nx = nx; out.ny = ny; out.nz = nz;
    out.length = len;
    out.dist = dist;
    out.kind = kind;
    out.building = building;
    return true;
  }

  /** Roof edges and tree tops within SNAP of the look ray, closest to it first. */
  _snapSwing(p, out) {
    this._gatherEdges(p, K.maxRange, p.y - 25, true);
    for (let tries = 0; tries < VERIFY; tries++) {
      const i = this._popBest();
      if (i < 0) break;
      const ref = cRef[i];
      if (ref === TREE) {
        if (this._tryAnchor(p, cX[i], cY[i], cZ[i], 0, 1, 0, 'tree', null, out)) return true;
      } else if (this._tryAnchor(p, cX[i] + cNX[i] * 0.05, cY[i], cZ[i] + cNZ[i] * 0.05, cNX[i], 0, cNZ[i], 'roof', ref, out)) return true;
    }
    return false;
  }

  /**
   * Candidate points near the ray: roof-edge samples (edges facing the eye, or any edge when the eye
   * is above the roof) of buildings topping out above `minTop`, plus tree tops when `trees`.
   * Score = angle off the ray (+ a hair of distance so the nearer of two equals wins).
   */
  _gatherEdges(p, range, minTop, trees) {
    const o = this.o, d = this.d;
    const cosMax = Math.cos(SNAP);
    this.count = 0;
    const push = (x, y, z, nx, nz, ref) => {
      const vx = x - o.x, vy = y - o.y, vz = z - o.z;
      const l = Math.hypot(vx, vy, vz);
      if (l < 1) return;
      const c = (vx * d.x + vy * d.y + vz * d.z) / l;
      if (c < cosMax) return;
      if (Math.hypot(x - p.x, y - p.y, z - p.z) > range) return;
      const i = this.count;
      if (i >= MAX_CAND) return;
      cX[i] = x; cY[i] = y; cZ[i] = z;
      cNX[i] = nx; cNZ[i] = nz;
      cS[i] = Math.acos(Math.min(1, c)) + l / 4000;
      cRef[i] = ref;
      this.count++;
    };
    const near = this.col.buildingsNear(p.x, p.z, range, this._near);
    for (let bi = 0; bi < near.length; bi++) {
      const b = near[bi];
      if (b.top < minTop) continue;
      const inf = infoOf(b);
      const above = o.y > b.top;
      const spacing = clamp(inf.perim / 60, 2, 4);
      const ring = b.ring;
      const n = ring.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const ax = ring[j], az = ring[j + 1];
        const ex = ring[i] - ax, ez = ring[i + 1] - az;
        const len = Math.hypot(ex, ez);
        if (len < 0.5) continue;
        const nx = (inf.sign * ez) / len;
        const nz = (-inf.sign * ex) / len;
        if (!above && (o.x - ax) * nx + (o.z - az) * nz <= 0) continue;
        const cnt = Math.max(1, Math.round(len / spacing));
        for (let k = 0; k < cnt; k++) {
          const t = (k + 0.5) / cnt;
          push(ax + ex * t, b.top, az + ez * t, nx, nz, b);
        }
      }
    }
    const tl = trees && this.world.vegetation?.trees;
    if (tl) {
      for (let i = 0; i < tl.length; i++) {
        const t = tl[i];
        if (!t.top || Math.abs(t.x - p.x) > range || Math.abs(t.z - p.z) > range) continue;
        push(t.x, t.top - 0.6, t.z, 0, 0, TREE);
      }
    }
  }

  _popBest() {
    let best = -1;
    let bestS = Infinity;
    for (let i = 0; i < this.count; i++) {
      if (cS[i] < bestS) {
        bestS = cS[i];
        best = i;
      }
    }
    if (best >= 0) cS[best] = Infinity;
    return best;
  }

  /**
   * Nothing solid to swing from where you look: park the companion drone out along the look
   * direction (raised to at least ~26° so the arc swings you that way), where a rooftop would have
   * been. It only works below `droneCeiling` above the ground.
   */
  _droneSwing(p, speed, out) {
    if (!K.drone) return false;
    const d = this.d;
    let hx = d.x, hz = d.z;
    const hl = Math.hypot(hx, hz);
    if (hl < 0.05) return false; // looking straight up / down: no direction to swing in
    hx /= hl;
    hz /= hl;
    const e = clamp(Math.atan2(d.y, hl), 0.45, 1.15);
    const ce = Math.cos(e), se = Math.sin(e);
    const street = this.col.terrain.heightAt(p.x, p.z);
    const r0 = clamp(26 + speed * 0.5, 26, 44);
    for (const r of [r0, r0 * 0.65]) {
      const ax = p.x + hx * ce * r;
      const az = p.z + hz * ce * r;
      const g = this.col.groundAt(ax, az);
      let ay = Math.max(p.y + se * r, g + K.droneMin);
      ay = Math.min(ay, Math.max(g, street) + K.droneCeiling);
      if (ay < p.y + 6) {
        out.reason = 'high';
        continue;
      }
      _a.x = p.x; _a.y = p.y + 0.8; _a.z = p.z;
      _b.x = ax; _b.y = ay; _b.z = az;
      if (!this.col.lineOfSight(_a, _b)) {
        out.reason = out.reason || 'blocked';
        continue;
      }
      const dist = Math.hypot(ax - p.x, ay - p.y, az - p.z);
      const len = Math.min(dist, this.safeLength(ax, ay, az, ax, az, p.x, p.z, hx, hz));
      if (len < 7) continue;
      out.x = ax; out.y = ay; out.z = az;
      out.nx = 0; out.ny = 1; out.nz = 0;
      out.length = len;
      out.dist = dist;
      out.building = null;
      out.kind = 'drone';
      return true;
    }
    return false;
  }

  // ─────────────────────────────────────────────────────────────── zip ──
  /**
   * Web-zip target for body centre `p` from the last cast(). Fills `out`:
   *  kind 'perch' -> land on a roof at (x,y,z); 'wall' -> cling to a wall with feet at (x,y,z);
   *  'drone' -> pulled to the drone out along the look direction, then let go with the momentum.
   * (wx,wy,wz) is where the web sticks; (apx,apy,apz) is where the straight-line pull aims.
   * Returns the kind, or '' with out.reason set.
   */
  zipFrom(p, speed, out) {
    const L = this.look;
    out.reason = '';
    out.kind = '';
    out.heli = null;
    if (this._heliZip(p, out)) return out.kind;
    if ((L.type === 'wall' || L.type === 'roof') && L.dist > 2.5) {
      if (L.dist <= K.zipRange) {
        if (this._solidZip(out)) return out.kind;
      } else out.reason = 'far';
    }
    if (this._snapZip(p, out)) return out.kind;
    if (this._droneZip(p, speed, out)) return out.kind;
    out.kind = '';
    return '';
  }

  _solidZip(out) {
    const L = this.look;
    const b = L.building;
    const hx = L.x, hy = L.y, hz = L.z;
    out.dist = L.dist;
    if (L.type === 'roof') return this._setPerch(out, hx, b.top, hz, hx, b.top, hz, hx, b.top + 0.4, hz, 0, 0, b);
    const nx = L.nx, nz = L.nz;
    if (b.top - hy <= 40 && this._roofAt(b, hx - nx * 0.9, hz - nz * 0.9)) {
      // within reach of the top: go over the edge onto the roof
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

  /** Nothing under the crosshair: the roof edge closest to the ray (within SNAP). */
  _snapZip(p, out) {
    this._gatherEdges(p, K.zipRange, -Infinity, false);
    for (let tries = 0; tries < VERIFY; tries++) {
      const i = this._popBest();
      if (i < 0) break;
      const b = cRef[i];
      const bx = cX[i], bz = cZ[i], bnx = cNX[i], bnz = cNZ[i];
      _a.x = p.x; _a.y = p.y + 0.6; _a.z = p.z;
      _b.x = bx + bnx * 0.3; _b.y = b.top + 0.3; _b.z = bz + bnz * 0.3;
      if (!this.col.lineOfSight(_a, _b)) continue;
      if (!this._roofAt(b, bx - bnx * 0.9, bz - bnz * 0.9)) continue;
      out.dist = Math.hypot(bx - p.x, b.top - p.y, bz - p.z);
      return this._setPerch(out, bx - bnx * 0.9, b.top, bz - bnz * 0.9, bx, b.top, bz, bx + bnx * 0.7, b.top + 0.9, bz + bnz * 0.7, bnx, bnz, b);
    }
    return false;
  }

  /** Open sky: zip to the drone, parked along the look ray (kept a little above level). */
  _droneZip(p, speed, out) {
    if (!K.drone) return false;
    const d = this.d;
    let hx = d.x, hz = d.z;
    const hl = Math.hypot(hx, hz);
    if (hl < 0.05) return false;
    hx /= hl;
    hz /= hl;
    const e = clamp(Math.atan2(d.y, hl), 0.08, 1.2);
    const ce = Math.cos(e), se = Math.sin(e);
    const street = this.col.terrain.heightAt(p.x, p.z);
    const r0 = clamp(24 + speed * 0.4, 24, 40);
    for (const r of [r0, r0 * 0.6]) {
      const ax = p.x + hx * ce * r;
      const az = p.z + hz * ce * r;
      const g = this.col.groundAt(ax, az);
      let ay = Math.max(p.y + se * r, g + 4);
      ay = Math.min(ay, Math.max(g, street) + K.droneCeiling);
      if (ay < p.y - 1) {
        out.reason = 'high';
        continue;
      }
      _a.x = p.x; _a.y = p.y + 0.6; _a.z = p.z;
      _b.x = ax; _b.y = ay; _b.z = az;
      if (!this.col.lineOfSight(_a, _b)) {
        out.reason = out.reason || 'blocked';
        continue;
      }
      out.kind = 'drone';
      out.x = out.wx = out.apx = ax;
      out.y = out.wy = ay;
      out.apy = ay - 2.4; // hands on the drone, body hanging below it
      out.z = out.wz = out.apz = az;
      out.nx = hx; out.nz = hz; // the pull direction (for the let-go)
      out.dist = Math.hypot(ax - p.x, ay - p.y, az - p.z);
      out.building = null;
      return true;
    }
    return false;
  }

  /** The GTPD helicopter the look ray points at within `range` of body centre p, or null. */
  _heliOnRay(p, range) {
    const helis = this.world.traffic?.police?.helis?.list;
    if (!helis) return null;
    const o = this.o, d = this.d, L = this.look;
    const hitT = L.type ? Math.hypot(L.x - o.x, L.y - o.y, L.z - o.z) : Infinity;
    let best = null;
    let bestA = Infinity;
    for (const h of helis) {
      if (!h.active || h.down || h.stolen) continue;
      const vx = h.ax - o.x, vy = h.ay + 1 - o.y, vz = h.az - o.z;
      const l = Math.hypot(vx, vy, vz);
      const t = vx * d.x + vy * d.y + vz * d.z;
      if (t <= 0 || t > hitT + 3) continue;
      const ang = Math.acos(clamp(t / l, -1, 1));
      if (ang > Math.max(SNAP, Math.atan2(HELI_R, l))) continue;
      const dist = Math.hypot(h.ax - p.x, h.ay - p.y, h.az - p.z);
      if (dist < 4 || dist > range) continue;
      if (ang < bestA) {
        bestA = ang;
        best = h;
      }
    }
    if (!best) return null;
    _a.x = p.x; _a.y = p.y + 0.8; _a.z = p.z;
    _b.x = best.ax; _b.y = best.ay - 0.3; _b.z = best.az;
    return this.col.lineOfSight(_a, _b) ? best : null;
  }

  _heliSwing(p, out) {
    const h = this._heliOnRay(p, K.maxRange);
    if (!h) return false;
    const dist = Math.hypot(h.ax - p.x, h.ay - p.y, h.az - p.z);
    const len = Math.min(dist, this.safeLength(h.ax, h.ay, h.az, h.ax, h.az, p.x, p.z, 0, 0));
    if (len < MIN_ROPE) return false;
    out.x = h.ax; out.y = h.ay; out.z = h.az;
    out.nx = 0; out.ny = 1; out.nz = 0;
    out.length = len;
    out.dist = dist;
    out.kind = 'heli';
    out.building = null;
    out.heli = h;
    out.gen = h.gen;
    return true;
  }

  /** Zip to a helicopter: pulled up to its skids and flung on, like the drone. */
  _heliZip(p, out) {
    const h = this._heliOnRay(p, K.zipRange);
    if (!h) return false;
    const hl = Math.hypot(h.ax - p.x, h.az - p.z) || 1;
    out.kind = 'heli';
    out.x = out.wx = out.apx = h.ax;
    out.y = out.wy = h.ay;
    out.apy = h.ay - 2.4;
    out.z = out.wz = out.apz = h.az;
    out.nx = (h.ax - p.x) / hl; out.nz = (h.az - p.z) / hl;
    out.dist = Math.hypot(h.ax - p.x, h.ay - p.y, h.az - p.z);
    out.building = null;
    out.heli = h;
    out.gen = h.gen;
    return true;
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
