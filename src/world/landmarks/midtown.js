import { addRingBand, addSolid, addText, edgeFacing, rectRing, textWidth } from './kit.js';

// Tech Square + Midtown dressing: the 5th Street Bridge pergolas, the George Tower | Scheller Tower
// twin-tower read, a TECH SQUARE gateway sign, Scheller signage, The Varsity's red V and trim,
// Bank of America Plaza's gold lattice crown + spire, and the Biltmore's rooftop masts and sign.

const STEEL = '#d9dad6';

export function buildMidtown(ctx) {
  fifthStreetBridge(ctx);
  georgeTower(ctx);
  techSquareSign(ctx);
  scheller(ctx);
  varsity(ctx);
  bankOfAmerica(ctx);
  biltmore(ctx);
  return null;
}

function fifthStreetBridge(ctx) {
  const { world, collision } = ctx;
  const road = world.data.roads.find((r) => r.bridge && /Fifth Street/i.test(r.name || ''));
  if (!road) return;
  const p = road.pts;
  let x0 = Infinity, x1 = -Infinity, zs = 0;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]);
    x1 = Math.max(x1, p[i]);
    zs += p[i + 1];
  }
  const zc = zs / (p.length / 2);
  const site = ctx.site('fifth-street-bridge', { shadow: false });
  const S = site.solid, G = site.glow;
  const deckY = (x, z) => collision.groundAt(x, z, Infinity);
  // pergolas over the two sidewalks (about 10 m either side of the road centreline)
  for (const side of [-1, 1]) {
    const zw = zc + side * 10.5;
    const xa = x0 + 9, xb = x1 - 9;
    const bays = Math.max(2, Math.round((xb - xa) / 5.5));
    for (let i = 0; i <= bays; i++) {
      const x = xa + ((xb - xa) * i) / bays;
      for (const e of [-1.7, 1.7]) {
        const y = deckY(x, zw + e);
        S.boxUp(x, y, zw + e, 0.22, 3.4, 0.22, STEEL);
      }
    }
    const yTop = deckY((xa + xb) / 2, zw) + 3.4;
    for (const e of [-1.7, 1.7]) S.box((xa + xb) / 2, yTop, zw + e, xb - xa + 0.4, 0.25, 0.2, STEEL);
    for (let x = xa; x <= xb; x += 1.1) S.box(x, yTop + 0.18, zw, 0.12, 0.12, 4.2, STEEL);
    // planters with low shrubs along the lawn strip, between pergola and road
    for (let x = xa + 4; x < xb - 2; x += 13) {
      const z = zc + side * 6.9;
      const y = deckY(x, z);
      S.boxUp(x, y, z, 3.2, 0.7, 1.3, '#b9b3a7');
      S.boxUp(x, y + 0.7, z, 2.9, 0.45, 1.0, '#4f7a3a');
    }
    // benches under the pergola
    for (let x = xa + 2.75; x < xb; x += 11) {
      const z = zw + side * 1.1;
      const y = deckY(x, z);
      S.boxUp(x, y + 0.42, z, 1.8, 0.08, 0.45, '#7a5a3c');
      S.boxUp(x, y, z, 1.6, 0.42, 0.3, '#3d3f42');
    }
    // lamp posts on the outer edge of the deck
    for (let x = xa; x <= xb; x += 16) {
      const z = zc + side * 13.2;
      const y = deckY(x, z);
      S.cyl(x, y, z, 0.09, 4.6, '#2e3236', 'cyl6');
      G.prim('sphere', x, y + 4.75, z, 0.45, 0.45, 0.45, '#ffe6b5');
    }
  }
}

