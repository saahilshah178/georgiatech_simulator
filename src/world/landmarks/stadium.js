import { addSolid, addText } from './kit.js';

// Bobby Dodd Stadium at Historic Grant Field. OSM already extrudes the grandstands as plain
// 18 m blocks around the sunken field; this dresses them: a bowl of seat rows climbing each
// stand wall, gold-and-white seating terraces on top (tall upper decks on the north and east),
// "GEORGIA TECH" header walls, a press box, light towers, a video board and goal posts.
// The corners stay open so the field can be entered.

const GOLD = '#B3A369';
const WHITE = '#e9e6dc';
const NAVY = '#003057';

export function buildStadium(ctx) {
  const field = ctx.area('Hyundai Field (Historic Grant Field)');
  if (!field) return null;
  const { terrain, collision } = ctx;
  let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
  for (let i = 0; i < field.ring.length; i += 2) {
    fx0 = Math.min(fx0, field.ring[i]);
    fx1 = Math.max(fx1, field.ring[i]);
    fz0 = Math.min(fz0, field.ring[i + 1]);
    fz1 = Math.max(fz1, field.ring[i + 1]);
  }
  const cx = (fx0 + fx1) / 2, cz = (fz0 + fz1) / 2;
  const fy = terrain.heightAt(cx, cz);
  const site = ctx.site('stadium');
  const S = site.solid, G = site.glow;

  // side frames: midpoint on the field edge, outward o, along t, half-length
  const sides = [
    { name: 'west', mx: fx0, mz: cz, ox: -1, oz: 0, half: (fz1 - fz0) / 2, upper: 16, slope: 0.42, press: true },
    { name: 'east', mx: fx1, mz: cz, ox: 1, oz: 0, half: (fz1 - fz0) / 2, upper: 30, slope: 0.58, header: 'YELLOW JACKETS' },
    { name: 'north', mx: cx, mz: fz0, ox: 0, oz: -1, half: (fx1 - fx0) / 2 + 6, upper: 30, slope: 0.58, header: 'GEORGIA TECH' },
    { name: 'south', mx: cx, mz: fz1, ox: 0, oz: 1, half: (fx1 - fx0) / 2 + 4, upper: 10, slope: 0.4, board: true },
  ];

  const isStand = (b) => b && !b.landmark && (b.kind === 'grandstand' || /Stadium|Stand/i.test(b.name || ''));
  for (const s of sides) {
    s.tx = -s.oz;
    s.tz = s.ox;
    // probe outward from the field edge to find the grandstand block
    let inner = -1, outer = -1, block = null;
    for (let d = 0.5; d < 40; d += 0.5) {
      const b = collision.buildingAt(s.mx + s.ox * d, s.mz + s.oz * d);
      if (isStand(b)) {
        inner = d;
        block = b;
        break;
      }
    }
    if (!block) continue;
    for (let d = inner; d < inner + 90; d += 1) {
      if (collision.buildingAt(s.mx + s.ox * d, s.mz + s.oz * d) !== block) {
        outer = d;
        break;
      }
    }
    if (outer < 0) outer = inner + 40;
    s.inner = inner;
    s.top = block.top;
    s.at = (d, u) => [s.mx + s.ox * d + s.tx * u, s.mz + s.oz * d + s.tz * u];
    s.ring = (d0, d1, u0, u1) => [...s.at(d0, u0), ...s.at(d1, u0), ...s.at(d1, u1), ...s.at(d0, u1)];
    const yaw = Math.atan2(s.ox, s.oz); // local +z = outward

    // seating rows: each row a run of sections (gold / white) separated by aisles
    const rows = (d0, d1, y0, slope, half, baseY) => {
      const depth = 1.2;
      const n = Math.max(1, Math.floor((d1 - d0) / depth));
      const nSec = Math.max(3, Math.round((half * 2) / 14));
      const secLen = (half * 2) / nSec;
      for (let r = 0; r < n; r++) {
        const d = d0 + (r + 0.5) * depth;
        const y = y0 + (r + 1) * depth * slope;
        for (let k = 0; k < nSec; k++) {
          const u = -half + (k + 0.5) * secLen;
          const [px, pz] = s.at(d, u);
          const col = (k + (r > n * 0.55 ? 1 : 0)) % 2 ? GOLD : WHITE;
          S.boxUp(px, baseY, pz, secLen - 0.9, y - baseY, depth, col, yaw);
        }
      }
      return y0 + n * depth * slope;
    };

    // lower bowl: rows climb from the field edge up the stand wall, getting steeper with height
    const rise = s.top - 0.4 - fy;
    const run = inner - 1.5;
    const nRows = Math.max(4, Math.round(rise / 0.95));
    const nSec = Math.max(3, Math.round((s.half * 2) / 14));
    const secLen = (s.half * 2) / nSec;
    const dAt = (i) => 1.5 + run * Math.pow(i / nRows, 0.55);
    for (let r = 0; r < nRows; r++) {
      const d0 = dAt(r), d1 = dAt(r + 1);
      const y = fy + 0.3 + (r + 1) * (rise / nRows);
      for (let k = 0; k < nSec; k++) {
        const [px, pz] = s.at((d0 + d1) / 2 + 0.2, -s.half + (k + 0.5) * secLen);
        const col = (k + (r > nRows * 0.45 ? 1 : 0)) % 2 ? GOLD : WHITE;
        S.boxUp(px, fy - 0.5, pz, secLen - 0.9, y - fy + 0.5, d1 - d0 + 0.4, col, yaw);
      }
    }
    for (let k = 0; k < 3; k++) {
      const a = dAt((nRows * k) / 3), b = dAt((nRows * (k + 1)) / 3);
      addSolid(collision, s.ring(a, b, -s.half, s.half), -Infinity, fy + 0.3 + rise * (k + 0.5) / 3, 'Bobby Dodd Stadium', fy);
    }

    // upper terraces on top of the block
    const depth = Math.min(s.upper, outer - inner - 1);
    const uHalf = s.half - 2;
    const upTop = rows(inner + 0.5, inner + depth, s.top, s.slope, uHalf, s.top - 0.3);
    // front parapet
    const [ppx, ppz] = s.at(inner + 0.3, 0);
    S.boxUp(ppx, s.top - 0.3, ppz, uHalf * 2, 1.4, 0.4, NAVY, yaw);
    for (let k = 0; k < 3; k++) {
      const a = inner + 0.5 + (depth * k) / 3, b = inner + 0.5 + (depth * (k + 1)) / 3;
      addSolid(collision, s.ring(a, b, -uHalf, uHalf), -Infinity, s.top + (b - inner) * s.slope - 0.4, 'Bobby Dodd Stadium', s.top - 20);
    }
    const backD = inner + depth + 0.6;
    if (s.header) {
      // header wall with big letters facing the field
      const [bx, bz] = s.at(backD, 0);
      S.boxUp(bx, s.top - 0.3, bz, uHalf * 2, upTop - s.top + 0.8, 1.2, '#c9c5bb', yaw);
      S.boxUp(bx, upTop + 0.5, bz, uHalf * 2, 5.7, 1.2, NAVY, yaw);
      const size = Math.min(4.2, (uHalf * 2 * 0.86) / (s.header.length * 5.6 / 6));
      // text faces the field (-o), reading direction r = (n.z, -n.x) with n = -o
      const rx = -s.oz, rz = s.ox;
      const [tx, tz] = s.at(backD - 0.62, 0);
      addText(G, s.header, tx, upTop + 1.0, tz, rx, rz, size, '#f3e3a1', 0.3);
      addSolid(collision, s.ring(backD - 0.6, backD + 0.6, -uHalf, uHalf), -Infinity, upTop + 6.2, 'Bobby Dodd Stadium', s.top - 20);
    }
    if (s.press) {
      // press box / suites: long glass box on columns over the top rows
      const [bx, bz] = s.at(backD + 1.5, 0);
      S.boxUp(bx, upTop + 0.2, bz, uHalf * 1.4, 2.2, 5, '#d8d6cf', yaw);
      S.boxUp(bx, upTop + 2.4, bz, uHalf * 1.4, 4.2, 5, '#55687a', yaw);
      S.boxUp(bx, upTop + 6.6, bz, uHalf * 1.4 + 0.6, 0.6, 5.6, '#d8d6cf', yaw);
      const [gx, gz] = s.at(backD - 1.02, 0);
      G.boxUp(gx, upTop + 3.0, gz, uHalf * 1.35, 2.6, 0.1, '#9fb9d0', yaw);
      addSolid(collision, s.ring(backD - 1, backD + 4, -uHalf * 0.7, uHalf * 0.7), upTop + 0.2, upTop + 7.2, 'Bobby Dodd Stadium press box');
    }
    if (s.board) {
      // video board behind the south end zone, on two legs, facing the field
      const [bx, bz] = s.at(backD + 4, 0);
      const by = Math.max(s.top, terrain.heightAt(bx, bz));
      for (const u of [-9, 9]) {
        const [lx, lz] = s.at(backD + 4, u);
        S.boxUp(lx, by - 2, lz, 1.2, 16, 1.2, '#3b4148', yaw);
      }
      S.boxUp(bx, by + 12, bz, 30, 13, 1.6, '#1b2430', yaw);
      const [fx, fz] = s.at(backD + 3.15, 0);
      G.boxUp(fx, by + 13, fz, 27.5, 9, 0.1, '#1d4f7a', yaw);
      const [tx, tz] = s.at(backD + 3.05, 0);
      addText(G, 'TECH', tx, by + 15.2, tz, -s.oz, s.ox, 4.2, '#EAAA00', 0.2);
      addSolid(collision, s.ring(backD + 3.2, backD + 4.8, -15, 15), by + 12, by + 25, 'Bobby Dodd Stadium video board');
    }
  }

  // light towers on the four corners
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = cx + sx * ((fx1 - fx0) / 2 + 30);
    const z = cz + sz * ((fz1 - fz0) / 2 + 12);
    const by = collision.groundAt(x, z, Infinity);
    const h = Math.max(30, fy + 62 - by);
    S.cyl(x, by, z, 0.6, h, '#8d949b', 'cyl6');
    const yaw = Math.atan2(cx - x, cz - z);
    S.boxUp(x, by + h, z, 7.5, 4.5, 0.8, '#3b4148', yaw);
    // lamp bank faces the field
    const fx = x + Math.sin(yaw) * 0.45, fz = z + Math.cos(yaw) * 0.45;
    G.boxUp(fx, by + h + 0.4, fz, 7, 3.7, 0.1, '#fff6dc', yaw);
    collision.addCircle(x, z, 0.6, by + h, 'pole');
  }

  // goal posts at both end lines
  for (const z of [fz0 + 0.3, fz1 - 0.3]) {
    const g = terrain.heightAt(cx, z);
    S.cyl(cx, g, z, 0.14, 3.0, '#f2c400');
    S.box(cx, g + 3.0, z, 5.64, 0.18, 0.18, '#f2c400');
    for (const u of [-2.82, 2.82]) S.cyl(cx + u, g + 3.0, z, 0.08, 9.0, '#f2c400');
  }
  return { stadium: { x: cx, z: cz, fieldY: fy } };
}
