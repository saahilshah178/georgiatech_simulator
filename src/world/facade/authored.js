import { ADDITIONS, AUTHORED } from '../../data/buildings/index.js';
import { makeBuilding } from '../data.js';
import { offsetRing, signedArea } from './mesh.js';

// Hand-authored building specs (src/data/buildings/*.js), looked up by name or by '#<map id>'.
//
// Besides the look (facade fields, roof, features: see docs/BUILDINGS.md) a spec can change the
// massing: `height` (eaves, metres above the floor line), `hidden`, and `parts`, extra volumes that
// stand on, in or beside the mapped footprint (a tower, a setback top floor, a glass atrium). Massing is
// applied to the building records before collision is built, so what you see is what you can stand on.

const byName = new Map();
const byId = new Map();
for (const [key, spec] of Object.entries(AUTHORED)) {
  if (key[0] === '#') byId.set(Number(key.slice(1)), spec);
  else byName.set(key, spec);
}

/** The authored spec for a building record, or undefined. */
export function authoredFor(b) {
  return b.spec || byId.get(b.id) || (b.name ? byName.get(b.name) : undefined);
}

const D2R = Math.PI / 180;

function partRing(p, parent) {
  if (p.ring) return Float64Array.from(p.ring);
  if (p.box) {
    const { at, w, d = w, yaw = 0 } = p.box;
    const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R);
    const out = [];
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) out.push(at[0] + lx * c + lz * s, at[1] - lx * s + lz * c);
    return Float64Array.from(out);
  }
  if (p.circle) {
    const { at, r, rz = r, n = 28, yaw = 0, from = 0, to = 360 } = p.circle;
    const out = [];
    const full = to - from >= 360;
    const steps = full ? n : Math.max(3, Math.round((n * (to - from)) / 360));
    const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R);
    for (let i = 0; i < (full ? steps : steps + 1); i++) {
      const a = (from + ((to - from) * i) / steps) * D2R;
      const lx = Math.sin(a) * r, lz = -Math.cos(a) * rz;
      out.push(at[0] + lx * c + lz * s, at[1] - lx * s + lz * c);
    }
    if (!full) out.push(at[0], at[1]);
    return Float64Array.from(out);
  }
  if (p.inset !== undefined && parent) {
    const r = offsetRing(parent.ring, -p.inset);
    // an inset deep enough to turn the outline inside out leaves nothing to build
    if (Math.sign(signedArea(r)) !== Math.sign(signedArea(parent.ring)) || Math.abs(signedArea(r)) < 12) return null;
    return Float64Array.from(r);
  }
  return null;
}

function groundUnder(ring, terrain, parent) {
  let lo = Infinity, hi = -Infinity, sum = 0, n = 0;
  for (let i = 0; i < ring.length; i += 2) {
    const h = terrain.heightAt(ring[i], ring[i + 1]);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
    sum += h;
    n++;
  }
  if (parent) return [Math.min(lo, parent.groundMin), parent.ground, Math.max(hi, parent.groundMax)];
  return [lo, sum / n, hi];
}

/**
 * Apply authored heights / hidden flags and add authored parts and free-standing additions as
 * building records of their own. Call once, after the terrain exists and before collision is built.
 */
export function applyAuthoredMassing(data, terrain) {
  const list = data.buildings;
  let nextId = -900000;
  const add = (p, parent, inherit) => {
    const ring = partRing(p, parent);
    if (!ring || ring.length < 6) {
      console.warn('[buildings] part with no usable outline', parent ? parent.name : p.name);
      return;
    }
    const { ring: _r, box: _b, circle: _c, inset: _i, height, minHeight = 0, name = null, kind, ...look } = p;
    const h = height ?? (parent ? parent.height : 8);
    list.push(makeBuilding({
      index: list.length,
      id: nextId--,
      name,
      kind: kind || (parent ? parent.kind : 'yes'),
      height: h,
      minHeight,
      ring,
      ground: groundUnder(ring, terrain, parent),
      partOf: parent || null,
      spec: { ...inherit, ...look },
    }));
  };
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const b = list[i];
    const a = authoredFor(b);
    if (!a) continue;
    if (a.height) {
      b.height = a.height;
      b.top = b.ground + a.height;
    }
    if (a.minHeight !== undefined) {
      b.minHeight = a.minHeight;
      b.bottom = a.minHeight ? b.ground + a.minHeight : -Infinity;
    }
    if (a.hidden) b.hidden = true;
    if (a.parts) {
      // a part starts from its parent's look (not its features or its own parts)
      const { parts, features, sides, height, minHeight, hidden, roofScreen, ...inherit } = a;
      for (const p of parts) add(p, b, inherit);
    }
  }
  for (const p of ADDITIONS) add(p, null, {});
}
