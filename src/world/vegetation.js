import * as THREE from 'three';
import { makeRng, pointInRing } from '../core/math.js';
import { districtOf, isLowQuality, detailGlsl, detailUniforms } from './surfaces.js';
import { injectNightLight } from './nightlights.js';

// Trees and shrubs: every mapped OSM tree plus trees planted by rule in woods, on lawns, along walks
// and streets, and foundation shrubs in mulch beds along campus buildings. Five tree kinds, each a
// small merged mesh (trunk, limbs, a cluster of canopy lobes) drawn with instancing:
//   oak       big spreading water / willow oaks of the Hill, Tech Green and the old quads
//   pine      tall loblolly pines, bare trunk and a high crown (woods, west campus, Home Park)
//   magnolia  dense dark southern magnolias, branched to the ground
//   myrtle    multi-stem crepe myrtles lining walks, in bloom
//   street    upright street trees in iron grates (Tech Square, Midtown)
// Near regions draw each kind per region; the rest are simple blobs, one mesh per 800 m block.
// world.vegetation.trees keeps {x, z, y, s, type (1 = pine), tint, top} for collision, the drone, swing
// anchors and the night-light shade map.

export const SPECIES = { OAK: 0, PINE: 1, MAGNOLIA: 2, MYRTLE: 3, STREET: 4 };
const REGION = 200;
const NEAR = 260;

// canopy top per unit scale (web anchors), trunk radius, far-blob centre / radii, mulch ring radius
const SHAPE = [
  { top: 7.4, trunk: 0.3, far: [5.0, 3.7, 2.5], ring: 1.9 },
  { top: 11.0, trunk: 0.22, far: [8.9, 2.0, 2.2], ring: 1.4 },
  { top: 7.1, trunk: 0.2, far: [3.7, 2.4, 3.3], ring: 1.7 },
  { top: 5.4, trunk: 0.16, far: [3.9, 2.0, 1.4], ring: 1.1 },
  { top: 7.3, trunk: 0.2, far: [5.0, 2.0, 2.4], ring: 0 },
];
const LEAF = [
  ['#4f7f38', '#5a8a3c', '#466f33', '#628c42', '#557a35', '#4b7432'],
  ['#3f5c31', '#46633a', '#38522c', '#4c6534'],
  ['#2e5228', '#355b2c', '#2a4b25'],
  ['#d77fae', '#e39cc2', '#c8679a', '#efe4e8', '#d98aa8', '#5c8a3e'],
  ['#5b8a3e', '#6a9545', '#4f7d39', '#5f8c40'],
];
const BARK = ['#5e4d3f', '#6a4b3a', '#4f4239', '#a08a76', '#5f5248'];
const SHRUB_COLS = ['#3d6533', '#46703a', '#365c2f', '#52793d', '#4a6f35', '#6b4440'];

/** Districts where lawn trees get a ring of mulch and buildings get planting beds. */
const LANDSCAPED = new Set(['hill', 'campus', 'east', 'west', 'techsq']);

