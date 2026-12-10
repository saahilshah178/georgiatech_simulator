import * as THREE from 'three';
import { makeRng } from '../core/math.js';
import { skyEnv } from './sky.js';
import { injectNightLight } from './nightlights.js';
import { detailGlsl, detailTexture, detailUniforms, districtOf, districtParams, pathSurface, setLowQuality } from './surfaces.js';
import { planVegetation } from './vegetation.js';

// The ground draped over the terrain, and the flat map layers the minimap and big map reuse
// (drawMapLayers, unchanged for the maps).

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

// ---------------------------------------------------------------------------------------------
// The terrain's own ground. Two canvases are painted from the map:
//  - albedo: the colour of everything at a glance (lawn tones per district, mown stripes, planting
//    beds, sports surfaces, plazas, lots), which also carries the look from the air;
//  - class (half size): what material each spot is, R = grass, G = mulch / pine straw / leaf litter
//    (R + G = synthetic turf), B = brick pavers, black = hard ground told apart by its colour.
// The shader then lays world-space detail over each material (src/world/surfaces.js).

const SHADOWLESS = new Set(['dirt', 'grass', 'stadium']);
const BED = ['#5a3c2b', '#6b4630', '#7e5634']; // hardwood mulch .. pine straw
const LAWN_NAMES = /Tech Green|Field|Lawn|Bowl|Quad|Square|Commons|Park\b/i;

