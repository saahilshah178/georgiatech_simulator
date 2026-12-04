import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus } from '../core/events.js';
import { makeRng, hash2, angleDiff } from '../core/math.js';
import { MeshBuilder } from '../world/landmarks/kit.js';
import * as M from './models.js';
import { RIG } from './models.js';
import {
  newFrame, rootFrame, child, put, P, POSE_SIZE,
  poseWalk, poseIdle, poseTumble, poseDown, poseGetUp, poseFlinch, poseCheer,
  poseReady, poseSwing, poseThrow, poseBat, poseCrouch, poseKick, poseBump, poseReach, poseDive,
} from './rig.js';
import { ACT, Ball, BALLS, GAMES, NEED } from './games.js';

// People playing on the sports surfaces of the map: tennis, volleyball, basketball, American
// football, soccer, baseball / softball, table tennis and runners on the tracks.
//
// Venues come from the map's pitch and track areas, framed the same way world/ground.js paints
// their lines. A venue is only "loaded" (athletes created and simulated) while the player or the
// camera is within LOAD_R and the venue is in session for the hour; everything else costs nothing
// per frame. Athletes share the crowd's figure and rig, drawn with a few InstancedMeshes of their
// own; the hoops, goals and posts the map lacks are one merged mesh, the see-through nets another.
//
//   world.npcs.sports = { update, venues, athletes, stats }
//
// The player can take one athlete's place in a pickup game (src/game/pickup.js): that athlete is
// marked `you`, follows the player instead of its targets, is neither drawn nor collided with, and
// its venue (`joined`) stays loaded whatever the hour.
//
// Consumes: player:bump, npc:scare, player:horn. Emits: npc:hit, sfx (like the crowd), pickup:tackled.

const ST = { PLAY: 0, FLINCH: 1, TUMBLE: 2, DOWN: 3, GETUP: 4 };
const RIDE_MODES = new Set(['scooter', 'bike', 'wreck', 'car']);
const FOOT_KNOCK = 7;
const DYN_RADIUS = 45, DYN_MAX = 40;
const DRAW_DIST = 250;
const OUCH = ['Ow!!', 'Foul!', 'We\'re playing here!', 'Seriously?!', 'Off the field!'];
const SCATTER = ['Hey! We\'re playing here!', 'Get off the field!', 'Car on the court!', 'Watch out!!'];

// ── venues ──────────────────────────────────────────────────────────────────────────────────

/** Long axis of a ring and its extent along / across it: the same frame world/ground.js paints lines in. */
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

/** Home plate and the line to centre field, found the way world/ground.js draws the diamond. */
function diamondFrame(ring) {
  const n = ring.length / 2;
  let best = -1, bestS = 0, da = null, db = null;
  for (let i = 0; i < n; i++) {
    const px = ring[i * 2], pz = ring[i * 2 + 1];
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const ax = ring[a * 2] - px, az = ring[a * 2 + 1] - pz, bx = ring[b * 2] - px, bz = ring[b * 2 + 1] - pz;
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 20 || lb < 20) continue;
    const cos = (ax * bx + az * bz) / (la * lb);
    const s = Math.min(la, lb) * (1 - Math.abs(cos)) * (cos > 0.5 ? 0 : 1);
    if (s > bestS) {
      bestS = s;
      best = i;
      da = [ax / la, az / la];
      db = [bx / lb, bz / lb];
    }
  }
  if (best < 0) return null;
  let bx = da[0] + db[0], bz = da[1] + db[1];
  const bl = Math.hypot(bx, bz) || 1;
  return { x: ring[best * 2], z: ring[best * 2 + 1], ux: bx / bl, uz: bz / bl };
}

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Closed running line around a track whose outer edge is `hl` x `hw` (half sizes) with corners of
 * radius `corner`, `inset` metres in, run clockwise in (u, v) so the infield is on the runner's left.
 * A full 400 m oval has corner = hw: two straights and two bends.
 */
function laneLoop(hl, hw, corner, inset) {
  const A = hl - inset, B = hw - inset, rc = Math.max(1, Math.min(B, corner - inset));
  const a = A - rc, b = B - rc, q = Math.PI / 2;
  const segs = [
    { p: [-a, B], d: [1, 0], len: 2 * a },
    { c: [a, b], a0: q },
    { p: [A, b], d: [0, -1], len: 2 * b },
    { c: [a, -b], a0: 0 },
    { p: [a, -B], d: [-1, 0], len: 2 * a },
    { c: [-a, -b], a0: -q },
    { p: [-A, -b], d: [0, 1], len: 2 * b },
    { c: [-a, b], a0: Math.PI },
  ];
  let len = 0;
  for (const g of segs) {
    if (g.c) g.len = q * rc;
    len += g.len;
  }
  return {
    len,
    at(s) {
      s = ((s % len) + len) % len;
      for (const g of segs) {
        if (s > g.len) {
          s -= g.len;
          continue;
        }
        if (g.d) return [g.p[0] + g.d[0] * s, g.p[1] + g.d[1] * s];
        const ang = g.a0 - s / rc;
        return [g.c[0] + Math.cos(ang) * rc, g.c[1] + Math.sin(ang) * rc];
      }
      return [-a, B];
    },
  };
}

