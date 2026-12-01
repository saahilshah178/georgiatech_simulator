import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { MeshBuilder, addSolid, rectRing } from './kit.js';

// Kessler Campanile: the ~24 m twisting stainless-steel spire (a stack of square plates that
// rotate and shrink toward the tip), its fountain basin with animated jets, and the
// amphitheatre steps that wrap around it. Also hosts the "return the T" spot.

const HEIGHT = 24.4;
const PLATES = 30;

export function buildCampanile(ctx) {
  const poi = ctx.poi('Kessler Campanile');
  if (!poi) return null;
  const { terrain, world } = ctx;
  const x = poi.x, z = poi.z;
  const g = terrain.heightAt(x, z);
  const site = ctx.site('campanile');
  const S = site.solid;

  // plaza disc + basin
  const basinR = 6.5;
  S.cyl(x, g - 1, z, basinR + 3.5, 1.08, '#cfc8bb');
  const rimSegs = 20;
  for (let i = 0; i < rimSegs; i++) {
    const a = (i / rimSegs) * Math.PI * 2;
    S.box(x + Math.sin(a) * basinR, g + 0.3, z + Math.cos(a) * basinR, 2.15, 0.5, 0.5, '#e4ddd0', a + Math.PI / 2);
  }
  S.cyl(x, g - 0.2, z, basinR, 0.25, '#3f6f8c');

  // the spire: stacked plates, rotating and shrinking
  const base = g + 0.1;
  const ph = (HEIGHT - 1.2) / PLATES;
  for (let i = 0; i < PLATES; i++) {
    const t = i / PLATES;
    const s = 2.7 * Math.pow(1 - t, 0.85) + 0.18;
    const c = i % 2 ? '#c5cbd2' : '#aeb5bd';
    S.box(x, base + 1.2 + i * ph + ph / 2, z, s, ph * 1.02, s * 0.55, c, t * 2.4);
  }
  S.box(x, base + 0.6, z, 3.4, 1.2, 3.4, '#8c939b', 0.0);
  S.cyl(x, base + HEIGHT, z, 0.06, 2.2, '#c5cbd2');
  // night: uplights in the basin and a lit tip
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    site.glow.box(x + Math.sin(a) * 2.6, g + 0.1, z + Math.cos(a) * 2.6, 0.5, 0.2, 0.5, '#fff1cc');
  }
  site.glow.prim('sphere', x, base + HEIGHT + 2.3, z, 0.3, 0.3, 0.3, '#ffe9b0');
  if (world.collision) addSolid(world.collision, rectRing(x, z, 0.9, 0.9), -Infinity, base + HEIGHT - 2, 'Kessler Campanile', g);

  // amphitheatre: concentric arcs of steps facing the spire (open toward Tech Green, +x)
  const steps = 4;
  for (let k = 0; k < steps; k++) {
    const r = basinR + 4.5 + k * 1.6;
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * (1.05 + (i / segs) * 0.9); // arc around the west side
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      const gy = terrain.heightAt(px, pz);
      const topY = Math.max(gy, g) + 0.42 * (k + 1);
      const seg = ((2 * Math.PI * r) * 0.9) / (2 * segs) + 0.25;
      S.boxUp(px, gy - 0.6, pz, seg, topY - gy + 0.6, 1.6, k % 2 ? '#d6cfc1' : '#c9c1b2', a + Math.PI / 2);
    }
  }

  // water jets: thin translucent columns that pulse
  const jb = new MeshBuilder();
  const jets = 10;
  for (let i = 0; i < jets; i++) {
    const a = (i / jets) * Math.PI * 2;
    jb.prim('cone', x + Math.sin(a) * 4.6, g + 1.0, z + Math.cos(a) * 4.6, 0.35, 2.0, 0.35, '#ffffff');
  }
  const jetMesh = new THREE.Mesh(jb.geometry(), ctx.mats.water);
  jetMesh.name = 'campanile:jets';
  ctx.group.add(jetMesh);
  // jets pulse about the basin floor
  jetMesh.position.set(0, g, 0);
  jetMesh.geometry.translate(0, -g, 0);
  ctx.onUpdate((dt, t) => {
    const near = Math.abs(world.player.pos.x - x) + Math.abs(world.player.pos.z - z) < 260;
    jetMesh.visible = near;
    if (near) jetMesh.scale.y = 0.75 + 0.3 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1);
  });

  world.interact?.add({
    x,
    z,
    r: basinR + 2,
    label: 'Return the T',
    enabled: (w) => !!w.landmarks?.techTower?.carrying,
    onUse: (w) => w.landmarks?.techTower?.returnT(),
  });
  world.interact?.add({
    x: x + basinR + 1,
    z,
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
