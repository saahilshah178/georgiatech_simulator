import * as THREE from 'three';
import { KIND } from '../facade/mesh.js';
import { materialIndex } from '../facade/materials.js';

// Furniture and fittings for the walkable interiors, from boxes and cylinders like the building
// features. Every piece is laid out by one function that runs twice: once at boot with only a
// collider (the solid parts become collision boxes) and once, when the room first comes near, with
// chunk builders (the geometry). So what you see is what you bump into.
//
// Positions are in the interior's local frame (metres, see docs/INTERIORS.md). A piece faces +z of
// its own frame; `face: 'N'|'E'|'S'|'W'` (local compass) or `yaw` (degrees) turns it.

const D2R = Math.PI / 180;
const FACE = { S: 0, W: 90, N: 180, E: -90 };
const _col = new Map();
const col = (hex) => {
  let c = _col.get(hex);
  if (!c) _col.set(hex, (c = new THREE.Color(hex)));
  return c;
};

/** Places boxes in an interior's frame: into chunk builders (opaque `cb`, transparent `glass`) and/or a collider. */
export class Kit {
  constructor({ frame, floorY, cb = null, glass = null, collider = null, lowres = false }) {
    this.f = frame;
    this.y = floorY;
    this.cb = cb;
    this.glass = glass;
    this.collider = collider;
    this.lowres = lowres;
    this.plain = materialIndex('plain');
    this.place(0, 0, 0);
  }

  /** Put the next pieces at local (lx, lz), turned by yaw degrees. */
  place(lx, lz, yaw = 0) {
    const f = this.f;
    this.ox = f.ox + lx * f.c - lz * f.s;
    this.oz = f.oz + lx * f.s + lz * f.c;
    const a = f.yaw + yaw * D2R;
    this.ic = Math.cos(a);
    this.is = Math.sin(a);
    this.a = a;
    return this;
  }

  /** World x/z of the point (u, v) in the current piece's frame. */
  at(u, v) {
    return [this.ox + u * this.ic - v * this.is, this.oz + u * this.is + v * this.ic];
  }

  /**
   * A box centred at (u, v), standing on y0 (metres above the floor), w along u, d along v.
   * o: { layer, kind, glow, solid, glass }
   */
  box(u, v, y0, w, h, d, hex, o = {}) {
    const [x, z] = this.at(u, v);
    if (o.solid && this.collider) this.collider.addBox(x, z, this.ic, this.is, w / 2, d / 2, this.y + y0, this.y + y0 + h);
    const cb = o.glass ? this.glass : this.cb;
    if (!cb || o.ghost) return;
    const kind = o.glass ? KIND.GLASS : o.glow ? KIND.GLOW : KIND.SOLID;
    const layer = o.layer !== undefined ? materialIndex(o.layer) : this.plain;
    cb.box(x, this.y + y0, z, w, h, d, col(hex), layer, -this.a, kind, o.glow || 0);
  }

  /** An upright cylinder at (u, v) from y0, radius r. */
  cyl(u, v, y0, r, h, hex, o = {}) {
    const [x, z] = this.at(u, v);
    if (o.solid && this.collider) this.collider.addCircle(x, z, r, this.y + y0, this.y + y0 + h);
    if (!this.cb || o.ghost) return;
    const layer = o.layer !== undefined ? materialIndex(o.layer) : this.plain;
    this.cb.prim(o.prim || (this.lowres || r < 0.12 ? 'cyl8' : 'cyl'), x, this.y + y0 + h / 2, z, r * 2, h, r * 2, col(hex), layer, -this.a, o.glow ? KIND.GLOW : KIND.SOLID, o.glow || 0);
  }

  /** A cone or dome (plants) at (u, v) from y0. */
  blob(u, v, y0, r, h, hex, prim = 'cone') {
    if (!this.cb) return;
    const [x, z] = this.at(u, v);
    this.cb.prim(prim, x, this.y + y0 + (prim === 'dome' ? 0 : h / 2), z, r * 2, prim === 'dome' ? h * 2 : h, r * 2, col(hex), this.plain, -this.a);
  }
}

/** Turn an authored piece's facing into degrees. */
export function yawOf(it) {
  if (it.face && FACE[it.face] !== undefined) return FACE[it.face];
  return it.yaw || 0;
}

// ---------------------------------------------------------------------------------------------
// the pieces

function chair(k, hex) {
  if (k.lowres) {
    k.box(0, 0, 0, 0.44, 0.46, 0.44, hex);
    k.box(0, -0.2, 0.46, 0.44, 0.42, 0.05, hex);
    return;
  }
  const leg = '#2a2c2e';
  for (const [u, v] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) k.box(u, v, 0, 0.035, 0.43, 0.035, leg);
  k.box(0, 0, 0.43, 0.46, 0.05, 0.45, hex);
  k.box(0, -0.21, 0.48, 0.44, 0.4, 0.04, hex);
}