function georgeTower(ctx) {
  const [b] = ctx.buildings('George Tower | Scheller Tower');
  if (!b) return;
  const { collision } = ctx;
  const site = ctx.site('george-tower');
  const S = site.solid, G = site.glow;
  const podium = b.base + 22;
  // podium cornice wrapping the base
  addRingBand(S, b.ring, podium, 1.2, 0.8, 1.2, '#d6d2c8');
  addRingBand(S, b.ring, b.base + 5.5, 0.6, 0.4, 0.6, '#d6d2c8');
  // split the block into two towers: a recessed dark "gap" across the middle of the long faces
  const midX = (b.minX + b.maxX) / 2;
  const north = edgeFacing(b.ring, 0, -1);
  const south = edgeFacing(b.ring, 0, 1);
  for (const f of [north, south]) {
    if (!f) continue;
    S.boxUp(midX, podium + 1.2, f.mz + f.nz * 0.15, 7, b.top - podium - 1.2, 0.5, '#26323d');
  }
  S.boxUp(midX, b.top, (b.minZ + b.maxZ) / 2, 7, 0.3, b.maxZ - b.minZ + 0.6, '#26323d');
  // west tower: low crown frame; east tower: extra glass storeys + taller crown
  const zc = (b.minZ + b.maxZ) / 2;
  const hz = (b.maxZ - b.minZ) / 2;
  const wx = (b.minX + midX - 3.5) / 2, wHalf = (midX - 3.5 - b.minX) / 2;
  const ex = (b.maxX + midX + 3.5) / 2, eHalf = (b.maxX - midX - 3.5) / 2;
  crown(S, G, wx, zc, wHalf, hz, b.top, 4.5);
  const extra = 15;
  S.boxUp(ex, b.top, zc, eHalf * 2 - 4, extra, hz * 2 - 4, '#7f97ab');
  for (let y = b.top + 3.7; y < b.top + extra; y += 3.7) S.boxUp(ex, y, zc, eHalf * 2 - 3.8, 0.35, hz * 2 - 3.8, '#c9ced2');
  crown(S, G, ex, zc, eHalf - 2, hz - 2, b.top + extra, 6);
  addSolid(collision, rectRing(ex, zc, eHalf - 2, hz - 2), b.top - 1, b.top + extra, 'George Tower', b.base);
}

/** Open rooftop crown: perimeter fins + a lit band. */
function crown(S, G, x, z, hx, hz, y, h) {
  for (const [sx, sz, lx, lz] of [[0, -1, hx * 2, 0.4], [0, 1, hx * 2, 0.4], [-1, 0, 0.4, hz * 2], [1, 0, 0.4, hz * 2]]) {
    S.boxUp(x + sx * hx, y + h - 1, z + sz * hz, lx, 1, lz, '#e2e2dc');
    G.boxUp(x + sx * (hx + 0.05), y + h - 1.6, z + sz * (hz + 0.05), lx, 0.35, lz, '#eaf2ff');
  }
  const fins = Math.round((hx * 2) / 3);
  for (let i = 0; i <= fins; i++) {
    const fx = x - hx + (i * hx * 2) / fins;
    for (const sz of [-1, 1]) S.boxUp(fx, y, z + sz * hz, 0.35, h, 0.6, '#e2e2dc');
  }
}

function freeSpot(world, x, z, radius = 14) {
  const blocked = world.vegetation?.blocked;
  if (!blocked) return [x, z];
  for (let r = 0; r <= radius; r += 1.5) {
    for (let a = 0; a < 12; a++) {
      const px = x + Math.cos(a * 0.52) * r, pz = z + Math.sin(a * 0.52) * r;
      if (!blocked(px, pz) && !world.collision.buildingAt(px, pz)) return [px, pz];
    }
  }
  return [x, z];
}

