import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { pointInRing } from '../../core/math.js';
import { addRingBand, addSolid, edgeFacing } from './kit.js';

// Campus character pieces: Kendeda's solar canopy, McCamish Pavilion's dome, the Clough Commons
// roof garden, Crosland Tower's glass crown, bronze statues (Einstein, Dean Griffin, Bobby Dodd),
// the WREK radio mast, and the Holland plant stack with the Tech steam whistle.

const BRONZE = '#6e5330';
const BRONZE_DARK = '#4f3b22';

export function buildCampus(ctx) {
  kendeda(ctx);
  mcCamish(ctx);
  clough(ctx);
  crosland(ctx);
  klaus(ctx);
  crc(ctx);
  statues(ctx);
  wrek(ctx);
  return { whistle: holland(ctx) };
}

function kendeda(ctx) {
  const parts = ctx.buildings('Kendeda Building for Innovative Sustainable Design');
  if (!parts.length) return;
  const b = parts.reduce((a, c) => (c.area > a.area ? c : a));
  const site = ctx.site('kendeda');
  const S = site.solid;
  const pad = 2.5;
  const x0 = b.minX - pad, x1 = b.maxX + pad, z0 = b.minZ - pad, z1 = b.maxZ + pad;
  const y = b.top + 2.6;
  // steel frame + rows of dark photovoltaic panels
  S.boxUp(( x0 + x1) / 2, y - 0.35, (z0 + z1) / 2, x1 - x0, 0.35, z1 - z0, '#c9c9c4');
  for (let z = z0 + 0.9; z < z1 - 0.5; z += 1.75) S.boxUp((x0 + x1) / 2, y, z, x1 - x0 - 0.6, 0.12, 1.55, '#203a58');
  // slender columns on a grid around the edge; outside the footprint they run to the ground
  for (let x = x0 + 1; x <= x1 - 1 + 0.01; x += (x1 - x0 - 2) / 5) {
    for (const z of [z0 + 1, z1 - 1]) column(ctx, S, b, x, z, y);
  }
  for (let z = z0 + 1 + (z1 - z0 - 2) / 6; z < z1 - 1.5; z += (z1 - z0 - 2) / 6) {
    for (const x of [x0 + 1, x1 - 1]) column(ctx, S, b, x, z, y);
  }
  addSolid(ctx.collision, [x0, z0, x1, z0, x1, z1, x0, z1], y - 0.4, y + 0.15, 'Kendeda solar canopy');
}

function column(ctx, S, b, x, z, y) {
  const inside = pointInRing(x, z, b.ring);
  const y0 = inside ? b.top : ctx.terrain.heightAt(x, z);
  S.boxUp(x, y0, z, 0.22, y - y0 - 0.3, 0.22, '#d8d8d2');
  if (!inside) ctx.collision.addCircle(x, z, 0.15, y, 'pole');
}

function mcCamish(ctx) {
  const parts = ctx.buildings('Alexander Memorial Coliseum in McCamish Pavilion');
  if (!parts.length) return;
  // the round part is the arena: pick the most compact footprint
  const b = parts.reduce((a, c) => (c.area / (c.radius * c.radius) > a.area / (a.radius * a.radius) ? c : a));
  const r = Math.sqrt(b.area / Math.PI) + 0.5;
  const h = r * 0.24;
  const site = ctx.site('mccamish');
  const S = site.solid;
  const y = b.top;
  // the dome reads blue-grey metal in photos, ribbed, with a small drum and cap on top
  S.prim('dome', b.x, y, b.z, r * 2, h * 2, r * 2, '#9fb0bf');
  S.cyl(b.x, y - 0.6, b.z, r + 0.4, 0.9, '#8a9099');
  const ribs = 16;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    let px = b.x + Math.sin(a) * r, pz = b.z + Math.cos(a) * r, py = y;
    for (let k = 1; k <= 6; k++) {
      const t = (k / 6) * (Math.PI / 2);
      const rr = Math.cos(t) * r, yy = y + Math.sin(t) * h;
      const nx = b.x + Math.sin(a) * rr, nz = b.z + Math.cos(a) * rr;
      S.beam(px, py + 0.1, pz, nx, yy + 0.1, nz, 0.35, '#c9d2da');
      px = nx;
      pz = nz;
      py = yy;
    }
  }
  const lr = r * 0.16;
  S.cyl(b.x, y + h - 0.6, b.z, lr, 2.2, '#dfe4e8');
  site.glow.cyl(b.x, y + h, b.z, lr + 0.05, 0.9, '#cfe2f2'); // the drum's window band
  S.prim('dome', b.x, y + h + 1.6, b.z, lr * 2.2, lr * 0.8, lr * 2.2, '#b5c2cd');
  // stepped collision so you can land on the dome
  for (const [f, hh] of [[0.92, 0.38], [0.7, 0.72], [0.4, 0.93]]) {
    const ring = [];
    for (let i = 0; i < 16; i++) ring.push(b.x + Math.sin((i / 16) * Math.PI * 2) * r * f, b.z + Math.cos((i / 16) * Math.PI * 2) * r * f);
    addSolid(ctx.collision, ring, y - 1, y + h * hh, 'McCamish Pavilion dome', b.base);
  }
}

