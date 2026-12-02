import * as THREE from 'three';

// Shared toolkit for the hand-built landmarks: a merged vertex-coloured mesh builder,
// a box-stroke font, shared materials and collision helpers.

const _m = new THREE.Matrix4();
const _n = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

// unit primitives (centred, size 1), shared by every builder
const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1).toNonIndexed(),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1).toNonIndexed(),
  cone: new THREE.ConeGeometry(0.5, 1, 10, 1).toNonIndexed(),
  pyr: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed(),
  sphere: new THREE.SphereGeometry(0.5, 10, 6).toNonIndexed(),
  dome: new THREE.SphereGeometry(0.5, 28, 7, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(),
};

/** Accumulates triangles (position, normal, colour) and builds one merged mesh. */
export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
  }
  get empty() {
    return this.pos.length === 0;
  }
  /** Append a non-indexed geometry transformed by matrix m, painted a single colour. */
  addGeometry(geo, m, color) {
    _n.getNormalMatrix(m);
    _c.set(color);
    const P = geo.attributes.position, N = geo.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      this.col.push(_c.r, _c.g, _c.b);
    }
  }
  /** Primitive at (x, y, z) = centre, sized (sx, sy, sz), rotated yaw (about y) then pitch/roll. */
  prim(kind, x, y, z, sx, sy, sz, color, yaw = 0, pitch = 0, roll = 0) {
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.addGeometry(PRIM[kind], _m, color);
  }
  box(x, y, z, sx, sy, sz, color, yaw = 0, pitch = 0, roll = 0) {
    this.prim('box', x, y, z, sx, sy, sz, color, yaw, pitch, roll);
  }
  /** Box whose base sits at y0 (handy for things standing on the ground). */
  boxUp(x, y0, z, sx, sy, sz, color, yaw = 0) {
    this.prim('box', x, y0 + sy / 2, z, sx, sy, sz, color, yaw);
  }
  cyl(x, y0, z, r, h, color, kind = 'cyl') {
    this.prim(kind, x, y0 + h / 2, z, r * 2, h, r * 2, color);
  }
  /** Thin beam between two 3D points with square cross-section w. */
  beam(ax, ay, az, bx, by, bz, w, color, w2 = w) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1e-4;
    _v.set(dx / len, dy / len, dz / len);
    _q.setFromUnitVectors(_up, _v);
    _m.compose(_p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, _s.set(w, len, w2));
    this.addGeometry(PRIM.box, _m, color);
  }
  /** Oriented box from an explicit basis: centre c, axes (unit) a/b/n with full sizes. */
  basisBox(cx, cy, cz, ax, ay, az, la, bx, by, bz, lb, nx, ny, nz, ln, color) {
    _m.set(ax * la, bx * lb, nx * ln, cx, ay * la, by * lb, ny * ln, cy, az * la, bz * lb, nz * ln, cz, 0, 0, 0, 1);
    this.addGeometry(PRIM.box, _m, color);
  }
  /** Single quad (a,b,c,d counter-clockwise when seen from the front). */
  quad(a, b, c, d, color) {
    _c.set(color);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(_c.r, _c.g, _c.b);
    }
  }
  /** Vertical prism over a flat ring [x0,z0,...] from y0 to y1 (walls + top cap). */
  prism(ring, y0, y1, color, capColor = color) {
    const n = ring.length;
    let area = 0;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const a = [ring[j], y0, ring[j + 1]], b = [ring[i], y0, ring[i + 1]];
      const c = [ring[i], y1, ring[i + 1]], d = [ring[j], y1, ring[j + 1]];
      if (area > 0) this.quad(b, a, d, c, color);
      else this.quad(a, b, c, d, color);
    }
    const pts = [];
    for (let i = 0; i < n; i += 2) pts.push(new THREE.Vector2(ring[i], ring[i + 1]));
    const tris = THREE.ShapeUtils.triangulateShape(pts, []);
    _c.set(capColor);
    for (const t of tris) {
      const A = pts[t[0]], B = pts[t[1]], C = pts[t[2]];
      const cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
      const order = cross < 0 ? [A, B, C] : [A, C, B];
      for (const p of order) {
        this.pos.push(p.x, y1, p.y);
        this.nor.push(0, 1, 0);
        this.col.push(_c.r, _c.g, _c.b);
      }
    }
  }
  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
  build(material, { shadow = false } = {}) {
    if (this.empty) return null;
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}
const _up = new THREE.Vector3(0, 1, 0);