function techSquareSign(ctx) {
  const { world, terrain } = ctx;
  // 5th St & Spring St: find the intersection of the two named roads
  const fifth = world.data.roads.filter((r) => /^Fifth Street/i.test(r.name || '') && !r.bridge);
  const spring = world.data.roads.filter((r) => /^Spring Street/i.test(r.name || ''));
  let best = null, bd = Infinity;
  for (const a of fifth) {
    for (let i = 0; i < a.pts.length; i += 2) {
      for (const b of spring) {
        for (let j = 0; j < b.pts.length; j += 2) {
          const d = Math.hypot(a.pts[i] - b.pts[j], a.pts[i + 1] - b.pts[j + 1]);
          if (d < bd) {
            bd = d;
            best = [a.pts[i], a.pts[i + 1]];
          }
        }
      }
    }
  }
  if (!best || bd > 25) best = [694, -133];
  glassProws(ctx, best);
  // on the south-east corner (Tech Square side), facing the intersection
  const [x, z] = freeSpot(world, best[0] + 14, best[1] + 12);
  const g = terrain.heightAt(x, z);
  const site = ctx.site('tech-square-sign', { shadow: false });
  const yaw = Math.atan2(best[0] - x, best[1] - z);
  const S = site.solid;
  const w = 10;
  S.boxUp(x, g - 0.5, z, w + 0.8, 1.1, 1.6, '#b9b1a3', yaw);
  S.boxUp(x, g + 0.6, z, w, 2.6, 0.7, '#003057', yaw);
  S.boxUp(x, g + 3.2, z, w, 0.25, 0.75, '#B3A369', yaw);
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  for (const s of [1, -1]) {
    const size = Math.min(1.3, ((w - 0.8) * 6) / (5.6 * 11));
    // r = (n.z, -n.x) for the face whose normal is s*(nx,nz)
    addText(site.glow, 'TECH SQUARE', x + nx * s * 0.36, g + 1.25, z + nz * s * 0.36, s * nz, -s * nx, size, '#EAAA00', 0.08);
  }
  world.collision.addCircle(x, z, 1.2, g + 3.3, 'sign');
}

/**
 * Tech Square's signature: tall curved-glass "prows" on the brick buildings' corners at 5th & Spring
 * (photos), each rising a few metres past the roof with a raked top.
 */
function glassProws(ctx, [ix, iz]) {
  const site = ctx.site('tech-square-prows', { shadow: false });
  const S = site.solid, G = site.glow;
  for (const name of ['Scheller College of Business', 'Georgia Tech Hotel & Conference Center']) {
    const [b] = ctx.buildings(name);
    if (!b) continue;
    // the footprint corner nearest the intersection
    let cx = b.x, cz = b.z, bd = Infinity;
    for (let i = 0; i < b.ring.length; i += 2) {
      const d = Math.hypot(b.ring[i] - ix, b.ring[i + 1] - iz);
      if (d < bd) {
        bd = d;
        cx = b.ring[i];
        cz = b.ring[i + 1];
      }
    }
    if (bd > 60) continue;
    // pull the prow inside the corner a little and face it at the intersection
    const dx = ix - cx, dz = iz - cz, dl = Math.hypot(dx, dz) || 1;
    const x = cx - (dx / dl) * 3.5, z = cz - (dz / dl) * 3.5;
    const yaw = Math.atan2(dx, dz);
    const y0 = b.base, top = b.top + 7;
    const W = 11, D = 7;
    for (let k = 0; k < 3; k++) {
      // three stacked glass slabs, each narrower: a cheap curve
      const w = W - k * 2.6, d = D - k * 1.2, h = top - y0 - k * 2.2;
      S.boxUp(x + (dx / dl) * k * 0.9, y0, z + (dz / dl) * k * 0.9, w, h, d, k ? '#9cc4cd' : '#86adb9', yaw);
    }
    for (let y = y0 + 4; y < top - 3; y += 3.6) S.box(x + (dx / dl) * 2.0, y, z + (dz / dl) * 2.0, W - 4.6, 0.18, D - 1.4, '#eef2f2', yaw);
    // raked white blade on top
    S.box(x, top + 1.2, z, W + 0.6, 0.4, D + 0.6, '#f1f2f0', yaw, -0.32);
    // lit glass edge at night
    G.box(x + (dx / dl) * (D / 2 + 0.05), top - 1.5, z + (dz / dl) * (D / 2 + 0.05), W - 1, 0.3, 0.1, '#eaf6ff', yaw);
    addSolid(ctx.collision, rectRing(x, z, W / 2, D / 2, yaw), -Infinity, top + 1, `${name} glass prow`, y0);
  }
}