function clough(ctx) {
  const parts = ctx.buildings('G. Wayne Clough Undergraduate Learning Commons');
  if (!parts.length) return;
  const site = ctx.site('clough-roof', { shadow: false });
  const S = site.solid;
  let placed = 0;
  for (const b of parts) {
    for (let x = b.minX + 6; x < b.maxX - 4 && placed < 40; x += 9) {
      for (let z = b.minZ + 6; z < b.maxZ - 4 && placed < 40; z += 9) {
        const ok = [[0, 0], [4, 4], [-4, 4], [4, -4], [-4, -4]].every(([dx, dz]) => pointInRing(x + dx, z + dz, b.ring));
        if (!ok || Math.abs(ctx.collision.groundAt(x, z, Infinity) - b.top) > 0.3) continue;
        S.boxUp(x, b.top, z, 7, 0.45, 7, (placed % 3) ? '#5f8a3e' : '#6f9a48');
        if (placed % 2 === 0) S.prim('sphere', x + 1.5, b.top + 0.9, z - 1.2, 1.6, 1.3, 1.6, '#3f6e2f');
        placed++;
      }
    }
  }
  // photos: an upswept white roof canopy ("butterfly" wings on slim posts) over the atrium
  const b = parts.reduce((a, c) => (c.area > a.area ? c : a));
  const C = ctx.site('clough-canopy').solid;
  const along = b.maxZ - b.minZ > b.maxX - b.minX; // long axis north-south?
  const L = (along ? b.maxZ - b.minZ : b.maxX - b.minX) * 0.36;
  const W = (along ? b.maxX - b.minX : b.maxZ - b.minZ) * 0.42;
  for (const s of [-1, 1]) {
    const ox = along ? s * W * 0.45 : 0, oz = along ? 0 : s * W * 0.45;
    const y = b.top + 3.2;
    // wing tilts up toward its outer edge
    if (along) C.box(b.x + ox, y + 0.6, b.z, W * 0.95, 0.35, L, '#f4f4f1', 0, 0, -s * 0.22);
    else C.box(b.x, y + 0.6, b.z + oz, L, 0.35, W * 0.95, '#f4f4f1', 0, s * 0.22, 0);
    for (const t of [-0.4, 0.4]) {
      const px = b.x + (along ? ox : t * L), pz = b.z + (along ? t * L : oz);
      C.boxUp(px, b.top, pz, 0.3, y - b.top + 0.4, 0.3, '#d9dcdc');
    }
  }
}

