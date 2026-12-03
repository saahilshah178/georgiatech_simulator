// Route and prediction helpers shared by GTPD units (road graph) and officers on foot (footpath graph).

/**
 * Shortest route over `graph` from (fx,fz) to (gx,gz) as an x,z polyline written into `out`
 * (Float32Array). The first point is the graph node nearest the start; then the graph's closest
 * point to the goal ("the foot"), then the goal itself unless `toGoal` is false. `kerb` shifts each
 * point to the right of travel (keep-right for cars). Returns the float count (0 if the start is not
 * near the graph). `info.off` = how far the goal is from the foot, `info.fx/fz` = the foot.
 */
export function routeInto(graph, fx, fz, gx, gz, out, kerb = 0, reach = 60, info = null, toGoal = true) {
  const from = graph.nearestEdge(fx, fz, reach);
  // the goal may be well off the graph (the middle of a quad): widen the search until we find it
  let to = null;
  for (let r = reach + 20; r <= 400 && !to; r *= 2) to = graph.nearestEdge(gx, gz, r);
  if (!from || !to) return 0;
  const ea = graph.nodes[from.edge.a], eb = graph.nodes[from.edge.b];
  // start from whichever end of our edge makes the shorter trip toward the goal
  const cost = (n) => Math.hypot(n.x - fx, n.z - fz) + Math.hypot(n.x - gx, n.z - gz);
  const start = cost(ea) <= cost(eb) ? ea : eb;
  const goal = to.d < to.edge.len / 2 ? to.edge.a : to.edge.b;
  const path = graph.route(start.index, goal);
  const cap = out.length - 4;
  let n = 0;
  out[n++] = start.x;
  out[n++] = start.z;
  if (path) {
    for (const st of path) {
      const pts = st.edge.pts;
      const m = pts.length / 2;
      const off = kerb ? Math.min(kerb, st.edge.width / 4) : 0;
      for (let k = 1; k < m && n < cap; k++) {
        const i = st.forward ? k : m - 1 - k;
        const j = st.forward ? k - 1 : m - k;
        const x = pts[i * 2], z = pts[i * 2 + 1];
        if (!off) {
          out[n++] = x;
          out[n++] = z;
          continue;
        }
        let dx = x - pts[j * 2], dz = z - pts[j * 2 + 1];
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        out[n++] = x - dz * off;
        out[n++] = z + dx * off;
      }
    }
  }
  // the goal edge's foot point, then the goal
  out[n++] = to.x;
  out[n++] = to.z;
  if (toGoal) {
    out[n++] = gx;
    out[n++] = gz;
  }
  if (info) {
    info.off = Math.hypot(gx - to.x, gz - to.z);
    info.fx = to.x;
    info.fz = to.z;
  }
  return n;
}

/**
 * Where someone at (x,z) heading (hx,hz) will be after travelling `dist` metres along the road graph,
 * taking at every junction the road that keeps closest to the current heading. Writes {x,z} to out.
 * Off-road (more than `snap` m from a road) it is a straight line.
 */
export function predictAlongRoads(graph, x, z, hx, hz, dist, out, snap = 18) {
  const near = graph.nearestEdge(x, z, snap);
  const hl = Math.hypot(hx, hz) || 1;
  hx /= hl;
  hz /= hl;
  if (!near || dist < 1) {
    out.x = x + hx * dist;
    out.z = z + hz * dist;
    return out;
  }
  let e = near.edge;
  // which way along the edge matches the heading
  const p = e.pts;
  const seg = Math.min(p.length / 2 - 2, Math.max(0, searchSeg(e, near.d)));
  const dx = p[seg * 2 + 2] - p[seg * 2], dz = p[seg * 2 + 3] - p[seg * 2 + 1];
  let fwd = dx * hx + dz * hz >= 0;
  let d = near.d;
  let left = dist;
  let px = near.x, pz = near.z;
  for (let guard = 0; guard < 24 && left > 0; guard++) {
    const room = fwd ? e.len - d : d;
    if (room >= left) {
      d = fwd ? d + left : d - left;
      left = 0;
      const q = graph.pointAt(e, d, _pt);
      px = q.x;
      pz = q.z;
      break;
    }
    left -= room;
    const nodeIdx = fwd ? e.b : e.a;
    const node = graph.nodes[nodeIdx];
    px = node.x;
    pz = node.z;
    // arrival heading at the node
    const q = graph.pointAt(e, fwd ? e.len - 0.5 : 0.5, _pt);
    let ax = (fwd ? q.dx : -q.dx), az = (fwd ? q.dz : -q.dz);
    // blend with the player's heading so a turn they are already making is followed
    ax = ax * 0.5 + hx * 0.5;
    az = az * 0.5 + hz * 0.5;
    let best = null, bestDot = -2, bestFwd = true;
    for (const ei of node.edges) {
      const e2 = graph.edges[ei];
      if (e2 === e) continue;
      const f2 = e2.a === nodeIdx;
      const r = graph.pointAt(e2, f2 ? 0.5 : e2.len - 0.5, _pt);
      const ox = f2 ? r.dx : -r.dx, oz = f2 ? r.dz : -r.dz;
      const dot = ox * ax + oz * az;
      if (dot > bestDot) {
        bestDot = dot;
        best = e2;
        bestFwd = f2;
      }
    }
    if (!best) break; // dead end: they stop here
    e = best;
    fwd = bestFwd;
    d = fwd ? 0 : e.len;
  }
  out.x = px;
  out.z = pz;
  return out;
}

function searchSeg(e, d) {
  const cum = e.cum;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  return lo;
}

const _pt = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

/** Advance a polyline cursor past reached waypoints and past ones already behind (x,z). */
export function advancePath(path, n, i, x, z, reach) {
  while (i < n - 2) {
    const ax = path[i], az = path[i + 1], bx = path[i + 2], bz = path[i + 3];
    if (Math.hypot(ax - x, az - z) < reach || Math.hypot(bx - x, bz - z) < Math.hypot(bx - ax, bz - az)) i += 2;
    else break;
  }
  return i;
}
