import { hash2 } from '../../core/math.js';

// The mapped bits of furniture that stand round entrances and on plazas: bollards across the mouths
// of walks, concrete planters, picnic tables (public/data/doors.json, baked by tools/build_doors.py).
// A hundred small things, so they all go in one merged mesh.

const STEEL = '#3a3f44', CONCRETE = '#a7a39a', WOOD = '#8a6a46';

export function buildEntryProps(ctx) {
  const { world, terrain, collision } = ctx;
  const props = world.data.entryProps || [];
  if (!props.length) return null;
  const site = ctx.site('entry-props', { shadow: false });
  const B = site.solid;
  let n = 0;
  for (const p of props) {
    if (p.kind === 'phone' || collision.buildingAt(p.x, p.z)) continue;
    const y = terrain.heightAt(p.x, p.z);
    if (p.kind === 'bollard') {
      B.cyl(p.x, y - 0.2, p.z, 0.09, 1.1, STEEL, 'cyl6');
      B.cyl(p.x, y + 0.72, p.z, 0.1, 0.07, '#d8d2b8', 'cyl6');
      collision.addCircle(p.x, p.z, 0.16, y + 0.9, 'bollard');
    } else if (p.kind === 'planter') {
      B.boxUp(p.x, y - 0.3, p.z, 1.1, 0.85, 1.1, CONCRETE);
      B.cyl(p.x, y + 0.5, p.z, 0.5, 0.55, hash2(p.x, p.z) < 0.5 ? '#3f6b3a' : '#4d7a45', 'cyl6');
      collision.addCircle(p.x, p.z, 0.65, y + 1, 'planter');
    } else if (p.kind === 'table') {
      const yaw = hash2(p.x, p.z) < 0.5 ? 0 : Math.PI / 2;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const at = (u, w) => [p.x + u * c + w * s, p.z - u * s + w * c];
      B.box(p.x, y + 0.74, p.z, 1.8, 0.06, 0.75, WOOD, yaw);
      for (const w of [-0.62, 0.62]) {
        const [x, z] = at(0, w);
        B.box(x, y + 0.44, z, 1.8, 0.05, 0.28, WOOD, yaw);
      }
      for (const u of [-0.7, 0.7]) {
        const [x, z] = at(u, 0);
        B.box(x, y + 0.2, z, 0.06, 0.55, 1.5, STEEL, yaw);
        B.box(x, y + 0.58, z, 0.06, 0.3, 0.1, STEEL, yaw);
      }
      collision.addCircle(p.x, p.z, 0.85, y + 0.76, 'table');
    } else continue;
    n++;
  }
  return { entryProps: n };
}