// ── box-stroke capital font on a 4 × 6 grid ───────────────────────────────────────────────
const O = [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0]];
const P = [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]];
export const FONT = {
  A: [[0, 0, 0, 4.5], [0, 4.5, 2, 6], [2, 6, 4, 4.5], [4, 4.5, 4, 0], [0, 3, 4, 3]],
  B: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 4], [4, 4, 3, 3], [0, 3, 3, 3], [3, 3, 4, 2], [4, 2, 4, 1], [4, 1, 3, 0], [3, 0, 0, 0]],
  C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]],
  D: [[0, 0, 0, 6], [0, 6, 2.5, 6], [2.5, 6, 4, 4.5], [4, 4.5, 4, 1.5], [4, 1.5, 2.5, 0], [2.5, 0, 0, 0]],
  E: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [0, 3, 3, 3]],
  F: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 3, 3, 3]],
  G: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 3], [4, 3, 2, 3]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[2, 0, 2, 6], [0.8, 6, 3.2, 6], [0.8, 0, 3.2, 0]],
  J: [[4, 6, 4, 0], [4, 0, 0, 0], [0, 0, 0, 2]],
  K: [[0, 0, 0, 6], [0, 3, 4, 6], [0, 3, 4, 0]],
  L: [[0, 6, 0, 0], [0, 0, 4, 0]],
  M: [[0, 0, 0, 6], [0, 6, 2, 3], [2, 3, 4, 6], [4, 6, 4, 0]],
  N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]],
  O,
  P,
  Q: [...O, [2.5, 1.5, 4.4, -0.4]],
  R: [...P, [1.5, 3, 4, 0]],
  S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]],
  V: [[0, 6, 2, 0], [2, 0, 4, 6]],
  W: [[0, 6, 1, 0], [1, 0, 2, 3], [2, 3, 3, 0], [3, 0, 4, 6]],
  X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3], [4, 6, 2, 3], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6], [4, 6, 0, 0], [0, 0, 4, 0]],
  '|': [[2, -0.5, 2, 6.5]],
};

/**
 * Add one letter in a vertical plane. (ox, oy, oz) = bottom-left corner of the letter,
 * (rx, rz) = unit "right" direction along the wall; the letter faces the normal (rz, -rx)
 * rotated so it reads correctly from the front. size = letter height.
 */
export function addLetter(builder, ch, ox, oy, oz, rx, rz, size, color, depth = 0.25) {
  const segs = FONT[ch];
  if (!segs) return;
  const k = size / 6;
  const t = Math.max(0.12, size * 0.13);
  // front normal: right × up
  const nx = -rz, nz = rx;
  for (const [u0, v0, u1, v1] of segs) {
    const du = (u1 - u0) * k, dv = (v1 - v0) * k;
    const len = Math.hypot(du, dv);
    const ax = du / len, ay = dv / len; // in-plane direction (u along right, v along up)
    // world direction of the stroke
    const wx = rx * ax, wy = ay, wz = rz * ax;
    // in-plane perpendicular
    const px = rx * -ay, py = ax, pz = rz * -ay;
    const cu = (u0 + u1) * 0.5 * k, cv = (v0 + v1) * 0.5 * k;
    builder.basisBox(ox + rx * cu + nx * depth * 0.5, oy + cv, oz + rz * cu + nz * depth * 0.5, wx, wy, wz, len + t, px, py, pz, t, nx, 0, nz, depth, color);
  }
}

/** Width of a text line at a given letter size (letter = 4 units + 1.6 gap). */
export function textWidth(text, size) {
  return (text.length * 5.6 - 1.6) * (size / 6);
}

/** Text centred at (cx, y0, cz) on a wall whose front faces (-rz, rx). */
export function addText(builder, text, cx, y0, cz, rx, rz, size, color, depth = 0.25) {
  const k = size / 6;
  const w = textWidth(text, size);
  let u = -w / 2;
  for (const ch of text) {
    if (ch !== ' ') addLetter(builder, ch, cx + rx * u, y0, cz + rz * u, rx, rz, size, color, depth);
    u += 5.6 * k;
  }
}

// ── materials ──────────────────────────────────────────────────────────────────────────────
export function createMaterials() {
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  // emissive-looking parts (lamp heads, lit signs, window dots): brightness follows night
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  // night-only light (distant window dots): fades up from black, meshes hidden in daylight
  const nightGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const water = new THREE.MeshLambertMaterial({ color: '#7fb4d6', transparent: true, opacity: 0.55, depthWrite: false });
  const nightMeshes = [];
  return {
    solid,
    glow,
    nightGlow,
    water,
    /** Meshes using nightGlow: hidden entirely in daylight. */
    nightMeshes,
    setNight(night) {
      glow.color.setScalar(1 + 0.85 * night);
      nightGlow.color.setScalar(night);
      for (const m of nightMeshes) m.visible = night > 0.2;
    },
  };
}

// ── collision helpers ─────────────────────────────────────────────────────────────────────
function ringBounds(ring) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    minX = Math.min(minX, ring[i]);
    maxX = Math.max(maxX, ring[i]);
    minZ = Math.min(minZ, ring[i + 1]);
    maxZ = Math.max(maxZ, ring[i + 1]);
  }
  return { minX, minZ, maxX, maxZ };
}

/** Register a solid prism so the player can stand on it / swing from it. */
export function addSolid(collision, ring, bottom, top, name, base) {
  const r = ring instanceof Float32Array ? ring : new Float32Array(ring);
  const bb = ringBounds(r);
  const b = {
    name,
    kind: 'landmark',
    ring: r,
    holes: [],
    ...bb,
    x: (bb.minX + bb.maxX) / 2,
    z: (bb.minZ + bb.maxZ) / 2,
    radius: 0.5 * Math.hypot(bb.maxX - bb.minX, bb.maxZ - bb.minZ),
    base: base ?? (bottom === -Infinity ? top - 30 : bottom),
    bottom,
    top,
    hidden: false,
    landmark: true,
  };
  collision.addBuilding(b);
  return b;
}

