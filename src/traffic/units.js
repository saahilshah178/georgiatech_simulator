// GTPD pursuit units: cruisers that hunt the player over the road graph.
//
// Each unit has a role, re-assigned twice a second by distance and position:
//   chase      route to where the player will be in a moment (not where they are); up close at 3★+
//              go for the rear quarter of a ride (PIT) or box a slow one in front and behind
//   intercept  route to the junction the player is heading for (predicted along the roads ahead of
//              their heading, re-planned the moment they turn) and come at them head-on
//   block      a roadblock: park across the road well ahead of the player, a spike strip in front of
//              it if they are on wheels, and wait; abandoned once the player is past or turns off
//   search     no one knows where the player is: fan out from the last sighting toward where they
//              were heading (see Enforcement.searchPoint)
// Units leave the road and drive straight across lawns and plazas when they can see the player within
// DIRECT_R (feeling for walls), let officers out when the player is on foot / down / stopped / out of
// reach, fire bean-bags or nets from the passenger seat at a player in the air, and run the drone jammer.
// Stuck units back out, skip ahead on their route and are recycled out of sight.
// A cruiser hit by a missile from the player's stolen helicopter (blast(), called by player/missiles.js)
// becomes a burning wreck (VehicleSim.wreck): its crew gets out and carries on on foot, and the next
// reinforcement is held back for a while.
import { bus } from '../core/events.js';
import { T_POLICE } from './models.js';
import { routeInto, predictAlongRoads, advancePath } from './pathing.js';
import { KIT, JAM } from './weapons.js';

const PATH_CAP = 3000;
export const UNITS = [0, 1, 2, 3, 5, 6]; // units in the pursuit by stars
const SPAWN_EVERY = [9, 2, 1.6, 1.2, 0.9, 0.7]; // s between reinforcements
const VMAX = [16, 26, 31, 35, 39, 43]; // top speed by stars (m/s); a stolen sedan on boost does ~50
const DIRECT_R = 110;
const ERRAND_V = 20; // m/s: a call-out with the lights on (traffic pulls over)
const START_COST = 260; // m of road (service roads count triple): a call-out starts at least this far out
const ROAD_RIDES = new Set(['car', 'wreck', 'scooter', 'bike']);
const BLAST_GAP = 12; // s a blown-up cruiser holds back the next reinforcement
const BLAST_MAX = 36; // ... however many are blown up in a row
const BURN_T = 7; // s a wreck burns
const SMOKE_T = 16; // s it smokes
const _pt = { x: 0, z: 0 };
const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };

export class Units {
  constructor(world, sim, police) {
    this.world = world;
    this.sim = sim;
    this.police = police;
    this.list = [];
    this._spawnT = 0;
    this._roleT = 0;
    this._pos = { x: 0, y: 0, z: 0 };
    this._rayO = { x: 0, y: 0, z: 0 };
    this._rayD = { x: 0, y: 0, z: 0 };
    this._planHeading = 0;
    this._offroad = false;
    this._offroadT = 0;
    /** Cruisers on a call-out (a blue-light phone): not in the pursuit, see errand(). */
    this.errands = [];
    /** Blown-up cruisers still burning or smoking: { v, id, t, puff }. */
    this.wrecks = [];
  }

  get count() {
    let n = 0;
    for (const v of this.list) if (!v.leaving) n++;
    return n;
  }

  /** Put a cruiser into the pursuit (the patrol car, or a fresh one spawned out of sight). */
  add(v = null, ahead = false) {
    if (!v) {
      v = this._spawn(ahead);
      if (!v) return null;
    }
    const police = this.police;
    if (v === police.patrol) police.patrol = null;
    if (v.loose) v.loose = false;
    this.sim.detach(v);
    v.pursuit = true;
    v.siren = true;
    v.v = Math.max(v.v, 8);
    if (!v.path) v.path = new Float32Array(PATH_CAP);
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
    v.stunT = 0;
    v.stuck = 0;
    v.revT = 0;
    v.progX = v.x;
    v.progZ = v.z;
    v.sx = police.lastX;
    v.sz = police.lastZ;
    v.role = 'chase';
    v.slot = this._freeSlot();
    v.set = false; // parked in a roadblock
    v.staged = false; // parked at the kerb nearest an off-road player
    v.offGoal = 0;
    v.bx = 0; // roadblock spot
    v.bz = 0;
    v.byaw = 0;
    v.fireCool = 2 + Math.random();
    v.deployT = 0;
    v.joinedAt = this.world.time.elapsed;
    v.lostT = 0;
    this.list.push(v);
    return v;
  }

  _freeSlot() {
    let used = 0;
    for (const u of this.list) if (!u.leaving) used |= 1 << u.slot;
    let s = 0;
    while (used & (1 << s)) s++;
    return s;
  }

  /** Out of sight, 110-260 m away; at 3★+ preferably on the roads ahead of the player. */
  _spawn(ahead) {
    const sim = this.sim;
    const pl = this.world.player;
    const p = pl.pos;
    const cam = this.world.camera?.position;
    let best = null, bestScore = -Infinity;
    const hx = pl.speed > 3 ? pl.vel.x / pl.speed : 0, hz = pl.speed > 3 ? pl.vel.z / pl.speed : 0;
    for (let k = 0; k < 8; k++) {
      const spot = sim.findRoadSpot(110, ahead ? 300 : 240, true);
      if (!spot) continue;
      const pt = sim.net.lanePoint(spot.e, spot.dir, spot.s, 0, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
      const d = Math.hypot(pt.x - p.x, pt.z - p.z);
      // never pop into view: either out of the camera's cone or behind a building from the camera
      if (cam && sim.inView(pt.x, pt.z)) {
        _a.x = cam.x;
        _a.y = cam.y;
        _a.z = cam.z;
        _b.x = pt.x;
        _b.y = pt.y + 1.5;
        _b.z = pt.z;
        if (d < 340 && this.world.collision.lineOfSight(_a, _b)) continue;
      }
      let score = Math.random() * 0.3 - Math.abs(d - 170) / 400;
      if (ahead && (hx || hz)) score += ((pt.x - p.x) * hx + (pt.z - p.z) * hz) / d;
      if (score > bestScore) {
        bestScore = score;
        best = { e: spot.e, dir: spot.dir, s: spot.s, lane: spot.lane };
      }
    }
    if (!best) return null;
    return sim.spawn(T_POLICE, best.e, best.dir, best.s, best.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
  }

  /** A unit leaves the pursuit for good (taken by the player, despawned). */
  drop(v) {
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
    this.police.officers.orphan(v);
    this.police.weapons.cancel(v);
    v.pursuit = false;
    v.siren = false;
    v.leaving = false; // back in traffic it is a cruiser like any other, not one on its way out
  }

  /** The player hit this cruiser: on patrol, in traffic or on its way out, it joins the pursuit. */
  recall(v) {
    if (!v.active || v.wreck) return;
    if (this.errands.includes(v)) {
      // one still at its phone is brought in by the blue-light code when it sees the stars
      if (v.leaving) this.enlist(v);
      return;
    }
    const i = this.list.indexOf(v);
    if (i >= 0) {
      if (!v.leaving) return;
      this.list.splice(i, 1);
    }
    this.add(v);
  }

  despawn(v) {
    this.drop(v);
    if (v.active) this.sim.despawn(v);
  }

  standDown() {
    for (const v of this.list) {
      v.siren = false;
      v.leaving = true;
      v.leaveT = 0;
      v.holdT = 0;
      v.set = false;
      this.police.weapons.cancel(v);
    }
  }

  clear() {
    for (let i = this.list.length - 1; i >= 0; i--) this.despawn(this.list[i]);
    for (const k of this.wrecks) if (k.v.active && k.v.id === k.id && k.v.wreck) this.sim.despawn(k.v);
    this.wrecks.length = 0;
  }

  /** Every GTPD cruiser a missile could go for: in the pursuit, on patrol or back in traffic (not one on a blue-light call). */
  targets(out) {
    out.length = 0;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.type === T_POLICE && v.active && !v.wreck && !this.errands.includes(v)) out.push(v);
    }
    return out;
  }