/** Every playable sports surface on the map, each in its own (u, v) frame. */
function findVenues(world) {
  const areas = world.data.areas || [];
  const out = [];
  const add = (game, a, ox, oz, ux, uz, hl, hw, extra = {}) => {
    out.push({ game, name: a.name || '', ring: a.ring, ox, oz, ux, uz, hl, hw, ...extra });
  };
  const pitches = areas.filter((a) => a.kind === 'pitch');
  for (const a of areas) {
    const sport = a.sport || '';
    if (a.kind !== 'pitch' && a.kind !== 'track') continue;
    const ob = orientedBox(a.ring);
    const L = ob.maxU - ob.minU, W = ob.maxV - ob.minV;
    const at = (u, v) => [u * ob.ux - v * ob.uz, u * ob.uz + v * ob.ux];
    const [cx, cz] = at((ob.minU + ob.maxU) / 2, (ob.minV + ob.maxV) / 2);
    if (a.kind === 'track') {
      if (L < 100 || W < 40) continue;
      // lanes sit inside the outline; how far in depends on how much room the infield leaves
      let strip = 12;
      for (const p of pitches) {
        let px = 0, pz = 0;
        for (let i = 0; i < p.ring.length; i += 2) {
          px += p.ring[i];
          pz += p.ring[i + 1];
        }
        px /= p.ring.length / 2;
        pz /= p.ring.length / 2;
        if (!pointInRing(px, pz, a.ring)) continue;
        const pb = orientedBox(p.ring);
        if ((pb.maxU - pb.minU) * (pb.maxV - pb.minV) < 0.4 * L * W) continue;
        strip = Math.min(strip, ((L - (pb.maxU - pb.minU)) / 2 + (W - (pb.maxV - pb.minV)) / 2) / 2);
      }
      // a real oval (room for an infield) has semicircular bends; a strip round a pitch has rounded corners
      const oval = strip >= 12;
      const insets = oval ? [6.7, 7.9, 9.1] : [Math.max(0.6, strip * 0.3), Math.max(1.0, strip * 0.55)];
      add('track', a, cx, cz, ob.ux, ob.uz, L / 2, W / 2, { lanes: insets.map((d) => laneLoop(L / 2, W / 2, oval ? W / 2 : 10, d)) });
      continue;
    }
    if (sport.includes('tennis')) {
      const nu = Math.max(1, Math.floor(L / 34)), nv = Math.max(1, Math.floor(W / 17));
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const [x, z] = at(ob.minU + (L * (i + 0.5)) / nu, ob.minV + (W * (j + 0.5)) / nv);
          add('tennis', a, x, z, ob.ux, ob.uz, Math.min(11.9, L / nu / 2 - 2), Math.min(5.5, W / nv / 2 - 1.5));
        }
      }
    } else if (sport.includes('table_tennis')) {
      add('pingpong', a, cx, cz, ob.ux, ob.uz, Math.min(1.37, L / 2), Math.min(0.76, W / 2));
    } else if (sport.includes('beachvolleyball') || (sport.includes('volleyball') && a.surface === 'sand')) {
      add('volley', a, cx, cz, ob.ux, ob.uz, L / 2 - 1.5, W / 2 - 1.5, { sand: true });
    } else if (sport.includes('volleyball')) {
      add('volley', a, cx, cz, ob.ux, ob.uz, L / 2 - 1, W / 2 - 1, { sand: false });
    } else if (sport.includes('basketball')) {
      add('hoops', a, cx, cz, ob.ux, ob.uz, L / 2 - 1, W / 2 - 1);
    } else if (sport.includes('baseball') || sport.includes('softball')) {
      const f = diamondFrame(a.ring);
      if (!f) continue;
      const soft = sport.includes('softball') && !sport.includes('baseball');
      const base = soft ? 18.3 : 27.4;
      add('diamond', a, f.x, f.z, f.ux, f.uz, base * 1.6, base * 1.6, { base, mound: soft ? 13.1 : 18.4 });
    } else if (L > 70 && W > 35) {
      if (sport.includes('american_football') || /grant field|bobby dodd/i.test(a.name || '')) add('football', a, cx, cz, ob.ux, ob.uz, L / 2, W / 2);
      else if (sport.includes('soccer')) add('soccer', a, cx, cz, ob.ux, ob.uz, L / 2 - 1.5, W / 2 - 1.5);
    }
  }
  const col = world.collision;
  out.forEach((v, i) => {
    v.id = i;
    v.seed = (Math.floor(v.ox * 10) * 73856093) ^ (Math.floor(v.oz * 10) * 19349663) ^ (i * 83492791);
    const r0 = makeRng(v.seed);
    v.y0 = col.groundAt(v.ox, v.oz, col.terrain.heightAt(v.ox, v.oz) + 0.5);
    // the diamond's frame starts at home plate; its middle is out past second base
    const mid = v.game === 'diamond' ? v.base * 1.4 : 0;
    v.cx = v.ox + mid * v.ux;
    v.cz = v.oz + mid * v.uz;
    v.r = v.game === 'diamond' ? v.base * 2.4 : Math.hypot(v.hl + 2, v.hw + 2);
    // hours in session: tracks from dawn, courts from the morning; everyone off by late evening
    v.open = v.game === 'track' ? 6 + r0() : 7 + r0() * 1.5;
    v.close = v.game === 'track' ? 21.5 + r0() : 20.5 + r0() * 1.3;
    v.occ = v.game === 'tennis' ? 0.75 : v.game === 'hoops' ? 0.85 : v.game === 'volley' ? 0.8 : v.game === 'pingpong' ? 0.6 : 1;
    v.local = (x, z) => {
      const dx = x - v.ox, dz = z - v.oz;
      return [dx * v.ux + dz * v.uz, -dx * v.uz + dz * v.ux];
    };
    v.world = (u, w) => [v.ox + u * v.ux - w * v.uz, v.oz + u * v.uz + w * v.ux];
    // pull a point toward the frame origin until it is on the surface (outfielders inside the fence)
    v.fit = (u, w) => {
      for (let k = 1; k > 0.3; k -= 0.05) {
        const [x, z] = v.world(u * k, w * k);
        if (pointInRing(x, z, v.ring)) return [u * k, w * k];
      }
      return [u * 0.3, w * 0.3];
    };
    v.loaded = false;
    v.athletes = [];
    v.balls = [];
  });
  return out;
}

