import * as THREE from 'three';
import { injectNightLight } from './nightlights.js';
import { detailGlsl, detailUniforms, pathSurface, districtParams, districtOf, isLowQuality } from './surfaces.js';
import { planTrees } from './vegetation.js';
import { pointInRing } from '../core/math.js';

// Streets, footpaths, crosswalks, curbs, bridges and rails as ribbons draped on the terrain.
// Everything that lies on the ground shares one material and is merged per 420 m chunk, so curbs,
// junction corners, stop bars, parking paint and tree grates cost no extra draw calls. What each
// piece looks like (asphalt, gutter pans, lane lines, crosswalks, brick, jointed concrete, steps)
// is drawn in the fragment shader from per-vertex info (type, half width, lanes, flags, wear).

const CHUNK = 420;
const TYPE = {
  MARKED: 0, PLAIN: 1, CONCRETE: 2, STEPS: 3, ZEBRA: 4, CYCLE: 5, RAIL: 6, DECK: 7, BRICK: 8, GRAVEL: 9,
  CURB: 10, PAINT: 11, APRON: 12, ASPHALT: 13, GRATE: 14, DIRT: 15,
};
// aInfo2.x flag bits
const F = { CURB_L: 1, CURB_R: 2, BIKE_L: 4, BIKE_R: 8, SHARE_L: 16, SHARE_R: 32, LADDER: 64, LINES: 128, TABLE: 256, ONEWAY: 512 };
const MARKED_KINDS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);
const CURBED_KINDS = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);

const col = (h) => new THREE.Color(h);
const COLORS = {
  asphaltNew: col('#2c2e32'),
  asphaltOld: col('#5b5c5d'),
  motorway: col('#38393d'),
  service: col('#4e5054'),
  brick: col('#8f5444'),
  gravel: col('#a99c86'),
  dirt: col('#8f7759'),
  steps: col('#bcb6aa'),
  cycle: col('#4a4c50'),
  rail: col('#6b6259'),
  concrete: col('#b4b1a9'),
  curb: col('#c4c0b6'),
  curbOld: col('#a9a6a0'),
  apron: col('#bfbab0'),
  lawn: col('#7fae62'),
  barrier: col('#d2cfc6'),
  white: col('#ececea'),
  yellow: col('#e2b23a'),
  grate: col('#3a3a3a'),
};

function asphaltColor(age, out = new THREE.Color()) {
  return out.copy(COLORS.asphaltNew).lerp(COLORS.asphaltOld, age);
}

class RibbonBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.uv = [];
    this.info = [];
    this.info2 = [];
    this.idx = [];
    this.n = 0;
  }
  /** One vertex. n = normal [x,y,z] (default up); flags / age / extra go to aInfo2. */
  vert(x, y, z, c, u, v, hw, lanes, type, fade, flags = 0, age = 0, n = null, extra = 0) {
    this.pos.push(x, y, z);
    if (n) this.nor.push(n[0], n[1], n[2]);
    else this.nor.push(0, 1, 0);
    this.col.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    this.info.push(hw, lanes, type, fade);
    this.info2.push(flags, age, extra, 0);
    return this.n++;
  }
  /** Flat quad from 4 corners (counter-clockwise seen from above / the front), uv per corner. */
  quad(p, uvs, c, type, hw = 1, flags = 0, age = 0, n = null, extra = 0) {
    const i = this.n;
    for (let k = 0; k < 4; k++) this.vert(p[k][0], p[k][1], p[k][2], c, uvs[k][0], uvs[k][1], hw, 1, type, 1, flags, age, n, extra);
    this.tri(i, i + 1, i + 2, n);
    this.tri(i, i + 2, i + 3, n);
  }
  /** Triangle wound so its front face points along n (default up), whatever order the corners came in. */
  tri(a, b, c, n = null) {
    const P = this.pos;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const d = n ? nx * n[0] + ny * n[1] + nz * n[2] : ny;
    if (d >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }
  build(material) {
    if (!this.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4));
    geo.setAttribute('aInfo2', new THREE.Float32BufferAttribute(this.info2, 4));
    geo.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

class SolidBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
    this.n = 0;
  }
  quad(a, b, c, d, color) {
    // a,b,c,d: [x,y,z] counter-clockwise seen from the front
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(this.n, this.n + 1, this.n + 2, this.n, this.n + 2, this.n + 3);
    this.n += 4;
  }
  build(material) {
    if (!this.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** Resample a polyline so no segment is longer than maxSeg. Returns {pts:[x,z..], cum:[...], src:[index of source vertex or -1]}. */
function resample(pts, maxSeg) {
  const out = [pts[0], pts[1]];
  const cum = [0];
  const src = [0];
  let total = 0;
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2], az = pts[i - 1], bx = pts[i], bz = pts[i + 1];
    const d = Math.hypot(bx - ax, bz - az);
    if (d < 0.01) continue;
    const n = Math.max(1, Math.ceil(d / maxSeg));
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      out.push(ax + (bx - ax) * f, az + (bz - az) * f);
      cum.push(total + d * f);
      src.push(k === n ? i / 2 : -1);
    }
    total += d;
  }
  return { pts: out, cum, src, total };
}

/** Point and unit tangent at distance d along a resampled polyline. */
function pointAt(rs, d) {
  const p = rs.pts, cum = rs.cum, n = cum.length;
  if (n < 2) return { x: p[0], z: p[1], tx: 1, tz: 0 };
  d = Math.max(0, Math.min(rs.total, d));
  let i = 1;
  while (i < n - 1 && cum[i] < d) i++;
  const a = i - 1;
  const seg = cum[i] - cum[a] || 1;
  const f = (d - cum[a]) / seg;
  let tx = p[i * 2] - p[a * 2], tz = p[i * 2 + 1] - p[a * 2 + 1];
  const l = Math.hypot(tx, tz) || 1;
  return { x: p[a * 2] + tx * f, z: p[a * 2 + 1] + tz * f, tx: tx / l, tz: tz / l };
}

/**
 * Ribbon along a resampled polyline. heightFn(x, z, cx, cz, d) gives y. opts: lanes, fadeFn, flags, age,
 * ramp (extra outer strip that slopes back down by `rise`: raised crossings).
 */
function ribbon(rb, rs, heightFn, hw, color, type, opts = {}) {
  const { lanes = 1, fadeFn = null, flags = 0, age = 0, ramp = 0, rise = 0 } = opts;
  const p = rs.pts;
  const n = p.length / 2;
  if (n < 2) return;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const x = p[i * 2], z = p[i * 2 + 1];
    // tangent from neighbours
    const ax = p[Math.max(i - 1, 0) * 2], az = p[Math.max(i - 1, 0) * 2 + 1];
    const bx = p[Math.min(i + 1, n - 1) * 2], bz = p[Math.min(i + 1, n - 1) * 2 + 1];
    let tx = bx - ax, tz = bz - az;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    // mitre length so the ribbon keeps its width through bends
    let mitre = 1;
    if (i > 0 && i < n - 1) {
      let d1x = x - ax, d1z = z - az;
      const l1 = Math.hypot(d1x, d1z) || 1;
      d1x /= l1; d1z /= l1;
      const cosHalf = Math.max(0.5, d1x * tx + d1z * tz);
      mitre = 1 / cosHalf;
    }
    // +u is the right-hand side of travel (x east, z south)
    const px = -tz * mitre, pz = tx * mitre;
    const fade = fadeFn ? fadeFn(rs.cum[i]) : 1;
    const v = rs.cum[i];
    const cur = [];
    const offs = ramp > 0 ? [-(hw + ramp), -hw, hw, hw + ramp] : [-hw, hw];
    for (const o of offs) {
      const outer = Math.abs(o) > hw + 0.01;
      const y = heightFn(x + px * o, z + pz * o, x, z, v) - (outer ? rise : 0);
      cur.push(rb.vert(x + px * o, y, z + pz * o, color, o, v, hw, lanes, type, fade, flags, age));
    }
    if (prev) {
      for (let k = 0; k + 1 < cur.length; k++) rb.idx.push(prev[k], prev[k + 1], cur[k], cur[k], prev[k + 1], cur[k + 1]);
    }
    prev = cur;
  }
}

