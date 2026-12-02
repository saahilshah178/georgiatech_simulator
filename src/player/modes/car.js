import { bus } from '../../core/events.js';
import { clamp } from '../../core/math.js';
import { CarBase, CAR_SPECS } from '../vehicles/carbase.js';

/**
 * Driving a car taken from traffic or a parking lot (E next to one, see player/rides.js).
 * Entered with player.setMode('car', { car, from }) where `car` comes from
 * world.traffic.takeVehicle(candidate): { type (the traffic system's own id), name ('sedan', 'suv', ...),
 * colour, mesh, hw, hz, h, police }.
 * The Wreck's car physics with per-type tuning; E (slowly) leaves it parked through
 * world.traffic.releaseVehicle().
 */
export class CarMode extends CarBase {
  constructor(player, world) {
    super(player, world);
    this.name = 'car';
    this.label = 'Car';
    this.icon = '🚙';
    this.key = '';
    this.selectable = false;
    this.camera = { dist: 8.6, height: 2.4, fov: 62, pitch: 0.2, fovSpeed: 0.42, maxFov: 86, vehicle: true, eye: { x: 0.38, y: 1.18, z: -0.15 } };
    this.hintText = '<b>W</b> gas · <b>S</b> brake / reverse · <b>A/D</b> steer · <b>Shift</b> boost · <b>Space</b> handbrake · <b>H</b> horn · <b>E</b> get out';
    this.car = null;
    this.pose = { steer: 0 };
  }

  enter(prev, opts = {}) {
    const p = this.player;
    const car = opts.car;
    const from = opts.from || {};
    this.car = car;
    this.setSpec(specFor(car));
    this.topSpeed = Math.round(this.spec.vBoost * 0.85);
    this.hornSound = car.police ? 'siren' : 'horn';
    // sit where the car stood, driver's seat on the left (+x in the model frame)
    const x = from.x ?? p.pos.x;
    const z = from.z ?? p.pos.z;
    p.pos.set(x, from.y ?? this.world.collision.groundAt(x, z, p.pos.y + 1), z);
    p.heading = from.yaw ?? p.heading;
    p.vel.set(0, 0, 0);
    p.onGround = true;
    const seatY = clamp((car.h || 1.5) * 0.18, 0.2, 0.45);
    this.model = { root: car.mesh, rider: { x: (car.hw || 0.9) * 0.42, y: seatY, z: -0.25 } };
    this.camera.eye.x = this.model.rider.x;
    this.camera.eye.y = seatY + 0.82;
    this.camera.height = Math.max(2.2, (car.h || 1.5) + 0.9);
    super.enter(prev, opts);
    car.mesh.scale.setScalar(1);
    this.pop = 1;
    p.character.setAnim('drive', this.pose);
    p.character.blend = 30;
    bus.emit('player:carjack', { x: p.pos.x, z: p.pos.z, type: car.type, parked: from.kind === 'parked' });
    bus.emit('sfx', { name: 'click', volume: 0.8 });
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
  if (CAR_SPECS[t]) return CAR_SPECS[t];
  const len = (car.hz || 2.3) * 2;
  return len > 5.2 ? CAR_SPECS.pickup : (car.h || 1.5) > 1.7 ? CAR_SPECS.suv : CAR_SPECS.sedan;
}