function stool(k, hex, h = 0.75) {
  k.cyl(0, 0, 0, 0.2, 0.03, '#2a2c2e');
  k.cyl(0, 0, 0.03, 0.03, h - 0.08, '#8a8d90');
  k.cyl(0, 0, h - 0.05, 0.19, 0.06, hex);
}

const PIECES = {
  rug(k, it) {
    k.box(0, 0, 0, it.w ?? 3, 0.012, it.d ?? 2, it.color || '#6b6259', { layer: 'carpet' });
  },
  sofa(k, it) {
    const w = it.w ?? 2.2, d = it.d ?? 0.9, back = it.back ?? 0.82, hex = it.color || '#55606a';
    k.box(0, 0, 0, w, Math.max(back, 0.5), d, hex, { solid: true, ghost: true });
    k.box(0, 0, 0, w - 0.08, 0.1, d - 0.08, '#262729');
    k.box(0, 0.08, 0.1, w - (w > 1.2 ? 0.32 : 0.3), 0.33, d - 0.18, hex);
    k.box(0, -d / 2 + 0.1, 0.1, w, back - 0.1, 0.2, hex);
    for (const s of [-1, 1]) k.box(s * (w / 2 - 0.08), 0, 0.1, 0.16, 0.5, d, hex);
  },
  chair(k, it) {
    chair(k, it.color || '#33393f');
  },
  stool(k, it) {
    stool(k, it.color || '#2f3134', it.h ?? 0.75);
  },
  table(k, it) {
    table(k, it);
  },
  desk(k, it) {
    // a reception desk: a raised transaction ledge to the front, the work top behind
    const w = it.w ?? 3, d = it.d ?? 0.8, hex = it.color || '#2d3034';
    k.box(0, 0, 0, w, 1.1, d, hex, { solid: true });
    k.box(0, d / 2 - 0.02, 0.1, w - 0.1, 0.85, 0.04, it.panel || '#a37a52');
    k.box(0, d / 2 - 0.1, 1.1, w + 0.06, 0.04, 0.3, it.top || '#d8d2c6');
    k.box(0, -d / 2 - 0.25, 0, w - 0.2, 0.75, 0.55, hex, { solid: true });
    k.box(0, -d / 2 - 0.25, 0.75, w - 0.16, 0.03, 0.6, it.top || '#d8d2c6');
    // two screens on the work top, facing the staff side
    for (const s of [-0.6, 0.6]) {
      k.box(s * w * 0.3, -d / 2 - 0.15, 0.78, 0.05, 0.3, 0.05, '#1d1f21');
      k.box(s * w * 0.3, -d / 2 - 0.13, 0.98, 0.56, 0.34, 0.03, '#1d1f21');
      k.box(s * w * 0.3, -d / 2 - 0.15, 1.0, 0.5, 0.29, 0.01, '#9fc2e6', { glow: 0.5 });
    }
  },
  counter(k, it) {
    const w = it.w ?? 3, d = it.d ?? 0.9, h = it.h ?? 0.95, hex = it.color || '#5a4636';
    k.box(0, 0, 0.1, w, h - 0.14, d, hex, { solid: true });
    k.box(0, -0.04, 0, w - 0.06, 0.1, d - 0.08, '#202224', { solid: true });
    k.box(0, 0, h - 0.04, w + 0.04, 0.04, d + 0.08, it.top || '#d9d6cf');
    if (it.guard && !k.lowres) {
      // a sneeze guard on posts, with a warm heat-lamp strip under its shelf
      for (const s of [-1, 1]) k.box(s * (w / 2 - 0.1), d / 2 - 0.2, h, 0.04, 0.55, 0.04, '#b8bbbe');
      k.box(0, d / 2 - 0.2, h + 0.25, w - 0.2, 0.42, 0.02, '#cfe3ea', { glass: true });
      k.box(0, -0.05, h + 0.55, w - 0.2, 0.03, d * 0.7, '#b8bbbe');
      k.box(0, -0.05, h + 0.52, w - 0.4, 0.02, 0.12, '#ffc27a', { glow: 0.9 });
      // pans of food in the counter top
      for (let i = 0; i < Math.floor((w - 0.4) / 0.65); i++) {
        const u = -w / 2 + 0.5 + i * 0.65;
        k.box(u, 0.05, h - 0.02, 0.5, 0.03, 0.32, ['#c98b3d', '#7da04a', '#e3c98f', '#a5462d'][i % 4]);
      }
    }
  },
  mailboxes(k, it) {
    const w = it.w ?? 3, h = it.h ?? 2, cols = it.cols ?? 12, rows = it.rows ?? 6, hex = it.color || '#b7b9bb';
    k.box(0, 0.18, 0, w, h + 0.2, 0.36, '#2e3033', { solid: true });
    if (k.lowres) {
      k.box(0, 0.37, 0.15, w - 0.1, h - 0.1, 0.02, hex);
      return;
    }
    const cw = (w - 0.1) / cols, rh = (h - 0.1) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const shade = (r + c) % 3 === 0 ? '#c4c6c8' : hex;
        k.box(-w / 2 + 0.05 + (c + 0.5) * cw, 0.37, 0.15 + r * rh + 0.01, cw - 0.025, rh - 0.025, 0.02, shade);
      }
    }
  },
  cooler(k, it) {
    const w = it.w ?? 2.4, h = it.h ?? 2.1;
    k.box(0, 0, 0, w, h, 0.75, '#2b2d30', { solid: true });
    k.box(0, 0.38, 0.12, w - 0.12, h - 0.4, 0.01, '#dfeefa', { glow: 0.55 });
    const doors = Math.max(1, Math.round(w / 0.75));
    for (let i = 1; i < doors; i++) k.box(-w / 2 + (i * w) / doors, 0.39, 0.12, 0.04, h - 0.4, 0.02, '#2b2d30');
    if (!k.lowres) {
      for (let s = 1; s < 5; s++) k.box(0, 0.39, 0.12 + ((h - 0.4) * s) / 5, w - 0.14, 0.02, 0.02, '#6d7176');
    }
  },
  board(k, it) {
    const w = it.w ?? 2, h = it.h ?? 1, y = it.y ?? 2.5;
    k.box(0, 0.03, y - 0.04, w + 0.08, h + 0.08, 0.05, '#1e2022');
    k.box(0, 0.06, y, w, h, 0.01, it.color || '#ffe2b0', { glow: it.glow ?? 0.75 });
    // a menu: a title band and rows of dishes (dark strips) with their prices
    if (it.lines && !k.lowres) {
      const ink = it.ink || '#2b2523';
      if (it.title) k.box(0, 0.068, y + h - 0.2, w - 0.16, 0.14, 0.004, it.title);
      const n = it.lines, step = (h - 0.36) / n;
      for (let i = 0; i < n; i++) {
        const yy = y + 0.1 + i * step, len = (w - 0.7) * (0.45 + 0.35 * (((i * 7) % 5) / 4));
        k.box(-w / 2 + 0.12 + len / 2, 0.068, yy, len, 0.05, 0.004, ink);
        k.box(w / 2 - 0.22, 0.068, yy, 0.2, 0.05, 0.004, ink);
      }
    }
  },
  panel(k, it) {
    // a plain block: wall cladding, a hood over a station, a back counter (`solid` to bump into)
    k.box(0, 0, it.y ?? 0, it.w ?? 1, it.h ?? 1, it.d ?? 0.05, it.color || '#9a6b45', { layer: it.mat, solid: !!it.solid });
  },
  oven(k, it) {
    // a pizza oven: a tiled dome on a block plinth, the fire in its mouth, a flue to the ceiling
    const r = it.r ?? 0.7, hex = it.color || '#b5562f';
    k.box(0, 0, 0, r * 2 + 0.2, 1.0, r * 2 + 0.2, '#3b3633', { solid: true });
    k.blob(0, 0, 1.0, r, r * 0.9, hex, 'dome');
    k.box(0, r * 0.86, 1.0, 0.62, 0.4, 0.14, '#1c1512');
    k.box(0, r * 0.86 + 0.08, 1.03, 0.46, 0.24, 0.01, '#ff9a3c', { glow: 1 });
    if (it.flue) k.cyl(0, -r * 0.2, 1.0 + r * 0.8, 0.13, it.flue, '#8f9296');
  },
  planter(k, it) {
    const r = it.r ?? 0.35, h = it.h ?? 0.55;
    k.cyl(0, 0, 0, r, h, it.pot || '#3a3c3f', { solid: true });
    k.cyl(0, 0, h - 0.02, r * 0.92, 0.03, '#3b2e22');
    const p = it.plant ?? 1.4;
    k.blob(0, 0, h, r * 1.25, p, it.leaf || '#3f6b3a');
    if (!k.lowres) k.blob(0.05, -0.05, h + p * 0.35, r * 0.9, p * 0.75, '#4d7a45');
  },
  bin(k, it) {
    k.box(0, 0, 0, 0.42, 0.9, 0.42, it.color || '#3d4146', { solid: true });
    k.box(0, 0, 0.9, 0.44, 0.04, 0.44, '#8f9296');
  },
  booth(k, it) {
    // two high-backed benches facing each other across a table, standing out from a wall
    const L = it.w ?? 1.6, hex = it.color || '#7a3a2e';
    k.box(0, L / 2, 0, 2.6, 1.15, L, hex, { solid: true, ghost: true });
    for (const s of [-1, 1]) {
      k.box(s * 1.05, L / 2, 0, 0.5, 0.45, L, '#2a2b2d');
      k.box(s * 1.0, L / 2, 0.45, 0.48, 0.1, L, hex);
      k.box(s * 1.24, L / 2, 0.45, 0.14, 0.7, L, hex);
    }
    k.box(0, L / 2, 0, 0.12, 0.72, 0.12, '#2a2c2e');
    k.box(0, L / 2, 0.72, 0.8, 0.04, L - 0.2, it.top || '#c9a57b');
  },
  column(k, it) {
    column(k, it);
  },
};

