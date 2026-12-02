import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { MeshBuilder, addSolid, rectRing } from './kit.js';

// Kessler Campanile, checked against photos: a ~24 m dark stainless-steel obelisk of stacked
// horizontal plates (no twist) with a split, spiky tip, standing on a stepped base at the east rim
// of a round, white-rimmed pool whose jets arc in toward the middle. Amphitheatre steps wrap the pool
// on the west. The pool centre comes from the OSM fountain jets; the spire stands on its east rim,
// with Tech Green behind it. Also hosts the "return the T" spot.

const HEIGHT = 24.4;
const PLATES = 34;
const POOL_R = 7.5;

export function buildCampanile(ctx) {
  const poi = ctx.poi('Kessler Campanile');
  if (!poi) return null;
  const { terrain, world } = ctx;
  // pool centre: centroid of the mapped fountain jets near the monument, else the monument point
  let px = 0, pz = 0, n = 0;
  for (const p of world.data.props) {
    if (p.kind === 'fountain' && Math.hypot(p.x - poi.x, p.z - poi.z) < 20) {
      px += p.x;
      pz += p.z;
      n++;
    }
  }
  const cx = n ? px / n : poi.x - POOL_R, cz = n ? pz / n : poi.z;
  const g = terrain.heightAt(cx, cz);
  const x = cx + POOL_R, z = cz; // the spire, on the east rim
  const site = ctx.site('campanile');
  const S = site.solid;

  // plaza disc, pool rim and dark water
  S.cyl(cx, g - 1, cz, POOL_R + 3.2, 1.06, '#d3cdc1');
  const rimSegs = 24;
  for (let i = 0; i < rimSegs; i++) {
    const a = (i / rimSegs) * Math.PI * 2;
    S.box(cx + Math.sin(a) * POOL_R, g + 0.25, cz + Math.cos(a) * POOL_R, (2 * Math.PI * POOL_R) / rimSegs + 0.1, 0.5, 0.6, '#f1eee6', a + Math.PI / 2);
  }
  S.cyl(cx, g - 0.25, cz, POOL_R, 0.35, '#1f2e38');

  // stepped base, half in the water, then the ribbed obelisk
  const steps = 4;
  for (let i = 0; i < steps; i++) S.boxUp(x, g - 0.3 + i * 0.5, z, 4.2 - i * 0.75, 0.8, 4.2 - i * 0.75, i % 2 ? '#454b51' : '#3a3f44', Math.PI / 4);
  const base = g + 1.7;
  const ph = (HEIGHT - 3.5) / PLATES;
  for (let i = 0; i < PLATES; i++) {
    const t = i / PLATES;
    const s = 1.45 * (1 - t) + 0.22 * t;
    S.box(x, base + i * ph + ph / 2, z, s, ph * 0.86, s, i % 2 ? '#5a6168' : '#474d53', Math.PI / 4);
  }
  // split tip: a cluster of thin spikes
  const tipY = base + PLATES * ph;
  for (const [dx, dz, h] of [[0, 0, 3.4], [0.12, 0.05, 2.4], [-0.1, 0.08, 2.0], [0.02, -0.12, 2.7]]) S.prim('cone', x + dx, tipY + h / 2, z + dz, 0.22, h, 0.22, '#8e979f');
  // night: uplights in the pool and a lit tip
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    site.glow.box(cx + Math.sin(a) * (POOL_R - 0.8), g + 0.12, cz + Math.cos(a) * (POOL_R - 0.8), 0.5, 0.2, 0.5, '#fff1cc');
  }
  site.glow.prim('sphere', x, tipY + 3.5, z, 0.25, 0.25, 0.25, '#ffe9b0');
  if (world.collision) {
    addSolid(world.collision, rectRing(x, z, 1.5, 1.5, Math.PI / 4), -Infinity, g + 1.7, 'Kessler Campanile base', g);
    addSolid(world.collision, rectRing(x, z, 0.7, 0.7, Math.PI / 4), -Infinity, base + HEIGHT - 5, 'Kessler Campanile', g);
  }

  // amphitheatre: concentric arcs of steps on the west side, facing the pool and the spire
  for (let k = 0; k < 4; k++) {
    const r = POOL_R + 4.5 + k * 1.6;
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * (1.15 + (i / segs) * 0.7); // arc around the west side
      const sx = cx + Math.sin(a) * r, sz = cz + Math.cos(a) * r;
      const gy = terrain.heightAt(sx, sz);
      const topY = Math.max(gy, g) + 0.42 * (k + 1);
      const seg = ((2 * Math.PI * r) * 0.7) / (2 * segs) + 0.25;
      S.boxUp(sx, gy - 0.6, sz, seg, topY - gy + 0.6, 1.6, k % 2 ? '#d6cfc1' : '#c9c1b2', a + Math.PI / 2);
    }
  }

  // jets: a ring of thin streams arcing in toward a small central spout, plus the spout itself
  const jb = new MeshBuilder();
  const jets = 12;
  for (let i = 0; i < jets; i++) {
    const a = (i / jets) * Math.PI * 2;
    const r0 = POOL_R - 1.2;
    const ax = cx + Math.sin(a) * r0, az = cz + Math.cos(a) * r0;
    const mx = cx + Math.sin(a) * r0 * 0.45, mz = cz + Math.cos(a) * r0 * 0.45;
    jb.beam(ax, g, az, mx, g + 1.6, mz, 0.12, '#ffffff');
    jb.beam(mx, g + 1.6, mz, cx + Math.sin(a) * 0.6, g + 0.2, cz + Math.cos(a) * 0.6, 0.12, '#ffffff');
  }
  jb.prim('cone', cx, g + 1.3, cz, 0.6, 2.6, 0.6, '#ffffff');
  const jetMesh = new THREE.Mesh(jb.geometry(), ctx.mats.water);
  jetMesh.name = 'campanile:jets';
  ctx.group.add(jetMesh);
  // jets pulse about the pool surface
  jetMesh.position.set(0, g, 0);
  jetMesh.geometry.translate(0, -g, 0);
  ctx.onUpdate((dt, t) => {
    const near = Math.abs(world.player.pos.x - cx) + Math.abs(world.player.pos.z - cz) < 260;
    jetMesh.visible = near;
    if (near) jetMesh.scale.y = 0.8 + 0.25 * Math.sin(t * 2.3) + 0.06 * Math.sin(t * 7.1);
  });

  world.interact?.add({
    x: cx,
    z: cz,
    r: POOL_R + 2,
    label: 'Return the T',
    enabled: (w) => !!w.landmarks?.techTower?.carrying,
    onUse: (w) => w.landmarks?.techTower?.returnT(),
  });
  world.interact?.add({
    x: cx - POOL_R - 1,
    z: cz,
    r: 2.5,
    label: 'Dip your feet in the fountain',
    enabled: (w) => !w.landmarks?.techTower?.carrying,
    onUse: () => {
      bus.emit('sfx', { name: 'splash' });
      bus.emit('toast', { text: 'Ahh. Cool water on a hot Atlanta afternoon.', icon: '💦', time: 3 });
      bus.emit('achievement', { id: 'campanile-dip', title: 'Splash Zone', text: 'Cooled off in the Campanile fountain', icon: '💦' });
    },
  });
  return { campanile: { x, z } };
}
