import * as THREE from 'three';
import { makeRng } from '../../core/math.js';

// Surface detail for every building: a small library of tileable material swatches painted on
// canvases at load time and packed into one texture array (no image downloads).
//
// Each layer is a *multiplier* around mid-grey (128 = leave the tint alone) so one brick swatch can
// serve red, buff, brown or painted brick — the building supplies the colour. Alpha is the joint
// mask (mortar, panel seams, shingle gaps), which the shader pulls toward a joint tone.

/** name -> { index, size (metres covered by one tile) }, filled in by createMaterialAtlas(). */
export const MATERIALS = {};

// order here is the layer order in the array
const DEFS = [
  ['brick', 2.4384, drawBrick],
  ['brick_flemish', 2.4384, drawBrickFlemish],
  ['stone', 2.4, drawAshlar],
  ['concrete', 4.8, drawConcrete],
  ['stucco', 3.0, drawStucco],
  ['panel', 2.4, drawMetalPanel],
  ['ribbed', 1.2, drawRibbed],
  ['siding', 1.2, drawSiding],
  ['block', 2.4, drawBlock],
  ['timber', 1.2, drawTimber],
  ['rubble', 2.4, drawRubble],
  ['membrane', 12, drawMembrane],
  ['gravel', 3, drawGravel],
  ['shingle', 2.24, drawShingle],
  ['slate', 2.4, drawSlate],
  ['seam', 1.8, drawStandingSeam],
  ['tile', 1.6, drawClayTile],
  ['sedum', 5, drawSedum],
  ['plain', 4, drawPlain],
  // floors of the walkable interiors (src/world/interiors)
  ['terrazzo', 2.4, drawTerrazzo],
  ['floortile', 2.4, drawFloorTile],
  ['carpet', 2.0, drawCarpet],
];

/** Tileable value noise: `period` lattice cells across the tile, bilinear with smooth fade. */
function tileNoise(N, period, rng) {
  const lat = new Float32Array(period * period);
  for (let i = 0; i < lat.length; i++) lat[i] = rng();
  const out = new Float32Array(N * N);
  const s = period / N;
  for (let y = 0; y < N; y++) {
    const fy = y * s;
    const y0 = Math.floor(fy) % period, y1 = (y0 + 1) % period;
    let ty = fy - Math.floor(fy);
    ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < N; x++) {
      const fx = x * s;
      const x0 = Math.floor(fx) % period, x1 = (x0 + 1) % period;
      let tx = fx - Math.floor(fx);
      tx = tx * tx * (3 - 2 * tx);
      const a = lat[y0 * period + x0], b = lat[y0 * period + x1];
      const c = lat[y1 * period + x0], d = lat[y1 * period + x1];
      out[y * N + x] = a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
    }
  }
  return out;
}

