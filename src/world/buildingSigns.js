import * as THREE from 'three';
import { pointInRing } from '../core/math.js';
import { distToRings } from './facade/mesh.js';

// A name sign in front of every named campus building, so you can tell where you are from the
// ground: a navy board with a gold cap and white lettering on two posts, standing on the verge of
// the nearest street or walk and facing it. All the boards share one canvas atlas; boards and
// posts are merged into two meshes.

const BOARD_W = 2.5, BOARD_H = 1.1; // m
const BOARD_Y = 0.55; // m above the ground to the bottom of the board
const NAVY = '#0b2545', GOLD = '#b3a369', WHITE = '#f7f5ee';

/** The name as it reads on the sign: no parentheticals, the first of an "A | B" pair. */
function signName(name) {
  let s = name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  s = s.split(/\s*[|;]\s*/)[0].trim();
  return s;
}

/** Break a name into at most three lines that fit `maxW` at the current font. */
function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(t).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawAtlas(names, size) {
  const cols = 10;
  const cw = Math.floor(size / cols), ch = Math.round((cw * BOARD_H) / BOARD_W);
  const rows = Math.floor(size / ch);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, size, size);
  const rects = new Map();
  const k = cw / 204; // design was laid out for 204 px boards
  names.slice(0, cols * rows).forEach((name, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    ctx.fillStyle = NAVY;
    ctx.fillRect(x, y, cw, ch);
    ctx.fillStyle = GOLD;
    ctx.fillRect(x, y, cw, Math.round(9 * k));
    ctx.fillRect(x + 10 * k, y + ch - 13 * k, 26 * k, 3 * k);
    const text = signName(name);
    ctx.fillStyle = WHITE;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let lines = [text], fs = 30;
    for (; fs >= 13; fs -= 1) {
      ctx.font = `700 ${Math.round(fs * k)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
      lines = wrap(ctx, text, cw - 20 * k);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (lines.length <= 3 && widest <= cw - 20 * k && lines.length * fs * 1.08 * k <= ch - 34 * k) break;
    }
    const lh = fs * 1.08 * k;
    const y0 = y + 11 * k + (ch - 26 * k - lines.length * lh) / 2 + fs * 0.82 * k;
    lines.slice(0, 3).forEach((l, j) => ctx.fillText(l, x + 10 * k, y0 + j * lh));
    // texture v grows up (flipY)
    rects.set(name, [x / size, 1 - (y + ch) / size, (x + cw) / size, 1 - y / size]);
  });
  return { canvas, rects };
}

/** Where a building's sign stands: on the verge of the nearest way, a little off the walls. */
function placeSign(b, ways, nearby) {
  let best = null;
  const rings = [b.ring];
  const reach = 34;
  for (const w of ways) {
    if (w.maxX < b.minX - reach || w.minX > b.maxX + reach || w.maxZ < b.minZ - reach || w.minZ > b.maxZ + reach) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1) continue;
      // the point of this stretch nearest the building, and a couple more along long stretches
      const len = Math.sqrt(l2);
      const steps = Math.max(1, Math.round(len / 9));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const wx = ax + dx * t, wz = az + dz * t;
        if (wx < b.minX - reach || wx > b.maxX + reach || wz < b.minZ - reach || wz > b.maxZ + reach) continue;
        const d = distToRings(wx, wz, rings);
        if (d < w.half + 2.2 || d > 30) continue;
        // a spot a comfortable distance off the wall on a real street or main walk wins
        const score = Math.abs(d - (w.half + 6)) + w.rank * 5 + Math.hypot(wx - b.x, wz - b.z) * 0.06;
        if (best && score >= best.score) continue;
        if (pointInRing(wx, wz, b.ring)) continue;
        best = { score, wx, wz, dx: dx / len, dz: dz / len, half: w.half };
      }
    }
  }
  if (!best) return null;
  // step off the way toward the building
  let nx = -best.dz, nz = best.dx;
  if ((b.x - best.wx) * nx + (b.z - best.wz) * nz < 0) { nx = -nx; nz = -nz; }
  const off = best.half + 1.5;
  const x = best.wx + nx * off, z = best.wz + nz * off;
  for (const o of nearby) if (pointInRing(x, z, o.ring)) return null;
  return { x, z, nx: -nx, nz: -nz }; // the board faces back toward the way
}

// lower is better: a sign belongs beside the sidewalk or walk that passes the building
const RANK = { footway: 0.5, pedestrian: 0.5, path: 1, cycleway: 1, primary: 1.2, secondary: 1.2, tertiary: 1.2, residential: 1.2, unclassified: 1.2, service: 1.6 };
const SKIP_SUB = new Set(['crossing', 'traffic_island', 'access_aisle', 'link']);

export function createBuildingSigns(world, { lowres = false } = {}) {
  const { data, terrain } = world;
  // one sign per name, at its biggest footprint; campus and Tech Square only
  const byName = new Map();
  for (const b of data.buildings) {
    if (!b.name || b.hidden || b.partOf || b.area < 110) continue;
    if (b.x < -1080 || b.x > 780 || b.z < -700 || b.z > 580) continue;
    const cur = byName.get(b.name);
    if (!cur || b.area > cur.area) byName.set(b.name, b);
  }
  const ways = [];
  for (const list of [data.roads, data.paths]) {
    for (const w of list) {
      if (w.bridge || w.passage || !(w.kind in RANK) || SKIP_SUB.has(w.sub)) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < w.pts.length; i += 2) {
        minX = Math.min(minX, w.pts[i]); maxX = Math.max(maxX, w.pts[i]);
        minZ = Math.min(minZ, w.pts[i + 1]); maxZ = Math.max(maxZ, w.pts[i + 1]);
      }
      ways.push({ pts: w.pts, half: (w.width || 3) / 2, rank: w.sub === 'sidewalk' ? 0 : RANK[w.kind], minX, maxX, minZ, maxZ });
    }
  }
  const placed = [];
  const taken = [];
  const list = [...byName.values()].sort((a, b) => b.area - a.area);
  for (const b of list) {
    const nearby = data.buildings.filter((o) => !o.hidden && Math.abs(o.x - b.x) < o.radius + b.radius + 40 && Math.abs(o.z - b.z) < o.radius + b.radius + 40);
    const s = placeSign(b, ways, nearby);
    if (!s) continue;
    // two signs never stand on top of each other
    if (taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 4)) continue;
    taken.push(s);
    placed.push({ b, ...s });
  }
  if (!placed.length) return null;

  const size = lowres ? 1024 : 2048;
  const { canvas, rects } = drawAtlas(placed.map((p) => p.b.name), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;

  const pos = [], nor = [], uv = [], idx = [];
  const ppos = [], pnor = [], pidx = [];
  const quad = (P, N, U, arrP, arrN, arrU, arrI) => {
    const base = arrP.length / 3;
    for (let i = 0; i < 4; i++) {
      arrP.push(P[i][0], P[i][1], P[i][2]);
      arrN.push(N[0], N[1], N[2]);
      if (arrU) arrU.push(U[i][0], U[i][1]);
    }
    arrI.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const box = (cx, y0, cz, sx, sy, sz, tx, tz) => {
    // an upright box whose x axis runs along (tx, tz)
    const nx = -tz, nz = tx;
    const c = (a, y, n) => [cx + tx * a * sx / 2 + nx * n * sz / 2, y, cz + tz * a * sx / 2 + nz * n * sz / 2];
    const y1 = y0 + sy;
    quad([c(-1, y0, 1), c(1, y0, 1), c(1, y1, 1), c(-1, y1, 1)], [nx, 0, nz], null, ppos, pnor, null, pidx);
    quad([c(1, y0, -1), c(-1, y0, -1), c(-1, y1, -1), c(1, y1, -1)], [-nx, 0, -nz], null, ppos, pnor, null, pidx);
    quad([c(1, y0, 1), c(1, y0, -1), c(1, y1, -1), c(1, y1, 1)], [tx, 0, tz], null, ppos, pnor, null, pidx);
    quad([c(-1, y0, -1), c(-1, y0, 1), c(-1, y1, 1), c(-1, y1, -1)], [-tx, 0, -tz], null, ppos, pnor, null, pidx);
    quad([c(-1, y1, 1), c(1, y1, 1), c(1, y1, -1), c(-1, y1, -1)], [0, 1, 0], null, ppos, pnor, null, pidx);
  };
  const out = [];
  for (const p of placed) {
    const r = rects.get(p.b.name);
    if (!r) continue;
    const y = terrain.heightAt(p.x, p.z);
    const tx = -p.nz, tz = p.nx; // along the board, left to right as you read the front
    const y0 = y + BOARD_Y, y1 = y0 + BOARD_H;
    const h = BOARD_W / 2;
    for (const s of [1, -1]) {
      // front (s = 1) and back: both read left to right
      const ox = p.nx * 0.04 * s, oz = p.nz * 0.04 * s;
      const L = [p.x - tx * h * s + ox, p.z - tz * h * s + oz], R = [p.x + tx * h * s + ox, p.z + tz * h * s + oz];
      quad([[L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], y1, R[1]], [L[0], y1, L[1]]], [p.nx * s, 0, p.nz * s],
        [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], pos, nor, uv, idx);
    }
    // posts stand just outside the board so they never cover the lettering
    for (const s of [-1, 1]) box(p.x + tx * (h + 0.05) * s, y - 0.3, p.z + tz * (h + 0.05) * s, 0.1, BOARD_Y + BOARD_H + 0.3, 0.12, tx, tz);
    out.push({ name: p.b.name, x: p.x, z: p.z });
  }
  const group = new THREE.Group();
  group.name = 'building signs';
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // a little self-lit so the names stay readable after dark
  const boards = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.22 }));
  boards.castShadow = true;
  group.add(boards);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(ppos, 3));
  pg.setAttribute('normal', new THREE.Float32BufferAttribute(pnor, 3));
  pg.setIndex(pidx);
  const posts = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: '#2a2d31' }));
  posts.castShadow = true;
  group.add(posts);
  world.scene.add(group);
  return { group, signs: out };
}
