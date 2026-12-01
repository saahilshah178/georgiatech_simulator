// Red-light enforcement and GTPD pursuits. Watches the player cross stop lines, keeps the wanted
// level ("heat"), runs an ambient patrol car and the pursuit cruisers.
import { Color } from 'three';
import { bus } from '../core/events.js';
import { RED, GREEN } from './signals.js';
import { T_POLICE } from './models.js';

const VEHICLE_MODES = new Set(['scooter', 'bike', 'wreck']);
const PATH_CAP = 3000; // floats (x,z pairs) in a cruiser's route polyline
const BUST_R = 7;
const ESCAPE_R = 230;
const ESCAPE_LOS_T = 12;

const RED_TEXT = [
  (n) => `Ran a red on ${n}!`,
  (n) => `That light on ${n} was very, very red`,
  (n) => `Blew the red at ${n}`,
  (n) => `Red means stop. Even on ${n}.`,
  (n) => `${n}: the light was red. You were not.`,
];
const JAYWALK_TEXT = [
  (n) => `Jaywalked across ${n}`,
  (n) => `Sprinted the red on ${n}. Bold.`,
  (n) => `Pedestrian red-light speedrun: ${n}`,
];
const BUSTED_TEXT = [
  'Busted! $150 fine. Buzz is disappointed in you.',
  'GTPD citation: mandatory meeting with the Dean of Students.',
  'Ticketed: a 500-word essay on the Honor Code, due Friday.',
  'Busted! Four hours of traffic school in Clough Commons.',
  'Citation issued. Parking & Transportation now knows your name.',
  'Busted! Your fine goes straight to the Stinger fuel fund.',
];
const ESCAPE_TEXT = ['You lost GTPD', 'Shook the cops. Ramblin’ indeed.', 'GTPD lost you. Lay low for a bit.', 'Gone. GTPD is filing a very confused report.'];
const NICE_TEXT = ['Model citizen', 'Waited for the green. Your mom would be proud.', 'Textbook stop. The driving instructor weeps.'];

const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function shortName(name) {
  if (!name) return 'the cross street';
  return name
    .replace(/ (Northwest|Northeast|Southwest|Southeast)$/, '')
    .replace(/\bStreet\b/, 'St')
    .replace(/\bDrive\b/, 'Dr')
    .replace(/\bAvenue\b/, 'Ave')
    .replace(/\bParkway\b/, 'Pkwy')
    .replace(/\bBoulevard\b/, 'Blvd');
}

export class Enforcement {
  constructor(world, sim, signals) {
    this.world = world;
    this.sim = sim;
    this.signals = signals;
    this.heat = 0;
    this.chase = false;
    this.level = 0;
    this.cruisers = [];
    this.patrol = null;
    this._patrolT = 8;
    this._px = NaN;
    this._pz = NaN;
    this._waitAp = null;
    this._waitT = 0;
    this._niceCooldown = 0;
    this._nearMissT = 0;
    this._nearMissDone = false;
    this._bumped = false;
    this._spawnRetry = 0;
    this._calmT = 0; // seconds since the last offence
    this._chaseT = 0;
    this._lostT = 0;
    this._bustT = 0;
    this._markerT = 0;
    this._sirenT = 0;
    this._a = { x: 0, y: 0, z: 0 };
    this._b = { x: 0, y: 0, z: 0 };
    this._pos = { x: 0, y: 0, z: 0 };
    bus.on('player:bump', (e) => this._onBump(e));
  }