/** Sum of octaves of tileable noise, roughly in [-1, 1]. */
function fbm(N, rng, base = 4, octaves = 5) {
  const out = new Float32Array(N * N);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const p = Math.min(N, base << o);
    const n = tileNoise(N, p, rng);
    for (let i = 0; i < out.length; i++) out[i] += (n[i] - 0.5) * 2 * amp;
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** A layer under construction: floats for value (multiplier, 0.5 = neutral), a warm/cool shift and the joint mask. */
class Swatch {
  constructor(N, rng) {
    this.N = N;
    this.rng = rng;
    this.val = new Float32Array(N * N).fill(0.5);
    this.warm = new Float32Array(N * N); // + = warmer (more red, less blue)
    this.joint = new Float32Array(N * N);
  }
  /** Fill a rectangle (tile-wrapped). x, y, w, h in pixels (fractions allowed: edges are anti-aliased). */
  rect(x, y, w, h, v, warm = 0, joint = 0, blend = 1) {
    const N = this.N;
    const x0 = Math.floor(x), x1 = Math.ceil(x + w), y0 = Math.floor(y), y1 = Math.ceil(y + h);
    for (let py = y0; py < y1; py++) {
      const cy = Math.min(py + 1, y + h) - Math.max(py, y);
      if (cy <= 0) continue;
      const row = (((py % N) + N) % N) * N;
      for (let px = x0; px < x1; px++) {
        const cx = Math.min(px + 1, x + w) - Math.max(px, x);
        if (cx <= 0) continue;
        const i = row + (((px % N) + N) % N);
        const a = cx * cy * blend;
        this.val[i] += (v - this.val[i]) * a;
        this.warm[i] += (warm - this.warm[i]) * a;
        this.joint[i] += (joint - this.joint[i]) * a;
      }
    }
  }
  /** Flood everything with one value / joint. */
  fill(v, joint = 0) {
    this.val.fill(v);
    this.joint.fill(joint);
    this.warm.fill(0);
  }
  /** Add noise (array from fbm / tileNoise-0.5) scaled by amp to the value channel, outside joints if `faceOnly`. */
  addNoise(n, amp, faceOnly = false) {
    for (let i = 0; i < n.length; i++) this.val[i] += n[i] * amp * (faceOnly ? 1 - this.joint[i] : 1);
  }
  /** Per-pixel grain. */
  grain(amp) {
    const r = this.rng;
    for (let i = 0; i < this.val.length; i++) this.val[i] += (r() - 0.5) * amp;
  }
  /** Re-centre the non-joint mean on 0.5 so the building's tint is what you see from a distance. */
  normalise() {
    let s = 0, w = 0;
    for (let i = 0; i < this.val.length; i++) {
      const k = 1 - this.joint[i];
      s += this.val[i] * k;
      w += k;
    }
    const d = 0.5 - s / Math.max(1, w);
    for (let i = 0; i < this.val.length; i++) this.val[i] += d;
  }
  write(out, offset) {
    const n = this.val.length;
    for (let i = 0; i < n; i++) {
      const v = this.val[i], w = this.warm[i];
      const o = offset + i * 4;
      out[o] = clamp255((v + w * 0.5) * 255);
      out[o + 1] = clamp255(v * 255);
      out[o + 2] = clamp255((v - w * 0.6) * 255);
      out[o + 3] = clamp255(this.joint[i] * 255);
    }
  }
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

// ---------------------------------------------------------------------------------------------
// swatches. `px` = pixels per metre for the layer.
// ---------------------------------------------------------------------------------------------

function brickCourses(S, px, { headerEvery = 0, jointV = 0.56 }) {
  const N = S.N, r = S.rng;
  // modular brick: 8" x 2 2/3" module with a 3/8" joint -> 12 bricks x 36 courses per tile
  const bw = N / 12, bh = N / 36;
  const j = Math.max(1, 0.0095 * px);
  S.fill(jointV, 1);
  for (let c = 0; c < 36; c++) {
    const y = c * bh;
    const off = (c % 2) * bw * 0.5;
    let x = -off;
    let k = 0;
    while (x < N) {
      const header = headerEvery && (k + (c % 2 ? 1 : 0)) % headerEvery === headerEvery - 1;
      const w = header ? bw * 0.5 : bw;
      // most bricks sit close to the mean; a few run dark (over-fired) or pale
      let v = 0.5 + (r() - 0.5) * 0.2;
      const t = r();
      if (t < 0.07) v -= 0.13 + r() * 0.08;
      else if (t > 0.94) v += 0.1;
      if (header) v -= 0.07;
      const warm = (r() - 0.5) * 0.09;
      S.rect(x + j * 0.5, y + j * 0.5, w - j, bh - j, v, warm, 0);
      // a lit top arris and a shaded bottom arris give the course some relief
      S.rect(x + j * 0.5, y + j * 0.5, w - j, 1, v + 0.07, warm, 0, 0.6);
      S.rect(x + j * 0.5, y + bh - j * 0.5 - 1, w - j, 1, v - 0.09, warm, 0, 0.6);
      x += w;
      k++;
    }
  }
}

function drawBrick(S, px) {
  brickCourses(S, px, {});
  S.addNoise(fbm(S.N, S.rng, 3, 4), 0.1, true);
  S.grain(0.045);
}

function drawBrickFlemish(S, px) {
  brickCourses(S, px, { headerEvery: 2, jointV: 0.6 });
  S.addNoise(fbm(S.N, S.rng, 3, 4), 0.12, true);
  S.grain(0.05);
}

function drawAshlar(S, px) {
  const N = S.N, r = S.rng;
  const rows = 8, bh = N / rows;
  const j = Math.max(1, 0.012 * px);
  S.fill(0.36, 1);
  for (let c = 0; c < rows; c++) {
    let x = -(c % 2) * N / 8 - r() * N / 16;
    const end = x + N;
    while (x < end - 1) {
      const w = Math.min(end - x, N / 4 * (0.75 + r() * 0.6));
      const v = 0.5 + (r() - 0.5) * 0.09;
      S.rect(x + j * 0.5, c * bh + j * 0.5, w - j, bh - j, v, (r() - 0.5) * 0.04, 0);
      S.rect(x + j * 0.5, c * bh + j * 0.5, w - j, 1.2, v + 0.05, 0, 0, 0.5);
      x += w;
    }
  }
  S.addNoise(fbm(S.N, S.rng, 6, 5), 0.1, true);
  S.grain(0.035);
}

function drawConcrete(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  S.addNoise(fbm(N, r, 2, 6), 0.16);
  // formwork panels 1.2 x 2.4 m with tie holes
  const cols = 4, rows = 2;
  const j = Math.max(1, 0.015 * px);
  for (let c = 0; c < cols; c++) S.rect(c * N / cols - j / 2, 0, j, N, 0.4, 0, 1, 0.85);
  for (let c = 0; c < rows; c++) S.rect(0, c * N / rows - j / 2, N, j, 0.4, 0, 1, 0.85);
  for (let c = 0; c < cols; c++) {
    for (let k = 0; k < 4; k++) {
      const d = Math.max(1.2, 0.03 * px);
      S.rect((c + 0.5) * N / cols - d / 2 + (k % 2 ? 0.25 : -0.25) * N / cols, (k < 2 ? 0.25 : 0.75) * N - d / 2, d, d, 0.34, 0, 0, 0.8);
    }
  }
  // rain streaks
  for (let i = 0; i < 26; i++) {
    const x = r() * N, w = 1 + r() * 3, h = N * (0.1 + r() * 0.4);
    S.rect(x, r() * N, w, h, 0.5 - 0.05 - r() * 0.05, 0, 0, 0.35);
  }
  S.grain(0.04);
}

function drawStucco(S) {
  S.fill(0.5, 0);
  S.addNoise(fbm(S.N, S.rng, 4, 6), 0.12);
  S.grain(0.06);
}

function drawPlain(S) {
  S.fill(0.5, 0);
  S.addNoise(fbm(S.N, S.rng, 3, 4), 0.05);
  S.grain(0.02);
}

function drawTerrazzo(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  S.addNoise(fbm(N, r, 3, 4), 0.06);
  // chips of stone in the polished cement, a few dark and a few light
  const chips = Math.round(N * N * 0.006);
  for (let i = 0; i < chips; i++) {
    const d = Math.max(1, (0.006 + r() * 0.012) * px);
    S.rect(r() * N, r() * N, d, d * (0.6 + r() * 0.8), r() < 0.5 ? 0.3 + r() * 0.12 : 0.62 + r() * 0.12, (r() - 0.5) * 0.2);
  }
  // brass divider strips on a 1.2 m grid
  const j = Math.max(1, 0.006 * px);
  for (let c = 0; c < 2; c++) {
    S.rect(c * N / 2 - j / 2, 0, j, N, 0.62, 0.25, 0.6);
    S.rect(0, c * N / 2 - j / 2, N, j, 0.62, 0.25, 0.6);
  }
  S.grain(0.02);
}

function drawFloorTile(S, px) {
  const N = S.N, r = S.rng;
  // 0.6 m porcelain tiles in thin grout, each a little different
  const n = 4;
  const j = Math.max(1, 0.006 * px);
  S.fill(0.45, 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) S.rect(x * N / n + j / 2, y * N / n + j / 2, N / n - j, N / n - j, 0.5 + (r() - 0.5) * 0.06, (r() - 0.5) * 0.04, 0);
  S.addNoise(fbm(N, r, 6, 4), 0.05, true);
  S.grain(0.015);
}

function drawCarpet(S) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  S.addNoise(fbm(N, r, 8, 3), 0.08);
  S.grain(0.12);
}

function drawMetalPanel(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  // 1.2 x 0.6 m cassettes, each a hair different in sheen
  const cols = 2, rows = 4;
  const j = Math.max(1.2, 0.02 * px);
  for (let c = 0; c < cols; c++) for (let k = 0; k < rows; k++) S.rect(c * N / cols, k * N / rows, N / cols, N / rows, 0.5 + (r() - 0.5) * 0.05);
  for (let c = 0; c < cols; c++) S.rect(c * N / cols - j / 2, 0, j, N, 0.3, 0, 1);
  for (let k = 0; k < rows; k++) S.rect(0, k * N / rows - j / 2, N, j, 0.3, 0, 1);
  S.addNoise(fbm(N, r, 2, 3), 0.04, true);
  S.grain(0.012);
}

function drawRibbed(S, px) {
  const N = S.N;
  S.fill(0.5, 0);
  const ribs = 8;
  for (let x = 0; x < N; x++) {
    const t = ((x * ribs) / N) % 1;
    // trapezoid rib: lit crown, shaded flank
    const v = t < 0.35 ? 0.56 : t < 0.5 ? 0.42 : t < 0.85 ? 0.48 : 0.6;
    S.rect(x, 0, 1, N, v, 0, t > 0.35 && t < 0.5 ? 0.6 : 0);
  }
  S.addNoise(fbm(N, S.rng, 2, 3), 0.04);
  S.grain(0.015);
  void px;
}

function drawSiding(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  const boards = 8; // 150 mm lap
  const bh = N / boards;
  for (let b = 0; b < boards; b++) {
    const v = 0.5 + (r() - 0.5) * 0.04;
    S.rect(0, b * bh, N, bh, v);
    // each board casts a shadow line on the one below (v axis runs up the wall: y = 0 is the bottom of a tile)
    S.rect(0, b * bh, N, Math.max(1.5, 0.014 * px), 0.3, 0, 1, 0.9);
    S.rect(0, b * bh + Math.max(1.5, 0.014 * px), N, 1.5, 0.44, 0, 0, 0.5);
    for (let k = 0; k < 2; k++) if (r() < 0.5) S.rect(r() * N, b * bh, 1, bh, 0.42, 0, 0.5, 0.5);
  }
  S.addNoise(fbm(N, r, 2, 4), 0.05);
  S.grain(0.025);
}

function drawTimber(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  const boards = 10;
  const bw = N / boards;
  for (let b = 0; b < boards; b++) {
    const v = 0.5 + (r() - 0.5) * 0.14;
    S.rect(b * bw, 0, bw, N, v, (r() - 0.5) * 0.08);
    S.rect(b * bw, 0, Math.max(1, 0.008 * px), N, 0.28, 0, 1, 0.9);
  }
  // grain runs up the board
  const g = tileNoise(N, 64, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) S.val[y * N + x] += (g[((y >> 3) % N) * N + x] - 0.5) * 0.07;
  S.grain(0.03);
}

function drawBlock(S, px) {
  const N = S.N, r = S.rng;
  const cols = 6, rows = 12;
  const bw = N / cols, bh = N / rows;
  const j = Math.max(1, 0.01 * px);
  S.fill(0.4, 1);
  for (let c = 0; c < rows; c++) {
    for (let k = -1; k < cols; k++) {
      const x = k * bw + (c % 2) * bw * 0.5;
      S.rect(x + j * 0.5, c * bh + j * 0.5, bw - j, bh - j, 0.5 + (r() - 0.5) * 0.06, 0, 0);
    }
  }
  S.addNoise(fbm(N, r, 5, 5), 0.1, true);
  S.grain(0.06);
}

function drawRubble(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.34, 1);
  // irregular coursed stone: rows of varying height, stones of varying width
  let y = 0;
  while (y < N - 1) {
    const h = Math.min(N - y, N / 9 * (0.6 + r() * 0.9));
    let x = -r() * N / 10;
    const end = x + N;
    while (x < end - 1) {
      const w = Math.min(end - x, N / 6 * (0.5 + r()));
      const j = Math.max(1.5, 0.018 * px);
      S.rect(x + j * 0.5, y + j * 0.5, w - j, h - j, 0.5 + (r() - 0.5) * 0.22, (r() - 0.5) * 0.1, 0);
      x += w;
    }
    y += h;
  }
  S.addNoise(fbm(N, r, 8, 4), 0.16, true);
  S.grain(0.05);
}