function masks(data, terrain) {
  // 1 px = 2 m bitmap. R: footprints grown by 2.5 m (no trees), G: streets, paths and hard areas,
  // B: exact footprints
  const S = 0.5;
  const w = Math.ceil((terrain.maxX - terrain.x0) * S);
  const h = Math.ceil((terrain.maxZ - terrain.z0) * S);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  const X = (x) => (x - terrain.x0) * S;
  const Z = (z) => (z - terrain.z0) * S;
  const path = (pts, close) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) ctx.moveTo(X(pts[i]), Z(pts[i + 1])); else ctx.lineTo(X(pts[i]), Z(pts[i + 1]));
    }
    if (close) ctx.closePath();
  };
  ctx.globalCompositeOperation = 'lighter';
  // red: grown footprints
  ctx.fillStyle = ctx.strokeStyle = '#f00';
  for (const b of data.buildings) {
    path(b.ring, true);
    ctx.fill();
    ctx.lineWidth = 5 * S;
    ctx.stroke();
  }
  ctx.fillStyle = ctx.strokeStyle = '#0f0';
  for (const a of data.areas) {
    if (!['pitch', 'water', 'parking', 'track', 'plaza', 'sand', 'playground', 'bikepark'].includes(a.kind)) continue;
    path(a.ring, true);
    ctx.fill();
  }
  for (const r of data.roads) {
    ctx.lineWidth = (r.width + 1.4) * S;
    path(r.pts, false);
    ctx.stroke();
  }
  for (const p of data.paths.concat(data.doorWalks || [])) {
    ctx.lineWidth = (p.width + 0.8) * S;
    path(p.pts, false);
    ctx.stroke();
  }
  ctx.fillStyle = '#00f';
  for (const b of data.buildings) {
    path(b.ring, true);
    ctx.fill();
  }
  const img = ctx.getImageData(0, 0, w, h).data;
  const at = (x, z, ch) => {
    const px = Math.floor(X(x)), pz = Math.floor(Z(z));
    if (px < 0 || pz < 0 || px >= w || pz >= h) return true;
    return img[(pz * w + px) * 4 + ch] > 60;
  };
  return {
    blocked: (x, z) => at(x, z, 0) || at(x, z, 1) || at(x, z, 2),
    hard: (x, z) => at(x, z, 1) || at(x, z, 2),
    building: (x, z) => at(x, z, 2),
  };
}

let planned = null;

/**
 * Where every tree and shrub goes (deterministic; shared by the ground painter for mulch rings and
 * planting beds, the road builder for tree grates and createVegetation for the meshes).
 * @returns {{trees, shrubs: Float32Array-like [x, z, s, tint]..., beds: Array<{ring}>, blocked}}
 */
