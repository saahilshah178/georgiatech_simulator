import * as THREE from 'three';

// Geometry accumulator for the building chunks, plus the 2D polygon helpers the mesher needs.
// Everything a building is made of — walls, roofs, cornices, columns, glass — lands in the same
// chunk mesh and is told apart in the shader by its `aSurf` kind (see shader.js).

export const KIND = { FACADE: 0, ROOF: 1, SOLID: 2, GLASS: 3, GLOW: 4 };

class Grow {
  constructor(n) {
    this.a = new Float32Array(n);
    this.n = 0;
  }
  need(k) {
    if (this.n + k > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a.subarray(0, this.n));
      this.a = b;
    }
  }
  push2(a, b) { this.need(2); const d = this.a; let n = this.n; d[n++] = a; d[n++] = b; this.n = n; }
  push3(a, b, c) { this.need(3); const d = this.a; let n = this.n; d[n++] = a; d[n++] = b; d[n++] = c; this.n = n; }
  push4(a, b, c, e) { this.need(4); const d = this.a; let n = this.n; d[n++] = a; d[n++] = b; d[n++] = c; d[n++] = e; this.n = n; }
  done() { return this.a.slice(0, this.n); }
}

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n3 = new THREE.Matrix3();

const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1).toNonIndexed(),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1).toNonIndexed(),
  cone: new THREE.ConeGeometry(0.5, 1, 12, 1).toNonIndexed(),
  pyr: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(),
  dome: new THREE.SphereGeometry(0.5, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(),
};