function crosland(ctx) {
  const [b] = ctx.buildings('Dorothy Murray Crosland Tower');
  if (!b) return;
  const site = ctx.site('crosland');
  const S = site.solid;
  // photos: glass faces screened by full-height panels of pale horizontal louvres on slim frames,
  // and an open steel frame (posts + diagonal braces) standing above the roof line
  const LOUVRE = '#dfe3e6', FRAME = '#c4cbd0';
  for (const [dx, dz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
    const f = edgeFacing(b.ring, dx, dz);
    if (!f) continue;
    const yaw = Math.atan2(f.nx, f.nz);
    const panels = Math.max(2, Math.round(f.len / 9));
    for (let i = 0; i < panels; i++) {
      const u = (i + 0.5) / panels - 0.5;
      const px = f.mx + f.rx * u * f.len * 0.92 + f.nx * 0.9, pz = f.mz + f.rz * u * f.len * 0.92 + f.nz * 0.9;
      const w = (f.len * 0.92) / panels - 1.2;
      for (let y = b.base + 6; y < b.top + 3; y += 1.1) S.box(px, y, pz, w, 0.12, 0.5, LOUVRE, yaw, -0.5);
      for (const e of [-0.5, 0.5]) S.boxUp(px + f.rx * e * w, b.base + 5.5, pz + f.rz * e * w, 0.2, b.top + 4.5 - b.base - 5.5, 0.2, FRAME, yaw);
    }
  }
  const hx = (b.maxX - b.minX) / 2 - 2, hz = (b.maxZ - b.minZ) / 2 - 2;
  const H = 5;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) S.boxUp(b.x + sx * hx, b.top, b.z + sz * hz, 0.3, H, 0.3, FRAME);
  for (const sz of [-1, 1]) {
    S.box(b.x, b.top + H, b.z + sz * hz, hx * 2, 0.3, 0.3, FRAME);
    for (const sx of [-1, 1]) S.beam(b.x + sx * hx, b.top, b.z + sz * hz, b.x, b.top + H, b.z + sz * hz, 0.18, FRAME);
  }
  for (const sx of [-1, 1]) S.box(b.x + sx * hx, b.top + H, b.z, 0.3, 0.3, hz * 2, FRAME);
  addRingBand(S, b.ring, b.top - 0.5, 0.6, 0.3, 0.4, '#e1ded6');
}

function klaus(ctx) {
  const [b] = ctx.buildings('Christopher W. Klaus Advanced Computing Building');
  if (!b) return;
  const S = ctx.site('klaus', { shadow: false }).solid;
  // photos: the long curved (north-east) facade has a red-brick base, a pale stone band, then
  // glass with sun louvres, and a white louvred roof canopy cantilevering out over it
  const ARC = [0.7, -0.7];
  addRingBand(S, b.ring, b.base, 7.5, 0.2, 0.4, '#9c4a36', ARC, 0.2);
  addRingBand(S, b.ring, b.base + 7.5, 1.4, 0.3, 0.6, '#e4ded2', ARC, 0.2);
  for (let k = 0; k < 4; k++) addRingBand(S, b.ring, b.base + 10 + k * 2.8, 0.15, 0.6, 0.9, '#d9dee2', ARC, 0.2);
  addRingBand(S, b.ring, b.top - 0.2, 0.35, 4.2, 4.4, '#f1f1ee', ARC, 0.2);
  addRingBand(S, b.ring, b.top - 0.6, 0.4, 4.3, 0.3, '#d6d8d6', ARC, 0.2);
}

function crc(ctx) {
  const [b] = ctx.buildings('Campus Recreation Center');
  if (!b) return;
  const site = ctx.site('crc');
  const S = site.solid;
  // photos: white metal barrel-vault roofs stepping along the building, and the steel
  // frame of the 1996 Olympic diving tower standing above them
  const long = b.maxX - b.minX > b.maxZ - b.minZ;
  const span = long ? b.maxZ - b.minZ : b.maxX - b.minX;
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3;
    const x = long ? b.minX + (b.maxX - b.minX) * t : b.x;
    const z = long ? b.z : b.minZ + (b.maxZ - b.minZ) * t;
    const len = (long ? b.maxX - b.minX : b.maxZ - b.minZ) / 3 - 3;
    const w = span * (0.55 - i * 0.08);
    const y = ctx.collision.groundAt(x, z, Infinity);
    if (y < b.top - 0.5) continue; // only where the roof really is
    // a flattened horizontal cylinder half sunk into the roof
    if (long) S.prim('cyl', x, y - 0.5, z, 6, len, w, '#eef0f0', 0, 0, Math.PI / 2);
    else S.prim('cyl', x, y - 0.5, z, w, len, 6, '#eef0f0', 0, Math.PI / 2, 0);
  }
  // the diving tower frame
  const tx = long ? b.minX + (b.maxX - b.minX) * 0.62 : b.x + span * 0.15;
  const tz = long ? b.z + span * 0.15 : b.minZ + (b.maxZ - b.minZ) * 0.62;
  const ty = ctx.collision.groundAt(tx, tz, Infinity);
  const H = 13, w = 3.2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.boxUp(tx + sx * w / 2, ty, tz + sz * w / 2, 0.3, H, 0.3, '#9aa3aa');
  for (let h = 2.5; h <= H; h += 2.6) {
    S.box(tx, ty + h, tz - w / 2, w, 0.25, 0.25, '#9aa3aa');
    S.box(tx, ty + h, tz + w / 2, w, 0.25, 0.25, '#9aa3aa');
    S.box(tx - w / 2, ty + h, tz, 0.25, 0.25, w, '#9aa3aa');
    S.box(tx + w / 2, ty + h, tz, 0.25, 0.25, w, '#9aa3aa');
    S.beam(tx - w / 2, ty + h - 2.6, tz - w / 2, tx + w / 2, ty + h, tz - w / 2, 0.15, '#9aa3aa');
  }
  for (const h of [5, 8.5, 12]) S.boxUp(tx + w / 2 + 1.2, ty + h, tz, 3, 0.3, 1.6, '#e8e8e4');
  ctx.collision.addCircle(tx, tz, w * 0.7, ty + H, 'crc tower');
}

