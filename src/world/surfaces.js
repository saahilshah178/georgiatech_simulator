import * as THREE from 'three';
import { makeRng } from '../core/math.js';

// Shared ground-surface helpers:
//  - loadSurfaceData(): OSM surface / bike-lane / traffic-calming tags from public/data/surfaces.json
//    (tools/build_surfaces.py), matched onto data.roads / data.paths by shared nodes
//  - districtOf(): which part of town a point is in, so each area can look like itself
//  - pathSurface(): what a footpath is paved with (tags first, campus rules second)
//  - detailTexture(): one small tileable RGBA texture generated at load time that every ground
//    shader samples in world space for grain, grass blades, stains and cracks (DETAIL_GLSL)

// ---------------------------------------------------------------------------------------------
// surface tags

/** Fetch surfaces.json and annotate roads / paths with .surface, .bike ('L'/'R' lanes, 'l'/'r' sharrows
 *  relative to the piece's own direction) and .calming. Missing file = no tags, never an error. */
export async function loadSurfaceData(data) {
  let json = null;
  try {
    const base = import.meta.env.BASE_URL || '/';
    // cached hard like the rest of the map data, so the URL carries the same content hash
    const v = typeof __DATA_VERSION__ === 'string' ? `?v=${__DATA_VERSION__}` : '';
    const r = await fetch(`${base}data/surfaces.json${v}`);
    if (r.ok) json = await r.json();
  } catch (e) { /* optional data */ }
  if (!json || !json.ways) return;
  // node position (decimetres) -> [way, index in way] list
  const byNode = new Map();
  json.ways.forEach((w, wi) => {
    const q = w.q;
    for (let i = 0; i < q.length; i += 2) {
      const k = q[i] * 100000 + q[i + 1];
      let l = byNode.get(k);
      if (!l) byNode.set(k, (l = []));
      l.push(wi, i >> 1);
    }
  });
  const votes = new Map();
  const match = (rec) => {
    votes.clear();
    const p = rec.pts;
    for (let i = 0; i < p.length; i += 2) {
      const l = byNode.get(Math.round(p[i] * 10) * 100000 + Math.round(p[i + 1] * 10));
      if (!l) continue;
      for (let j = 0; j < l.length; j += 2) {
        let v = votes.get(l[j]);
        if (!v) votes.set(l[j], (v = { n: 0, first: -1, last: -1, firstAt: 0, lastAt: 0 }));
        v.n++;
        if (v.first < 0) {
          v.first = l[j + 1];
          v.firstAt = i;
        }
        v.last = l[j + 1];
        v.lastAt = i;
      }
    }
    let best = -1, bestV = null;
    for (const [wi, v] of votes) if (!bestV || v.n > bestV.n) { best = wi; bestV = v; }
    if (!bestV || bestV.n < Math.min(2, p.length / 2)) return;
    const w = json.ways[best];
    // the piece may run against the OSM way (reversed one-ways)
    const reversed = bestV.n >= 2 && bestV.last < bestV.first;
    if (w.sf) rec.surface = w.sf;
    if (w.tc) rec.calming = w.tc;
    if (w.bl) rec.bike = reversed ? w.bl.replace(/[LRlr]/g, (c) => ({ L: 'R', R: 'L', l: 'r', r: 'l' })[c]) : w.bl;
  };
  for (const r of data.roads) match(r);
  for (const p of data.paths) match(p);
}

// ---------------------------------------------------------------------------------------------
// districts