/**
 * Curb along a list of sections {x, z (road edge), ox, oz (outward unit), yr (road surface y), yg (ground y
 * behind), v (distance along)}: a 15 cm face, a 15 cm top and a back slope down to the verge.
 */
function curbStrip(rb, secs, color, age, lite) {
  if (secs.length < 2) return;
  const prof = (s) => {
    const top = s.yr + 0.15;
    const back = Math.min(Math.max(s.yg, s.yr - 0.05), top + 0.02);
    return [
      [0, s.yr - 0.03], [0.03, top], [0.18, top + 0.008], [lite ? 0.18 : 0.42, lite ? s.yr : back],
    ];
  };
  // faces: 0 front (A-B), 1 top (B-C), 2 back (C-D); u = 0..1 across the profile for shading
  const faces = lite ? [[0, 1], [1, 2]] : [[0, 1], [1, 2], [2, 3]];
  let prev = null;
  for (const s of secs) {
    const P = prof(s);
    const cur = [];
    for (let f = 0; f < faces.length; f++) {
      const [a, b] = faces[f];
      const dO = P[b][0] - P[a][0], dY = P[b][1] - P[a][1];
      let nx = -dY, ny = dO;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      const N = [s.ox * nx, ny, s.oz * nx];
      for (const k of [a, b]) {
        const o = P[k][0];
        cur.push(rb.vert(s.x + s.ox * o, P[k][1], s.z + s.oz * o, color, k / 3, s.v, 0.5, 1, TYPE.CURB, 1, 0, age, N));
      }
    }
    if (prev) {
      for (let f = 0; f < faces.length; f++) {
        const a0 = prev[f * 2], a1 = prev[f * 2 + 1], b0 = cur[f * 2], b1 = cur[f * 2 + 1];
        const N = rb.nor.slice(a0 * 3, a0 * 3 + 3);
        rb.tri(a0, b0, a1, N);
        rb.tri(a1, b0, b1, N);
      }
    }
    prev = cur;
  }
}

/** Real stairs: flat treads and vertical risers between the path's end heights, with cheek faces. */
function stairs(rb, rs, hw, color, terrain, lift) {
  const total = rs.total;
  const h0 = terrain.heightAt(rs.pts[0], rs.pts[1]);
  const h1 = terrain.heightAt(rs.pts[rs.pts.length - 2], rs.pts[rs.pts.length - 1]);
  const rise = Math.abs(h1 - h0);
  let n = Math.round(rise / 0.16);
  if (n < 2 || total < 0.6) return false;
  n = Math.min(n, Math.floor(total / 0.26));
  if (n < 2) return false;
  const L = total / n;
  const up = h1 > h0;
  const yAt = (k) => {
    // tread k spans [k L, (k+1) L]; its top is the higher end of the straight grade (never under the ground)
    const f = up ? (k + 1) / n : k / n;
    const yl = h0 + (h1 - h0) * f;
    const a = pointAt(rs, (k + 0.5) * L);
    return Math.max(yl, terrain.heightAt(a.x, a.z)) + lift;
  };
  let yPrev = null;
  for (let k = 0; k < n; k++) {
    const d0 = k * L, d1 = (k + 1) * L;
    const a = pointAt(rs, d0), b = pointAt(rs, d1);
    const y = yAt(k);
    const na = [-a.tz * hw, a.tx * hw], nb = [-b.tz * hw, b.tx * hw];
    const A0 = [a.x - na[0], y, a.z - na[1]], A1 = [a.x + na[0], y, a.z + na[1]];
    const B0 = [b.x - nb[0], y, b.z - nb[1]], B1 = [b.x + nb[0], y, b.z + nb[1]];
    // tread (uv.y = 0 at the nosing on the downhill edge)
    const nose = up ? 0 : L;
    rb.quad([A0, B0, B1, A1], [[-hw, nose], [-hw, L - nose], [hw, L - nose], [hw, nose]], color, TYPE.STEPS, hw, 0, 0, null, 1);
    // riser at the start of this tread, from the previous tread (or the ground) to this one
    const yLow = yPrev !== null ? yPrev : Math.min(y, terrain.heightAt(a.x, a.z) + lift) - 0.05;
    if (Math.abs(y - yLow) > 0.01) {
      const dir = y > yLow ? -1 : 1; // risers face downhill
      const N = [a.tx * dir, 0, a.tz * dir];
      const lo = Math.min(y, yLow), hi = Math.max(y, yLow);
      rb.quad([[A0[0], lo, A0[2]], [A1[0], lo, A1[2]], [A1[0], hi, A1[2]], [A0[0], hi, A0[2]]],
        [[-hw, 0], [hw, 0], [hw, 0.02], [-hw, 0.02]], color, TYPE.STEPS, hw, 0, 0, N, 2);
    }
    // cheek walls down to the ground on both sides
    for (const s of [-1, 1]) {
      const pa = s < 0 ? A0 : A1, pb = s < 0 ? B0 : B1;
      const ga = terrain.heightAt(pa[0], pa[2]) - 0.1, gb = terrain.heightAt(pb[0], pb[2]) - 0.1;
      if (y - Math.min(ga, gb) < 0.05) continue;
      const N = [-a.tz * s, 0, a.tx * s];
      rb.quad([[pa[0], ga, pa[2]], [pb[0], gb, pb[2]], [pb[0], y, pb[2]], [pa[0], y, pa[2]]],
        [[0, 0], [0, 0], [0, 0.02], [0, 0.02]], color, TYPE.STEPS, hw, 0, 0, N, 2);
    }
    yPrev = y;
  }
  return true;
}

function createRoadMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detailUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInfo;\nattribute vec4 aInfo2;\nvarying vec4 vInfo;\nvarying vec4 vInfo2;\nvarying vec2 vRuv;\nvarying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvInfo2 = aInfo2;\nvRuv = uv;\nvRW = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vInfo;
        varying vec4 vInfo2;
        varying vec2 vRuv;
        varying vec3 vRW;
        ${detailGlsl()}
        vec3 asphaltShade(vec3 base, vec2 wp, float u, float v, float age, float n1, float n2, float px) {
          vec4 g = dtl(wp, 1.15);
          vec4 s = dtl1(wp, 13.0);
          float grain = mix(0.5, g.r, n1);
          vec3 c = base * (0.84 + 0.32 * grain) * (0.88 + 0.24 * s.b);
          // pale aggregate showing through on worn roads
          c += vec3(0.035 + 0.05 * age) * smoothstep(0.7, 0.92, g.r) * n1;
          // utility cuts and pothole repairs: darker rectangles in a road-aligned grid
          vec2 cell = vec2(floor(u / 3.1 + 11.0), floor(v / 6.5));
          vec2 cf = vec2(fract(u / 3.1 + 11.0), fract(v / 6.5));
          float h = hashS(cell);
          float inside = step(0.1 + 0.2 * fract(h * 7.3), cf.x) * step(cf.x, 0.92) * step(0.12, cf.y) * step(cf.y, 0.45 + 0.5 * fract(h * 3.1));
          c = mix(c, base * vec3(0.66, 0.67, 0.7) * (0.85 + 0.3 * grain), inside * step(1.0 - 0.16 * age - 0.02, h));
          // cracks and black crack sealant snaking over old pavement (fresh asphalt skips the lookups)
          if (age > 0.25 && n2 > 0.0) {
            float ck = dtl1(wp + 3.7, 7.5).a;
            float crack = 1.0 - smoothstep(0.0, 0.035 + px * 0.4, ck);
            c = mix(c, c * 0.42, crack * smoothstep(0.3, 0.85, age) * n2);
            float seal = 1.0 - smoothstep(0.0, 0.05 + px * 0.4, dtl1(wp + 13.0, 12.9).a);
            c = mix(c, base * 0.45, seal * smoothstep(0.25, 0.6, age) * 0.8 * n2);
          }
          return c;
        }
        vec3 concreteShade(vec3 base, vec2 wp, float n1, float n2) {
          vec4 g = dtl(wp, 1.4);
          vec4 s = dtl1(wp, 9.0);
          return base * (0.9 + 0.2 * mix(0.5, g.r, n1)) * (0.9 + 0.2 * s.b);
        }
        `)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float type = floor(vInfo.z + 0.5);
          float hw = vInfo.x;
          float u = vRuv.x;
          float v = vRuv.y;
          int flags = int(vInfo2.x + 0.5);
          float age = vInfo2.y;
          vec2 wp = vRW.xz;
          dtlDx = dFdx(wp);
          dtlDy = dFdy(wp);
          vec2 uvDx = dFdx(vRuv), uvDy = dFdy(vRuv);
          float px = sqrt(length(dtlDx) * length(dtlDy)) * 1.4;
          float aa = fwidth(u) * 0.8 + 0.002;
          float aav = fwidth(v) * 0.8 + 0.002;
          float lod = clamp(1.5 - fwidth(u) * 3.0, 0.0, 1.0);
          float n1 = 1.0 - smoothstep(0.015, 0.12, px);
          float n2 = 1.0 - smoothstep(0.08, 0.9, px);
          vec3 base = diffuseColor.rgb;
          vec3 c = base;
          vec3 white = vec3(0.82, 0.82, 0.8);
          vec3 yellow = vec3(0.8, 0.52, 0.08);
          vec3 concrete = vec3(0.48, 0.46, 0.42);
          // paint wear: only looked up where there is paint (types 0, 4 and 11 below)
          float wear = 1.0;
          if (type < 1.5 || type == 4.0 || type == 5.0 || type == 13.0) {
            c = asphaltShade(base, wp, u, v, age, n1, n2, px);
          }
          if (type < 1.5) {
            float au = abs(u);
            bool curbR = (flags & 2) != 0, curbL = (flags & 1) != 0;
            bool bikeR = (flags & 8) != 0, bikeL = (flags & 4) != 0;
            bool curbed = u > 0.0 ? curbR : curbL;
            float lanes = abs(vInfo.y);
            bool oneway = vInfo.y < 0.0;
            float fade = vInfo.w * lod;
            // oil drips down the middle of each lane, tyre polish either side of it
            float uL = -hw + (bikeL ? 1.6 : 0.0) + (curbL ? 0.45 : 0.0);
            float uR = hw - (bikeR ? 1.6 : 0.0) - (curbR ? 0.45 : 0.0);
            float lw = max(1.0, (uR - uL) / max(lanes, 1.0));
            float lx = (u - uL) / lw;
            float lc = fract(lx) - 0.5;
            c *= 1.0 - 0.12 * (1.0 - smoothstep(0.03, 0.12, abs(lc))) * n2 * step(1.5, hw);
            c *= 1.0 + 0.05 * (1.0 - smoothstep(0.05, 0.12, abs(abs(lc) - 0.26))) * n2;
            // concrete gutter pan along a curb
            if (curbed && au > hw - 0.45) {
              c = concreteShade(concrete * 0.9, wp, n1, n2);
              c *= 1.0 - 0.3 * lineAA(fract(v / 3.0 + 0.5) - 0.5, 0.008, aav);
              c *= 1.0 - 0.35 * lineAA(au - (hw - 0.45), 0.012, aa);
              c *= 0.85 + 0.15 * smoothstep(hw - 0.05, hw - 0.3, au);
            }
            float m = 0.0;
            vec3 mc = white;
            if (type == 0.0) {
              // edge lines inside the gutter / bike lane
              if (!bikeL) m = max(m, lineAA(u - (uL + 0.25), 0.07, aa));
              if (!bikeR) m = max(m, lineAA(u - (uR - 0.25), 0.07, aa));
              float nb = floor(lx + 0.5);
              float du = (lx - nb) * lw;
              bool edge = nb < 0.5 || nb > lanes - 0.5;
              bool centre = !oneway && lanes > 1.5 && abs(nb - lanes * 0.5) < 0.25;
              if (centre) {
                float c2 = lineAA(abs(du) - 0.13, 0.055, aa);
                if (c2 > m) { m = c2; mc = yellow; }
              } else if (!edge) {
                float dash = step(fract(v / 12.0), 0.25);
                m = max(m, lineAA(du, 0.06, aa) * dash);
              }
              m *= fade;
            }
            // bike lanes: solid stripe, and a bike glyph every 45 m
            for (int s = 0; s < 2; s++) {
              bool on = s == 0 ? bikeR : bikeL;
              if (!on) continue;
              float sg = s == 0 ? 1.0 : -1.0;
              float edgeU = sg * (hw - (sg > 0.0 ? (curbR ? 0.45 : 0.0) : (curbL ? 0.45 : 0.0)) - 1.6);
              m = max(m, lineAA(u - edgeU, 0.08, aa) * lod);
              float lcU = edgeU + sg * 0.8;
              float gv = mod(v + 20.0, 45.0) - 1.5;
              vec2 q = vec2(u - lcU, gv);
              float bike = lineAA(length(q - vec2(0.0, -0.55)) - 0.32, 0.04, aa) + lineAA(length(q - vec2(0.0, 0.55)) - 0.32, 0.04, aa);
              bike += lineAA(q.x, 0.04, aa) * step(abs(q.y), 0.55) + lineAA(q.y - 0.05, 0.04, aav) * step(abs(q.x + 0.12), 0.25);
              m = max(m, clamp(bike, 0.0, 1.0) * fade * step(abs(q.x), 0.6));
            }
            // shared-lane sharrows: chevrons over a bike glyph in the outer lane
            if ((flags & 48) != 0) {
              float sg = (flags & 32) != 0 ? 1.0 : -1.0;
              float lcU = sg * (hw - 1.4);
              float gv = mod(v + 8.0, 60.0) - 2.0;
              vec2 q = vec2(u - lcU, gv);
              float chev = lineAA(q.y - 1.4 + abs(q.x) * 0.8, 0.07, aav) + lineAA(q.y - 2.0 + abs(q.x) * 0.8, 0.07, aav);
              chev *= step(abs(q.x), 0.5);
              float bike = lineAA(length(q - vec2(0.0, -0.45)) - 0.28, 0.04, aa) + lineAA(length(q - vec2(0.0, 0.45)) - 0.28, 0.04, aa);
              m = max(m, clamp(chev + bike * step(abs(q.x), 0.4), 0.0, 1.0) * fade);
            }
            if (m > 0.0) {
              vec4 wr = dtl1(wp, 3.0);
              wear = 0.82 + 0.18 * smoothstep(0.3, 0.7, wr.b) - 0.25 * age * smoothstep(0.55, 0.8, wr.r);
              c = mix(c, mc * (0.9 + 0.2 * n1 * dtl1(wp, 0.7).r), m * wear);
            }
          } else if (type == 2.0) {
            // poured concrete: tooled joints every slab, a slab-to-slab tone shift, broom finish, weathered edges
            float L = hw > 1.6 ? 1.8 : 1.5;
            float slab = floor(v / L);
            float side = hw > 1.4 ? step(0.0, u) : 0.0;
            float t = hashS(vec2(slab, side + 3.0));
            c = concreteShade(base, wp, n1, n2) * (0.94 + 0.12 * t);
            c *= 1.0 - 0.06 * (textureGrad(uDetail, vec2(u * 0.05, v * 2.6), uvDx * vec2(0.05, 2.6), uvDy * vec2(0.05, 2.6)).r - 0.5) * n1;
            float j = lineAA(fract(v / L + 0.5) - 0.5, 0.006 / L, aav / L);
            if (hw > 1.4) j = max(j, lineAA(u, 0.006, aa));
            c *= 1.0 - 0.4 * j * lod;
            c *= 1.0 - 0.12 * smoothstep(hw - 0.15, hw, abs(u));
            float crack = 1.0 - smoothstep(0.0, 0.03 + px * 0.4, dtl1(wp + 1.3, 5.0).a);
            c = mix(c, c * 0.55, crack * smoothstep(0.5, 0.9, age) * n2 * step(0.6, hashS(vec2(slab, 9.0))));
          } else if (type == 8.0) {
            // brick pavers in running bond with concrete edge bands and cross bands (Georgia Tech walkways)
            float au = abs(u);
            float bw = hw > 1.2 ? 0.36 : 0.22;
            float band = step(hw - bw, au);
            float cross = hw > 1.0 ? 1.0 - step(0.3, mod(v + 0.15, 7.2)) : 0.0;
            vec2 pv = pavers(vec2(u, v), vec2(0.2, 0.1), aa * 0.6);
            float far = smoothstep(0.02, 0.07, px);
            vec3 b = brickTint(base, pv.x, far) * (0.92 + 0.16 * mix(0.5, dtl(wp, 1.0).r, n1));
            b = mix(b, vec3(0.2, 0.18, 0.16), pv.y * 0.75);
            b *= 0.9 + 0.2 * dtl1(wp, 8.0).b;
            c = b;
            if (max(band, cross) > 0.0) {
              vec3 cb = concreteShade(concrete, wp, n1, n2);
              cb *= 1.0 - 0.35 * lineAA(au - (hw - bw), 0.006, aa) * lod;
              c = mix(b, cb, max(band, cross));
            }
          } else if (type == 9.0 || type == 15.0) {
            vec4 g = dtl(wp, 0.8);
            c = base * (0.72 + 0.56 * mix(0.5, g.r, n1)) * (0.88 + 0.24 * dtl1(wp, 6.0).b);
            if (type == 15.0) c *= 0.9 + 0.2 * mix(0.5, g.g, n1);
            c *= 1.0 - 0.15 * smoothstep(hw - 0.2, hw, abs(u));
          } else if (type == 3.0) {
            float part = vInfo2.z;
            c = concreteShade(base, wp, n1, n2);
            if (part < 0.5) c *= 0.82 + 0.18 * step(0.5, fract(v / 0.62)); // flat stair ribbon
            else if (part < 1.5) c *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.06, v)); // tread: worn darker nosing
            else c *= 0.88;
          } else if (type == 4.0) {
            // marked crosswalk: continental bars parallel to the traffic, optional ladder side lines
            bool linesOnly = (flags & 128) != 0;
            float bar = linesOnly ? 0.0 : lineAA(fract(v / 1.2) - 0.5, 0.25, aav / 1.2) * step(abs(u), hw - 0.2);
            if ((flags & 64) != 0 || linesOnly) bar = max(bar, lineAA(abs(u) - (hw - 0.12), 0.08, aa));
            if ((flags & 256) != 0) c = mix(c, base * vec3(1.5, 0.95, 0.8), 0.6); // raised table: red-tinted
            if (bar > 0.0) {
              vec4 wr = dtl1(wp, 3.0);
              wear = 0.82 + 0.18 * smoothstep(0.3, 0.7, wr.b) - 0.25 * age * smoothstep(0.55, 0.8, wr.r);
              c = mix(c, white * (0.9 + 0.2 * n1 * wr.g), bar * lod * wear);
            }
          } else if (type == 5.0) {
            float dash = step(fract(v / 4.0), 0.45);
            c = mix(c, white, lineAA(u, 0.05, aa) * dash * lod);
          } else if (type == 6.0) {
            float tie = step(fract(v / 0.75), 0.36) * step(abs(u), 1.25);
            c = mix(c, vec3(0.3, 0.24, 0.19), tie * lod);
            c = mix(c, vec3(0.62, 0.62, 0.66), lineAA(abs(u) - 0.72, 0.06, aa));
          } else if (type == 10.0) {
            // curb: concrete, joints every 3 m, grime along the gutter line
            c = concreteShade(base, wp, n1, n2);
            c *= 1.0 - 0.35 * lineAA(fract(v / 3.0 + 0.5) - 0.5, 0.01, aav / 3.0) * lod;
            c *= 0.72 + 0.28 * smoothstep(0.0, 0.25, u);
            c *= 1.0 - 0.25 * age * (1.0 - smoothstep(0.0, 0.4, u));
          } else if (type == 11.0) {
            vec4 wr = dtl1(wp, 3.0);
            wear = 0.82 + 0.18 * smoothstep(0.3, 0.7, wr.b) - 0.25 * age * smoothstep(0.55, 0.8, wr.r);
            c = base * (0.88 + 0.24 * mix(0.5, dtl1(wp, 0.7).r, n1));
            c = mix(base * 0.35, c, wear);
          } else if (type == 12.0) {
            c = concreteShade(base, wp, n1, n2);
            c *= 1.0 - 0.35 * max(lineAA(fract(wp.x / 3.0) - 0.5, 0.004, aa / 3.0), lineAA(fract(wp.y / 3.0) - 0.5, 0.004, aa / 3.0)) * lod;
          } else if (type == 14.0) {
            // cast-iron tree grate: rings of slots around an open centre of mulch
            vec2 q = vec2(u, v);
            float r = length(q);
            float a = atan(q.y, q.x);
            float slots = step(0.5, fract(r / 0.07)) * step(0.4, fract(a * 9.55));
            c = mix(vec3(0.07, 0.065, 0.06), vec3(0.02, 0.018, 0.015), slots * lod);
            c = mix(c, vec3(0.16, 0.1, 0.06) * (0.7 + 0.6 * dtl(wp, 0.6).g), 1.0 - step(0.3, r));
            c = mix(c, vec3(0.1, 0.095, 0.09), step(0.7, max(abs(u), abs(v))));
          }
          diffuseColor.rgb = c;
        }`
      );
    injectNightLight(shader, 'vRW');
  };
  return material;
}