/** Ring for a yawed rectangle centred at (x, z). */
export function rectRing(x, z, hx, hz, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const out = [];
  for (const [a, b] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) out.push(x + a * c + b * s, z - a * s + b * c);
  return out;
}

/**
 * Longest footprint edge whose outward normal points along (dx, dz) (within ~37°).
 * Returns { ax, az, bx, bz, mx, mz, nx, nz, rx, rz, len } where (nx, nz) is the outward normal and
 * (rx, rz) the reading direction for text on that face, or null.
 */
export function edgeFacing(ring, dx, dz) {
  const n = ring.length;
  let area = 0;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  let best = null;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    const ex = bx - ax, ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 1) continue;
    let nx = ez / len, nz = -ex / len;
    if (area < 0) {
      nx = -nx;
      nz = -nz;
    }
    if (nx * dx + nz * dz < 0.8) continue;
    if (!best || len > best.len) best = { ax, az, bx, bz, mx: (ax + bx) / 2, mz: (az + bz) / 2, nx, nz, rx: nz, rz: -nx, len };
  }
  return best;
}

/** Drop vertices closer than tol to the line through their neighbours (small jogs in OSM outlines). */
export function simplifyRing(ring, tol = 1.2) {
  let pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push([ring[i], ring[i + 1]]);
  for (let changed = true; changed && pts.length > 3;) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 3; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], p = pts[i], b = pts[(i + 1) % pts.length];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      const len = Math.hypot(ex, ez) || 1e-6;
      const d = Math.abs((p[0] - a[0]) * ez - (p[1] - a[1]) * ex) / len;
      if (d < tol || Math.hypot(p[0] - a[0], p[1] - a[1]) < tol * 0.5) {
        pts.splice(i, 1);
        changed = true;
      }
    }
  }
  return pts.flat();
}

/**
 * Hipped roof over a footprint: sloped planes rise from the eaves (ring at y, pushed out by eave)
 * to the ring inset by `inset` at y + rise, capped flat. Good enough for the slate roofs of
 * the old red-brick halls; pass a simplified ring.
 */
export function addHipRoof(builder, ring, y, inset, rise, color, eave = 0.4) {
  const n = ring.length / 2;
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  const s = area > 0 ? 1 : -1;
  // inward-offset vertex by distance d (mitre, clamped)
  const off = (i, d) => {
    const p = i * 2, a = ((i + n - 1) % n) * 2, b = ((i + 1) % n) * 2;
    const e0x = ring[p] - ring[a], e0z = ring[p + 1] - ring[a + 1];
    const e1x = ring[b] - ring[p], e1z = ring[b + 1] - ring[p + 1];
    const l0 = Math.hypot(e0x, e0z) || 1, l1 = Math.hypot(e1x, e1z) || 1;
    // inward normals (left of the edge for counter-clockwise rings in x/z)
    const n0x = (-e0z / l0) * s, n0z = (e0x / l0) * s, n1x = (-e1z / l1) * s, n1z = (e1x / l1) * s;
    let mx = n0x + n1x, mz = n0z + n1z;
    const k = Math.min(2.5, 1 / Math.max(0.2, (1 + n0x * n1x + n0z * n1z) / 2));
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const dd = d * Math.sqrt(k);
    return [ring[p] + mx * dd, ring[p + 1] + mz * dd];
  };
  const outer = [], inner = [];
  for (let i = 0; i < n; i++) {
    outer.push(off(i, -eave));
    inner.push(off(i, inset));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = [outer[i][0], y, outer[i][1]], b = [outer[j][0], y, outer[j][1]];
    const c = [inner[j][0], y + rise, inner[j][1]], d = [inner[i][0], y + rise, inner[i][1]];
    if (s > 0) builder.quad(b, a, d, c, color);
    else builder.quad(a, b, c, d, color);
  }
  const cap = inner.flat();
  builder.prism(cap, y + rise - 0.05, y + rise, color);
  return cap;
}

/**
 * Thin band following every edge of a footprint ring (roof trim, cornices). With `dir` = [dx, dz],
 * only edges whose outward normal points that way (dot > minDot) get one.
 */
export function addRingBand(builder, ring, y0, h, out, thick, color, dir = null, minDot = 0.5) {
  const n = ring.length;
  let area = 0;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    const ex = bx - ax, ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 0.3) continue;
    let nx = ez / len, nz = -ex / len;
    if (area < 0) {
      nx = -nx;
      nz = -nz;
    }
    if (dir && nx * dir[0] + nz * dir[1] < minDot) continue;
    const off = out - thick / 2;
    builder.box((ax + bx) / 2 + nx * off, y0 + h / 2, (az + bz) / 2 + nz * off, len + thick, h, thick, color, Math.atan2(ex, ez) + Math.PI / 2);
  }
}