// ── props the map lacks: nets, hoops, goals, uprights, a table ──────────────────────────────
const _m4 = new THREE.Matrix4();
function buildProps(venues, world) {
  const B = new MeshBuilder();
  const nets = [];
  const col = world.collision;
  const rim = new THREE.TorusGeometry(0.23, 0.02, 4, 14).rotateX(Math.PI / 2).toNonIndexed();
  for (const v of venues) {
    const W = v.world;
    const G = (u, w) => {
      const [x, z] = W(u, w);
      return col.groundAt(x, z, v.y0 + 0.5);
    };
    const yawU = Math.atan2(-v.uz, v.ux);
    const post = (u, w, r, h, color, solid = true, y0 = 0) => {
      const [x, z] = W(u, w);
      const y = G(u, w);
      B.cyl(x, y + y0, z, r, h, color);
      if (solid) col.addCircle(x, z, r + 0.06, y + y0 + h, 'pole');
    };
    // box spanning (u, w0..w1) across the court, or (u0..u1, w) along it
    const across = (u, w0, w1, y0, h, t, color) => {
      const [x, z] = W(u, (w0 + w1) / 2);
      B.box(x, G(u, (w0 + w1) / 2) + y0 + h / 2, z, t, h, Math.abs(w1 - w0), color, yawU);
    };
    const along = (u0, u1, w, y0, h, t, color) => {
      const [x, z] = W((u0 + u1) / 2, w);
      B.box(x, G((u0 + u1) / 2, w) + y0 + h / 2, z, Math.abs(u1 - u0), h, t, color, yawU);
    };
    // a mesh panel across the court: one quad, its UVs counted in mesh cells so the texture repeats
    const net = (w0, w1, y0, h) => {
      const [x, z] = W(0, (w0 + w1) / 2);
      const g = new THREE.PlaneGeometry(w1 - w0, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (w1 - w0)) / NET_CELL, (uv.getY(i) * h) / NET_CELL);
      g.rotateY(yawU + Math.PI / 2);
      g.translate(x, G(0, (w0 + w1) / 2) + y0 + h / 2, z);
      nets.push(g);
    };
    if (v.game === 'tennis') {
      const e = v.hw + 0.9;
      post(0, -e, 0.04, 1.07, '#2e4a3a');
      post(0, e, 0.04, 1.07, '#2e4a3a');
      net(-e, e, 0.03, 0.86);
      across(0, -e, e, 0.89, 0.07, 0.035, '#f4f4f0');
    } else if (v.game === 'volley') {
      const e = v.hw + 1.0;
      post(0, -e, 0.05, 2.55, '#cfcfcf');
      post(0, e, 0.05, 2.55, '#cfcfcf');
      net(-e + 0.1, e - 0.1, 1.55, 0.83);
      across(0, -e + 0.1, e - 0.1, 2.36, 0.07, 0.03, '#f4f4f0');
      across(0, -e + 0.1, e - 0.1, 1.52, 0.04, 0.02, '#f4f4f0');
    } else if (v.game === 'hoops') {
      for (const s of [-1, 1]) {
        const pu = s * (v.hl + 0.5), bu = s * (v.hl - 1.2), ru = s * (v.hl - 1.575);
        post(pu, 0, 0.09, 3.45, '#3a3d42');
        along(pu, bu, 0, 3.2, 0.12, 0.12, '#3a3d42');
        across(bu, -0.9, 0.9, 2.9, 1.05, 0.05, '#f4f4f4');
        across(bu - s * 0.03, -0.3, 0.3, 3.0, 0.45, 0.03, '#d24a1c');
        across(bu - s * 0.035, -0.26, 0.26, 3.04, 0.37, 0.03, '#f4f4f4');
        along(bu, ru + s * 0.2, 0, 3.03, 0.04, 0.06, '#d24a1c');
        const [x, z] = W(ru, 0);
        _m4.makeTranslation(x, G(ru, 0) + 3.05, z);
        B.addGeometry(rim, _m4, '#e0561c');
      }
    } else if (v.game === 'soccer') {
      for (const s of [-1, 1]) {
        const gu = s * v.hl, bu = s * (v.hl + 1.3);
        post(gu, -3.66, 0.06, 2.44, '#f6f6f6');
        post(gu, 3.66, 0.06, 2.44, '#f6f6f6');
        across(gu, -3.72, 3.72, 2.38, 0.12, 0.12, '#f6f6f6');
        across(bu, -3.66, 3.66, 0, 1.9, 0.03, '#e4e6e8');
        along(gu, bu, -3.66, 0, 1.9, 0.03, '#e4e6e8');
        along(gu, bu, 3.66, 0, 1.9, 0.03, '#e4e6e8');
        along(gu, bu, 0, 2.2, 0.03, 7.3, '#e4e6e8');
      }
    } else if (v.game === 'football' && !/grant field|bobby dodd/i.test(v.name)) {
      // Grant Field's uprights come with the stadium landmark
      for (const s of [-1, 1]) {
        const gu = s * (v.hl - 0.3);
        post(gu, 0, 0.14, 3.0, '#f2c400');
        across(gu, -2.82, 2.82, 2.91, 0.18, 0.18, '#f2c400');
        post(gu, -2.82, 0.08, 9.0, '#f2c400', false, 3.0);
        post(gu, 2.82, 0.08, 9.0, '#f2c400', false, 3.0);
      }
    } else if (v.game === 'pingpong') {
      const y = G(0, 0);
      const [x, z] = W(0, 0);
      B.box(x, y + 0.74, z, v.hl * 2, 0.04, v.hw * 2, '#1d5a8c', yawU);
      B.box(x, y + 0.762, z, v.hl * 2, 0.005, 0.03, '#f4f4f4', yawU);
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const [lx, lz] = W(a * (v.hl - 0.2), b * (v.hw - 0.15));
        B.box(lx, y + 0.36, lz, 0.05, 0.72, 0.05, '#2b2b2b', yawU);
      }
      across(0, -v.hw - 0.1, v.hw + 0.1, 0.76, 0.15, 0.015, '#f0f0f0');
      for (const u of [-v.hl * 0.5, 0, v.hl * 0.5]) {
        const [cx, cz] = W(u, 0);
        col.addCircle(cx, cz, Math.max(0.45, v.hw), y + 0.76, 'table');
      }
    }
  }
  if (nets.length) {
    const m = new THREE.Mesh(mergeGeometries(nets), new THREE.MeshLambertMaterial({ color: '#2c3230', map: netTexture(), alphaTest: 0.5, side: THREE.DoubleSide }));
    m.name = 'sports-nets';
    world.scene.add(m);
    for (const g of nets) g.dispose();
  }
  if (B.empty) return null;
  const mesh = B.build(new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'sports-props';
  world.scene.add(mesh);
  return mesh;
}

const NET_CELL = 0.09; // m: one square of net (a little coarser than life, so it reads from a distance)
/** One cell of net: a cord along two edges, the rest clear; repeated across the panel. */
function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 16, 3);
  g.fillRect(0, 0, 3, 16);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── athletes ────────────────────────────────────────────────────────────────────────────────
// colour slots (3 floats each, linear)
const C_SKIN = 0, C_HAIR = 3, C_SHIRT = 6, C_SLEEVE = 9, C_THIGH = 12, C_SHIN = 15, C_SHOE = 18, C_GEARA = 21, C_GEARB = 24;
const _c = new THREE.Color();
function setCol(arr, o, hex) {
  _c.set(hex);
  arr[o] = _c.r;
  arr[o + 1] = _c.g;
  arr[o + 2] = _c.b;
}

