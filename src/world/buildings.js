import * as THREE from 'three';
import { hash2, makeRng, pointInRing } from '../core/math.js';
import { skyEnv } from './sky.js';
import { injectNightLight } from './nightlights.js';

// Extrudes every OSM footprint into walls + roof, merged into a few big chunk meshes.
// Facades are drawn procedurally in the fragment shader (window grid per wall, lit at night),
// so 1,600 buildings cost a handful of draw calls and no textures.

const CHUNK = 260;

// facade styles (must match the shader)
export const STYLE = { ROOF: 0, BRICK: 1, GLASS: 2, HOUSE: 3, DECK: 4, BLANK: 5, DORM: 6, STONE: 7 };

const PALETTE = {
  brick: ['#8a5444', '#925a48', '#7f4e40', '#98634f', '#86594a', '#8d5040'],
  brickLight: ['#bfa48c', '#b59a82', '#c7ae96'],
  glass: ['#7f97ab', '#8aa2b5', '#6f8a9f', '#93a8b8', '#7890a0'],
  concrete: ['#b9b6ae', '#c4c0b7', '#aeaba3', '#cfcabf'],
  house: ['#e6dccb', '#d9cdb8', '#c9d3d6', '#e3d2c0', '#b8c4b0', '#d6c7c7', '#ead9b9', '#c5b8a5', '#f0e8dc'],
  stone: ['#d8d0c0', '#cfc7b6'],
  roofFlat: ['#8d8c88', '#99978f', '#84837f', '#a19f97', '#7e7d7a'],
  roofHouse: ['#5a5350', '#6a5b52', '#4f4c4b', '#6e625a', '#58514a'],
  tan: ['#c4a983', '#bba07a', '#cdb491', '#b89c78'],
  metal: ['#c9cdd1', '#bcc2c8', '#d4d7da'],
  wood: ['#a9845d', '#9d7a54', '#b38d63'],
};

// baked facade material class (tools/build_campus.py) -> facade style + palette
const WALL_CLASS = {
  brick: [STYLE.BRICK, PALETTE.brick],
  tan: [STYLE.BRICK, PALETTE.tan],
  concrete: [STYLE.BRICK, PALETTE.concrete],
  glass: [STYLE.GLASS, PALETTE.glass],
  metal: [STYLE.GLASS, PALETTE.metal],
  stone: [STYLE.BRICK, PALETTE.stone],
  siding: [STYLE.BRICK, PALETTE.wood],
};

const CAMPUS_MODERN = /Klaus|Clough|Kendeda|Krone|Engineered Biosystems|Marcus Nanotechnology|CODA|Scheller|George Tower|Technology Square Research|Centergy|Student Center|Crosland|Price Gilbert|Ford Motor|Petit|Whitaker|Molecular|Carbon Neutral|Campus Recreation|McCamish|Zelnak|Dalney|High Performance Computing|Global Learning|Hotel/i;

function isOnCampus(b) {
  // main campus sits west of the Downtown Connector, between North Ave and 10th St
  return b.x < 560 && b.x > -1000 && b.z > -640 && b.z < 520;
}

function pick(list, seed) {
  return list[Math.floor(seed * list.length) % list.length];
}