/** Low-poly bronze figure. Origin at the feet; faces +z rotated by yaw. */
function figure(S, x, y, z, yaw, { seated = false, scale = 1, hat = false } = {}) {
  const k = scale;
  const at = (u, w) => [x + (u * Math.cos(yaw) + w * Math.sin(yaw)) * k, z + (-u * Math.sin(yaw) + w * Math.cos(yaw)) * k];
  const part = (u, h, w, sx, sy, sz, color = BRONZE, pitch = 0) => {
    const [px, pz] = at(u, w);
    S.box(px, y + h * k, pz, sx * k, sy * k, sz * k, color, yaw, pitch);
  };
  if (seated) {
    part(-0.13, 0.25, 0.32, 0.16, 0.5, 0.16, BRONZE_DARK); // shins
    part(0.13, 0.25, 0.32, 0.16, 0.5, 0.16, BRONZE_DARK);
    part(-0.13, 0.52, 0.12, 0.18, 0.16, 0.5, BRONZE_DARK); // thighs
    part(0.13, 0.52, 0.12, 0.18, 0.16, 0.5, BRONZE_DARK);
    part(0, 0.9, -0.08, 0.48, 0.62, 0.3, BRONZE, -0.08); // torso (sweater)
    part(-0.3, 0.78, 0.08, 0.13, 0.5, 0.14, BRONZE, 0.7); // arms resting forward
    part(0.3, 0.78, 0.08, 0.13, 0.5, 0.14, BRONZE, 0.7);
    part(0, 0.66, 0.36, 0.34, 0.03, 0.26, '#8a7246'); // papers on the lap
    part(0, 1.33, -0.06, 0.24, 0.27, 0.25);
    part(0, 1.43, -0.1, 0.32, 0.16, 0.3, BRONZE_DARK); // famous hair
  } else {
    part(-0.11, 0.42, 0, 0.17, 0.84, 0.18, BRONZE_DARK);
    part(0.11, 0.42, 0, 0.17, 0.84, 0.18, BRONZE_DARK);
    part(0, 1.17, 0, 0.48, 0.68, 0.28);
    part(-0.31, 1.13, 0, 0.13, 0.66, 0.14, BRONZE, 0.08);
    part(0.31, 1.13, 0, 0.13, 0.66, 0.14, BRONZE, -0.08);
    part(0, 1.64, 0, 0.23, 0.27, 0.24);
    if (hat) {
      part(0, 1.8, 0, 0.42, 0.04, 0.42, BRONZE_DARK);
      part(0, 1.87, 0, 0.26, 0.14, 0.26, BRONZE_DARK);
    }
  }
}

