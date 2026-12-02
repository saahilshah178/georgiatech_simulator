import * as THREE from 'three';
import { KIND, clipRing, distToRings, offsetRing, orientedBox, triangulate } from './mesh.js';
import { materialIndex } from './materials.js';

// Pitched roofs. A roof is a height field over the footprint, `rise(x, z)` metres above the eaves:
//
//   tent      a gable: two planes meeting at a ridge along the footprint's long axis
//   hipbox    a hip (or pyramid): four planes over a near-rectangular footprint
//   skeleton  rise = distance to the nearest wall x slope — a hipped roof for any plan (L, U, courtyards),
//             each wing getting its own ridge; capped flat it reads as a mansard
//
// The first two are meshed exactly along their creases; the skeleton is sampled on a grid aligned to
// the footprint. Collision walks on the same rise() the mesh was built from.

const D2R = Math.PI / 180;

/**
 * Work out the roof shape for a building.
 * @returns {null | {kind, rise(x,z), apex, tan, box, lines}}  null = flat roof
 */
export function roofProfile(b, roof) {
  const type = roof.type;
  if (!type || type === 'flat') return null;
  const box = orientedBox(b.ring);
  if (!box || box.hw < 0.8) return null;
  let tan = Math.tan((roof.pitch || (type === 'mansard' ? 68 : 30)) * D2R);
  const simple = !b.holes.length;
  let { ax, az, px, pz, hl, hw } = box;
  if (roof.ridge === 'short') {
    [ax, px] = [px, -ax];
    [az, pz] = [pz, -az];
    [hl, hw] = [hw, hl];
  }
  const { cx, cz } = box;
  const maxRise = roof.rise || (type === 'mansard' ? 3.2 : 11);
  if (type === 'gable' && simple && box.fill > 0.7) {
    if (hw * tan > maxRise) tan = maxRise / hw;
    const R = hw * tan;
    const rise = (x, z) => R - tan * Math.abs((x - cx) * px + (z - cz) * pz);
    const regions = [
      { planes: [[1, 0, 0]], n: [1, 0], along: [0, 1] },
      { planes: [[-1, 0, 0]], n: [-1, 0], along: [0, 1] },
    ];
    return finish({ kind: 'tent', rise, apex: R, tan, frame: { cx, cz, ax, az, px, pz, hl, hw }, regions, lines: [[1, 0, 0]] });
  }
  if ((type === 'hip' || type === 'pyramid' || type === 'gable') && simple && box.fill > 0.82) {
    if (hw * tan > maxRise) tan = maxRise / hw;
    const c = hw - hl;
    const rise = (x, z) => {
      const s = Math.abs((x - cx) * px + (z - cz) * pz), t = Math.abs((x - cx) * ax + (z - cz) * az);
      return tan * Math.min(hw - s, hl - t);
    };
    const regions = [
      { planes: [[1, 0, 0], [1, -1, c], [1, 1, c]], n: [1, 0], along: [0, 1] },
      { planes: [[-1, 0, 0], [-1, -1, c], [-1, 1, c]], n: [-1, 0], along: [0, 1] },
      { planes: [[-1, 1, -c], [1, 1, -c]], n: [0, 1], along: [1, 0] },
      { planes: [[-1, -1, -c], [1, -1, -c]], n: [0, -1], along: [1, 0] },
    ];
    const lines = [[1, 0, 0], [1, -1, c], [1, 1, c], [1, -1, -c], [1, 1, -c]];
    return finish({ kind: 'hipbox', rise, apex: hw * tan, tan, frame: { cx, cz, ax, az, px, pz, hl, hw }, regions, lines });
  }
  const frame = { cx, cz, ax, az, px, pz, hl, hw };
  if (type === 'shed') {
    // one plane, rising toward the `high` side (compass), by default across the short axis
    const comp = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[roof.high] || [px, pz];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < b.ring.length; i += 2) {
      const d = b.ring[i] * comp[0] + b.ring[i + 1] * comp[1];
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    if ((hi - lo) * tan > maxRise) tan = maxRise / (hi - lo);
    const rise = (x, z) => tan * (x * comp[0] + z * comp[1] - lo);
    return finish({ kind: 'skeleton', field: true, rise, apex: (hi - lo) * tan, tan, frame, regions: null, lines: [] });
  }
  if (type === 'vault') {
    // barrel vault spanning the short axis
    const h = roof.rise || hw * 0.45;
    const rise = (x, z) => {
      const s = ((x - cx) * px + (z - cz) * pz) / hw;
      return h * Math.sqrt(Math.max(0, 1 - s * s));
    };
    return finish({ kind: 'skeleton', field: true, rise, apex: h, tan: 1, frame, regions: null, lines: [] });
  }
  if (type === 'dome') {
    const h = roof.rise || Math.min(hw, hl) * 0.6;
    const rise = (x, z) => {
      const s = ((x - cx) * px + (z - cz) * pz) / hw, t = ((x - cx) * ax + (z - cz) * az) / hl;
      return h * Math.sqrt(Math.max(0, 1 - s * s - t * t));
    };
    return finish({ kind: 'skeleton', field: true, rise, apex: h, tan: 1, frame, regions: null, lines: [] });
  }
  if (type === 'sawtooth') {
    // north-light factory roof: a row of sheds along the long axis
    const span = roof.span || 8;
    const h = Math.min(maxRise, span * tan);
    const rise = (x, z) => {
      const t = (x - cx) * ax + (z - cz) * az + hl;
      return h * (1 - (((t % span) + span) % span) / span);
    };
    return finish({ kind: 'skeleton', field: true, cell: span / 4, rise, apex: h, tan, frame, regions: null, lines: [] });
  }
  // any plan: slope up from every wall
  const rings = [b.ring, ...b.holes];
  const rise = (x, z) => Math.min(maxRise, tan * distToRings(x, z, rings));
  let apex = 0;
  for (let i = 0; i < 40; i++) {
    const x = b.minX + ((i * 0.618) % 1) * (b.maxX - b.minX), z = b.minZ + ((i * 0.3819 + 0.2) % 1) * (b.maxZ - b.minZ);
    apex = Math.max(apex, rise(x, z));
  }
  return finish({ kind: 'skeleton', rise, apex: Math.max(apex, 0.5), tan, frame: { cx, cz, ax, az, px, pz, hl, hw }, regions: null, lines: [] });
}

