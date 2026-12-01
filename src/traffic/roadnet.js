// Lane geometry shared by the traffic modules: lanes per direction, lateral lane offsets, junction
// trims (how far back from a node vehicles hand over to the next edge / stop for a signal), road
// speeds and ranks. Direction convention: dir = +1 travels a→b, dir = -1 travels b→a; `s` is the
// distance from the start node in the direction of travel. Edge-direction key = edge*2 + (dir>0).

export const SPEED = {
  motorway: 27, motorway_link: 16, trunk: 15, trunk_link: 11, primary: 15, primary_link: 11,
  secondary: 13, secondary_link: 10, tertiary: 11, tertiary_link: 9, residential: 8,
  unclassified: 8, living_street: 5, service: 4.5, busway: 11,
};
export const RANK = {
  motorway: 6, motorway_link: 3, trunk: 5, trunk_link: 3, primary: 4, primary_link: 3, secondary: 3,
  secondary_link: 2, tertiary: 2, tertiary_link: 1, residential: 1, unclassified: 1, living_street: 0,
  service: 0, busway: 1,
};

const _p = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

export class RoadNet {
  constructor(graph) {
    this.graph = graph;
    const edges = graph.edges;
    const nodes = graph.nodes;
    const ne = edges.length;
    this.laneW = new Float32Array(ne);
    this.lanesFwd = new Uint8Array(ne);
    this.lanesBwd = new Uint8Array(ne);
    this.rank = new Uint8Array(ne);
    this.speed = new Float32Array(ne);
    this.trimA = new Float32Array(ne);
    this.trimB = new Float32Array(ne);
    this.curve = []; // per edge: Float32Array of curve speed limits at each polyline point

    // junction radius per node: half the widest crossing road plus a margin
    this.radius = new Float32Array(nodes.length);
    for (const n of nodes) {
      const deg = n.edges.length;
      if (deg <= 1) continue;
      if (deg === 2) {
        this.radius[n.index] = 1.5;
        continue;
      }
      let hw = 0;
      let hwAny = 0;
      for (const ei of n.edges) {
        const e = edges[ei];
        hwAny = Math.max(hwAny, e.width / 2);
        if (e.kind !== 'service') hw = Math.max(hw, e.width / 2);
      }
      this.radius[n.index] = Math.min(14, Math.max(3.5, (hw || hwAny) + 2));
    }

    for (const e of edges) {
      const i = e.index;
      const lanes = Math.max(1, e.lanes | 0);
      if (e.oneway) {
        this.lanesFwd[i] = Math.min(lanes, 6);
        this.lanesBwd[i] = 0;
        this.laneW[i] = e.width / lanes;
      } else {
        const per = Math.max(1, Math.floor(lanes / 2));
        this.lanesFwd[i] = Math.min(per, 4);
        this.lanesBwd[i] = Math.min(per, 4);
        this.laneW[i] = e.width / Math.max(2, lanes);
      }
      this.rank[i] = RANK[e.kind] ?? 0;
      let sp = SPEED[e.kind] ?? 8;
      if (e.kind === 'service' && e.sub && e.sub !== 'alley') sp = 3.5;
      this.speed[i] = sp;
      let ta = this.radius[e.a];
      let tb = this.radius[e.b];
      const max = e.len * 0.8;
      if (ta + tb > max) {
        const k = max / (ta + tb);
        ta *= k;
        tb *= k;
      }
      this.trimA[i] = ta;
      this.trimB[i] = tb;
      this.curve.push(curveLimits(e));
    }
  }

  lanes(e, dir) {
    return dir > 0 ? this.lanesFwd[e.index] : this.lanesBwd[e.index];
  }

  /** Lateral offset (to the right of the centreline, in the direction of travel) of lane k (0 = kerb lane). */
  laneOffset(e, k) {
    const lw = this.laneW[e.index];
    return e.width / 2 - lw * (k + 0.5);
  }

  sStart(e, dir) {
    return dir > 0 ? this.trimA[e.index] : this.trimB[e.index];
  }

  sEnd(e, dir) {
    return e.len - (dir > 0 ? this.trimB[e.index] : this.trimA[e.index]);
  }

  /** Can a vehicle travel this edge in this direction? */
  allowed(e, dir) {
    return dir > 0 || !e.oneway;
  }

  /**
   * Lane point: position at distance s (travel direction) with lateral offset `lat` to the right.
   * Writes {x, y, z, tx, tz (unit travel tangent)} into out.
   */
  lanePoint(e, dir, s, lat, out) {
    const d = dir > 0 ? s : e.len - s;
    this.graph.pointAt(e, d, _p);
    const tx = _p.dx * dir;
    const tz = _p.dz * dir;
    out.x = _p.x - tz * lat;
    out.z = _p.z + tx * lat;
    out.y = _p.y;
    out.tx = tx;
    out.tz = tz;
    return out;
  }

  /** Surface height at distance s (travel direction). */
  heightAt(e, dir, s) {
    const d = dir > 0 ? s : e.len - s;
    this.graph.pointAt(e, d, _p);
    return _p.y;
  }

  /** Speed limit from curvature for the next polyline points within `look` metres ahead of s. */
  curveLimit(e, dir, s, look, decel) {
    const cum = e.cum;
    const lim = this.curve[e.index];
    const n = cum.length;
    if (n < 3) return 99;
    const d = dir > 0 ? s : e.len - s;
    let best = 99;
    // scan the (few) interior points ahead
    if (dir > 0) {
      for (let i = 1; i < n - 1; i++) {
        const ahead = cum[i] - d;
        if (ahead < -2) continue;
        if (ahead > look) break;
        const v = Math.sqrt(lim[i] * lim[i] + 2 * decel * Math.max(0, ahead));
        if (v < best) best = v;
      }
    } else {
      for (let i = n - 2; i >= 1; i--) {
        const ahead = d - cum[i];
        if (ahead < -2) continue;
        if (ahead > look) break;
        const v = Math.sqrt(lim[i] * lim[i] + 2 * decel * Math.max(0, ahead));
        if (v < best) best = v;
      }
    }
    return best;
  }
}

function curveLimits(e) {
  const p = e.pts;
  const n = p.length / 2;
  const out = new Float32Array(n).fill(99);
  for (let i = 1; i < n - 1; i++) {
    const ax = p[i * 2] - p[i * 2 - 2], az = p[i * 2 + 1] - p[i * 2 - 1];
    const bx = p[i * 2 + 2] - p[i * 2], bz = p[i * 2 + 3] - p[i * 2 + 1];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 1e-3 || lb < 1e-3) continue;
    const cos = (ax * bx + az * bz) / (la * lb);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (ang < 0.05) continue;
    const r = Math.min(la, lb, 30) / ang; // rough radius of the bend
    out[i] = Math.max(3.5, Math.sqrt(2.6 * r));
  }
  return out;
}

/** Is angle x inside the counter-clockwise arc from a to b? (radians, any range) */
function inArc(x, a, b) {
  const TAU = Math.PI * 2;
  const span = (((b - a) % TAU) + TAU) % TAU;
  const off = (((x - a) % TAU) + TAU) % TAU;
  return off > 1e-3 && off < span - 1e-3;
}

/**
 * Do two movements through a junction cross? Each movement is a chord on a circle around the node
 * from its entry angle to its exit angle (lane offsets included, so opposing straights don't cross).
 */
export function chordsCross(a1, a2, b1, b2) {
  return inArc(b1, a1, a2) !== inArc(b2, a1, a2);
}
