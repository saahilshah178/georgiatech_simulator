import * as THREE from 'three';
import { ChunkBuilder, KIND } from '../facade/mesh.js';
import { materialIndex } from '../facade/materials.js';
import { Kit, layFurniture } from './furniture.js';

// The geometry of one interior, built the first time the camera comes near it: one opaque mesh
// (floor, ceiling, linings, door reveals, lights, furniture) and one transparent mesh (the glass
// over the stretches of outer wall the room is seen through, sliding door leaves, sneeze guards).

/** @returns {{opaque: ChunkBuilder, glass: ChunkBuilder}} */
export function buildInterior(I, { lowres = false } = {}) {
  const cb = new ChunkBuilder();
  const glass = new ChunkBuilder();
  const spec = I.spec;
  const fin = spec.finish || {};
  const { floorY, ceilY, ring } = I;
  const plain = materialIndex('plain');

  // floor, ceiling and wall linings of the room and of each wing
  shell(cb, ring, I.edges, floorY, ceilY, fin);
  const ceil = fin.ceiling || {};
  for (const a of I.areas.slice(1)) {
    const w = a.spec;
    const wf = w.finish || {};
    const doors = (w.doors || []).map((d) => doorOn(I.frame, a, d)).filter(Boolean);
    shell(cb, a.ring, a.edges, floorY, a.ceilY, wf, doors);
    for (const d of doors) alcove(cb, glass, d, floorY, wf);
    // a painted frame round the opening onto the main room
    for (const e of a.edges) {
      if (e.type !== 'open') continue;
      const yaw = Math.atan2(-e.dz, e.dx), fc = col(wf.doorFrame || '#a9a49b'), H = a.ceilY - floorY;
      for (const t of [0.04, e.len - 0.04]) cb.box(e.ax + e.dx * t, floorY, e.az + e.dz * t, 0.08, H, 0.3, fc, plain, yaw);
      cb.box((e.ax + e.bx) / 2, a.ceilY - 0.08, (e.az + e.bz) / 2, e.len, 0.1, 0.3, fc, plain, yaw);
    }
    // round downlights in the ceiling, along lines
    const k = new Kit({ frame: I.frame, floorY, cb, lowres });
    for (const L of w.downlights || []) {
      const [x0, z0] = L.from, [x1, z1] = L.to;
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / (L.every || 3)));
      for (let i = 0; i <= n; i++) {
        k.place(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, 0);
        k.cyl(0, 0, a.ceilY - floorY - 0.02, 0.11, 0.02, L.color || '#fff6e8', { glow: 1, prim: 'cyl8' });
      }
    }
    layFurniture(new Kit({ frame: I.frame, floorY, cb, glass, lowres }), w);
  }

  // timber slats under the ceiling, across the room's short way
  if (ceil.slats && !lowres) {
    const sl = ceil.slats;
    const ex = I.edges;
    // the slats run parallel to the room's longest edge
    let long = ex[0];
    for (const e of ex) if (e.len > long.len) long = e;
    const ux = long.dx, uz = long.dz, px = -uz, pz = ux;
    let lo = Infinity, hi = -Infinity, alo = Infinity, ahi = -Infinity;
    for (let i = 0; i < ring.length; i += 2) {
      const p = ring[i] * px + ring[i + 1] * pz, a = ring[i] * ux + ring[i + 1] * uz;
      lo = Math.min(lo, p); hi = Math.max(hi, p); alo = Math.min(alo, a); ahi = Math.max(ahi, a);
    }
    const sc = col(sl.color || '#b98d5f');
    const timber = materialIndex('timber');
    const yaw = Math.atan2(-uz, ux);
    for (let p = lo + (sl.every || 0.3) / 2; p < hi; p += sl.every || 0.3) {
      const a = (alo + ahi) / 2;
      const x = ux * a + px * p, z = uz * a + pz * p;
      cb.box(x, ceilY - 0.14, z, ahi - alo - 0.04, 0.12, 0.05, sc, timber, yaw);
    }
  }

  // pendant lights on a grid over the room
  const pend = spec.pendants;
  if (pend) {
    const f = I.frame;
    let lx0 = Infinity, lx1 = -Infinity, lz0 = Infinity, lz1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) {
      const dx = ring[i] - f.ox, dz = ring[i + 1] - f.oz;
      const lx = dx * f.c + dz * f.s, lz = -dx * f.s + dz * f.c;
      lx0 = Math.min(lx0, lx); lx1 = Math.max(lx1, lx); lz0 = Math.min(lz0, lz); lz1 = Math.max(lz1, lz);
    }
    const [ex, ez] = pend.every, [mx, mz] = pend.margin || [1, 1];
    const nx = Math.max(1, Math.floor((lx1 - lx0 - 2 * mx) / ex) + 1), nz = Math.max(1, Math.floor((lz1 - lz0 - 2 * mz) / ez) + 1);
    const sx = (lx1 + lx0) / 2 - ((nx - 1) * ex) / 2, sz = (lz1 + lz0) / 2 - ((nz - 1) * ez) / 2;
    const k = new Kit({ frame: f, floorY, cb, lowres });
    const drop = pend.drop ?? 1.5, size = pend.size ?? 0.45, H = ceilY - floorY;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        k.place(sx + i * ex, sz + j * ez, 0);
        if (pend.shape === 'tube') {
          // a hanging vertical light tube, at one of three heights
          const len = pend.len ?? 1.2, y = H - drop - ((i * 2 + j) % 3) * 0.55;
          if (!lowres) k.box(0, 0, y + len, 0.012, H - y - len, 0.012, '#1b1c1e');
          k.cyl(0, 0, y, 0.04, len, pend.color || '#ffdcae', { glow: 1.0, prim: 'cyl8' });
          continue;
        }
        const y = H - drop;
        if (pend.shape === 'drum') {
          // a fabric drum shade with a glowing disc under it
          if (!lowres) k.box(0, 0, y + 0.4, 0.015, drop - 0.4, 0.015, '#1b1c1e');
          k.cyl(0, 0, y + 0.02, size / 2, 0.38, pend.shade || '#d9c4a3');
          k.cyl(0, 0, y, size / 2 - 0.04, 0.03, pend.color || '#ffdcae', { glow: 1.0 });
          continue;
        }
        if (!lowres) {
          k.box(0, 0, y + 0.2, 0.015, drop - 0.2, 0.015, '#1b1c1e');
          k.cyl(0, 0, y + 0.05, size / 2, 0.16, '#1f2022', { prim: 'cyl8' });
        }
        k.cyl(0, 0, y, size / 2 - 0.03, 0.05, pend.color || '#ffdcae', { glow: 1.0, prim: 'cyl8' });
      }
    }
  }

  // doorways: a slim frame on the inside, a threshold, the sliding leaves parked either side
  const frameC = col('#2b2f34'), sillC = col('#56595c');
  const glassC = col(spec.glazing?.glass || fin.glass || '#9bb3bf');
  for (const o of I.openings) {
    const yaw = Math.atan2(-o.uz, o.ux); // box x along the wall
    const at = (s, n) => [o.x + o.ux * s - o.nx * n, o.z + o.uz * s - o.nz * n];
    for (const s of [-1, 1]) {
      const [x, z] = at(s * (o.w / 2 + 0.05), 0.1);
      cb.box(x, floorY, z, 0.1, o.h, 0.18, frameC, plain, yaw);
    }
    {
      const [x, z] = at(0, 0.1);
      cb.box(x, floorY + o.h, z, o.w + 0.2, 0.12, 0.18, frameC, plain, yaw);
      const [tx, tz] = at(0, (o.depth - 0.4) / 2);
      cb.box(tx, floorY - 0.3, tz, o.w, 0.3, o.depth + 0.4 + 0.02, sillC, plain, yaw);
      // a mat inside the door
      const [mx, mz] = at(0, o.depth + 0.8);
      cb.box(mx, floorY, mz, Math.min(o.w - 0.4, 2.4), 0.012, 1.2, col('#3b3936'), materialIndex('carpet'), yaw);
    }
    for (const s of [-1, 1]) {
      const [x, z] = at(s * (o.w * 0.75 + 0.02), 0.2);
      glass.box(x, floorY, z, o.w / 2, o.h - 0.02, 0.04, glassC, 0, yaw, KIND.GLASS, 0);
      cb.box(x, floorY, z, o.w / 2, 0.08, 0.06, frameC, plain, yaw);
      const [hx, hz] = at(s * (o.w * 0.75 + 0.02), 0.2);
      cb.box(hx, floorY + o.h - 0.1, hz, o.w / 2, 0.08, 0.06, frameC, plain, yaw);
    }
  }

  // the glass over the stretches of outer wall the room shows through
  for (const sp of I.see) {
    const pieces = [[0, sp.len, floorY, ceilY]];
    for (const o of I.openings) {
      const t = (o.x - sp.ax) * sp.dx + (o.z - sp.az) * sp.dz;
      const d = (o.x - sp.ax) * sp.nx + (o.z - sp.az) * sp.nz;
      if (Math.abs(d) > 0.3 || t < -o.w / 2 || t > sp.len + o.w / 2) continue;
      const p = pieces.pop();
      pieces.push([p[0], t - o.w / 2, floorY, ceilY], [t - o.w / 2, t + o.w / 2, floorY + o.h, ceilY], [t + o.w / 2, p[1], floorY, ceilY]);
    }
    for (const [t0, t1, y0, y1] of pieces) {
      if (t1 - t0 < 0.02 || y1 - y0 < 0.02) continue;
      const a = [sp.ax + sp.dx * t0 - sp.nx * 0.015, 0, sp.az + sp.dz * t0 - sp.nz * 0.015];
      const b = [sp.ax + sp.dx * t1 - sp.nx * 0.015, 0, sp.az + sp.dz * t1 - sp.nz * 0.015];
      lining(glass, a, b, y0, y1, sp.nx, sp.nz, glassC, 0, KIND.GLASS);
    }
  }

  // a glass wall drawn by the room (spec.glazing): mullions, transoms, a sill rail and a head
  const gz = spec.glazing;
  if (gz) {
    const fc = col(gz.frame || '#25292d');
    for (const sp of I.see) {
      const yaw = Math.atan2(-sp.dz, sp.dx);
      const doors = [];
      for (const o of I.openings) {
        const t = (o.x - sp.ax) * sp.dx + (o.z - sp.az) * sp.dz;
        if (Math.abs((o.x - sp.ax) * sp.nx + (o.z - sp.az) * sp.nz) < 0.3) doors.push([t - o.w / 2 - 0.08, t + o.w / 2 + 0.08, o.h]);
      }
      const inDoor = (t, y = 0) => doors.some(([a, b, h]) => t > a && t < b && y < h + 0.1);
      const n = Math.max(1, Math.round(sp.len / (gz.every || 1.5)));
      const H = ceilY - floorY;
      const put = (t, y, len, h, d) => {
        cb.box(sp.ax + sp.dx * t, floorY + y, sp.az + sp.dz * t, len, h, d, fc, plain, yaw);
      };
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * sp.len;
        if (!inDoor(t)) put(t, 0, 0.07, H, 0.16);
        else for (const [a, b, h] of doors) if (t > a && t < b) put(t, h + 0.12, 0.07, H - h - 0.12, 0.16);
      }
      // rails along the wall, broken where a door stands
      const rails = [[0, 0.1], [H - 0.18, 0.18], ...(gz.transoms || []).map((y) => [y, 0.07])];
      for (const [y, h] of rails) {
        const cuts = [0, ...doors.filter(([, , dh]) => y < dh + 0.1).flatMap(([a, b]) => [a, b]), sp.len].sort((p, q) => p - q);
        for (let i = 0; i + 1 < cuts.length; i += 2) {
          const a = Math.max(0, cuts[i]), b = Math.min(sp.len, cuts[i + 1]);
          if (b - a > 0.05) put((a + b) / 2, y, b - a, h, 0.14);
        }
      }
    }
  }

  layFurniture(new Kit({ frame: I.frame, floorY, cb, glass, lowres }), spec);
  return { opaque: cb, glass };
}