class Athlete {
  constructor(id, venue) {
    this.id = id;
    this.venue = venue;
    this.col = new Float32Array(27);
    this.pose = new Float32Array(POSE_SIZE);
    this.u = 0; this.v = 0; this.vu = 0; this.vv = 0;
    this.tu = 0; this.tv = 0; this.vmax = 0;
    this.fu = NaN; this.fv = NaN;
    this.act = ACT.NONE; this.ak = 0; this.ak2 = 0;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0;
    this.speed = 0; this.phase = 0; this.jump = 0;
    this.st = ST.PLAY; this.stT = 0; this.stD = 0;
    this.fx = 0; this.fz = 0; this.oy = 0; this.oyv = 0;
    this.scale = 1; this.gear = 0; this.item = 0; this.showItem = true;
    this.carry = null;
    this.headY = 1.9;
    this.visible = false; this.gone = false;
    this.dyn = null; this.dynOn = false;
    this.seed = (id * 0.618) % 1;
    this.you = false; // the player is playing in this athlete's place
  }

  go(u, v, vmax) {
    this.tu = u;
    this.tv = v;
    this.vmax = vmax;
  }

  look(u, v) {
    this.fu = u;
    this.fv = v;
  }

  set(act, k = 0, k2 = 0) {
    this.act = act;
    this.ak = k;
    this.ak2 = k2;
  }

  get down() {
    return this.st >= ST.TUMBLE;
  }
}

export class Sports {
  constructor(world, bubbles = null) {
    this.world = world;
    this.bubbles = bubbles;
    this.lite = !!(world.isMobile || world.params?.has?.('lowres'));
    this.loadR = this.lite ? 150 : 230;
    this.cap = this.lite ? 90 : 200;
    this.venues = findVenues(world);
    this.props = buildProps(this.venues, world);
    this.athletes = [];
    this.loaded = [];
    this.time = 0;
    this.checkT = 0;
    this.nextId = 0;
    this.stats = { venues: 0, athletes: 0, drawn: 0, dyn: 0, ms: 0 };
    this._pt = new Float32Array(POSE_SIZE);
    this._F = Array.from({ length: 12 }, newFrame);
    this._frustum = new THREE.Frustum();
    this._m4 = new THREE.Matrix4();
    this._sphere = new THREE.Sphere();
    this._buildMeshes(world.scene);

    bus.on('player:bump', (e) => this._onBump(e));
    bus.on('npc:scare', (e) => this.scare(e.x, e.z, e.r || 10));
    bus.on('player:horn', (e) => this.scare(e.x, e.z, e.kind === 'bell' ? 8 : 14));
  }

