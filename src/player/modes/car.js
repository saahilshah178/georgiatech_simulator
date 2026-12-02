import { bus } from '../../core/events.js';
import { clamp } from '../../core/math.js';
import { CarBase, CAR_SPECS } from '../vehicles/carbase.js';

const CAR_CAMERA = { dist: 8.6, height: 2.4, fov: 62, pitch: 0.2, fovSpeed: 0.42, maxFov: 86, vehicle: true, eye: { x: 0.38, y: 1.18, z: -0.15 } };
// a 12 m bus: pulled well back and up so the whole thing and the road ahead fit; driver's seat up front
const BUS_CAMERA = { dist: 15.5, height: 4.6, fov: 62, pitch: 0.2, fovSpeed: 0.3, maxFov: 74, vehicle: true, eye: { x: 0.62, y: 2.45, z: 4.55 } };

const CAR_CONTROLS = [
  ['W', 'Gas'],
  ['S', 'Brake / reverse'],
  ['A D', 'Steer'],
  ['Shift', 'Boost'],
  ['Space', 'Handbrake'],
  ['H', 'Horn'],
  ['V', 'First / third person'],
  ['E', 'Get out'],
];
const BUS_CONTROLS = [
  ['W', 'Gas'],
  ['S', 'Brake / reverse'],
  ['A D', 'Steer (it is a big wheel)'],
  ['Shift', 'Floor it'],
  ['Space', 'Handbrake'],
  ['H', 'Air horn'],
  ['V', 'Driver\'s seat / chase view'],
  ['E', 'Get out (when slow)'],
];

/**
 * Driving a car taken from traffic or a parking lot (E next to one, see player/rides.js), or a
 * hijacked Stinger bus (world.buses.steal). Entered with player.setMode('car', { car, from }) where
 * `car` comes from world.traffic.takeVehicle(candidate): { type (the traffic system's own id),
 * name ('sedan', 'suv', 'bus', ...), colour, mesh, hw, hz, h, police, bus }.
 * The Wreck's car physics with per-type tuning (a bus is big, slow and turns wide but stays fully
 * controllable); E (slowly) leaves it parked through world.traffic.releaseVehicle().
 * The mode stays 'car' for a bus too, so GTPD, the crowd and the street lights treat it as a vehicle.
 */
export class CarMode extends CarBase {
  constructor(player, world) {
    super(player, world);
    this.name = 'car';
    this.label = 'Car';
    this.icon = '🚙';
    this.key = '';
    this.selectable = false;
    this.camera = { ...CAR_CAMERA, eye: { ...CAR_CAMERA.eye } };
    this.hintText = '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer · <b>Shift</b> boost · <b>Space</b> handbrake · <b>H</b> horn · <b>E</b> get out';
    this.car = null;
    this.isBus = false;
    this.pose = { steer: 0 };
    this.controls = () => (this.isBus ? BUS_CONTROLS : CAR_CONTROLS);
  }

