import * as THREE from 'three';
import { injectNightLight } from './nightlights.js';

// Streets, footpaths, crosswalks, bridges and rails as ribbons draped on the terrain.
// Lane markings / zebra stripes / steps are drawn in the fragment shader from per-vertex info.

const CHUNK = 420;
const TYPE = { MARKED: 0, PLAIN: 1, PATH: 2, STEPS: 3, ZEBRA: 4, CYCLE: 5, RAIL: 6, DECK: 7 };
const MARKED_KINDS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link']);

const COLORS = {
  asphalt: new THREE.Color('#3f4248'),
  asphaltMinor: new THREE.Color('#494c52'),
  service: new THREE.Color('#55585d'),
  motorway: new THREE.Color('#393b40'),
  path: new THREE.Color('#cfc8b8'),
  sidewalk: new THREE.Color('#c4c0b6'),
  steps: new THREE.Color('#b8b1a2'),
  cycle: new THREE.Color('#6f9a6b'),
  plaza: new THREE.Color('#c9c1ae'),
  rail: new THREE.Color('#6b6259'),
  concrete: new THREE.Color('#b4b1a9'),
  lawn: new THREE.Color('#7fae62'),
  barrier: new THREE.Color('#d2cfc6'),
};

class RibbonBuilder {
  constructor() {
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.info = [];
    this.idx = [];
    this.n = 0;
  }
  vert(x, y, z, c, u, v, hw, lanes, type, fade) {
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    this.info.push(hw, lanes, type, fade);
    return this.n++;
  }
  build(material) {
    if (!this.n) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const nor = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) nor[i * 3 + 1] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4));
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

function ribbon(rb, rs, heightFn, hw, color, type, lanes, fadeFn, uvScaleU = 1) {
  const p = rs.pts;
  const n = p.length / 2;
  if (n < 2) return;
  let prevL = -1, prevR = -1;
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
    const px = -tz * hw * mitre, pz = tx * hw * mitre; // left of travel direction
    const fade = fadeFn ? fadeFn(rs.cum[i]) : 1;
    const yl = heightFn(x + px, z + pz, x, z, rs.cum[i]);
    const yr = heightFn(x - px, z - pz, x, z, rs.cum[i]);
    const l = rb.vert(x + px, yl, z + pz, color, hw * uvScaleU, rs.cum[i], hw, lanes, type, fade);
    const r = rb.vert(x - px, yr, z - pz, color, -hw * uvScaleU, rs.cum[i], hw, lanes, type, fade);
    if (i > 0) {
      rb.idx.push(prevL, l, prevR, prevR, l, r);
    }
    prevL = l;
    prevR = r;
  }
}

function disc(rb, x, y, z, r, color) {
  const c = rb.vert(x, y, z, color, 0, 0, r, 1, TYPE.PLAIN, 1);
  const N = 14;
  let first = -1, prev = -1;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const v = rb.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, color, 0, 0, r, 1, TYPE.PLAIN, 1);
    if (i === 0) first = v;
    else rb.idx.push(c, v, prev);
    prev = v;
  }
  rb.idx.push(c, first, prev);
}

function createRoadMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInfo;\nvarying vec4 vInfo;\nvarying vec2 vRuv;\nvarying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvRuv = uv;\nvRW = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vInfo;
        varying vec2 vRuv;
        varying vec3 vRW;
        float rLine(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
        float rHash(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float rNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(rHash(i), rHash(i+vec2(1,0)), f.x), mix(rHash(i+vec2(0,1)), rHash(i+vec2(1,1)), f.x), f.y); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float type = floor(vInfo.z + 0.5);
          float hw = vInfo.x;
          float u = vRuv.x;
          float v = vRuv.y;
          float aa = fwidth(u) * 0.8 + 0.002;
          float lod = clamp(1.5 - fwidth(u) * 3.0, 0.0, 1.0);
          float px = length(fwidth(vRW.xz));
          float grain = (rNoise(vRW.xz * 3.1) - 0.5) * (1.0 - smoothstep(0.04, 0.3, px));
          if (type < 1.5) {
            // asphalt: tonal variation, darker repaired patches, aggregate grain, gutters at the kerb
            float broad = rNoise(vRW.xz * 0.11);
            float repair = smoothstep(0.7, 0.74, rNoise(vRW.xz * 0.045 + 7.0));
            diffuseColor.rgb *= (0.94 + 0.14 * broad + 0.16 * grain) * (1.0 - 0.1 * repair);
            diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(hw - 0.9, hw - 0.05, abs(u));
          } else if (type == 2.0) {
            diffuseColor.rgb *= 0.95 + 0.1 * rNoise(vRW.xz * 0.3) + 0.08 * grain;
          }
          if (type == 0.0) {
            float fade = vInfo.w * lod;
            float lanes = abs(vInfo.y);
            bool oneway = vInfo.y < 0.0;
            vec3 white = vec3(0.86);
            vec3 yellow = vec3(0.88, 0.69, 0.16);
            float m = rLine(abs(u) - (hw - 0.32), 0.07, aa);
            vec3 mc = white;
            float lw = 2.0 * hw / lanes;
            float x = (u + hw) / lw;
            float nb = floor(x + 0.5);
            float du = (x - nb) * lw;
            bool edge = nb < 0.5 || nb > lanes - 0.5;
            bool centre = !oneway && lanes > 1.5 && abs(nb - lanes * 0.5) < 0.25;
            if (centre) {
              float c2 = rLine(abs(du) - 0.14, 0.055, aa);
              if (c2 > m) { m = c2; mc = yellow; }
            } else if (!edge) {
              float dash = step(fract(v / 9.0), 0.36);
              m = max(m, rLine(du, 0.065, aa) * dash);
            }
            // tyre tracks polish the asphalt lighter a little; markings are slightly worn
            diffuseColor.rgb *= 0.97 + 0.06 * smoothstep(0.55, 0.95, abs(sin(x * 3.14159 * 2.0))) * lod;
            diffuseColor.rgb = mix(diffuseColor.rgb, mc, m * fade * (0.86 + 0.5 * grain));
          } else if (type == 3.0) {
            diffuseColor.rgb *= 0.82 + 0.18 * step(0.5, fract(v / 0.62));
          } else if (type == 4.0) {
            float bar = step(0.5, fract(v / 1.25)) * step(abs(u), hw - 0.15);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), bar * lod);
          } else if (type == 5.0) {
            float dash = step(fract(v / 4.0), 0.4);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), rLine(u, 0.05, aa) * dash * lod);
          } else if (type == 6.0) {
            float tie = step(fract(v / 0.75), 0.36) * step(abs(u), 1.25);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.24, 0.19), tie * lod);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.66), rLine(abs(u) - 0.72, 0.06, aa));
          } else if (type == 2.0) {
            // expansion joints on concrete walks
            diffuseColor.rgb *= 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.05, abs(fract(v / 1.8) - 0.5) - 0.47)) * lod;
          }
        }`
      );
    injectNightLight(shader, 'vRW');
  };
  return material;
}

/**
 * @returns {{group: THREE.Group, bridges: Array}} Also registers bridge decks with `collision`.
 */
export function createRoads(data, terrain, collision) {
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

  // junction degree per shared map node (ends count 1, interior points 2), ignoring service roads
  const degree = new Map();
  const nodeInfo = new Map(); // ni -> {x,z,y,hw,count}
  for (const r of data.roads) {
    if (r.kind === 'service' || r.kind === 'pedestrian') continue;
    const n = r.ni.length;
    for (let i = 0; i < n; i++) {
      const id = r.ni[i];
      if (id < 0) continue;
      degree.set(id, (degree.get(id) || 0) + (i === 0 || i === n - 1 ? 1 : 2));
    }
  }

  const LIFT_ROAD = 0.1;
  const LIFT_PATH = 0.06;
  const bridges = [];

  const deckY = (r, rs) => (d) => r.bridgeY[0] + (r.bridgeY[1] - r.bridgeY[0]) * (rs.total > 0 ? d / rs.total : 0);

  // ---- streets ------------------------------------------------------------
  for (const r of data.roads) {
    const rs = resample(r.pts, r.bridge ? 8 : 5);
    if (rs.pts.length < 4) continue;
    const hw = r.width / 2;
    const marked = MARKED_KINDS.has(r.kind);
    const isLink = r.kind.endsWith('_link');
    let color = COLORS.asphalt;
    let type = marked ? TYPE.MARKED : TYPE.PLAIN;
    if (r.kind === 'service') color = COLORS.service;
    else if (r.kind === 'residential' || r.kind === 'unclassified' || r.kind === 'living_street') color = COLORS.asphaltMinor;
    else if (r.kind === 'motorway' || r.kind === 'motorway_link') color = COLORS.motorway;
    else if (r.kind === 'pedestrian') {
      color = COLORS.plaza;
      type = TYPE.PATH;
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
    const fadeFn = marked
      ? (d) => {
          let m = 1;
          for (let j = 0; j < junctions.length; j++) {
            const dd = Math.abs(d - junctions[j]);
            const f = Math.min(1, Math.max(0, (dd - hw - 5) / 5));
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
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, heightFn, hw, color, type, lanes, fadeFn);

    // remember junction geometry for the patches
    for (let i = 0; i < r.ni.length; i++) {
      const id = r.ni[i];
      if (id < 0 || (degree.get(id) || 0) < 3) continue;
      const x = r.pts[i * 2], z = r.pts[i * 2 + 1];
      let info = nodeInfo.get(id);
      const k = rs.src.indexOf(i);
      const y = r.bridge && r.bridgeY ? deckY(r, rs)(k >= 0 ? rs.cum[k] : 0) + 0.02 : terrain.heightAt(x, z) + LIFT_ROAD;
      if (!info) nodeInfo.set(id, (info = { x, z, y, hw: 0, hw2: 0 }));
      if (r.kind !== 'service' && r.kind !== 'pedestrian') {
        if (hw > info.hw) {
          info.hw2 = info.hw;
          info.hw = hw;
        } else if (hw > info.hw2) info.hw2 = hw;
      }
      info.y = Math.max(info.y, y);
    }
  }
  // junction patches hide overlapping markings and fill the corners
  for (const info of nodeInfo.values()) {
    if (info.hw <= 0) continue;
    const r = Math.min(info.hw, Math.max(info.hw2 * 1.5, 3.2)) + 0.4;
    disc(getRb(info.x, info.z), info.x, info.y + 0.02, info.z, r, COLORS.asphalt);
  }

  // ---- bridge structures -------------------------------------------------------
  for (const br of bridges) {
    const { rs, deckHW, yOf, extra, road } = br;
    const p = rs.pts;
    const n = p.length / 2;
    const hw = road.width / 2;
    const side = /Fifth Street/i.test(road.name || '') ? COLORS.lawn : COLORS.sidewalk;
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
      }
      prev = cur;
    }
  }

  // ---- paths --------------------------------------------------------------
  for (const p of data.paths) {
    if (p.passage) continue;
    const rs = resample(p.pts, 4);
    if (rs.pts.length < 4) continue;
    const hw = p.width / 2;
    let color = COLORS.path;
    let type = TYPE.PATH;
    let lift = LIFT_PATH;
    if (p.kind === 'steps') {
      color = COLORS.steps;
      type = TYPE.STEPS;
    } else if (p.kind === 'cycleway') {
      color = COLORS.cycle;
      type = TYPE.CYCLE;
    } else if (p.sub === 'sidewalk') color = COLORS.sidewalk;
    else if (p.sub === 'crossing') {
      const m = p.markings;
      if (m && m !== 'no' && m !== 'unmarked') {
        type = TYPE.ZEBRA;
        color = COLORS.asphalt;
      } else {
        continue; // unmarked crossing: just road surface
      }
      lift = 0.15;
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
      heightFn = (x, z) => terrain.heightAt(x, z) + lift;
    }
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, heightFn, hw, color, type, 1, null);
  }

  // ---- rails ---------------------------------------------------------------
  for (const l of data.lines) {
    if (l.kind !== 'rail') continue;
    const rs = resample(l.pts, 6);
    if (rs.pts.length < 4) continue;
    ribbon(getRb(rs.pts[0], rs.pts[1]), rs, (x, z) => terrain.heightAt(x, z) + 0.08, 1.7, COLORS.rail, TYPE.RAIL, 1, null);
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
