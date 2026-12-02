import * as THREE from 'three';
import { hash2 } from '../core/math.js';

// Shops, restaurants and cafes at their real spots (Tech Square, Midtown, around campus).
// The bake (tools/build_campus.py) puts every named OSM shop on its nearest facade. Here each gets a
// fascia sign with the business name in generic lettering (one shared canvas atlas, shelf-packed),
// a back plate, and a striped awning for most food / cafe / shop fronts. Everything is merged into
// two meshes (two draw calls); the shader drops fragments beyond FAR so far signs cost nothing.

const ATLAS_W = 2048, ATLAS_H = 2048;
const ROW = 48; // px per atlas row = sign board height in texels
const FONT = 30;
const PAD = 16;
const MAX_W = 560;
const SIGN_H = 0.85; // m
const FAR = 230; // m
const NIGHT_GLOW = 0.75;

// generic palettes per kind (board, lettering, awning stripe); picked per name by hash, no real brand colours
const KINDS = {
  food: { label: 'Restaurant', boards: ['#7a2420', '#2d4a2c', '#1f3650', '#5c2c16', '#80561a', '#3f2a4f'], text: '#fff3d6', awnings: ['#b33a2e', '#2f6b3a', '#c3861c', '#7a2f5a', '#245c86'], awningChance: 0.75 },
  cafe: { label: 'Café', boards: ['#3b2a20', '#1f4038', '#5b3b2a', '#263c52'], text: '#f6e7c8', awnings: ['#6b4a2e', '#2f5d50', '#9c4f2b'], awningChance: 0.8 },
  bar: { label: 'Bar', boards: ['#1d1d2b', '#3a1830', '#1e2f26'], text: '#ffd27a', awnings: ['#2a2a40', '#5a1f3a'], awningChance: 0.5 },
  shop: { label: 'Shop', boards: ['#203a5c', '#444648', '#2b5a5a', '#5a3d5c'], text: '#ffffff', awnings: ['#2f5f8f', '#4f6f7f', '#7a4f2a'], awningChance: 0.5 },
  service: { label: 'Services', boards: ['#f2efe6', '#dfe7ee', '#e9e2d0'], text: '#1d2a3a', awnings: null, awningChance: 0 },
  fuel: { label: 'Gas station', boards: ['#b8322a', '#1f4f8a'], text: '#ffffff', awnings: null, awningChance: 0 },
};

const CUISINE = {
  mexican: 'Mexican', pizza: 'Pizza', burger: 'Burgers', chinese: 'Chinese', japanese: 'Japanese', sushi: 'Sushi', thai: 'Thai',
  indian: 'Indian', mediterranean: 'Mediterranean', greek: 'Greek', italian: 'Italian', korean: 'Korean', vietnamese: 'Vietnamese',
  american: 'American', sandwich: 'Sandwiches', chicken: 'Chicken', coffee_shop: 'Coffee', breakfast: 'Breakfast', asian: 'Asian',
  ramen: 'Ramen', bubble_tea: 'Bubble tea', donut: 'Donuts', juice: 'Juice bar', steak_house: 'Steakhouse', tex_mex: 'Tex-Mex',
};

/** Short sign text: first part of "A | B" / "A, B" lists, no parentheticals. */
export function signText(name) {
  let s = name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (s.length > 22) s = s.split(/\s*[|,]\s*|\s+-\s+/)[0].trim();
  return s;
}

/** Card subtitle for a storefront, e.g. "Restaurant · Mexican". */
export function storefrontCategory(shop) {
  const k = KINDS[shop.kind] || KINDS.shop;
  const cu = shop.cuisine ? CUISINE[shop.cuisine.replace(/ /g, '_')] || shop.cuisine.replace(/\b\w/g, (c) => c.toUpperCase()) : null;
  return cu ? `${k.label} · ${cu}` : k.label;
}

function nameHash(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = hash2(h * 4096 + name.charCodeAt(i), i) * 1e6;
  return h / 1e6;
}

function pick(list, h) {
  return list[Math.floor(h * list.length) % list.length];
}

