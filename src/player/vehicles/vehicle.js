import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp } from '../../core/math.js';
import { Mode, isSoftTarget } from '../player.js';

export const G = 9.81;
const _box = new THREE.Box3();

/**
 * Shared base for rideable vehicles (scooter, bike, Wreck).
 *  - owns one model per vehicle type: summoned under the player on enter, left parked (or lying
 *    on its side after a crash) in the world on exit, so there is never more than one of each;
 *  - ground slope sampling that works on terrain, bridge decks and roofs;
 *  - horn, looping engine sound, HUD hint.
 * Subclasses implement buildModel() and update(dt).
 */
export class VehicleMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.model = null;
    this.v = 0; // signed speed along the heading (m/s)
    this.steer = 0; // road-wheel angle (rad), positive = right
    this.steerAmt = 0; // the rider's hands: -1..1 of the available lock, slewed from the keys
    this.slope = 0; // smoothed grade along the heading, + = uphill
    this.pop = 1;
    this.crashed = false; // set before knockdown so exit() leaves the vehicle lying down
    this.hintT = 0;
    this.hintText = '';
    this.hornSound = 'horn';
    this.parkLean = 0;
    this.loopName = 'engine';
    this._loop = { id: '', name: '', volume: 0, rate: 1 };
    this._stop = { id: '' };
    this._hud = { gauge: null, gaugeLabel: '', hint: '' };
    this.ploughSpeed = 3; // m/s: faster than this, pedestrians are run over instead of blocking
    this.runOverKeep = 0.94; // fraction of speed kept per pedestrian hit
    this.jolt = 0; // 0..1, decays: a knock from running something over
  }

  ploughs(obj) {
    return isSoftTarget(obj) && this.player.speed > this.ploughSpeed;
  }

  onRunOver(hit, impact) {
    if (impact < 1) return;
    const p = this.player;
    const keep = 1 - (1 - this.runOverKeep) * Math.min(1, impact / 10);
    p.vel.x *= keep;
    p.vel.z *= keep;
    this.v *= keep;
    this.jolt = Math.min(1, this.jolt + 0.6);
    this.world.cameraRig?.addShake(Math.min(0.35, impact * 0.02));
  }

  buildModel() {
    return null;
  }

  enter(prev, opts = {}) {
    const p = this.player;
    if (!this.model) this.model = this.buildModel();
    const root = this.model.root;
    const resume = opts.resume && this.isParked();
    if (resume) {
      // climb back on where it was left (upright again if it was lying on its side)
      p.pos.set(root.position.x, this.world.collision.groundAt(root.position.x, root.position.z, root.position.y + 0.5), root.position.z);
      p.heading = root.rotation.y;
      p.vel.set(0, 0, 0);
      p.onGround = true;
    }
    root.removeFromParent();
    p.tilt.add(root);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(resume ? 1 : 0.05);
    this.pop = resume ? 1 : 0;
    this.crashed = false;
    this.jolt = 0;
    this.steer = 0;
    this.steerAmt = 0;
    this.slope = 0;
    // keep whatever momentum the player had along the heading
    this.v = clamp(p.vel.x * Math.sin(p.heading) + p.vel.z * Math.cos(p.heading), -2, this.topSpeed);
    p.vel.x = Math.sin(p.heading) * this.v;
    p.vel.z = Math.cos(p.heading) * this.v;
    p.character.setOutfit('student');
    p.character.blend = 16;
    const r = this.model.rider;
    p.character.group.position.set(r.x, r.y, r.z);
    // the always-on controls panel lists the keys; the one-off hint is only for players who turned it off
    this.hintT = this.world.settings?.showControls === false ? 6 : 0;
    this._loop.id = `vehicle-${this.name}`;
    this._loop.name = this.loopName;
    this._stop.id = this._loop.id;
    bus.emit('sfx', { name: 'click', volume: 0.6 });
  }

  /** True while the vehicle stands (or lies) in the world without its rider. */
  isParked() {
    return !!this.model && this.model.root.parent === this.world.scene;
  }

  exit() {
    bus.emit('sfx:stop', this._stop);
    this.leaveBehind(this.crashed);
    this.crashed = false;
  }

  /** Detach the model and leave it in the world: parked upright, or fallen over after a crash. */
  leaveBehind(fallen) {
    const p = this.player;
    const root = this.model.root;
    root.removeFromParent();
    this.world.scene.add(root);
    root.scale.setScalar(1);
    const y = this.world.collision.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.5);
    root.position.set(p.pos.x, y, p.pos.z);
    if (fallen) {
      const side = Math.random() < 0.5 ? -1 : 1;
      root.rotation.set(0, p.heading + (Math.random() - 0.5) * 0.9, side * 1.42);
      root.updateMatrixWorld(true);
      _box.setFromObject(root);
      root.position.y += y - _box.min.y;
    } else {
      root.rotation.set(0, p.heading, this.parkLean);
    }
    this.onLeave(fallen);
  }

  /** Hook: reset animated parts when the model is left behind. */
  onLeave() {}

  /** Scale-in "pop" when the vehicle is summoned. */
  updatePop(dt) {
    if (this.pop >= 1) return;
    this.pop = Math.min(1, this.pop + dt / 0.3);
    const t = this.pop - 1;
    const s = 1 + 2.70158 * t * t * t + 1.70158 * t * t; // ease-out-back
    this.model.root.scale.setScalar(Math.max(0.05, s));
  }

  /**
   * Grade (rise/run) along (dx,dz) measured from the walkable surface (terrain, bridge deck or roof)
   * `half` metres ahead and behind the player. + = uphill.
   */
  groundSlope(dx, dz, half) {
    const p = this.player;
    const col = this.world.collision;
    const a = col.groundAt(p.pos.x + dx * half, p.pos.z + dz * half, p.pos.y, 0.9);
    const b = col.groundAt(p.pos.x - dx * half, p.pos.z - dz * half, p.pos.y, 0.9);
    return clamp((a - b) / (2 * half), -0.45, 0.45);
  }

  /**
   * Arcade steering input: the keys move the hands toward full lock at a constant rate (no
   * exponential lag), and back to centre / across to the other side faster still. `up` and `back`
   * are in "full locks per second".
   */
  slewSteer(target, dt, up, back) {
    const s = this.steerAmt;
    const rate = target === 0 || target * s < 0 || Math.abs(target) < Math.abs(s) ? back : up;
    const d = rate * dt;
    this.steerAmt = Math.abs(target - s) <= d ? target : s + Math.sign(target - s) * d;
    return this.steerAmt;
  }

  /** H: horn / bell — scares NPCs out of the way. */
  updateHorn() {
    if (!input.pressed('KeyH')) return;
    const p = this.player;
    bus.emit('sfx', { name: this.hornSound, volume: 1, rate: this.hornRate || 1, x: p.pos.x, z: p.pos.z });
    bus.emit('player:horn', { x: p.pos.x, z: p.pos.z, kind: this.hornSound });
    bus.emit('npc:scare', { x: p.pos.x, z: p.pos.z, r: this.hornRange || (this.hornSound === 'horn' ? 22 : 12) });
  }

  /** Update the looping vehicle sound (payload object reused every frame). */
  sound(volume, rate) {
    const l = this._loop;
    l.volume = volume;
    l.rate = rate;
    bus.emit('sfx:loop', l);
  }

  /** Emit traffic:crash for a hit on a road vehicle. */
  trafficCrash(kind, impact) {
    if (this.world.traffic) return; // the traffic system reports its own collisions
    const p = this.player;
    bus.emit('traffic:crash', { x: p.pos.x, z: p.pos.z, impact, with: kind });
  }

  hudInfo(gauge, label, dt) {
    this.hintT -= dt;
    const h = this._hud;
    h.gauge = gauge;
    h.gaugeLabel = label;
    h.hint = this.hintT > 0 ? this.hintText : '';
  }

  hud() {
    return this._hud;
  }
}

/**
 * Most yaw rate (rad/s) the steering may ask for at speed vs (m/s): the kinematic full lock at low
 * speed, then an arcade lateral-acceleration budget aLat, but never below minYaw so a fast ride can
 * still make a street corner.
 */
export function yawLimit(vs, wheelbase, lock, aLat, minYaw) {
  const kin = (vs * Math.tan(lock)) / wheelbase;
  return Math.min(kin, Math.max(aLat / Math.max(vs, 0.1), minYaw));
}

export const isRoadVehicle =(kind) => kind === 'car' || kind === 'bus' || kind === 'police' || kind === 'truck';