const DISTRICTS = {
  // asphalt age 0 fresh black .. 1 sun-bleached and patched; walk = default footway paving
  hill: { age: 0.45, walk: 'brick', lawn: '#63904a', lawnCare: 0.9, sidewalk: '#c8c1b3' },
  campus: { age: 0.35, walk: 'brick', lawn: '#69964d', lawnCare: 0.85, sidewalk: '#cbc6ba' },
  east: { age: 0.45, walk: 'concrete', lawn: '#729a53', lawnCare: 0.6, sidewalk: '#c6c2b8' },
  west: { age: 0.5, walk: 'concrete', lawn: '#7a9d56', lawnCare: 0.55, sidewalk: '#c9c6bd' },
  techsq: { age: 0.12, walk: 'brick', lawn: '#66944c', lawnCare: 0.9, sidewalk: '#b9b4ab' },
  midtown: { age: 0.3, walk: 'concrete', lawn: '#6f9650', lawnCare: 0.7, sidewalk: '#c4c3be' },
  homepark: { age: 0.85, walk: 'concrete', lawn: '#859d58', lawnCare: 0.3, sidewalk: '#b4b0a6' },
  westside: { age: 0.8, walk: 'concrete', lawn: '#8a9f5e', lawnCare: 0.25, sidewalk: '#b8b4aa' },
  south: { age: 0.6, walk: 'concrete', lawn: '#7c9b57', lawnCare: 0.5, sidewalk: '#c0bcb2' },
};

/** District name for a world point (+x east, +z south). Rough boxes traced from the map. */
export function districtOf(x, z) {
  if (x > 600 && x < 800 && z > -320 && z < 10) return 'techsq';
  if (x > 640) return 'midtown';
  if (x > 520) return z < -320 ? 'midtown' : 'south';
  if (z > 560) return 'south';
  if (x < -1000) return 'westside';
  if (z < -640) return x < 380 ? 'homepark' : 'midtown';
  if (x > 40 && x < 330 && z > 280) return 'hill';
  if (x > -420 && x < 360 && z > -640 && z < 280) return x > 100 && z < -380 ? 'east' : 'campus';
  if (x >= 360) return 'east';
  if (x < -420) return 'west';
  return 'campus';
}

export function districtParams(x, z) {
  return DISTRICTS[districtOf(x, z)];
}

/** Paving of a footpath: 'concrete' | 'brick' | 'asphalt' | 'gravel' | 'dirt' | 'steps' | 'crossing'. */
export function pathSurface(p) {
  if (p.kind === 'steps') return 'steps';
  if (p.sub === 'crossing') return 'crossing';
  const sf = p.surface;
  if (sf === 'brick' || sf === 'pebble') return 'brick';
  if (sf === 'gravel' || sf === 'dirt') return sf;
  if (sf === 'grass') return 'dirt';
  if (sf === 'asphalt' || sf === 'rubber') return 'asphalt';
  if (sf === 'concrete' || sf === 'wood' || sf === 'metal') return 'concrete';
  const n = p.pts.length >> 1;
  const mx = p.pts[(n >> 1) * 2], mz = p.pts[(n >> 1) * 2 + 1];
  const d = districtOf(mx, mz);
  if (/Walkway|Promenade|Mall\b|Plaza/i.test(p.name || '')) return 'brick';
  if (p.kind === 'path') return d === 'homepark' || d === 'westside' ? 'dirt' : 'gravel';
  if (p.kind === 'cycleway') return 'asphalt';
  if (p.sub === 'sidewalk') return d === 'techsq' ? 'brick' : 'concrete';
  if (DISTRICTS[d].walk === 'brick') {
    // campus walkways: brick, except the short stubs into doors and car parks
    let len = 0;
    for (let i = 2; i < p.pts.length; i += 2) len += Math.hypot(p.pts[i] - p.pts[i - 2], p.pts[i + 1] - p.pts[i - 1]);
    if (len > 14 || p.width >= 3) return 'brick';
  }
  return 'concrete';
}

// ---------------------------------------------------------------------------------------------
// quality: the ground material decides (phones / ?lowres); roads and vegetation built after it follow

let lowQuality = false;
export function setLowQuality(v) {
  lowQuality = !!v;
}
export function isLowQuality() {
  return lowQuality;
}

// ---------------------------------------------------------------------------------------------
// detail texture

let detailTex = null;

