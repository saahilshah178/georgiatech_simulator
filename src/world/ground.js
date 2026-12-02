import * as THREE from 'three';
import { makeRng } from '../core/math.js';
import { skyEnv } from './sky.js';
import { injectNightLight } from './nightlights.js';

// Paints the ground (lawns, plazas, parking lots, sports fields, soft road/path base,
// building contact shadows) into one big canvas that is draped over the terrain.

const AREA_COLORS = {
  grass: ['#7fae62', '#86b468', '#79a85d'],
  wood: ['#5c8f4c'],
  shrub: ['#6d9c55'],
  sand: ['#d9cfa0'],
  parking: ['#5b5e64'],
  plaza: ['#cbc3b2', '#d2c9b6'],
  dirt: ['#a89373'],
  track: ['#b4553d'],
  pitch: ['#5fa650'],
  water: ['#4a9bd4'],
  playground: ['#c9a36a'],
  stadium: ['#9aa08e'],
  bikepark: ['#b9b3a6'],
};

export function drawMapLayers(ctx, data, toPx, scale, opts = {}) {
  const { roads = true, buildings = true, forMinimap = false } = opts;
  const rng = makeRng(7);
  const trace = (ring) => {
    ctx.beginPath();
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = toPx(ring[i], ring[i + 1]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  const strokeLine = (pts) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const [x, y] = toPx(pts[i], pts[i + 1]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  for (const a of data.areas) {
    if (a.ring.length < 6) continue;
    const cols = AREA_COLORS[a.kind];
    if (!cols) continue;
    ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
    trace(a.ring);
    ctx.fill();
    if (a.kind === 'parking' && !forMinimap) drawParkingStripes(ctx, a.ring, toPx, scale);
    if (a.kind === 'pitch') drawPitch(ctx, a, toPx, scale);
    if (a.kind === 'track') {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, 0.25 * scale);
      trace(a.ring);
      ctx.stroke();
    }
  }

  if (roads) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // paths first, then streets on top
    for (const p of data.paths) {
      if (p.bridge || p.passage) continue;
      ctx.strokeStyle = p.kind === 'steps' ? '#b3ab9b' : p.kind === 'cycleway' ? '#b9c2a5' : '#d3ccbb';
      ctx.lineWidth = Math.max(1, p.width * scale);
      strokeLine(p.pts);
    }
    for (const r of data.roads) {
      if (r.bridge) continue;
      ctx.strokeStyle = r.kind === 'pedestrian' ? '#c8c0ad' : r.kind === 'service' ? '#55585e' : '#45484e';
      ctx.lineWidth = Math.max(1, (r.width + 0.6) * scale);
      strokeLine(r.pts);
    }
    if (forMinimap) {
      for (const r of data.roads) {
        if (!r.bridge) continue;
        ctx.strokeStyle = '#5a5d64';
        ctx.lineWidth = Math.max(1, (r.width + 1) * scale);
        strokeLine(r.pts);
      }
    }
  }

  if (buildings) {
    if (!forMinimap) {
      // soft contact shadow / ambient occlusion around every footprint
      ctx.save();
      ctx.shadowColor = 'rgba(20,24,30,0.55)';
      ctx.shadowBlur = 5 * scale;
      ctx.fillStyle = '#6c6a66';
      for (const b of data.buildings) {
        if (b.hidden || b.minHeight > 0) continue;
        trace(b.ring);
        ctx.fill();
      }
      ctx.restore();
    } else {
      for (const b of data.buildings) {
        if (b.hidden) continue;
        ctx.fillStyle = b.name ? '#d9c9a3' : '#b9b5aa';
        trace(b.ring);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,40,40,0.5)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  }
}

function orientedBox(ring) {
  // longest edge defines the axis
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

function drawParkingStripes(ctx, ring, toPx, scale) {
  const ob = orientedBox(ring);
  if (ob.maxU - ob.minU < 12 || ob.maxV - ob.minV < 8) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < ring.length; i += 2) {
    const [x, y] = toPx(ring[i], ring[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(235,235,235,0.3)';
  ctx.lineWidth = Math.max(0.6, 0.2 * scale);
  const world = (u, v) => toPx(u * ob.ux - v * ob.uz, u * ob.uz + v * ob.ux);
  // rows of stalls every 18 m (two 5.2 m stalls + 7.6 m aisle)
  for (let v = ob.minV + 1.5; v < ob.maxV - 5; v += 17.5) {
    for (let u = ob.minU + 1; u < ob.maxU; u += 2.7) {
      ctx.beginPath();
      let [x0, y0] = world(u, v);
      let [x1, y1] = world(u, v + 10.2);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.beginPath();
    const [a0, b0] = world(ob.minU, v + 5.1);
    const [a1, b1] = world(ob.maxU, v + 5.1);
    ctx.moveTo(a0, b0);
    ctx.lineTo(a1, b1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPitch(ctx, area, toPx, scale) {
  const ring = area.ring;
  const ob = orientedBox(ring);
  const L = ob.maxU - ob.minU;
  const W = ob.maxV - ob.minV;
  const world = (u, v) => toPx(u * ob.ux - v * ob.uz, u * ob.uz + v * ob.ux);
  const quad = (u0, v0, u1, v1) => {
    ctx.beginPath();
    const p = [world(u0, v0), world(u1, v0), world(u1, v1), world(u0, v1)];
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
  };
  const line = (u0, v0, u1, v1) => {
    ctx.beginPath();
    const a = world(u0, v0), b = world(u1, v1);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  };
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < ring.length; i += 2) {
    const [x, y] = toPx(ring[i], ring[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  const sport = area.sport || '';
  ctx.lineWidth = Math.max(0.8, 0.22 * scale);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  if (sport.includes('tennis')) {
    ctx.fillStyle = '#3f7fb5';
    quad(ob.minU, ob.minV, ob.maxU, ob.maxV);
    ctx.fill();
    ctx.fillStyle = '#4a9a63';
    quad(ob.minU + L * 0.12, ob.minV + W * 0.12, ob.maxU - L * 0.12, ob.maxV - W * 0.12);
    ctx.fill();
    ctx.stroke();
    line(ob.minU + L / 2, ob.minV + W * 0.12, ob.minU + L / 2, ob.maxV - W * 0.12);
  } else if (sport.includes('basketball') || sport.includes('volleyball')) {
    ctx.fillStyle = sport.includes('volleyball') ? '#d8c58f' : '#8a8f98';
    quad(ob.minU, ob.minV, ob.maxU, ob.maxV);
    ctx.fill();
    quad(ob.minU + 1, ob.minV + 1, ob.maxU - 1, ob.maxV - 1);
    ctx.stroke();
    line(ob.minU + L / 2, ob.minV + 1, ob.minU + L / 2, ob.maxV - 1);
  } else if (sport.includes('baseball') || sport.includes('softball')) {
    // leave as grass; infield dirt arc near the first vertex is too fiddly to guess
  } else if (L > 70 && W > 35) {
    // football / soccer: mowing stripes + yard lines
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#5aa04b' : '#66ad56';
      quad(ob.minU + (L * i) / stripes, ob.minV, ob.minU + (L * (i + 1)) / stripes, ob.maxV);
      ctx.fill();
    }
    if (sport.includes('american_football') || /grant field|bobby dodd/i.test(area.name || '')) {
      const ez = L * 0.083; // 10 of 120 yards
      ctx.fillStyle = '#b3a369';
      quad(ob.minU, ob.minV, ob.minU + ez, ob.maxV);
      ctx.fill();
      ctx.fillStyle = '#003057';
      quad(ob.maxU - ez, ob.minV, ob.maxU, ob.maxV);
      ctx.fill();
      for (let i = 0; i <= 20; i++) {
        const u = ob.minU + ez + ((L - 2 * ez) * i) / 20;
        line(u, ob.minV + W * 0.04, u, ob.maxV - W * 0.04);
      }
      // midfield logo
      const [cx, cy] = world(ob.minU + L / 2, ob.minV + W / 2);
      ctx.fillStyle = '#b3a369';
      ctx.beginPath();
      ctx.arc(cx, cy, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(7 * scale)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GT', cx, cy + 0.4 * scale);
    } else {
      quad(ob.minU + 1.5, ob.minV + 1.5, ob.maxU - 1.5, ob.maxV - 1.5);
      ctx.stroke();
      line(ob.minU + L / 2, ob.minV + 1.5, ob.minU + L / 2, ob.maxV - 1.5);
      const [cx, cy] = world(ob.minU + L / 2, ob.minV + W / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, 9.15 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Build the terrain material: painted ground map + subtle procedural detail so it does not look flat.
 * Returns { material, texture, canvas }.
 */
export function createGroundMaterial(data, terrain, renderer, lowRes = false) {
  const spanX = terrain.maxX - terrain.x0;
  const spanZ = terrain.maxZ - terrain.z0;
  const maxTex = Math.min(renderer.capabilities.maxTextureSize, lowRes ? 2048 : 4096);
  const W = maxTex;
  const H = Math.round((W * spanZ) / spanX);
  const scale = W / spanX;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const toPx = (x, z) => [(x - terrain.x0) * scale, (z - terrain.z0) * scale];

  // base: residential green in the west, urban concrete east of the Connector
  const g = ctx.createLinearGradient(0, 0, W, 0);
  const split = (590 - terrain.x0) / spanX;
  g.addColorStop(0, '#97a784');
  g.addColorStop(Math.max(0, split - 0.03), '#98a685');
  g.addColorStop(Math.min(1, split + 0.02), '#aeaca3');
  g.addColorStop(1, '#b0aea6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // mottled patches so large lawns are not a single flat colour
  const rng = makeRng(99);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * W, y = rng() * H, r = (6 + rng() * 26) * scale;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,220,0.035)' : 'rgba(20,50,20,0.04)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rng() * 0.7), rng() * 3.14, 0, Math.PI * 2);
    ctx.fill();
  }
  drawMapLayers(ctx, data, toPx, scale);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.flipY = true;

  const material = new THREE.MeshLambertMaterial({ map: texture });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyEnv);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPosG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPosG = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosG;
        uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSunDirW; uniform vec3 uSunTint;
        float gHash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float gNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(gHash(i), gHash(i+vec2(1,0)), f.x), mix(gHash(i+vec2(0,1)), gHash(i+vec2(1,1)), f.x), f.y); }
        vec3 gWater = vec3(0.0);`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 wp = vWorldPosG.xz;
          float px = length(fwidth(wp)); // metres per pixel: fades detail that would shimmer
          vec3 c = diffuseColor.rgb;
          float grass = smoothstep(0.05, 0.14, c.g - max(c.r, c.b));
          float broad = gNoise(wp * 0.035);
          float fine = gNoise(wp * 2.3);
          // lawns: sun-bleached and lush patches, mowing stripes, blade grain up close
          vec3 dry = c * vec3(1.02, 0.98, 0.8);
          vec3 lush = c * vec3(0.78, 0.86, 0.82);
          vec3 lawn = mix(lush, dry, smoothstep(0.3, 0.75, broad));
          float stripe = smoothstep(-0.2, 0.2, sin(wp.x * 0.5236 + wp.y * 0.12));
          lawn *= 1.0 + (stripe - 0.5) * 0.14 * (1.0 - smoothstep(0.25, 0.9, px));
          lawn *= 0.93 + 0.14 * mix(0.5, fine, 1.0 - smoothstep(0.08, 0.4, px));
          // everything else: soft mottling + grain
          vec3 hard = c * (0.92 + 0.1 * broad + 0.08 * mix(0.5, fine, 1.0 - smoothstep(0.08, 0.4, px)));
          diffuseColor.rgb = mix(hard, lawn, grass);
          diffuseColor.rgb *= 1.0 - 0.38 * groundShade(vWorldPosG);
          // pools and fountains: deep blue that mirrors the sky (added as emission below)
          float water = smoothstep(0.52, 0.6, c.b) * step(c.r, 0.12);
          if (water > 0.0) {
            vec3 v = normalize(cameraPosition - vWorldPosG);
            float ripple = gNoise(wp * 1.7 + vec2(0.0, v.y)) - 0.5;
            float fres = 0.04 + 0.96 * pow(1.0 - clamp(v.y + ripple * 0.08, 0.0, 1.0), 5.0);
            vec3 refl = mix(uSkyHorizon, uSkyZenith, clamp(v.y * 1.5 + 0.2, 0.0, 1.0));
            vec3 h = normalize(v + uSunDirW);
            float glint = pow(max(h.y + ripple * 0.02, 0.0), 300.0) * 4.0;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.12, 0.2), water);
            gWater = (refl * (0.25 + 0.75 * fres) * 0.6 + uSunTint * glint) * water;
          }
        }`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gWater;');
    injectNightLight(shader, 'vWorldPosG');
  };
  return { material, texture, canvas };
}