const _c = new Map();
function col(hex) {
  let c = _c.get(hex);
  if (!c) _c.set(hex, (c = new THREE.Color(hex)));
  return c;
}

/** Floor and ceiling caps over a ring, and linings (with a dark base) on its `wall` edges, gapped at doors. */
function shell(cb, ring, edges, floorY, ceilY, fin, doors = []) {
  const plain = materialIndex('plain');
  cb.cap(ring, [], floorY, col(fin.floor?.color || '#8e8b85'), materialIndex(fin.floor?.mat || 'concrete'), true, KIND.SOLID);
  cb.cap(ring, [], ceilY, col(fin.ceiling?.color || '#e8e6e1'), plain, false, KIND.SOLID);
  const wallC = col(fin.walls?.color || '#e4e0d8'), baseC = col(fin.walls?.base || '#3a3633');
  const wallL = materialIndex(fin.walls?.mat || 'plain');
  for (const e of edges) {
    if (e.type !== 'wall') continue;
    const gaps = e.gaps.concat(doors.filter((d) => d.e === e).map((d) => [d.t - d.aw / 2, d.t + d.aw / 2, floorY + d.h])).sort((p, q) => p[0] - q[0]);
    let s = 0;
    const strip = (t0, t1, y0, y1) => {
      if (t1 - t0 < 0.01 || y1 - y0 < 0.01) return;
      const a = [e.ax + e.dx * t0 - e.nx * 0.01, 0, e.az + e.dz * t0 - e.nz * 0.01];
      const b = [e.ax + e.dx * t1 - e.nx * 0.01, 0, e.az + e.dz * t1 - e.nz * 0.01];
      lining(cb, a, b, y0, y1, -e.nx, -e.nz, wallC, wallL);
      if (y0 <= floorY + 0.01) {
        const ia = [a[0] - e.nx * 0.015, 0, a[2] - e.nz * 0.015], ib = [b[0] - e.nx * 0.015, 0, b[2] - e.nz * 0.015];
        lining(cb, ia, ib, floorY, floorY + 0.12, -e.nx, -e.nz, baseC, plain);
      }
    };
    for (const [g0, g1, head] of gaps) {
      strip(s, g0, floorY, ceilY);
      strip(g0, g1, head, ceilY);
      s = Math.max(s, g1);
    }
    strip(s, e.len, floorY, ceilY);
  }
}