function statues(ctx) {
  const { world, terrain, collision } = ctx;
  const site = ctx.site('statues');
  const S = site.solid;
  const facing = (x, z) => {
    // face the nearest footpath-ish open direction: toward Tech Green as a sensible default
    return Math.atan2(-77 - x, 115 - z);
  };
  const einstein = ctx.poi('Einstein Statue');
  if (einstein) {
    const { x, z } = einstein;
    const g = terrain.heightAt(x, z);
    const yaw = facing(x, z);
    const [bx, bz] = [x - Math.sin(yaw) * 0.25, z - Math.cos(yaw) * 0.25];
    S.boxUp(bx, g - 0.3, bz, 3.4, 0.75, 1.8, '#8d8a83', yaw); // granite bench-plinth
    S.boxUp(bx - Math.sin(yaw) * 0.55, g + 0.45, bz - Math.cos(yaw) * 0.55, 3.4, 0.9, 0.5, '#8d8a83', yaw);
    figure(S, x, g + 0.45, z, yaw, { seated: true, scale: 1.45 });
    collision.addCircle(x, z, 1.3, g + 2.2, 'statue');
    world.interact?.add({
      x: x + Math.sin(yaw) * 1.6,
      z: z + Math.cos(yaw) * 1.6,
      r: 2.6,
      label: 'Sit with Einstein',
      onUse: () => {
        bus.emit('toast', { text: '"Imagination is more important than knowledge." Einstein approves of your study break.', icon: '🧠', time: 4 });
        bus.emit('achievement', { id: 'sit-with-einstein', title: 'Relatively Relaxed', text: 'Sat with the Einstein statue', icon: '🧠' });
      },
    });
  }
  for (const [name, hat] of [['Dean Griffin Statue', true], ['Bobby Dodd Statue', true]]) {
    const p = ctx.poi(name);
    if (!p) continue;
    const g = terrain.heightAt(p.x, p.z);
    const yaw = facing(p.x, p.z);
    S.boxUp(p.x, g - 0.3, p.z, 1.6, 1.3, 1.6, '#b6b0a4', yaw);
    S.boxUp(p.x, g + 0.95, p.z, 1.75, 0.12, 1.75, '#c8c2b6', yaw);
    figure(S, p.x, g + 1.0, p.z, yaw, { scale: 1.2, hat });
    collision.addCircle(p.x, p.z, 0.9, g + 3.3, 'statue');
  }
}

function wrek(ctx) {
  const [b] = ctx.buildings('Wrek Transmitter & Tower');
  if (!b) return;
  const site = ctx.site('wrek', { shadow: false });
  const S = site.solid;
  // photo: a slim triangular lattice mast, silver below and red/white banded on its upper half,
  // beside the small transmitter hut. OSM maps the mast as its own node.
  const mast = ctx.world.data.props.find((p) => p.kind === 'mast' && Math.hypot(p.x - b.x, p.z - b.z) < 25);
  const x = mast ? mast.x : b.x, z = mast ? mast.z : b.z;
  const g = ctx.terrain.heightAt(x, z);
  const H = 64, r = 1.0, seg = 4;
  const legs = [0, 1, 2].map((k) => [x + Math.cos((k * 2 * Math.PI) / 3) * r, z + Math.sin((k * 2 * Math.PI) / 3) * r]);
  for (let y = 0; y < H; y += seg) {
    const col = y < H / 2 ? '#c9cdd1' : Math.floor((y - H / 2) / seg) % 2 ? '#f2f0ea' : '#c8342b';
    for (let k = 0; k < 3; k++) {
      const [ax, az] = legs[k], [cx, cz] = legs[(k + 1) % 3];
      S.beam(ax, g + y, az, ax, g + y + seg, az, 0.14, col);
      S.beam(ax, g + y, az, cx, g + y + seg, cz, 0.07, col);
    }
  }
  S.cyl(x, g + H, z, 0.12, 5, '#c8342b', 'cyl6');
  for (const y of [g + H * 0.5, g + H, g + H + 5]) site.glow.prim('sphere', x, y, z, 0.6, 0.6, 0.6, '#ff2a1f');
  ctx.collision.addCircle(x, z, r, g + H, 'mast');
  // while OSM still extrudes the hut to the mast's height, band its top half like the mast
  if (b.top - b.base > 15) {
    for (let i = 0; i < 6; i++) {
      const y0 = b.base + (b.top - b.base) * (0.5 + i / 12);
      addRingBand(S, b.ring, y0, (b.top - b.base) / 12, 0.12, 0.2, i % 2 ? '#f2f0ea' : '#c8342b');
    }
  }
}

