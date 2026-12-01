import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { MeshBuilder, addLetter, addSolid, rectRing } from './kit.js';

// Tech Tower: steep slate pyramid roof, stone cornice and the TECH signs across the top of all four
// faces of the tower. Each face's T is its own instance so it can be stolen (and returned).

export function buildTechTower(ctx) {
  const [tower] = ctx.buildings('Tech Tower');
  if (!tower) return null;
  const { world } = ctx;
  const site = ctx.site('tech-tower');
  const S = site.solid;
  const top = tower.top;
  const cx = (tower.minX + tower.maxX) / 2;
  const cz = (tower.minZ + tower.maxZ) / 2;
  const hx = (tower.maxX - tower.minX) / 2;
  const hz = (tower.maxZ - tower.minZ) / 2;
  const half = Math.min(hx, hz);

  // red-brick cladding over the (plain) OSM tower part, from the main roof up
  const [main] = ctx.buildings('Lettie Pate Whithead Evans Administration Building');
  const clad0 = main ? main.top - 0.5 : tower.base;
  S.boxUp(cx, clad0, cz, hx * 2 + 0.12, top - clad0, hz * 2 + 0.12, '#9a5440');
  // stone belt courses + cornice
  S.boxUp(cx, top - 0.7, cz, hx * 2 + 0.5, 0.7, hz * 2 + 0.5, '#d9cfbd');
  S.boxUp(cx, top - 12.6, cz, hx * 2 + 0.3, 0.45, hz * 2 + 0.3, '#d9cfbd');
  // corner piers framing the sign
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.boxUp(cx + sx * hx, top - 12.2, cz + sz * hz, 0.9, 11.6, 0.9, '#8e4b37');
  // steep pyramid roof with a little lantern + finial
  const roofH = 10.5;
  S.prim('pyr', cx, top + roofH / 2, cz, hx * 2 + 1.0, roofH, hz * 2 + 1.0, '#4d5257');
  for (const [dx, dz, yaw] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
    // small dormer on each face
    S.boxUp(cx + dx * (hx * 0.62), top + 1.4, cz + dz * (hz * 0.62), 1.4, 1.6, 1.2, '#e8e2d4', yaw);
    S.prim('pyr', cx + dx * (hx * 0.62), top + 3.4, cz + dz * (hz * 0.62), 1.6, 0.9, 1.4, '#4d5257', yaw);
  }
  S.cyl(cx, top + roofH - 0.6, cz, 0.12, 4, '#2f3234');
  S.prim('sphere', cx, top + roofH + 3.3, cz, 0.45, 0.45, 0.45, '#c9a64a');

  world.collision && addSolid(world.collision, rectRing(cx, cz, half * 0.7, half * 0.7), -Infinity, top + 4, 'Tech Tower roof', top);

  // letters: faces +x, -x, +z, -z. Letter reading direction r = (n.z, -n.x).
  const faces = [
    { nx: 0, nz: 1, d: hz },
    { nx: 1, nz: 0, d: hx },
    { nx: 0, nz: -1, d: hz },
    { nx: -1, nz: 0, d: hx },
  ];
  // one row per face, sized to the narrower face so all four signs match
  const lw = Math.min(2.1, (half * 2 - 1.8) / 4.75); // letter width
  const LETTER = lw * 1.5; // letter height
  const pitch = lw * 1.25;
  const rowY = top - 2.0 - LETTER;
  const along = (k) => -(pitch * 3 + lw) / 2 + k * pitch; // left edge of letter k, from the face centre
  for (const f of faces) {
    const rx = f.nz, rz = -f.nx;
    const fx = cx + f.nx * (f.d + 0.02), fz = cz + f.nz * (f.d + 0.02);
    // dark sign board behind the letters
    S.boxUp(fx - f.nx * 0.05, rowY - 0.45, fz - f.nz * 0.05, f.nx ? 0.12 : pitch * 3 + lw + 1.0, LETTER + 0.9, f.nx ? pitch * 3 + lw + 1.0 : 0.12, '#3a2620');
    'ECH'.split('').forEach((ch, k) => {
      const a = along(k + 1);
      addLetter(site.glow, ch, fx + rx * a, rowY, fz + rz * a, rx, rz, LETTER, '#ffffff', 0.3);
    });
  }

  // the four T's: one instanced mesh, built facing +z (r = +x)
  const tb = new MeshBuilder();
  addLetter(tb, 'T', -lw / 2, 0, 0, 1, 0, LETTER, '#ffffff', 0.3);
  const tees = new THREE.InstancedMesh(tb.geometry(), ctx.mats.glow, 4);
  tees.name = 'tech-tower:T';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const placeT = (i, visible) => {
    const f = faces[i];
    q.setFromAxisAngle(up, Math.atan2(f.nx, f.nz));
    const a = along(0) + lw / 2;
    m.compose(new THREE.Vector3(cx + f.nx * (f.d + 0.02) + f.nz * a, rowY, cz + f.nz * (f.d + 0.02) - f.nx * a), q, new THREE.Vector3().setScalar(visible ? 1 : 0));
    tees.setMatrixAt(i, m);
    tees.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < 4; i++) placeT(i, true);
  tees.computeBoundingSphere();
  ctx.group.add(tees);

  const stolen = [false, false, false, false];
  let carrying = 0;
  const steal = (i) => {
    if (stolen[i]) return;
    stolen[i] = true;
    carrying++;
    placeT(i, false);
    const east = faces[i].nx > 0;
    bus.emit('sfx', { name: 'pickup' });
    bus.emit('toast', { text: `You stole the T!${east ? ' The east one, by the book.' : ''} … GTPD would like a word.`, icon: '🅣', time: 4.5, big: true });
    bus.emit('achievement', { id: 'steal-the-t', title: 'Magnificent', text: 'Stole the T from Tech Tower', icon: '🅣' });
  };
  faces.forEach((f, i) => {
    world.interact?.add({
      x: cx + f.nx * (f.d + 1.0),
      y: rowY + LETTER / 2,
      z: cz + f.nz * (f.d + 1.0),
      r: 5,
      label: 'Steal the T',
      enabled: () => !stolen[i],
      onUse: () => steal(i),
    });
  });

  return {
    techTower: {
      x: cx,
      z: cz,
      get stolen() {
        return stolen.filter(Boolean).length;
      },
      get carrying() {
        return carrying;
      },
      /** Put every stolen T back (called from the return spot). */
      returnT() {
        if (!carrying) return false;
        for (let i = 0; i < 4; i++) if (stolen[i]) {
          stolen[i] = false;
          placeT(i, true);
        }
        carrying = 0;
        bus.emit('sfx', { name: 'success' });
        bus.emit('toast', { text: 'The T is back on Tech Tower. The Institute thanks you (sort of).', icon: '🅣', time: 4 });
        bus.emit('achievement', { id: 'return-the-t', title: 'Honor Code', text: 'Returned the T to Tech Tower', icon: '🤝' });
        return true;
      },
    },
  };
}