export function classifyBuilding(b) {
  const seed = hash2(b.id & 0xffff, (b.id >> 16) & 0xffff);
  const k = b.kind;
  let style = STYLE.BRICK;
  let wall;
  let roof = pick(PALETTE.roofFlat, seed);
  const name = b.name || '';
  if (b.colour && /^#|^[a-z]+$/i.test(b.colour)) {
    wall = b.colour;
  }
  if (k === 'roof' || k === 'carport') {
    style = STYLE.BLANK;
    wall = wall || '#d7d4cc';
    roof = '#c9c6bd';
  } else if (k === 'parking' || k === 'garage' && b.area > 400 || /Parking|Deck$/i.test(name)) {
    style = STYLE.DECK;
    wall = wall || pick(PALETTE.concrete, seed);
    roof = '#77787b';
  } else if (['house', 'detached', 'semidetached_house', 'static_caravan'].includes(k) || (k === 'residential' && b.area < 420 && b.height < 10)) {
    style = STYLE.HOUSE;
    wall = wall || pick(PALETTE.house, seed);
    roof = pick(PALETTE.roofHouse, seed * 7.13 % 1);
  } else if (['garage', 'garages', 'shed', 'hut', 'kiosk', 'guardhouse', 'service', 'industrial'].includes(k)) {
    style = STYLE.BLANK;
    wall = wall || pick(PALETTE.concrete, seed);
  } else if (WALL_CLASS[b.wallMaterial]) {
    const [st, pal] = WALL_CLASS[b.wallMaterial];
    const residential = k === 'dormitory' || k === 'apartments' || k === 'residential';
    style = st === STYLE.BRICK && residential ? STYLE.DORM : st;
    wall = wall || pick(pal, seed);
  } else if (b.height > 42 || ['office', 'hotel'].includes(k) && b.height > 22) {
    style = STYLE.GLASS;
    wall = wall || pick(PALETTE.glass, seed);
  } else if (k === 'dormitory') {
    style = STYLE.DORM;
    wall = wall || pick(PALETTE.brick, seed);
  } else if (k === 'apartments' || k === 'residential') {
    style = STYLE.DORM;
    wall = wall || pick(seed < 0.5 ? PALETTE.brickLight : PALETTE.concrete, seed);
  } else if (k === 'church') {
    style = STYLE.STONE;
    wall = wall || pick(PALETTE.stone, seed);
  } else if (k === 'grandstand' || /Stadium|Stand/i.test(name)) {
    style = STYLE.BLANK;
    wall = wall || '#b5b0a6';
  } else if (isOnCampus(b)) {
    if (CAMPUS_MODERN.test(name)) {
      style = STYLE.GLASS;
      wall = wall || pick(['#8fa3b0', '#9aaab3', '#a8a39a', '#86a0ad'], seed);
    } else if (b.area < 90) {
      style = STYLE.BLANK;
      wall = wall || pick(PALETTE.concrete, seed);
    } else {
      style = STYLE.BRICK;
      wall = wall || pick(PALETTE.brick, seed);
    }
  } else if (['retail', 'commercial', 'supermarket'].includes(k)) {
    style = b.height > 16 ? STYLE.GLASS : STYLE.BRICK;
    wall = wall || pick(b.height > 16 ? PALETTE.glass : PALETTE.brickLight.concat(PALETTE.concrete), seed);
  } else {
    style = b.height > 26 ? STYLE.GLASS : b.area < 80 ? STYLE.BLANK : STYLE.BRICK;
    wall = wall || pick(b.height > 26 ? PALETTE.glass : PALETTE.brickLight.concat(PALETTE.brick, PALETTE.concrete), seed);
  }
  if (b.roofColour && /^#|^[a-z]+$/i.test(b.roofColour)) roof = b.roofColour;
  return { style, wall, roof, seed };
}

class ChunkBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.uv = [];
    this.wall = []; // (wallLength, style)
    this.idx = [];
    this.n = 0;
  }
  vert(x, y, z, nx, ny, nz, c, u, v, wl, style) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    this.wall.push(wl, style);
    return this.n++;
  }
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }
  build(material) {
    if (!this.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('aWall', new THREE.Float32BufferAttribute(this.wall, 2));
    geo.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

function signedArea(ring) {
  let a = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return a / 2;
}

const _c = new THREE.Color();
const _c2 = new THREE.Color();

function addWalls(cb, ring, yBot, yTop, vBase, color, style, flip, seedU) {
  const n = ring.length;
  const area = signedArea(ring);
  // outward normal is (ez,-ex) for positive area rings; holes are passed with flip=true
  const outward = area > 0 !== flip;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    const ex = bx - ax, ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 0.05) continue;
    let nx = ez / len, nz = -ex / len;
    if (!outward) { nx = -nx; nz = -nz; }
    // subtle per-wall shade variation gives some life before lighting
    const shade = 0.94 + 0.1 * hash2(Math.round(ax * 3 + seedU), Math.round(az * 3));
    _c2.copy(color).multiplyScalar(shade);
    const v0 = yBot - vBase, v1 = yTop - vBase;
    const a0 = cb.vert(ax, yBot, az, nx, 0, nz, _c2, 0, v0, len, style);
    const b0 = cb.vert(bx, yBot, bz, nx, 0, nz, _c2, len, v0, len, style);
    const b1 = cb.vert(bx, yTop, bz, nx, 0, nz, _c2, len, v1, len, style);
    const a1 = cb.vert(ax, yTop, az, nx, 0, nz, _c2, 0, v1, len, style);
    if (outward) {
      cb.tri(a0, b1, b0);
      cb.tri(a0, a1, b1);
    } else {
      cb.tri(a0, b0, b1);
      cb.tri(a0, b1, a1);
    }
  }
}

