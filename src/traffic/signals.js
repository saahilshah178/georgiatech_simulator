// Traffic-signal controllers built from the mapped signal nodes, their physical poles/heads, and
// state queries for vehicles, pedestrians and the player.
import * as THREE from 'three';
import { signalLampGeometry, signalMaterial, signalStructureGeometry } from './models.js';

export const GREEN = 0;
export const YELLOW = 1;
export const RED = 2;
const NAMES = ['green', 'yellow', 'red'];
const YELLOW_T = 3.5;
const ALLRED_T = 1.5;
const CLUSTER_R = 35;
const TSP_MIN_GREEN = 6; // s of green the cross street always gets before a bus may cut it short

// lamp colours [lit, off] for red, yellow, green
const LAMP = [
  [new THREE.Color(1, 0.1, 0.06), new THREE.Color(0.16, 0.03, 0.03)],
  [new THREE.Color(1, 0.72, 0.06), new THREE.Color(0.16, 0.12, 0.03)],
  [new THREE.Color(0.2, 1, 0.55), new THREE.Color(0.03, 0.13, 0.07)],
];

const _lp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);

export class Signals {
  constructor(world, net) {
    this.world = world;
    this.net = net;
    const g = world.graph.road;
    this.graph = g;
    this.controllers = [];
    this.approaches = [];
    /** approach index per edge-direction key (edge*2 + (toward b)), -1 if none */
    this.appOf = new Int32Array(g.edges.length * 2).fill(-1);
    /** controller index per node, -1 if the node is not signalised */
    this.ctrlOfNode = new Int32Array(g.nodes.length).fill(-1);
    this._ahead = { state: null, dist: 0, x: 0, z: 0, approach: null };
    this._build();
    this._buildMeshes();
    this.update(0);
  }