const LIFT_ROAD = 0.1;
const LIFT_PATH = 0.06;

/**
 * @returns {{group: THREE.Group, bridges: Array}} Also registers bridge decks with `collision`.
 */
export function createRoads(data, terrain, collision) {
  const lite = isLowQuality();
  const material = createRoadMaterial();
  const solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const chunks = new Map();
  const getRb = (x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let rb = chunks.get(key);
    if (!rb) chunks.set(key, (rb = new RibbonBuilder()));
    return rb;
  };
  const solid = new SolidBuilder();
  const bridges = [];
  const deckY = (r, rs) => (d) => r.bridgeY[0] + (r.bridgeY[1] - r.bridgeY[0]) * (rs.total > 0 ? d / rs.total : 0);
  stopIds.clear();
  for (const s of data.signals) if (s.ni >= 0) stopIds.add(s.ni);
  for (const s of data.stops) if (s.ni >= 0) stopIds.add(s.ni);

  // junction degree per shared map node (ends count 1, interior points 2), ignoring service roads
  const degree = new Map();
  for (const r of data.roads) {
    if (r.kind === 'service' || r.kind === 'pedestrian') continue;
    const n = r.ni.length;
    for (let i = 0; i < n; i++) {
      const id = r.ni[i];
      if (id < 0) continue;
      degree.set(id, (degree.get(id) || 0) + (i === 0 || i === n - 1 ? 1 : 2));
    }
  }
  const crossingNodes = new Set();
  for (const p of data.paths) if (p.sub === 'crossing') for (const id of p.ni) if (id >= 0) crossingNodes.add(id);

  // ---- per-street info --------------------------------------------------------
  const R = [];
  for (const r of data.roads) {
    const rs = resample(r.pts, r.bridge ? 8 : 5);
    if (rs.pts.length < 4) continue;
    const mid = pointAt(rs, rs.total / 2);
    const dp = districtParams(mid.x, mid.z);
    const kind = r.kind;
    let age = dp.age;
    if (kind.startsWith('motorway') || kind.startsWith('trunk')) age = Math.min(age, 0.3);
    if (kind === 'service') age = Math.min(1, age + 0.15);
    const curbed = CURBED_KINDS.has(kind) && !r.bridge;
    let flags = curbed ? F.CURB_L | F.CURB_R : 0;
    const bike = r.bike || '';
    if (bike.includes('L')) flags |= F.BIKE_L;
    if (bike.includes('R')) flags |= F.BIKE_R;
    if (bike.includes('l')) flags |= F.SHARE_L;
    if (bike.includes('r')) flags |= F.SHARE_R;
    R.push({ r, rs, hw: r.width / 2, age, curbed, flags, gaps: [[], []], kind });
  }
  const byNode = new Map(); // node id -> [{e: R entry, cum}]
  for (const e of R) {
    if (e.r.bridge) continue;
    const ni = e.r.ni;
    for (let i = 0; i < ni.length; i++) {
      if (ni[i] < 0) continue;
      const k = e.rs.src.indexOf(i);
      if (k < 0) continue;
      let l = byNode.get(ni[i]);
      if (!l) byNode.set(ni[i], (l = []));
      l.push({ e, cum: e.rs.cum[k] });
    }
  }

  // ---- junctions: asphalt corners, curb returns, driveway aprons --------------------
  // Each street leaving a node is an "arm". Between neighbouring arms the corner is filled with
  // asphalt and its curb follows a fillet; each arm's curb stops where its corner fillet starts.
  const corners = []; // curb sections along fillets (built with the street curbs below)
  const stopLines = [];
  for (const [id, list] of byNode) {
    const arms = [];
    let x = 0, z = 0;
    for (const { e, cum } of list) {
      const p = pointAt(e.rs, cum);
      x = p.x;
      z = p.z;
      for (const dir of [1, -1]) {
        const room = dir > 0 ? e.rs.total - cum : cum;
        if (room < 0.5) continue;
        const q = pointAt(e.rs, cum + dir * Math.min(4, room));
        let dx = q.x - p.x, dz = q.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        arms.push({ e, cum, dir, dx, dz, ang: Math.atan2(dz, dx), hw: e.hw, curbed: e.curbed, service: e.kind === 'service' || e.kind === 'pedestrian', set: [0, 0] });
      }
    }
    if (arms.length < 2) continue;
    arms.sort((a, b) => a.ang - b.ang);
    if (arms.length === 2) {
      let gap = arms[1].ang - arms[0].ang;
      if (gap > Math.PI) gap = 2 * Math.PI - gap;
      if (gap > 2.6) continue; // a plain bend or a street continuing under a new name
    }
    if (arms.every((a) => a.service) && arms.length < 3) continue;
    const anyCurb = arms.some((a) => a.curbed);
    const y0 = terrain.heightAt(x, z) + LIFT_ROAD;
    const main = arms.reduce((m, a) => (!a.service && (!m || a.hw > m.hw) ? a : m), null) || arms[0];
    const fillC = main.service ? COLORS.service : asphaltColor(main.e.age, new THREE.Color());
    const rb = getRb(x, z);
    const fillAge = main.e.age;
    const centre = rb.vert(x, y0 + 0.025, z, fillC, 0, 0, 3, 1, TYPE.PLAIN, 1, 0, fillAge);
    const addFill = (pts) => {
      let prev = -1;
      for (const [px, pz] of pts) {
        const i = rb.vert(px, terrain.heightAt(px, pz) + LIFT_ROAD + 0.025, pz, fillC, px - x, pz - z, 3, 1, TYPE.PLAIN, 1, 0, fillAge);
        if (prev >= 0) rb.idx.push(centre, i, prev);
        prev = i;
      }
    };
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i], b = arms[(i + 1) % arms.length];
      let gap = b.ang - a.ang;
      if (gap <= 0) gap += Math.PI * 2;
      // a's edge toward b (+n) and b's edge toward a (-n)
      const nax = -a.dz, naz = a.dx, nbx = -b.dz, nbz = b.dx;
      const ea = [x + nax * a.hw, z + naz * a.hw], eb = [x - nbx * b.hw, z - nbz * b.hw];
      const curb = anyCurb && (a.curbed || b.curbed) && !(a.service && b.service);
      if (gap > 2.95) {
        // straight side (or the outside of a bend): round the edge around the node
        const r0 = (a.hw + b.hw) / 2;
        const a0 = a.ang + Math.PI / 2, a1 = b.ang - Math.PI / 2;
        const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 0.45));
        const pts = [];
        for (let k = 0; k <= steps; k++) {
          const t = a0 + ((a1 - a0) * k) / steps;
          pts.push([x + Math.cos(t) * r0, z + Math.sin(t) * r0]);
        }
        pts[0] = ea;
        pts[pts.length - 1] = eb;
        addFill(pts);
        if (curb) corners.push({ pts, x, z, age: fillAge });
        continue;
      }
      // where the two edges meet, then a fillet of radius rc tangent to both
      const det = a.dx * -b.dz - a.dz * -b.dx;
      if (Math.abs(det) < 1e-4) continue;
      const rx = eb[0] - ea[0], rz = eb[1] - ea[1];
      let s = (rx * -b.dz - rz * -b.dx) / det;
      let t = (a.dx * rz - a.dz * rx) / det;
      const rc = a.service || b.service ? 1.6 : districtOf(x, z) === 'homepark' ? 3.5 : 5;
      const tan = Math.min(14, rc / Math.tan(gap / 2));
      s = Math.max(0, Math.min(30, s));
      t = Math.max(0, Math.min(30, t));
      const Px = ea[0] + a.dx * s, Pz = ea[1] + a.dz * s;
      const ta = [ea[0] + a.dx * (s + tan), ea[1] + a.dz * (s + tan)];
      const tb = [eb[0] + b.dx * (t + tan), eb[1] + b.dz * (t + tan)];
      a.set[0] = Math.max(a.set[0], s + tan);
      b.set[1] = Math.max(b.set[1], t + tan);
      const pts = [];
      const N = rc < 2 ? 2 : 4; // a few segments read as round at walking distance
      for (let k = 0; k <= N; k++) {
        const f = k / N, g = 1 - f;
        pts.push([g * g * ta[0] + 2 * g * f * Px + f * f * tb[0], g * g * ta[1] + 2 * g * f * Pz + f * f * tb[1]]);
      }
      addFill([ea, ...pts, eb]);
      if (curb) corners.push({ pts, x, z, age: fillAge });
      // driveway apron: concrete where a service road leaves a curbed street
      if (a.service !== b.service && (a.curbed || b.curbed)) {
        const sv = a.service ? a : b, st = a.service ? b : a;
        if (!sv.apron) {
          sv.apron = true;
          const d0 = Math.max(0, st.hw * 0.9), d1 = d0 + 2.6;
          const w0 = sv.hw + 1.2, w1 = sv.hw;
          const nx = -sv.dz, nz = sv.dx;
          const P = (d, w) => [x + sv.dx * d + nx * w, 0, z + sv.dz * d + nz * w];
          const q = [P(d0, -w0), P(d1, -w1), P(d1, w1), P(d0, w0)];
          for (const p of q) p[1] = terrain.heightAt(p[0], p[2]) + LIFT_ROAD + 0.035;
          rb.quad(q, [[0, 0], [0, 1], [1, 1], [1, 0]], COLORS.apron, TYPE.APRON);
        }
      }
    }
    // gaps in each street's own curb near this node
    for (const a of arms) {
      for (let k = 0; k < 2; k++) {
        const setb = a.set[k];
        if (setb <= 0) continue;
        const lo = a.dir > 0 ? a.cum : a.cum - setb, hi = a.dir > 0 ? a.cum + setb : a.cum;
        a.e.gaps[(k === 0) === (a.dir > 0) ? 1 : 0].push([lo, hi]); // arm side +n / -n -> street side +u / -u
      }
      a.setback = Math.max(a.set[0], a.set[1]);
    }
    // stop bars at signals and stop signs
    if (stopNode(id)) {
      for (const a of arms) {
        if (a.service || a.e.r.bridge) continue;
        const ow = a.e.r.oneway;
        if (ow && a.dir > 0) continue; // one-way traffic leaves the junction on this arm
        const d = Math.max(a.setback || 0, a.hw * 0.5) + 1.2;
        stopLines.push({ e: a.e, cum: a.cum + a.dir * d, dir: a.dir, full: ow });
      }
    }
  }
  function stopNode(id) {
    return stopIds.has(id);
  }

  // ---- streets -----------------------------------------------------------------
  for (const e of R) {
    const { r, rs, hw } = e;
    const marked = MARKED_KINDS.has(r.kind);
    const isLink = r.kind.endsWith('_link');
    let color;
    let type = marked ? TYPE.MARKED : TYPE.PLAIN;
    if (r.kind === 'service') color = COLORS.service.clone().lerp(COLORS.asphaltOld, e.age * 0.5);
    else if (r.kind.startsWith('motorway')) color = COLORS.motorway;
    else color = asphaltColor(e.age, new THREE.Color());
    if (r.kind === 'pedestrian' || r.surface === 'brick') {
      color = COLORS.brick;
      type = TYPE.BRICK;
    } else if (r.surface === 'concrete') {
      color = COLORS.apron;
      type = TYPE.CONCRETE;
    } else if (r.surface === 'gravel' || r.surface === 'dirt') {
      color = r.surface === 'gravel' ? COLORS.gravel : COLORS.dirt;
      type = TYPE.GRAVEL;
    }
    const lanes = (isLink ? 1 : r.lanes) * (r.oneway ? -1 : 1);

    // fade markings out near junctions
    const junctions = [];
    for (let i = 0; i < r.ni.length; i++) {
      if (r.ni[i] >= 0 && (degree.get(r.ni[i]) || 0) >= 3) {
        const k = rs.src.indexOf(i);
        if (k >= 0) junctions.push(rs.cum[k]);
      }
    }
    const fadeFn = marked || e.flags & (F.BIKE_L | F.BIKE_R | F.SHARE_L | F.SHARE_R)
      ? (d) => {
          let m = 1;
          for (let j = 0; j < junctions.length; j++) {
            const dd = Math.abs(d - junctions[j]);
            const f = Math.min(1, Math.max(0, (dd - hw - 6) / 5));
            if (f < m) m = f;
          }
          return m;
        }
      : null;

    let heightFn;
    if (r.bridge && r.bridgeY) {
      const yOf = deckY(r, rs);
      heightFn = (x, z, cx, cz, d) => yOf(d) + 0.02;
      const extra = /Fifth Street/i.test(r.name || '') ? 13 : r.kind.startsWith('motorway') ? 1.2 : 4.2;
      const deckHW = hw + extra;
      bridges.push({ road: r, rs, deckHW, yOf, extra });
      const p = rs.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        collision.addDeck(p[i], p[i + 1], p[i + 2], p[i + 3], deckHW, yOf(rs.cum[i / 2]), yOf(rs.cum[i / 2 + 1]), 1.3);
      }
    } else {
      heightFn = (x, z, cx, cz) => terrain.heightAt(cx, cz) + LIFT_ROAD;
    }
    const flags = type <= TYPE.PLAIN ? e.flags : 0;
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, heightFn, hw, color, type, { lanes, fadeFn, flags, age: e.age });

    // curbs along both edges, minus junction corners, crossings and the street's own ends
    if (e.curbed) {
      for (let i = 0; i < r.ni.length; i++) {
        if (!crossingNodes.has(r.ni[i])) continue;
        const k = rs.src.indexOf(i);
        if (k < 0) continue;
        for (const g of e.gaps) g.push([rs.cum[k] - 1.9, rs.cum[k] + 1.9]);
      }
      const cc = districtOf(rs.pts[0], rs.pts[1]) === 'homepark' ? COLORS.curbOld : COLORS.curb;
      for (let side = 0; side < 2; side++) {
        const sg = side === 1 ? 1 : -1;
        const gaps = e.gaps[side].sort((a, b) => a[0] - b[0]);
        // free intervals along the street
        const runs = [];
        let at = 0;
        for (const [lo, hi] of gaps) {
          if (lo > at + 0.3) runs.push([at, lo]);
          at = Math.max(at, hi);
        }
        if (rs.total > at + 0.3) runs.push([at, rs.total]);
        for (const [lo, hi] of runs) {
          // a section where the street turns by more than ~4 degrees, and every ~10 m along straight
          // runs (enough to follow the grade); OSM nodes on gentle curves are skipped
          const ds = [lo];
          let last = lo;
          let lt = pointAt(rs, lo);
          for (let k = 0; k < rs.cum.length; k++) {
            const c = rs.cum[k];
            if (c <= lo + 0.2 || c >= hi - 0.2) continue;
            if (c - last < 9.5) {
              if (rs.src[k] < 0) continue;
              const q = pointAt(rs, Math.min(hi, c + 0.5));
              if (q.tx * lt.tx + q.tz * lt.tz > 0.9975) continue;
            }
            ds.push(c);
            last = c;
            lt = pointAt(rs, Math.min(hi, c + 0.5));
          }
          ds.push(hi);
          const secs = ds.map((d) => {
            const p = pointAt(rs, d);
            const ox = -p.tz * sg, oz = p.tx * sg;
            const ex = p.x + ox * hw, ez = p.z + oz * hw;
            return { x: ex, z: ez, ox, oz, yr: terrain.heightAt(p.x, p.z) + LIFT_ROAD, yg: terrain.heightAt(ex + ox * 0.45, ez + oz * 0.45) + 0.02, v: d };
          });
          curbStrip(getRb(secs[0].x, secs[0].z), secs, cc, e.age, lite);
        }
      }
    }
  }
  // curb returns around the junction corners
  for (const c of corners) {
    const pts = c.pts;
    const secs = [];
    let v = 0;
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      let ox = -tz, oz = tx;
      if (ox * (px - c.x) + oz * (pz - c.z) < 0) {
        ox = -ox;
        oz = -oz;
      }
      if (i > 0) v += Math.hypot(px - pts[i - 1][0], pz - pts[i - 1][1]);
      secs.push({ x: px, z: pz, ox, oz, yr: terrain.heightAt(px, pz) + LIFT_ROAD + 0.025, yg: terrain.heightAt(px + ox * 0.45, pz + oz * 0.45) + 0.02, v });
    }
    curbStrip(getRb(pts[0][0], pts[0][1]), secs, COLORS.curb, c.age, lite);
  }
  // stop bars: across the lanes heading into the junction
  for (const s of stopLines) {
    const { e, cum, dir, full } = s;
    if (cum < 0.5 || cum > e.rs.total - 0.5) continue;
    const p = pointAt(e.rs, cum);
    const hw = e.hw;
    // traffic approaching the node travels -dir along the street; its right side is -dir * (+u)
    const nx = -p.tz, nz = p.tx;
    const u0 = full ? -hw + 0.3 : 0.15, u1 = hw - (e.curbed ? 0.5 : 0.3);
    const sg = full ? 1 : -dir;
    const depth = 0.45;
    const y = terrain.heightAt(p.x, p.z) + LIFT_ROAD + 0.03;
    const Q = (u, d) => [p.x + nx * u * sg + p.tx * d, y, p.z + nz * u * sg + p.tz * d];
    const q = [Q(u0, 0), Q(u1, 0), Q(u1, depth * dir), Q(u0, depth * dir)];
    getRb(p.x, p.z).quad(q, [[0, 0], [1, 0], [1, 1], [0, 1]], COLORS.white, TYPE.PAINT);
  }

  // ---- bridge structures -------------------------------------------------------
  for (const br of bridges) {
    const { rs, deckHW, yOf, extra, road } = br;
    const p = rs.pts;
    const n = p.length / 2;
    const hw = road.width / 2;
    const side = /Fifth Street/i.test(road.name || '') ? COLORS.lawn : COLORS.curb;
    const rb = getRb(p[0], p[1]);
    const TH = 1.3;
    let prev = null;
    for (let i = 0; i < n; i++) {
      const x = p[i * 2], z = p[i * 2 + 1];
      const ax = p[Math.max(i - 1, 0) * 2], az = p[Math.max(i - 1, 0) * 2 + 1];
      const bx = p[Math.min(i + 1, n - 1) * 2], bz = p[Math.min(i + 1, n - 1) * 2 + 1];
      let tx = bx - ax, tz = bz - az;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const y = yOf(rs.cum[i]);
      const cur = {
        l0: [x + nx * hw, y + 0.01, z + nz * hw], l1: [x + nx * deckHW, y + 0.01, z + nz * deckHW],
        r0: [x - nx * hw, y + 0.01, z - nz * hw], r1: [x - nx * deckHW, y + 0.01, z - nz * deckHW],
      };
      if (prev) {
        // sidewalk / lawn strips beside the carriageway
        for (const [a0, a1, b0, b1] of [[prev.l0, prev.l1, cur.l0, cur.l1], [prev.r1, prev.r0, cur.r1, cur.r0]]) {
          const i0 = rb.vert(a0[0], a0[1], a0[2], side, 0, 0, extra, 1, TYPE.DECK, 1);
          const i1 = rb.vert(a1[0], a1[1], a1[2], side, 0, 0, extra, 1, TYPE.DECK, 1);
          const i2 = rb.vert(b0[0], b0[1], b0[2], side, 0, 0, extra, 1, TYPE.DECK, 1);
          const i3 = rb.vert(b1[0], b1[1], b1[2], side, 0, 0, extra, 1, TYPE.DECK, 1);
          rb.idx.push(i0, i2, i1, i1, i2, i3);
        }
        const down = (q, d) => [q[0], q[1] - d, q[2]];
        const up = (q, d) => [q[0], q[1] + d, q[2]];
        // fascia + underside
        solid.quad(down(prev.l1, TH), down(cur.l1, TH), cur.l1, prev.l1, COLORS.concrete);
        solid.quad(down(cur.r1, TH), down(prev.r1, TH), prev.r1, cur.r1, COLORS.concrete);
        solid.quad(down(prev.r1, TH), down(cur.r1, TH), down(cur.l1, TH), down(prev.l1, TH), COLORS.concrete.clone().multiplyScalar(0.6));
        // parapets (both faces + top)
        for (const [pa, pb, sgn] of [[prev.l1, cur.l1, 1], [prev.r1, cur.r1, -1]]) {
          const off = (q, k) => [q[0] - nx * sgn * k, q[1], q[2] - nz * sgn * k];
          const H = 1.05;
          const ia = off(pa, 0.3), ib = off(pb, 0.3);
          if (sgn > 0) {
            solid.quad(pa, pb, up(pb, H), up(pa, H), COLORS.barrier);
            solid.quad(ib, ia, up(ia, H), up(ib, H), COLORS.barrier);
            solid.quad(up(pa, H), up(pb, H), up(ib, H), up(ia, H), COLORS.barrier);
          } else {
            solid.quad(pb, pa, up(pa, H), up(pb, H), COLORS.barrier);
            solid.quad(ia, ib, up(ib, H), up(ia, H), COLORS.barrier);
            solid.quad(up(pb, H), up(pa, H), up(ia, H), up(ib, H), COLORS.barrier);
          }
        }
        // curbs on the deck
        for (const sg of [1, -1]) {
          const ea = sg > 0 ? prev.l0 : prev.r0, eb = sg > 0 ? cur.l0 : cur.r0;
          const secs = [ea, eb].map((q, k) => ({ x: q[0], z: q[2], ox: nx * sg, oz: nz * sg, yr: q[1] + 0.01, yg: q[1] + 0.17, v: rs.cum[i - 1 + k] }));
          curbStrip(rb, secs, COLORS.curb, 0.3, true);
        }
      }
      prev = cur;
    }
  }

  // ---- paths --------------------------------------------------------------
  const walkColor = new THREE.Color();
  for (const p of data.paths.concat(data.doorWalks || [])) {
    if (p.passage) continue;
    const rs = resample(p.pts, 4);
    if (rs.pts.length < 4) continue;
    const hw = p.width / 2;
    const surf = pathSurface(p);
    const mid = pointAt(rs, rs.total / 2);
    const dp = districtParams(mid.x, mid.z);
    let color;
    let type;
    let lift = LIFT_PATH;
    let flags = 0;
    let ramp = 0, rise = 0;
    switch (surf) {
      case 'brick': color = COLORS.brick; type = TYPE.BRICK; break;
      case 'asphalt': color = p.kind === 'cycleway' ? COLORS.cycle : asphaltColor(dp.age, new THREE.Color()); type = p.kind === 'cycleway' ? TYPE.CYCLE : TYPE.ASPHALT; break;
      case 'gravel': color = COLORS.gravel; type = TYPE.GRAVEL; break;
      case 'dirt': color = COLORS.dirt; type = TYPE.DIRT; break;
      case 'steps': color = COLORS.steps; type = TYPE.STEPS; break;
      case 'crossing': {
        const m = p.markings;
        if (!m || m === 'no' || m === 'unmarked') continue; // unmarked crossing: just road surface
        type = TYPE.ZEBRA;
        color = asphaltColor(dp.age, new THREE.Color());
        if (/ladder/.test(m)) flags |= F.LADDER;
        if (m === 'lines' || m === 'dashes' || m === 'dots') flags |= F.LINES;
        lift = 0.15;
        if (p.calming === 'table') {
          flags |= F.TABLE;
          lift = 0.24;
          ramp = 1.3;
          rise = 0.1;
        }
        break;
      }
      default: {
        // poured concrete: each district's own tone, a little variation walk to walk
        const h = Math.sin(rs.pts[0] * 12.9898 + rs.pts[1] * 78.233) * 43758.5453;
        color = walkColor.set(dp.sidewalk).multiplyScalar(0.96 + 0.08 * (h - Math.floor(h))).clone();
        type = TYPE.CONCRETE;
      }
    }
    let heightFn;
    if (p.bridge && p.bridgeY) {
      const mx = rs.pts[(rs.pts.length >> 2) * 2], mz = rs.pts[(rs.pts.length >> 2) * 2 + 1];
      const onRoadDeck = collision.groundAt(mx, mz, Infinity) > terrain.heightAt(mx, mz) + 0.8;
      if (onRoadDeck) {
        heightFn = (x, z, cx, cz) => collision.groundAt(cx, cz, Infinity) + 0.05;
      } else {
        const yOf = deckY(p, rs);
        heightFn = (x, z, cx, cz, d) => yOf(d) + 0.03;
        const q = rs.pts;
        const dhw = hw + 0.25;
        for (let i = 0; i + 3 < q.length; i += 2) {
          collision.addDeck(q[i], q[i + 1], q[i + 2], q[i + 3], dhw, yOf(rs.cum[i / 2]), yOf(rs.cum[i / 2 + 1]), 0.5);
          // slab + simple rails
          const ax = q[i], az = q[i + 1], bx = q[i + 2], bz = q[i + 3];
          const l = Math.hypot(bx - ax, bz - az) || 1;
          const nx = -(bz - az) / l, nz = (bx - ax) / l;
          const ya = yOf(rs.cum[i / 2]), yb = yOf(rs.cum[i / 2 + 1]);
          const A = (s, dy) => [ax + nx * dhw * s, ya + dy, az + nz * dhw * s];
          const B = (s, dy) => [bx + nx * dhw * s, yb + dy, bz + nz * dhw * s];
          solid.quad(A(1, -0.5), B(1, -0.5), B(1, 0), A(1, 0), COLORS.concrete);
          solid.quad(B(-1, -0.5), A(-1, -0.5), A(-1, 0), B(-1, 0), COLORS.concrete);
          solid.quad(A(-1, -0.5), B(-1, -0.5), B(1, -0.5), A(1, -0.5), COLORS.concrete.clone().multiplyScalar(0.6));
          solid.quad(A(1, 0.95), B(1, 0.95), B(1, 1.1), A(1, 1.1), COLORS.barrier);
          solid.quad(B(1, 0.95), A(1, 0.95), A(1, 1.1), B(1, 1.1), COLORS.barrier);
          solid.quad(B(-1, 0.95), A(-1, 0.95), A(-1, 1.1), B(-1, 1.1), COLORS.barrier);
          solid.quad(A(-1, 0.95), B(-1, 0.95), B(-1, 1.1), A(-1, 1.1), COLORS.barrier);
        }
      }
    } else {
      if (type === TYPE.STEPS && !lite && stairs(getRb(rs.pts[0], rs.pts[1]), rs, hw, color, terrain, 0.04)) continue;
      // footpaths follow the ground under each edge; crossings stay level across the road
      heightFn = type === TYPE.ZEBRA ? (x, z, cx, cz) => terrain.heightAt(cx, cz) + lift : (x, z) => terrain.heightAt(x, z) + lift;
    }
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, heightFn, hw, color, type, { flags, age: dp.age, ramp, rise });
  }

  // ---- rails ---------------------------------------------------------------
  for (const l of data.lines) {
    if (l.kind !== 'rail') continue;
    const rs = resample(l.pts, 6);
    if (rs.pts.length < 4) continue;
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, (x, z) => terrain.heightAt(x, z) + 0.08, 1.7, COLORS.rail, TYPE.RAIL);
  }

  // ---- parking lots: painted stalls and concrete wheel stops ---------------------------
  const stops = [];
  for (const a of data.areas) {
    if (a.kind !== 'parking') continue;
    parkingStalls(a.ring, (q, x, z) => {
      for (const p of q) p[1] = terrain.heightAt(p[0], p[2]) + 0.05;
      getRb(x, z).quad(q, [[0, 0], [1, 0], [1, 1], [0, 1]], COLORS.white, TYPE.PAINT);
    }, (x, z, yaw) => stops.push(x, terrain.heightAt(x, z), z, yaw));
  }

  // ---- tree grates under the street trees in the urban districts ------------------------
  for (const t of planTrees(data, terrain)) {
    if (!t.grate) continue;
    const c = Math.cos(t.tint * 6.28), s = Math.sin(t.tint * 6.28);
    const P = (u, v) => [t.x + c * u - s * v, terrain.heightAt(t.x + c * u - s * v, t.z + s * u + c * v) + LIFT_PATH + 0.03, t.z + s * u + c * v];
    getRb(t.x, t.z).quad([P(-0.75, -0.75), P(0.75, -0.75), P(0.75, 0.75), P(-0.75, 0.75)], [[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]], COLORS.grate, TYPE.GRATE);
  }

  // wheel stops go into the road chunks (culled with them): a top and two long faces, ends unseen
  const stopCol = col('#b9b4aa');
  for (let i = 0; i < stops.length; i += 4) {
    const x = stops[i], y = stops[i + 1], z = stops[i + 2], a = stops[i + 3];
    const ax = Math.cos(a) * 0.9, az = Math.sin(a) * 0.9, dx = -Math.sin(a) * 0.1, dz = Math.cos(a) * 0.1;
    const lo = y - 0.015, hi = y + 0.115;
    const P = (s, t, h) => [x + ax * s + dx * t, h, z + az * s + dz * t];
    const uv = [[0.5, 0.75], [0.5, 0.75], [0.5, 0.75], [0.5, 0.75]];
    const rb = getRb(x, z);
    rb.quad([P(-1, -0.7, hi), P(1, -0.7, hi), P(1, 0.7, hi), P(-1, 0.7, hi)], uv, stopCol, TYPE.CURB, 1, 0, 0.3);
    for (const sg of [-1, 1]) {
      const n = [dx * 10 * sg, 0.3, dz * 10 * sg];
      rb.quad([P(-1, sg, lo), P(1, sg, lo), P(1, sg * 0.7, hi), P(-1, sg * 0.7, hi)], uv, stopCol, TYPE.CURB, 1, 0, 0.3, n);
    }
  }

  const group = new THREE.Group();
  group.name = 'roads';
  for (const rb of chunks.values()) {
    const mesh = rb.build(material);
    if (mesh) group.add(mesh);
  }
  const sm = solid.build(solidMaterial);
  if (sm) group.add(sm);
  return { group, bridges, material };
}