  enter(prev, opts = {}) {
    const p = this.player;
    const car = opts.car;
    const from = opts.from || {};
    this.car = car;
    this.isBus = !!car.bus || car.name === 'bus';
    this.setSpec(specFor(car));
    this.topSpeed = Math.round(this.spec.vBoost * 0.85);
    this.label = this.isBus ? 'Stinger bus' : 'Car';
    this.icon = this.isBus ? '🚌' : '🚙';
    this.hornSound = car.police ? 'siren' : this.isBus ? 'honk' : 'horn';
    this.hornRate = this.isBus ? 0.55 : 1; // a deep air horn
    this.hornRange = this.isBus ? 28 : 0;
    this.hintText = this.isBus
      ? '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer (swing wide!) · <b>H</b> air horn · <b>V</b> driver\'s seat · <b>E</b> get out'
      : '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer · <b>Shift</b> boost · <b>Space</b> handbrake · <b>H</b> horn · <b>E</b> get out';
    // sit where the car stood, driver's seat on the left (+x in the model frame)
    const x = from.x ?? p.pos.x;
    const z = from.z ?? p.pos.z;
    p.pos.set(x, from.y ?? this.world.collision.groundAt(x, z, p.pos.y + 1), z);
    p.heading = from.yaw ?? p.heading;
    // a bus hijacked on the move keeps rolling (set by world.buses.steal); a parked car starts still
    const keep = from.kind === 'bus' ? Math.hypot(p.vel.x, p.vel.z) : 0;
    p.vel.set(Math.sin(p.heading) * keep, 0, Math.cos(p.heading) * keep);
    p.onGround = true;
    if (this.isBus) {
      // the driver sits up front on the left, high over the road
      this.model = { root: car.mesh, rider: { x: 0.62, y: 0.95, z: (car.hz || 6) - 1.45 } };
      this.camera = { ...BUS_CAMERA, eye: { ...BUS_CAMERA.eye } };
    } else {
      const seatY = clamp((car.h || 1.5) * 0.18, 0.2, 0.45);
      this.model = { root: car.mesh, rider: { x: (car.hw || 0.9) * 0.42, y: seatY, z: -0.25 } };
      this.camera = { ...CAR_CAMERA, eye: { ...CAR_CAMERA.eye } };
      this.camera.eye.x = this.model.rider.x;
      this.camera.eye.y = seatY + 0.82;
      this.camera.height = Math.max(2.2, (car.h || 1.5) + 0.9);
    }
    super.enter(prev, opts);
    car.mesh.scale.setScalar(1);
    this.pop = 1;
    p.character.setAnim('drive', this.pose);
    p.character.blend = 30;
    // the stolen-car report: world.traffic.takeVehicle already told GTPD
    bus.emit('player:carjack', { x: p.pos.x, z: p.pos.z, type: car.type, parked: from.kind === 'parked', bus: this.isBus });
    bus.emit('sfx', { name: this.isBus ? 'whoosh' : 'click', volume: 0.8 });
  }

  /** Where the driver steps out: beside the driver's door (a bus's is up front). */
  exitOffset() {
    return this.isBus ? { side: (this.car?.hw || 1.3) + 0.8, fwd: (this.car?.hz || 6) - 1.8 } : null;
  }

  exit() {
    bus.emit('sfx:stop', this._stop);
    const p = this.player;
    const car = this.car;
    const root = this.model.root;
    root.removeFromParent();
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    const traffic = this.world.traffic;
    if (traffic?.releaseVehicle) {
      traffic.releaseVehicle({ type: car.type, colour: car.colour, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.heading });
    } else {
      // no traffic system to hand it back to: leave the mesh standing here
      this.world.scene.add(root);
      root.position.copy(p.pos);
      root.rotation.y = p.heading;
    }
    this.model = null;
    this.car = null;
  }

  animate(dt, throttle, handbrake, stalled, overdrive) {
    const p = this.player;
    const root = this.model.root;
    this.bodyLean();
    if (this.isBus) {
      // a tall body sways more but slowly
      this.lean *= 1.4;
      this.pitchLean *= 0.6;
    }
    root.rotation.set(this.pitchLean, 0, this.lean);
    root.position.y = this.susY;
    const c = p.character;
    c.group.rotation.set(this.pitchLean, 0, this.lean);
    c.group.position.y = this.model.rider.y + this.susY;
    this.pose.steer = clamp(this.steer / 0.5, -1, 1);
    c.setAnim('drive', this.pose);
    this.hudInfo(this.rpm, stalled ? 'Stalled!' : overdrive ? 'Boost' : 'RPM', dt);
  }
}

/** Tuning by type name, else by size (traffic types without a spec of their own). */
function specFor(car) {
  const t = String(car.name || car.type || '').toLowerCase();
  if (car.police) return CAR_SPECS.police;
  if (car.bus) return CAR_SPECS.bus;
  if (CAR_SPECS[t]) return CAR_SPECS[t];
  const len = (car.hz || 2.3) * 2;
  return len > 8 ? CAR_SPECS.bus : len > 5.2 ? CAR_SPECS.pickup : (car.h || 1.5) > 1.7 ? CAR_SPECS.suv : CAR_SPECS.sedan;
}
