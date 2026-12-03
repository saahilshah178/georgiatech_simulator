// Blue-light emergency phones (drawn in src/world/landmarks/furniture.js, positions in
// world.landmarks.phones). Press E at one and its lamp strobes while GTPD answers the call:
//   0★  a cruiser comes with its lights on (Units.errand: spawned out of sight, routed to the kerb
//       nearest the phone), an officer gets out (Officers.errand), walks to the phone, or to the player
//       if they are still within NEAR_R of it, has a word, walks back, and the cruiser drives off. If
//       the player has gone, the officer looks around and radios in a false alarm. The first visit with
//       the player there unlocks an achievement. The MISUSE_N-th call within MISUSE_T is misuse of an
//       emergency phone: a charge, a fine and 1★ (the rules at the top of police.js).
//   1★+ the call tells dispatch exactly where the player is (as if reported); no extra unit comes.
// One call at a time; phones do nothing during an arrest. One shared strobe, nothing per phone.
import * as THREE from 'three';
import { bus } from '../core/events.js';

const USE_R = 2.2;
const NEAR_R = 25; // m from the phone: the player is still there, so the officer walks up to them
const MISUSE_N = 3;
const MISUSE_T = 300; // s
const WALK_MAX = 50; // s on foot before the officer gives up and calls it a false alarm
const DRIVE_MAX = 90; // s for the cruiser to get there before the call is dropped
const TALK_T = 5;
const LOOK_T = 3.5;
const HELLO = [
  'Officer: You pressed the button. Everything all right?',
  'Officer: GTPD. Somebody pressed the blue light. That you?',
  'Officer: You called? Everything okay here?',
];
const BYE = [
  'Officer: Okay. The button is for emergencies, but okay.',
  'Officer: Alright. Stay safe out there.',
  'Officer: Good. We will be around.',
];

export class BlueLights {
  constructor(world, police) {
    this.world = world;
    this.police = police;
    this.phones = world.landmarks?.phones || [];
    this.call = null;
    this.last = null; // the latest call with its timings (tStop, tReach, tDone, outcome), for play-tests
    this.presses = [];
    this.visits = 0;
    this._build();
    for (const ph of this.phones) {
      world.interact?.add({
        x: ph.x, y: ph.y + 1, z: ph.z, r: USE_R, label: 'Press the blue-light button',
        enabled: (w) => this._usable(w),
        onUse: () => this.press(ph),
      });
    }
  }

  _usable(w) {
    if (this.call || this.police.seq) return false;
    const pl = w.player;
    return pl.modeName === 'walk' || (pl.modeName === 'swing' && pl.onGround);
  }

  press(ph) {
    const police = this.police;
    if (this.call || police.seq) return;
    const now = this.world.time.elapsed;
    const call = { phone: ph, stage: 'flash', t: 0, at: now, unit: null, officer: null, tStop: -1, tReach: -1, tDone: -1, outcome: '' };
    this.call = call;
    this.last = call;
    bus.emit('sfx', { name: 'callbox', volume: 0.9, x: ph.x, z: ph.z });
    bus.emit('map:marker', { x: ph.x, z: ph.z, color: '#3b82f6', size: 5, pulse: true, group: 'bluelight', label: 'Blue light' });
    const p = this.world.player.pos;
    if (police.wanted.stars > 0) {
      // dispatch now knows exactly where you are, as if someone had reported you
      police.reportT = 0;
      police.lastX = p.x;
      police.lastZ = p.z;
      call.outcome = 'reported';
      bus.emit('toast', { text: 'You just told GTPD where you are.', icon: '🔵', bad: true, time: 2.8 });
      return;
    }
    this.presses.push(now);
    while (this.presses.length && now - this.presses[0] > MISUSE_T) this.presses.shift();
    if (this.presses.length >= MISUSE_N) {
      call.outcome = 'misuse';
      bus.emit('toast', { text: 'Too many blue-light calls. Misusing an emergency phone is a charge.', icon: '🔵', bad: true, time: 3.4 });
      police.offence('phone');
      return;
    }
    call.stage = 'dispatch';
    bus.emit('toast', { text: this.presses.length > 1 ? 'Blue-light call placed. GTPD is on the way. Again.' : 'Blue-light call placed. GTPD is on the way.', icon: '🔵', time: 2.8 });
  }

