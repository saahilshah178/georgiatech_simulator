import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { MeshBuilder, addHipRoof, addLetter, addSolid, rectRing, simplifyRing } from './kit.js';

// Tech Tower (the Lettie Pate Whitehead Evans Administration Building), checked against photos:
// red-brick tower with white stone belt courses and white-framed windows; at the top the white TECH
// letters stand on a stone ledge on every face (no backing board), a small white-trimmed gable rises
// behind each word, white-capped pinnacles sit on the four corners, and a tall grey-green slate spire
// ends in a white finial. The hall around it has steep slate hip roofs.
// Each face's T is its own instance so it can be stolen (and returned).

const BRICK = '#a2442d';
const BRICK_DARK = '#8a3826';
const STONE = '#ece5d6';
const SLATE = '#66757a';
const GLASS = '#2e3a44';

export function buildTechTower(ctx) {
  const [tower] = ctx.buildings('Tech Tower');
  if (!tower) return null;
  const { world } = ctx;
  const site = ctx.site('tech-tower');
  const S = site.solid;
  const cx = (tower.minX + tower.maxX) / 2;
  const cz = (tower.minZ + tower.maxZ) / 2;
  const hx = (tower.maxX - tower.minX) / 2;
  const hz = (tower.maxZ - tower.minZ) / 2;
  const half = Math.min(hx, hz);
  // OSM stops the shaft about one storey short: in photos it clears the hall's ridge by three storeys
  const top = tower.top + 5;

  // the hall: slate hip roof over its (simplified) outline
  const [main] = ctx.buildings('Lettie Pate Whithead Evans Administration Building');
  if (main) {
    const cap = addHipRoof(S, simplifyRing(main.ring, 1.4), main.top, 4.2, 4.2, SLATE, 0.5);
    world.collision && addSolid(world.collision, cap, main.top - 1, main.top + 4.2, 'Tech Tower hall roof', main.base);
  }

  // brick cladding over the (plain) OSM tower part, from the hall roof up
  const clad0 = main ? main.top - 0.5 : tower.base;
  S.boxUp(cx, clad0, cz, hx * 2 + 0.12, top - clad0, hz * 2 + 0.12, BRICK);
  // stone belt courses, the ledge the letters stand on, and the top cornice
  const ledge = top - 3.4;
  for (const y of [clad0 + 4.5, ledge - 5.2]) S.boxUp(cx, y, cz, hx * 2 + 0.4, 0.35, hz * 2 + 0.4, STONE);
  S.boxUp(cx, ledge - 0.45, cz, hx * 2 + 1.0, 0.45, hz * 2 + 1.0, STONE);
  S.boxUp(cx, top - 0.35, cz, hx * 2 + 0.6, 0.35, hz * 2 + 0.6, STONE);

  const faces = [
    { nx: 0, nz: 1, d: hz, w: hx },
    { nx: 1, nz: 0, d: hx, w: hz },
    { nx: 0, nz: -1, d: hz, w: hx },
    { nx: -1, nz: 0, d: hx, w: hz },
  ];
  for (const f of faces) {
    const yaw = Math.atan2(f.nx, f.nz);
    const fx = cx + f.nx * f.d, fz = cz + f.nz * f.d;
    const rx = f.nz, rz = -f.nx;
    // a pair of tall white-framed windows on each storey of the shaft
    for (let y = clad0 + 5.4; y < ledge - 6; y += 4.2) {
      for (const u of [-0.95, 0.95]) {
        const px = fx + rx * u, pz = fz + rz * u;
        S.boxUp(px + f.nx * 0.04, y, pz + f.nz * 0.04, 1.5, 2.8, 0.14, STONE, yaw);
        S.boxUp(px + f.nx * 0.1, y + 0.15, pz + f.nz * 0.1, 1.15, 2.45, 0.08, GLASS, yaw);
      }
    }
    // the triple window just under the ledge
    S.boxUp(fx + f.nx * 0.04, ledge - 4.6, fz + f.nz * 0.04, 3.6, 3.4, 0.14, STONE, yaw);
    for (const u of [-1.1, 0, 1.1]) S.boxUp(fx + f.nx * 0.1 + rx * u, ledge - 4.4, fz + f.nz * 0.1 + rz * u, 0.9, 3.0, 0.08, GLASS, yaw);
    // little gable behind the word: brick triangle with white trim and an arched window
    const gw = f.w * 1.05, gh = 2.6, gy = top - 0.35;
    gable(S, fx - f.nx * 0.4, gy, fz - f.nz * 0.4, rx, rz, gw, gh, 0.8, BRICK_DARK);
    gable(S, fx - f.nx * 0.3, gy, fz - f.nz * 0.3, rx, rz, gw + 0.5, gh + 0.25, 0.25, STONE);
    S.boxUp(fx + f.nx * 0.05 - f.nx * 0.25, gy - 1.6, fz + f.nz * 0.05 - f.nz * 0.25, 1.3, 2.2, 0.12, STONE, yaw);
    S.boxUp(fx + f.nx * 0.12 - f.nx * 0.25, gy - 1.45, fz + f.nz * 0.12 - f.nz * 0.25, 0.95, 1.9, 0.08, GLASS, yaw);
  }
  // white-capped corner pinnacles
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const px = cx + sx * (hx - 0.2), pz = cz + sz * (hz - 0.2);
    S.cyl(px, ledge - 0.2, pz, 0.42, top - ledge + 1.4, BRICK, 'cyl6');
    S.cyl(px, top + 1.1, pz, 0.5, 0.25, STONE, 'cyl6');
    S.prim('cone', px, top + 1.95, pz, 0.95, 1.5, 0.95, STONE);
  }
  // tall slate spire with a white finial
  const roofH = Math.max(12, half * 3.4);
  S.prim('pyr', cx, top + 0.3 + roofH / 2, cz, hx * 1.55, roofH, hz * 1.55, SLATE, Math.PI / 4);
  S.prim('pyr', cx, top + 0.6, cz, hx * 2 + 0.4, 1.2, hz * 2 + 0.4, SLATE);
  S.prim('cone', cx, top + roofH + 1.2, cz, 0.55, 2.6, 0.55, STONE);
  S.prim('sphere', cx, top + roofH + 0.15, cz, 0.6, 0.45, 0.6, STONE);

  if (world.collision) {
    addSolid(world.collision, rectRing(cx, cz, hx, hz), -Infinity, top, 'Tech Tower', tower.base);
    addSolid(world.collision, rectRing(cx, cz, half * 0.7, half * 0.7), -Infinity, top + 4, 'Tech Tower roof', top);
  }

  // letters: one row per face standing on the ledge, sized to the narrower face so all four match
  const lw = Math.min(2.1, (half * 2 - 1.0) / 4.75); // letter width
  const LETTER = lw * 1.45; // letter height
  const pitch = lw * 1.25;
  const rowY = ledge + 0.1;
  const along = (k) => -(pitch * 3 + lw) / 2 + k * pitch; // left edge of letter k, from the face centre
  const D = 0.6; // letters stand proud of the brick, on the ledge
  for (const f of faces) {
    const rx = f.nz, rz = -f.nx;
    const fx = cx + f.nx * (f.d + D), fz = cz + f.nz * (f.d + D);
    'ECH'.split('').forEach((ch, k) => {
      const a = along(k + 1);
      // gold edge: the same letter a touch larger, just behind the white one
      addLetter(S, ch, fx + rx * (a - 0.06) - f.nx * 0.12, rowY - 0.08, fz + rz * (a - 0.06) - f.nz * 0.12, rx, rz, LETTER + 0.16, '#c99a2e', 0.2);
      addLetter(site.glow, ch, fx + rx * a, rowY, fz + rz * a, rx, rz, LETTER, '#fffaf0', 0.3);
    });
  }

  // the four T's: one instanced mesh, built facing +z (r = +x)
  const tb = new MeshBuilder();
  addLetter(tb, 'T', -lw / 2 - 0.06, -0.08, -0.12, 1, 0, LETTER + 0.16, '#a88026', 0.2);
  addLetter(tb, 'T', -lw / 2, 0, 0, 1, 0, LETTER, '#fffaf0', 0.3);
  const tees = new THREE.InstancedMesh(tb.geometry(), ctx.mats.glow, 4);
  tees.name = 'tech-tower:T';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const placeT = (i, visible) => {
    const f = faces[i];
    q.setFromAxisAngle(up, Math.atan2(f.nx, f.nz));
    const a = along(0) + lw / 2;
    m.compose(new THREE.Vector3(cx + f.nx * (f.d + D) + f.nz * a, rowY, cz + f.nz * (f.d + D) - f.nx * a), q, new THREE.Vector3().setScalar(visible ? 1 : 0));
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

/** Triangular gable wall standing at y0, centred at (x, z), spanning `w` along (rx, rz), `h` tall, `t` thick. */
function gable(S, x, y0, z, rx, rz, w, h, t, color) {
  const nx = -rz * t / 2, nz = rx * t / 2; // half-thickness along the front normal
  const hw = w / 2;
  const L = (k) => [x - rx * hw + k * nx, y0, z - rz * hw + k * nz];
  const R = (k) => [x + rx * hw + k * nx, y0, z + rz * hw + k * nz];
  const T = (k) => [x + k * nx, y0 + h, z + k * nz];
  S.quad(L(1), R(1), T(1), T(1), color); // front
  S.quad(R(-1), L(-1), T(-1), T(-1), color); // back
  S.quad(R(1), R(-1), T(-1), T(1), color); // right slope
  S.quad(L(-1), L(1), T(1), T(-1), color); // left slope
}