export function planVegetation(data, terrain) {
  if (planned && planned.data === data) return planned;
  const lite = isLowQuality();
  const rng = makeRng(20241);
  const { blocked, hard, building } = masks(data, terrain);
  const B = data.bounds;
  const trees = [];
  const tooClose = new Map();
  const cellKey = (x, z) => `${Math.floor(x / 5)},${Math.floor(z / 5)}`;
  const pick = (weights) => {
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) < 0) return i;
    return 0;
  };
  // species weights [oak, pine, magnolia, myrtle, street] by district
  const MIX = {
    hill: [70, 6, 16, 8, 0], campus: [58, 10, 14, 14, 4], east: [44, 28, 10, 14, 4], west: [38, 40, 8, 12, 2],
    techsq: [16, 0, 4, 14, 66], midtown: [20, 4, 6, 14, 56], homepark: [44, 32, 8, 14, 2], westside: [40, 40, 6, 12, 2],
    south: [40, 26, 8, 16, 10],
  };
  const SCALE = [[1.15, 0.6], [1.45, 0.55], [0.85, 0.4], [0.62, 0.32], [0.85, 0.3]];
  const add = (x, z, sp, kind, force = false, big = 1) => {
    if (x < B.minX + 2 || x > B.maxX - 2 || z < B.minZ + 2 || z > B.maxZ - 2) return null;
    if (!force && blocked(x, z)) return null;
    const k = cellKey(x, z);
    if (tooClose.has(k)) return null;
    tooClose.set(k, 1);
    const [s0, sr] = SCALE[sp];
    const s = (s0 + rng() * sr) * big;
    const t = { x, z, y: terrain.heightAt(x, z), s, type: sp === SPECIES.PINE ? 1 : 0, tint: rng(), species: sp, kind, ring: 0, grate: false };
    t.top = t.y + SHAPE[sp].top * s;
    trees.push(t);
    return t;
  };
  const mixAt = (x, z) => MIX[districtOf(x, z)] || MIX.campus;

  // mapped trees
  for (let i = 0; i < data.trees.length; i += 2) {
    const x = data.trees[i], z = data.trees[i + 1];
    const d = districtOf(x, z);
    const t = add(x, z, pick(mixAt(x, z)), 'mapped', true, d === 'hill' ? 1.15 : 1);
    if (t && LANDSCAPED.has(d) && !hard(x, z) && t.species !== SPECIES.STREET) t.ring = SHAPE[t.species].ring * t.s;
  }

  // woods, lawns, parks
  for (const a of data.areas) {
    let density = 0;
    const big = /Tech Green|Field|Lawn|Bowl|Quad|Square/i.test(a.name || '');
    if (a.kind === 'wood') density = 1 / 45;
    else if (a.kind === 'grass') density = big ? 1 / 1400 : 1 / 260;
    else if (a.kind === 'shrub') density = 1 / 300;
    if (!density) continue;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) {
      minX = Math.min(minX, a.ring[i]); maxX = Math.max(maxX, a.ring[i]);
      minZ = Math.min(minZ, a.ring[i + 1]); maxZ = Math.max(maxZ, a.ring[i + 1]);
    }
    const n = Math.min(900, Math.round((maxX - minX) * (maxZ - minZ) * density));
    for (let i = 0; i < n; i++) {
      const x = minX + rng() * (maxX - minX), z = minZ + rng() * (maxZ - minZ);
      if (!pointInRing(x, z, a.ring)) continue;
      const d = districtOf(x, z);
      let sp;
      if (a.kind === 'wood') sp = rng() < 0.5 ? SPECIES.PINE : SPECIES.OAK;
      else {
        const m = mixAt(x, z).slice();
        m[SPECIES.STREET] = 0;
        if (big) m[SPECIES.OAK] *= 3; // the big lawns are framed by old oaks
        sp = pick(m);
      }
      const t = add(x, z, sp, a.kind === 'wood' ? 'wood' : 'lawn', false, big && sp === SPECIES.OAK ? 1.25 : 1);
      if (t && a.kind !== 'wood' && LANDSCAPED.has(d)) t.ring = SHAPE[sp].ring * t.s * (0.8 + rng() * 0.4);
    }
  }

  // crepe myrtles lining the longer campus walkways
  for (const p of data.paths) {
    if (p.kind !== 'footway' || p.sub || p.bridge) continue;
    const q = p.pts;
    let len = 0;
    for (let i = 2; i < q.length; i += 2) len += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]);
    if (len < 40) continue;
    const d = districtOf(q[0], q[1]);
    if (d !== 'campus' && d !== 'hill' && d !== 'east') continue;
    if (rng() > 0.45) continue;
    let carry = rng() * 7;
    for (let i = 0; i + 3 < q.length; i += 2) {
      const ax = q[i], az = q[i + 1], bx = q[i + 2], bz = q[i + 3];
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 0.5) continue;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      let s = carry;
      while (s < l) {
        const f = s / l, off = p.width / 2 + 2.0;
        for (const sg of [1, -1]) {
          const t = add(ax + (bx - ax) * f + nx * off * sg, az + (bz - az) * f + nz * off * sg, SPECIES.MYRTLE, 'walk');
          if (t) t.ring = SHAPE[SPECIES.MYRTLE].ring * t.s;
        }
        s += 7.5;
      }
      carry = s - l;
    }
  }

  // street trees: regular rows in grates on the urban sidewalks, looser verge trees elsewhere
  for (const r of data.roads) {
    if (r.bridge || !['residential', 'tertiary', 'secondary', 'unclassified', 'primary'].includes(r.kind)) continue;
    const p = r.pts;
    let carry = rng() * 16;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      let d = carry;
      while (d < len) {
        const t = d / len;
        const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
        const dist = districtOf(cx, cz);
        const urban = dist === 'techsq' || dist === 'midtown';
        if (urban) {
          // in a grate 1.4 m behind the curb, on both sides, where that lands on hard ground but not a building
          const off = r.width / 2 + 1.4;
          for (const sg of [1, -1]) {
            const x = cx + nx * off * sg, z = cz + nz * off * sg;
            if (building(x, z)) continue;
            const tr = add(x, z, rng() < 0.85 ? SPECIES.STREET : SPECIES.MYRTLE, 'street', true);
            if (tr) tr.grate = true;
          }
          d += 9 + rng() * 3;
        } else {
          const off = r.width / 2 + 3.4 + rng() * 1.4;
          const side = rng() < 0.5 ? 1 : -1;
          const m = mixAt(cx, cz).slice();
          m[SPECIES.STREET] *= 0.5;
          add(cx + nx * off * side, cz + nz * off * side, pick(m), 'street');
          if (rng() < 0.6) add(cx - nx * off * side, cz - nz * off * side, pick(m), 'street');
          d += 15 + rng() * 14;
        }
      }
      carry = d - len;
    }
  }

  // yard trees in the residential blocks north of 10th St and west of Northside
  for (let i = 0; i < 1500; i++) {
    const x = B.minX + rng() * (B.maxX - B.minX), z = B.minZ + rng() * (B.maxZ - B.minZ);
    const residential = (z < -640 && x < 560) || x < -1010;
    if (residential) add(x, z, pick(mixAt(x, z)), 'yard');
  }

  // planting beds along campus buildings, with foundation shrubs in them
  const beds = [];
  const shrubs = [];
  const maxShrubs = lite ? 2500 : 7000;
  for (const b of data.buildings) {
    if (b.hidden || b.minHeight > 0 || b.area < 150) continue;
    const bd = districtOf(b.x, b.z);
    // Tech Square buildings meet the sidewalk: no foundation beds there
    if (!LANDSCAPED.has(bd) || bd === 'techsq') continue;
    beds.push(b.ring);
    const ring = b.ring;
    const n = ring.length;
    // outward = away from the centroid side of each edge
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      if (rng() < 0.3) continue;
      const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 3) continue;
      let nx = -(bz - az) / l, nz = (bx - ax) / l;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (pointInRing(mx + nx * 0.5, mz + nz * 0.5, ring)) {
        nx = -nx;
        nz = -nz;
      }
      const gap = rng() < 0.3 ? 1.4 : 2.0;
      for (let s = 1; s < l - 1; s += gap + rng() * 0.6) {
        if (shrubs.length / 4 >= maxShrubs) break;
        const off = 0.9 + rng() * 0.3;
        const x = ax + ((bx - ax) * s) / l + nx * off, z = az + ((bz - az) * s) / l + nz * off;
        if (hard(x, z) || hard(x + nx * 0.8, z + nz * 0.8)) continue;
        shrubs.push(x, z, 0.75 + rng() * 0.5, rng());
      }
    }
  }
  // shrub beds and flowerbeds mapped in OSM
  for (const a of data.areas) {
    if (a.kind !== 'shrub') continue;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) {
      minX = Math.min(minX, a.ring[i]); maxX = Math.max(maxX, a.ring[i]);
      minZ = Math.min(minZ, a.ring[i + 1]); maxZ = Math.max(maxZ, a.ring[i + 1]);
    }
    const n = Math.min(400, Math.round(((maxX - minX) * (maxZ - minZ)) / 5));
    for (let i = 0; i < n && shrubs.length / 4 < maxShrubs + 1500; i++) {
      const x = minX + rng() * (maxX - minX), z = minZ + rng() * (maxZ - minZ);
      if (!pointInRing(x, z, a.ring) || hard(x, z)) continue;
      shrubs.push(x, z, 0.8 + rng() * 0.7, rng());
    }
  }
  planned = { data, trees, shrubs, beds, blocked };
  return planned;
}