function drawMembrane(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  // keep the tile itself quiet: big roofs show any repeat from the air (the shader adds the large-scale drift)
  S.addNoise(fbm(N, r, 4, 4), 0.045);
  // sheet seams every 3 m, a few patches
  const j = Math.max(1, 0.05 * px);
  for (let k = 0; k < 4; k++) S.rect(k * N / 4 - j / 2, 0, j, N, 0.45, 0, 1, 0.5);
  for (let k = 0; k < 2; k++) S.rect(0, (k + 0.37) * N / 2, N, j, 0.46, 0, 1, 0.35);
  for (let i = 0; i < 4; i++) {
    const w = N * (0.03 + r() * 0.05), h = N * (0.03 + r() * 0.05);
    S.rect(r() * N, r() * N, w, h, 0.5 + (r() - 0.45) * 0.06, 0, 0, 0.6);
  }
  S.grain(0.03);
}

function drawGravel(S) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  for (let i = 0; i < N * N * 0.5; i++) {
    const x = r() * N, y = r() * N, d = 1 + r() * 1.6;
    S.rect(x, y, d, d, 0.5 + (r() - 0.5) * 0.42, (r() - 0.5) * 0.12, 0, 0.8);
  }
  S.addNoise(fbm(N, r, 5, 3), 0.04);
}