  // ---------------------------------------------------------------- player vs traffic
  _onBump({ hit, impact }) {
    const v = hit?.obj?.ref;
    if (!v || !v.isVeh || !v.active) return;
    this._bumped = true;
    if (v.hitT > 0 || impact < 2.5) return;
    const pl = this.world.player;
    const wreck = pl.modeName === 'wreck';
    let shove = 0;
    if (wreck && impact > 6 && !v.pursuit) {
      const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw); // right of the car
      shove = -(hit.nx * rx + hit.nz * rz) * Math.min(1.6, impact * 0.12);
    }
    this.sim.onHit(v, shove);
    if (impact > 5) {
      bus.emit('traffic:crash', { x: v.x, z: v.z, impact, with: v.type === T_POLICE ? 'police' : v.route ? 'bus' : 'car' });
      bus.emit('sfx', { name: 'crashMetal', x: v.x, z: v.z, volume: Math.min(1, impact / 12) });
    }
    // only the player's own driving counts (being rear-ended by a cruiser is not an offence)
    const carToward = Math.max(0, v.dyn.vx * hit.nx + v.dyn.vz * hit.nz);
    const intoIt = impact - carToward > 2.5;
    if (intoIt) this._addHeat(v.type === T_POLICE && !v.leaving ? 2.5 : impact > 7 ? 2 : impact > 4 ? 0.6 : 0);
  }

  _addHeat(h) {
    if (h <= 0) return;
    this._calmT = 0;
    this.heat = Math.min(5, this.heat + h);
    if (this.chase) {
      const lvl = Math.min(5, Math.ceil(this.heat));
      if (lvl > this.level) {
        this.level = lvl;
        bus.emit('police:chase', { active: true, level: lvl });
      }
    }
  }

  _checkStopLines(dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const px = this._px, pz = this._pz;
    this._px = p.x;
    this._pz = p.z;
    if (px !== px) return; // first frame (NaN)
    const mode = pl.modeName;
    if (mode === 'tumble' || mode === 'swing' || !pl.onGround) {
      this._waitAp = null;
      return;
    }
    const aps = this.signals.approaches;
    let waitingAt = null;
    for (let i = 0; i < aps.length; i++) {
      const a = aps[i];
      const dx = p.x - a.x, dz = p.z - a.z;
      if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
      if (Math.abs(p.y - a.y) > 2.5) continue;
      const lat = -dx * a.fz + dz * a.fx;
      if (lat < a.latMin - 0.6 || lat > a.edge.width / 2 + 0.6) continue;
      const along = dx * a.fx + dz * a.fz;
      const prev = (px - a.x) * a.fx + (pz - a.z) * a.fz;
      if (along > -14 && along < 0.5 && pl.speed < 0.6 && a.state === RED) waitingAt = a;
      if (!(prev < 0 && along >= 0)) continue;
      const fwd = pl.vel.x * a.fx + pl.vel.z * a.fz;
      if (fwd < 1.2) continue;
      if (a.state === RED) this._ranRed(a, mode, pl);
      else if (a.state === GREEN && this._waitAp === a && this._waitT > 2 && this._niceCooldown <= 0) {
        this._niceCooldown = 90;
        if (Math.random() < 0.4) bus.emit('toast', { text: pick(NICE_TEXT), icon: '😇', time: 2.4 });
      }
      this._waitAp = null;
      this._waitT = 0;
    }
    if (waitingAt) {
      if (waitingAt !== this._waitAp) this._waitT = 0;
      this._waitAp = waitingAt;
      this._waitT += dt;
    }
  }

  _ranRed(a, mode, pl) {
    const onFoot = !VEHICLE_MODES.has(mode);
    if (onFoot && pl.speed < 4.2) return; // strolling across isn't worth a ticket
    const name = shortName(a.name || a.ctrl.approaches.find((o) => o.phase !== a.phase && o.name)?.name);
    bus.emit('traffic:redlight', { x: pl.pos.x, z: pl.pos.z, speed: pl.speed, mode });
    pl.stats.redLights = (pl.stats.redLights || 0) + 1;
    bus.emit('toast', { text: pick(onFoot ? JAYWALK_TEXT : RED_TEXT)(name), icon: onFoot ? '🚶' : '🚦', bad: true, time: 2.8 });
    this._nearMissT = 2.5;
    this._nearMissDone = false;
    this._bumped = false;
    // seen by the patrol car?
    const pat = this.patrol;
    let witnessed = false;
    if (pat && pat.active && !this.chase) {
      const d = Math.hypot(pat.x - pl.pos.x, pat.z - pl.pos.z);
      if (d < 90 && this._los(pat, pl.pos)) witnessed = true;
    }
    this._addHeat(onFoot ? 0.35 : 1);
    if (witnessed) {
      this.heat = Math.max(this.heat, 2);
      bus.emit('toast', { text: 'Right in front of a GTPD cruiser. Smooth.', icon: '🚨', bad: true, time: 2.6 });
      this._startChase(pat);
    }
  }

  _checkNearMiss(dt) {
    if (this._nearMissT <= 0) return;
    this._nearMissT -= dt;
    if (this._nearMissDone || this._bumped) return;
    const p = this.world.player.pos;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.v < 4) continue;
      const dx = p.x - v.x, dz = p.z - v.z;
      if (dx > 9 || dx < -9 || dz > 9 || dz < -9) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < v.hw + 1.6 && Math.abs(lz) < v.hz + 1.6) {
        this._nearMissDone = true;
        bus.emit('toast', { text: 'Threaded the needle!', icon: '🪡', time: 2.2 });
        return;
      }
    }
  }

  // ---------------------------------------------------------------- patrol + pursuit
  _los(v, p) {
    const a = this._a, b = this._b;
    a.x = v.x;
    a.y = v.y + 1.3;
    a.z = v.z;
    b.x = p.x;
    b.y = p.y + 1.2;
    b.z = p.z;
    return this.world.collision.lineOfSight(a, b);
  }

  _managePatrol(dt) {
    const p = this.world.player.pos;
    const pat = this.patrol;
    if (pat && (!pat.active || pat.pursuit)) this.patrol = null;
    if (this.patrol) {
      const d = Math.hypot(pat.x - p.x, pat.z - p.z);
      if (d > 480) {
        this.sim.despawn(pat);
        this.patrol = null;
        this._patrolT = 20;
      }
      return;
    }
    this._patrolT -= dt;
    if (this._patrolT > 0 || this.chase) return;
    this._patrolT = 6;
    const spot = this.sim.findRoadSpot(120, 380, false);
    if (spot) this.patrol = this.sim.spawn(T_POLICE, spot.e, spot.dir, spot.s, spot.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
  }

  _startChase(witness = null) {
    if (this.chase) return;
    this.chase = true;
    this.level = Math.max(1, Math.min(5, Math.ceil(this.heat)));
    this._lostT = 0;
    this._bustT = 0;
    this._chaseT = 0;
    this._spotted = !!witness;
    bus.emit('police:chase', { active: true, level: this.level });
    bus.emit('toast', { text: 'GTPD is on your tail! Lose them or pull over.', icon: '🚨', big: true, bad: true, time: 3.2 });
    if (witness) this._addCruiser(witness);
    else this._spawnRetry = 0;
  }

  _addCruiser(v) {
    if (!v) {
      const spot = this.sim.findRoadSpot(110, 190, false) || this.sim.findRoadSpot(80, 210, true);
      if (!spot) return false;
      v = this.sim.spawn(T_POLICE, spot.e, spot.dir, spot.s, spot.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
      if (!v) return false;
    }
    if (v === this.patrol) this.patrol = null;
    this.sim.detach(v);
    v.pursuit = true;
    v.siren = true;
    v.v = Math.max(v.v, 6);
    if (!v.path) {
      v.path = new Float32Array(PATH_CAP);
      v.pathN = 0;
    }
    v.pathN = 0;
    v.pathI = 0;
    v.routeT = 0;
    v.losT = 0;
    v.los = false;
    v.leaveT = 0;
    v.leaving = false;
    v.holdT = 0;
    v.blockT = 0;
    v.slowT = 0;
    v.progX = v.x;
    v.progZ = v.z;
    this.cruisers.push(v);
    return true;
  }

  _endChase(busted) {
    this.chase = false;
    this.heat = 0;
    this.level = 0;
    bus.emit('police:chase', { active: false, level: 0 });
    bus.emit('sfx:stop', { id: 'siren' });
    bus.emit('map:clear', { group: 'gtpd' });
    if (busted) {
      const pl = this.world.player;
      let text = pick(BUSTED_TEXT);
      if (pl.modeName === 'scooter' && Math.random() < 0.4) text = 'Busted! Your scooter has been impounded (it is back at the rack, somehow).';
      bus.emit('toast', { text, icon: '🚔', big: true, time: 4.5 });
      bus.emit('sfx', { name: 'fail', volume: 0.7 });
    } else {
      bus.emit('toast', { text: pick(ESCAPE_TEXT), icon: '😎', big: true, time: 3.2 });
      bus.emit('sfx', { name: 'success', volume: 0.7 });
    }
    for (const v of this.cruisers) {
      v.siren = false;
      v.leaving = true;
      v.leaveT = 0;
    }
  }

  _route(v) {
    const g = this.world.graph.road;
    const p = this.world.player.pos;
    const from = g.nearestEdge(v.x, v.z, 60);
    const to = g.nearestEdge(p.x, p.z, 80);
    v.pathN = 0;
    v.pathI = 0;
    if (!from || !to) return;
    // start from whichever end of our edge makes the shorter trip toward the player
    const ea = g.nodes[from.edge.a], eb = g.nodes[from.edge.b];
    const cost = (n) => Math.hypot(n.x - v.x, n.z - v.z) + Math.hypot(n.x - p.x, n.z - p.z);
    const startNode = cost(ea) <= cost(eb) ? ea : eb;
    const goal = to.d < to.edge.len / 2 ? to.edge.a : to.edge.b;
    const path = g.route(startNode.index, goal);
    const out = v.path;
    let n = 0;
    out[n++] = startNode.x;
    out[n++] = startNode.z;
    if (path) {
      for (const st of path) {
        const pts = st.edge.pts;
        const m = pts.length / 2;
        const off = Math.min(2.2, st.edge.width / 4);
        for (let k = 1; k < m && n < PATH_CAP - 4; k++) {
          const i = st.forward ? k : m - 1 - k;
          const j = st.forward ? k - 1 : m - k;
          const x = pts[i * 2], z = pts[i * 2 + 1];
          let dx = x - pts[j * 2], dz = z - pts[j * 2 + 1];
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
          out[n++] = x - dz * off;
          out[n++] = z + dx * off;
        }
      }
    }
    out[n++] = p.x;
    out[n++] = p.z;
    v.pathN = n;
  }

  _drive(v, dt) {
    const pl = this.world.player;
    const p = pl.pos;
    const col = this.world.collision;
    const dx = p.x - v.x, dz = p.z - v.z;
    const dist = Math.hypot(dx, dz);
    v.losT -= dt;
    if (v.losT <= 0) {
      v.losT = 0.5;
      v.los = dist < 260 && this._los(v, p);
    }
    let tx, tz;
    if (v.leaving) {
      // drive away from the player along the road we're on
      tx = v.x + Math.sin(v.yaw) * 20 - dx * 0.2;
      tz = v.z + Math.cos(v.yaw) * 20 - dz * 0.2;
    } else if (dist < 45 && v.los) {
      tx = p.x + pl.vel.x * 0.5;
      tz = p.z + pl.vel.z * 0.5;
    } else {
      v.routeT -= dt;
      if (v.routeT <= 0) {
        v.routeT = dist > 300 ? 2 : 1;
        this._route(v);
      }
      const path = v.path;
      while (v.pathI < v.pathN - 2 && Math.hypot(path[v.pathI] - v.x, path[v.pathI + 1] - v.z) < 7) v.pathI += 2;
      tx = v.pathN ? path[v.pathI] : p.x;
      tz = v.pathN ? path[v.pathI + 1] : p.z;
    }
    let want = Math.atan2(tx - v.x, tz - v.z);
    // steer around traffic just ahead
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let blocked = false;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const u = vs[i];
      if (u === v) continue;
      const ox = u.x - v.x, oz = u.z - v.z;
      if (ox > 12 || ox < -12 || oz > 12 || oz < -12) continue;
      const along = ox * fx + oz * fz;
      const lat = -ox * fz + oz * fx;
      if (along > 0 && along < 10 && Math.abs(lat) < u.hw + v.hw + 0.5) {
        want += lat > 0 ? -0.6 : 0.6;
        blocked = along < 6;
        break;
      }
    }
    // squeeze past traffic that won't move (siren on, everyone else is stopped at a light)
    v.blockT = blocked ? v.blockT + dt : 0;
    if (v.blockT > 1.5) blocked = false;
    let err = want - v.yaw;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    // no real progress for 2 s while far from the player: snagged on a corner or circling a
    // waypoint behind a wall, so skip ahead on the route and re-route soon
    v.slowT += dt;
    if (v.slowT > 2) {
      const moved = Math.hypot(v.x - v.progX, v.z - v.progZ);
      if (moved < 6 && dist > 20 && !v.leaving) {
        if (v.pathI < v.pathN - 2) {
          v.pathI += 2;
          v.routeT = Math.min(v.routeT, 0.3);
          v.yaw += err * 0.5;
        } else v.holdT = 3; // the player is somewhere a car can't reach: wait at the kerb
      }
      v.slowT = 0;
      v.progX = v.x;
      v.progZ = v.z;
    }
    const maxRate = 2.1 * Math.min(1, 0.35 + v.v / 6);
    v.yaw += Math.max(-maxRate * dt, Math.min(maxRate * dt, err));
    let vt = (dist > 150 ? 19 : 15) * (1 - Math.min(0.75, Math.abs(err) / 1.6));
    if (dist < 16) {
      // never run the player over: ease in while chasing, give way while leaving
      const ahead = (dx * fx + dz * fz) / (dist || 1);
      if (!v.leaving) vt = Math.min(vt, pl.speed + Math.max(0, dist - 5) * 0.9);
      else if (ahead > 0.3) vt = Math.min(vt, Math.max(0, dist - 6) * 0.8);
    }
    if (blocked) vt = Math.min(vt, 3);
    if (v.holdT > 0) {
      v.holdT -= dt;
      vt = 0;
    }
    const a = vt > v.v ? 4.5 : -9;
    v.v += a * dt;
    if ((a > 0 && v.v > vt) || (a < 0 && v.v < vt)) v.v = vt;
    if (v.v < 0) v.v = 0;
    const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
    const pos = this._pos;
    pos.x = v.x + nfx * v.v * dt;
    pos.z = v.z + nfz * v.v * dt;
    pos.y = v.y;
    const hit = col.resolveCircle(pos, 1.2, 1.5, 0.7, true);
    if (hit.hit) v.v *= 0.7;
    v.x = pos.x;
    v.z = pos.z;
    v.y = col.groundAt(v.x, v.z, v.y + 1.2, 1.2) + 0.05;
    v.pitch = 0;
    const d = v.dyn;
    d.x = v.x;
    d.z = v.z;
    d.y = v.y;
    d.yaw = v.yaw;
    d.vx = nfx * v.v;
    d.vz = nfz * v.v;
    return dist;
  }

  _updateChase(dt) {
    const pl = this.world.player;
    // spawn cruisers as needed
    if (this.chase) {
      const want = this.level >= 4 ? 2 : 1;
      const active = this.cruisers.reduce((n, v) => n + (v.leaving ? 0 : 1), 0);
      if (active < want) {
        this._spawnRetry -= dt;
        if (this._spawnRetry <= 0) {
          this._spawnRetry = 1.5;
          this._addCruiser(null);
        }
      }
    }
    let nearest = Infinity;
    let anyLos = false;
    for (let i = this.cruisers.length - 1; i >= 0; i--) {
      const v = this.cruisers[i];
      const dist = this._drive(v, dt);
      if (v.leaving) {
        v.leaveT += dt;
        const gone = (dist > 120 && !this.sim.inView(v.x, v.z)) || v.leaveT > 45;
        if (gone) {
          v.pursuit = false;
          this.sim.despawn(v);
          this.cruisers.splice(i, 1);
        }
        continue;
      }
      if (dist < nearest) nearest = dist;
      if (v.los) anyLos = true;
    }
    if (!this.chase) return;
    this._chaseT += dt;
    if (anyLos) this._spotted = true;
    if (nearest === Infinity) {
      if (this._chaseT > 30) this._endChase(false); // no cruiser could reach the road network
      return;
    }
    // busted?
    const stopped = pl.speed < 1.6 || pl.modeName === 'tumble';
    if (nearest < (pl.modeName === 'tumble' ? 10 : BUST_R) && stopped) {
      this._bustT += dt;
      if (this._bustT > 1.5) {
        this._endChase(true);
        return;
      }
    } else this._bustT = 0;
    // escaped? (line-of-sight timer only runs once a cruiser has actually seen you)
    this._lostT = anyLos || !this._spotted ? 0 : this._lostT + dt;
    const neverFound = !this._spotted && this._chaseT > 45;
    if ((nearest > ESCAPE_R && (this._spotted || nearest > 320)) || this._lostT > ESCAPE_LOS_T || neverFound) {
      this._endChase(false);
      return;
    }
    // siren + minimap marker
    this._sirenT -= dt;
    if (this._sirenT <= 0) {
      this._sirenT = 0.25;
      bus.emit('sfx:loop', { id: 'siren', name: 'siren', volume: Math.max(0.12, Math.min(1, 1 - nearest / 260)) });
    }
    this._markerT -= dt;
    if (this._markerT <= 0) {
      this._markerT = 0.5;
      bus.emit('map:clear', { group: 'gtpd' });
      for (const v of this.cruisers) if (!v.leaving) bus.emit('map:marker', { x: v.x, z: v.z, color: '#3b82f6', size: 5, pulse: true, group: 'gtpd', label: 'GTPD' });
    }
  }

  _flashLights() {
    const lb = this.sim.lightbar;
    const t = this.world.time.elapsed;
    const vs = this.sim.vehicles;
    let any = false;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.type !== T_POLICE) continue;
      const ph = v.siren ? ((t * 7) | 0) % 2 : -1;
      const code = ph + 1;
      if (code === v._lbCode) continue;
      v._lbCode = code;
      if (ph === 0) lb.setColorAt(v.slot, _rgb(1, 0.2, 0.12));
      else if (ph === 1) lb.setColorAt(v.slot, _rgb(0.12, 1, 1));
      else lb.setColorAt(v.slot, _rgb(0.16, 0.16, 0.16));
      any = true;
    }
    if (any) lb.instanceColor.needsUpdate = true;
  }

  update(dt) {
    this._niceCooldown -= dt;
    this._checkStopLines(dt);
    this._checkNearMiss(dt);
    this._calmT += dt;
    if (!this.chase) {
      // offences stay on the record for a minute, then the heat cools off
      if (this._calmT > 60) this.heat = Math.max(0, this.heat - dt / 20);
      if (this.heat >= 2) this._startChase(null);
    }
    this._managePatrol(dt);
    this._updateChase(dt);
    this._flashLights();
  }
}

const _c = new Color();
const _rgb = (r, g, b) => _c.setRGB(r, g, b);