/** Trees only (for the road builder's grates). */
export function planTrees(data, terrain) {
  return planVegetation(data, terrain).trees;
}

// ---------------------------------------------------------------------------------------------
// geometry

class Merge {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.bark = [];
  }
  /** Append a non-indexed geometry; colour per vertex from fn(x, y, z) -> [r, g, b]; bark flag. */
  add(geo, colorFn, bark) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.pos.push(x, y, z);
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const c = colorFn(x, y, z);
      this.col.push(c[0], c[1], c[2]);
      this.bark.push(bark);
    }
  }
  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('aBark', new THREE.Float32BufferAttribute(this.bark, 1));
    geo.computeBoundingSphere();
    return geo;
  }
}

const lump = (x, y, z) => Math.abs((Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1);

/** A lumpy ellipsoid lobe with smooth (spherical) normals. */
function lobe(cx, cy, cz, rx, ry, rz, detail = 0, seed = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.84 + 0.28 * lump(x + seed, y, z); // hashed by position so shared corners stay welded
    p.setXYZ(i, cx + x * rx * k, cy + y * ry * k, cz + z * rz * k);
    const l = Math.hypot(x / rx, y / ry, z / rz) || 1;
    n[i * 3] = x / rx / l;
    n[i * 3 + 1] = y / ry / l;
    n[i * 3 + 2] = z / rz / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

/** Tapered limb from a to b. */
function limb(a, b, r0, r1, sides = 5) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(a[0], a[1], a[2]);
  return g;
}

function buildSpecies(sp, rng) {
  const m = new Merge();
  const bark = new THREE.Color(BARK[sp]);
  const barkFn = (x, y) => {
    const k = 0.85 + 0.15 * Math.min(1, y / 3);
    return [bark.r * k, bark.g * k, bark.b * k];
  };
  // leaves: colour attribute holds ambient occlusion (darker low in the crown and toward the trunk)
  const crown = (y0, y1, rMax) => (x, y, z) => {
    const h = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
    const out = Math.min(1, Math.hypot(x, z) / rMax);
    const ao = 0.5 + 0.38 * h + 0.22 * out;
    const tone = 0.92 + 0.16 * lump(x, y * 3, z);
    return [ao * tone, ao * tone, ao * tone];
  };
  const R = () => rng() * 2 - 1;
  if (sp === SPECIES.OAK) {
    m.add(limb([0, -0.3, 0], [0, 3.0, 0], 0.32, 0.22, 7), barkFn, 1);
    const cf = crown(3.0, 7.4, 3.8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + R() * 0.4;
      const tip = [Math.cos(a) * 2.1, 4.4 + R() * 0.3, Math.sin(a) * 2.1];
      m.add(limb([0, 2.8, 0], tip, 0.15, 0.07), barkFn, 1);
      m.add(lobe(tip[0] * 1.05, tip[1] + 0.3, tip[2] * 1.05, 1.8, 1.3, 1.8, 0, i), cf, 0);
    }
    m.add(lobe(0, 5.3, 0, 2.5, 1.7, 2.5, 1, 7), cf, 0);
    m.add(lobe(0.4, 6.4, -0.3, 1.6, 1.0, 1.6, 0, 8), cf, 0);
    m.add(lobe(-1.2, 5.8, 1.0, 1.5, 1.0, 1.4, 0, 9), cf, 0);
  } else if (sp === SPECIES.PINE) {
    m.add(limb([0, -0.3, 0], [0, 10.2, 0], 0.24, 0.1, 6), barkFn, 1);
    const cf = crown(6.4, 11, 2.2);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + R() * 0.5;
      m.add(limb([0, 6.6 + i * 0.5, 0], [Math.cos(a) * 1.2, 7.4 + i * 0.6, Math.sin(a) * 1.2], 0.07, 0.03, 4), barkFn, 1);
    }
    m.add(lobe(0, 9.7, 0, 1.6, 1.1, 1.6, 1, 1), cf, 0);
    m.add(lobe(0.9, 8.5, 0.3, 1.3, 0.75, 1.2, 0, 2), cf, 0);
    m.add(lobe(-0.8, 8.1, -0.5, 1.2, 0.7, 1.3, 0, 3), cf, 0);
    m.add(lobe(0.2, 7.3, 0.9, 1.1, 0.6, 1.0, 0, 4), cf, 0);
    m.add(lobe(-0.1, 10.6, 0.1, 0.8, 0.6, 0.8, 0, 5), cf, 0);
  } else if (sp === SPECIES.MAGNOLIA) {
    m.add(limb([0, -0.3, 0], [0, 1.6, 0], 0.2, 0.16, 6), barkFn, 1);
    const cf = crown(0.6, 7.1, 2.5);
    m.add(lobe(0, 2.1, 0, 2.4, 1.5, 2.3, 1, 1), cf, 0);
    m.add(lobe(0.2, 3.7, -0.1, 2.0, 1.5, 2.0, 0, 2), cf, 0);
    m.add(lobe(-0.1, 5.1, 0.1, 1.5, 1.3, 1.5, 0, 3), cf, 0);
    m.add(lobe(0, 6.3, 0, 0.9, 0.9, 0.9, 0, 4), cf, 0);
    m.add(lobe(1.1, 3.0, 0.8, 1.2, 1.1, 1.1, 0, 5), cf, 0);
  } else if (sp === SPECIES.MYRTLE) {
    const cf = crown(2.6, 5.4, 2.0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + R() * 0.5;
      const tip = [Math.cos(a) * 0.75, 2.9 + R() * 0.3, Math.sin(a) * 0.75];
      m.add(limb([Math.cos(a) * 0.08, -0.2, Math.sin(a) * 0.08], tip, 0.08, 0.05), barkFn, 1);
      m.add(lobe(tip[0] * 1.3, 3.6 + R() * 0.3, tip[2] * 1.3, 1.25, 0.85, 1.25, 0, i), cf, 0);
    }
    m.add(lobe(0, 4.4, 0, 1.4, 0.95, 1.4, 0, 6), cf, 0);
  } else {
    m.add(limb([0, -0.3, 0], [0, 3.4, 0], 0.2, 0.15, 6), barkFn, 1);
    const cf = crown(2.8, 7.3, 2.0);
    m.add(limb([0, 3.0, 0], [0.7, 4.4, 0.2], 0.09, 0.05), barkFn, 1);
    m.add(limb([0, 3.2, 0], [-0.6, 4.6, -0.3], 0.09, 0.05), barkFn, 1);
    m.add(lobe(0, 4.7, 0, 1.9, 2.0, 1.9, 1, 1), cf, 0);
    m.add(lobe(0.5, 5.9, 0.2, 1.4, 1.3, 1.4, 0, 2), cf, 0);
    m.add(lobe(-0.4, 3.9, -0.3, 1.4, 1.1, 1.4, 0, 3), cf, 0);
    m.add(lobe(0, 6.6, -0.2, 1.0, 0.8, 1.0, 0, 4), cf, 0);
  }
  return m.build();
}