function finish(p) {
  // express a (alpha, beta, gamma) constraint "alpha*s + beta*t >= gamma" in world x/z: A*x + B*z >= C
  const { cx, cz, ax, az, px, pz } = p.frame;
  p.world = (alpha, beta, gamma) => {
    const A = alpha * px + beta * ax, B = alpha * pz + beta * az;
    return [A, B, gamma + A * cx + B * cz];
  };
  return p;
}

/** Points (0..1 along a->b) where a wall crosses one of the roof's crease lines, sorted. */
export function creaseSplits(prof, x0, z0, x1, z1) {
  const ts = [];
  for (const [al, be, ga] of prof.lines) {
    const [A, B, C] = prof.world(al, be, ga);
    const d0 = A * x0 + B * z0 - C, d1 = A * x1 + B * z1 - C;
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      if (t > 0.01 && t < 0.99) ts.push(t);
    }
  }
  return ts.sort((a, b) => a - b);
}

const _c = new THREE.Color();
const _c2 = new THREE.Color();

/**
 * Mesh a pitched roof into a chunk.
 * @param cb       ChunkBuilder
 * @param b        building record
 * @param prof     from roofProfile()
 * @param roof     { mat, color, overhang, trim }
 * @param yEave    height of the eaves
 */
export function buildPitchedRoof(cb, b, prof, roof, yEave) {
  const layer = materialIndex(roof.mat || 'shingle');
  const plain = materialIndex('plain');
  _c.set(roof.color || '#55504c');
  _c2.set(roof.trim || '#e8e4da');
  const cos = 1 / Math.hypot(1, prof.tan);
  const { cx, cz, ax, az, px, pz, hw, hl } = prof.frame;

  if (prof.kind === 'skeleton') {
    skeletonRoof(cb, b, prof, yEave, layer, _c, cos);
    return;
  }
  const over = roof.overhang ?? 0.35;
  const ring = over > 0.02 ? offsetRing(b.ring, over) : b.ring;
  for (const reg of prof.regions) {
    let poly = Array.from(ring);
    for (const [al, be, ga] of reg.planes) {
      const [A, B, C] = prof.world(al, be, ga);
      poly = clipRing(poly, A, B, C);
      if (!poly.length) break;
    }
    if (poly.length < 6) continue;
    // plane normal: slopes down along +n (in the s/t frame)
    const nxw = reg.n[0] * px + reg.n[1] * ax, nzw = reg.n[0] * pz + reg.n[1] * az;
    const NX = nxw * prof.tan * cos, NY = cos, NZ = nzw * prof.tan * cos;
    const { tris, verts } = triangulate(poly, []);
    const base = cb.n;
    const half = reg.n[0] !== 0 ? hw : hl;
    for (const v of verts) {
      const s = (v.x - cx) * px + (v.y - cz) * pz, t = (v.x - cx) * ax + (v.y - cz) * az;
      const along = reg.along[0] * s + reg.along[1] * t;
      const out = reg.n[0] * s + reg.n[1] * t; // distance from the ridge side toward the eave
      cb.vert(v.x, yEave + prof.rise(v.x, v.y), v.y, NX, NY, NZ, _c, along, (half - out) / cos, KIND.ROOF, layer, 0, 0);
    }
    const under = cb.n;
    for (const v of verts) cb.vert(v.x, yEave + prof.rise(v.x, v.y) - 0.16, v.y, -NX, -NY, -NZ, _c2, 0, 0, KIND.SOLID, plain, 0, 0);
    for (const tr of tris) {
      const A2 = verts[tr[0]], B2 = verts[tr[1]], C2 = verts[tr[2]];
      const cross = (B2.x - A2.x) * (C2.y - A2.y) - (B2.y - A2.y) * (C2.x - A2.x);
      if (cross < 0) {
        cb.tri(base + tr[0], base + tr[1], base + tr[2]);
        cb.tri(under + tr[0], under + tr[2], under + tr[1]);
      } else {
        cb.tri(base + tr[0], base + tr[2], base + tr[1]);
        cb.tri(under + tr[0], under + tr[1], under + tr[2]);
      }
    }
  }
  // fascia: the edge of the roof deck, following the slope up the rakes
  const n = ring.length;
  let area = 0;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const x0 = ring[j], z0 = ring[j + 1], x1 = ring[i], z1 = ring[i + 1];
    const ts = [0, ...creaseSplits(prof, x0, z0, x1, z1), 1];
    for (let k = 0; k < ts.length - 1; k++) {
      const xa = x0 + (x1 - x0) * ts[k], za = z0 + (z1 - z0) * ts[k];
      const xb = x0 + (x1 - x0) * ts[k + 1], zb = z0 + (z1 - z0) * ts[k + 1];
      const ya = yEave + prof.rise(xa, za), yb = yEave + prof.rise(xb, zb);
      const A3 = [xa, ya - 0.2, za], B3 = [xb, yb - 0.2, zb], C3 = [xb, yb + 0.01, zb], D3 = [xa, ya + 0.01, za];
      if (area > 0) cb.face(B3, A3, D3, C3, _c2, plain);
      else cb.face(A3, B3, C3, D3, _c2, plain);
    }
  }
}

