import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input } from '../core/input.js';
import { clamp, wrapAngle } from '../core/math.js';
import { Character } from './character.js';

/**
 * Base class for a way of getting around (walk, scooter, bike, Wreck, web swing ...).
 * A mode owns the player's motion while active: it reads `input`, changes player.vel / heading,
 * calls player.integrate(dt) to move + collide, and poses the character.
 */
export class Mode {
  constructor(player, world) {
    this.player = player;
    this.world = world;
    this.name = 'base';
    this.label = 'Base';
    this.icon = '';
    this.key = ''; // KeyboardEvent.code that selects this mode
    this.selectable = true; // listed in the mode bar
    /** Camera profile, see player/camera.js */
    this.camera = {};
    /** Collision radius while in this mode. */
    this.radius = 0.38;
    this.bodyHalfWidth = 0.35;
    this.bodyHalfLength = 0.35;
    this.topSpeed = 5; // m/s, for the HUD gauge
  }
  enter(prevMode, opts) {}
  exit(nextMode) {}
  update(dt) {}
  /** Called when the player overlaps a moving obstacle. `impact` = closing speed (m/s) along the contact normal. */
  onDynamicHit(hit, impact) {
    if (impact > 3.2 && hit.obj.kind !== 'ped') {
      const o = hit.obj;
      this.player.knockdown({ x: o.vx * 0.7 + hit.nx * 3, y: 3 + impact * 0.25, z: o.vz * 0.7 + hit.nz * 3 }, { cause: o.kind, impact });
    }
  }
  /** Called when a wall / tree was hit during integrate(). `impact` = speed into the surface. */
  onStaticHit(res, impact) {}
  /** Optional extra HUD data: { gauge:0..1, gaugeLabel:'', hint:'' } */
  hud() {
    return null;
  }
}

