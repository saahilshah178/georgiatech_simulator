// Missiles (Z): a shoulder launcher that is only good for one thing, GTPD's helicopters
// (src/traffic/helicopters.js). It works while one is up.
//
// Aiming is the camera's: hold the crosshair on a helicopter (within CONE, or the helicopter's own
// width when it is close, with nothing in between) for LOCK_T and the reticle locks. A locked missile
// steers toward where its helicopter will be, as hard as TURN allows, so it still misses one that gets a
// building in the way. Fired without a lock it flies dead straight along the crosshair and only a good
// lead gets it there. Either way it has to pass within HIT_R of the cabin. It goes off against a wall,
// a roof or the ground, and burns out after LIFE; none of that hurts anybody.
// You carry MAX; each one fired comes back RELOAD seconds later, one at a time.
//
// From the seat of a stolen helicopter (modes/heli.js) the launcher is always live, and flown within LOW
// of the street it takes GTPD's cruisers as well (Units.targets / Units.blast): the crosshair has to be
// held closer (CAR_CONE) on one within CAR_RANGE for the lock, and an unlocked missile goes to the spot
// on the ground the crosshair is on. Fired from higher up, a missile does nothing to a car.
//
// The smoke trails and fireballs are drawn here too, for the missiles, for a helicopter going down and for
// a burning cruiser (bus 'fx:boom' {x, y, z, size}, 'fx:smoke' {x, y, z, size}, 'fx:fire' {x, y, z, size}).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';
import { nightUniforms } from '../world/nightlights.js';

export const MAX = 3;
export const RELOAD = 14; // s for one missile to come back
const GAP = 1; // s between launches
const SPEED = 85; // m/s once the motor is burning
const BOOST = 0.3; // s to get there
const TURN = 1.5; // rad/s a locked missile can steer
const LIFE = 4; // s of fuel
const RANGE = 260; // m: how far away a helicopter can be locked
const CONE = 0.055; // rad off the crosshair that still counts as on target
const HELI_R = 3.2; // m: a helicopter as a target, for the lock and for the hit
const LOCK_T = 0.55; // s on target for a lock
const SLIP = 0.3; // s of lock kept in hand, so a twitch off the target does not lose it
const LOW = 40; // m above the street: a stolen helicopter flown lower than this can hit cruisers
const CAR_RANGE = 170; // m: how far away a cruiser can be locked
const CAR_CONE = 0.032; // rad off the crosshair that still counts as on a cruiser
const CAR_R = 2.6; // m: a cruiser as a target, for the lock and for the hit
const CAR_Y = 0.7; // m above its wheels: where a missile goes for it
const NO_FIRE = new Set(['drone', 'busride', 'tumble']);
// not a target: not there, already coming down, or the one the player stole
const gone = (h) => !h.active || h.down || h.stolen;
// a cruiser that is no longer the one that was locked: removed, already a wreck, or its slot reused
const towed = (v, id) => !v.active || v.wreck || v.id !== id;
const LIVE = 4;
const PUFFS = 220;
const TRAIL = 2.4; // m of flight per puff of trail

const FIRE = 0, TRAIL_SMOKE = 1, BLACK = 2;
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _want = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _z = new THREE.Vector3(0, 0, 1);
const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };

export class Missiles {
  constructor(world) {
    this.world = world;
    this.count = MAX;
    this.reload = 0; // s until the next one is back
    this._gap = 0;
    this.armed = false; // there is something to shoot at and the player could fire
    this.target = null; // the helicopter or cruiser under the crosshair
    this.car = false; // ... which of the two it is
    this.tid = 0; // ... and the cruiser's id when it was picked up
    this.low = false; // flying a stolen helicopter low enough to hit cruisers
    this.high = false; // the crosshair is on a cruiser, from too high up
    this.cars = null; // the cruisers in play while a stolen helicopter is flown
    this._cars = [];
    this.lockT = 0;
    this.locked = false;
    this.dist = 0;
    this._hinted = false;
    this._hintedCar = false;
    this.list = [];
    for (let i = 0; i < LIVE; i++) this.list.push({ active: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, t: 0, target: null, car: false, ground: false, gen: 0, puff: 0 });
    this.puffs = [];
    for (let i = 0; i < PUFFS; i++) this.puffs.push({ active: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 1, shade: 1 });
    this._next = 0;
    this._build();
    bus.on('fx:boom', (e) => this.boom(e.x, e.y, e.z, e.size || 1));
    bus.on('fx:smoke', (e) => this._puff(BLACK, e.x, e.y, e.z, 0, 1.2, 0, e.size || 1.6, 1.6));
    bus.on('fx:fire', (e) => this._puff(FIRE, e.x, e.y, e.z, 0, 2.2, 0, e.size || 1.4, 0.55));
  }