// signal / stop-sign nodes, filled at the top of createRoads
const stopIds = new Set();

/** Oriented bounding box of a ring (longest edge defines the axis). */
export function orientedBox(ring) {
  let best = 0, ux = 1, uz = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const dx = ring[i] - ring[j], dz = ring[i + 1] - ring[j + 1];
    const l = Math.hypot(dx, dz);
    if (l > best) {
      best = l;
      ux = dx / l;
      uz = dz / l;
    }
  }
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < n; i += 2) {
    const u = ring[i] * ux + ring[i + 1] * uz;
    const v = -ring[i] * uz + ring[i + 1] * ux;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  return { ux, uz, minU, maxU, minV, maxV };
}

/**
 * Lay out double rows of 2.7 m x 5.4 m stalls across a lot (an aisle between each double row). Calls
 * line(quad, x, z) for each painted stall line and stop(x, z, yaw) for each wheel stop.
 */
function parkingStalls(ring, line, stop) {
  const ob = orientedBox(ring);
  if (ob.maxU - ob.minU < 12 || ob.maxV - ob.minV < 8) return;
  const W = (u, v) => [u * ob.ux - v * ob.uz, 0, u * ob.uz + v * ob.ux];
  const inside = (u, v) => {
    const p = W(u, v);
    return pointInRing(p[0], p[2], ring);
  };
  const lw = 0.06;
  for (let v = ob.minV + 1.5; v < ob.maxV - 5; v += 18.4) {
    for (let u = ob.minU + 1.2; u < ob.maxU - 1.2; u += 2.7) {
      for (const [v0, v1] of [[v, v + 5.4], [v + 5.4, v + 10.8]]) {
        if (!inside(u, v0 + 0.3) || !inside(u, v1 - 0.3)) continue;
        const q = [W(u - lw, v0), W(u + lw, v0), W(u + lw, v1), W(u - lw, v1)];
        const c = W(u, (v0 + v1) / 2);
        line(q, c[0], c[2]);
        // a stop in the stall to the right of this line, 0.75 m short of the head line
        const un = u + 1.35;
        if (un < ob.maxU - 1.2 && inside(un + 1.35, v0 + 0.3) && inside(un, v1 - 0.3)) {
          const head = v0 < v + 1 ? v + 5.4 - 0.75 : v + 5.4 + 0.75;
          const p = W(un, head);
          stop(p[0], p[2], Math.atan2(ob.uz, ob.ux));
        }
      }
    }
  }
}