  update(dt) {
    const c = this.call;
    const police = this.police;
    const units = police.units;
    // cruisers that are leaving after a call still need driving off
    if (units.errands.length) units.updateErrands(dt);
    this._strobe(c);
    if (!c) return;
    c.t += dt;
    const v = c.unit;
    const o = c.officer;
    if (c.stage === 'flash') {
      if (c.t > 4) this._end('');
      return;
    }
    // an arrest, or the caller turned out to be wanted: the call is over, the pursuit takes the unit
    if (police.seq) {
      if (o && o.active) o.mode = o.unit ? 'return' : 'leave';
      if (v && v.active) units.endErrand(v);
      this._end('aborted');
      return;
    }
    if (police.wanted.stars > 0 && c.stage !== 'back') {
      if (o && o.active && o.mode === 'errand') {
        o.mode = 'chase';
        o.purpose = 'arrest';
      }
      if (v) units.enlist(v);
      this._end('enlisted');
      return;
    }
    if (v && !v.active) {
      this._end('lost');
      return;
    }
    const ph = c.phone;
    const pl = this.world.player;
    const p = pl.pos;
    const dPhone = Math.hypot(p.x - ph.x, p.z - ph.z);
    switch (c.stage) {
      case 'dispatch': {
        c.unit = units.errand(ph.x, ph.z);
        c.waitT = (c.waitT || 0) + dt;
        if (c.unit) {
          c.stage = 'drive';
          c.waitT = 0;
          c.bestD = Infinity;
          c.progT = 0;
        } else if (c.waitT > 10) this._drop();
        break;
      }
      case 'drive': {
        const k = v.errand;
        if (!k) {
          this._end('lost');
          break;
        }
        const gd = Math.hypot(k.x - v.x, k.z - v.z);
        if (gd < 8 && Math.abs(v.v) < 0.8) {
          c.officer = police.officers.errand(v, ph.x, ph.z);
          if (c.officer) {
            c.stage = 'walk';
            c.tStop = c.t;
            c.walkT = 0;
          }
        } else if (c.t > DRIVE_MAX) this._drop();
        else {
          // no headway out of sight for a while (wedged, or circling a junction): a fresh car instead
          if (gd < c.bestD - 5) {
            c.bestD = gd;
            c.progT = 0;
          } else c.progT += dt;
          const far = Math.hypot(v.x - p.x, v.z - p.z) > 150 || !police.sim.inView(v.x, v.z);
          if (c.progT > 10 && gd > 15 && (c.redo || 0) < 2 && far) {
            c.redo = (c.redo || 0) + 1;
            units.despawn(v);
            c.unit = null;
            c.stage = 'dispatch';
          }
        }
        break;
      }
      case 'walk': {
        if (!o.active || o.mode !== 'errand') return this._back();
        c.walkT += dt;
        // to the player if they are still about, otherwise to the phone
        const toPlayer = dPhone < NEAR_R && pl.speed < 4;
        o.ex = toPlayer ? p.x : ph.x;
        o.ez = toPlayer ? p.z : ph.z;
        o.er = toPlayer ? 1.8 : 1.4;
        o.lx = toPlayer ? p.x : ph.x;
        o.lz = toPlayer ? p.z : ph.z;
        if (o.arrived) {
          c.tReach = c.t;
          c.stage = toPlayer ? 'talk' : 'look';
          c.stageT = 0;
          if (toPlayer) this._hello();
        } else if (c.walkT > WALK_MAX) {
          c.stage = 'look';
          c.stageT = 0;
        }
        break;
      }
      case 'talk': {
        if (!o.active || o.mode !== 'errand') return this._back();
        c.stageT += dt;
        o.lx = p.x;
        o.lz = p.z;
        if (c.stageT > TALK_T) {
          if (Math.hypot(p.x - o.x, p.z - o.z) < 12) bus.emit('toast', { text: BYE[this.visits % BYE.length], icon: '👮', time: 3 });
          c.outcome = 'visit';
          this._back();
        }
        break;
      }
      case 'look': {
        if (!o.active || o.mode !== 'errand') return this._back();
        c.stageT += dt;
        // a slow look round the spot
        const a = o.yaw + dt * 1.4;
        o.lx = o.x + Math.sin(a) * 5;
        o.lz = o.z + Math.cos(a) * 5;
        if (c.stageT > LOOK_T) {
          bus.emit('toast', { text: 'Officer (radio): False alarm at the blue-light phone. Clearing.', icon: '📻', time: 3 });
          c.outcome = 'false-alarm';
          this._back();
        }
        break;
      }
      case 'back': {
        c.stageT += dt;
        // the crew is back in (Officers' own 'return' mode): lights off and away
        if (police.officers.forUnit(v) === 0 || c.stageT > 25) {
          units.endErrand(v);
          c.tDone = c.t;
          this._end(c.outcome || 'done');
        }
        break;
      }
      default:
    }
  }

  _hello() {
    bus.emit('toast', { text: HELLO[this.visits % HELLO.length], icon: '👮', time: 3.6 });
    this.visits++;
    bus.emit('achievement', { id: 'blue-light', title: 'Is This Thing On?', text: 'Called GTPD from a blue-light phone', icon: '🔵' });
  }

  _back() {
    const c = this.call;
    const o = c.officer;
    if (o && o.active && o.mode === 'errand') o.mode = 'return';
    c.stage = 'back';
    c.stageT = 0;
  }

  /** The cruiser never made it: send it away and say so. */
  _drop() {
    const c = this.call;
    if (c.unit && c.unit.active) this.police.units.endErrand(c.unit);
    bus.emit('toast', { text: 'GTPD could not get a car to the phone. Call dropped.', icon: '🔵', time: 2.8 });
    this._end('dropped');
  }

  _end(outcome) {
    const c = this.call;
    if (outcome) c.outcome = outcome;
    if (c.tDone < 0) c.tDone = c.t;
    this.call = null;
    bus.emit('map:clear', { group: 'bluelight' });
  }

  /** The lamp on the active phone: a blue double flash (one shared lamp + halo, moved to that phone). */
  _strobe(c) {
    const g = this.group;
    if (!c) {
      g.visible = false;
      return;
    }
    const ph = c.phone;
    g.position.set(ph.x, ph.y + 2.86, ph.z);
    const k = (this.world.time.elapsed * 1.6) % 1;
    g.visible = k < 0.1 || (k > 0.18 && k < 0.28);
  }

  _build() {
    const g = new THREE.Group();
    g.name = 'bluelight-strobe';
    g.visible = false;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.3), new THREE.MeshBasicMaterial({ color: 0x8fb8ff, toneMapped: false }));
    g.add(lamp);
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const ctx = cv.getContext('2d');
      const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(cv);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x3b7bff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      halo.scale.set(3.2, 3.2, 1);
      g.add(halo);
    }
    this.group = g;
  }
}
