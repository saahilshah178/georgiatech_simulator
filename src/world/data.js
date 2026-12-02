// Loads and decodes the baked map data (see tools/build_campus.py).
// All coordinates are converted to metres: +x east, +z south, +y up.

function toMetres(flat) {
  const out = new Float32Array(flat.length);
  for (let i = 0; i < flat.length; i++) out[i] = flat[i] / 10;
  return out;
}

function ringInfo(ring) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  let a = 0, cx = 0, cz = 0;
  const n = ring.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const x0 = ring[j], z0 = ring[j + 1], x1 = ring[i], z1 = ring[i + 1];
    const f = x0 * z1 - x1 * z0;
    a += f;
    cx += (x0 + x1) * f;
    cz += (z0 + z1) * f;
    if (x1 < minX) minX = x1;
    if (x1 > maxX) maxX = x1;
    if (z1 < minZ) minZ = z1;
    if (z1 > maxZ) maxZ = z1;
  }
  a /= 2;
  if (Math.abs(a) > 1e-6) {
    cx /= 6 * a;
    cz /= 6 * a;
  } else {
    cx = (minX + maxX) / 2;
    cz = (minZ + maxZ) / 2;
  }
  return { minX, minZ, maxX, maxZ, area: Math.abs(a), cx, cz };
}

export async function loadCampusData(onProgress = () => {}) {
  const base = import.meta.env.BASE_URL || '/';
  // the map files are cached for a long time; their content hash in the URL makes a new map a new file
  const v = typeof __DATA_VERSION__ === 'string' ? `?v=${__DATA_VERSION__}` : '';
  onProgress(0.05, 'Downloading campus map');
  const [json, terrainBuf] = await Promise.all([
    fetch(`${base}data/campus.json${v}`).then((r) => {
      if (!r.ok) throw new Error(`campus.json ${r.status}`);
      return r.json();
    }),
    fetch(`${base}data/terrain.bin${v}`).then((r) => {
      if (!r.ok) throw new Error(`terrain.bin ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  onProgress(0.3, 'Decoding');

  const meta = json.meta;
  const [minX, minZ, maxX, maxZ] = meta.bounds;
  const data = {
    meta,
    bounds: { minX, minZ, maxX, maxZ },
    heights: new Int16Array(terrainBuf),
    buildings: [],
    roads: [],
    paths: [],
    areas: [],
    lines: [],
    trees: toMetres(json.trees),
    signals: json.signals.map((s) => ({ x: s.x / 10, z: s.z / 10, ni: s.ni })),
    crossings: json.crossings.map((s) => ({ x: s.x / 10, z: s.z / 10, ni: s.ni, signal: !!s.sig, marked: !!s.mk })),
    stops: json.stops.map((s) => ({ x: s.x / 10, z: s.z / 10, ni: s.ni })),
    busStops: json.busStops.map((s) => ({ x: s.x / 10, z: s.z / 10, name: s.n })),
    props: json.props.map((s) => ({ kind: s.k, x: s.x / 10, z: s.z / 10 })),
    pois: json.pois.map((s) => ({ name: s.n, kind: s.k, x: s.x / 10, z: s.z / 10, amenity: s.a, cuisine: s.cu })),
    // storefront signs: (x, z) on the facade, yaw faces out of the wall; `free` = sign on its own post
    shops: (json.shops || []).map((s) => ({
      name: s.n, kind: s.k, x: s.x / 10, z: s.z / 10, yaw: s.h, wallHeight: s.wh || 0, wallRoom: s.ww || 0, free: !!s.f, cuisine: s.cu || null,
    })),
  };

  for (let i = 0; i < json.buildings.length; i++) {
    const b = json.buildings[i];
    // OSM "height" includes a tagged roof: walls stop at the eaves
    const pointed = b.rs === 'pyramidal' || b.rs === 'cone' || b.rs === 'dome' || b.rs === 'onion';
    const eaves = pointed && b.rh && b.rh < b.h - 2 ? b.h - b.rh : b.h;
    data.buildings.push(makeBuilding({
      index: i,
      id: b.id,
      name: b.n || null,
      kind: b.k,
      height: b.h,
      eaves,
      minHeight: b.mh || 0,
      levels: b.lv || 0,
      roofShape: b.rs || 'flat',
      roofHeight: b.rh || 0,
      colour: b.c || null,
      roofColour: b.rc || null, // sampled from aerial imagery where available
      wallMaterial: b.wm || null, // brick | tan | concrete | glass | metal | stone | siding
      hidden: !!b.hid, // outline replaced by building:part pieces — not rendered or collided
      ring: toMetres(b.p),
      holes: (b.holes || []).map(toMetres),
      ground: b.g,
    }));
  }

  const way = (w) => ({
    kind: w.k,
    sub: w.s || '',
    name: w.n || null,
    width: w.w,
    lanes: w.l || 1,
    oneway: !!w.o,
    bridge: !!w.br,
    bridgeY: w.by || null, // [y at first point, y at last point] for bridge pieces
    maxspeed: w.ms || 0,
    passage: !!w.bp,
    markings: w.cm || '',
    pts: toMetres(w.p),
    ni: w.ni,
  });
  data.roads = json.roads.map(way);
  data.paths = json.paths.map(way);
  data.areas = json.areas.map((a) => ({ kind: a.k, name: a.n || null, sport: a.sp || null, surface: a.sf || null, ring: toMetres(a.p) }));
  data.lines = json.lines.map((l) => ({ kind: l.k, height: l.h || 0, bridge: !!l.br, pts: toMetres(l.p) }));
  return data;
}

/**
 * One building record. `ground` is [lowest, average, highest] terrain height under the footprint;
 * `eaves` the wall height above the average ground (defaults to `height`).
 */
export function makeBuilding({ ring, holes = [], ground, height, eaves = height, minHeight = 0, ...rest }) {
  const info = ringInfo(ring);
  const [gMin, gAvg, gMax] = ground;
  return {
    name: null,
    kind: 'yes',
    levels: 0,
    roofShape: 'flat',
    roofHeight: 0,
    colour: null,
    roofColour: null,
    wallMaterial: null,
    hidden: false,
    ...rest,
    height,
    minHeight,
    ring,
    holes,
    x: info.cx,
    z: info.cz,
    area: info.area,
    minX: info.minX, minZ: info.minZ, maxX: info.maxX, maxZ: info.maxZ,
    radius: 0.5 * Math.hypot(info.maxX - info.minX, info.maxZ - info.minZ),
    groundMin: gMin,
    groundMax: gMax,
    ground: gAvg, // the floor line: storeys and windows are measured up from here
    base: gMin, // y of the lowest ground under the footprint
    bottom: minHeight ? gAvg + minHeight : -Infinity, // y of the underside (floating parts / canopies)
    top: gAvg + eaves, // y of the roof (eaves)
  };
}