export class ChunkBuilder {
  constructor() {
    this.pos = new Grow(4096);
    this.nor = new Grow(4096);
    this.col = new Grow(4096);
    this.uv = new Grow(2048);
    this.surf = new Grow(4096);
    this.gnd = new Grow(2048);
    this.idx = [];
    this.n = 0;
    // facade vertices: ground height relative to the floor line here, and its slope along the wall
    this.g = 0;
    this.gs = 0;
    // anything else drawn while this is set vanishes when that interior slot is shown (door glass)
    this.gate = 0;
  }
  /**
   * One vertex. c = THREE.Color (linear), (u, v) metres, surf = (kind, row/layer, a, b). For every kind
   * but a facade, b is the interior slot (1-4) that hides it, or 0.
   */
  vert(x, y, z, nx, ny, nz, c, u, v, kind, row, sa, sb) {
    this.pos.push3(x, y, z);
    this.nor.push3(nx, ny, nz);
    this.col.push3(c.r, c.g, c.b);
    this.uv.push2(u, v);
    this.surf.push4(kind, row, sa, kind === KIND.FACADE ? sb : sb || this.gate);
    this.gnd.push2(this.g, this.gs);
    return this.n++;
  }
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }
  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }
  /** A unit primitive placed at centre (x, y, z) scaled (sx, sy, sz), yawed about y. Solid trim by default. */
  prim(kind, x, y, z, sx, sy, sz, color, layer, yaw = 0, surfKind = KIND.SOLID, sa = 0, pitch = 0, roll = 0) {
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _n3.getNormalMatrix(_m);
    const geo = PRIM[kind];
    const P = geo.attributes.position, N = geo.attributes.normal;
    const base = this.n;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      const px = _v.x, py = _v.y, pz = _v.z;
      _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize();
      this.vert(px, py, pz, _v.x, _v.y, _v.z, color, 0, 0, surfKind, layer, sa, 0);
    }
    for (let i = 0; i < P.count; i += 3) this.idx.push(base + i, base + i + 1, base + i + 2);
  }
  /** Box standing on y0. */
  box(x, y0, z, sx, sy, sz, color, layer, yaw = 0, surfKind = KIND.SOLID, sa = 0) {
    this.prim('box', x, y0 + sy / 2, z, sx, sy, sz, color, layer, yaw, surfKind, sa);
  }
  cyl(x, y0, z, r, h, color, layer, kind = 'cyl') {
    this.prim(kind, x, y0 + h / 2, z, r * 2, h, r * 2, color, layer);
  }
  /** A flat quad from four corners [x, y, z] (counter-clockwise seen from the front). */
  face(a, b, c, d, color, layer, surfKind = KIND.SOLID, sa = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, color, 0, 0, surfKind, layer, sa, 0);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, color, lu, 0, surfKind, layer, sa, 0);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, color, lu, lv, surfKind, layer, sa, 0);
    const i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, color, 0, lv, surfKind, layer, sa, 0);
    this.quad(i0, i1, i2, i3);
  }
  /** Vertical prism over a flat ring from y0 to y1 with a top cap. */
  prism(ring, y0, y1, color, layer, capColor = color, surfKind = KIND.SOLID) {
    const n = ring.length;
    const area = signedArea(ring);
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const a = [ring[j], y0, ring[j + 1]], b = [ring[i], y0, ring[i + 1]];
      const c = [ring[i], y1, ring[i + 1]], d = [ring[j], y1, ring[j + 1]];
      if (area > 0) this.face(b, a, d, c, color, layer, surfKind);
      else this.face(a, b, c, d, color, layer, surfKind);
    }
    this.cap(ring, [], y1, capColor, layer, true, surfKind);
  }
  /** Flat polygon cap at height y facing up (or down). uv = world x/z. */
  cap(ring, holes, y, color, layer, up = true, surfKind = KIND.ROOF, sa = 0) {
    const { tris, verts } = triangulate(ring, holes);
    const base = this.n;
    for (const v of verts) this.vert(v.x, y, v.y, 0, up ? 1 : -1, 0, color, v.x, v.y, surfKind, layer, sa, 0);
    for (const t of tris) {
      const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (cross < 0 === up) this.tri(base + t[0], base + t[1], base + t[2]);
      else this.tri(base + t[0], base + t[2], base + t[1]);
    }
  }
  build(material) {
    if (!this.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos.done(), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor.done(), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col.done(), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(this.uv.done(), 2));
    geo.setAttribute('aSurf', new THREE.BufferAttribute(this.surf.done(), 4));
    geo.setAttribute('aGnd', new THREE.BufferAttribute(this.gnd.done(), 2));
    geo.setIndex(this.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

// ------------------------------------------------------------------------------------------
// 2D polygon helpers. Rings are flat arrays [x0, z0, x1, z1, ...].
// ------------------------------------------------------------------------------------------

export function signedArea(ring) {
  let a = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return a / 2;
}

export function triangulate(ring, holes = []) {
  const contour = [];
  for (let i = 0; i < ring.length; i += 2) contour.push(new THREE.Vector2(ring[i], ring[i + 1]));
  const hs = holes.map((h) => {
    const arr = [];
    for (let i = 0; i < h.length; i += 2) arr.push(new THREE.Vector2(h[i], h[i + 1]));
    return arr;
  });
  let tris;
  try {
    tris = THREE.ShapeUtils.triangulateShape(contour, hs);
  } catch {
    tris = [];
  }
  return { tris, verts: contour.concat(...hs) };
}

/**
 * Offset a ring by d metres (positive = outward) with mitred corners. Sharp corners are clamped so a
 * spike never shoots out further than 3 d.
 */
export function offsetRing(ring, d) {
  const n = ring.length / 2;
  const sgn = signedArea(ring) > 0 ? 1 : -1;
  const out = new Float32Array(ring.length);
  for (let i = 0; i < n; i++) {
    const p = ((i + n - 1) % n) * 2, c = i * 2, q = ((i + 1) % n) * 2;
    let e0x = ring[c] - ring[p], e0z = ring[c + 1] - ring[p + 1];
    let e1x = ring[q] - ring[c], e1z = ring[q + 1] - ring[c + 1];
    const l0 = Math.hypot(e0x, e0z) || 1, l1 = Math.hypot(e1x, e1z) || 1;
    e0x /= l0; e0z /= l0; e1x /= l1; e1z /= l1;
    // outward normals of the two edges
    const n0x = e0z * sgn, n0z = -e0x * sgn, n1x = e1z * sgn, n1z = -e1x * sgn;
    let mx = n0x + n1x, mz = n0z + n1z;
    const ml = Math.hypot(mx, mz);
    if (ml < 1e-4) { mx = n0x; mz = n0z; } else { mx /= ml; mz /= ml; }
    const cos = Math.max(0.34, mx * n0x + mz * n0z);
    out[c] = ring[c] + (mx * d) / cos;
    out[c + 1] = ring[c + 1] + (mz * d) / cos;
  }
  return out;
}

/** Clip a ring to the half-plane a*x + b*z >= c (Sutherland–Hodgman). Returns a flat array (possibly empty). */
export function clipRing(ring, a, b, c) {
  const out = [];
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const x0 = ring[j], z0 = ring[j + 1], x1 = ring[i], z1 = ring[i + 1];
    const d0 = a * x0 + b * z0 - c, d1 = a * x1 + b * z1 - c;
    if (d0 >= 0) {
      if (d1 >= 0) out.push(x1, z1);
      else {
        const t = d0 / (d0 - d1);
        out.push(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
      }
    } else if (d1 >= 0) {
      const t = d0 / (d0 - d1);
      out.push(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, x1, z1);
    }
  }
  // drop repeated points
  const res = [];
  for (let i = 0; i < out.length; i += 2) {
    const k = res.length;
    if (k >= 2 && Math.abs(out[i] - res[k - 2]) < 1e-4 && Math.abs(out[i + 1] - res[k - 1]) < 1e-4) continue;
    res.push(out[i], out[i + 1]);
  }
  if (res.length >= 4 && Math.abs(res[0] - res[res.length - 2]) < 1e-4 && Math.abs(res[1] - res[res.length - 1]) < 1e-4) res.length -= 2;
  return res.length >= 6 ? res : [];
}

/**
 * The tightest rectangle around a ring, tried along each edge direction.
 * @returns {{cx, cz, ax, az, px, pz, hl, hw, fill}} centre, long axis (unit), short axis (unit), half length / width,
 *          and how much of the rectangle the ring fills (1 = a rectangle).
 */
export function orientedBox(ring) {
  const n = ring.length;
  let best = null;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    let ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1];
    const l = Math.hypot(ex, ez);
    if (l < 0.5) continue;
    ex /= l; ez /= l;
    let lo = Infinity, hi = -Infinity, lo2 = Infinity, hi2 = -Infinity;
    for (let k = 0; k < n; k += 2) {
      const s = ring[k] * ex + ring[k + 1] * ez, t = -ring[k] * ez + ring[k + 1] * ex;
      if (s < lo) lo = s;
      if (s > hi) hi = s;
      if (t < lo2) lo2 = t;
      if (t > hi2) hi2 = t;
    }
    const area = (hi - lo) * (hi2 - lo2);
    if (!best || area < best.area - 1e-6) best = { area, ex, ez, lo, hi, lo2, hi2 };
  }
  if (!best) return null;
  const { ex, ez, lo, hi, lo2, hi2 } = best;
  const s = (lo + hi) / 2, t = (lo2 + hi2) / 2;
  const cx = s * ex - t * ez, cz = s * ez + t * ex;
  let hl = (hi - lo) / 2, hw = (hi2 - lo2) / 2;
  let ax = ex, az = ez, px = -ez, pz = ex;
  if (hw > hl) {
    [hl, hw] = [hw, hl];
    ax = -ez; az = ex; px = -ex; pz = -ez;
  }
  return { cx, cz, ax, az, px, pz, hl, hw, fill: Math.abs(signedArea(ring)) / Math.max(1e-6, best.area) };
}