function column(k, it) {
  const h = it.h ?? 20;
  if (it.square) k.box(0, 0, 0, it.r * 2, h, it.r * 2, it.color || '#efeee9', { solid: true });
  else k.cyl(0, 0, 0, it.r ?? 0.3, h, it.color || '#efeee9', { solid: true });
}

function table(k, it) {
  const h = it.h ?? 0.75, top = it.top || '#c9a57b';
  const round = it.shape === 'round';
  const w = round ? (it.r ?? 0.45) * 2 : it.w ?? 1.2, d = round ? w : it.d ?? 0.8;
  if (round) {
    k.cyl(0, 0, h - 0.04, w / 2, 0.04, top, { solid: false });
    k.cyl(0, 0, 0, 0.05, h - 0.04, '#2a2c2e');
    k.cyl(0, 0, 0, 0.25, 0.03, '#2a2c2e');
  } else {
    k.box(0, 0, h - 0.04, w, 0.04, d, top);
    if (k.lowres || (w < 1.4 && d < 1.4)) {
      k.box(0, 0, 0, 0.08, h - 0.04, 0.08, '#2a2c2e');
      k.box(0, 0, 0, Math.min(w, d) * 0.6, 0.03, Math.min(w, d) * 0.6, '#2a2c2e');
    } else {
      for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(su * (w / 2 - 0.08), sv * (d / 2 - 0.08), 0, 0.05, h - 0.04, 0.05, '#2a2c2e');
    }
  }
  k.box(0, 0, 0, w, h, d, top, { solid: true, ghost: true });
  // seats round it: along both long sides
  const n = it.chairs ?? it.stools ?? 0;
  if (!n) return;
  const seat = it.stools ? (kk) => stool(kk, it.chairColor || '#2f3134', h > 0.85 ? 0.72 : 0.48) : (kk) => chair(kk, it.chairColor || '#33393f');
  const along = w >= d; // long axis along u?
  const L = along ? w : d, S = along ? d : w;
  const per = Math.ceil(n / 2);
  const save = [k.ox, k.oz, k.ic, k.is, k.a];
  for (let side = 0; side < 2; side++) {
    const cnt = side === 0 ? per : n - per;
    for (let i = 0; i < cnt; i++) {
      const t = ((i + 0.5) / cnt - 0.5) * L;
      const off = S / 2 + (it.stools ? 0.25 : 0.3);
      const u = along ? t : (side ? off : -off), v = along ? (side ? off : -off) : t;
      const [x, z] = [save[0] + u * save[2] - v * save[3], save[1] + u * save[3] + v * save[2]];
      // seats face the table
      const fyaw = along ? (side ? 180 : 0) : (side ? 90 : -90);
      k.ox = x; k.oz = z;
      const a = save[4] + fyaw * D2R;
      k.ic = Math.cos(a); k.is = Math.sin(a); k.a = a;
      seat(k);
    }
  }
  [k.ox, k.oz, k.ic, k.is, k.a] = save;
}

/** Lay out every authored piece (and column) of an interior spec with this kit. */
export function layFurniture(k, spec) {
  for (const c of spec.columns || []) {
    const g = c.grid;
    const pts = g ? [] : [c.at];
    if (g) for (let i = 0; i < g.n[0]; i++) for (let j = 0; j < g.n[1]; j++) pts.push([g.from[0] + i * g.every[0], g.from[1] + j * g.every[1]]);
    for (const p of pts) {
      k.place(p[0], p[1], 0);
      column(k, { ...c, h: c.h ?? spec.ceiling ?? 4 });
    }
  }
  for (const it of spec.furniture || []) {
    if (it.type === 'tables') {
      const g = it.grid;
      for (let i = 0; i < g.n[0]; i++) {
        for (let j = 0; j < g.n[1]; j++) {
          k.place(g.from[0] + i * g.every[0], g.from[1] + j * g.every[1], yawOf(it));
          table(k, it);
        }
      }
      continue;
    }
    const fn = PIECES[it.type];
    if (!fn) {
      console.warn(`[interiors] unknown furniture type "${it.type}" in ${spec.id}`);
      continue;
    }
    k.place(it.at[0], it.at[1], yawOf(it));
    fn(k, it);
  }
}