  _build() {
    const g = this.graph;
    const net = this.net;
    const nodes = g.nodes.filter((n) => n.signal && n.edges.some((ei) => g.edges[ei].kind !== 'motorway'));
    // cluster nearby signal nodes into one controller (divided roads, multi-node intersections)
    const parent = nodes.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z) <= CLUSTER_R) parent[find(i)] = find(j);
      }
    }
    const groups = new Map();
    nodes.forEach((n, i) => {
      const r = find(i);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(n);
    });

    for (const members of groups.values()) {
      const inCluster = new Set(members.map((n) => n.index));
      const ctrl = {
        index: this.controllers.length, nodes: members, x: 0, z: 0, approaches: [],
        green: [20, 20], cycle: 0, offset: 0, phase: 0, stage: GREEN, stageT: 0, key: -1,
      };
      for (const n of members) {
        ctrl.x += n.x / members.length;
        ctrl.z += n.z / members.length;
      }
      for (const n of members) {
        for (const ei of n.edges) {
          const e = g.edges[ei];
          if (e.kind === 'motorway') continue;
          const other = e.a === n.index ? e.b : e.a;
          if (inCluster.has(other)) continue;
          const dir = e.b === n.index ? 1 : -1; // travelling toward n
          if (!net.allowed(e, dir)) continue;
          const key = e.index * 2 + (dir > 0 ? 1 : 0);
          if (this.appOf[key] >= 0) continue;
          const stopS = net.sEnd(e, dir) - 1;
          net.lanePoint(e, dir, Math.max(0, stopS), 0, _lp);
          const ap = {
            index: this.approaches.length, ctrl, edge: e, dir, node: n.index, stopS,
            x: _lp.x, z: _lp.z, y: _lp.y, fx: _lp.tx, fz: _lp.tz,
            halfW: e.oneway ? e.width / 2 : e.width / 2, // lateral extent of the travel lanes
            latMin: e.oneway ? -e.width / 2 : 0,
            rank: net.rank[e.index], phase: 0, state: RED, name: e.name,
            lamp0: -1,
          };
          this.approaches.push(ap);
          ctrl.approaches.push(ap);
          this.appOf[key] = ap.index;
        }
      }
      if (!ctrl.approaches.length) continue;
      // split into two phases by bearing relative to the biggest approach
      let ref = ctrl.approaches[0];
      for (const a of ctrl.approaches) if (a.rank > ref.rank || (a.rank === ref.rank && a.edge.width > ref.edge.width)) ref = a;
      let maxRank = [0, 0];
      let has1 = false;
      for (const a of ctrl.approaches) {
        const c = Math.abs(a.fx * ref.fx + a.fz * ref.fz);
        a.phase = c > 0.64 ? 0 : 1;
        if (a.phase === 1) has1 = true;
        maxRank[a.phase] = Math.max(maxRank[a.phase], a.rank);
      }
      const greenFor = (r) => (r >= 4 ? 24 : r >= 3 ? 20 : r >= 2 ? 17 : 14);
      ctrl.green[0] = greenFor(maxRank[0]);
      ctrl.green[1] = has1 ? greenFor(maxRank[1]) : 9; // no cross road: pedestrian-only phase
      ctrl.cycle = ctrl.green[0] + ctrl.green[1] + 2 * (YELLOW_T + ALLRED_T);
      ctrl.offset = Math.random() * ctrl.cycle;
      for (const n of members) this.ctrlOfNode[n.index] = ctrl.index;
      this.controllers.push(ctrl);
    }
  }

  _buildMeshes() {
    const world = this.world;
    const net = this.net;
    const aps = this.approaches.filter((a) => a.edge.kind !== 'service' || a.edge.width >= 5);
    const n = aps.length;
    const structGeo = signalStructureGeometry();
    const arm = new Float32Array(n);
    structGeo.setAttribute('aArm', new THREE.InstancedBufferAttribute(arm, 1));
    const structs = new THREE.InstancedMesh(structGeo, signalMaterial(), n);
    const lamps = new THREE.InstancedMesh(signalLampGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 3);
    structs.frustumCulled = false;
    lamps.frustumCulled = false;
    structs.castShadow = true;
    for (let i = 0; i < n; i++) {
      const a = aps[i];
      const e = a.edge;
      const c = a.ctrl;
      const rx = -a.fz, rz = a.fx; // right of travel
      // far-side kerb, just past the junction, on the driver's right
      const along = (c.x - a.x) * a.fx + (c.z - a.z) * a.fz;
      const past = along + Math.max(3, net.radius[a.node] - 1);
      const kerb = e.width / 2 + 1.3;
      const px = a.x + a.fx * past + rx * kerb;
      const pz = a.z + a.fz * past + rz * kerb;
      const nDir = net.lanes(e, a.dir) || 1;
      const armLen = Math.min(9, Math.max(2.2, 1.3 + nDir * net.laneW[e.index] * 0.5));
      arm[i] = armLen - 1;
      const py = world.terrain.heightAt(px, pz);
      const yaw = Math.atan2(-a.fx, -a.fz); // head faces the approaching traffic
      _q.setFromAxisAngle(_up, yaw);
      _m.compose(_v.set(px, py, pz), _q, _s);
      structs.setMatrixAt(i, _m);
      world.collision.addCircle(px, pz, 0.2, py + 6, 'pole');
      // lamps: red / yellow / green from the top, on the front of the housing
      const hx = -(armLen - 1) - 0.78;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      a.lamp0 = i * 3;
      for (let k = 0; k < 3; k++) {
        const lx = hx, lz = 0.17, ly = 5.08 + 0.36 - k * 0.36;
        _v.set(px + lx * cy + lz * sy, py + ly, pz - lx * sy + lz * cy);
        _m.compose(_v, _q, _s);
        lamps.setMatrixAt(i * 3 + k, _m);
        lamps.setColorAt(i * 3 + k, LAMP[k][1]);
      }
      a.headX = px + hx * cy;
      a.headZ = pz - hx * sy;
    }
    structs.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    lamps.instanceColor.needsUpdate = true;
    this.lampMesh = lamps;
    this.group = new THREE.Group();
    this.group.name = 'traffic-signals';
    this.group.add(structs, lamps);
  }

  /**
   * Transit signal priority for the bus the player rides, approaching on lane `key`: if the cross
   * street has had a fair green, cut it short — it still goes through its yellow and all-red, then
   * the bus's phase turns green. At most once per cycle per junction.
   */
  requestPriority(key) {
    const ai = this.appOf[key];
    if (ai == null || ai < 0) return;
    const a = this.approaches[ai];
    const c = a.ctrl;
    const t = this.world.time.elapsed;
    if (c.phase === a.phase || c.stage !== GREEN || c.stageT < TSP_MIN_GREEN) return;
    if (c.tspAt != null && t - c.tspAt < c.cycle) return;
    c.tspAt = t;
    // jump to the start of the cross phase's yellow
    const half = c.green[0] + YELLOW_T + ALLRED_T;
    const x = (c.phase === 1 ? half : 0) + c.green[c.phase];
    c.offset = ((((x - t) % c.cycle) + c.cycle) % c.cycle);
    this.update();
  }

  update() {
    const t = this.world.time.elapsed;
    let dirty = false;
    for (let i = 0; i < this.controllers.length; i++) {
      const c = this.controllers[i];
      let x = (t + c.offset) % c.cycle;
      let phase = 0;
      const half = c.green[0] + YELLOW_T + ALLRED_T;
      if (x >= half) {
        phase = 1;
        x -= half;
      }
      const g = c.green[phase];
      let stage, st;
      if (x < g) {
        stage = GREEN;
        st = x;
      } else if (x < g + YELLOW_T) {
        stage = YELLOW;
        st = x - g;
      } else {
        stage = RED;
        st = x - g - YELLOW_T;
      }
      c.stageT = st;
      const key = phase * 3 + stage;
      if (key === c.key) continue;
      c.key = key;
      c.phase = phase;
      c.stage = stage;
      for (const a of c.approaches) {
        a.state = a.phase === phase ? stage : RED;
        if (a.lamp0 >= 0) {
          // lamp order in the head: 0 red, 1 yellow, 2 green
          const lit = a.state === RED ? 0 : a.state === YELLOW ? 1 : 2;
          for (let k = 0; k < 3; k++) this.lampMesh.setColorAt(a.lamp0 + k, LAMP[k][k === lit ? 0 : 1]);
          dirty = true;
        }
      }
    }
    if (dirty) this.lampMesh.instanceColor.needsUpdate = true;
  }

  /** Numeric state (GREEN/YELLOW/RED) for an edge-direction key, or -1 if not signalised. */
  stateOfKey(key) {
    const ai = this.appOf[key];
    return ai < 0 ? -1 : this.approaches[ai].state;
  }

  signalState(edge, towardNodeIndex) {
    if (!edge) return null;
    const ai = this.appOf[edge.index * 2 + (towardNodeIndex === edge.b ? 1 : 0)];
    return ai < 0 ? null : NAMES[this.approaches[ai].state];
  }

  /** 'walk' when the vehicles on the signalised road nearest to (x,z) have red (and the cross street is moving). */
  pedSignal(x, z) {
    let best = null;
    let bd = 40;
    for (let i = 0; i < this.approaches.length; i++) {
      const a = this.approaches[i];
      const dx = x - a.x, dz = z - a.z;
      if (dx > 45 || dx < -45 || dz > 45 || dz < -45) continue;
      // distance to the approach's centreline from 20 m back to the junction centre
      const along = dx * a.fx + dz * a.fz;
      const t = along < -20 ? -20 : along > 12 ? 12 : along;
      const d = Math.hypot(dx - a.fx * t, dz - a.fz * t) - a.edge.width / 2;
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    if (!best) return null;
    return best.state === RED && best.ctrl.stage === GREEN ? 'walk' : 'dontwalk';
  }

  /** Nearest signal the heading (dirX, dirZ) at (x,z) is approaching, or null. Returns a shared object. */
  signalAhead(x, z, dirX, dirZ, maxDist = 90) {
    let best = null;
    let bd = maxDist;
    for (let i = 0; i < this.approaches.length; i++) {
      const a = this.approaches[i];
      if (a.fx * dirX + a.fz * dirZ < 0.7) continue;
      const dx = a.x - x, dz = a.z - z;
      const along = dx * dirX + dz * dirZ;
      if (along < -2 || along > bd) continue;
      const lat = -dx * dirZ + dz * dirX;
      if (Math.abs(lat) > a.edge.width / 2 + 4) continue;
      bd = along;
      best = a;
    }
    if (!best) return null;
    const o = this._ahead;
    o.state = NAMES[best.state];
    o.dist = bd;
    o.x = best.x;
    o.z = best.z;
    o.approach = best;
    return o;
  }
}