const _res = { hit: false, nx: 0, nz: 0, impact: 0, landed: false, landSpeed: 0, building: null, circle: null };

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0; // yaw; forward = (sin h, 0, cos h)
    this.radius = 0.38;
    this.height = 1.75;
    this.onGround = true;
    this.speed = 0; // horizontal speed (m/s), updated every frame
    this.airTime = 0;
    this.cameraLift = 0;

    this.group = new THREE.Group(); // at pos, yaw = heading
    this.tilt = new THREE.Group(); // modes pitch/roll this
    this.group.add(this.tilt);
    this.character = new Character();
    this.tilt.add(this.character.group);
    world.scene.add(this.group);

    this.modes = {};
    this.modeList = [];
    this.mode = null;
    this.prevModeName = 'walk';
    this.locked = false; // true while knocked down

    // the player's own entry in world.dynamics so traffic / NPCs can see and avoid it
    this.body = world.dynamics.add({ kind: 'player', x: 0, z: 0, y: 0, yaw: 0, hx: 0.35, hz: 0.35, height: 1.75, vx: 0, vz: 0, solid: false, ref: this });

    this.stats = { distance: 0, byMode: {}, topSpeed: 0, crashes: 0, redLights: 0, airTime: 0 };
  }

  get forwardX() {
    return Math.sin(this.heading);
  }
  get forwardZ() {
    return Math.cos(this.heading);
  }
  get modeName() {
    return this.mode ? this.mode.name : '';
  }

  registerMode(mode) {
    this.modes[mode.name] = mode;
    if (!this.modeList.includes(mode)) this.modeList.push(mode);
    return mode;
  }

  setMode(name, opts = {}) {
    const next = this.modes[name];
    if (!next || next === this.mode) return false;
    const prev = this.mode;
    if (prev) {
      prev.exit(next);
      if (prev.selectable) this.prevModeName = prev.name;
    }
    this.mode = next;
    this.tilt.rotation.set(0, 0, 0);
    this.tilt.position.set(0, 0, 0);
    this.character.group.position.set(0, 0, 0);
    this.character.group.rotation.set(0, 0, 0);
    this.character.body.rotation.set(0, 0, 0);
    this.character.body.position.set(0, 0, 0);
    this.cameraLift = 0;
    next.enter(prev, opts);
    bus.emit('player:mode', { name, prev: prev ? prev.name : null, mode: next });
    return true;
  }

  teleport(x, z, heading = this.heading, y = null) {
    this.pos.set(x, y ?? this.world.collision.groundAt(x, z, Infinity), z);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.onGround = true;
    if (this.world.cameraRig) {
      this.world.cameraRig.yaw = heading;
      this.world.cameraRig.snap = true;
    }
    this.syncVisual();
  }

  /**
   * Move by vel*dt, collide with walls / thin obstacles, follow or fall to the ground.
   * opts: { gravity, stepUp, snapDown, radius, height, circles }
   * Returns a shared result {hit, nx, nz, impact, landed, landSpeed, building, circle}.
   */
  integrate(dt, opts = {}) {
    const col = this.world.collision;
    const gravity = opts.gravity ?? 24;
    const stepUp = opts.stepUp ?? 0.5;
    const snapDown = opts.snapDown ?? 0.4;
    const radius = opts.radius ?? this.mode?.radius ?? this.radius;
    const height = opts.height ?? this.height;
    const pos = this.pos;
    const vel = this.vel;
    const res = _res;
    res.hit = false;
    res.impact = 0;
    res.landed = false;
    res.landSpeed = 0;
    res.building = null;
    res.circle = null;

    pos.x += vel.x * dt;
    pos.z += vel.z * dt;

    const hit = col.resolveCircle(pos, radius, height, this.onGround ? stepUp : 0.15, opts.circles !== false);
    if (hit.hit) {
      const vn = vel.x * hit.nx + vel.z * hit.nz;
      res.hit = true;
      res.nx = hit.nx;
      res.nz = hit.nz;
      res.building = hit.building;
      res.circle = hit.circle;
      if (vn < 0) {
        res.impact = -vn;
        vel.x -= vn * hit.nx;
        vel.z -= vn * hit.nz;
      }
    }
    // world edge
    this.clampToWorld();

    // vertical
    const wasGround = this.onGround;
    if (!wasGround || vel.y > 0) vel.y -= gravity * dt;
    pos.y += vel.y * dt;
    if (vel.y > 0) {
      const ceil = col.ceilingAt(pos.x, pos.z, pos.y + height * 0.5);
      if (pos.y + height > ceil) {
        pos.y = ceil - height;
        vel.y = 0;
      }
    }
    const ground = col.groundAt(pos.x, pos.z, pos.y, wasGround ? stepUp : 0.3);
    const snap = wasGround && vel.y <= 0 ? snapDown : 0;
    if (pos.y <= ground + snap && vel.y <= 0.001) {
      if (!wasGround) {
        res.landed = true;
        res.landSpeed = -vel.y;
      }
      pos.y = ground;
      vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
    return res;
  }

  /** Keep the player inside the mapped area (also usable by modes that integrate on their own). */
  clampToWorld() {
    const b = this.world.bounds;
    const m = 6;
    const pos = this.pos;
    const vel = this.vel;
    let hitEdge = false;
    if (pos.x < b.minX + m) { pos.x = b.minX + m; if (vel.x < 0) vel.x = 0; hitEdge = true; }
    if (pos.x > b.maxX - m) { pos.x = b.maxX - m; if (vel.x > 0) vel.x = 0; hitEdge = true; }
    if (pos.z < b.minZ + m) { pos.z = b.minZ + m; if (vel.z < 0) vel.z = 0; hitEdge = true; }
    if (pos.z > b.maxZ - m) { pos.z = b.maxZ - m; if (vel.z > 0) vel.z = 0; hitEdge = true; }
    if (hitEdge) {
      const now = this.world.time.elapsed;
      if (now - (this._edgeToastAt || -99) > 12) {
        this._edgeToastAt = now;
        bus.emit('toast', { text: 'Edge of the map — the rest of Atlanta is stuck in traffic on the Connector.', icon: '🚧', time: 4 });
      }
    }
    return hitEdge;
  }

  /** Knock the player off whatever they are doing: fly, tumble, lie there, get up. */
  knockdown(impulse, info = {}) {
    if (this.locked || !this.modes.tumble) return;
    this.stats.crashes++;
    bus.emit('player:knockdown', { ...info, mode: this.modeName });
    this.setMode('tumble', { impulse, info });
  }

  update(dt) {
    // mode hotkeys
    if (!this.locked && input.enabled) {
      for (const m of this.modeList) {
        if (m.selectable && m.key && input.pressed(m.key)) {
          this.setMode(m.name);
          break;
        }
      }
      if (input.pressed('Tab')) {
        const sel = this.modeList.filter((m) => m.selectable);
        const i = sel.indexOf(this.mode);
        this.setMode(sel[(i + 1) % sel.length].name);
      }
    }
    const px = this.pos.x, pz = this.pos.z;
    this.mode.update(dt);

    // moving obstacles
    const mode = this.mode;
    const hits = this.world.dynamics.overlapCircle(this.pos.x, this.pos.z, mode.radius, this.pos.y, this.height, this.body);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      this.pos.x += h.nx * h.depth;
      this.pos.z += h.nz * h.depth;
      const rvx = this.vel.x - h.obj.vx;
      const rvz = this.vel.z - h.obj.vz;
      const vn = rvx * h.nx + rvz * h.nz;
      const impact = vn < 0 ? -vn : 0;
      if (vn < 0) {
        this.vel.x -= vn * h.nx;
        this.vel.z -= vn * h.nz;
      }
      bus.emit('player:bump', { hit: h, impact });
      this.mode.onDynamicHit(h, impact);
      if (this.mode !== mode) break;
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.airTime = this.onGround ? 0 : this.airTime + dt;
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    if (moved < 50) {
      this.stats.distance += moved;
      this.stats.byMode[this.modeName] = (this.stats.byMode[this.modeName] || 0) + moved;
    }
    if (this.speed > this.stats.topSpeed) this.stats.topSpeed = this.speed;

    this.character.update(dt);
    this.syncVisual();
  }

  syncVisual() {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    const b = this.body;
    b.x = this.pos.x;
    b.z = this.pos.z;
    b.y = this.pos.y;
    b.yaw = this.heading;
    b.vx = this.vel.x;
    b.vz = this.vel.z;
    if (this.mode) {
      b.hx = this.mode.bodyHalfWidth;
      b.hz = this.mode.bodyHalfLength;
    }
  }
}

/** Camera-relative move direction from WASD. Writes unit-ish vector into out {x,z}; returns its length (0..1). */
export function cameraMoveDir(world, out) {
  const yaw = world.cameraRig ? world.cameraRig.yaw : 0;
  const ax = input.axisX;
  const ay = input.axisY;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  let x = fx * ay + rx * ax;
  let z = fz * ay + rz * ax;
  const l = Math.hypot(x, z);
  if (l > 1) {
    x /= l;
    z /= l;
  }
  out.x = x;
  out.z = z;
  return Math.min(1, l);
}

export { clamp, wrapAngle };
