import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp } from '../../core/math.js';
import { Mode } from '../player.js';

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
  }

  buildModel() {
    return null;
  }

  enter() {
    const p = this.player;
    if (!this.model) this.model = this.buildModel();
    const root = this.model.root;
    root.removeFromParent();
    p.tilt.add(root);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(0.05);
    this.pop = 0;
    this.crashed = false;
    this.steer = 0;
    this.slope = 0;
    // keep whatever momentum the player had along the heading
    this.v = clamp(p.vel.x * Math.sin(p.heading) + p.vel.z * Math.cos(p.heading), -2, this.topSpeed);
    p.vel.x = Math.sin(p.heading) * this.v;
    p.vel.z = Math.cos(p.heading) * this.v;
    p.character.setOutfit('student');
    p.character.blend = 16;
    const r = this.model.rider;
    p.character.group.position.set(r.x, r.y, r.z);
    this.hintT = 6;
    this._loop.id = `vehicle-${this.name}`;
    this._loop.name = this.loopName;
    this._stop.id = this._loop.id;
    bus.emit('sfx', { name: 'click', volume: 0.6 });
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

  /** H: horn / bell — scares NPCs out of the way. */
  updateHorn() {
    if (!input.pressed('KeyH')) return;
    const p = this.player;
    bus.emit('sfx', { name: this.hornSound, volume: 1, x: p.pos.x, z: p.pos.z });
    bus.emit('player:horn', { x: p.pos.x, z: p.pos.z, kind: this.hornSound });
    bus.emit('npc:scare', { x: p.pos.x, z: p.pos.z, r: this.hornSound === 'horn' ? 22 : 12 });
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

export const isRoadVehicle = (kind) => kind === 'car' || kind === 'bus' || kind === 'police' || kind === 'truck';