  // ── meshes ─────────────────────────────────────────────────────────────────────────────────
  _buildMeshes(scene) {
    const cap = this.cap;
    const crowdMat = M.createCrowdMaterial();
    const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
    const geos = M.personGeometries();
    const mk = (geo, n, name, material = crowdMat) => {
      const m = new THREE.InstancedMesh(geo, material, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (material === crowdMat) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        const cb = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        cb.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aColorB', cb);
      }
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      m.receiveShadow = material === crowdMat;
      m.castShadow = false;
      m.matrixAutoUpdate = false;
      m.name = 'sports-' + name;
      scene.add(m);
      return m;
    };
    const ballMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const blobMat = new THREE.MeshBasicMaterial({
      map: M.blobTexture(), transparent: true, depthWrite: false, opacity: 0.5, color: 0x000000,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.meshes = {
      torso: mk(geos.torso, cap, 'torso'),
      head: mk(geos.head, cap, 'head'),
      arm: mk(geos.arm, cap * 2, 'arm'),
      thigh: mk(geos.thigh, cap * 2, 'thigh'),
      shin: mk(geos.shin, cap * 2, 'shin'),
      cap: mk(geos.cap, cap, 'cap'),
      helmet: mk(M.helmetGeometry(), cap, 'helmet'),
      racket: mk(M.racketGeometry(), 40, 'racket', plain),
      bat: mk(M.batGeometry(), 8, 'bat', plain),
      ball: mk(M.ballGeometry(), 64, 'ball', ballMat),
      blob: mk(M.blobGeometry(), cap, 'blob', blobMat),
    };
    this.meshes.ball.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3);
    this.meshes.blob.renderOrder = 1;
    const col = (m) => [m.instanceColor.array, m.geometry.attributes.aColorB.array];
    const ms = this.meshes;
    this._cols = { torso: col(ms.torso), head: col(ms.head), arm: col(ms.arm), thigh: col(ms.thigh), shin: col(ms.shin), cap: col(ms.cap), helmet: col(ms.helmet) };
  }

  // ── what games call ────────────────────────────────────────────────────────────────────────
  /** A new athlete at a venue. `look` = { shirt, sleeve, thigh, shin, shoe ('skin' allowed), gear, gearA, gearB, item, scale }. */
  spawn(v, look) {
    const r = v.rng;
    const a = new Athlete(this.nextId++, v);
    const skin = r.pick(SKIN);
    const pick = (c) => (c === 'skin' ? skin : c);
    setCol(a.col, C_SKIN, skin);
    setCol(a.col, C_HAIR, r.pick(HAIR));
    setCol(a.col, C_SHIRT, look.shirt);
    setCol(a.col, C_SLEEVE, pick(look.sleeve || look.shirt));
    setCol(a.col, C_THIGH, pick(look.thigh));
    setCol(a.col, C_SHIN, pick(look.shin));
    setCol(a.col, C_SHOE, pick(look.shoe));
    setCol(a.col, C_GEARA, look.gearA || look.shirt);
    setCol(a.col, C_GEARB, look.gearB || '#f4f4f0');
    a.gear = look.gear || 0;
    a.item = look.item || 0;
    a.scale = look.scale || 0.93 + r() * 0.15;
    a.headY = 1.9 * a.scale;
    v.athletes.push(a);
    this.athletes.push(a);
    return a;
  }

  ball(v, kind) {
    const b = new Ball(kind);
    b.venue = v;
    v.balls.push(b);
    return b;
  }

  /** Brought down inside the game (a tackle): no fuss, no event. */
  tackle(a, vu, vv) {
    if (a.you) {
      bus.emit('pickup:tackled', { vu, vv });
      return;
    }
    if (a.down) return;
    const v = a.venue;
    a.st = ST.TUMBLE;
    a.stT = 0;
    a.tackled = true;
    a.fx = (vu * v.ux - vv * v.uz) * 0.5;
    a.fz = (vu * v.uz + vv * v.ux) * 0.5;
    a.oyv = 1.2;
    a.oy = 0.01;
  }

  // ── reactions to the player ────────────────────────────────────────────────────────────────
  scare(x, z, r) {
    const r2 = r * r;
    for (const a of this.athletes) {
      if (a.st !== ST.PLAY) continue;
      const dx = a.x - x, dz = a.z - z;
      if (dx * dx + dz * dz > r2) continue;
      a.st = ST.FLINCH;
      a.stT = 0;
    }
  }

  knockDown(a, ix, iz, impact, iy) {
    if (a.down) return;
    a.st = ST.TUMBLE;
    a.stT = 0;
    a.tackled = false;
    a.fx = ix;
    a.fz = iz;
    a.oyv = iy;
    a.oy = 0.01;
    for (const b of a.venue.balls) if (b.holder === a) b.place(b.u, b.v, b.h).to(b.u + (Math.random() - 0.5) * 4, b.v + (Math.random() - 0.5) * 4, b.r, 0.5, 0.6);
    bus.emit('npc:hit', { x: a.x, z: a.z, kind: 'ped', impact });
    bus.emit('sfx', { name: 'thud', volume: Math.min(1, 0.4 + impact * 0.06), x: a.x, z: a.z });
    this.bubbles?.say(a, OUCH[Math.floor(Math.random() * OUCH.length)], true);
  }

  _onBump({ hit, impact }) {
    const a = hit?.obj?.ref;
    if (!(a instanceof Athlete) || a.gone) return;
    const pl = this.world.player;
    const riding = RIDE_MODES.has(pl.modeName);
    if (impact > (riding ? 3 : FOOT_KNOCK)) {
      const vx = pl.vel.x, vz = pl.vel.z;
      const l = Math.hypot(vx, vz) || 1;
      const carry = riding ? Math.min(28, impact * 0.75) : Math.min(7, impact * 0.6);
      this.knockDown(a, (vx / l) * carry - hit.nx * 2, (vz / l) * carry - hit.nz * 2, impact, riding ? Math.min(9, 2.5 + impact * 0.24) : 2.2);
      if (riding) a.venue.scatter = 5;
    } else if (a.st === ST.PLAY || a.st === ST.FLINCH) {
      // a nudge: stepped aside
      const v = a.venue;
      a.u -= (hit.nx * v.ux + hit.nz * v.uz) * 0.15;
      a.v -= (-hit.nx * v.uz + hit.nz * v.ux) * 0.15;
    }
  }

  // ── loading venues in and out ──────────────────────────────────────────────────────────────
  _open(v, hour) {
    if (hour < v.open || hour >= v.close) return false;
    if (v.occ >= 1) return true;
    // busier after classes
    const occ = v.occ + (hour >= 16 && hour < 20 ? 0.15 : 0);
    return hash2(v.id * 7 + 3, Math.floor(hour)) < occ;
  }

  _schedule(world) {
    const hour = world.sky?.hour ?? world.time?.hour ?? 12;
    const p = world.player.pos, c = world.camera.position;
    const dist = (v) => Math.min(Math.hypot(p.x - v.cx, p.z - v.cz), Math.hypot(c.x - v.cx, c.z - v.cz)) - v.r;
    // let go of venues left behind first, so their athletes free room for the ones ahead
    for (const v of this.loaded.slice()) {
      if (v.joined) continue;
      if (dist(v) > this.loadR + 40) this._unload(v);
      else if (!this._open(v, hour) && !v.leaving) {
        v.leaving = true;
        v.leaveT = 0;
      }
    }
    let free = this.cap - this.athletes.length;
    for (const v of this.venues) {
      if (v.loaded) continue;
      const d = dist(v);
      const open = this._open(v, hour);
      if (d > this.loadR) {
        v.sawClosed = false;
        continue;
      }
      if (!open) {
        v.sawClosed = true;
        continue;
      }
      if (free < NEED[v.game]) continue;
      this._load(v, v.sawClosed && d < 120);
      free = this.cap - this.athletes.length;
    }
  }

  _load(v, walkIn) {
    v.loaded = true;
    v.leaving = false;
    v.scatter = 0;
    v.rng = makeRng(v.seed);
    v.athletes = [];
    v.balls = [];
    v.play = GAMES[v.game](v, this);
    // settle everyone on their first marks (or start them off the side of the court and let them walk on)
    v.play.update(1 / 60);
    for (const a of v.athletes) {
      if (walkIn) {
        a.u = (a.tu >= 0 ? 1 : -1) * (v.hl + 6 + v.rng() * 4);
        a.v = a.tv + (v.rng() - 0.5) * 4;
      } else {
        a.u = a.tu;
        a.v = a.tv;
      }
      this._place(a);
      a.yaw = Number.isNaN(a.fu) ? 0 : this._yawTo(v, a.fu - a.u, a.fv - a.v);
    }
    this.loaded.push(v);
  }

  _unload(v) {
    const dyn = this.world.dynamics;
    for (const a of v.athletes) {
      if (a.dynOn) dyn.remove(a.dyn);
      a.dynOn = false;
      a.gone = true;
      this.bubbles?.release(a);
    }
    this.athletes = this.athletes.filter((a) => a.venue !== v);
    v.athletes = [];
    v.balls = [];
    v.play = null;
    v.loaded = false;
    v.leaving = false;
    const i = this.loaded.indexOf(v);
    if (i >= 0) this.loaded.splice(i, 1);
  }

  // ── per frame ──────────────────────────────────────────────────────────────────────────────
  update(dt, world) {
    const t0 = performance.now();
    this.time += dt;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.5;
      this._schedule(world);
    }
    if (!this.loaded.length) {
      this._hideAll();
      this.stats.venues = 0;
      this.stats.athletes = 0;
      this.stats.drawn = 0;
      return;
    }
    const pl = world.player;
    const riding = RIDE_MODES.has(pl.modeName) && pl.speed > 4;
    for (const v of this.loaded.slice()) {
      if (v.leaving) {
        v.leaveT += dt;
        for (const a of v.athletes) {
          a.go((a.u >= 0 ? 1 : -1) * (v.hl + 10), a.v, 1.4);
          a.set(ACT.NONE);
          a.look(NaN, NaN);
        }
        for (const b of v.balls) b.on = false;
        if (v.leaveT > 16) this._unload(v);
        continue;
      }
      const dpx = pl.pos.x - v.cx, dpz = pl.pos.z - v.cz;
      if (riding && !v.joined && dpx * dpx + dpz * dpz < (v.r + 2) * (v.r + 2)) {
        if (!(v.scatter > 0)) this._shout(v, pl.pos);
        v.scatter = 5;
      }
      if (v.scatter > 0) {
        v.scatter -= dt;
        this._scatter(v, pl.pos);
        if (v.scatter <= 0) v.play.reset();
      } else v.play.update(dt);
      for (const b of v.balls) b.update(dt);
    }
    for (const a of this.athletes) this._step(a, dt);
    for (const v of this.loaded) for (const b of v.balls) if (b.holder) this._attach(b);
    this._syncDynamics(world);
    this._render(world);
    this.stats.venues = this.loaded.length;
    this.stats.athletes = this.athletes.length;
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  _shout(v, p) {
    let best = null, bd = Infinity;
    for (const a of v.athletes) {
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d < bd && !a.down) {
        bd = d;
        best = a;
      }
    }
    if (best && bd < 40) this.bubbles?.say(best, SCATTER[Math.floor(Math.random() * SCATTER.length)], true);
  }

