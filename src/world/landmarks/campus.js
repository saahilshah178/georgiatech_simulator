import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { pointInRing } from '../../core/math.js';
import { addRingBand, addSolid, rectRing } from './kit.js';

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
  S.prim('dome', b.x, y, b.z, r * 2, h * 2, r * 2, '#d7dad6');
  // gold rim + meridian ribs
  S.cyl(b.x, y - 0.6, b.z, r + 0.4, 0.9, '#B3A369');
  const ribs = 16;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    let px = b.x + Math.sin(a) * r, pz = b.z + Math.cos(a) * r, py = y;
    for (let k = 1; k <= 6; k++) {
      const t = (k / 6) * (Math.PI / 2);
      const rr = Math.cos(t) * r, yy = y + Math.sin(t) * h;
      const nx = b.x + Math.sin(a) * rr, nz = b.z + Math.cos(a) * rr;
      S.beam(px, py + 0.1, pz, nx, yy + 0.1, nz, 0.35, '#b9bcb8');
      px = nx;
      pz = nz;
      py = yy;
    }
  }
  S.cyl(b.x, y + h - 0.2, b.z, r * 0.08, 1.0, '#b9bcb8');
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
}

function crosland(ctx) {
  const [b] = ctx.buildings('Dorothy Murray Crosland Tower');
  if (!b) return;
  const site = ctx.site('crosland');
  // glass crown storey, inset from the parapet, lit at night
  const hx = (b.maxX - b.minX) / 2 - 4, hz = (b.maxZ - b.minZ) / 2 - 4;
  site.solid.boxUp(b.x, b.top, b.z, hx * 2, 4.2, hz * 2, '#8fb1c6');
  site.solid.boxUp(b.x, b.top + 4.2, b.z, hx * 2 + 1.2, 0.5, hz * 2 + 1.2, '#e1ded6');
  site.glow.boxUp(b.x, b.top + 1.1, b.z, hx * 2 + 0.08, 1.6, hz * 2 + 0.08, '#cfe4ff');
  addRingBand(site.solid, b.ring, b.top - 0.5, 0.6, 0.3, 0.4, '#e1ded6');
  addSolid(ctx.collision, rectRing(b.x, b.z, hx, hz), b.top - 1, b.top + 4.7, 'Crosland Tower crown', b.base);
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
  // aviation red/white bands + an antenna mast on top of the (solid) OSM tower prism
  const bands = 7;
  const h0 = b.base + 3;
  const step = (b.top - h0) / bands;
  for (let i = 0; i < bands; i++) {
    addRingBand(S, b.ring, h0 + i * step, step, 0.12, 0.2, i % 2 ? '#f2f0ea' : '#c8342b');
  }
  S.cyl(b.x, b.top, b.z, 0.25, 12, '#c8342b', 'cyl6');
  for (const y of [b.top + 0.4, b.top + 6, b.top + 12.2]) site.glow.prim('sphere', b.x, y, b.z, 0.7, 0.7, 0.7, '#ff2a1f');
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
    const H = 36;
    S.cyl(chimney.x, g, chimney.z, 1.9, H, '#8f4a37');
    S.cyl(chimney.x, g + H - 1.2, chimney.z, 2.15, 1.2, '#6d6d6a');
    S.cyl(chimney.x, g + H, chimney.z, 1.55, 0.05, '#1b1b1b');
    ctx.collision.addCircle(chimney.x, chimney.z, 1.9, g + H, 'chimney');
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
