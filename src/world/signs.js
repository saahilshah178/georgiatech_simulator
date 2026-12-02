import * as THREE from 'three';

// Green street-name blades at intersections, lettered from the real OSM street names.
// Everything is merged into two meshes (poles + blades) sharing one text atlas.

const ABBR = [
  [/ Northwest$/, ' NW'], [/ Northeast$/, ' NE'], [/ Southwest$/, ' SW'], [/ Southeast$/, ' SE'],
  [/\bStreet\b/, 'St'], [/\bDrive\b/, 'Dr'], [/\bAvenue\b/, 'Ave'], [/\bBoulevard\b/, 'Blvd'], [/\bPlace\b/, 'Pl'],
  [/\bParkway\b/, 'Pkwy'], [/\bLane\b/, 'Ln'], [/\bRoad\b/, 'Rd'], [/\bCourt\b/, 'Ct'], [/\bConnector\b/, 'Conn'],
  [/\bCameron Madison Alexander\b/, 'C. M. Alexander'], [/\bDonald Lee Hollowell\b/, 'D. L. Hollowell'],
  [/\bCentennial Olympic Park\b/, 'Centennial Olympic Pk'],
];
const RANK = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1 };

export function shortStreetName(name) {
  let s = name;
  for (const [re, to] of ABBR) s = s.replace(re, to);
  return s;
}

export function createStreetSigns(world) {
  const graph = world.graph.road;
  const junctions = [];
  const names = new Map(); // short name -> atlas index

  for (const node of graph.nodes) {
    if (node.edges.length < 3) continue;
    // one entry per distinct street name meeting here
    const arms = [];
    const byName = new Map();
    for (const ei of node.edges) {
      const e = graph.edges[ei];
      if (e.bridge || e.kind.startsWith('motorway')) {
        byName.clear();
        arms.length = 0;
        break;
      }
      const out = e.a === node.index;
      const p = e.pts;
      const n = p.length / 2;
      // direction leaving the node (use a point a few metres along)
      const k = out ? Math.min(1, n - 1) : Math.max(n - 2, 0);
      let dx = p[k * 2] - node.x, dz = p[k * 2 + 1] - node.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      arms.push({ dx, dz, hw: e.width / 2, ang: Math.atan2(dz, dx), kind: e.kind });
      if (e.name && RANK[e.kind]) {
        const cur = byName.get(e.name);
        if (!cur || RANK[e.kind] > cur.rank) byName.set(e.name, { name: e.name, rank: RANK[e.kind], dx, dz });
      }
    }
    if (byName.size < 2 || arms.length < 3) continue;
    const streets = [...byName.values()].sort((a, b) => b.rank - a.rank).slice(0, 2);
    // corner = bisector of the two neighbouring arms with the tightest gap that is still a real corner
    arms.sort((a, b) => a.ang - b.ang);
    let best = null;
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i], b = arms[(i + 1) % arms.length];
      let gap = b.ang - a.ang;
      if (gap <= 0) gap += Math.PI * 2;
      if (gap < 0.7 || gap > 2.6) continue;
      if (!best || Math.abs(gap - Math.PI / 2) < Math.abs(best.gap - Math.PI / 2)) best = { a, b, gap };
    }
    if (!best) continue;
    const mid = best.a.ang + best.gap / 2;
    const dist = Math.min(18, Math.max(best.a.hw, best.b.hw) / Math.sin(best.gap / 2) + 1.6);
    const x = node.x + Math.cos(mid) * dist;
    const z = node.z + Math.sin(mid) * dist;
    if (world.collision.buildingAt(x, z)) continue;
    for (const s of streets) {
      s.short = shortStreetName(s.name);
      if (!names.has(s.short)) names.set(s.short, names.size);
    }
    junctions.push({ x, z, y: world.terrain.heightAt(x, z), streets });
  }
  if (!junctions.length) return null;

  // ---- text atlas -----------------------------------------------------------
  const CW = 576, CH = 92, COLS = 4; // cell aspect matches the 1.9 x 0.3 m blade
  const rows = Math.ceil(names.size / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CW * COLS;
  canvas.height = Math.max(CH, rows * CH);
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, i] of names) {
    const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH;
    ctx.fillStyle = '#146037';
    ctx.fillRect(cx, cy, CW, CH);
    ctx.strokeStyle = '#f4f4ec';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx + 7, cy + 7, CW - 14, CH - 14, 8);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    let size = 58;
    ctx.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
    while (ctx.measureText(label).width > CW - 48 && size > 24) {
      size -= 2;
      ctx.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
    }
    ctx.fillText(label, cx + CW / 2, cy + CH / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = world.renderer.capabilities.getMaxAnisotropy();

  // ---- geometry ---------------------------------------------------------------
  const bp = [], buv = [], bn = [], bi = [];
  const pp = [], pn = [], pi = [];
  const BL = 1.9, BH = 0.3;
  const blade = (x, y, z, dx, dz, idx) => {
    const u0 = (idx % COLS) / COLS, u1 = u0 + 1 / COLS;
    const v1 = 1 - Math.floor(idx / COLS) * (CH / canvas.height), v0 = v1 - CH / canvas.height;
    const hx = (dx * BL) / 2, hz = (dz * BL) / 2;
    for (const side of [1, -1]) {
      const base = bp.length / 3;
      // facing normal = perpendicular to the blade; text reads left-to-right from that side
      const nx = -dz * side, nz = dx * side;
      const lx = -hx * side, lz = -hz * side; // left end as seen from the front
      bp.push(x + lx, y, z + lz, x - lx, y, z - lz, x - lx, y + BH, z - lz, x + lx, y + BH, z + lz);
      for (let k = 0; k < 4; k++) bn.push(nx, 0, nz);
      buv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      bi.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  const pole = (x, y, z, h) => {
    const r = 0.045;
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]];
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4];
      const base = pp.length / 3;
      const nx = (a[0] + b[0]) / (2 * r), nz = (a[1] + b[1]) / (2 * r);
      pp.push(x + a[0], y, z + a[1], x + b[0], y, z + b[1], x + b[0], y + h, z + b[1], x + a[0], y + h, z + a[1]);
      for (let q = 0; q < 4; q++) pn.push(nx, 0, nz);
      pi.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  };
  for (const j of junctions) {
    pole(j.x, j.y - 0.2, j.z, 3.65);
    j.streets.forEach((s, k) => blade(j.x, j.y + 3.1 - k * 0.34, j.z, s.dx, s.dz, names.get(s.short)));
  }
  const group = new THREE.Group();
  group.name = 'street-signs';
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  bg.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  bg.setIndex(bi);
  const blades = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ map: tex }));
  blades.matrixAutoUpdate = false;
  group.add(blades);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  pg.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3));
  pg.setIndex(pi);
  const poles = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: '#7d8388', side: THREE.DoubleSide }));
  poles.matrixAutoUpdate = false;
  group.add(poles);
  group.userData.count = junctions.length;
  return group;
}