/** Tileable periodic value noise, `cells` lattice cells across an N x N tile. */
function valueNoise(N, cells, rng) {
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = rng();
  const out = new Float32Array(N * N);
  const s = cells / N;
  for (let y = 0; y < N; y++) {
    const fy = y * s, iy = Math.floor(fy), ty = fy - iy;
    const wy = ty * ty * (3 - 2 * ty);
    const y0 = (iy % cells) * cells, y1 = ((iy + 1) % cells) * cells;
    for (let x = 0; x < N; x++) {
      const fx = x * s, ix = Math.floor(fx), tx = fx - ix;
      const wx = tx * tx * (3 - 2 * tx);
      const x0 = ix % cells, x1 = (ix + 1) % cells;
      const a = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * wx;
      const b = lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * wx;
      out[y * N + x] = a + (b - a) * wy;
    }
  }
  return out;
}

function fbm(N, base, octaves, rng, gain = 0.5) {
  const out = new Float32Array(N * N);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(N, base << o, rng);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Stretch to 0..1 around the mean with the given contrast. */
function normalise(a, contrast = 1) {
  let mean = 0;
  for (let i = 0; i < a.length; i++) mean += a[i];
  mean /= a.length;
  let dev = 0;
  for (let i = 0; i < a.length; i++) dev += (a[i] - mean) * (a[i] - mean);
  dev = Math.sqrt(dev / a.length) || 1;
  for (let i = 0; i < a.length; i++) a[i] = Math.min(1, Math.max(0, 0.5 + ((a[i] - mean) / dev) * 0.18 * contrast));
  return a;
}

/**
 * RGBA detail texture, tileable, sampled in world space:
 *   R  fine grain (asphalt aggregate, concrete, soil)     G  grass blades / pine needles (short strokes)
 *   B  soft blotches (stains, lush / dry patches)          A  crack network (0 on a crack, Worley F2-F1)
 */
export function detailTexture(renderer, lowRes = false) {
  if (detailTex) return detailTex;
  const N = lowRes ? 256 : 512;
  const k = N / 512;
  const rng = makeRng(4242);
  // R: aggregate grain = fine fbm + per-texel speckle
  const r = fbm(N, Math.max(8, 32 * k), 4, rng, 0.6);
  for (let i = 0; i < r.length; i++) {
    const s = rng();
    r[i] = r[i] * 0.7 + (s < 0.06 ? 0.0 : s > 0.94 ? 1.0 : s) * 0.3;
  }
  normalise(r, 1.3);
  // G: grass blades: thousands of short strokes in every direction over a soft base
  const g = fbm(N, Math.max(4, 16 * k), 3, rng, 0.55);
  for (let i = 0; i < g.length; i++) g[i] *= 0.6;
  const strokes = Math.round(26000 * k * k);
  for (let s = 0; s < strokes; s++) {
    let x = rng() * N, y = rng() * N;
    const a = rng() * Math.PI * 2;
    const len = (5 + rng() * 11) * k + 2;
    const v = rng() < 0.5 ? 0.35 + rng() * 0.25 : -0.25 - rng() * 0.2;
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let t = 0; t < len; t++) {
      const px = ((Math.floor(x) % N) + N) % N, py = ((Math.floor(y) % N) + N) % N;
      const fade = 1 - t / len; // blade tips thin out
      g[py * N + px] += v * (0.6 + 0.4 * fade);
      x += dx;
      y += dy;
    }
  }
  normalise(g, 1.25);
  // B: blotches
  const b = normalise(fbm(N, 4, 5, rng, 0.55), 1.4);
  // A: crack network (Worley F2 - F1 on a jittered periodic grid, warped so cracks wander)
  const cells = 7;
  const fx = new Float32Array(cells * cells), fy = new Float32Array(cells * cells);
  for (let i = 0; i < fx.length; i++) {
    fx[i] = rng();
    fy[i] = rng();
  }
  const warp = fbm(N, 8, 3, rng);
  const a = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const w = (warp[y * N + x] - 0.5) * 0.9;
      const px = (x / N) * cells + w, py = (y / N) * cells - w;
      const cx = Math.floor(px), cy = Math.floor(py);
      let d1 = 9, d2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const gx = cx + ox, gy = cy + oy;
          const ci = (((gy % cells) + cells) % cells) * cells + (((gx % cells) + cells) % cells);
          const dx = gx + fx[ci] - px, dy = gy + fy[ci] - py;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      }
      a[y * N + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 2.2);
    }
  }
  const px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = r[i] * 255;
    px[i * 4 + 1] = g[i] * 255;
    px[i * 4 + 2] = b[i] * 255;
    px[i * 4 + 3] = a[i] * 255;
  }
  const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(lowRes ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  detailTex = tex;
  return tex;
}

