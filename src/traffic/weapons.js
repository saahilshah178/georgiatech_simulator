// GTPD less-lethal kit: tasers, bean-bag rounds, net guns, the drone jammer and spike strips.
//
// Every shot is telegraphed and can be dodged:
//   track  the shooter aims: a thin aim line follows where you will be (beeping, HUD warning)
//   lock   the line freezes and brightens; the shot will go exactly there (higher beep)
//   fly    a visible projectile travels in a straight line at a finite speed
// The aim point is your predicted position (velocity + current acceleration) at the moment the
// projectile arrives, so holding your line gets you hit and a change of direction, a drop, a released
// web or a wall in between after the lock makes it miss. A hit calls police.onShotHit(kind, dx, dz).
//
// The jammer (vs the drone) has no projectile: a unit with sight of the drone builds a lock over
// JAM.lock seconds (longer the further away it is); breaking line of sight or getting out of range
// bleeds it away.
// Spike strips lie across a road; a wheeled ride crossing one gets police.onSpikes().
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { writeMatrix } from './vehicles.js';

export const KIT = {
  taser: { min: 1.6, max: 12, track: 0.35, lock: 0.38, speed: 30, radius: 0.8, cool: 3.2, stun: 3.2, color: [1, 0.88, 0.25], label: 'Taser' },
  beanbag: { min: 8, max: 62, track: 0.5, lock: 0.45, speed: 52, radius: 1.05, cool: 4.2, stun: 2.4, color: [1, 0.5, 0.12], label: 'Bean-bag' },
  net: { min: 3, max: 48, track: 0.45, lock: 0.42, speed: 34, radius: 1.7, cool: 4.2, stun: 4, color: [0.5, 0.9, 1], label: 'Net gun' },
};
// range covers the drone's ceiling: climbing straight up is no escape, only breaking line of sight is
export const JAM = { range: 500, lock: 2.2, cool: 6, stun: 3.5 };

const MAX_SHOTS = 16;
const MAX_STRIPS = 6;
const STRIP_LIFE = 45;
const SHOT_SOUND = { taser: 'zip', beanbag: 'boost', net: 'thwip' };

const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };

export class Weapons {
  constructor(world, police) {
    this.world = world;
    this.police = police;
    this.shots = [];
    for (let i = 0; i < MAX_SHOTS; i++) this.shots.push({ active: false });
    this.strips = [];
    for (let i = 0; i < MAX_STRIPS; i++) this.strips.push({ active: false });
    // player motion estimate (for leading shots)
    this.ax = 0;
    this.ay = 0;
    this.az = 0;
    this._pvx = 0;
    this._pvy = 0;
    this._pvz = 0;
    // jammer
    this.jam = 0; // 0..1 lock on the drone
    this.jamSrc = null;
    this._jamBeep = 0;
    // what the HUD shows: the most urgent shot aimed at the player
    this.threat = { kind: null, stage: '', k: 0, dx: 0, dz: 0, jam: 0 };
    this._build();
  }