/** Shelf-pack one board per distinct sign into the atlas; returns uv rects keyed by text+colour. */
function drawAtlas(signs) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext('2d');
  const font = `700 ${FONT}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rects = new Map();
  let x = 0, y = 0;
  for (const s of signs) {
    if (rects.has(s.key)) continue;
    const w = Math.min(MAX_W, Math.max(ROW * 2.2, Math.ceil(ctx.measureText(s.text).width) + PAD * 2));
    if (x + w > ATLAS_W) {
      x = 0;
      y += ROW + 2;
    }
    if (y + ROW > ATLAS_H) break; // atlas full: the rest go without a sign
    ctx.fillStyle = s.board;
    ctx.fillRect(x, y, w, ROW);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, w - 8, ROW - 8);
    ctx.fillStyle = s.textColour;
    ctx.fillText(s.text, x + w / 2, y + ROW / 2 + 1, w - PAD * 2);
    // texture v grows up (flipY)
    rects.set(s.key, { u0: x / ATLAS_W, u1: (x + w) / ATLAS_W, v0: 1 - (y + ROW) / ATLAS_H, v1: 1 - y / ATLAS_H, aspect: w / ROW });
    x += w + 2;
  }
  return { canvas, rects };
}

class MeshBuilder {
  constructor(withUv) {
    this.pos = [];
    this.nor = [];
    this.col = withUv ? null : [];
    this.uv = withUv ? [] : null;
    this.idx = [];
    this.n = 0;
  }
  /** Quad from corner p0 spanned by edge vectors a (u) and b (v). */
  quad(p0x, p0y, p0z, ax, ay, az, bx, by, bz, color, uv) {
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = this.n;
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const [s, t] of corners) {
      this.pos.push(p0x + ax * s + bx * t, p0y + ay * s + by * t, p0z + az * s + bz * t);
      this.nor.push(nx, ny, nz);
      if (uv) this.uv.push(uv.u0 + (uv.u1 - uv.u0) * s, uv.v0 + (uv.v1 - uv.v0) * t);
      else this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.n += 4;
  }
  /** Axis box in a local frame: centre c, right r (unit), up y, out n (unit), half sizes. */
  box(cx, cy, cz, rx, rz, hw, hh, hd, color) {
    const nx = -rz, nz = rx; // out = up x right
    const ox = cx - rx * hw - nx * hd, oz = cz - rz * hw - nz * hd, oy = cy - hh;
    const W = 2 * hw, H = 2 * hh, D = 2 * hd;
    this.quad(ox + nx * D, oy, oz + nz * D, rx * W, 0, rz * W, 0, H, 0, color); // front
    this.quad(ox + rx * W, oy, oz + rz * W, -rx * W, 0, -rz * W, 0, H, 0, color); // back
    this.quad(ox, oy, oz, nx * D, 0, nz * D, 0, H, 0, color); // left
    this.quad(ox + rx * W + nx * D, oy, oz + rz * W + nz * D, -nx * D, 0, -nz * D, 0, H, 0, color); // right
    this.quad(ox + nx * D, oy + H, oz + nz * D, rx * W, 0, rz * W, -nx * D, 0, -nz * D, color); // top
    this.quad(ox, oy, oz, rx * W, 0, rz * W, nx * D, 0, nz * D, color); // bottom
  }
  build(material) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    else g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false; // spans the whole map; the shader culls by distance
    return m;
  }
}

/** Discard fragments beyond FAR (with a short dithered fade) so distant signs cost no fill. */
function distanceCull(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCamDist;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCamDist = -mvPosition.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCamDist;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float sfFade = (${FAR.toFixed(1)} - vCamDist) / 40.0;
        if (sfFade < fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;`
      );
  };
  return material;
}