  /**
   * A missile hit this cruiser, flying along (dx, dz). The crew gets out and carries on on foot, the car is
   * thrown aside burning, and it is a crime of its own. True if it was a cruiser that could be hit.
   */
  blast(v, dx, dz) {
    if (!v.active || v.wreck || v.type !== T_POLICE || this.errands.includes(v)) return false;
    const police = this.police;
    const officers = police.officers;
    const first = !police.charges.get('blast')?.n;
    police.offence('blast', { seen: true });
    if (!police.seq) for (let k = officers.forUnit(v); k < 2 && officers.active < police.maxOfficers(); k++) officers.spawn(v, 'arrest', k);
    police.dropUnit(v);
    const l = Math.hypot(dx, dz) || 1;
    this.sim.wreck(v, (dx / l) * 8, (dz / l) * 8, (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3));
    this.wrecks.push({ v, id: v.id, t: 0, puff: 0 });
    this._spawnT = Math.min(BLAST_MAX, Math.max(this._spawnT, 0) + BLAST_GAP);
    bus.emit('toast', { text: first ? 'Cruiser destroyed. The crew got out, and they are not happy.' : 'Another cruiser destroyed', icon: '💥', bad: true, time: first ? 3 : 2 });
    bus.emit('achievement', { id: 'cruiser-down', title: 'Air to Ground', text: 'Blew up a GTPD cruiser from a stolen helicopter', icon: '💥' });
    return true;
  }