function buildShrub() {
  const m = new Merge();
  const cf = (x, y, z) => {
    const ao = 0.55 + 0.45 * Math.min(1, Math.max(0, y / 1.1));
    return [ao, ao, ao];
  };
  m.add(lobe(0, 0.45, 0, 0.75, 0.6, 0.7, 0, 1), cf, 0);
  m.add(lobe(0.45, 0.35, 0.25, 0.5, 0.45, 0.5, 0, 2), cf, 0);
  m.add(lobe(-0.4, 0.38, -0.2, 0.55, 0.42, 0.5, 0, 3), cf, 0);
  return m.build();
}

function buildFarBlob() {
  // eight faces with round normals: past the near radius a crown is a few pixels, and there are thousands
  const g = new THREE.OctahedronGeometry(1, 0);
  const p = g.attributes.position;
  const n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    n[i * 3] = p.getX(i);
    n[i * 3 + 1] = p.getY(i);
    n[i * 3 + 2] = p.getZ(i);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  const m = new Merge();
  m.add(g, (x, y) => {
    const ao = 0.6 + 0.35 * (y * 0.5 + 0.5);
    return [ao, ao, ao];
  }, 0);
  return m.build();
}

function createLeafMaterial(windUniform) {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    Object.assign(shader.uniforms, detailUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;\nattribute float aBark;\nvarying float vBark;\nvarying vec3 vLeafP;\nvarying vec3 vTreeW;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBark = aBark;
        vLeafP = position;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
          float sway = max(position.y - 1.5, 0.0) * 0.025 * (1.0 - aBark * 0.7);
          transformed.x += sin(uWind * 1.3 + ph + position.y * 0.5) * sway;
          transformed.z += cos(uWind * 1.1 + ph * 1.3) * sway * 0.8;
        #endif`
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        // bark keeps its own colour; leaves are the instance colour times the baked occlusion
        if (aBark > 0.5) vColor = color;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vTreeW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vTreeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vBark;\nvarying vec3 vLeafP;\nvarying vec3 vTreeW;\nvec4 leafT = vec4(0.5);\nfloat leafNear = 0.0;\n${detailGlsl()}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float fw = length(fwidth(vTreeW));
          float near = 1.0 - smoothstep(0.03, 0.25, fw);
          // one lookup: leaf clusters projected so every side of a lobe gets some strokes, or on bark a
          // grain stretched up the trunk (sampled outside the branch, see DETAIL_GLSL)
          vec2 q = vBark < 0.5 ? vLeafP.xz * 0.16 + vec2(vLeafP.y * 0.12, -vLeafP.y * 0.1)
                               : vec2((vLeafP.x + vLeafP.z) * 1.5, vLeafP.y * 0.25);
          vec4 lt = textureGrad(uDetail, q, dFdx(q), dFdy(q));
          float cl = lt.b, br = lt.r;
          leafT = vec4(lt.rg, cl, lt.a);
          leafNear = near * (1.0 - vBark);
          if (vBark < 0.5) {
            diffuseColor.rgb *= mix(1.0, 0.5 + 0.95 * lt.g, near) * (0.7 + 0.6 * cl);
          } else {
            diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * br, near);
          }
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // leaf clumps catch the light at their own angles: bumps the smooth lobes into foliage
        normal = normalize(normal + (leafT.rgb - 0.5) * 0.6 * leafNear);`
      );
    injectNightLight(shader, 'vTreeW', '0.8');
  };
  return mat;
}

export function createVegetation(data, terrain, collision) {
  const lite = isLowQuality();
  const rng = makeRng(777);
  const plan = planVegetation(data, terrain);
  const { trees, shrubs, blocked } = plan;

  const group = new THREE.Group();
  group.name = 'vegetation';
  const windUniform = { value: 0 };
  const leafMat = createLeafMaterial(windUniform);
  const speciesGeo = [0, 1, 2, 3, 4].map((sp) => buildSpecies(sp, makeRng(100 + sp)));
  const shrubGeo = buildShrub();
  const farGeo = buildFarBlob();

  // regions (trees sorted by region so each region's far instances are one contiguous range)
  const regionKey = (x, z) => `${Math.floor(x / REGION)},${Math.floor(z / REGION)}`;
  const regions = new Map();
  for (const t of trees) {
    const k = regionKey(t.x, t.z);
    let r = regions.get(k);
    if (!r) {
      const [rx, rz] = k.split(',').map(Number);
      regions.set(k, (r = { x: (rx + 0.5) * REGION, z: (rz + 0.5) * REGION, trees: [], shrubs: [], near: [], isNear: false, farStart: 0, farCount: 0 }));
    }
    r.trees.push(t);
  }
  for (let i = 0; i < shrubs.length; i += 4) {
    const k = regionKey(shrubs[i], shrubs[i + 1]);
    let r = regions.get(k);
    if (!r) {
      const [rx, rz] = k.split(',').map(Number);
      regions.set(k, (r = { x: (rx + 0.5) * REGION, z: (rz + 0.5) * REGION, trees: [], shrubs: [], near: [], isNear: false, farStart: 0, farCount: 0 }));
    }
    r.shrubs.push(i);
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  const leafColor = (t) => {
    const cols = LEAF[t.species];
    c.set(cols[Math.floor(t.tint * 97) % cols.length]);
    if (t.species === SPECIES.MYRTLE) c.lerp(new THREE.Color('#5c8a3e'), 0.22); // blooms among the leaves
    const d = districtOf(t.x, t.z);
    if (d === 'homepark' || d === 'westside') c.lerp(new THREE.Color('#8a9a4a'), 0.12);
    return c.multiplyScalar(0.88 + t.tint * 0.24);
  };

  // far blobs: one mesh per ~800 m block (frustum culled); each region owns a contiguous range in it
  const blocks = new Map();
  for (const region of regions.values()) {
    const k = `${Math.floor(region.x / 800)},${Math.floor(region.z / 800)}`;
    let b = blocks.get(k);
    if (!b) blocks.set(k, (b = { n: 0, fi: 0, mesh: null, mats: [] }));
    b.n += region.trees.length;
    region.block = b;
  }
  for (const b of blocks.values()) {
    if (!b.n) continue;
    b.mesh = new THREE.InstancedMesh(farGeo, leafMat, b.n);
    b.mesh.matrixAutoUpdate = false;
    b.mesh.name = 'trees-far';
    group.add(b.mesh);
  }
  for (const region of regions.values()) {
    const b = region.block;
    const far = b.mesh;
    let fi = b.fi;
    region.farStart = fi;
    const bySp = [[], [], [], [], []];
    for (const t of region.trees) {
      bySp[t.species].push(t);
      // collision: the trunk
      const sh = SHAPE[t.species];
      const trunk = collision.addCircle(t.x, t.z, sh.trunk * t.s, t.y + sh.top * t.s * 0.5 + 1.5, 'tree');
      // the crown, for whoever asks what is hidden under it: its radius, and the height of its middle
      trunk.crown = sh.far[1] * t.s;
      trunk.shade = t.y + sh.far[0] * t.s;
      // far blob
      const [cy, rxz, ry] = sh.far;
      q.setFromAxisAngle(up, t.tint * 6.28);
      m.compose(v.set(t.x, t.y + cy * t.s, t.z), q, s.set(rxz * t.s, ry * t.s, rxz * t.s * (0.9 + t.tint * 0.2)));
      far.setMatrixAt(fi, m);
      far.setColorAt(fi, leafColor(t));
      b.mats.push(m.clone());
      fi++;
    }
    b.fi = fi;
    region.farCount = fi - region.farStart;
    for (let sp = 0; sp < 5; sp++) {
      const list = bySp[sp];
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(speciesGeo[sp], leafMat, list.length);
      list.forEach((t, i) => {
        q.setFromAxisAngle(up, t.tint * 6.28);
        const j = 0.92 + rng() * 0.16;
        m.compose(v.set(t.x, t.y, t.z), q, s.set(t.s * j, t.s, t.s * (2 - j)));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, leafColor(t));
      });
      mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      mesh.visible = false;
      group.add(mesh);
      region.near.push(mesh);
    }
    if (region.shrubs.length) {
      const mesh = new THREE.InstancedMesh(shrubGeo, leafMat, region.shrubs.length);
      region.shrubs.forEach((k, i) => {
        const x = shrubs[k], z = shrubs[k + 1], sc = shrubs[k + 2], tint = shrubs[k + 3];
        q.setFromAxisAngle(up, tint * 6.28);
        m.compose(v.set(x, terrain.heightAt(x, z) - 0.05, z), q, s.set(sc, sc * (0.8 + tint * 0.4), sc));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(SHRUB_COLS[Math.floor(tint * 61) % SHRUB_COLS.length]).multiplyScalar(0.9 + tint * 0.2));
      });
      mesh.castShadow = !lite;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      mesh.visible = false;
      group.add(mesh);
      region.near.push(mesh);
    }
  }
  for (const b of blocks.values()) if (b.mesh) b.mesh.computeBoundingSphere();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const regionList = [...regions.values()];

  return {
    group,
    trees,
    blocked,
    /** @param t elapsed seconds (wind)  @param cam camera position (level of detail) */
    update(t, cam) {
      windUniform.value = t;
      if (!cam) return;
      for (let i = 0; i < regionList.length; i++) {
        const r = regionList[i];
        const d = Math.hypot(cam.x - r.x, cam.z - r.z);
        const near = d < (r.isNear ? NEAR + 40 : NEAR);
        if (near === r.isNear) continue;
        r.isNear = near;
        for (const mesh of r.near) mesh.visible = near;
        const b = r.block;
        if (!r.farCount) continue;
        for (let k = r.farStart; k < r.farStart + r.farCount; k++) b.mesh.setMatrixAt(k, near ? zero : b.mats[k]);
        b.mesh.instanceMatrix.addUpdateRange(r.farStart * 16, r.farCount * 16);
        b.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