function shingleRows(S, px, { rows, tabs, vary, gap, warm = 0.05 }) {
  const N = S.N, r = S.rng;
  const rh = N / rows, tw = N / tabs;
  S.fill(0.5, 0);
  for (let c = 0; c < rows; c++) {
    const off = (c % 2) * tw * 0.5 + (c % 3) * tw * 0.17;
    for (let k = -1; k < tabs + 1; k++) {
      const v = 0.5 + (r() - 0.5) * vary;
      S.rect(k * tw + off, c * rh, tw, rh, v, (r() - 0.5) * warm, 0);
      S.rect(k * tw + off, c * rh, Math.max(1, gap * px), rh, 0.3, 0, 1, 0.8);
    }
    // the butt edge of each course throws a shadow down-slope (v runs up the slope)
    S.rect(0, c * rh, N, Math.max(1.2, 0.012 * px), 0.26, 0, 1, 0.85);
    S.rect(0, c * rh + Math.max(1.2, 0.012 * px), N, 2, 0.42, 0, 0, 0.5);
  }
}

function drawShingle(S, px) {
  shingleRows(S, px, { rows: 16, tabs: 7, vary: 0.2, gap: 0.006 });
  S.addNoise(fbm(S.N, S.rng, 4, 4), 0.08);
  S.grain(0.09);
}