  /** Flames for the first seconds, then black smoke, from every wreck that is still there. */
  _burn(dt) {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const k = this.wrecks[i];
      const v = k.v;
      if (!v.active || v.id !== k.id || !v.wreck) {
        this.wrecks.splice(i, 1);
        continue;
      }
      k.t += dt;
      if (k.t > SMOKE_T) continue;
      k.puff -= dt;
      if (k.puff > 0) continue;
      const fire = k.t < BURN_T;
      k.puff = fire ? 0.09 : 0.22;
      const ox = (Math.random() - 0.5) * 1.6, oz = (Math.random() - 0.5) * 1.6;
      if (fire) bus.emit('fx:fire', { x: v.x + ox, y: v.y + 1.1, z: v.z + oz, size: 1.5 });
      if (!fire || Math.random() < 0.5) bus.emit('fx:smoke', { x: v.x + ox, y: v.y + 1.6, z: v.z + oz, size: fire ? 2 : 1.5 });
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const police = this.police;
    const stars = police.wanted.stars;
    const pl = this.world.player;
    if (this.wrecks.length) this._burn(dt);
    // reinforcements
    if (stars > 0 && !police.seq && this.count < UNITS[stars]) {
      this._spawnT -= dt;
      if (this._spawnT <= 0) {
        this._spawnT = SPAWN_EVERY[stars];
        const pat = police.patrol;
        if (pat && pat.active && Math.hypot(pat.x - police.lastX, pat.z - police.lastZ) < 400) this.add(pat);
        else this.add(null, stars >= 3 && pl.speed > 4);
      }
    } else this._spawnT = Math.min(this._spawnT, 0.6);
    // is the player off the roads? (units then cut across lawns sooner)
    this._offroadT -= dt;
    if (this._offroadT <= 0) {
      this._offroadT = 0.3;
      const e = this.world.graph.road.nearestEdge(pl.pos.x, pl.pos.z, 30);
      this._offroad = !e || e.dist > e.edge.width / 2 + 6;
    }
    this._roleT -= dt;
    if (this._roleT <= 0) {
      this._roleT = 0.5;
      this._assignRoles();
    }
    let jammer = null, jamD = Infinity;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const v = this.list[i];
      if (!v.active) {
        this.list.splice(i, 1);
        continue;
      }
      const dist = this._drive(v, dt);
      const offscreen = !this.sim.inView(v.x, v.z);
      if (v.leaving) {
        v.leaveT += dt;
        if ((offscreen && (dist > 60 || v.leaveT > 8)) || v.leaveT > 40) this.despawn(v);
        else if (v.leaveT > 1.5 && (this.police.officers.forUnit(v) === 0) && ((this.world.time.frame + v.id) & 15) === 0 && this.sim._rejoin(v)) {
          // crew back aboard and on a lane: it is ordinary traffic again (drives off instead of idling)
          this.drop(v);
        }
        continue;
      }
      // hopelessly far, or stuck out of sight (or stuck for good): recycle it so a better placed unit can spawn
      if ((offscreen && !v.los && (dist > 460 || (v.stuck > 2 && dist > 50) || (v.stuck > 5 && dist > 25))) || (v.stuck > 7 && dist > 40)) {
        this.despawn(v);
        continue;
      }
      if (!police.seq && stars >= 2) {
        this._deploy(v, dist, dt);
        this._shoot(v, dist, dt, stars);
        if (stars >= 3 && pl.modeName === 'drone' && v.los) {
          const d3 = Math.hypot(dist, pl.pos.y - v.y);
          if (d3 < JAM.range && d3 < jamD) {
            jamD = d3;
            jammer = v;
          }
        }
      }
    }
    if (!police.seq) police.weapons.jamTick(jammer, dt, jamD);
  }

  // ---------------------------------------------------------------- tactics
  _assignRoles() {
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    const stars = police.wanted.stars;
    const units = this.list.filter((v) => !v.leaving);
    if (!units.length) return;
    if (!police.known) {
      for (const v of units) {
        if (v.role !== 'search') {
          v.role = 'search';
          v.set = false;
          v.routeT = 0;
          police.searchPoint(v.slot, _pt);
          v.sx = _pt.x;
          v.sz = _pt.z;
        }
      }
      return;
    }
    const speed = pl.speed;
    const hx = speed > 2 ? pl.vel.x / speed : Math.sin(pl.heading), hz = speed > 2 ? pl.vel.z / speed : Math.cos(pl.heading);
    // the player turned: everyone working off a prediction re-plans now
    let turned = Math.abs(Math.atan2(Math.sin(pl.heading - this._planHeading), Math.cos(pl.heading - this._planHeading))) > 0.6;
    if (speed > 2) {
      const h = Math.atan2(hx, hz);
      turned = Math.abs(Math.atan2(Math.sin(h - this._planHeading), Math.cos(h - this._planHeading))) > 0.6;
      if (turned) this._planHeading = h;
    }
    const onWheels = ROAD_RIDES.has(pl.modeName);
    const fleeing = speed > 6;
    // how many work ahead of the player
    let blocks = stars >= 3 && fleeing && onWheels && !this._offroad ? 1 : 0;
    let intercepts = stars >= 3 && fleeing ? (stars >= 4 ? 2 : 1) : stars === 2 && fleeing && units.length >= 2 ? 1 : 0;
    // chasers: the nearest one or two always chase
    const byDist = units.map((v) => ({ v, d: Math.hypot(v.x - p.x, v.z - p.z), ahead: (v.x - p.x) * hx + (v.z - p.z) * hz }));
    byDist.sort((a, b) => a.d - b.d);
    const chasers = Math.max(1, Math.min(2, units.length - blocks - intercepts));
    const rest = byDist.slice(chasers);
    for (let i = 0; i < chasers && i < byDist.length; i++) this._setRole(byDist[i].v, 'chase');
    // a roadblock already set stays while the player is still coming at it
    for (const u of rest) {
      const v = u.v;
      if (v.role === 'block' && blocks > 0) {
        const toBlock = (v.bx - p.x) * hx + (v.bz - p.z) * hz;
        if (toBlock > -12 && !turned && Math.hypot(v.bx - p.x, v.bz - p.z) < 420) {
          blocks--;
          u.done = true;
          continue;
        }
      }
    }
    // the rest: the ones furthest ahead block / intercept, anyone left chases
    rest.sort((a, b) => b.ahead - a.ahead);
    for (const u of rest) {
      if (u.done) continue;
      const v = u.v;
      if (blocks > 0 && u.ahead > -40) {
        blocks--;
        this._setRole(v, 'block');
        this._planBlock(v, hx, hz);
      } else if (intercepts > 0) {
        intercepts--;
        this._setRole(v, 'intercept');
        if (turned) v.routeT = 0;
      } else this._setRole(v, 'chase');
    }
  }

  _setRole(v, role) {
    if (v.role === role) return;
    if (v.role === 'block') v.set = false;
    v.role = role;
    v.routeT = 0;
  }

  /** Pick a roadblock spot on the player's road ahead: far enough to get there first. */
  _planBlock(v, hx, hz) {
    const pl = this.world.player;
    const p = pl.pos;
    const g = this.world.graph.road;
    const myDist = Math.hypot(v.x - p.x, v.z - p.z);
    const lead = Math.min(320, 90 + pl.speed * 5 + myDist * 0.25);
    predictAlongRoads(g, p.x, p.z, hx, hz, lead, _pt);
    v.bx = _pt.x;
    v.bz = _pt.z;
    // road direction at the spot (toward the player): the car parks across it
    const e = g.nearestEdge(v.bx, v.bz, 20);
    if (e) {
      const q = g.pointAt(e.edge, e.d, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
      let rx = q.dx, rz = q.dz;
      if (rx * hx + rz * hz > 0) {
        rx = -rx;
        rz = -rz;
      }
      v.byaw = Math.atan2(rx, rz); // facing the oncoming player
      v.bw = e.edge.width;
      v.bx = e.x;
      v.bz = e.z;
    } else {
      v.byaw = Math.atan2(-hx, -hz);
      v.bw = 8;
    }
    v.set = false;
    v.strip = null;
    v.routeT = 0;
  }

  /** The goal this unit is driving to right now. */
  _goal(v, out) {
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    const stars = police.wanted.stars;
    const dist = Math.hypot(p.x - v.x, p.z - v.z);
    if (v.errand) {
      out.x = v.errand.x;
      out.z = v.errand.z;
      return;
    }
    if (!police.known || v.role === 'search') {
      if (Math.hypot(v.sx - v.x, v.sz - v.z) < 16 || v.lostT > 14) {
        police.searchPoint(v.slot, _pt);
        v.sx = _pt.x;
        v.sz = _pt.z;
        v.lostT = 0;
        v.routeT = 0;
      }
      out.x = v.sx;
      out.z = v.sz;
      return;
    }
    if (v.role === 'block') {
      out.x = v.bx;
      out.z = v.bz;
      return;
    }
    const speed = pl.speed;
    if (v.role === 'intercept' && speed > 4) {
      // where the player will be by the time we get there, along the roads they are on
      const t = Math.min(14, Math.max(3, dist / VMAX[stars]));
      predictAlongRoads(this.world.graph.road, p.x, p.z, pl.vel.x, pl.vel.z, speed * t, _pt);
      // once we are ahead and close, drive straight at them
      const ahead = (v.x - p.x) * pl.vel.x + (v.z - p.z) * pl.vel.z;
      if (ahead > 0 && dist < 60) {
        out.x = p.x;
        out.z = p.z;
      } else {
        out.x = _pt.x;
        out.z = _pt.z;
      }
      return;
    }
    // chase: lead the target
    const lead = Math.min(2.2, dist / (VMAX[stars] + 6));
    out.x = p.x + pl.vel.x * lead;
    out.z = p.z + pl.vel.z * lead;
    if (stars >= 3 && ROAD_RIDES.has(pl.modeName) && dist < 30 && v.los) {
      const fx = Math.sin(pl.heading), fz = Math.cos(pl.heading);
      if (speed > 6) {
        // PIT: aim for the rear quarter on whichever side we are
        const side = (v.x - p.x) * fz - (v.z - p.z) * fx > 0 ? 1 : -1;
        out.x = p.x + pl.vel.x * 0.35 - fx * 1.4 + fz * side * 1.1;
        out.z = p.z + pl.vel.z * 0.35 - fz * 1.4 - fx * side * 1.1;
      } else {
        // box: one in front, one behind, the third alongside
        const k = v.slot % 3;
        const off = k === 0 ? 6.5 : k === 1 ? -6.5 : 0;
        const lat = k === 2 ? 3.2 : 0;
        out.x = p.x + fx * off + fz * lat;
        out.z = p.z + fz * off - fx * lat;
      }
    }
  }

  _route(v, gx, gz) {
    const g = this.world.graph.road;
    const info = _info;
    info.off = 0;
    // a goal deep off the roads (the middle of a quad): park at a good kerb near it and let the
    // officers go the rest of the way on foot, unless there is a clear run across the grass (direct)
    if (!g.nearestEdge(gx, gz, 22)) {
      const k = this._kerb(v, gx, gz);
      if (k) {
        v.pathN = routeInto(g, v.x, v.z, k.x, k.z, v.path, 2.2, 120, info, false);
        v.pathI = 0;
        v.offGoal = Math.hypot(gx - k.x, gz - k.z);
        return;
      }
    }
    v.pathN = routeInto(g, v.x, v.z, gx, gz, v.path, 2.2, 120, info, true);
    v.pathI = 0;
    v.offGoal = info.off;
    if (v.pathN > 4 && info.off > 22) v.pathN -= 2;
  }

  /**
   * The kerb to stage at for an off-road goal: not simply the nearest road (that can be a long way
   * round, or behind a building), but the best of a ring of candidates by distance to the goal, line
   * of sight to it and how far this unit has to drive. Cached per goal cell.
   */
  _kerb(v, gx, gz) {
    const key = `${Math.round(gx / 12)},${Math.round(gz / 12)}`;
    if (!this._kerbs || this._kerbs.size > 64) this._kerbs = new Map();
    let cands = this._kerbs.get(key);
    if (!cands) {
      cands = [];
      const g = this.world.graph.road;
      const col = this.world.collision;
      const near = g.nearestEdge(gx, gz, 400);
      const base = near ? near.dist : 120;
      const seen = new Set();
      const add = (e) => {
        if (!e) return;
        const id = `${e.edge.index}:${Math.round(e.d / 15)}`;
        if (seen.has(id)) return;
        seen.add(id);
        const d = Math.hypot(e.x - gx, e.z - gz);
        if (d > base + 90) return;
        _a.x = e.x;
        _a.y = this.world.terrain.heightAt(e.x, e.z) + 1.6;
        _a.z = e.z;
        _b.x = gx;
        _b.y = this.world.terrain.heightAt(gx, gz) + 1.2;
        _b.z = gz;
        const los = d < 200 && col.lineOfSight(_a, _b);
        cands.push({ x: e.x, z: e.z, cost: d + (los ? 0 : 30) });
      };
      add(near);
      for (const R of [base * 0.7 + 10, base + 40]) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          add(g.nearestEdge(gx + Math.sin(a) * R, gz + Math.cos(a) * R, 45));
        }
      }
      this._kerbs.set(key, cands);
    }
    // the unit's own drive counts a little: a kerb on its side of the goal is quicker to reach
    let best = null, bestC = Infinity;
    for (const c of cands) {
      const cost = c.cost + 0.25 * Math.hypot(c.x - v.x, c.z - v.z);
      if (cost < bestC) {
        bestC = cost;
        best = c;
      }
    }
    return best;
  }

  /** Free distance along heading h from the unit (buildings only), capped at len. */
  _probe(v, h, len) {
    const o = this._rayO, d = this._rayD;
    o.x = v.x;
    o.y = v.y + 0.9;
    o.z = v.z;
    d.x = Math.sin(h);
    d.y = 0;
    d.z = Math.cos(h);
    const r = this.world.collision.raycast(o, d, len, false);
    return r ? r.dist : len;
  }

  _drive(v, dt) {
    const police = this.police;
    const pl = this.world.player;
    const p = pl.pos;
    const col = this.world.collision;
    const stars = police.wanted.stars;
    const dx = p.x - v.x, dz = p.z - v.z;
    const dist = Math.hypot(dx, dz);
    const ps = pl.modeName === 'busride' ? this.world.buses?.riding?.speed ?? 0 : pl.speed; // a passenger moves with the bus
    let tx, tz;
    let direct = false;
    let parking = false;
    if (v.leaving) {
      // drive away from the player along the road we're on (back onto it first if we left it)
      tx = v.x + Math.sin(v.yaw) * 20 - dx * 0.2;
      tz = v.z + Math.cos(v.yaw) * 20 - dz * 0.2;
      const e = this.world.graph.road.nearestEdge(v.x, v.z, 60);
      if (e && e.dist > 6) {
        tx = e.x;
        tz = e.z;
      }
    } else {
      const g = _goal;
      this._goal(v, g);
      const gx = g.x, gz = g.z;
      if (!police.known) v.lostT += dt;
      const gd = Math.hypot(gx - v.x, gz - v.z);
      v.staged = false;
      const chasing = police.known && v.role !== 'block' && v.role !== 'search';
      direct = chasing ? v.los && (gd < 70 || (this._offroad && gd < DIRECT_R) || dist < 45) : gd < 25;
      if (v.role === 'block' && gd < 14) parking = true;
      if (direct || parking) {
        tx = gx;
        tz = gz;
        v.routeT = 0;
      } else {
        v.routeT -= dt;
        if (v.routeT <= 0) {
          v.routeT = gd > 300 ? 1.6 : v.role === 'intercept' ? 0.8 : 1;
          this._route(v, gx, gz);
        }
        if (v.pathN) {
          v.pathI = advancePath(v.path, v.pathN, v.pathI, v.x, v.z, 7);
          tx = v.path[v.pathI];
          tz = v.path[v.pathI + 1];
          // at the kerb nearest an off-road goal: stop there
          v.staged = v.offGoal > 22 && v.pathI >= v.pathN - 2 && Math.hypot(tx - v.x, tz - v.z) < 14;
        } else {
          tx = gx;
          tz = gz;
        }
      }
    }
    let want = Math.atan2(tx - v.x, tz - v.z);
    if (parking) {
      // swing across the road at the block spot
      if (Math.hypot(tx - v.x, tz - v.z) < 5) {
        want = v.byaw + Math.PI / 2;
        if (!v.set) this._setBlock(v);
      }
    }
    // off-road: feel ahead for walls and steer to the freer side
    if (direct && v.v > 2) {
      const look = Math.min(30, 5 + v.v * 0.9);
      const ahead = this._probe(v, want, look);
      if (ahead < look && ahead < dist) {
        const l = this._probe(v, want + 0.6, look), r = this._probe(v, want - 0.6, look);
        want += (l >= r ? 1 : -1) * 0.9 * (1 - ahead / look);
      }
    }
    // steer around traffic just ahead
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let blocked = false;
    let avoided = false;
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const u = vs[i];
      if (u === v) continue;
      const ox = u.x - v.x, oz = u.z - v.z;
      if (ox > 36 || ox < -36 || oz > 36 || oz < -36) continue;
      const along = ox * fx + oz * fz;
      const lat = -ox * fz + oz * fx;
      // lights and siren: traffic ahead going our way pulls over to the kerb and lets us by
      if (v.siren && !u.pursuit && !u.route && along > 0 && along < 35 && Math.abs(lat) < 6 && Math.sin(u.yaw) * fx + Math.cos(u.yaw) * fz > 0.6) u.yieldT = 2;
      if (!avoided && along > 0 && along < 10 && Math.abs(lat) < u.hw + v.hw + 0.5) {
        avoided = true;
        want += (lat > 0 ? 1 : -1) * (0.5 + 0.7 * (1 - along / 10));
        blocked = along < 6;
      }
    }
    v.blockT = blocked ? v.blockT + dt : 0;
    if (v.blockT > 1.5) blocked = false;
    let err = want - v.yaw;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    // no real progress for 2 s while far from the player: snagged on a corner or circling a
    // waypoint behind a wall, so back out, skip ahead on the route and re-route soon
    v.slowT += dt;
    if (v.slowT > 2) {
      const moved = Math.hypot(v.x - v.progX, v.z - v.progZ);
      const wantsToMove = !v.set && !v.staged && v.holdT <= 0 && !(parking && v.v < 1);
      v.stuck = moved < 6 && dist > 20 && wantsToMove ? (v.stuck || 0) + 1 : 0;
      if (v.stuck) {
        v.revT = 1.3;
        if (v.pathI < v.pathN - 2) v.pathI += 2;
        v.routeT = Math.min(v.routeT, 0.3);
        // properly wedged: put it back on the nearest lane where nobody is looking
        if (v.stuck >= 3 && (dist > 80 || !this.sim.inView(v.x, v.z))) this._snapToRoad(v);
      }
      v.slowT = 0;
      v.progX = v.x;
      v.progZ = v.z;
    }
    const maxRate = 2.4 * Math.min(1, 0.35 + v.v / 6);
    if (v.stunT > 0) v.stunT -= dt;
    else v.yaw += Math.max(-maxRate * dt, Math.min(maxRate * dt, err));
    let vt = v.leaving ? 14 : VMAX[stars] * (police.known ? 1 : 0.75);
    if (!v.leaving && dist > 160 && !this.sim.inView(v.x, v.z)) vt += 10; // catch up while off screen
    if (v.errand && !v.leaving) vt = ERRAND_V;
    vt *= 1 - Math.min(0.75, Math.abs(err) / 1.6);
    if (!v.leaving && police.known && dist < 30 && v.role !== 'block') {
      const toward = (dx * fx + dz * fz) / (dist || 1);
      if (stars <= 1) vt = Math.min(vt, Math.max(0, ps + (dist - 10) * 0.8)); // tail ~10 m behind
      else if (stars >= 3 && pl.speed > 4 && toward > 0.5 && ROAD_RIDES.has(pl.modeName)) vt = Math.max(vt * 0.6, pl.speed + 5); // ram / PIT
      else if (!ROAD_RIDES.has(pl.modeName) && pl.modeName !== 'busride') vt = Math.min(vt, Math.max(0, (dist - 7) * 1.4)); // pull up near someone on foot
      else vt = Math.min(vt, ps + Math.max(0, dist - 4.5)); // pull up alongside
    } else if (v.leaving && dist < 16 && (dx * fx + dz * fz) / (dist || 1) > 0.3) vt = Math.min(vt, Math.max(0, dist - 6) * 0.8);
    if (parking) {
      const gd = Math.hypot(tx - v.x, tz - v.z);
      vt = Math.min(vt, v.set ? 0 : Math.max(1.5, gd * 1.2));
    }
    if (blocked) vt = Math.min(vt, 3);
    if (v.staged && !direct) vt = Math.min(vt, Math.max(0, Math.hypot(tx - v.x, tz - v.z) - 4));
    if (v.holdT > 0) {
      v.holdT -= dt;
      vt = 0;
    }
    if (v.stunT > 0) vt = Math.min(vt, v.v);
    if (v.revT > 0) {
      // reversing: the wheel is turned the other way so the nose swings toward the target
      v.revT -= dt;
      v.v = Math.max(-5, v.v - 14 * dt);
      v.yaw -= Math.sign(err) * 1.2 * dt;
    } else {
      const a = vt > v.v ? 8 : -13;
      v.v += a * dt;
      if ((a > 0 && v.v > vt) || (a < 0 && v.v < vt)) v.v = vt;
      if (v.v < 0) v.v = Math.min(0, v.v + 14 * dt);
    }
    const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
    const pos = this._pos;
    pos.x = v.x + nfx * v.v * dt;
    pos.z = v.z + nfz * v.v * dt;
    pos.y = v.y;
    const hit = col.resolveCircle(pos, 1.2, 1.5, 0.7, true);
    if (hit.hit) {
      const into = -(nfx * hit.nx + nfz * hit.nz) * Math.sign(v.v);
      if (into > 0) v.v *= 1 - 0.6 * into;
    }
    this._separate(v, pos);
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

  /** Back onto the nearest road (off camera or far away), pointing along it. */
  _snapToRoad(v) {
    const g = this.world.graph.road;
    const e = g.nearestEdge(v.x, v.z, 80);
    if (!e) return;
    const q = g.pointAt(e.edge, e.d, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
    v.x = e.x;
    v.z = e.z;
    v.y = q.y + 0.05;
    // face whichever way along the road points more toward the player
    const p = this.world.player.pos;
    const sgn = (p.x - v.x) * q.dx + (p.z - v.z) * q.dz >= 0 ? 1 : -1;
    v.yaw = Math.atan2(q.dx * sgn, q.dz * sgn);
    v.v = 0;
    v.revT = 0;
    v.routeT = 0;
    v.progX = v.x;
    v.progZ = v.z;
  }

  /** Arrived at the roadblock spot: across the road, lights on, spikes out if the player is on wheels. */
  _setBlock(v) {
    v.set = true;
    v.v = 0;
    const pl = this.world.player;
    if (this.police.wanted.stars >= 3 && ROAD_RIDES.has(pl.modeName)) {
      // the strip goes down 20 m toward the oncoming player, across the whole road
      const fx = Math.sin(v.byaw), fz = Math.cos(v.byaw);
      const x = v.bx + fx * 20, z = v.bz + fz * 20;
      const g = this.world.graph.road.nearestEdge(x, z, 14);
      const y = this.world.collision.groundAt(x, z, v.y + 2, 2);
      v.strip = this.police.weapons.dropStrip(g ? g.x : x, y, g ? g.z : z, v.byaw, Math.max(6, (v.bw || 8) + 2));
    }
    bus.emit('sfx', { name: 'skid', volume: 0.6, x: v.x, z: v.z });
  }

  /** Keep a unit out of other vehicles; a fast unit shoves NPC cars out of its way. */
  _separate(v, pos) {
    const vs = this.sim.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const u = vs[i];
      if (u === v) continue;
      const ox = pos.x - u.x, oz = pos.z - u.z;
      if (ox > 9 || ox < -9 || oz > 9 || oz < -9) continue;
      const c = Math.cos(u.yaw), s = Math.sin(u.yaw);
      const lx = ox * c - oz * s, lz = ox * s + oz * c;
      const px = u.hw + 1.0 - Math.abs(lx), pz = u.hz + 1.2 - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue;
      let nx, nz, depth;
      if (px < pz) {
        const sg = lx >= 0 ? 1 : -1;
        nx = c * sg;
        nz = -s * sg;
        depth = px;
      } else {
        const sg = lz >= 0 ? 1 : -1;
        nx = s * sg;
        nz = c * sg;
        depth = pz;
      }
      pos.x += nx * depth;
      pos.z += nz * depth;
      if (!u.pursuit && v.v > 5 && u.hitT <= 0) {
        const J = Math.min(8, v.v * 0.5);
        this.sim.onHit(u, -nx * J, -nz * J, (Math.random() - 0.5) * 2.4);
        bus.emit('sfx', { name: 'crashMetal', x: u.x, z: u.z, volume: 0.6 });
      }
      if (-(Math.sin(v.yaw) * nx + Math.cos(v.yaw) * nz) * Math.sign(v.v) > 0.5) v.v *= u.pursuit ? 0.9 : 0.6;
    }
  }

  /** Officers get out: the player is stopped, down, on foot nearby, or somewhere a car can't follow. */
  _deploy(v, dist, dt) {
    const police = this.police;
    const pl = this.world.player;
    const officers = police.officers;
    v.deployT -= dt;
    if (v.deployT > 0 || v.leaving || officers.forUnit(v) > 0) return;
    const stars = police.wanted.stars;
    const mode = pl.modeName;
    const onFoot = mode === 'walk' || mode === 'tumble';
    const air = mode === 'swing' || mode === 'drone' || mode === 'heli';
    const seen = v.los || (police.known && dist < 30);
    const ps = mode === 'busride' ? this.world.buses?.riding?.speed ?? 0 : pl.speed; // a passenger moves with the bus
    let go = false;
    if (v.staged && police.known && dist < 220) go = true; // the rest of the way on foot (off the roads they spike a ride's tyres)
    else if (seen && dist < 32 && v.v < 5 && (ps < 3 || mode === 'tumble')) go = true; // stopped / boxed / down
    else if (seen && onFoot && dist < 42 && (v.v < 7 || v.stuck)) go = true;
    else if (seen && onFoot && dist < 60 && (pl.pos.y - v.y > 3 || v.stuck > 0)) go = true; // up some steps / out of reach
    else if (v.set && seen && dist < 70 && stars >= 3) go = true; // the roadblock crew
    else if (air && seen && stars >= 3 && dist < 55 && v.v < 9) go = true; // gunners under a swinger / drone
    if (!go || officers.active >= police.maxOfficers()) return;
    v.deployT = 6;
    const n = stars >= 3 ? 2 : 1;
    let out = 0;
    for (let k = 0; k < n && officers.active < police.maxOfficers(); k++) if (officers.spawn(v, 'arrest', k)) out++;
    if (out) {
      v.holdT = Math.max(v.holdT, 1.2);
      if (!police._footToastT || this.world.time.elapsed - police._footToastT > 12) {
        police._footToastT = this.world.time.elapsed;
        bus.emit('toast', { text: out > 1 ? 'Officers on foot!' : 'Officer on foot!', icon: '👮', time: 2.2, bad: true });
      }
    }
  }

  /** The passenger takes a shot at a player in the air (bean-bag at a swinger, a net at a drone). */
  _shoot(v, dist, dt, stars) {
    const police = this.police;
    const pl = this.world.player;
    v.fireCool -= dt;
    if (stars < 3 || v.fireCool > 0 || !v.los || v.leaving || pl.locked) return;
    const mode = pl.modeName;
    const air = mode === 'swing' || mode === 'drone' || mode === 'heli' || (!pl.onGround && pl.pos.y - this.world.terrain.heightAt(pl.pos.x, pl.pos.z) > 5);
    if (!air) return;
    const d3 = Math.hypot(dist, pl.pos.y - v.y);
    const kind = mode === 'drone' ? 'net' : 'beanbag';
    const K = KIT[kind];
    if (d3 < K.min || d3 > K.max) return;
    if (police.shotsAtPlayer() >= police.maxShots()) return;
    if (police.weapons.aim(v, kind, 1.7)) v.fireCool = K.cool * (stars >= 4 ? 0.9 : 1.15) + Math.random();
  }

  // ---------------------------------------------------------------- call-outs (not the pursuit)
  /**
   * Send a cruiser, lights on, to a kerb near (x, z): spawned out of sight on the road toward it and
   * driven by the same _drive as a pursuit unit (following its own plan, see updateErrands), but kept out
   * of this.list so it never joins the pursuit's roles, perception or reinforcement count. Returns the
   * unit with v.errand = { x, z, walk } (the kerb), or null.
   */
  errand(x, z) {
    const kerbs = this._errandKerbs(x, z);
    const spot = this._errandSpot(kerbs);
    let v = null, k = kerbs[0];
    if (spot) {
      v = this.sim.spawn(T_POLICE, spot.e, spot.dir, spot.s, spot.lane, { colour: '#ffffff', aggressive: false, speedF: 1 });
      k = spot.k;
      if (v) v.errTree = spot.tree;
    }
    if (!v) v = this._spawn(false);
    if (!v) return null;
    this.sim.detach(v);
    v.pursuit = true;
    v.siren = true;
    v.v = Math.max(v.v, 8);
    if (!v.path) v.path = new Float32Array(PATH_CAP);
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
    v.stunT = 0;
    v.stuck = 0;
    v.revT = 0;
    v.progX = v.x;
    v.progZ = v.z;
    v.role = 'errand';
    v.set = false;
    v.staged = false;
    v.offGoal = 0;
    v.lostT = 0;
    v.errand = k;
    v.errStuck = 0;
    if (!v.errTree) v.errTree = this._errandTree(k, 700, null).tree;
    this.errands.push(v);
    return v;
  }

  /**
   * Kerbs to stop at for a call at (x, z): the best few staging kerbs (_kerb) at least 40 m apart (the
   * nearest can be a dead-end service road that is a long way round), each moved to the road's edge on
   * the near side, with `walk` = the officer's share of the cost.
   */
  _errandKerbs(x, z) {
    const g = this.world.graph.road;
    this._kerb({ x, z }, x, z);
    const all = (this._kerbs.get(`${Math.round(x / 12)},${Math.round(z / 12)}`) || []).slice().sort((a, b) => a.cost - b.cost);
    const cands = [];
    for (const c of all) {
      if (cands.length < 4 && cands.every((q) => Math.hypot(q.x - c.x, q.z - c.z) > 40)) cands.push(c);
    }
    if (!cands.length) {
      const e = g.nearestEdge(x, z, 400);
      cands.push({ x: e ? e.x : x, z: e ? e.z : z, cost: 0 });
    }
    return cands.map((k) => {
      const e = g.nearestEdge(k.x, k.z, 12);
      const dx = x - k.x, dz = z - k.z;
      const d = Math.hypot(dx, dz) || 1;
      const shift = Math.min(d, e ? Math.max(0, e.edge.width / 2 - 1.6) : 0);
      // a service road (parking lots, loading docks) is often lined with parked cars
      const walk = k.cost + (e && e.edge.kind === 'service' ? 25 : 0);
      return { x: k.x + (dx / d) * shift, z: k.z + (dz / d) * shift, walk };
    });
  }

  /**
   * Where to start a call-out so it arrives quickly without popping into view: of the nodes at least
   * START_COST of road from a kerb, 100 m from the player and hidden from the camera, the one with the
   * cheapest drive plus the officer's walk (weighted as slow driving). The car starts on the edge that
   * leads from that node toward the kerb, and keeps the search tree to find its way (_errandPath).
   */
  _errandSpot(kerbs) {
    let best = null;
    for (const k of kerbs) {
      const r = this._errandTree(k, 700, best ? best.cost - k.walk * 5 : Infinity);
      if (r.spot && (!best || r.spot.cost + k.walk * 5 < best.cost)) {
        best = r.spot;
        best.cost += k.walk * 5;
        best.k = k;
        best.tree = r.tree;
      }
    }
    return best;
  }

  /**
   * Road cost to kerb k from every node within `max` (Dijkstra backwards over the one-way rules;
   * service roads count triple, parking aisles and driveways not at all). With `limit`, also the first
   * node that can be a start spot (see _errandSpot), cheaper than `limit`.
   */
  _errandTree(k, max, limit) {
    const g = this.world.graph.road;
    const p = this.world.player.pos;
    const dist = new Map();
    const via = new Map();
    const tree = { dist, via, k };
    const near = g.nearestEdge(k.x, k.z, 30);
    if (!near) return { tree, spot: null };
    dist.set(near.edge.a, near.d);
    dist.set(near.edge.b, near.edge.len - near.d);
    const open = [near.edge.a, near.edge.b];
    const done = new Set();
    let spot = null;
    for (let guard = 0; guard < 8000 && open.length; guard++) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
      const cur = open[bi];
      const cd = dist.get(cur);
      open[bi] = open[open.length - 1];
      open.pop();
      if (done.has(cur)) continue;
      if (cd > max) break;
      done.add(cur);
      const node = g.nodes[cur];
      if (limit !== null && !spot) {
        if (cd >= limit) break;
        if (cd >= START_COST && via.has(cur) && Math.hypot(node.x - p.x, node.z - p.z) > 100) {
          spot = this._errandStart(via.get(cur), cur);
          if (spot) {
            spot.cost = cd;
            if (max > cd + 300) max = cd + 300; // enough tree to find the way back from a detour
          }
        }
      }
      for (const ei of node.edges) {
        const e = g.edges[ei];
        // a car would come along e from its other end into cur
        const from = e.a === cur ? e.b : e.a;
        if (e.oneway && e.a !== from) continue;
        if (e.kind.startsWith('motorway') || (e.kind === 'service' && e.sub)) continue;
        const nd = cd + (e.kind === 'service' ? e.len * 3 : e.len);
        if (nd < (dist.get(from) ?? Infinity)) {
          dist.set(from, nd);
          via.set(from, e);
          open.push(from);
        }
      }
    }
    return { tree, spot };
  }

  /**
   * Plan v's way to its kerb down the search tree from the nearer end of the road it is on (kept to the
   * right like a pursuit route). False if it is off the tree.
   */
  _errandPath(v) {
    const g = this.world.graph.road;
    const { dist, via, k } = v.errTree;
    const near = g.nearestEdge(v.x, v.z, 60);
    if (!near) return false;
    const da = (dist.get(near.edge.a) ?? Infinity) + near.d;
    const db = (dist.get(near.edge.b) ?? Infinity) + near.edge.len - near.d;
    if (da === Infinity && db === Infinity) return false;
    let n = da <= db ? near.edge.a : near.edge.b;
    const out = v.path;
    const cap = out.length - 6;
    let N = 0;
    out[N++] = g.nodes[n].x;
    out[N++] = g.nodes[n].z;
    while (via.has(n) && N < cap) {
      const e = via.get(n);
      const fwd = e.a === n;
      const pts = e.pts;
      const m = pts.length / 2;
      const off = Math.min(2.2, e.width / 4);
      for (let j = 1; j < m && N < cap; j++) {
        const i = fwd ? j : m - 1 - j;
        const h = fwd ? j - 1 : m - j;
        let dx = pts[i * 2] - pts[h * 2], dz = pts[i * 2 + 1] - pts[h * 2 + 1];
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        out[N++] = pts[i * 2] - dz * off;
        out[N++] = pts[i * 2 + 1] + dx * off;
      }
      n = fwd ? e.b : e.a;
    }
    out[N++] = k.x;
    out[N++] = k.z;
    v.pathN = N;
    v.pathI = 0;
    v.offGoal = 0;
    return true;
  }

  /** A free lane spot on edge e just after node n, heading away from n, out of the camera's sight. */
  _errandStart(e, n) {
    const net = this.sim.net;
    if (e.a === e.b || e.len < 25 || (e.kind === 'service' && e.sub)) return null;
    const dir = e.a === n ? 1 : -1;
    if (!net.allowed(e, dir) || !net.lanes(e, dir)) return null;
    const s = net.sStart(e, dir) + 5;
    if (net.sEnd(e, dir) - 12 < s) return null;
    if (!this.sim._laneFree(e.index * 2 + (dir > 0 ? 1 : 0), 0, s, 16)) return null;
    const pt = net.lanePoint(e, dir, s, 0, { x: 0, y: 0, z: 0, tx: 0, tz: 0 });
    const cam = this.world.camera?.position;
    if (cam && this.sim.inView(pt.x, pt.z)) {
      _a.x = cam.x;
      _a.y = cam.y;
      _a.z = cam.z;
      _b.x = pt.x;
      _b.y = pt.y + 1.5;
      _b.z = pt.z;
      if (Math.hypot(pt.x - cam.x, pt.z - cam.z) < 340 && this.world.collision.lineOfSight(_a, _b)) return null;
    }
    return { e, dir, s, lane: 0 };
  }

  /** Drive the call-out cruisers. Parked ones wait while v.holdT is topped up by the caller. */
  updateErrands(dt) {
    for (let i = this.errands.length - 1; i >= 0; i--) {
      const v = this.errands[i];
      if (!v.active || !v.pursuit) {
        this.errands.splice(i, 1);
        v.errand = null;
        continue;
      }
      if (!v.leaving) {
        // the call-out follows its own plan (_errandPath, re-made when it gets stuck), so _drive never
        // re-routes it: a fresh A* plan every second can start from the node behind and go round in circles
        if (!v.pathN || v.stuck !== v.errStuck) {
          v.errStuck = v.stuck;
          if (!this._errandPath(v)) v.pathN = 0;
        }
        v.routeT = v.pathN ? 1 : v.routeT;
        const gd = Math.hypot(v.errand.x - v.x, v.errand.z - v.z);
        // brake to a stop on the kerb point
        if (gd < 3 + (v.v * v.v) / 24) v.holdT = Math.max(v.holdT, 0.2);
      }
      const dist = this._drive(v, dt);
      if (!v.leaving) {
        // stalled behind queued traffic, a bus at its stop or a parked car where nobody is looking: hop
        // past it along the plan, as _snapToRoad puts a wedged pursuit unit back on a lane. Backing out
        // to try again (v.stuck) is still being stalled, or the hop would never come due
        const gd = Math.hypot(v.errand.x - v.x, v.errand.z - v.z);
        v.errSlowT = (Math.abs(v.v) < 2 || v.stuck > 0) && gd > 15 && v.holdT <= 0 ? (v.errSlowT || 0) + dt : 0;
        if (v.errSlowT > 3 && (dist > 150 || !this.sim.inView(v.x, v.z))) {
          v.errSlowT = 0;
          this._errandSkip(v);
        }
      }
      if (v.leaving) {
        v.leaveT += dt;
        if ((!this.sim.inView(v.x, v.z) && (dist > 60 || v.leaveT > 8)) || v.leaveT > 40) this.despawn(v);
      }
    }
  }

  /**
   * Move v to the first point of its plan 25+ m on that has no car on it, facing along the plan. The
   * plan's last point is the kerb itself: a short plan may have nothing else that far on, so that one
   * counts from 10 m.
   */
  _errandSkip(v) {
    const a = v.path;
    const vs = this.sim.vehicles;
    const end = v.pathN - 2;
    for (let i = v.pathI; i <= end; i += 2) {
      const x = a[i], z = a[i + 1];
      if (Math.hypot(x - v.x, z - v.z) < (i === end ? 10 : 25)) continue;
      let clear = true;
      for (const u of vs) if (u !== v && Math.abs(u.x - x) < 7 && Math.abs(u.z - z) < 7) clear = false;
      if (!clear) continue;
      const e = this.world.graph.road.nearestEdge(x, z, 12);
      if (!e) continue;
      const q = this.world.graph.road.pointAt(e.edge, e.d, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
      v.x = x;
      v.z = z;
      v.y = q.y + 0.05;
      v.yaw = i < end ? Math.atan2(a[i + 2] - x, a[i + 3] - z) : i >= 2 ? Math.atan2(x - a[i - 2], z - a[i - 1]) : v.yaw;
      v.v = 6;
      v.revT = 0;
      v.stuck = 0;
      v.slowT = 0;
      v.pathI = i;
      v.progX = x;
      v.progZ = z;
      return true;
    }
    return false;
  }

  /** The call is over: lights off, drive away and vanish out of sight. */
  endErrand(v) {
    v.siren = false;
    v.leaving = true;
    v.leaveT = 0;
    v.holdT = 0;
  }

  /** The caller turned out to be wanted: the call-out cruiser joins the pursuit. */
  enlist(v) {
    const i = this.errands.indexOf(v);
    if (i >= 0) this.errands.splice(i, 1);
    v.errand = null;
    if (v.active) this.add(v);
  }

  clearErrands() {
    for (let i = this.errands.length - 1; i >= 0; i--) this.despawn(this.errands[i]);
    this.errands.length = 0;
  }
}

const _goal = { x: 0, z: 0 };
const _info = { off: 0, fx: 0, fz: 0 };