  /** A vehicle on the field: those in its way run for it, the rest stop and stare. */
  _scatter(v, p) {
    const [pu, pv] = v.local(p.x, p.z);
    for (const a of v.athletes) {
      const du = a.u - pu, dv = a.v - pv;
      const d = Math.hypot(du, dv) || 1;
      a.set(ACT.NONE);
      if (d < 14) {
        a.go(a.u + (du / d) * 8, a.v + (dv / d) * 8, 6);
        a.look(NaN, NaN);
      } else {
        a.go(a.u, a.v, 0);
        a.look(pu, pv);
        a.set(ACT.LOOK);
      }
    }
    for (const b of v.balls) if (b.holder) b.place(b.u, b.v, b.r);
  }

  _yawTo(v, du, dv) {
    return Math.atan2(du * v.ux - dv * v.uz, du * v.uz + dv * v.ux);
  }

  _place(a) {
    const v = a.venue;
    a.x = v.ox + a.u * v.ux - a.v * v.uz;
    a.z = v.oz + a.u * v.uz + a.v * v.ux;
    a.y = this.world.collision.groundAt(a.x, a.z, v.y0 + 0.8);
  }

  _step(a, dt) {
    const v = a.venue;
    if (a.you) {
      // the player's own movement, read into the venue's frame
      const pl = this.world.player;
      const [u, w] = v.local(pl.pos.x, pl.pos.z);
      a.u = u;
      a.v = w;
      a.vu = pl.vel.x * v.ux + pl.vel.z * v.uz;
      a.vv = -pl.vel.x * v.uz + pl.vel.z * v.ux;
      a.speed = Math.hypot(a.vu, a.vv);
      a.st = ST.PLAY;
      a.x = pl.pos.x;
      a.y = pl.pos.y;
      a.z = pl.pos.z;
      a.yaw = pl.heading;
      return;
    }
    a.stT += dt;
    if (a.st === ST.TUMBLE) {
      a.oyv -= 9.8 * dt;
      a.oy += a.oyv * dt;
      a.u += (a.fx * v.ux + a.fz * v.uz) * dt;
      a.v += (-a.fx * v.uz + a.fz * v.ux) * dt;
      a.vu = a.vv = a.speed = 0;
      if (a.oy <= 0 && a.oyv < 0) {
        a.oy = 0;
        a.st = ST.DOWN;
        a.stT = 0;
        a.stD = a.tackled ? 1.0 : 2.5 + Math.random() * 1.5;
      }
    } else if (a.st === ST.DOWN) {
      if (a.stT > a.stD) {
        a.st = ST.GETUP;
        a.stT = 0;
        a.stD = 1.1;
      }
    } else if (a.st === ST.GETUP) {
      if (a.stT > a.stD) a.st = ST.PLAY;
    } else {
      if (a.st === ST.FLINCH && a.stT > 0.7) a.st = ST.PLAY;
      const du = a.tu - a.u, dv = a.tv - a.v;
      const d = Math.hypot(du, dv);
      const want = d > 0.05 ? Math.min(a.vmax * (a.st === ST.FLINCH ? 0.3 : 1), d * 3) : 0;
      const wu = d > 1e-4 ? (du / d) * want : 0, wv = d > 1e-4 ? (dv / d) * want : 0;
      const k = Math.min(1, dt * 7);
      a.vu += (wu - a.vu) * k;
      a.vv += (wv - a.vv) * k;
      a.u += a.vu * dt;
      a.v += a.vv * dt;
      a.speed = Math.hypot(a.vu, a.vv);
      let ty = null;
      if (!Number.isNaN(a.fu) && a.speed < 2.2) ty = this._yawTo(v, a.fu - a.u, a.fv - a.v);
      else if (a.speed > 0.3) ty = this._yawTo(v, a.vu, a.vv);
      if (ty !== null) a.yaw += angleDiff(a.yaw, ty) * Math.min(1, dt * 10);
      a.phase += (a.speed / (1.38 * a.scale + Math.max(0, a.speed - 2) * 0.3)) * Math.PI * 2 * dt;
    }
    this._place(a);
  }