function drawSlate(S, px) {
  shingleRows(S, px, { rows: 12, tabs: 9, vary: 0.26, gap: 0.005, warm: 0.12 });
  S.addNoise(fbm(S.N, S.rng, 4, 3), 0.05);
  S.grain(0.03);
}

function drawStandingSeam(S, px) {
  const N = S.N;
  S.fill(0.5, 0);
  const seams = 4;
  const w = Math.max(1.5, 0.03 * px);
  for (let k = 0; k < seams; k++) {
    const x = k * N / seams;
    S.rect(x - w, 0, w, N, 0.62);
    S.rect(x, 0, w, N, 0.34, 0, 1);
    S.rect(x + w, 0, w * 1.5, N, 0.44, 0, 0, 0.6);
  }
  S.addNoise(fbm(N, S.rng, 2, 4), 0.06);
  S.grain(0.012);
}

function drawClayTile(S, px) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  const cols = 8, rows = 5;
  const cw = N / cols, rh = N / rows;
  for (let c = 0; c < cols; c++) {
    for (let x = 0; x < cw; x++) {
      // barrel profile across each pan
      const t = x / cw;
      const v = 0.5 + Math.sin(t * Math.PI) * 0.16 - 0.1;
      S.rect(c * cw + x, 0, 1, N, v, 0, t < 0.08 || t > 0.92 ? 0.8 : 0);
    }
  }
  for (let k = 0; k < rows; k++) {
    S.rect(0, k * rh, N, Math.max(1.5, 0.02 * px), 0.3, 0, 1, 0.8);
    for (let c = 0; c < cols; c++) S.rect(c * cw, k * rh, cw, rh, 0.5 + (r() - 0.5) * 0.18, (r() - 0.5) * 0.1, 0, 0.35);
  }
  S.grain(0.03);
}

function drawSedum(S) {
  const N = S.N, r = S.rng;
  S.fill(0.5, 0);
  S.addNoise(fbm(N, r, 5, 6), 0.3);
  const w = fbm(N, r, 3, 4);
  for (let i = 0; i < w.length; i++) S.warm[i] = w[i] * 0.2;
  S.grain(0.1);
}

/**
 * Build the material texture array.
 * @param {{size?: number, anisotropy?: number}} opts  size = pixels per side of each layer
 * @returns {{texture: THREE.DataArrayTexture, scales: Float32Array, count: number}}
 */
export function createMaterialAtlas({ size = 512, anisotropy = 8 } = {}) {
  const count = DEFS.length;
  const data = new Uint8Array(size * size * 4 * count);
  const scales = new Float32Array(32).fill(1);
  DEFS.forEach(([name, metres, draw], i) => {
    const S = new Swatch(size, makeRng(1009 * (i + 1)));
    draw(S, size / metres);
    S.normalise();
    S.write(data, i * size * size * 4);
    MATERIALS[name] = { index: i, size: metres };
    scales[i] = metres;
  });
  const texture = new THREE.DataArrayTexture(data, size, size, count);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = THREE.NoColorSpace; // multipliers, not colours
  texture.needsUpdate = true;
  return { texture, scales, count };
}

/** Layer index for a material name (unknown names fall back to plain). */
export function materialIndex(name) {
  const m = MATERIALS[name] || MATERIALS.plain;
  return m ? m.index : 0;
}

// material names by layer order, available before the atlas is built (spec resolution runs first)
DEFS.forEach(([name, metres], i) => {
  MATERIALS[name] = { index: i, size: metres };
});