  _build() {
    // the same soft round puff as the smoke bombs: an alpha map painted in grey on black
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 64, 64);
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, '#f0f0f0');
    grad.addColorStop(0.45, '#a8a8a8');
    grad.addColorStop(0.8, '#383838');
    grad.addColorStop(1, '#000');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false });
    this.puffMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, PUFFS);
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3);
    this.puffMesh.renderOrder = 6;
    // nose toward +Z: a tube, a pointed nose and a bright tail
    const body = new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8).rotateX(Math.PI / 2);
    const nose = new THREE.ConeGeometry(0.08, 0.28, 8).rotateX(Math.PI / 2).translate(0, 0, 0.59);
    const paint = (geo, r, gr, b) => {
      const n = geo.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([r, gr, b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    };
    const merged = mergeGeometries([paint(body, 0.82, 0.84, 0.82), paint(nose, 0.75, 0.16, 0.1)]);
    this.bodyMesh = new THREE.InstancedMesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true }), LIVE);
    for (const m of [this.puffMesh, this.bodyMesh]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = false;
      m.count = 0;
      m.visible = false;
    }
    this.world.scene.add(this.puffMesh, this.bodyMesh);
  }

  _helis() {
    return this.world.traffic?.police?.helis?.list || null;
  }

  /** Can the player use the launcher at all right now? */
  _able() {
    const w = this.world;
    const pl = w.player;
    return !pl.locked && !NO_FIRE.has(pl.modeName) && !pl.mode?.busy && !w.traffic?.police?.seq && !w.pickup?.venue;
  }

  /** True while the player is at the stick of a stolen helicopter. */
  _flying() {
    const pl = this.world.player;
    return pl.modeName === 'heli' && !pl.mode.busy;
  }

  /**
   * How far off the crosshair (rad, along _dir from the camera) a target at (x, y, z) is, or Infinity if
   * that is outside `cone` (or the target's own width `r` when it is close) or it is beyond `range`.
   */
  _off(x, y, z, r, cone, range) {
    const o = this.world.camera.position;
    const p = this.world.player.pos;
    const vx = x - o.x, vy = y - o.y, vz = z - o.z;
    const l = Math.hypot(vx, vy, vz);
    const t = vx * _dir.x + vy * _dir.y + vz * _dir.z;
    if (t <= 0 || l < 1) return Infinity;
    const ang = Math.acos(Math.min(1, t / l));
    if (ang > Math.max(cone, Math.atan2(r, l))) return Infinity;
    if (Math.hypot(x - p.x, y - p.y, z - p.z) > range) return Infinity;
    return ang;
  }

  /** The helicopter or cruiser under the crosshair, and how long it has been there. */
  _aim(dt) {
    const w = this.world;
    const helis = this._helis();
    const pl = w.player;
    const able = this._able();
    const fly = this._flying();
    let up = false;
    let best = null, bestCar = false;
    if (helis) for (const h of helis) if (!gone(h)) up = true;
    this.cars = fly ? w.traffic?.police?.units?.targets(this._cars) || null : null;
    this.low = fly && pl.pos.y - w.terrain.heightAt(pl.pos.x, pl.pos.z) <= LOW;
    this.high = false;
    if ((up || this.cars) && able) {
      w.camera.getWorldDirection(_dir);
      let bestA = Infinity;
      if (up) {
        for (const h of helis) {
          if (gone(h)) continue;
          const ang = this._off(h.x, h.y, h.z, HELI_R, CONE, RANGE);
          if (ang >= bestA) continue;
          bestA = ang;
          best = h;
        }
      }
      if (this.cars) {
        for (const v of this.cars) {
          const ang = this._off(v.x, v.y + CAR_Y, v.z, CAR_R, CAR_CONE, CAR_RANGE);
          if (ang >= bestA) continue;
          bestA = ang;
          best = v;
          bestCar = true;
        }
      }
      if (best) {
        _a.x = pl.pos.x;
        _a.y = pl.pos.y + 1.5;
        _a.z = pl.pos.z;
        _b.x = best.x;
        _b.y = bestCar ? best.y + CAR_Y + 0.6 : best.y - 0.4;
        _b.z = best.z;
        if (!w.collision.lineOfSight(_a, _b)) best = null;
      }
      // a cruiser under the crosshair from too high up: no lock, and the sight says why
      if (best && bestCar && !this.low) {
        this.high = true;
        best = null;
      }
    }
    this.armed = (up || fly) && able;
    const was = this.locked;
    if (best && best === this.target && (!bestCar || best.id === this.tid)) this.lockT = Math.min(LOCK_T + SLIP, this.lockT + dt);
    else if (best) {
      this.target = best;
      this.car = bestCar;
      this.tid = bestCar ? best.id : 0;
      this.lockT = 0;
    } else {
      this.lockT -= dt * 3;
      if (this.lockT <= 0 || !this.target || (this.car ? towed(this.target, this.tid) || !this.low : gone(this.target))) {
        this.lockT = 0;
        this.target = null;
      }
    }
    this.locked = !!this.target && this.lockT >= LOCK_T;
    if (this.target) this.dist = Math.hypot(this.target.x - pl.pos.x, this.target.y - pl.pos.y, this.target.z - pl.pos.z);
    if (this.locked && !was) bus.emit('sfx', { name: 'beep', volume: 0.5, rate: 2.4 });
    const touch = w.isMobile || w.params?.has?.('touch');
    if (this.armed && up && !this._hinted && this.count > 0) {
      this._hinted = true;
      bus.emit('hint', { text: touch ? 'Hold the crosshair on the helicopter until it locks, then tap Missile' : '<kbd>Z</kbd> Missile: hold the crosshair on the helicopter until it locks', time: 5 });
    }
    if (!up) this._hinted = false;
    // once a flight, the first time a cruiser is near enough to matter
    if (this.armed && fly && !this._hintedCar && this.count > 0 && this._carNear(CAR_RANGE * 1.3)) {
      this._hintedCar = true;
      bus.emit('hint', { text: touch ? 'Fly low and hold the crosshair on a cruiser until it locks, then tap Missile' : '<kbd>Z</kbd> Missile: fly low and hold the crosshair on a cruiser until it locks', time: 5 });
    }
    if (!fly) this._hintedCar = false;
  }

  _carNear(r) {
    const p = this.world.player.pos;
    for (const v of this.cars) if (Math.hypot(v.x - p.x, v.z - p.z) < r) return true;
    return false;
  }

  /** What the crosshair shows (src/ui/reticle.js), or null when there is nothing to shoot at. */
  reticle() {
    if (!this.armed) return null;
    return { lock: this.target ? Math.min(1, this.lockT / LOCK_T) : 0, locked: this.locked, dist: this.dist, ammo: this.count, note: this.high ? 'Too high for cruisers' : '' };
  }

  /** Fire one if there is one to fire. True if it went. */
  fire() {
    const w = this.world;
    const pl = w.player;
    if (this._gap > 0 || !this._able()) return false;
    if (!this.armed) {
      this._gap = GAP;
      bus.emit('toast', { text: 'Missiles are for helicopters, and none is up', icon: '🚀', time: 1.8 });
      return false;
    }
    if (this.count <= 0) {
      this._gap = GAP;
      bus.emit('toast', { text: `Out of missiles. Next one in ${Math.ceil(this.reload)} s`, icon: '🚀', time: 1.6 });
      return false;
    }
    const m = this.list.find((q) => !q.active);
    if (!m) return false;
    const cam = w.camera;
    cam.getWorldDirection(_dir);
    _right.crossVectors(_dir, _up).normalize();
    const p = pl.pos;
    const fly = this._flying();
    // off the shoulder, or from under the nose of the helicopter
    const fwd = fly ? 3.2 : 0.6;
    m.x = p.x + _right.x * 0.35 + _dir.x * fwd;
    m.y = p.y + (fly ? 0.7 + _dir.y * fwd : 1.5);
    m.z = p.z + _right.z * 0.35 + _dir.z * fwd;
    const h = this.locked ? this.target : null;
    const car = !!h && this.car;
    // at the target, or at the point far along the crosshair
    if (h) _want.set(h.x - m.x, h.y + (car ? CAR_Y : 0) - m.y, h.z - m.z);
    else {
      let far = 300;
      if (fly) {
        // the camera rides well behind the helicopter: go for the spot the crosshair is on, not past it
        const hit = w.collision.raycast(cam.position, _dir, 300, true);
        if (hit && hit.dist > 25) far = hit.dist;
      }
      _want.set(cam.position.x + _dir.x * far - m.x, cam.position.y + _dir.y * far - m.y, cam.position.z + _dir.z * far - m.z);
    }
    _want.normalize();
    m.dx = _want.x;
    m.dy = _want.y;
    m.dz = _want.z;
    m.t = 0;
    m.puff = 0;
    m.target = h;
    m.car = car;
    m.ground = fly && this.low;
    m.gen = !h ? 0 : car ? h.id : h.gen;
    m.active = true;
    if (this.count === MAX) this.reload = RELOAD;
    this.count--;
    this._gap = GAP;
    bus.emit('sfx', { name: 'rocket', volume: 0.9 });
    w.cameraRig?.addShake(0.25);
    for (let i = 0; i < 5; i++) this._puff(TRAIL_SMOKE, m.x - m.dx * i * 0.5, m.y - m.dy * i * 0.5, m.z - m.dz * i * 0.5, 0, 0.6, 0, 1.1, 0.9);
    return true;
  }

  _puff(kind, x, y, z, vx, vy, vz, size, life) {
    // the oldest one is reused when they run out
    const f = this.puffs[this._next];
    this._next = (this._next + 1) % PUFFS;
    f.active = true;
    f.kind = kind;
    f.x = x;
    f.y = y;
    f.z = z;
    f.vx = vx;
    f.vy = vy;
    f.vz = vz;
    f.t = 0;
    f.life = life * (0.8 + Math.random() * 0.4);
    f.s = size * (0.8 + Math.random() * 0.4);
    f.shade = 0.85 + Math.random() * 0.15;
  }

  /** A fireball and the smoke it leaves, `size` 1 for a missile going off, bigger for a helicopter. */
  boom(x, y, z, size = 1) {
    const n = Math.round(7 + size * 5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 1;
      const c = Math.sqrt(1 - e * e);
      const v = (2 + Math.random() * 5) * size;
      this._puff(FIRE, x, y, z, Math.sin(a) * c * v, e * v + 1.5, Math.cos(a) * c * v, 3.4 * size, 0.7 + size * 0.2);
    }
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (1 + Math.random() * 2.5) * size;
      this._puff(BLACK, x, y, z, Math.sin(a) * v, 1 + Math.random() * 2.5, Math.cos(a) * v, 2.8 * size, 2.2 + size * 0.6);
    }
    bus.emit('sfx', { name: 'boom', volume: Math.min(1, 0.6 + size * 0.2), rate: 1.15 - Math.min(0.4, size * 0.15), x, z });
    const p = this.world.player.pos;
    const d = Math.hypot(x - p.x, y - p.y, z - p.z);
    if (d < 90) this.world.cameraRig?.addShake(Math.min(1, size * 0.9) * (1 - d / 90));
  }

  update(dt) {
    const w = this.world;
    this._gap -= dt;
    if (this.count < MAX) {
      this.reload -= dt;
      if (this.reload <= 0) {
        this.count++;
        this.reload = this.count < MAX ? RELOAD : 0;
      }
    }
    this._aim(dt);
    if (w.started && !w.paused && input.pressed('KeyZ')) this.fire();
    const helis = this._helis();
    const col = w.collision;
    const units = w.traffic?.police?.units;
    // a missile already in the air still finds its cruiser after the player has bailed out
    let cars = this.cars;
    if (!cars && units && this.list.some((m) => m.active && m.ground)) cars = units.targets(this._cars);
    for (const m of this.list) {
      if (!m.active) continue;
      m.t += dt;
      const speed = SPEED * Math.min(1, 0.35 + (0.65 * m.t) / BOOST);
      const h = m.target;
      if (h) {
        if (m.car ? towed(h, m.gen) : gone(h) || h.gen !== m.gen) m.target = null;
        else {
          // steer at where it will be when the missile gets there
          const ty = m.car ? h.y + CAR_Y : h.y;
          const tvx = m.car ? h.dyn.vx : h.vx, tvy = m.car ? 0 : h.vy, tvz = m.car ? h.dyn.vz : h.vz;
          const d = Math.hypot(h.x - m.x, ty - m.y, h.z - m.z);
          const lead = Math.min(1.2, d / speed);
          _want.set(h.x + tvx * lead - m.x, ty + tvy * lead - m.y, h.z + tvz * lead - m.z).normalize();
          _dir.set(m.dx, m.dy, m.dz);
          const ang = _dir.angleTo(_want);
          if (ang > 1e-4) _dir.lerp(_want, Math.min(1, (TURN * dt) / ang)).normalize();
          m.dx = _dir.x;
          m.dy = _dir.y;
          m.dz = _dir.z;
        }
      }
      const step = speed * dt;
      const x1 = m.x + m.dx * step, y1 = m.y + m.dy * step, z1 = m.z + m.dz * step;
      // a helicopter within reach of this step?
      let got = null;
      if (helis) {
        for (const q of helis) {
          if (gone(q)) continue;
          const px = q.x - m.x, py = q.y + 0.2 - m.y, pz = q.z - m.z;
          let t = (px * m.dx + py * m.dy + pz * m.dz) / step;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - m.dx * step * t, ey = py - m.dy * step * t, ez = pz - m.dz * step * t;
          if (ex * ex + ey * ey + ez * ez < HELI_R * HELI_R) {
            got = q;
            break;
          }
        }
      }
      if (got) {
        m.active = false;
        this.boom(got.x, got.y, got.z, 1.6);
        w.traffic.police.helis.hit(got, m.dx, m.dz);
        continue;
      }
      // a cruiser, for one fired from a stolen helicopter flown low
      if (m.ground && cars) {
        for (const q of cars) {
          if (!q.active || q.wreck) continue;
          const px = q.x - m.x, py = q.y + CAR_Y - m.y, pz = q.z - m.z;
          let t = (px * m.dx + py * m.dy + pz * m.dz) / step;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - m.dx * step * t, ey = py - m.dy * step * t, ez = pz - m.dz * step * t;
          if (ex * ex + ey * ey + ez * ez < CAR_R * CAR_R) {
            got = q;
            break;
          }
        }
        if (got) {
          m.active = false;
          this.boom(got.x, got.y + CAR_Y, got.z, 1.4);
          units.blast(got, m.dx, m.dz);
          continue;
        }
      }
      _a.x = m.x;
      _a.y = m.y;
      _a.z = m.z;
      _b.x = x1;
      _b.y = y1;
      _b.z = z1;
      if (!col.lineOfSight(_a, _b) || y1 < w.terrain.heightAt(x1, z1) + 0.1 || m.t > LIFE) {
        m.active = false;
        this.boom(m.x, m.y, m.z, m.t > LIFE ? 0.6 : 1);
        continue;
      }
      m.puff += step;
      while (m.puff > TRAIL) {
        m.puff -= TRAIL;
        const k = m.puff / step;
        this._puff(TRAIL_SMOKE, x1 - m.dx * step * k, y1 - m.dy * step * k, z1 - m.dz * step * k, 0, 0.4, 0, 0.9, 1.1);
      }
      m.x = x1;
      m.y = y1;
      m.z = z1;
      // the motor's flame
      this._puff(FIRE, m.x - m.dx * 0.9, m.y - m.dy * 0.9, m.z - m.dz * 0.9, 0, 0, 0, 0.9, 0.12);
    }
    for (const f of this.puffs) {
      if (!f.active) continue;
      f.t += dt;
      if (f.t >= f.life) {
        f.active = false;
        continue;
      }
      const drag = 1 - Math.min(1, dt * (f.kind === FIRE ? 3.5 : 1.5));
      f.vx *= drag;
      f.vy = f.vy * drag + (f.kind === FIRE ? 0 : 0.5 * dt);
      f.vz *= drag;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
    }
    this._render();
  }

  _render() {
    const cam = this.world.camera;
    const day = 1 - 0.65 * (nightUniforms.uLampNight.value || 0);
    const P = this.puffMesh;
    let n = 0;
    for (const f of this.puffs) {
      if (!f.active) continue;
      const k = f.t / f.life;
      let s;
      if (f.kind === FIRE) {
        // out fast, then gone: white-hot, orange, then a dark ember
        s = f.s * (k < 0.2 ? 0.6 + 2 * k : 1 - (k - 0.2) / 0.8);
        if (k < 0.12) _c.setRGB(1, 0.86, 0.38);
        else if (k < 0.6) _c.setRGB(1, 0.5 - (k - 0.12) * 0.6, 0.04);
        else _c.setRGB(0.8 - (k - 0.6) * 1.5, 0.2 - (k - 0.6) * 0.4, 0.03);
      } else {
        // grows as it thins, and shrinks away at the end
        s = f.s * (0.5 + 1.1 * Math.min(1, k * 3)) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
        const v = (f.kind === BLACK ? 0.07 : 0.62) * f.shade * day;
        _c.setRGB(v, v, v * 1.03);
      }
      _p.set(f.x, f.y, f.z);
      _q.copy(cam.quaternion);
      const sc = Math.max(0.01, s);
      _m.compose(_p, _q, _s.set(sc, sc, sc));
      P.setMatrixAt(n, _m);
      P.setColorAt(n, _c);
      n++;
    }
    P.count = n;
    P.visible = n > 0;
    if (n) {
      P.instanceMatrix.needsUpdate = true;
      P.instanceColor.needsUpdate = true;
    }
    const B = this.bodyMesh;
    let k = 0;
    for (const m of this.list) {
      if (!m.active) continue;
      _p.set(m.x, m.y, m.z);
      _q.setFromUnitVectors(_z, _dir.set(m.dx, m.dy, m.dz));
      _m.compose(_p, _q, _s.set(1.6, 1.6, 1.6));
      B.setMatrixAt(k++, _m);
    }
    B.count = k;
    B.visible = k > 0;
    if (k) B.instanceMatrix.needsUpdate = true;
  }

  /** For the HUD: missiles in hand, and seconds until the next one is back. */
  hud() {
    return { count: this.count, max: MAX, wait: this.count < MAX ? this.reload : 0, armed: this.armed };
  }
}