function skeletonRoof(cb, b, prof, yEave, layer, color, cos) {
  const { cx, cz, ax, az, px, pz, hl, hw } = prof.frame;
  const area = b.area;
  // finer cells on small roofs; bounded triangle count on big ones
  const cell = prof.cell || Math.max(1.1, Math.min(prof.field ? 2.5 : 4, Math.sqrt(area / 900)));
  const nt = Math.ceil((hl * 2) / cell), ns = Math.ceil((hw * 2) / cell);
  const ring = Array.from(b.ring);
  const eps = 0.25;
  const grad = (x, z) => {
    const gx = prof.rise(x + eps, z) - prof.rise(x - eps, z), gz = prof.rise(x, z + eps) - prof.rise(x, z - eps);
    return [gx / (2 * eps), gz / (2 * eps)];
  };
  for (let it = 0; it < nt; it++) {
    // strip of the footprint between two t lines
    const t0 = -hl + it * cell, t1 = t0 + cell;
    let strip = clipRing(ring, ax, az, t0 + ax * cx + az * cz);
    if (!strip.length) continue;
    strip = clipRing(strip, -ax, -az, -(t1 + ax * cx + az * cz));
    if (!strip.length) continue;
    for (let is = 0; is < ns; is++) {
      const s0 = -hw + is * cell, s1 = s0 + cell;
      let poly = clipRing(strip, px, pz, s0 + px * cx + pz * cz);
      if (!poly.length) continue;
      poly = clipRing(poly, -px, -pz, -(s1 + px * cx + pz * cz));
      if (poly.length < 6) continue;
      // holes (courtyards) are cut by the rise() field going to zero; skip cells whose centre is in one
      let mx = 0, mz = 0;
      for (let k = 0; k < poly.length; k += 2) { mx += poly[k]; mz += poly[k + 1]; }
      mx /= poly.length / 2; mz /= poly.length / 2;
      if (b.holes.length && inAnyRing(mx, mz, b.holes)) continue;
      const base = cb.n;
      const m = poly.length / 2;
      for (let k = 0; k < m; k++) {
        const x = poly[k * 2], z = poly[k * 2 + 1];
        const r = prof.rise(x, z);
        const [gx, gz] = grad(x, z);
        const il = 1 / Math.hypot(gx, 1, gz);
        cb.vert(x, yEave + r, z, -gx * il, il, -gz * il, color, (x - cx) * ax + (z - cz) * az + ((x - cx) * px + (z - cz) * pz) * 0.37, r / (prof.tan * cos + 1e-6) , KIND.ROOF, layer, 0, 0);
      }
      // the clipped cell is convex wherever the footprint is locally convex: a fan is enough
      let orient = 0;
      for (let k = 0; k < m; k++) {
        const j = (k + 1) % m;
        orient += poly[k * 2] * poly[j * 2 + 1] - poly[j * 2] * poly[k * 2 + 1];
      }
      for (let k = 1; k < m - 1; k++) {
        if (orient < 0) cb.tri(base, base + k, base + k + 1);
        else cb.tri(base, base + k + 1, base + k);
      }
    }
  }
}

function inAnyRing(x, z, rings) {
  for (const ring of rings) {
    let inside = false;
    const n = ring.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