function holland(ctx) {
  const { world, terrain } = ctx;
  const chimney = world.data.props.find((p) => p.kind === 'chimney');
  const [plant] = ctx.buildings('Holland Building');
  if (!chimney && !plant) return null;
  const site = ctx.site('holland');
  const S = site.solid;
  let sx, sz, sy;
  if (chimney) {
    const g = terrain.heightAt(chimney.x, chimney.z);
    // photos from Midtown: a slim tapering brown-brick stack, about twice the stadium's height
    const H = 50;
    S.prim('cyl', chimney.x, g + H * 0.25, chimney.z, 4.4, H * 0.5, 4.4, '#7e4434');
    S.prim('cyl', chimney.x, g + H * 0.72, chimney.z, 3.8, H * 0.46, 3.8, '#86493a');
    S.cyl(chimney.x, g + H - 1.6, chimney.z, 2.1, 1.6, '#4a3a33');
    S.cyl(chimney.x, g + H, chimney.z, 1.5, 0.05, '#1b1b1b');
    ctx.collision.addCircle(chimney.x, chimney.z, 2.1, g + H, 'chimney');
    sx = chimney.x;
    sz = chimney.z;
    sy = g + H;
  }
  if (plant) {
    // the whistle itself sits on the plant roof, nearest the stack
    const tx = sx ?? plant.x, tz = sz ?? plant.z;
    let wx = plant.x, wz = plant.z;
    let bd = Infinity;
    for (let i = 0; i < plant.ring.length; i += 2) {
      const d = Math.hypot(plant.ring[i] - tx, plant.ring[i + 1] - tz);
      if (d < bd) {
        bd = d;
        wx = plant.x + (plant.ring[i] - plant.x) * 0.8;
        wz = plant.z + (plant.ring[i + 1] - plant.z) * 0.8;
      }
    }
    S.cyl(wx, plant.top, wz, 0.12, 2.2, '#7c7f82', 'cyl6');
    S.cyl(wx, plant.top + 2.2, wz, 0.3, 0.9, '#c9a64a');
    sx = wx;
    sz = wz;
    sy = plant.top + 3.2;
  }

  // steam puffs: a few pooled translucent spheres
  const PUFFS = 10;
  const puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshLambertMaterial({ color: '#f4f4f2', transparent: true, opacity: 0.7, depthWrite: false }), PUFFS);
  puffs.name = 'holland:steam';
  puffs.frustumCulled = false;
  puffs.visible = false;
  ctx.group.add(puffs);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let blowT = -1; // seconds since the whistle started; < 0 = idle
  let lastHour = -1;

  const blow = () => {
    blowT = 0;
    bus.emit('whistle', {});
    bus.emit('sfx', { name: 'whistle', x: sx, z: sz, volume: 1 });
  };

  ctx.onUpdate((dt, t, night, w) => {
    const hour = w.sky ? w.sky.hour : -1;
    if (hour >= 0) {
      const mark = Math.floor(hour) + 55 / 60; // five to the hour
      const prev = lastHour;
      lastHour = hour;
      // fire once when the clock passes :55 (ignore big jumps from setHour / time skips)
      // (the real one marks every class change; at one game-hour a minute that is a lot of whistle, so every other hour)
      if (prev >= 0 && hour - prev > 0 && hour - prev < 0.25 && prev < mark && hour >= mark && hour > 7 && hour < 18 && Math.floor(hour) % 2 === 1) blow();
    }
    if (blowT < 0) return;
    blowT += dt;
    const life = 7;
    if (blowT > life) {
      blowT = -1;
      puffs.visible = false;
      return;
    }
    puffs.visible = true;
    for (let i = 0; i < PUFFS; i++) {
      // staggered puffs rise, drift east and swell
      const age = blowT - i * 0.35;
      const a = age > 0 && age < 4.5 ? age : 0;
      const s = a > 0 ? 0.6 + a * 0.9 : 0;
      v.set(sx + a * 1.4 + Math.sin(i * 1.7) * 0.4, sy + a * 2.6, sz + Math.cos(i * 2.3) * 0.5);
      m.compose(v, q, sc.set(s, s, s));
      puffs.setMatrixAt(i, m);
    }
    puffs.instanceMatrix.needsUpdate = true;
    puffs.material.opacity = 0.7 * Math.min(1, (life - blowT) / 2);
  });
  return { x: sx, z: sz, blow };
}
