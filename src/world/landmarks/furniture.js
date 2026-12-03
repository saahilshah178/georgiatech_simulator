import * as THREE from 'three';
import { hash2, makeRng } from '../../core/math.js';
import { MeshBuilder } from './kit.js';
import stinger from '../../data/stinger.json';

// Street furniture: road + campus lamps (heads glow at night),
// benches, bike racks with parked bikes/scooters, trash cans, bus stops, flagpoles with waving
// flags, blue-light emergency phones, hydrants, and walls / hedges / fences from OSM lines.
// Static pieces merge into a few large spatial chunks (one solid + one glow mesh each), so the
// whole layer costs ~a dozen draw calls and nothing per frame except the flags.

const CHUNK = 500;
const DRAW_DIST = 480; // chunks farther than this from the camera are hidden (tiny + fogged anyway)
const ROAD_KINDS = { trunk: 38, primary: 38, secondary: 40, tertiary: 42, residential: 50 };
const CORE = { minX: -720, maxX: 520, minZ: -620, maxZ: 520 };
const POLE = '#3a3f44';
const inCore = (x, z) => x > CORE.minX && x < CORE.maxX && z > CORE.minZ && z < CORE.maxZ;

export function buildFurniture(ctx) {
  const { world, terrain, collision } = ctx;
  const data = world.data;
  const chunks = new Map();
  const chunk = (x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let c = chunks.get(key);
    if (!c) chunks.set(key, (c = { solid: new MeshBuilder(), glow: new MeshBuilder() }));
    return c;
  };
  const segs = segmentIndex(data);
  const taken = new Set(); // coarse dedupe so furniture does not pile up
  const claim = (x, z, cell) => {
    const k = `${cell}:${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    if (taken.has(k)) return false;
    taken.add(k);
    return true;
  };
  const free = (x, z) => !collision.buildingAt(x, z);

  /** Local placer: (u right, h up, w forward) relative to (x, y, z) with yaw. */
  const placer = (B, x, y, z, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const X = (u, w) => x + u * c + w * s;
    const Z = (u, w) => z - u * s + w * c;
    return {
      box: (u, h, w, sx, sy, sz, color, pitch = 0, roll = 0) => B.box(X(u, w), y + h, Z(u, w), sx, sy, sz, color, yaw, pitch, roll),
      prim: (kind, u, h, w, sx, sy, sz, color, pitch = 0, roll = 0) => B.prim(kind, X(u, w), y + h, Z(u, w), sx, sy, sz, color, yaw, pitch, roll),
      beam: (u0, h0, w0, u1, h1, w1, t, color) => B.beam(X(u0, w0), y + h0, Z(u0, w0), X(u1, w1), y + h1, Z(u1, w1), t, color),
    };
  };

  // where each lamp throws its light on the ground: x, groundY, z, radius (read by world/nightlights.js)
  const lampPools = [];

  // ── street lamps along roads ──
  let roadLamps = 0;
  for (const r of data.roads) {
    const spacing = ROAD_KINDS[r.kind];
    if (!spacing || /Fifth Street/i.test(r.name || '') && r.bridge) continue;
    let side = hash2(r.ni?.[0] ?? r.pts.length, 7) < 0.5 ? 1 : -1;
    walk(r.pts, spacing, 10, (x, z, dx, dz) => {
      const off = r.bridge ? r.width / 2 - 0.35 : r.width / 2 + 1.5;
      const px = x - dz * off * side, pz = z + dx * off * side;
      side = -side;
      if (!claim(px, pz, 14) || !free(px, pz)) return;
      const y = r.bridge ? collision.groundAt(px, pz, Infinity) : terrain.heightAt(px, pz);
      const yaw = Math.atan2(x - px, z - pz); // arm reaches over the road
      const c = chunk(px, pz);
      const P = placer(c.solid, px, y, pz, yaw);
      P.box(0, 4.2, 0, 0.18, 8.4, 0.18, POLE);
      P.box(0, 8.3, 1.1, 0.1, 0.1, 2.2, POLE);
      placer(c.glow, px, y, pz, yaw).box(0, 8.18, 2.0, 0.5, 0.16, 0.95, '#ffe2b0');
      collision.addCircle(px, pz, 0.14, y + 8.4, 'pole');
      lampPools.push(px + Math.sin(yaw) * 2, y, pz + Math.cos(yaw) * 2, 9);
      roadLamps++;
    });
  }

  // ── campus pedestrian lamps + blue-light phones along footpaths in the core ──
  let pedLamps = 0, phones = 0;
  // where each phone stands, for the blue-light calls (src/traffic/bluelight.js)
  const phoneSpots = [];
  const phone = (px, pz, yaw) => {
    const y = terrain.heightAt(px, pz);
    const c = chunk(px, pz);
    const P = placer(c.solid, px, y, pz, yaw);
    P.box(0, 1.35, 0, 0.26, 2.7, 0.26, '#1d2a3a');
    P.box(0, 1.9, 0, 0.28, 0.25, 0.28, '#f2f2ee');
    P.box(0, 1.35, 0.15, 0.2, 0.3, 0.08, '#EAAA00');
    c.glow.box(px, y + 2.86, pz, 0.24, 0.32, 0.24, '#3b7bff');
    collision.addCircle(px, pz, 0.15, y + 3, 'pole');
    phoneSpots.push({ x: px, y, z: pz, yaw });
    phones++;
  };
  // the phones the map knows about stand where they really are, facing the nearest walk
  for (const pr of data.entryProps || []) {
    if (pr.kind !== 'phone' || !free(pr.x, pr.z) || !claim(pr.x, pr.z, 60)) continue;
    const s = segs.nearest(pr.x, pr.z, 20);
    phone(pr.x, pr.z, s && s.d > 0.3 ? Math.atan2(s.px - pr.x, s.pz - pr.z) : 0);
  }
  for (const p of data.paths) {
    if (p.kind !== 'footway' && p.kind !== 'cycleway' && p.kind !== 'path') continue;
    if (p.sub === 'sidewalk' || p.sub === 'crossing' || p.bridge) continue;
    if (!inCore(p.pts[0], p.pts[1])) continue;
    let side = 1;
    walk(p.pts, 34, 6, (x, z, dx, dz, dist) => {
      const off = p.width / 2 + 0.7;
      const px = x - dz * off * side, pz = z + dx * off * side;
      side = -side;
      if (!claim(px, pz, 14) || !free(px, pz)) return;
      const y = terrain.heightAt(px, pz);
      const c = chunk(px, pz);
      if (dist % 150 < 34 && phones < 90 && claim(px, pz, 60)) {
        // blue-light emergency phone instead of a lamp here
        phone(px, pz, Math.atan2(-dx, -dz));
        return;
      }
      c.solid.box(px, y + 1.9, pz, 0.12, 3.8, 0.12, '#25282b');
      c.solid.box(px, y + 3.85, pz, 0.42, 0.1, 0.42, '#25282b');
      c.glow.box(px, y + 4.15, pz, 0.34, 0.52, 0.34, '#fff0cf');
      c.solid.prim('pyr', px, y + 4.52, pz, 0.48, 0.22, 0.48, '#25282b');
      lampPools.push(px, y, pz, 5.5);
      pedLamps++;
    });
  }

  // ── benches + trash cans ──
  const bench = (B, x, y, z, yaw) => {
    const P = placer(B, x, y, z, yaw);
    P.box(0, 0.45, 0, 1.8, 0.07, 0.46, '#8a6a46');
    P.box(0, 0.78, -0.24, 1.8, 0.36, 0.06, '#8a6a46', -0.12);
    for (const u of [-0.75, 0.75]) P.box(u, 0.22, -0.02, 0.07, 0.45, 0.5, '#2f3337');
  };
  const trash = (B, x, y, z) => {
    B.prim('cyl6', x, y + 0.45, z, 0.56, 0.9, 0.56, '#2d4a3a');
    B.prim('cyl6', x, y + 0.94, z, 0.6, 0.08, 0.6, '#1f2a24');
  };
  let benches = 0;
  for (const pr of data.props) {
    const y = terrain.heightAt(pr.x, pr.z);
    const c = chunk(pr.x, pr.z);
    if (pr.kind === 'bench') {
      const s = segs.nearest(pr.x, pr.z, 12);
      const yaw = s ? Math.atan2(s.px - pr.x, s.pz - pr.z) : hash2(pr.x | 0, pr.z | 0) * Math.PI * 2;
      bench(c.solid, pr.x, y, pr.z, yaw);
      if (benches++ % 2 === 0) trash(c.solid, pr.x + Math.cos(yaw) * 1.4, y, pr.z - Math.sin(yaw) * 1.4);
    } else if (pr.kind === 'waste_basket') {
      trash(c.solid, pr.x, y, pr.z);
    }
  }

  // ── bike racks with parked bikes and scooters ──
  const rng = makeRng(404);
  const BIKE = ['#1f4e8c', '#b02a2a', '#2b2b2b', '#e0e0e0', '#2f7a4a', '#EAAA00', '#6b3fa0'];
  const bike = (B, x, y, z, yaw, color) => {
    const P = placer(B, x, y, z, yaw);
    for (const w of [-0.52, 0.52]) P.prim('cyl6', 0, 0.34, w, 0.68, 0.04, 0.68, '#1a1a1a', 0, Math.PI / 2);
    P.beam(0, 0.34, -0.52, 0, 0.82, -0.12, 0.05, color);
    P.beam(0, 0.36, -0.05, 0, 0.82, -0.12, 0.05, color);
    P.beam(0, 0.36, -0.05, 0, 0.8, 0.38, 0.05, color);
    P.beam(0, 0.82, -0.12, 0, 0.8, 0.38, 0.05, color);
    P.beam(0, 0.8, 0.38, 0, 0.34, 0.52, 0.05, color);
    P.box(0, 0.9, -0.14, 0.12, 0.05, 0.24, '#1a1a1a');
    P.box(0, 0.98, 0.42, 0.52, 0.04, 0.04, '#1a1a1a');
  };
  const scooter = (B, x, y, z, yaw) => {
    const P = placer(B, x, y, z, yaw);
    P.box(0, 0.12, 0, 0.18, 0.06, 0.8, '#1d1d1d');
    for (const w of [-0.38, 0.38]) P.prim('cyl6', 0, 0.1, w, 0.2, 0.05, 0.2, '#111111', 0, Math.PI / 2);
    P.beam(0, 0.12, 0.38, 0, 1.05, 0.32, 0.05, '#7ccf3a');
    P.box(0, 1.05, 0.32, 0.46, 0.04, 0.04, '#1d1d1d');
  };
  let bikes = 0;
  for (const pr of data.props) {
    if (pr.kind !== 'bicycle_parking' && pr.kind !== 'bicycle_rental') continue;
    const y = terrain.heightAt(pr.x, pr.z);
    const c = chunk(pr.x, pr.z);
    const s = segs.nearest(pr.x, pr.z, 15);
    const yaw = s ? Math.atan2(s.dx, s.dz) : 0; // rack runs along the path
    const P = placer(c.solid, pr.x, y, pr.z, yaw);
    for (const w of [-0.6, 0.6]) {
      P.beam(-0.3, 0, w, -0.3, 0.8, w, 0.05, '#8d9399');
      P.beam(0.3, 0, w, 0.3, 0.8, w, 0.05, '#8d9399');
      P.beam(-0.3, 0.8, w, 0.3, 0.8, w, 0.05, '#8d9399');
    }
    const n = pr.kind === 'bicycle_rental' ? 2 : Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const w = -0.6 + i * 1.2 + 0.22;
      const bx = pr.x + Math.sin(yaw) * w, bz = pr.z + Math.cos(yaw) * w;
      if (pr.kind === 'bicycle_rental' || rng() < 0.2) scooter(c.solid, bx, y, bz, yaw + Math.PI / 2);
      else bike(c.solid, bx, y, bz, yaw + Math.PI / 2, BIKE[(rng() * BIKE.length) | 0]);
      bikes++;
    }
  }

  // ── bus stops ── (mapped stops that are not Stinger stops; those get their own shelters from traffic/buses.js)
  const stingerStops = stinger.routes.flatMap((r) => r.stops);
  for (const st of data.busStops) {
    if (stingerStops.some((o) => Math.hypot(o.x - st.x, o.z - st.z) < 30)) continue;
    const s = segs.nearest(st.x, st.z, 25, (w) => w.isRoad);
    if (!s) continue;
    // stand back from the kerb, facing the road
    const ax = st.x - s.px, az = st.z - s.pz;
    const al = Math.hypot(ax, az) || 1;
    const half = (s.way.width || 8) / 2;
    const off = Math.max(0, half + 2.2 - al);
    const x = st.x + (ax / al) * off, z = st.z + (az / al) * off;
    if (!free(x, z)) continue;
    const y = terrain.heightAt(x, z);
    const yaw = Math.atan2(-ax, -az);
    const c = chunk(x, z);
    const P = placer(c.solid, x, y, z, yaw);
    if (['trunk', 'primary', 'secondary', 'tertiary'].includes(s.way.kind)) {
      for (const u of [-1.6, 1.6]) P.box(u, 1.2, -0.7, 0.08, 2.4, 0.08, '#2f3337');
      P.box(0, 1.25, -0.72, 3.2, 1.9, 0.04, '#a9c2cf');
      P.box(0, 2.45, -0.2, 3.6, 0.1, 1.5, '#2f3337');
      P.box(0, 0.45, -0.45, 2.4, 0.06, 0.4, '#8d9399');
      trash(c.solid, x + Math.cos(yaw) * 2.3, y, z - Math.sin(yaw) * 2.3);
    }
    P.box(-2.3, 1.4, 0.4, 0.07, 2.8, 0.07, '#8d9399');
    P.box(-2.3, 2.6, 0.4, 0.6, 0.5, 0.04, '#003057');
    placer(c.glow, x, y, z, yaw).box(-2.3, 2.6, 0.43, 0.42, 0.14, 0.02, '#EAAA00');
  }

  // ── hydrants on street edges ──
  let hydrants = 0;
  for (const r of data.roads) {
    if (!['residential', 'tertiary', 'secondary'].includes(r.kind) || r.bridge) continue;
    walk(r.pts, 190, 25, (x, z, dx, dz) => {
      const off = r.width / 2 + 0.8;
      const px = x + dz * off, pz = z - dx * off;
      if (!claim(px, pz, 25) || !free(px, pz)) return;
      const y = terrain.heightAt(px, pz);
      const B = chunk(px, pz).solid;
      B.prim('cyl6', px, y + 0.3, pz, 0.3, 0.6, 0.3, '#b8322a');
      B.box(px, y + 0.42, pz, 0.46, 0.1, 0.1, '#b8322a', Math.atan2(dx, dz));
      hydrants++;
    });
  }

  // ── walls, hedges and fences ──
  const fence = new MeshBuilder();
  for (const l of data.lines) {
    if (l.bridge || !['wall', 'hedge', 'fence'].includes(l.kind)) continue;
    const pts = l.pts;
    let len = 0;
    for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    if (len < 6) continue;
    const H = Math.min(4, l.height || (l.kind === 'wall' ? 1.1 : l.kind === 'hedge' ? 1.3 : 1.8));
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2], az = pts[i - 1], bx = pts[i], bz = pts[i + 1];
      const sl = Math.hypot(bx - ax, bz - az);
      if (sl < 0.2) continue;
      const n = Math.ceil(sl / 6);
      const yaw = Math.atan2(bx - ax, bz - az);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const y = terrain.heightAt(x, z);
        const piece = sl / n + 0.05;
        const B = chunk(x, z).solid;
        if (l.kind === 'wall') B.boxUp(x, y - 0.4, z, 0.35, H + 0.4, piece, '#94574a', yaw);
        else if (l.kind === 'hedge') B.boxUp(x, y - 0.3, z, 0.9, H + 0.3, piece, '#3f6b32', yaw);
        else {
          fence.boxUp(x, y - 0.2, z, 0.04, H + 0.2, piece, '#2a2d30', yaw);
          B.box(x, y + H, z, 0.06, 0.06, piece, '#3a3d40', yaw);
          const [qx, qz] = [ax + (bx - ax) * (k / n), az + (bz - az) * (k / n)];
          B.boxUp(qx, terrain.heightAt(qx, qz) - 0.2, qz, 0.08, H + 0.2, 0.08, '#3a3d40');
        }
      }
    }
  }

  const group = ctx.group;
  const chunkMeshes = [];
  for (const [key, c] of chunks) {
    const [cx, cz] = key.split(',').map((v) => (Number(v) + 0.5) * CHUNK);
    const meshes = [];
    const s = c.solid.build(ctx.mats.solid);
    if (s) {
      s.name = 'furniture';
      meshes.push(s);
    }
    const g = c.glow.build(ctx.mats.glow);
    if (g) {
      g.name = 'furniture:glow';
      meshes.push(g);
    }
    for (const m of meshes) group.add(m);
    chunkMeshes.push({ cx, cz, meshes });
  }
  const fenceMesh = fence.build(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }));
  if (fenceMesh) {
    fenceMesh.name = 'fences';
    group.add(fenceMesh);
  }

  const flags = buildFlags(ctx);
  let cullT = 0;
  ctx.onUpdate((dt, t) => {
    flags.update(t);
    cullT -= dt;
    if (cullT > 0) return;
    cullT = 0.4;
    const cam = world.camera.position;
    const reach = DRAW_DIST + CHUNK * 0.5;
    for (const c of chunkMeshes) {
      const vis = Math.abs(cam.x - c.cx) < reach && Math.abs(cam.z - c.cz) < reach && Math.hypot(cam.x - c.cx, cam.z - c.cz) < reach * 1.2;
      for (const m of c.meshes) m.visible = vis;
    }
  });
  return { furniture: { roadLamps, pedLamps, phones, benches, bikes, hydrants }, lampPools: new Float32Array(lampPools), phones: phoneSpots };
}

/** Walk a polyline, calling fn(x, z, dirX, dirZ, distance) every `spacing` metres after `start`. */
function walk(pts, spacing, start, fn) {
  let next = start;
  let dist = 0;
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2], az = pts[i - 1], bx = pts[i], bz = pts[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-3) continue;
    const dx = (bx - ax) / l, dz = (bz - az) / l;
    while (next <= dist + l) {
      const t = next - dist;
      fn(ax + dx * t, az + dz * t, dx, dz, next);
      next += spacing;
    }
    dist += l;
  }
}

/** Grid of road + path segments for "nearest way" queries (orientation of props). */
function segmentIndex(data) {
  const CELL = 30;
  const cells = new Map();
  const add = (way, isRoad) => {
    way.isRoad = isRoad;
    const p = way.pts;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1];
      const c0 = Math.floor(Math.min(ax, bx) / CELL), c1 = Math.floor(Math.max(ax, bx) / CELL);
      const r0 = Math.floor(Math.min(az, bz) / CELL), r1 = Math.floor(Math.max(az, bz) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const k = `${c},${r}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push([ax, az, bx, bz, way]);
        }
      }
    }
  };
  for (const r of data.roads) if (r.kind !== 'service' || r.width > 5) add(r, true);
  for (const p of data.paths) add(p, false);
  return {
    nearest(x, z, maxD, filter = null) {
      let best = null, bd = maxD * maxD;
      const c0 = Math.floor((x - maxD) / CELL), c1 = Math.floor((x + maxD) / CELL);
      const r0 = Math.floor((z - maxD) / CELL), r1 = Math.floor((z + maxD) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const list = cells.get(`${c},${r}`);
          if (!list) continue;
          for (const [ax, az, bx, bz, way] of list) {
            if (filter && !filter(way)) continue;
            const ex = bx - ax, ez = bz - az;
            const l2 = ex * ex + ez * ez || 1e-9;
            let t = ((x - ax) * ex + (z - az) * ez) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = ax + ex * t, pz = az + ez * t;
            const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
            if (d2 < bd) {
              bd = d2;
              const l = Math.sqrt(l2);
              best = { px, pz, dx: ex / l, dz: ez / l, d: Math.sqrt(d2), way };
            }
          }
        }
      }
      return best;
    },
  };
}