export function createStorefronts(world) {
  const shops = world.data.shops || [];
  if (!shops.length) return null;
  const terrain = world.terrain;

  const signs = shops.map((s) => {
    const k = KINDS[s.kind] || KINDS.shop;
    const h = nameHash(s.name);
    const text = signText(s.name);
    const board = pick(k.boards, h);
    const awning = k.awnings && !s.free && (h * 7.31) % 1 < k.awningChance ? pick(k.awnings, (h * 3.7) % 1) : null;
    return { shop: s, text, board, textColour: k.text, awning, key: `${text}|${board}` };
  });
  const { canvas, rects } = drawAtlas(signs);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const signMat = distanceCull(new THREE.MeshLambertMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide }));
  const partMat = distanceCull(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));

  const signB = new MeshBuilder(true);
  const partB = new MeshBuilder(false);
  const plate = new THREE.Color('#2b2b2e');
  const post = new THREE.Color('#3a3d42');
  const white = new THREE.Color('#f4f1ea');
  const stripe = new THREE.Color();
  const places = [];

  for (const sg of signs) {
    const s = sg.shop;
    places.push({ name: s.name, kind: s.kind, x: s.x, z: s.z });
    const uv = rects.get(sg.key);
    if (!uv) continue;
    const ny = s.yaw;
    const nx = Math.sin(ny), nz = Math.cos(ny); // out of the wall
    const rx = Math.cos(ny), rz = -Math.sin(ny); // reading direction (right) for a viewer facing the wall
    const gy = terrain.heightAt(s.x, s.z);
    // shrink a long name to the wall it hangs on (never below 60% size)
    const room = s.free ? Infinity : Math.max(0.6, (2 * s.wallRoom - 0.4) / (SIGN_H * uv.aspect));
    const sh = SIGN_H * Math.min(1, room);
    const w = sh * uv.aspect;
    if (s.free) {
      // post with a double-sided board on top
      const bottom = gy + 2.2;
      partB.box(s.x, gy + 1.5, s.z, rx, rz, 0.07, 1.5, 0.07, post);
      signB.quad(s.x - rx * w / 2 + nx * 0.06, bottom, s.z - rz * w / 2 + nz * 0.06, rx * w, 0, rz * w, 0, sh, 0, null, uv);
      signB.quad(s.x + rx * w / 2 - nx * 0.06, bottom, s.z + rz * w / 2 - nz * 0.06, -rx * w, 0, -rz * w, 0, sh, 0, null, uv);
      partB.box(s.x, bottom + sh / 2, s.z, rx, rz, w / 2 + 0.05, sh / 2 + 0.05, 0.05, plate);
      continue;
    }
    // fascia sign above the door: a bit under the eaves on low buildings, ~3 m up otherwise
    const bottom = gy + Math.min(Math.max(s.wallHeight - 1.3, 2.3), 3.1);
    const ox = s.x + nx * 0.1, oz = s.z + nz * 0.1;
    signB.quad(ox - rx * w / 2, bottom, oz - rz * w / 2, rx * w, 0, rz * w, 0, sh, 0, null, uv);
    partB.box(s.x + nx * 0.05, bottom + sh / 2, s.z + nz * 0.05, rx, rz, w / 2 + 0.06, sh / 2 + 0.06, 0.04, plate);
    if (sg.awning) {
      // striped awning sloping out from the wall under the sign, with a short valance at the front
      const aw = Math.min(Math.max(w + 0.8, 2.6), Math.max(w, 2 * s.wallRoom)), depth = 1.25, drop = 0.45;
      const top = bottom - 0.12;
      const n = Math.max(3, Math.round(aw / 0.55));
      const sw = aw / n;
      for (let i = 0; i < n; i++) {
        stripe.set(i % 2 ? sg.awning : white);
        const px = s.x - rx * (aw / 2 - i * sw), pz = s.z - rz * (aw / 2 - i * sw);
        partB.quad(px, top, pz, rx * sw, 0, rz * sw, nx * depth, -drop, nz * depth, stripe);
        partB.quad(px + nx * depth, top - drop - 0.26, pz + nz * depth, rx * sw, 0, rz * sw, 0, 0.26, 0, stripe);
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'storefronts';
  const signMesh = signB.build(signMat);
  const partMesh = partB.build(partMat);
  if (signMesh) group.add(signMesh);
  if (partMesh) group.add(partMesh);
  world.scene.add(group);

  return {
    places,
    group,
    update() {
      // signs glow after dark
      signMat.emissiveIntensity = (world.buildingUniforms?.uNight.value || 0) * NIGHT_GLOW;
    },
  };
}