  /** Put a held ball where the holder carries it, and remember how, for the arm pose. */
  _attach(b) {
    const a = b.holder, v = a.venue;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), rx = -fz, rz = fx;
    let f = 0.15, s = 0.3, h = 1.05 * a.scale;
    if (b.mode === 'hand') {
      f = 0.3;
      s = 0.28;
      h = 1.35 * a.scale;
    } else if (b.mode === 'dribble') {
      f = 0.4;
      h = b.r + Math.abs(Math.sin(this.time * 6.5 + a.seed * 3)) * 0.8;
    } else if (b.mode === 'foot') {
      f = 0.55;
      s = 0;
      h = b.r;
    }
    const [u, w] = v.local(a.x + fx * f + rx * s, a.z + fz * f + rz * s);
    b.u = u;
    b.v = w;
    b.h = h + a.jump + a.oy;
    a.carry = b.mode;
    a.carryT = this.time;
  }

  _syncDynamics(world) {
    const dyn = world.dynamics;
    const p = world.player.pos;
    let count = 0;
    for (const a of this.athletes) {
      const dx = a.x - p.x, dz = a.z - p.z;
      const d2 = a.you ? Infinity : dx * dx + dz * dz;
      const want = a.dynOn ? d2 < (DYN_RADIUS + 3) ** 2 : d2 < DYN_RADIUS * DYN_RADIUS && count < DYN_MAX;
      if (want) {
        // soft: a vehicle runs through it (see Mode.ploughs), on foot it blocks
        if (!a.dyn) a.dyn = { kind: 'ped', x: 0, z: 0, y: 0, yaw: 0, hx: 0.26, hz: 0.22, height: 1.75, vx: 0, vz: 0, solid: true, soft: true, ref: a };
        const o = a.dyn;
        if (!a.dynOn) {
          dyn.add(o);
          a.dynOn = true;
        }
        const v = a.venue;
        o.x = a.x;
        o.z = a.z;
        o.y = a.y;
        o.yaw = a.yaw;
        o.vx = a.vu * v.ux - a.vv * v.uz;
        o.vz = a.vu * v.uz + a.vv * v.ux;
        o.solid = !a.down;
        o.height = 1.75 * a.scale;
        count++;
      } else if (a.dynOn) {
        dyn.remove(a.dyn);
        a.dynOn = false;
      }
    }
    this.stats.dyn = count;
  }

  // ── drawing ────────────────────────────────────────────────────────────────────────────────
  _pose(a, t) {
    const time = this.time;
    switch (a.st) {
      case ST.TUMBLE:
        poseTumble(t, time, Math.min(1, a.stT / 0.45));
        return;
      case ST.DOWN:
        poseDown(t, time);
        return;
      case ST.GETUP:
        poseGetUp(t, Math.min(1, a.stT / a.stD));
        return;
      case ST.FLINCH:
        poseFlinch(t);
        return;
    }
    switch (a.act) {
      case ACT.SWING: poseSwing(t, a.ak, a.ak2); return;
      case ACT.THROW: poseThrow(t, a.ak); return;
      case ACT.BAT: poseBat(t, a.ak); return;
      case ACT.KICK: poseKick(t, a.ak); return;
      case ACT.REACH: poseReach(t, a.ak); return;
      case ACT.DIVE: poseDive(t, a.ak2, a.ak); return;
      case ACT.CHEER: poseCheer(t, time + a.seed * 5); return;
    }
    if (a.speed > 0.5) {
      poseWalk(t, a.phase, a.speed, false);
      // ball in hand while moving
      if (a.carryT === time) {
        if (a.carry === 'dribble') {
          t[P.aRx] = -0.55 - Math.abs(Math.sin(time * 6.5 + a.seed * 3)) * 0.35;
          t[P.aRz] = -0.25;
        } else if (a.carry === 'carry' || a.carry === 'hand') {
          t[P.aRx] = -0.9;
          t[P.aRz] = 0.25;
        }
      }
      return;
    }
    if (a.act === ACT.CROUCH) poseCrouch(t, a.ak);
    else if (a.act === ACT.BUMP) poseBump(t);
    else if (a.act === ACT.READY) poseReady(t, time, a.seed);
    else poseIdle(t, time + a.id, false, a.act === ACT.LOOK);
    if (a.carryT === time && a.carry === 'dribble') {
      t[P.aRx] = -0.55 - Math.abs(Math.sin(time * 6.5 + a.seed * 3)) * 0.35;
      t[P.aRz] = -0.25;
    }
  }

  _inView(x, y, z, r) {
    this._sphere.center.set(x, y, z);
    this._sphere.radius = r;
    return this._frustum.intersectsSphere(this._sphere);
  }

  _hideAll() {
    for (const m of Object.values(this.meshes)) {
      m.count = 0;
      m.visible = false;
    }
  }

  _render(world) {
    const cam = world.camera;
    this._m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._m4);
    const cx = cam.position.x, cz = cam.position.z;
    const ms = this.meshes, cols = this._cols, F = this._F;
    const [R0, Bd, H, To, Hd, AL, AR, TL, TR, SL, SR] = F;
    const mT = ms.torso.instanceMatrix.array, mH = ms.head.instanceMatrix.array, mA = ms.arm.instanceMatrix.array;
    const mTh = ms.thigh.instanceMatrix.array, mS = ms.shin.instanceMatrix.array, mB = ms.blob.instanceMatrix.array;
    const mC = ms.cap.instanceMatrix.array, mHe = ms.helmet.instanceMatrix.array;
    const mR = ms.racket.instanceMatrix.array, mBt = ms.bat.instanceMatrix.array;
    const pt = this._pt;
    const kk = 1 - Math.exp(-18 * Math.max(world.time.dt, 1e-3));
    let n = 0, nc = 0, nh = 0, nr = 0, nb = 0;
    for (const a of this.athletes) {
      if (n >= this.cap) break;
      const dx = a.x - cx, dz = a.z - cz;
      if (a.you || dx * dx + dz * dz > DRAW_DIST * DRAW_DIST || !this._inView(a.x, a.y + 0.9, a.z, 1.4)) {
        a.visible = false;
        continue;
      }
      this._pose(a, pt);
      const pose = a.pose;
      const k = a.visible ? kk : 1;
      a.visible = true;
      for (let i = 0; i < POSE_SIZE; i++) pose[i] += (pt[i] - pose[i]) * k;
      rootFrame(R0, a.x, a.y + pose[P.lift] + a.oy + a.jump, a.z, a.yaw + pose[P.yawOff], a.scale);
      child(Bd, R0, 0, 0, pose[P.bodyZ], pose[P.pitch], 0, pose[P.roll]);
      child(H, Bd, 0, pose[P.hipY], 0, 0, 0, 0);
      child(To, H, 0, RIG.torsoY, 0, pose[P.torsoX], pose[P.torsoY], pose[P.torsoZ]);
      child(Hd, To, 0, RIG.neckY, 0, pose[P.headX], pose[P.headY], 0);
      child(AL, To, RIG.shoulderX, RIG.shoulderY, 0, pose[P.aLx], 0, pose[P.aLz]);
      child(AR, To, -RIG.shoulderX, RIG.shoulderY, 0, pose[P.aRx], 0, pose[P.aRz]);
      child(TL, H, RIG.legX, RIG.legY, 0, pose[P.tLx], 0, pose[P.tLz]);
      child(TR, H, -RIG.legX, RIG.legY, 0, pose[P.tRx], 0, pose[P.tRz]);
      child(SL, TL, 0, RIG.knee, 0, pose[P.kL], 0, 0);
      child(SR, TR, 0, RIG.knee, 0, pose[P.kR], 0, 0);
      put(mT, n, To);
      put(mH, n, Hd);
      put(mA, n * 2, AL);
      put(mA, n * 2 + 1, AR);
      put(mTh, n * 2, TL);
      put(mTh, n * 2 + 1, TR);
      put(mS, n * 2, SL);
      put(mS, n * 2 + 1, SR);
      const c = a.col;
      wc(cols.torso, n, c, C_SHIRT, C_SKIN);
      wc(cols.head, n, c, C_SKIN, C_HAIR);
      wc(cols.arm, n * 2, c, C_SLEEVE, C_SKIN);
      wc(cols.arm, n * 2 + 1, c, C_SLEEVE, C_SKIN);
      wc(cols.thigh, n * 2, c, C_THIGH, C_THIGH);
      wc(cols.thigh, n * 2 + 1, c, C_THIGH, C_THIGH);
      wc(cols.shin, n * 2, c, C_SHIN, C_SHOE);
      wc(cols.shin, n * 2 + 1, c, C_SHIN, C_SHOE);
      if (a.gear === 1) {
        put(mC, nc, Hd);
        wc(cols.cap, nc++, c, C_GEARA, C_GEARB);
      } else if (a.gear === 2) {
        put(mHe, nh, Hd);
        wc(cols.helmet, nh++, c, C_GEARA, C_GEARB);
      }
      if (a.item === 1 && nr < 40) put(mR, nr++, AR);
      else if (a.item === 2 && a.showItem && nb < 8) put(mBt, nb++, AR);
      const lying = pose[P.pitch] < -0.5;
      const bl = lying ? 2.0 : 1, bw = 0.8 * a.scale;
      const o = n * 16;
      const cy = Math.cos(a.yaw), sy = Math.sin(a.yaw);
      mB[o] = cy * bw; mB[o + 1] = 0; mB[o + 2] = -sy * bw; mB[o + 3] = 0;
      mB[o + 4] = 0; mB[o + 5] = 1; mB[o + 6] = 0; mB[o + 7] = 0;
      mB[o + 8] = sy * bl * bw; mB[o + 9] = 0; mB[o + 10] = cy * bl * bw; mB[o + 11] = 0;
      const off = lying ? -0.7 * a.scale : 0;
      mB[o + 12] = a.x + sy * off; mB[o + 13] = a.y + 0.04; mB[o + 14] = a.z + cy * off; mB[o + 15] = 1;
      n++;
    }
    // balls
    const mBa = ms.ball.instanceMatrix.array, cBa = ms.ball.instanceColor.array;
    let nba = 0;
    for (const v of this.loaded) {
      for (const b of v.balls) {
        if (!b.on || nba >= 64) continue;
        const x = v.ox + b.u * v.ux - b.v * v.uz, z = v.oz + b.u * v.uz + b.v * v.ux;
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz > DRAW_DIST * DRAW_DIST) continue;
        const y = this.world.collision.groundAt(x, z, v.y0 + 0.8) + b.h;
        if (!this._inView(x, y, z, 0.5)) continue;
        const spec = BALLS[b.kind];
        let yaw = 0;
        if (spec.long) {
          const g = b.segs[0];
          yaw = g ? this._yawTo(v, g.u1 - g.u0, g.v1 - g.v0) : b.holder ? b.holder.yaw : 0;
        }
        const r = b.r, rl = r * (spec.long || 1);
        const cy = Math.cos(yaw), sy = Math.sin(yaw), o = nba * 16;
        mBa[o] = cy * r; mBa[o + 1] = 0; mBa[o + 2] = -sy * r; mBa[o + 3] = 0;
        mBa[o + 4] = 0; mBa[o + 5] = r; mBa[o + 6] = 0; mBa[o + 7] = 0;
        mBa[o + 8] = sy * rl; mBa[o + 9] = 0; mBa[o + 10] = cy * rl; mBa[o + 11] = 0;
        mBa[o + 12] = x; mBa[o + 13] = y; mBa[o + 14] = z; mBa[o + 15] = 1;
        if (!b.rgb) {
          _c.set(spec.color);
          b.rgb = [_c.r, _c.g, _c.b];
        }
        cBa[nba * 3] = b.rgb[0];
        cBa[nba * 3 + 1] = b.rgb[1];
        cBa[nba * 3 + 2] = b.rgb[2];
        nba++;
      }
    }
    fin(ms.torso, n);
    fin(ms.head, n);
    fin(ms.arm, n * 2);
    fin(ms.thigh, n * 2);
    fin(ms.shin, n * 2);
    fin(ms.blob, n);
    fin(ms.cap, nc);
    fin(ms.helmet, nh);
    fin(ms.racket, nr);
    fin(ms.bat, nb);
    fin(ms.ball, nba);
    this.stats.drawn = n;
  }
}

