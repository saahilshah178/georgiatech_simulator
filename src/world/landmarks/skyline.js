import { makeRng } from '../../core/math.js';
import { MeshBuilder } from './kit.js';

// Distant skyline beyond the map edge so the horizon is not empty: Downtown to the south
// (Westin Peachtree Plaza's cylinder, Truist Plaza, 191 Peachtree, Georgia-Pacific),
// Midtown's northern towers (One Atlantic Center's copper pyramid, Promenade, 1180 Peachtree),
// Atlantic Station, the Mercedes-Benz Stadium roof, plus low filler blocks all around.
// One merged mesh + one night-only window-dot mesh, no collision.

const GLASS = ['#7d8e9c', '#8a97a1', '#6f8192', '#9aa4ab', '#a8a39a', '#b5ad9f', '#74828d'];

export function buildSkyline(ctx) {
  const { world } = ctx;
  const { lat0, lon0, mx, mz } = world.meta;
  const ll = (lat, lon) => [(lon - lon0) * mx, -(lat - lat0) * mz];
  const b = world.bounds;
  const S = new MeshBuilder();
  const W = new MeshBuilder();
  const rng = makeRng(1888);
  const outside = (x, z, m = 120) => x < b.minX - m || x > b.maxX + m || z < b.minZ - m || z > b.maxZ + m;

  const dots = (x, z, hx, hz, y0, y1, yaw = 0) => {
    // sparse lit windows (single quads) on all four faces of taller towers
    if (y1 - y0 < 40) return;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [fx, fz, len] of [[0, 1, hx], [0, -1, hx], [1, 0, hz], [-1, 0, hz]]) {
      const nx = fx * c + fz * s, nz = -fx * s + fz * c;
      const rx = nz, rz = -nx;
      const d = fx ? hx : hz;
      for (let y = y0 + 8; y < y1 - 4; y += 9) {
        for (let u = -len + 4; u < len - 4; u += 8) {
          if (rng() > 0.28) continue;
          const px = x + nx * (d + 0.3) + rx * u, pz = z + nz * (d + 0.3) + rz * u;
          const hw = 2.2, hh = 1.3;
          W.quad(
            [px - rx * hw, y - hh, pz - rz * hw],
            [px + rx * hw, y - hh, pz + rz * hw],
            [px + rx * hw, y + hh, pz + rz * hw],
            [px - rx * hw, y + hh, pz - rz * hw],
            rng() < 0.8 ? '#ffd9a0' : '#bcd6ff',
          );
        }
      }
    }
  };
  const tower = (x, z, w, d, h, color, yaw = 0, g = 0) => {
    S.boxUp(x, g - 60, z, w, h + 60, d, color, yaw);
    dots(x, z, w / 2, d / 2, g, g + h, yaw);
  };
  const ground = (x, z) => (outside(x, z, 0) ? edgeMin : world.terrain.heightAt(x, z)) - 1.5;

  // ── far ground: a flat apron around the terrain so distant towers do not float ──
  let edgeMin = Infinity;
  for (let t = 0; t <= 1; t += 0.02) {
    for (const [x, z] of [[b.minX + (b.maxX - b.minX) * t, b.minZ], [b.minX + (b.maxX - b.minX) * t, b.maxZ], [b.minX, b.minZ + (b.maxZ - b.minZ) * t], [b.maxX, b.minZ + (b.maxZ - b.minZ) * t]]) {
      edgeMin = Math.min(edgeMin, world.terrain.heightAt(x, z));
    }
  }
  const ay = edgeMin - 1.5, R = 3200, inset = 40;
  const x0 = b.minX + inset, x1 = b.maxX - inset, z0 = b.minZ + inset, z1 = b.maxZ - inset;
  const APRON = '#8f9a83';
  S.quad([x0 - R, ay, z0 - R], [x0 - R, ay, z1 + R], [x0, ay, z1 + R], [x0, ay, z0 - R], APRON);
  S.quad([x1, ay, z0 - R], [x1, ay, z1 + R], [x1 + R, ay, z1 + R], [x1 + R, ay, z0 - R], APRON);
  S.quad([x0, ay, z0 - R], [x0, ay, z0], [x1, ay, z0], [x1, ay, z0 - R], APRON);
  S.quad([x0, ay, z1], [x0, ay, z1 + R], [x1, ay, z1 + R], [x1, ay, z1], APRON);

  // ── named Downtown towers ──
  {
    const [x, z] = ll(33.7596, -84.3878); // Westin Peachtree Plaza
    const g = ground(x, z);
    S.prim('cyl', x, g + 110, z, 40, 220, 40, '#5e7486');
    S.prim('cyl', x, g + 222, z, 43, 6, 43, '#3d4a55');
    W.prim('cyl', x, g + 200, z, 40.6, 3, 40.6, '#ffd9a0');
    W.prim('cyl', x, g + 150, z, 40.6, 2, 40.6, '#ffd9a0');
  }
  {
    const [x, z] = ll(33.7614, -84.3866); // Truist Plaza: stepped granite with a pyramidal crown
    const g = ground(x, z);
    tower(x, z, 52, 52, 180, '#8c8379', Math.PI / 4, g);
    S.boxUp(x, g + 180, z, 40, 40, 40, '#8c8379', Math.PI / 4);
    S.prim('pyr', x, g + 245, z, 34, 50, 34, '#9b9184', Math.PI / 4);
    W.prim('pyr', x, g + 245, z, 34.6, 50.6, 34.6, '#3a2f20', Math.PI / 4);
  }
  {
    const [x, z] = ll(33.7588, -84.387); // 191 Peachtree: twin open crowns
    const g = ground(x, z);
    tower(x, z, 46, 34, 215, '#b9ad98', 0, g);
    for (const s of [-1, 1]) S.boxUp(x + s * 17, g + 215, z, 8, 22, 34, '#b9ad98');
    W.boxUp(x, g + 215, z, 24, 18, 6, '#ffeac0');
  }
  {
    const [x, z] = ll(33.7584, -84.385); // Georgia-Pacific: stepped pink granite
    const g = ground(x, z);
    for (let i = 0; i < 6; i++) S.boxUp(x + i * 4, g - 5, z, 50 - i * 7, 212 - i * 22 + 5, 34, '#a07b6e');
    dots(x, z, 25, 17, g, g + 190);
  }
  {
    const [x, z] = ll(33.7554, -84.4008); // Mercedes-Benz Stadium: low ring + petal roof
    const g = ground(x, z);
    S.prim('cyl', x, g + 25, z, 260, 50, 230, '#9aa1a8');
    S.prim('cone', x, g + 58, z, 270, 16, 240, '#c4c9cd');
    W.prim('cyl', x, g + 40, z, 262, 3, 232, '#e9f1ff');
  }
  // ── named Midtown / Atlantic Station towers north of the map ──
  {
    const [x, z] = ll(33.7863, -84.3858); // One Atlantic Center: granite with a copper pyramid
    const g = ground(x, z);
    tower(x, z, 40, 40, 200, '#b7a594', 0, g);
    S.prim('pyr', x, g + 225, z, 40, 50, 40, '#4e8a72');
    W.prim('cyl', x, g + 252, z, 1.5, 6, 1.5, '#ffe2a8');
  }
  for (const [lat, lon, h, w, c] of [
    [33.7876, -84.3845, 210, 38, '#7c8f9e'], // Promenade II
    [33.7867, -84.3836, 200, 34, '#6c8090'], // 1180 Peachtree
    [33.7915, -84.3968, 120, 36, '#8a9aa6'], // 171 17th St (Atlantic Station)
    [33.7926, -84.3953, 95, 30, '#a39c90'],
    [33.7898, -84.3880, 160, 32, '#7d8a95'],
  ]) {
    const [x, z] = ll(lat, lon);
    if (!outside(x, z, 60)) continue;
    tower(x, z, w, w * 0.8, h, c, 0.1, ground(x, z));
  }

  // ── Downtown filler cluster ──
  const [dx, dz] = ll(33.7575, -84.389);
  for (let i = 0; i < 34; i++) {
    const a = rng() * Math.PI * 2, r = 80 + rng() * 520;
    const x = dx + Math.cos(a) * r * 1.2, z = dz + Math.sin(a) * r * 0.8;
    if (!outside(x, z, 150)) continue;
    const h = 40 + rng() * rng() * 170;
    const w = 24 + rng() * 26;
    tower(x, z, w, w * (0.6 + rng() * 0.6), h, GLASS[(rng() * GLASS.length) | 0], (rng() - 0.5) * 0.3, ground(x, z));
  }
  // ── low filler all the way around so the horizon has texture ──
  for (let i = 0; i < 150; i++) {
    const side = rng();
    let x, z;
    const m = 150 + rng() * 650;
    if (side < 0.3) {
      x = b.minX - m;
      z = b.minZ + rng() * (b.maxZ - b.minZ);
    } else if (side < 0.55) {
      x = b.minX + rng() * (b.maxX - b.minX);
      z = b.minZ - m;
    } else if (side < 0.8) {
      x = b.maxX + m;
      z = b.minZ + rng() * (b.maxZ - b.minZ);
    } else {
      x = b.minX + rng() * (b.maxX - b.minX);
      z = b.maxZ + m;
    }
    const h = 12 + rng() * rng() * 55;
    const w = 20 + rng() * 40;
    tower(x, z, w, w * (0.5 + rng() * 0.7), h, GLASS[(rng() * GLASS.length) | 0], (rng() - 0.5) * 0.6, ground(x, z));
  }

  const mesh = S.build(ctx.mats.solid);
  mesh.name = 'skyline';
  mesh.frustumCulled = false;
  ctx.group.add(mesh);
  const lights = W.build(ctx.mats.nightGlow);
  lights.name = 'skyline:windows';
  lights.frustumCulled = false;
  lights.visible = false;
  ctx.group.add(lights);
  ctx.mats.nightMeshes.push(lights);
  return { skyline: mesh };
}