/** Where a wing's door (spec: at [lx, lz] in the interior's frame) sits: the nearest wall edge and how far along. */
function doorOn(f, a, d) {
  const x = f.ox + d.at[0] * f.c - d.at[1] * f.s, z = f.oz + d.at[0] * f.s + d.at[1] * f.c;
  let best = null, bd = 0.3;
  for (const e of a.edges) {
    if (e.type !== 'wall') continue;
    const t = (x - e.ax) * e.dx + (z - e.az) * e.dz;
    const n = Math.abs((x - e.ax) * e.nx + (z - e.az) * e.nz);
    if (t < 0.6 || t > e.len - 0.6 || n > bd) continue;
    bd = n;
    best = { e, t, w: d.w ?? 0.9, aw: (d.w ?? 0.9) + 0.25, h: d.h ?? 2.13, depth: d.depth ?? 0.28, kind: d.kind || 'room', color: d.color };
  }
  if (!best) console.warn(`[interiors] door at ${d.at} is not on a wall of its wing`);
  return best;
}

/** A door set back in an alcove behind the wall line: returns, soffit, back wall, the leaf in its frame. */
function alcove(cb, glass, d, floorY, fin) {
  const { e, t, w, aw, h, depth } = d;
  const plain = materialIndex('plain');
  const wallC = col(fin.walls?.color || '#c9c5bd'), baseC = col(fin.walls?.base || '#1d1d1d');
  const P = (s, n) => [e.ax + e.dx * (t + s) + e.nx * n, 0, e.az + e.dz * (t + s) + e.nz * n];
  const y1 = floorY + h;
  // returns either side, facing into the alcove, and the soffit over it
  lining(cb, P(-aw / 2, -0.01), P(-aw / 2, depth), floorY, y1, e.dx, e.dz, wallC, plain);
  lining(cb, P(aw / 2, -0.01), P(aw / 2, depth), floorY, y1, -e.dx, -e.dz, wallC, plain);
  const s0 = P(-aw / 2, -0.01), s1 = P(aw / 2, -0.01), s2 = P(aw / 2, depth), s3 = P(-aw / 2, depth);
  const A = [s0[0], y1, s0[2]], B = [s1[0], y1, s1[2]], C = [s2[0], y1, s2[2]], D = [s3[0], y1, s3[2]];
  // face() takes its normal from (B - A) x (D - A); the soffit faces down
  const ux = B[0] - A[0], uz = B[2] - A[2], vx = D[0] - A[0], vz = D[2] - A[2];
  if (uz * vx - ux * vz < 0) cb.face(A, B, C, D, wallC, plain, KIND.SOLID);
  else cb.face(B, A, D, C, wallC, plain, KIND.SOLID);
  lining(cb, P(-aw / 2, depth), P(aw / 2, depth), floorY, y1, -e.nx, -e.nz, wallC, plain);
  // the alcove's floor, in the corridor's
  {
    const f0 = P(-aw / 2, -0.02), f1 = P(aw / 2, -0.02), f2 = P(aw / 2, depth), f3 = P(-aw / 2, depth);
    const fy = floorY + 0.002;
    const FA = [f0[0], fy, f0[2]], FB = [f1[0], fy, f1[2]], FC = [f2[0], fy, f2[2]], FD = [f3[0], fy, f3[2]];
    const floorC = col(fin.floor?.color || '#474545'), floorL = materialIndex(fin.floor?.mat || 'carpet');
    if (uz * vx - ux * vz > 0) cb.face(FA, FB, FC, FD, floorC, floorL, KIND.SOLID);
    else cb.face(FB, FA, FD, FC, floorC, floorL, KIND.SOLID);
  }
  lining(cb, P(-aw / 2, depth - 0.015), P(aw / 2, depth - 0.015), floorY, floorY + 0.1, -e.nx, -e.nz, baseC, plain);
  // the leaf in its frame, a lever, a number plate
  const yaw = Math.atan2(-e.dz, e.dx);
  const exit = d.kind === 'exit';
  const frameC = col(exit ? '#5c6166' : fin.doorFrame || '#a9a49b'), leafC = col(d.color || (exit ? '#7b8286' : fin.door || '#8e7863'));
  const lh = Math.min(h - 0.08, 2.05);
  const [fx, fz] = [P(0, depth - 0.03)[0], P(0, depth - 0.03)[2]];
  cb.box(fx, floorY, fz, w + 0.12, lh + 0.06, 0.06, frameC, plain, yaw);
  const [lx, lz] = [P(0, depth - 0.06)[0], P(0, depth - 0.06)[2]];
  cb.box(lx, floorY + 0.01, lz, w - 0.04, lh - 0.02, 0.04, leafC, exit ? plain : materialIndex('timber'), yaw);
  const [hx, hz] = [P(w / 2 - 0.12, depth - 0.1)[0], P(w / 2 - 0.12, depth - 0.1)[2]];
  cb.box(hx, floorY + 1.0, hz, 0.13, 0.025, 0.05, col('#b9bbbd'), plain, yaw);
  if (exit) {
    // a narrow wired-glass vision panel lit by the stairwell behind, and the red EXIT sign over the alcove
    const [gx, gz] = [P(-0.15, depth - 0.085)[0], P(-0.15, depth - 0.085)[2]];
    cb.box(gx, floorY + 1.2, gz, 0.18, 0.62, 0.01, col('#dfe8e6'), plain, yaw, KIND.GLOW, 0.8);
    const [ex, ez] = [P(0, -0.08)[0], P(0, -0.08)[2]];
    cb.box(ex, y1 + 0.06, ez, 0.36, 0.16, 0.06, col('#e8e6e1'), plain, yaw);
    const [sx, sz] = [P(0, -0.115)[0], P(0, -0.115)[2]];
    cb.box(sx, y1 + 0.08, sz, 0.3, 0.1, 0.01, col('#ff3a2e'), plain, yaw, KIND.GLOW, 1);
  } else {
    const [nx, nz] = [P(-aw / 2 - 0.16, -0.012)[0], P(-aw / 2 - 0.16, -0.012)[2]];
    cb.box(nx, floorY + 1.45, nz, 0.12, 0.16, 0.012, col('#2c2d2f'), plain, yaw);
  }
}

/** A vertical quad from a to b ([x, _, z]), y0..y1, facing (nx, nz). */
function lining(cb, a, b, y0, y1, nx, nz, color, layer, kind = KIND.SOLID) {
  const A = [a[0], y0, a[2]], B = [b[0], y0, b[2]], C = [b[0], y1, b[2]], D = [a[0], y1, a[2]];
  const ux = b[0] - a[0], uz = b[2] - a[2];
  // face() takes the normal from (B - A) x (D - A) = (-uz, 0, ux)
  if (-uz * nx + ux * nz >= 0) cb.face(A, B, C, D, color, layer, kind);
  else cb.face(B, A, D, C, color, layer, kind);
}