function fin(mesh, count) {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  const im = mesh.instanceMatrix;
  im.clearUpdateRanges();
  im.addUpdateRange(0, count * 16);
  im.needsUpdate = true;
  if (mesh.instanceColor) {
    const ca = mesh.instanceColor;
    ca.clearUpdateRanges();
    ca.addUpdateRange(0, count * 3);
    ca.needsUpdate = true;
    const cb = mesh.geometry.attributes.aColorB;
    if (cb) {
      cb.clearUpdateRanges();
      cb.addUpdateRange(0, count * 3);
      cb.needsUpdate = true;
    }
  }
}

/** Write colour pair (A from slot a, B from slot b) of an athlete into instance i. */
function wc(pair, i, c, a, b) {
  const A = pair[0], B = pair[1];
  const o = i * 3;
  A[o] = c[a]; A[o + 1] = c[a + 1]; A[o + 2] = c[a + 2];
  B[o] = c[b]; B[o + 1] = c[b + 1]; B[o + 2] = c[b + 2];
}

const SKIN = ['#f3d3b8', '#ecc19c', '#e0ac83', '#cf9668', '#b67a4f', '#9a6440', '#7a4a2c', '#5e3a22', '#f0c8a8', '#c68863'];
const HAIR = ['#1d1915', '#1d1915', '#2a1d14', '#3b2a1e', '#5a3d24', '#7b5532', '#b58a50', '#d4b27a', '#7a3b1f'];