  _build() {
    this.group = new THREE.Group();
    this.group.name = 'gtpd-kit';
    const beamGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
    this.beams = new THREE.InstancedMesh(beamGeo, beamMat, MAX_SHOTS * 2 + 2);
    const darts = new THREE.OctahedronGeometry(0.5, 0);
    this.darts = new THREE.InstancedMesh(darts, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), MAX_SHOTS);
    this.stripMesh = new THREE.InstancedMesh(stripGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), MAX_STRIPS);
    for (const im of [this.beams, this.darts, this.stripMesh]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.count = 0;
      this.group.add(im);
    }
    this.beams.setColorAt(0, new THREE.Color(1, 1, 1));
    this.darts.setColorAt(0, new THREE.Color(1, 1, 1));
    this.stripMesh.castShadow = false;
  }

  /** Is this shooter (officer or unit) busy aiming? */
  aiming(src) {
    for (const s of this.shots) if (s.active && s.src === src && s.stage !== 'fly') return true;
    return false;
  }

  /** Shots in the air or being aimed. */
  get busy() {
    for (const s of this.shots) if (s.active) return true;
    return false;
  }

  /**
   * Start aiming `kind` from `src` ({x,y,z} with muzzle height `muzzle`). `K` is the kit entry to
   * shoot with when it is not the standard one (a helicopter's door gun). Returns the shot or null.
   */
  aim(src, kind, muzzle = 1.4, K = KIT[kind]) {
    const s = this.shots.find((q) => !q.active);
    if (!s) return null;
    s.active = true;
    s.src = src;
    s.kind = kind;
    s.K = K;
    s.muzzle = muzzle;
    s.stage = 'track';
    s.t = 0;
    s.beep = 0;
    s.ox = src.x;
    s.oy = src.y + muzzle;
    s.oz = src.z;
    this._predict(s);
    bus.emit('sfx', { name: 'beep', volume: 0.55, rate: kind === 'taser' ? 1.5 : 1.1, x: src.x, z: src.z });
    return s;
  }

  /** Cancel whatever `src` is aiming (it was knocked about, lost sight, despawned). */
  cancel(src) {
    for (const s of this.shots) if (s.active && s.src === src && s.stage !== 'fly') s.active = false;
  }

  /** Predicted player centre when a shot fired `delay` s from now and flying from the muzzle arrives. */
  _predict(s, delay = null) {
    const pl = this.world.player;
    const p = pl.pos;
    const cy = this._centreY();
    const K = s.K;
    const wait = delay ?? Math.max(0, K.track + K.lock - s.t);
    let t = wait + Math.hypot(p.x - s.ox, p.y + cy - s.oy, p.z - s.oz) / K.speed;
    const air = !pl.onGround;
    let x = p.x, y = p.y + cy, z = p.z;
    for (let k = 0; k < 3; k++) {
      const h = Math.min(t, 2.5);
      x = p.x + pl.vel.x * h + 0.5 * this.ax * h * h;
      z = p.z + pl.vel.z * h + 0.5 * this.az * h * h;
      y = p.y + cy + (air ? pl.vel.y * h + 0.5 * this.ay * h * h : 0);
      // nobody is predicted to go through the ground
      const g = this.world.terrain.heightAt(x, z) + 0.5;
      if (y < g) y = g;
      t = wait + Math.hypot(x - s.ox, y - s.oy, z - s.oz) / K.speed;
    }
    s.tx = x;
    s.ty = y;
    s.tz = z;
  }

  _centreY() {
    const pl = this.world.player;
    if (pl.modeName === 'heli') return pl.mode.aimY; // the cabin of a stolen helicopter
    return pl.modeName === 'drone' ? 0.3 : pl.modeName === 'tumble' ? 0.4 : 0.95;
  }

  /** Lay a spike strip of length `len` centred at (x,z) across a road running along `yaw`. */
  dropStrip(x, y, z, yaw, len) {
    const s = this.strips.find((q) => !q.active) || this.strips.reduce((a, b) => (a.t > b.t ? a : b));
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.yaw = yaw; // the strip lies along yaw + 90°
    s.len = len;
    s.t = 0;
    s.used = false;
    s.unrolled = 0;
    bus.emit('sfx', { name: 'click', volume: 0.7, rate: 0.5, x, z });
    return s;
  }

  clearStrips() {
    for (const s of this.strips) s.active = false;
  }

  clear() {
    for (const s of this.shots) s.active = false;
    this.clearStrips();
    this.jam = 0;
    this.jamSrc = null;
  }

  /** The drone jammer: call every frame with the unit best placed to jam (or null) and its distance. */
  jamTick(src, dt, dist = 0) {
    if (src) {
      this.jam = Math.min(1, this.jam + dt / (JAM.lock * (1 + dist / 250)));
      this.jamSrc = src;
      this._jamBeep -= dt;
      if (this._jamBeep <= 0) {
        this._jamBeep = 0.55 - this.jam * 0.35;
        bus.emit('sfx', { name: 'beep', volume: 0.45 + this.jam * 0.4, rate: 0.55 + this.jam * 0.9 });
      }
      if (this.jam >= 1) {
        this.jam = 0;
        this.jamSrc = null;
        this.police.onShotHit('jammer', 0, 0);
        return true;
      }
    } else {
      this.jam = Math.max(0, this.jam - dt / 1.2);
      if (this.jam === 0) this.jamSrc = null;
    }
    return false;
  }

  update(dt) {
    const pl = this.world.player;
    // smoothed acceleration of the player (finite difference of velocity)
    if (dt > 0) {
      const k = Math.min(1, dt / 0.15);
      const lim = (v) => Math.max(-30, Math.min(30, v));
      this.ax += (lim((pl.vel.x - this._pvx) / dt) - this.ax) * k;
      this.ay += (lim((pl.vel.y - this._pvy) / dt) - this.ay) * k;
      this.az += (lim((pl.vel.z - this._pvz) / dt) - this.az) * k;
    }
    this._pvx = pl.vel.x;
    this._pvy = pl.vel.y;
    this._pvz = pl.vel.z;
    const th = this.threat;
    th.kind = null;
    th.stage = '';
    th.k = 0;
    th.jam = this.jam;
    let urgency = -1;
    const p = pl.pos;
    const cy = this._centreY();
    for (const s of this.shots) {
      if (!s.active) continue;
      s.t += dt;
      const K = s.K;
      if (s.stage !== 'fly') {
        const src = s.src;
        if (!src || src.active === false) {
          s.active = false;
          continue;
        }
        s.ox = src.x;
        s.oy = src.y + s.muzzle;
        s.oz = src.z;
        if (s.stage === 'track') {
          this._predict(s);
          s.beep -= dt;
          if (s.beep <= 0) {
            s.beep = 0.16;
            bus.emit('sfx', { name: 'beep', volume: 0.35, rate: s.kind === 'taser' ? 1.6 : 1.15, x: s.ox, z: s.oz });
          }
          if (s.t >= K.track) {
            s.stage = 'lock';
            // the aim point is final from here on
            this._predict(s, K.lock);
            bus.emit('sfx', { name: 'beep', volume: 0.75, rate: s.kind === 'taser' ? 2.2 : 1.7, x: s.ox, z: s.oz });
          }
        } else if (s.t >= K.track + K.lock) this._fire(s);
      } else this._fly(s, dt, p, cy);
      if (!s.active) continue;
      // HUD: the shot that will reach the player soonest
      const left = s.stage === 'fly' ? 1 - Math.min(1, s.d / Math.max(1, s.range)) : s.stage === 'lock' ? 1 : 0.5;
      const u = s.stage === 'fly' ? 3 : s.stage === 'lock' ? 2 : 1;
      if (u > urgency) {
        urgency = u;
        th.kind = s.kind;
        th.stage = s.stage;
        th.k = s.stage === 'track' ? s.t / K.track : left;
        th.dx = s.ox - p.x;
        th.dz = s.oz - p.z;
      }
    }
    this._updateStrips(dt);
    this._render();
  }

  _fire(s) {
    s.stage = 'fly';
    const dx = s.tx - s.ox, dy = s.ty - s.oy, dz = s.tz - s.oz;
    const l = Math.hypot(dx, dy, dz) || 1;
    s.dx = dx / l;
    s.dy = dy / l;
    s.dz = dz / l;
    s.x = s.ox;
    s.y = s.oy;
    s.z = s.oz;
    s.d = 0;
    s.range = l + 25;
    s.miss = false;
    bus.emit('sfx', { name: SHOT_SOUND[s.kind], volume: 0.9, rate: s.kind === 'beanbag' ? 0.6 : 1.3, x: s.ox, z: s.oz });
  }

  _fly(s, dt, p, cy) {
    const step = s.K.speed * dt;
    const x0 = s.x, y0 = s.y, z0 = s.z;
    const x1 = x0 + s.dx * step, y1 = y0 + s.dy * step, z1 = z0 + s.dz * step;
    // closest approach of this step's segment to the player's centre
    const px = p.x - x0, py = p.y + cy - y0, pz = p.z - z0;
    let t = (px * s.dx + py * s.dy + pz * s.dz) / step;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - s.dx * step * t, qy = py - s.dy * step * t, qz = pz - s.dz * step * t;
    const r = s.K.radius + (this.world.player.modeName === 'heli' ? this.world.player.mode.aimPad : 0);
    // walls and roofs stop it
    _a.x = x0;
    _a.y = y0;
    _a.z = z0;
    _b.x = x1;
    _b.y = y1;
    _b.z = z1;
    const clear = this.world.collision.lineOfSight(_a, _b);
    if (qx * qx + qy * qy + qz * qz < r * r && !this.world.player.locked) {
      if (clear || t < 0.5) {
        s.active = false;
        this.police.onShotHit(s.kind, s.dx, s.dz);
        return;
      }
    }
    if (!clear) {
      s.active = false;
      bus.emit('sfx', { name: 'thud', volume: 0.4, x: x1, z: z1 });
      return;
    }
    s.x = x1;
    s.y = y1;
    s.z = z1;
    s.d += step;
    if (s.d > s.range) {
      s.active = false;
      bus.emit('police:miss', { kind: s.kind });
    }
  }

  _updateStrips(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    for (const s of this.strips) {
      if (!s.active) continue;
      s.t += dt;
      s.unrolled = Math.min(1, s.unrolled + dt * 2.5);
      if (s.t > STRIP_LIFE) {
        s.active = false;
        continue;
      }
      if (s.used || this.police.seq) continue;
      // crossing test: the player's centre within the strip's footprint
      const dx = p.x - s.x, dz = p.z - s.z;
      if (Math.abs(dx) > s.len || Math.abs(dz) > s.len) continue;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      const along = dx * fx + dz * fz; // across the strip
      const lat = -dx * fz + dz * fx; // along the strip
      if (Math.abs(along) < 1.3 && Math.abs(lat) < (s.len / 2) * s.unrolled && Math.abs(p.y - s.y) < 1.2) {
        if (this.police.onSpikes(s)) s.used = true;
      }
    }
  }

  _render() {
    const B = this.beams, D = this.darts;
    const bm = B.instanceMatrix.array, dm = D.instanceMatrix.array;
    let nb = 0, nd = 0;
    const blink = ((this.world.time.elapsed * 10) | 0) % 2;
    for (const s of this.shots) {
      if (!s.active) continue;
      const c = s.K.color;
      if (s.stage !== 'fly') {
        // aim line: thin and blinking while tracking, thicker and solid once locked
        const lock = s.stage === 'lock';
        if (lock || blink) {
          nb = this._beam(bm, nb, s.ox, s.oy, s.oz, s.tx, s.ty, s.tz, lock ? 0.07 : 0.035);
          const k = lock ? 1 : 0.6;
          B.setColorAt(nb - 1, _col.setRGB(c[0] * k, c[1] * k, c[2] * k));
        }
      } else {
        const big = s.kind === 'net' ? 1.6 : s.kind === 'beanbag' ? 0.32 : 0.18;
        writeMatrix(dm, nd * 16, s.x, s.y, s.z, Math.atan2(s.dx, s.dz), 0, big, s.kind === 'net' ? 0.25 : big, big);
        D.setColorAt(nd, _col.setRGB(c[0], c[1], c[2]));
        nd++;
        // taser wires trail back to the officer
        if (s.kind === 'taser' && nb < MAX_SHOTS * 2) {
          nb = this._beam(bm, nb, s.ox, s.oy, s.oz, s.x, s.y, s.z, 0.015);
          B.setColorAt(nb - 1, _col.setRGB(0.85, 0.85, 0.8));
        }
      }
    }
    // jammer beam
    if (this.jamSrc && this.jam > 0 && (blink || this.jam > 0.7)) {
      const p = this.world.player.pos;
      const j = this.jamSrc;
      nb = this._beam(bm, nb, j.x, j.y + 2, j.z, p.x, p.y + 0.3, p.z, 0.03 + this.jam * 0.08);
      B.setColorAt(nb - 1, _col.setRGB(0.75, 0.35, 1));
    }
    B.count = nb;
    D.count = nd;
    if (nb) {
      B.instanceMatrix.needsUpdate = true;
      B.instanceColor.needsUpdate = true;
    }
    if (nd) {
      D.instanceMatrix.needsUpdate = true;
      D.instanceColor.needsUpdate = true;
    }
    // spike strips
    const S = this.stripMesh;
    const sm = S.instanceMatrix.array;
    let ns = 0;
    for (const s of this.strips) {
      if (!s.active) continue;
      writeMatrix(sm, ns * 16, s.x, s.y + 0.02, s.z, s.yaw, 0, Math.max(0.05, s.len * s.unrolled), 1, 1);
      ns++;
    }
    if (ns !== S.count || ns) {
      S.count = ns;
      S.instanceMatrix.needsUpdate = true;
    }
  }

  _beam(arr, n, ax, ay, az, bx, by, bz, w) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) return n;
    const pitch = Math.asin(Math.max(-1, Math.min(1, dy / len)));
    writeMatrix(arr, n * 16, ax, ay, az, Math.atan2(dx, dz), pitch, w, w, len);
    return n + 1;
  }
}

const _col = new THREE.Color();

/** A unit-length spike strip lying along x: a yellow-black hinged bar with teeth. */
function stripGeometry() {
  const parts = [];
  const add = (w, h, d, x, y, z, c) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  };
  const seg = 8;
  for (let i = 0; i < seg; i++) {
    const x = -0.5 + (i + 0.5) / seg;
    add(1 / seg - 0.004, 0.05, 0.32, x, 0.025, 0, i % 2 ? [0.08, 0.08, 0.08] : [0.95, 0.72, 0.05]);
  }
  // teeth are thin boxes; x scales with the strip so keep them narrow in x
  for (let i = 0; i < 24; i++) add(0.006, 0.09, 0.03, -0.49 + (i + 0.5) / 24.5, 0.07, (i % 2 ? 1 : -1) * 0.09, [0.75, 0.77, 0.8]);
  return mergeSimple(parts);
}

function mergeSimple(parts) {
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