function ringPath(ctx, ring, toPx) {
  ctx.beginPath();
  for (let i = 0; i < ring.length; i += 2) {
    const [x, y] = toPx(ring[i], ring[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
function linePath(ctx, pts, toPx) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = toPx(pts[i], pts[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
}
function centroid(ring) {
  let x = 0, z = 0;
  const n = ring.length / 2;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    z += ring[i + 1];
  }
  return [x / n, z / n];
}
function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return Math.abs(a / 2);
}
const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
};

/** Paint the ground. cls = true paints the material-class map instead of colour. */
function paintGround(ctx, data, terrain, plan, toPx, scale, W, H, cls) {
  const rng = makeRng(99);
  const pick = (albedo, klass) => (cls ? klass : albedo);
  const GRASS = '#ff0000', MULCH = '#00ff00', TURF = '#ffff00', BRICK = '#0000ff', HARD = '#000000';
  const spanX = terrain.maxX - terrain.x0;

  // base: lawn and scrub west of the Connector, urban ground east of it
  const g = ctx.createLinearGradient(0, 0, W, 0);
  const split = (590 - terrain.x0) / spanX;
  g.addColorStop(0, pick('#849e62', GRASS));
  g.addColorStop(Math.max(0, split - 0.03), pick('#839e62', GRASS));
  g.addColorStop(Math.min(1, split + 0.02), pick('#aeaca3', HARD));
  g.addColorStop(1, pick('#b0aea6', HARD));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (!cls) {
    // the neighbourhoods are shaggier and yellower than the irrigated campus
    ctx.save();
    ctx.filter = `blur(${Math.round(25 * scale)}px)`;
    ctx.fillStyle = 'rgba(160,165,95,0.45)';
    const [hx0, hz0] = toPx(-1300, -1000), [hx1, hz1] = toPx(380, -650);
    ctx.fillRect(hx0, hz0, hx1 - hx0, hz1 - hz0);
    const [wx0, wz0] = toPx(-1300, -1000), [wx1, wz1] = toPx(-1000, 1000);
    ctx.fillRect(wx0, wz0, wx1 - wx0, wz1 - wz0);
    ctx.restore();
    // mottled lush / sun-bleached patches at several sizes so no two lawns look alike
    for (let i = 0; i < 5200; i++) {
      const x = rng() * W, y = rng() * H, r = (4 + rng() * rng() * 40) * scale;
      const k = rng();
      ctx.fillStyle = k < 0.4 ? 'rgba(255,250,200,0.06)' : k < 0.8 ? 'rgba(20,60,20,0.06)' : 'rgba(140,120,70,0.07)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.5 + rng() * 0.7), rng() * 3.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- lawns, fields, bare ground
  const lawnCol = new THREE.Color();
  for (const a of data.areas) {
    if (!SHADOWLESS.has(a.kind) || a.ring.length < 6) continue;
    const [cx, cz] = centroid(a.ring);
    const dp = districtParams(cx, cz);
    if (a.kind === 'dirt') {
      ctx.fillStyle = pick('#a58f6e', HARD);
    } else if (a.kind === 'stadium') {
      ctx.fillStyle = pick('#a2a596', HARD);
    } else {
      lawnCol.set(dp.lawn).multiplyScalar(0.94 + rng() * 0.12);
      ctx.fillStyle = pick(`#${lawnCol.getHexString()}`, GRASS);
    }
    ringPath(ctx, a.ring, toPx);
    ctx.fill();
    // mown stripes on the big, well-kept lawns
    if (!cls && a.kind === 'grass' && dp.lawnCare > 0.7 && (LAWN_NAMES.test(a.name || '') || ringArea(a.ring) > 3000)) {
      mowStripes(ctx, a.ring, toPx, 4.6, 0.07);
    }
  }

  // ---- planting beds: mulch along campus buildings, rings under lawn trees, forest floor, flowerbeds
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const ring of plan.beds) {
    const [cx, cz] = centroid(ring);
    ctx.strokeStyle = pick(BED[Math.floor(Math.abs(Math.sin(cx * 0.37 + cz * 0.11)) * 3) % 3], MULCH);
    ctx.lineWidth = 3.2 * scale;
    ringPath(ctx, ring, toPx);
    ctx.stroke();
  }
  for (const t of plan.trees) {
    if (!t.ring) continue;
    const [x, y] = toPx(t.x, t.z);
    ctx.fillStyle = pick(BED[t.species === 1 ? 2 : Math.floor(t.tint * 2)], MULCH);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, t.ring * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of data.areas) {
    if (a.ring.length < 6) continue;
    if (a.kind === 'wood') ctx.fillStyle = pick('#6c6440', MULCH);
    else if (a.kind === 'shrub') ctx.fillStyle = pick('#5b4030', MULCH);
    else if (a.kind === 'playground') ctx.fillStyle = pick('#9a7752', MULCH);
    else continue;
    ringPath(ctx, a.ring, toPx);
    ctx.fill();
  }

  // ---- hard areas and sports
  for (const a of data.areas) {
    if (a.ring.length < 6 || SHADOWLESS.has(a.kind) || a.kind === 'wood' || a.kind === 'shrub' || a.kind === 'playground') continue;
    const [cx, cz] = centroid(a.ring);
    const d = districtOf(cx, cz);
    const dp = districtParams(cx, cz);
    if (a.kind === 'plaza') {
      const brick = d === 'hill' || d === 'campus' || d === 'techsq' || d === 'east';
      ctx.fillStyle = pick(brick ? '#8a5547' : '#cbc6bb', brick ? BRICK : HARD);
      ringPath(ctx, a.ring, toPx);
      ctx.fill();
      if (brick) {
        // a concrete band around the brick field
        ctx.save();
        ringPath(ctx, a.ring, toPx);
        ctx.clip();
        ctx.strokeStyle = pick('#c6c0b3', HARD);
        ctx.lineWidth = 1.6 * scale;
        ctx.stroke();
        ctx.restore();
      }
    } else if (a.kind === 'parking') {
      const c = new THREE.Color('#34363a').lerp(new THREE.Color('#67686a'), a.surface === 'concrete' ? 1 : dp.age);
      if (a.surface === 'gravel') c.set('#9c907c');
      ctx.fillStyle = pick(`#${c.getHexString()}`, HARD);
      ringPath(ctx, a.ring, toPx);
      ctx.fill();
    } else if (a.kind === 'pitch') {
      drawPitchGround(ctx, a, toPx, scale, pick);
    } else if (a.kind === 'track') {
      drawTrack(ctx, a.ring, toPx, scale, pick);
    } else {
      const cols = AREA_COLORS[a.kind];
      if (!cols) continue;
      ctx.fillStyle = pick(cols[0], a.kind === 'bikepark' || a.kind === 'sand' || a.kind === 'water' ? HARD : HARD);
      ringPath(ctx, a.ring, toPx);
      ctx.fill();
    }
  }

  // ---- soft underlay below the street and path ribbons (what shows from far away)
  for (const p of data.paths.concat(data.doorWalks || [])) {
    if (p.bridge || p.passage) continue;
    const surf = pathSurface(p);
    if (surf === 'crossing') continue;
    const n = p.pts.length >> 1;
    const dp = districtParams(p.pts[(n >> 1) * 2], p.pts[(n >> 1) * 2 + 1]);
    ctx.strokeStyle = surf === 'brick' ? pick('#8a5547', BRICK)
      : surf === 'asphalt' ? pick('#55575b', HARD)
      : surf === 'gravel' || surf === 'dirt' ? pick('#a09276', HARD)
      : pick(dp.sidewalk, HARD);
    // kept inside the ribbon so the blur of the canvas does not halo onto the lawn
    ctx.lineWidth = Math.max(1, (p.width - 0.6) * scale);
    linePath(ctx, p.pts, toPx);
    ctx.stroke();
  }
  for (const r of data.roads) {
    if (r.bridge) continue;
    const dp = districtParams(r.pts[0], r.pts[1]);
    const c = new THREE.Color('#2c2e32').lerp(new THREE.Color('#5b5c5d'), dp.age);
    ctx.strokeStyle = pick(r.kind === 'pedestrian' ? '#8a5547' : `#${c.getHexString()}`, r.kind === 'pedestrian' ? BRICK : HARD);
    ctx.lineWidth = Math.max(1, (r.width - 0.4) * scale);
    linePath(ctx, r.pts, toPx);
    ctx.stroke();
  }

  // ---- buildings: soft contact shadow (ambient occlusion) around every footprint
  if (!cls) {
    ctx.save();
    ctx.shadowColor = 'rgba(20,24,30,0.55)';
    ctx.shadowBlur = 5 * scale;
    ctx.fillStyle = '#6c6a66';
    for (const b of data.buildings) {
      if (b.hidden || b.minHeight > 0) continue;
      ringPath(ctx, b.ring, toPx);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Alternating light / dark mowing stripes across a ring, along its longest edge. */
function mowStripes(ctx, ring, toPx, width, strength) {
  const ob = orientedBox(ring);
  const world = (u, v) => toPx(u * ob.ux - v * ob.uz, u * ob.uz + v * ob.ux);
  ctx.save();
  ringPath(ctx, ring, toPx);
  ctx.clip();
  let k = 0;
  for (let u = ob.minU; u < ob.maxU; u += width, k++) {
    ctx.fillStyle = k % 2 ? `rgba(255,255,215,${strength})` : `rgba(10,40,10,${strength})`;
    const p = [world(u, ob.minV), world(u + width, ob.minV), world(u + width, ob.maxV), world(u, ob.maxV)];
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Running track: rubber with 1.22 m lanes (stroked inward from the outline, inside a clip). */
function drawTrack(ctx, ring, toPx, scale, pick) {
  ctx.fillStyle = pick('#a9503a', '#000000');
  ringPath(ctx, ring, toPx);
  ctx.fill();
  if (pick(0, 1)) return;
  ctx.save();
  ringPath(ctx, ring, toPx);
  ctx.clip();
  ctx.lineJoin = 'round';
  const lw = Math.max(0.7, 0.05 * scale * 2);
  for (let k = 8; k >= 1; k--) {
    const d = k * 1.22 * scale * 2;
    ctx.strokeStyle = 'rgba(245,240,235,0.85)';
    ctx.lineWidth = d + lw;
    ringPath(ctx, ring, toPx);
    ctx.stroke();
    ctx.strokeStyle = '#a9503a';
    ctx.lineWidth = d - lw;
    ringPath(ctx, ring, toPx);
    ctx.stroke();
  }
  ctx.restore();
}

/** Sports pitches with their real surfaces and markings. */
function drawPitchGround(ctx, area, toPx, scale, pick) {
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
  const cls = pick(false, true);
  const sport = area.sport || '';
  const name = area.name || '';
  const turf = area.surface === 'artificial_turf' || area.surface === 'turf' || /Grant Field|Rose Bowl|Roe Stamps/i.test(name);
  const GRASS = turf ? '#ffff00' : '#ff0000';
  ctx.save();
  ringPath(ctx, ring, toPx);
  ctx.clip();
  ctx.lineWidth = Math.max(0.8, 0.12 * scale);
  ctx.strokeStyle = 'rgba(250,250,245,0.9)';
  if (sport.includes('tennis')) {
    ctx.fillStyle = pick('#2e6a5c', '#000000');
    quad(ob.minU, ob.minV, ob.maxU, ob.maxV);
    ctx.fill();
    // one court per 36 x 18 m bay
    const nu = Math.max(1, Math.floor(L / 34)), nv = Math.max(1, Math.floor(W / 17));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const cu = ob.minU + (L * (i + 0.5)) / nu, cv = ob.minV + (W * (j + 0.5)) / nv;
        const hl = Math.min(11.9, L / nu / 2 - 2), hwid = Math.min(5.5, W / nv / 2 - 1.5);
        ctx.fillStyle = pick('#3b6fa3', '#000000');
        quad(cu - hl - 1, cv - hwid - 1, cu + hl + 1, cv + hwid + 1);
        ctx.fill();
        if (cls) continue;
        quad(cu - hl, cv - hwid, cu + hl, cv + hwid);
        ctx.stroke();
        quad(cu - hl, cv - hwid * 0.75, cu + hl, cv + hwid * 0.75);
        ctx.stroke();
        line(cu - hl * 0.54, cv - hwid * 0.75, cu - hl * 0.54, cv + hwid * 0.75);
        line(cu + hl * 0.54, cv - hwid * 0.75, cu + hl * 0.54, cv + hwid * 0.75);
        line(cu - hl * 0.54, cv, cu + hl * 0.54, cv);
        ctx.strokeStyle = 'rgba(30,30,30,0.8)';
        line(cu, cv - hwid - 0.9, cu, cv + hwid + 0.9);
        ctx.strokeStyle = 'rgba(250,250,245,0.9)';
      }
    }
  } else if (sport.includes('beachvolleyball') || (sport.includes('volleyball') && area.surface === 'sand')) {
    ctx.fillStyle = pick('#d9c793', '#000000');
    quad(ob.minU, ob.minV, ob.maxU, ob.maxV);
    ctx.fill();
    if (!cls) {
      ctx.strokeStyle = 'rgba(40,70,160,0.9)';
      quad(ob.minU + 1.5, ob.minV + 1.5, ob.maxU - 1.5, ob.maxV - 1.5);
      ctx.stroke();
      line(ob.minU + L / 2, ob.minV + 1.5, ob.minU + L / 2, ob.maxV - 1.5);
    }
  } else if (sport.includes('basketball') || sport.includes('volleyball')) {
    ctx.fillStyle = pick(sport.includes('volleyball') ? '#c9b98c' : '#7d828a', '#000000');
    quad(ob.minU, ob.minV, ob.maxU, ob.maxV);
    ctx.fill();
    if (!cls) {
      quad(ob.minU + 1, ob.minV + 1, ob.maxU - 1, ob.maxV - 1);
      ctx.stroke();
      line(ob.minU + L / 2, ob.minV + 1, ob.minU + L / 2, ob.maxV - 1);
      for (const e of [ob.minU + 1, ob.maxU - 1]) {
        const [cx, cy] = world(e, ob.minV + W / 2);
        ctx.beginPath();
        ctx.arc(cx, cy, 6.7 * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (sport.includes('baseball') || sport.includes('softball')) {
    ctx.fillStyle = pick('#5f9c4a', GRASS);
    ringPath(ctx, ring, toPx);
    ctx.fill();
    if (!cls) mowStripes(ctx, ring, toPx, 5, 0.06);
    diamond(ctx, ring, toPx, scale, pick, sport.includes('softball') && !sport.includes('baseball'));
  } else if (L > 70 && W > 35) {
    // football / soccer: mowing stripes + lines
    ctx.fillStyle = pick(turf ? '#4f9a46' : '#5c9e4c', GRASS);
    ringPath(ctx, ring, toPx);
    ctx.fill();
    if (!cls) {
      const stripes = Math.round(L / 9);
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(0,30,0,0.08)' : 'rgba(255,255,220,0.06)';
        quad(ob.minU + (L * i) / stripes, ob.minV, ob.minU + (L * (i + 1)) / stripes, ob.maxV);
        ctx.fill();
      }
    }
    if (sport.includes('american_football') || /grant field|bobby dodd/i.test(name)) {
      const ez = L * 0.083; // 10 of 120 yards
      ctx.fillStyle = pick('#b3a369', GRASS);
      quad(ob.minU, ob.minV, ob.minU + ez, ob.maxV);
      ctx.fill();
      ctx.fillStyle = pick('#003057', GRASS);
      quad(ob.maxU - ez, ob.minV, ob.maxU, ob.maxV);
      ctx.fill();
      if (!cls) {
        for (let i = 0; i <= 20; i++) {
          const u = ob.minU + ez + ((L - 2 * ez) * i) / 20;
          line(u, ob.minV + W * 0.04, u, ob.maxV - W * 0.04);
        }
        // hash marks
        for (let i = 0; i <= 100; i++) {
          const u = ob.minU + ez + ((L - 2 * ez) * i) / 100;
          for (const v of [ob.minV + W * 0.38, ob.maxV - W * 0.38]) line(u, v - 0.3, u, v + 0.3);
        }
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
      }
    } else if (!cls) {
      quad(ob.minU + 1.5, ob.minV + 1.5, ob.maxU - 1.5, ob.maxV - 1.5);
      ctx.stroke();
      line(ob.minU + L / 2, ob.minV + 1.5, ob.minU + L / 2, ob.maxV - 1.5);
      const [cx, cy] = world(ob.minU + L / 2, ob.minV + W / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, 9.15 * scale, 0, Math.PI * 2);
      ctx.stroke();
      for (const [e, sg] of [[ob.minU + 1.5, 1], [ob.maxU - 1.5, -1]]) {
        quad(e, ob.minV + W / 2 - 20.15, e + sg * 16.5, ob.minV + W / 2 + 20.15);
        ctx.stroke();
        quad(e, ob.minV + W / 2 - 9.16, e + sg * 5.5, ob.minV + W / 2 + 9.16);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = pick('#62a050', GRASS);
    ringPath(ctx, ring, toPx);
    ctx.fill();
  }
  ctx.restore();
}

/** Baseball / softball infield: home plate at the square corner between the two longest edges. */
function diamond(ctx, ring, toPx, scale, pick, softball) {
  const n = ring.length / 2;
  let best = -1, bestS = 0, da = null, db = null;
  for (let i = 0; i < n; i++) {
    const px = ring[i * 2], pz = ring[i * 2 + 1];
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const ax = ring[a * 2] - px, az = ring[a * 2 + 1] - pz, bx = ring[b * 2] - px, bz = ring[b * 2 + 1] - pz;
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 20 || lb < 20) continue;
    const cos = (ax * bx + az * bz) / (la * lb);
    const s = Math.min(la, lb) * (1 - Math.abs(cos)) * (cos > 0.5 ? 0 : 1);
    if (s > bestS) {
      bestS = s;
      best = i;
      da = [ax / la, az / la];
      db = [bx / lb, bz / lb];
    }
  }
  if (best < 0) return;
  const hx = ring[best * 2], hz = ring[best * 2 + 1];
  let bx = da[0] + db[0], bz = da[1] + db[1];
  const bl = Math.hypot(bx, bz) || 1;
  bx /= bl;
  bz /= bl;
  const base = softball ? 18.3 : 27.4, mound = softball ? 13.1 : 18.4, skin = softball ? 18.3 : 29;
  const P = (along, side) => toPx(hx + bx * along - bz * side, hz + bz * along + bx * side);
  const clay = pick('#b06e48', '#000000');
  // infield skin: an arc around the mound, clipped to fair territory
  ctx.save();
  ctx.beginPath();
  const h = toPx(hx, hz);
  ctx.moveTo(h[0], h[1]);
  const fa = toPx(hx + da[0] * 200, hz + da[1] * 200), fb = toPx(hx + db[0] * 200, hz + db[1] * 200);
  ctx.lineTo(fa[0], fa[1]);
  ctx.lineTo(fb[0], fb[1]);
  ctx.closePath();
  ctx.clip();
  const m = P(mound, 0);
  ctx.fillStyle = clay;
  ctx.beginPath();
  ctx.arc(m[0], m[1], skin * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // grass inside the base paths
  const d = base / Math.SQRT2;
  const inset = 1.8;
  ctx.fillStyle = pick('#5f9c4a', softball ? '#000000' : '#ff0000');
  if (!softball) {
    const q = [P(inset * 1.4, 0), P(d, d - inset), P(2 * d - inset * 1.4, 0), P(d, -d + inset)];
    ctx.beginPath();
    ctx.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = clay;
  for (const [a, r] of [[mound, 2.74], [0, 4]]) {
    const c = P(a, 0);
    ctx.beginPath();
    ctx.arc(c[0], c[1], r * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pick(0, 1)) return;
  ctx.strokeStyle = 'rgba(250,250,245,0.9)';
  ctx.lineWidth = Math.max(0.8, 0.1 * scale);
  for (const dd of [da, db]) {
    ctx.beginPath();
    ctx.moveTo(h[0], h[1]);
    const e = toPx(hx + dd[0] * 120, hz + dd[1] * 120);
    ctx.lineTo(e[0], e[1]);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4f2ec';
  for (const c of [P(0, 0), P(d, d), P(2 * d, 0), P(d, -d)]) ctx.fillRect(c[0] - 0.3 * scale, c[1] - 0.3 * scale, 0.6 * scale, 0.6 * scale);
}

/**
 * Build the terrain material: painted ground + material classes + world-space procedural detail.
 * Returns { material, texture, canvas }.
 */
/**
 * Ground cut away inside walkable interiors (src/world/interiors), where the terrain would poke up
 * through the room's floor: per slot, uCutA = (centre x, z, long axis x, z), uCutB = (half length,
 * half width, floor y, on). The ground is not drawn inside a cut above the floor.
 */
export const groundCuts = {
  uCutA: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uCutB: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
};

export function createGroundMaterial(data, terrain, renderer, lowRes = false) {
  setLowQuality(lowRes);
  detailUniforms.uDetail.value = detailTexture(renderer, lowRes);
  const plan = planVegetation(data, terrain);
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
  paintGround(ctx, data, terrain, plan, toPx, scale, W, H, false);

  // material classes at half resolution
  const cW = W >> 1, cH = H >> 1, cScale = cW / spanX;
  const ccanvas = document.createElement('canvas');
  ccanvas.width = cW;
  ccanvas.height = cH;
  const cctx = ccanvas.getContext('2d');
  paintGround(cctx, data, terrain, plan, (x, z) => [(x - terrain.x0) * cScale, (z - terrain.z0) * cScale], cScale, cW, cH, true);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.flipY = true;
  const classTex = new THREE.CanvasTexture(ccanvas);
  classTex.generateMipmaps = true;
  classTex.minFilter = THREE.LinearMipmapLinearFilter;
  classTex.anisotropy = texture.anisotropy;
  classTex.flipY = true;

  const material = new THREE.MeshLambertMaterial({ map: texture });
  material.defines = lowRes ? { GROUND_LOW: '' } : {};
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyEnv, detailUniforms, groundCuts);
    shader.uniforms.uClassMap = { value: classTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPosG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPosG = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosG;
        uniform sampler2D uClassMap;
        uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSunDirW; uniform vec3 uSunTint;
        uniform vec4 uCutA[4]; uniform vec4 uCutB[4];
        ${detailGlsl()}
        vec3 gWater = vec3(0.0);`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        for (int i = 0; i < 4; i++) {
          vec4 ca = uCutA[i], cb = uCutB[i];
          if (cb.w < 0.5) continue;
          vec2 d = vWorldPosG.xz - ca.xy;
          if (abs(dot(d, ca.zw)) < cb.x && abs(dot(d, vec2(-ca.w, ca.z))) < cb.y && vWorldPosG.y > cb.z - 0.02) discard;
        }
        {
          vec2 wp = vWorldPosG.xz;
          dtlDx = dFdx(wp);
          dtlDy = dFdy(wp);
          // metres per pixel (geometric mean of the two screen axes, so grazing views keep their detail)
          float px = sqrt(length(dtlDx) * length(dtlDy)) * 1.4;
          vec3 c = diffuseColor.rgb;
          vec3 k = texture2D(uClassMap, vMapUv).rgb;
          float wG = k.r * (1.0 - k.g), wM = k.g * (1.0 - k.r), wT = k.r * k.g, wB = k.b * (1.0 - k.r);
          float wH = max(0.0, 1.0 - wG - wM - wT - wB);
          float n1 = 1.0 - smoothstep(0.012, 0.08, px);  // blade / grain scale
          float n2 = 1.0 - smoothstep(0.06, 0.5, px);    // clump scale
          vec3 V = normalize(cameraPosition - vWorldPosG);
          // macro variation shared by every material: no two spots alike; the painted mottle on the
          // albedo hides the tile from the air. Texture lookups are the cost here, so each one counts.
          float macro = dtl1(wp + vec2(91.0, 37.0), 97.0).b;
          vec3 outc = vec3(0.0);
          if (wG + wT > 0.01) {
            vec4 d1 = dtl1(wp, 1.6);
            float blade = mix(0.5, d1.g, n1);
            vec4 d2 = dtl1(wp + 17.0, 2.9);
            float clump = mix(0.5, d2.b, n2);
            vec3 lawn = c * mix(vec3(0.83, 1.0, 0.86), vec3(1.12, 1.03, 0.74), smoothstep(0.32, 0.72, macro));
            lawn *= mix(vec3(0.5, 0.6, 0.58), vec3(1.5, 1.4, 1.2), blade);
            lawn *= 0.78 + 0.44 * clump;
            #ifndef GROUND_LOW
              // clover and weeds: darker bluish patches
              float spot = dtl1(wp + 5.0, 4.3).b;
              lawn = mix(lawn, lawn * vec3(0.82, 0.92, 0.9), smoothstep(0.62, 0.72, spot) * 0.6);
            #endif
            // bare, trodden spots
            lawn = mix(lawn, c * vec3(1.25, 1.0, 0.72) * (0.85 + 0.3 * blade), smoothstep(0.78, 0.9, macro) * 0.5);
            // grass seen edge-on looks paler, greyer and a little blue (sky glancing off the blades)
            float gl = dot(lawn, vec3(0.3, 0.59, 0.11));
            lawn = mix(lawn, vec3(gl) * vec3(0.92, 1.04, 1.08) * 1.08, (1.0 - V.y) * 0.32);
            vec3 turf = c * (0.94 + 0.12 * mix(0.5, d1.r, n1)) * (0.97 + 0.06 * macro);
            outc += lawn * wG + turf * wT;
          }
          if (wM > 0.01) {
            // mulch and pine straw: long needles and chips
            vec4 m1 = dtl1(wp + 3.3, 1.1);
            float needles = mix(0.5, m1.g, n1);
            vec3 mulch = c * (0.62 + 0.8 * needles) * (0.85 + 0.3 * mix(0.5, m1.r, n1)) * (0.9 + 0.2 * macro);
            outc += mulch * wM;
          }
          if (wB > 0.01) {
            vec2 pv = pavers(vec2(wp.x, wp.y), vec2(0.2, 0.1), px * 0.6);
            vec3 b = brickTint(c, pv.x, smoothstep(0.02, 0.07, px)) * (0.92 + 0.16 * mix(0.5, dtl1(wp, 1.0).r, n1));
            b = mix(b, vec3(0.2, 0.18, 0.16), pv.y * 0.75) * (0.9 + 0.2 * macro);
            outc += b * wB;
          }
          if (wH > 0.01) {
            vec4 d3 = dtl1(wp, 1.3);
            float lum = dot(c, vec3(0.3, 0.59, 0.11));
            float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
            float sat = (mx - mn) / max(mx, 1e-3);
            vec3 hard = c * (0.86 + 0.28 * mix(0.5, d3.r, n1)) * (0.88 + 0.24 * dtl1(wp, 11.0).b);
            // light grey hardscape: poured slabs with tooled joints
            float slabby = smoothstep(0.25, 0.4, lum) * (1.0 - smoothstep(0.1, 0.2, sat));
            vec2 sj = abs(fract(wp / 1.5) - 0.5);
            float joint = 1.0 - smoothstep(0.48, 0.495, max(sj.x, sj.y));
            hard *= 1.0 - 0.3 * slabby * (1.0 - joint) * n2;
            hard *= 1.0 + 0.06 * slabby * (hashS(floor(wp / 1.5)) - 0.5);
            // dark asphalt (parking lots): cracks and pale aggregate
            float dark = 1.0 - smoothstep(0.06, 0.14, lum);
            if (dark * n2 > 0.0) {
              float crack = 1.0 - smoothstep(0.0, 0.04 + px * 0.4, dtl1(wp + 2.1, 8.0).a);
              hard = mix(hard, hard * 0.5, crack * dark * n2 * 0.8);
              hard += vec3(0.04) * smoothstep(0.75, 0.93, d3.r) * n1 * dark;
            }
            outc += hard * wH;
          }
          diffuseColor.rgb = outc;
          diffuseColor.rgb *= 1.0 - 0.38 * groundShade(vWorldPosG);
          // pools and fountains: deep blue that mirrors the sky (added as emission below)
          float water = smoothstep(0.52, 0.6, c.b) * step(c.r, 0.12) * wH;
          if (water > 0.0) {
            float ripple = dtl1(wp, 1.8).r - 0.5;
            float fres = 0.04 + 0.96 * pow(1.0 - clamp(V.y + ripple * 0.08, 0.0, 1.0), 5.0);
            vec3 refl = mix(uSkyHorizon, uSkyZenith, clamp(V.y * 1.5 + 0.2, 0.0, 1.0));
            vec3 h = normalize(V + uSunDirW);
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