function triangulate(ring, holes) {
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
  const verts = contour.concat(...hs);
  return { tris, verts };
}

function addFlatCap(cb, ring, holes, y, color, up = true) {
  const { tris, verts } = triangulate(ring, holes);
  const base = cb.n;
  for (const v of verts) cb.vert(v.x, y, v.y, 0, up ? 1 : -1, 0, color, v.x, v.y, 0, STYLE.ROOF);
  for (const t of tris) {
    const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
    // orientation in x/z: positive cross => normal points -y in a right-handed frame
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const ccwUp = cross < 0;
    if (ccwUp === up) cb.tri(base + t[0], base + t[1], base + t[2]);
    else cb.tri(base + t[0], base + t[2], base + t[1]);
  }
}

function addPointedRoof(cb, ring, y, apexY, color, cx, cz, inset = 0) {
  // fan of sloped faces from the eaves toward a (possibly truncated) apex
  const n = ring.length;
  const area = signedArea(ring);
  const top = [];
  for (let i = 0; i < n; i += 2) top.push(cx + (ring[i] - cx) * inset, cz + (ring[i + 1] - cz) * inset);
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
    const tx0 = top[j], tz0 = top[j + 1], tx1 = top[i], tz1 = top[i + 1];
    const ex = bx - ax, ez = bz - az;
    const len = Math.hypot(ex, ez) || 1;
    let nx = ez / len, nz = -ex / len;
    if (area <= 0) { nx = -nx; nz = -nz; }
    const run = Math.hypot((ax + bx) / 2 - (tx0 + tx1) / 2, (az + bz) / 2 - (tz0 + tz1) / 2) || 1;
    const rise = apexY - y;
    const il = 1 / Math.hypot(run, rise);
    const NX = nx * rise * il, NY = run * il, NZ = nz * rise * il;
    const shade = 0.9 + 0.2 * (0.5 + 0.5 * nx);
    _c2.copy(color).multiplyScalar(shade);
    const a = cb.vert(ax, y, az, NX, NY, NZ, _c2, 0, 0, 0, STYLE.ROOF);
    const b = cb.vert(bx, y, bz, NX, NY, NZ, _c2, 0, 0, 0, STYLE.ROOF);
    const c = cb.vert(tx1, apexY, tz1, NX, NY, NZ, _c2, 0, 0, 0, STYLE.ROOF);
    const d = cb.vert(tx0, apexY, tz0, NX, NY, NZ, _c2, 0, 0, 0, STYLE.ROOF);
    if (area > 0) {
      cb.tri(a, c, b);
      cb.tri(a, d, c);
    } else {
      cb.tri(a, b, c);
      cb.tri(a, c, d);
    }
  }
  if (inset > 0.02) addFlatCap(cb, new Float32Array(top), [], apexY, color, true);
}

function addBox(cb, x, z, y0, y1, hx, hz, yaw, color) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const ring = new Float32Array([
    x + (-hx * c - -hz * s), z + (-hx * s + -hz * c),
    x + (hx * c - -hz * s), z + (hx * s + -hz * c),
    x + (hx * c - hz * s), z + (hx * s + hz * c),
    x + (-hx * c - hz * s), z + (-hx * s + hz * c),
  ]);
  addWalls(cb, ring, y0, y1, y0, color, STYLE.BLANK, false, 0);
  addFlatCap(cb, ring, [], y1, color, true);
}

/**
 * Build all building meshes.
 * @returns {{group: THREE.Group, material: THREE.Material, uniforms: {uNight:{value:number}}}}
 */