/** Uniform holder so materials built before / after the texture share it. */
export const detailUniforms = { uDetail: { value: null } };

// Shared GLSL. dtl(p, s): detail at world xz p (+ a constant offset) with a tile of s metres, two rotated
// lookups blended so the tile never visibly repeats. Lookups take explicit gradients (dtlDx / dtlDy = the
// screen derivatives of world xz, set once at the top of main) because they sit inside per-material
// branches, where implicit derivatives are undefined. hashS / noiseS: cheap value noise for shapes.
// On the low-quality path dtl() is a single lookup: texture fetches are most of these shaders' cost.
// Use detailGlsl() inside onBeforeCompile (after setLowQuality) so the define matches the session.
export function detailGlsl() {
  return (lowQuality ? '#define DETAIL_LOW\n' : '') + DETAIL_GLSL;
}
export const DETAIL_GLSL = /* glsl */ `
  uniform sampler2D uDetail;
  vec2 dtlDx = vec2(0.0);
  vec2 dtlDy = vec2(0.0);
  vec4 dtl1(vec2 p, float s) { return textureGrad(uDetail, p / s, dtlDx / s, dtlDy / s); }
  vec2 dtlRot(vec2 p) { return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }
  vec4 dtl(vec2 p, float s) {
    #ifdef DETAIL_LOW
      return textureGrad(uDetail, dtlRot(p) / s, dtlRot(dtlDx) / s, dtlRot(dtlDy) / s);
    #else
      vec4 a = textureGrad(uDetail, p / s, dtlDx / s, dtlDy / s);
      float s2 = s * 1.618;
      vec4 b = textureGrad(uDetail, dtlRot(p) / s2 + vec2(0.31, 0.67), dtlRot(dtlDx) / s2, dtlRot(dtlDy) / s2);
      return clamp(0.5 + (a + b - 1.0) * 0.75, 0.0, 1.0);
    #endif
  }
  float hashS(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  float noiseS(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hashS(i), hashS(i + vec2(1, 0)), f.x), mix(hashS(i + vec2(0, 1)), hashS(i + vec2(1, 1)), f.x), f.y); }
  // anti-aliased line of half-width w at distance d (aa = filter width)
  float lineAA(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
  // brick pavers in running bond: p in metres (x along a course, y across the courses), returns
  // x = per-brick tint seed, y = joint mask (1 = joint; fades to its average coverage at distance)
  vec2 pavers(vec2 p, vec2 size, float aa) {
    float row = floor(p.y / size.y);
    float x = p.x / size.x + 0.5 * mod(row, 2.0);
    float col = floor(x);
    float fy = fract(p.y / size.y), fx = fract(x);
    float jy = min(fy, 1.0 - fy) * size.y, jx = min(fx, 1.0 - fx) * size.x;
    float joint = 1.0 - smoothstep(0.004, 0.004 + aa, min(jx, jy));
    joint = mix(joint, 0.12, smoothstep(0.012, 0.03, aa));
    return vec2(hashS(vec2(col, row) * 0.137 + 0.21), joint);
  }
  // red clay pavers: a range of reds and browns with a few dark (flashed) bricks
  vec3 brickTint(vec3 base, float seed, float far) {
    vec3 c = base * (0.82 + 0.34 * seed);
    c = mix(c, base * vec3(0.78, 0.62, 0.6), step(0.88, seed) * 0.9);
    c = mix(c, base * vec3(1.08, 1.0, 0.88), step(seed, 0.07));
    return mix(c, base, far);
  }
`;