function scheller(ctx) {
  const [b] = ctx.buildings('Scheller College of Business');
  if (!b) return;
  const f = edgeFacing(b.ring, 0, -1);
  if (!f) return;
  const site = ctx.site('scheller', { shadow: false });
  const size = Math.min(2.4, (f.len * 0.8 * 6) / (8 * 5.6));
  const x = f.mx + f.nx * 0.05, z = f.mz + f.nz * 0.05;
  addText(site.glow, 'SCHELLER', x, b.top - size - 1.2, z, f.rx, f.rz, size, '#ffffff', 0.2);
  const small = Math.min(1.0, (f.len * 0.8 * 6) / (19 * 5.6));
  addText(site.glow, 'COLLEGE OF BUSINESS', x, b.top - size - 2.4 - small, z, f.rx, f.rz, small, '#EAAA00', 0.15);
}

function varsity(ctx) {
  const [b] = ctx.buildings('The Varsity');
  if (!b) return;
  const site = ctx.site('varsity');
  const S = site.solid, G = site.glow;
  const RED = '#c8102e';
  // red roof-edge trim with a white pin-stripe
  addRingBand(S, b.ring, b.top - 1.3, 1.5, 0.25, 0.5, RED);
  addRingBand(S, b.ring, b.top - 1.6, 0.3, 0.3, 0.55, '#f4f1ea');
  const f = edgeFacing(b.ring, 0, -1); // North Avenue side
  if (f) {
    const size = Math.min(1.0, (f.len * 0.85 * 6) / (11 * 5.6));
    addText(G, 'THE VARSITY', f.mx + f.nx * 0.3, b.top - 1.2, f.mz + f.nz * 0.3, f.rx, f.rz, size, '#ffffff', 0.1);
  }
  // the giant red V on a pylon above the North Avenue corner
  const vx = f ? f.mx - f.rx * f.len * 0.3 - f.nx * 3 : b.x;
  const vz = f ? f.mz - f.rz * f.len * 0.3 - f.nz * 3 : b.z;
  const yaw = f ? Math.atan2(f.nx, f.nz) : 0;
  const y0 = b.top;
  S.boxUp(vx, y0, vz, 0.5, 4, 0.5, '#5b5f63', yaw);
  const vy = y0 + 4;
  const H = 7.5, W = 6.5;
  const rx = f ? f.rx : 1, rz = f ? f.rz : 0;
  for (const sgn of [-1, 1]) {
    const tx = vx + rx * sgn * W / 2, tz = vz + rz * sgn * W / 2;
    G.beam(vx, vy, vz, tx, vy + H, tz, 1.5, '#e01b35', 0.6);
    S.beam(vx - (f ? f.nx : 0) * 0.35, vy - 0.2, vz - (f ? f.nz : 0) * 0.35, tx - (f ? f.nx : 0) * 0.35, vy + H + 0.2, tz - (f ? f.nz : 0) * 0.35, 1.9, '#f4f1ea', 0.3);
  }
  ctx.collision.addCircle(vx, vz, 0.5, vy + H, 'sign');
}