/** Distance from (x, z) to the nearest edge of any of the rings. */
export function distToRings(x, z, rings) {
  let best = Infinity;
  for (const ring of rings) {
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1];
      const dx = ring[i] - ax, dz = ring[i + 1] - az;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - ax - dx * t, ez = z - az - dz * t;
      const d = ex * ex + ez * ez;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

const SMOOTH_COS = Math.cos((24 * Math.PI) / 180); // walls meeting flatter than this read as one curved wall

/** Split a ring into runs of wall that read as one facade (a straight wall, or a smooth curve). */
export function wallRuns(ring, flip = false) {
  const n = ring.length / 2;
  const outward = signedArea(ring) > 0 !== flip;
  const edges = [];
  for (let i = 0; i < n; i++) {
    const j = (i + n - 1) % n;
    const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
    const ex = bx - ax, ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 0.05) continue;
    let nx = ez / len, nz = -ex / len;
    if (!outward) { nx = -nx; nz = -nz; }
    edges.push({ ax, az, bx, bz, len, nx, nz, dx: ex / len, dz: ez / len });
  }
  const m = edges.length;
  if (!m) return { runs: [], outward };
  // a run breaks where the wall turns a real corner
  const breaks = [];
  for (let i = 0; i < m; i++) {
    const p = edges[(i + m - 1) % m], e = edges[i];
    if (p.dx * e.dx + p.dz * e.dz < SMOOTH_COS) breaks.push(i);
  }
  const runs = [];
  const start = breaks.length ? breaks[0] : 0;
  let cur = null;
  for (let k = 0; k < m; k++) {
    const i = (start + k) % m;
    const e = edges[i];
    if (!cur || (breaks.length && breaks.includes(i))) {
      cur = { edges: [], len: 0, nx: 0, nz: 0, closed: !breaks.length };
      runs.push(cur);
    }
    e.u0 = cur.len;
    cur.edges.push(e);
    cur.len += e.len;
    cur.nx += e.nx * e.len;
    cur.nz += e.nz * e.len;
  }
  for (const r of runs) {
    const l = Math.hypot(r.nx, r.nz) || 1;
    // a run that bends a long way round has no single "side"
    r.curved = l / r.len < 0.9;
    r.nx /= l;
    r.nz /= l;
  }
  return { runs, outward };
}