function drawFlag(kind) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 120;
  const g = c.getContext('2d');
  if (kind === 'us') {
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#b22234';
      g.fillRect(0, (i * 120) / 13, 192, 120 / 13 + 1);
    }
    g.fillStyle = '#3c3b6e';
    g.fillRect(0, 0, 80, 65);
    g.fillStyle = '#ffffff';
    for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) g.fillRect(5 + k * 13 + (r % 2) * 6.5, 4 + r * 6.8, 2.6, 2.6);
  } else {
    g.fillStyle = '#003057';
    g.fillRect(0, 0, 192, 120);
    g.fillStyle = '#B3A369';
    g.fillRect(0, 100, 192, 20);
    g.font = '900 72px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#EAAA00';
    g.fillText('GT', 96, 54);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flagpoles from OSM with gently waving cloth (vertex animation, only when near). */
function buildFlags(ctx) {
  const { world, terrain } = ctx;
  const poles = world.data.props.filter((p) => p.kind === 'flagpole');
  const flags = [];
  const site = ctx.site('flagpoles', { shadow: false });
  poles.forEach((p, i) => {
    const y = terrain.heightAt(p.x, p.z);
    const H = 11;
    site.solid.cyl(p.x, y, p.z, 0.07, H, '#e8e8e4', 'cyl6');
    site.solid.prim('sphere', p.x, y + H + 0.1, p.z, 0.22, 0.22, 0.22, '#c9a64a');
    site.solid.cyl(p.x, y - 0.2, p.z, 0.5, 0.45, '#b9b3a7', 'cyl6');
    world.collision.addCircle(p.x, p.z, 0.1, y + H, 'pole');
    const geo = new THREE.PlaneGeometry(2.4, 1.5, 10, 4);
    geo.translate(1.2, 0, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: drawFlag(i % 2 ? 'gt' : 'us'), side: THREE.DoubleSide }));
    mesh.position.set(p.x + 0.07, y + H - 0.85, p.z);
    mesh.rotation.y = 0.4 + i;
    mesh.name = 'flag';
    ctx.group.add(mesh);
    const base = Float32Array.from(geo.attributes.position.array);
    flags.push({ mesh, base, phase: i * 1.7 });
  });
  return {
    update(t) {
      const pp = world.player.pos;
      for (const f of flags) {
        const near = Math.abs(f.mesh.position.x - pp.x) + Math.abs(f.mesh.position.z - pp.z) < 220;
        if (!near) continue;
        const pos = f.mesh.geometry.attributes.position;
        const a = pos.array, b = f.base;
        for (let i = 0; i < a.length; i += 3) {
          const u = b[i] / 2.4;
          a[i + 2] = Math.sin(b[i] * 2.6 - t * 5 + f.phase) * 0.16 * u;
          a[i + 1] = b[i + 1] - u * u * 0.08;
        }
        pos.needsUpdate = true;
      }
    },
  };
}