function bankOfAmerica(ctx) {
  const [b] = ctx.buildings('Bank of America Plaza');
  if (!b) return;
  const site = ctx.site('boa-plaza', { shadow: false });
  const G = site.glow, S = site.solid;
  const GOLD = '#d9ad48';
  const x = b.x, z = b.z;
  // the tower is a square set at 45 degrees (a diamond in plan), so the crown is too
  const half = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 / Math.SQRT2 + 0.4;
  const c = Math.SQRT1_2;
  const px = (u, w) => x + (u - w) * c, pz = (u, w) => z + (u + w) * c;
  const y0 = b.top;
  const rh = b.roofHeight || 27;
  const apex = y0 + rh;
  // open gold lattice over the pyramid: horizontal rings + ribs converging on the apex
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const t = i / levels;
    const h = half * (1 - t) + 0.3;
    const y = y0 + rh * t;
    for (const [u, w] of [[0, -h], [0, h], [-h, 0], [h, 0]]) {
      const along = u === 0; // ring side runs along u
      G.box(px(u, w), y, pz(u, w), along ? h * 2 : 0.35, 0.35, along ? 0.35 : h * 2, GOLD, -Math.PI / 4);
    }
  }
  const ribs = 6;
  for (let k = 0; k <= ribs; k++) {
    const v = -half + (2 * half * k) / ribs;
    for (const [u, w] of [[v, -half], [v, half], [-half, v], [half, v]]) {
      G.beam(px(u, w), y0, pz(u, w), px(u * 0.04, w * 0.04), apex, pz(u * 0.04, w * 0.04), 0.35, GOLD);
    }
  }
  // obelisk spire on the apex
  S.box(x, apex + 1, z, 2.6, 2, 2.6, '#bfa25a');
  G.prim('pyr', x, apex + 2 + 14, z, 2.2, 28, 2.2, GOLD);
  G.prim('sphere', x, apex + 30.3, z, 0.6, 0.6, 0.6, '#ff4040');
}

function biltmore(ctx) {
  const parts = ctx.buildings('The Biltmore');
  if (!parts.length) return;
  const b = parts.reduce((a, c) => (c.top > a.top ? c : a));
  const site = ctx.site('biltmore', { shadow: false });
  const S = site.solid, G = site.glow;
  // masts at the two ends of the tall wing (long axis ~ north-south)
  const x = (b.minX + b.maxX) / 2;
  const z0 = b.minZ + 8, z1 = b.maxZ - 8;
  for (const z of [z0, z1]) {
    const y = ctx.collision.groundAt(x, z, Infinity);
    const H = 24, r = 1.1;
    const pts = [0, 1, 2].map((k) => [x + Math.cos((k * 2 * Math.PI) / 3) * r, z + Math.sin((k * 2 * Math.PI) / 3) * r]);
    // legs taper toward the top, painted in red/white aviation bands (photos from 5th Street)
    const bands = 8;
    for (const [px, pz] of pts) {
      for (let i = 0; i < bands; i++) {
        const k0 = 1 - (i / bands) * 0.75, k1 = 1 - ((i + 1) / bands) * 0.75;
        S.beam(x + (px - x) * k0, y + (H * i) / bands, z + (pz - z) * k0, x + (px - x) * k1, y + (H * (i + 1)) / bands, z + (pz - z) * k1, 0.16, i % 2 ? '#f2f0ea' : '#c8342b');
      }
    }
    for (let h = 2; h < H; h += 2.6) {
      const k1 = 1 - (h / H) * 0.75;
      for (let k = 0; k < 3; k++) {
        const a = pts[k], c = pts[(k + 1) % 3];
        S.beam(x + (a[0] - x) * k1, y + h, z + (a[1] - z) * k1, x + (c[0] - x) * k1, y + h + 1.3, z + (c[1] - z) * k1, 0.1, '#d6d6d0');
      }
    }
    G.prim('sphere', x, y + H + 0.3, z, 0.6, 0.6, 0.6, '#ff3b30');
    ctx.collision.addCircle(x, z, 1.0, y + H, 'mast');
  }
  // rooftop BILTMORE sign facing west (toward campus / the Connector)
  const f = edgeFacing(b.ring, -1, 0);
  const size = 3.2;
  const yS = b.top + 1;
  const sx = f ? f.mx + f.nx * -1.5 : b.minX + 1.5;
  const sz = (b.minZ + b.maxZ) / 2;
  const w = textWidth('BILTMORE', size);
  S.boxUp(sx + 0.6, yS - 1, sz, 0.4, size + 1.6, w + 2, '#2b2b2b');
  addText(G, 'BILTMORE', sx, yS, sz, 0, 1, size, '#ff4a3d', 0.3);
}
