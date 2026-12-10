import { bus } from '../core/events.js';

// Getting on and off rides with E (all through world.interact):
//  - a ride you stepped off or crashed off stays where it is; E next to it puts you back on;
//  - E while riding slowly steps off (or out of a car) and leaves the ride parked;
//  - E next to a parked / stopped car takes it (traffic API: enterable / takeVehicle);
//  - E at the driver's window of a stopped / crawling Stinger hijacks it (world.buses.stealable / steal).
// The number keys still summon a ride to wherever you are.

const RIDES = ['scooter', 'bike', 'wreck'];
const SLOW = 3; // m/s: slow enough to step off / on
const CAR_QUERY = 0.25; // s between traffic.enterable() look-ups
const CAR_REACH = 6; // m from a car's side within which E takes it
const COP_REACH = 11; // m for a GTPD cruiser, so one closing in can be taken before it runs you down
const BOARDABLE_FROM = new Set(['walk', 'scooter', 'bike', 'wreck']);

export class Rides {
  constructor(player, world) {
    this.player = player;
    this.world = world;
    this.spots = null;
    this.carCand = null;
    this.busCand = null;
    this.carT = 0;
    this.crashedFrom = null;
    bus.on('player:knockdown', (e) => {
      this.crashedFrom = RIDES.includes(e.mode) ? e.mode : null;
    });
    bus.on('player:recovered', () => this._crashHint());
  }

  /** Spots are registered on the first frame world.interact exists (it is created after the player). */
  _init() {
    const ia = this.world.interact;
    const p = this.player;
    this.spots = RIDES.filter((name) => p.modes[name]).map((name) => {
      const mode = p.modes[name];
      return ia.add({
        x: 0,
        z: 0,
        r: name === 'wreck' ? 3.6 : 2.6,
        label: `Get back on the ${mode.label}`,
        enabled: () => mode.isParked() && p.mode !== mode && this._free(),
        onUse: () => p.setMode(name, { resume: true }),
        mode,
      });
    });
    this.offSpot = ia.add({
      x: 0,
      z: 0,
      r: 3.5,
      label: 'Get off',
      enabled: () => this._canDismount(),
      onUse: () => this.dismount(),
    });
    this.carSpot = ia.add({
      x: 0,
      z: 0,
      r: 4.2,
      label: 'Take the car',
      enabled: () => !!this.carCand && this._free() && p.modeName !== 'wreck',
      onUse: () => this._takeCar(),
    });
    this.busSpot = ia.add({
      x: 0,
      z: 0,
      r: 3.4,
      label: 'Hijack the Stinger',
      enabled: () => !!this.busCand && this._free() && p.modeName !== 'wreck',
      onUse: () => {
        const b = this.busCand;
        this.busCand = null;
        if (b) this.world.buses?.steal(b);
      },
    });
  }

  /** On foot, or on a ride slowly enough to hop off it. */
  _free() {
    const p = this.player;
    return !p.locked && p.onGround && BOARDABLE_FROM.has(p.modeName) && p.speed < SLOW;
  }

  _canDismount() {
    const p = this.player;
    const m = p.mode;
    return !p.locked && p.onGround && p.speed < SLOW && (RIDES.includes(m?.name) || m?.name === 'car');
  }

  update(dt) {
    if (!this.spots) {
      if (!this.world.interact) return;
      this._init();
    }
    const p = this.player;
    for (const s of this.spots) {
      const root = s.mode.model?.root;
      if (root && s.mode.isParked()) {
        s.x = root.position.x;
        s.z = root.position.z;
      }
    }
    // the "get off" spot trails a little behind the rider so a nearby mission / door spot wins
    const off = this.offSpot;
    off.x = p.pos.x - Math.sin(p.heading) * 2.2;
    off.z = p.pos.z - Math.cos(p.heading) * 2.2;
    off.label = p.modeName === 'car' || p.modeName === 'wreck' ? 'Get out' : `Get off the ${p.mode?.label || 'ride'}`;

    this.carT -= dt;
    if (this.carT <= 0) {
      this.carT = CAR_QUERY;
      const traffic = this.world.traffic;
      this.carCand = this._free() && p.modeName !== 'wreck' ? traffic?.enterable?.(p.pos.x, p.pos.z, CAR_REACH, COP_REACH) || null : null;
      if (this.carCand) {
        const c = this.carCand;
        this.carSpot.x = c.x;
        this.carSpot.z = c.z;
        // the prompt sits on the car's centre: reach that far, plus a little for a cruiser still rolling
        this.carSpot.r = Math.hypot(c.x - p.pos.x, c.z - p.pos.z) + (c.name === 'police' ? 3 : 1);
        const what = c.name === 'police' ? 'GTPD cruiser' : c.name === 'bus' ? 'abandoned Stinger bus' : c.name || 'car';
        this.carSpot.label = c.kind === 'parked' ? `Take the ${what}` : `Take the ${what} (carjack)`;
      }
      this.busCand = this._free() && p.modeName !== 'wreck' ? this.world.buses?.stealable?.(p.pos.x, p.pos.z) || null : null;
    }
    // the hijack spot follows the bus's driver's window
    const b = this.busCand;
    if (b) {
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      this.busSpot.x = b.x + fx * 4.4 + fz * 2.2;
      this.busSpot.z = b.z + fz * 4.4 - fx * 2.2;
      this.busSpot.label = `Hijack the <b>${b.route?.name ?? 'Stinger'}</b> bus`;
    }
  }

  /** Step off the current ride (it stays parked where it stands). */
  dismount() {
    const p = this.player;
    const m = p.mode;
    if (!m) return;
    const isCar = m.name === 'car' || m.name === 'wreck';
    // step out to the left (the driver's door; a bus's is up front)
    const off = m.exitOffset?.();
    const side = off ? off.side : isCar ? (m.spec?.track || 1.5) * 0.5 + 0.75 : 0.75;
    const fwd = off ? off.fwd : 0;
    const lx = Math.cos(p.heading) * side + Math.sin(p.heading) * fwd;
    const lz = -Math.sin(p.heading) * side + Math.cos(p.heading) * fwd;
    p.vel.set(0, 0, 0);
    p.setMode('walk');
    const x = p.pos.x + lx;
    const z = p.pos.z + lz;
    if (!this.world.collision.buildingAt(x, z)) {
      p.pos.x = x;
      p.pos.z = z;
      p.pos.y = this.world.collision.groundAt(x, z, p.pos.y + 0.5);
    }
    p.syncVisual();
  }

  _takeCar() {
    const cand = this.carCand;
    const traffic = this.world.traffic;
    this.carCand = null;
    if (!cand || !traffic?.takeVehicle) return;
    // a cruiser taken on the move has rolled on since the last look-up: sit where it is now
    const v = cand.kind === 'traffic' ? cand.ref : null;
    if (v) Object.assign(cand, { x: v.x, y: v.y, z: v.z, yaw: v.yaw });
    const car = traffic.takeVehicle(cand);
    if (car) this.player.setMode('car', { car, from: cand });
  }

  _crashHint() {
    const name = this.crashedFrom;
    this.crashedFrom = null;
    const mode = name && this.player.modes[name];
    if (!mode?.isParked()) return;
    const r = mode.model.root.position;
    const p = this.player.pos;
    if (Math.hypot(r.x - p.x, r.z - p.z) > 40) return;
    bus.emit('hint', { text: `<kbd>E</kbd> next to your ${mode.label} to get back on · or <kbd>${mode.key.replace('Digit', '')}</kbd> to summon it`, time: 4.5 });
  }
}
