// Static parked cars: on the painted stall grid of surface lots (same layout maths as
// drawParkingStripes in world/ground.js) and a few along residential kerbs. Placed once; afterwards
// only the "drive any car" API changes them (a taken car is removed, a left car is parked with parkCar).
import { makeRng, pointInRing } from '../core/math.js';
import { TYPES } from './models.js';

const MAX_PARKED = 330;
const KERB_PARKED = 45;

function orientedBox(ring) {
  let best = 0, ux = 1, uz = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const dx = ring[i] - ring[j], dz = ring[i + 1] - ring[j + 1];
    const l = Math.hypot(dx, dz);
    if (l > best) {
      best = l;
      ux = dx / l;
      uz = dz / l;
    }
  }
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < n; i += 2) {
    const u = ring[i] * ux + ring[i + 1] * uz;
    const v = -ring[i] * uz + ring[i + 1] * ux;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  return { ux, uz, minU, maxU, minV, maxV };
}

const pickType = (rng) => {
  const r = rng();
  return r < 0.45 ? 0 : r < 0.75 ? 1 : r < 0.88 ? 2 : 3;
};

export function placeParkedCars(world, sim) {
  const rng = makeRng(2718);
  const { collision } = world;
  const stalls = [];
  for (const a of world.data.areas) {
    if (a.kind !== 'parking') continue;
    const ring = a.ring;
    const ob = orientedBox(ring);
    if (ob.maxU - ob.minU < 12 || ob.maxV - ob.minV < 8) continue;
    const toX = (u, v) => u * ob.ux - v * ob.uz;
    const toZ = (u, v) => u * ob.uz + v * ob.ux;
    // rows every 17.5 m: two 5.1 m stall rows back to back, stalls 2.7 m wide
    for (let v = ob.minV + 1.5; v < ob.maxV - 5; v += 17.5) {
      for (let row = 0; row < 2; row++) {
        const vc = v + 2.55 + row * 5.1;
        for (let u = ob.minU + 1; u + 2.7 < ob.maxU; u += 2.7) {
          const uc = u + 1.35;
          const x = toX(uc, vc), z = toZ(uc, vc);
          // whole stall inside the lot, not under a building
          if (!pointInRing(toX(uc, vc - 2.3), toZ(uc, vc - 2.3), ring) || !pointInRing(toX(uc, vc + 2.3), toZ(uc, vc + 2.3), ring)) continue;
          if (collision.buildingAt(x, z)) continue;
          // nose toward the aisle between the rows of the next block
          const fx = row === 0 ? -ob.uz : ob.uz;
          const fz = row === 0 ? ob.ux : -ob.ux;
          stalls.push({ x, z, yaw: Math.atan2(fx, fz) + (rng() < 0.15 ? Math.PI : 0) });
        }
      }
    }
  }
  // prefer lots near the middle of the map (campus), then thin to the budget
  const occupancy = Math.min(0.62, MAX_PARKED / Math.max(1, stalls.length) * 1.3);
  let placed = 0;
  for (const st of stalls) {
    if (placed >= MAX_PARKED) break;
    const central = Math.hypot(st.x - 100, st.z) < 900 ? 1 : 0.55;
    if (rng() > occupancy * central) continue;
    if (addCar(world, sim, rng, st.x, st.z, st.yaw)) placed++;
  }

  // a few along residential kerbs
  const g = world.graph.road;
  const res = g.edges.filter((e) => e.kind === 'residential' && !e.oneway && e.len > 40 && !e.bridge);
  let kerb = 0;
  for (let tries = 0; tries < 400 && kerb < KERB_PARKED; tries++) {
    const e = res[(rng() * res.length) | 0];
    if (!e) break;
    const d = 12 + rng() * (e.len - 24);
    const p = g.pointAt(e, d, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
    const side = rng() < 0.5 ? 1 : -1;
    const off = e.width / 2 + 1.0;
    const x = p.x - p.dz * off * side;
    const z = p.z + p.dx * off * side;
    if (collision.buildingAt(x, z) || collision.circlesNear(x, z, 2.6).length) continue;
    const yaw = Math.atan2(p.dx * side, p.dz * side);
    if (addCar(world, sim, rng, x, z, yaw)) kerb++;
  }
  return placed + kerb;
}

function addCar(world, sim, rng, x, z, yaw) {
  const t = pickType(rng);
  const T = TYPES[t];
  return !!parkCar(world, sim, t, x, null, z, yaw, T.colors[(rng() * T.colors.length) | 0]);
}

/**
 * Park a car of `type` at (x, z) facing yaw, with two collision circles along the body. `y` = null
 * sits it on the terrain (pitched to the slope); a number keeps that height (bridges, decks).
 * Returns the parked record (see VehicleSim.addParked) or null when that type's buffer is full.
 */
export function parkCar(world, sim, type, x, y, z, yaw, colour) {
  const T = TYPES[type];
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let pitch = 0;
  if (y == null) {
    const hf = world.terrain.heightAt(x + fx * 1.6, z + fz * 1.6);
    const hb = world.terrain.heightAt(x - fx * 1.6, z - fz * 1.6);
    y = (hf + hb) / 2 + 0.06;
    pitch = Math.atan((hf - hb) / 3.2);
  }
  const rec = sim.addParked(type, x, y, z, yaw, pitch, colour);
  if (!rec) return null;
  const k = T.hz * 0.5;
  rec.circles = [
    world.collision.addCircle(x + fx * k, z + fz * k, T.hw + 0.1, y + T.h, 'car'),
    world.collision.addCircle(x - fx * k, z - fz * k, T.hw + 0.1, y + T.h, 'car'),
  ];
  return rec;
}