export function createBuildings(data) {
  const uniforms = { uNight: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uTime = uniforms.uTime;
    Object.assign(shader.uniforms, skyEnv);
    // chunk meshes keep an identity matrix, so object space is world space
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWall;\nvarying vec2 vWall;\nvarying vec2 vFuv;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;\nvFuv = uv;\nvWPos = position;\nvWNrm = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform float uTime;
        uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSunDirW; uniform vec3 uSunTint;
        varying vec2 vWall;
        varying vec2 vFuv;
        varying vec3 vWPos;
        varying vec3 vWNrm;
        float bHash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
        vec3 gLit = vec3(0.0);
        // sky seen in a mirror-like surface with normal n (sky gradient + sun glint)
        vec3 skyReflect(vec3 n, vec3 v) {
          vec3 r = reflect(-v, n);
          vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(r.y * 1.6, 0.0, 1.0));
          sky = mix(sky, uSkyHorizon * 0.35, clamp(-r.y * 3.0, 0.0, 1.0)); // the street below
          return sky + uSunTint * pow(max(dot(r, uSunDirW), 0.0), 250.0) * 3.0;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float style = floor(vWall.y + 0.5);
          vec3 nW = normalize(vWNrm);
          vec3 vW = normalize(cameraPosition - vWPos);
          if (vWall.x > 0.0) {
            // walls: grime / ambient occlusion at the foot, a touch lighter higher up
            diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(-0.3, 3.2, vFuv.y)) * (0.97 + 0.05 * smoothstep(8.0, 40.0, vFuv.y));
          } else if (nW.y > 0.5) {
            // roofs: weathered membrane patches + seams that fade with distance
            float px = length(fwidth(vWPos.xz));
            float patchN = bHash(floor(vWPos.xz * 0.12));
            float seam = 1.0 - smoothstep(0.0, 0.06 + px, abs(fract(vWPos.x * 0.25) - 0.5) - 0.46);
            diffuseColor.rgb *= (0.93 + 0.1 * patchN) * (1.0 - 0.06 * seam * (1.0 - smoothstep(0.1, 0.5, px)));
          }
          if (style > 0.5 && style != 5.0) {
            // bay (horizontal) and floor (vertical) size per style
            vec2 cell = vec2(3.4, 3.7); vec2 lo = vec2(0.2, 0.28); vec2 hi = vec2(0.8, 0.78);
            if (style == 2.0) { cell = vec2(1.9, 3.7); lo = vec2(0.06, 0.1); hi = vec2(0.94, 0.86); }
            else if (style == 3.0) { cell = vec2(3.1, 2.9); lo = vec2(0.3, 0.38); hi = vec2(0.7, 0.78); }
            else if (style == 4.0) { cell = vec2(60.0, 3.0); lo = vec2(-1.0, 0.42); hi = vec2(2.0, 0.86); }
            else if (style == 6.0) { cell = vec2(2.8, 3.15); lo = vec2(0.26, 0.3); hi = vec2(0.74, 0.76); }
            else if (style == 7.0) { cell = vec2(4.2, 6.0); lo = vec2(0.36, 0.2); hi = vec2(0.64, 0.8); }
            float bays = max(1.0, floor(vWall.x / cell.x));
            float margin = (vWall.x - bays * cell.x) * 0.5;
            float u = (vFuv.x - margin) / cell.x;
            float v = (vFuv.y - 0.25) / cell.y;
            vec2 id = vec2(floor(u), floor(v));
            vec2 f = vec2(fract(u), fract(v));
            float inWall = step(0.0, u) * step(u, bays) * step(0.0, v);
            if (style == 4.0) inWall = step(0.0, v);
            vec2 aa = fwidth(vec2(u, v)) * 1.2 + 0.001;
            float win = smoothstep(lo.x - aa.x, lo.x + aa.x, f.x) * smoothstep(hi.x + aa.x, hi.x - aa.x, f.x)
                      * smoothstep(lo.y - aa.y, lo.y + aa.y, f.y) * smoothstep(hi.y + aa.y, hi.y - aa.y, f.y) * inWall;
            // fade the pattern out when it gets sub-pixel (prevents shimmering far away)
            float lod = clamp(1.4 - max(aa.x, aa.y) * 2.2, 0.0, 1.0);
            win *= lod;
            float rnd = bHash(id + floor(vWPos.xz * 0.05));
            vec3 glass = style == 4.0 ? vec3(0.05, 0.05, 0.06) : mix(vec3(0.10, 0.15, 0.22), vec3(0.30, 0.42, 0.55), f.y * 0.6 + rnd * 0.3);
            // towers pick up more sky the higher you look
            glass = mix(glass, vec3(0.50, 0.66, 0.82), clamp((vWPos.y - 30.0) / 220.0, 0.0, 0.3) * (1.0 - uNight));
            if (style == 2.0) {
              // curtain wall: mostly glass, tinted by the building colour, with spandrel bands
              glass = mix(glass, diffuseColor.rgb * 0.75, 0.45);
              float spandrel = step(f.y, 0.2) * inWall;
              diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, glass, win);
              diffuseColor.rgb *= 1.0 - 0.12 * spandrel * lod;
              // thin mullions between panes
              float mul2 = (1.0 - smoothstep(0.0, aa.x * 1.5 + 0.01, min(f.x, 1.0 - f.x))) * inWall * lod;
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, mul2 * 0.6);
            } else {
              if (style == 1.0 || style == 6.0 || style == 3.0) {
                // light stone surround + sill
                vec2 fr = vec2(0.045, 0.05);
                float frame = smoothstep(lo.x - fr.x - aa.x, lo.x - fr.x + aa.x, f.x) * smoothstep(hi.x + fr.x + aa.x, hi.x + fr.x - aa.x, f.x)
                            * smoothstep(lo.y - fr.y * 1.6 - aa.y, lo.y - fr.y * 1.6 + aa.y, f.y) * smoothstep(hi.y + fr.y + aa.y, hi.y + fr.y - aa.y, f.y) * inWall * lod;
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.83, 0.76), frame * 0.85);
                // mullion cross
                float mull = (1.0 - smoothstep(0.0, 0.012 + aa.x, abs(f.x - 0.5))) + (1.0 - smoothstep(0.0, 0.012 + aa.y, abs(f.y - (lo.y + hi.y) * 0.5)));
                glass = mix(glass, vec3(0.86, 0.83, 0.76), clamp(mull, 0.0, 1.0) * 0.7 * lod);
              }
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
              // floor band / lintel shading
              diffuseColor.rgb *= 1.0 - 0.07 * step(0.93, f.y) * inWall * lod;
              // brick courses: faint horizontal banding up close
              if (style == 1.0 || style == 6.0) diffuseColor.rgb *= 0.965 + 0.035 * step(0.5, fract(vFuv.y / 0.6)) * lod;
            }
            // glass mirrors the sky, more at grazing angles
            float fres = pow(1.0 - max(dot(nW, vW), 0.0), 4.0);
            float mirror = style == 2.0 ? 0.16 + 0.7 * fres : 0.06 + 0.45 * fres;
            if (style != 4.0) gLit = skyReflect(nW, vW) * mirror * win * (1.0 - 0.7 * uNight);
            // lit rooms after dark: warm / neutral / cool tones, ceiling-lit gradient, the odd flickering TV
            float litChance = style == 2.0 ? 0.4 : style == 4.0 ? 0.0 : 0.3;
            float r2 = bHash(id * 1.37 + floor(vWPos.xz * 0.031) + 3.1);
            float lit = step(1.0 - litChance, r2);
            float tone = bHash(id * 2.71 + 9.3);
            vec3 room = tone < 0.5 ? vec3(1.0, 0.66, 0.34) : tone < 0.82 ? vec3(1.0, 0.84, 0.6) : vec3(0.7, 0.82, 1.0);
            float grad = 0.55 + 0.6 * smoothstep(lo.y, hi.y, f.y);
            float tv = step(0.93, tone) * (0.6 + 0.4 * sin(uTime * 9.0 + rnd * 40.0) * sin(uTime * 3.3 + r2 * 20.0));
            room = mix(room, vec3(0.45, 0.6, 1.0) * (0.7 + tv), step(0.93, tone));
            float blinds = mix(1.0, 0.75 + 0.25 * step(0.5, fract(f.y * 14.0)), step(0.7, fract(r2 * 7.3)) * lod);
            gLit += room * win * lit * uNight * grad * blinds * (0.45 + 0.75 * rnd);
          }
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += gLit;`
      );
    // street lamps light the lower few metres of facades (wall uv.y is height above the building's ground)
    injectNightLight(shader, 'vWPos + normalize(vWNrm) * 1.5', 'vWall.x > 0.0 ? 1.0 - smoothstep(0.5, 7.0, vFuv.y) : 0.0');
  };

  const chunks = new Map();
  const getChunk = (x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let cb = chunks.get(key);
    if (!cb) chunks.set(key, (cb = new ChunkBuilder()));
    return cb;
  };

  for (const b of data.buildings) {
    if (b.hidden) continue;
    const cls = classifyBuilding(b);
    b.style = cls.style;
    b.wallColor = cls.wall;
    const cb = getChunk(b.x, b.z);
    _c.set(cls.wall);
    // small deterministic tint so identical neighbours differ
    const tint = 0.93 + cls.seed * 0.14;
    _c.multiplyScalar(tint);
    const wallColor = _c.clone();
    const roofColor = new THREE.Color(cls.roof);
    const floating = b.bottom !== -Infinity;
    const yBot = floating ? b.bottom : b.groundMin - 1.5;
    const yTop = b.top;
    const vBase = floating ? b.bottom : b.groundMin;
    addWalls(cb, b.ring, yBot, yTop, vBase, wallColor, cls.style, false, b.id);
    for (const h of b.holes) addWalls(cb, h, yBot, yTop, vBase, wallColor, cls.style, true, b.id);
    if (floating) addFlatCap(cb, b.ring, b.holes, yBot, wallColor.clone().multiplyScalar(0.7), false);

    const rs = b.roofShape;
    const nVerts = b.ring.length / 2;
    if ((rs === 'pyramidal' || rs === 'cone' || rs === 'dome' || rs === 'onion') && !b.holes.length) {
      const rh = b.roofHeight || Math.min(b.radius * 0.7, 9);
      addPointedRoof(cb, b.ring, yTop, yTop + rh, roofColor, b.x, b.z, 0);
      b.roofApex = rh; // collision follows the slope (see Collision.roofRise)
      b.roofInset = 0;
    } else if (cls.style === STYLE.HOUSE && !b.holes.length && nVerts <= 12) {
      const rise = Math.min(2.6, 0.9 + Math.sqrt(b.area) * 0.11);
      addPointedRoof(cb, b.ring, yTop, yTop + rise, roofColor, b.x, b.z, 0.28);
      b.roofApex = rise;
      b.roofInset = 0.28;
    } else if ((rs === 'gabled' || rs === 'hipped') && !b.holes.length && nVerts <= 14) {
      addPointedRoof(cb, b.ring, yTop, yTop + (b.roofHeight || 3), roofColor, b.x, b.z, 0.3);
      b.roofApex = b.roofHeight || 3;
      b.roofInset = 0.3;
    } else {
      addFlatCap(cb, b.ring, b.holes, yTop, roofColor, true);
      // rooftop mechanical units: cheap detail that reads well from the air
      if (b.area > 420 && !floating && cls.style !== STYLE.DECK && b.kind !== 'roof') {
        const rng = makeRng(b.id & 0x7fffffff);
        const count = Math.min(5, 1 + Math.floor(b.area / 900));
        const unitColor = new THREE.Color('#a9aaa8');
        for (let i = 0; i < count; i++) {
          const px = b.minX + (b.maxX - b.minX) * (0.2 + 0.6 * rng());
          const pz = b.minZ + (b.maxZ - b.minZ) * (0.2 + 0.6 * rng());
          const hx = 1.2 + rng() * 2.6, hz = 1.0 + rng() * 2.2;
          let ok = true;
          for (const [ox, oz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz], [0, 0]]) {
            if (!pointInRing(px + ox * 1.5, pz + oz * 1.5, b.ring)) ok = false;
            for (const h of b.holes) if (pointInRing(px + ox * 1.5, pz + oz * 1.5, h)) ok = false;
          }
          if (ok) addBox(cb, px, pz, yTop, yTop + 1.2 + rng() * 1.6, hx, hz, 0, unitColor.clone().multiplyScalar(0.85 + rng() * 0.3));
        }
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'buildings';
  for (const cb of chunks.values()) {
    const mesh = cb.build(material);
    if (mesh) group.add(mesh);
  }
  return { group, material, uniforms };
}
