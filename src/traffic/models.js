// Procedural low-poly vehicle + traffic-signal geometry. Every model is one merged BufferGeometry with
// vertex colours (paint = white so InstancedMesh.instanceColor tints it). Models face +Z, origin at the
// ground contact point.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PAINT = [1, 1, 1];
const GLASS = [0.1, 0.12, 0.15];
const TRIM = [0.13, 0.13, 0.14];
const TYRE = [0.05, 0.05, 0.05];
const HEAD = [0.95, 0.93, 0.85];
const TAIL = [0.55, 0.05, 0.05];
const NAVY = [0.0, 0.19, 0.34];
const GOLD = [0.92, 0.67, 0.0];
const TECHGOLD = [0.7, 0.64, 0.41];
const WHITE = [0.94, 0.94, 0.92];

function colourise(geo, c) {
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Box centred at (x,y,z). `taper` shrinks the top face: [x factor, z factor, z shift]. */
function box(w, h, d, x, y, z, c, taper = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) {
        p.setX(i, p.getX(i) * taper[0]);
        p.setZ(i, p.getZ(i) * taper[1] + (taper[2] || 0));
      }
    }
    g.computeVertexNormals();
  }
  g.translate(x, y, z);
  return colourise(g, c);
}

function wheel(x, z, r, w) {
  const g = new THREE.CylinderGeometry(r, r, w, 10);
  g.rotateZ(Math.PI / 2);
  g.translate(x, r, z);
  return colourise(g, TYRE);
}

function wheels(hw, zf, zr, r = 0.33, w = 0.24) {
  const x = hw - w / 2 + 0.02;
  return [wheel(x, zf, r, w), wheel(-x, zf, r, w), wheel(x, zr, r, w), wheel(-x, zr, r, w)];
}

function lights(hw, hz, y, inset = 0.25) {
  const x = hw - inset;
  return [
    box(0.32, 0.12, 0.06, x, y, hz, HEAD), box(0.32, 0.12, 0.06, -x, y, hz, HEAD),
    box(0.3, 0.14, 0.06, x, y + 0.04, -hz, TAIL), box(0.3, 0.14, 0.06, -x, y + 0.04, -hz, TAIL),
  ];
}

function merge(parts) {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}

/**
 * Vehicle types. hw/hz = half width/length, h = height, lampY = lamp height (for the lamp overlay).
 * `colors` = paint palette (null → fixed livery, white instance colour).
 */
export const TYPES = [
  {
    name: 'sedan', hw: 0.9, hz: 2.3, h: 1.45, lampY: 0.72,
    colors: ['#c9ccd1', '#2b2d31', '#8b0f14', '#f2f2ee', '#23395b', '#6d737a', '#1d4d33', '#b3a369', '#3a6ea5', '#a35d1b'],
    build() {
      const hw = 0.9, hz = 2.3;
      return merge([
        box(1.8, 0.62, 4.5, 0, 0.62, 0, PAINT),
        box(1.62, 0.52, 2.3, 0, 1.18, -0.2, GLASS, [0.84, 0.78, -0.05]),
        box(1.34, 0.05, 1.72, 0, 1.45, -0.25, PAINT),
        box(1.84, 0.18, 0.14, 0, 0.42, hz - 0.02, TRIM), box(1.84, 0.18, 0.14, 0, 0.42, -hz + 0.02, TRIM),
        ...lights(hw, hz, 0.74),
        ...wheels(hw, 1.42, -1.38),
      ]);
    },
  },
  {
    name: 'suv', hw: 0.97, hz: 2.4, h: 1.8, lampY: 0.88,
    colors: ['#1f2124', '#e9e9e6', '#5b6068', '#0f2f4f', '#7a1418', '#4b5a3c', '#b3a369', '#9aa0a6'],
    build() {
      const hw = 0.97, hz = 2.4;
      return merge([
        box(1.94, 0.82, 4.8, 0, 0.8, 0, PAINT),
        box(1.82, 0.62, 3.3, 0, 1.52, -0.35, GLASS, [0.93, 0.92, -0.05]),
        box(1.68, 0.06, 3.0, 0, 1.84, -0.42, PAINT),
        box(1.98, 0.22, 0.14, 0, 0.5, hz - 0.02, TRIM), box(1.98, 0.22, 0.14, 0, 0.5, -hz + 0.02, TRIM),
        ...lights(hw, hz, 0.92),
        ...wheels(hw, 1.5, -1.5, 0.38, 0.28),
      ]);
    },
  },
  {
    name: 'pickup', hw: 1.0, hz: 2.75, h: 1.88, lampY: 0.9,
    colors: ['#e9e9e6', '#8b0f14', '#1f2124', '#2c4a6e', '#5e6166', '#3c4f3a', '#c48a2c'],
    build() {
      const hw = 1.0, hz = 2.75;
      return merge([
        box(2.0, 0.78, 5.5, 0, 0.82, 0, PAINT),
        box(1.86, 0.7, 1.75, 0, 1.56, 0.55, GLASS, [0.92, 0.82, -0.05]),
        box(1.7, 0.06, 1.4, 0, 1.92, 0.5, PAINT),
        box(1.9, 0.08, 2.4, 0, 1.25, -1.45, [0.08, 0.08, 0.09]), // bed liner
        box(0.1, 0.32, 2.5, 0.95, 1.37, -1.45, PAINT), box(0.1, 0.32, 2.5, -0.95, 1.37, -1.45, PAINT),
        box(2.0, 0.32, 0.1, 0, 1.37, -hz + 0.05, PAINT),
        box(2.04, 0.22, 0.16, 0, 0.5, hz - 0.02, TRIM), box(2.04, 0.22, 0.16, 0, 0.5, -hz + 0.02, TRIM),
        ...lights(hw, hz, 0.95),
        ...wheels(hw, 1.85, -1.75, 0.4, 0.3),
      ]);
    },
  },
  {
    name: 'van', hw: 1.0, hz: 2.6, h: 2.15, lampY: 0.85,
    colors: ['#f4f4f0', '#e9e9e6', '#c9ccd1', '#23395b', '#2b2d31', '#f2c230'],
    build() {
      const hw = 1.0, hz = 2.6;
      return merge([
        box(2.0, 1.6, 4.2, 0, 1.15, -0.5, PAINT),
        box(2.0, 0.8, 1.0, 0, 0.75, 2.1, PAINT),
        box(1.9, 0.75, 0.9, 0, 1.5, 1.75, GLASS, [0.95, 0.55, -0.2]),
        box(2.02, 0.35, 2.6, 0, 1.55, -0.2, GLASS),
        box(2.04, 0.22, 0.16, 0, 0.48, hz - 0.02, TRIM), box(2.04, 0.22, 0.16, 0, 0.48, -hz + 0.02, TRIM),
        ...lights(hw, hz, 0.88),
        ...wheels(hw, 1.7, -1.6, 0.36, 0.26),
      ]);
    },
  },
  {
    name: 'bus', hw: 1.3, hz: 6.0, h: 3.2, lampY: 0.8, colors: null,
    build() {
      const hw = 1.3, hz = 6.0;
      return merge([
        box(2.6, 0.9, 12, 0, 0.85, 0, NAVY), // skirt
        box(2.6, 1.2, 12, 0, 1.9, 0, WHITE),
        box(2.62, 0.95, 11.2, 0, 2.05, -0.2, GLASS), // side windows band
        box(2.64, 0.16, 12.02, 0, 1.38, 0, GOLD), // Buzz-gold stripe
        box(2.6, 0.5, 12, 0, 2.95, 0, WHITE),
        box(2.4, 0.1, 9, 0, 3.24, -0.5, TECHGOLD), // roof pods
        box(2.4, 1.3, 0.08, 0, 1.95, hz + 0.01, GLASS), // windscreen
        box(1.6, 0.3, 0.08, 0, 2.85, hz + 0.02, [0.95, 0.6, 0.05]), // destination sign
        box(2.62, 0.2, 0.2, 0, 0.45, hz, NAVY), box(2.62, 0.2, 0.2, 0, 0.45, -hz, NAVY),
        ...lights(hw, hz, 0.85, 0.3),
        ...wheels(hw, 4.0, -3.4, 0.5, 0.32),
      ]);
    },
  },
  {
    name: 'police', hw: 0.92, hz: 2.45, h: 1.5, lampY: 0.74, colors: null,
    build() {
      const hw = 0.92, hz = 2.45;
      return merge([
        box(1.84, 0.62, 4.9, 0, 0.62, 0, WHITE),
        box(1.86, 0.36, 2.0, 0, 0.7, 0.05, NAVY), // navy door panels
        box(1.87, 0.08, 4.4, 0, 0.98, 0, GOLD), // gold stripe
        box(1.66, 0.52, 2.4, 0, 1.18, -0.2, GLASS, [0.84, 0.78, -0.05]),
        box(1.38, 0.05, 1.8, 0, 1.45, -0.25, WHITE),
        box(1.2, 0.08, 0.36, 0, 1.51, -0.1, TRIM), // light bar base
        box(1.9, 0.26, 0.2, 0, 0.45, hz, TRIM), box(1.88, 0.18, 0.14, 0, 0.42, -hz + 0.02, TRIM), // push bar
        ...lights(hw, hz, 0.74),
        ...wheels(hw, 1.5, -1.45),
      ]);
    },
  },
];

export const T_BUS = 4;
export const T_POLICE = 5;

const _geoCache = [];
/** Shared geometry of vehicle type t (built once). */
export function typeGeometry(t) {
  return _geoCache[t] || (_geoCache[t] = TYPES[t].build());
}

/**
 * A stand-alone drivable copy of vehicle type t painted `colour` (origin at ground centre, facing +Z,
 * wheels included; cruisers get their light bar). Used when the player takes a car.
 */
export function buildVehicleMesh(t, colour) {
  const geo = typeGeometry(t).clone();
  const col = geo.attributes.color;
  const paint = new THREE.Color(colour);
  for (let i = 0; i < col.count; i++) {
    if (col.getX(i) === 1 && col.getY(i) === 1 && col.getZ(i) === 1) col.setXYZ(i, paint.r, paint.g, paint.b);
  }
  const group = new THREE.Group();
  const body = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  body.castShadow = true;
  group.add(body);
  if (t === T_POLICE) group.add(new THREE.Mesh(lightbarGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  return group;
}

/** GTPD officer on foot (navy uniform, cap), legs separate. Origin at the feet, facing +Z. */
export function officerGeometry() {
  const SHIRT = [0.02, 0.12, 0.24];
  const SKIN = [0.62, 0.44, 0.32];
  return merge([
    box(0.46, 0.62, 0.26, 0, 1.22, 0, SHIRT),
    box(0.48, 0.08, 0.28, 0, 0.94, 0, TRIM), // duty belt
    box(0.12, 0.08, 0.03, 0.12, 1.38, 0.14, GOLD), // badge
    box(0.13, 0.56, 0.14, 0.31, 1.2, 0, SHIRT), box(0.13, 0.56, 0.14, -0.31, 1.2, 0, SHIRT), // arms
    box(0.22, 0.24, 0.22, 0, 1.66, 0, SKIN),
    box(0.26, 0.08, 0.3, 0, 1.8, 0.03, NAVY), // cap
    box(0.2, 0.03, 0.12, 0, 1.77, 0.19, TRIM), // peak
  ]);
}

/** One officer leg hanging from the hip pivot (y = 0 at the hip, foot at -0.9). */
export function officerLegGeometry() {
  return merge([box(0.17, 0.86, 0.18, 0, -0.43, 0, [0.02, 0.1, 0.2]), box(0.18, 0.08, 0.28, 0, -0.86, 0.05, TYRE)]);
}

/** Lamp overlay geometry in a unit vehicle frame (scaled per instance by hw, lampY, hz). */
export function lampGeometry(front) {
  const z = front ? 1.012 : -1.012;
  const parts = [box(0.36, 0.2, 0.04, 0.7, 1, z, PAINT), box(0.36, 0.2, 0.04, -0.7, 1, z, PAINT)];
  return merge(parts);
}

/** Police light bar (left half red, right half blue), positioned for the police model. */
export function lightbarGeometry() {
  return merge([box(0.5, 0.12, 0.3, 0.27, 1.6, -0.1, [1, 0, 0]), box(0.5, 0.12, 0.3, -0.27, 1.6, -0.1, [0, 0.25, 1])]);
}

/**
 * Signal pole + mast arm + head housing. The arm runs along -x; vertices flagged with aSlide = 1 are
 * pushed further along -x by the per-instance arm length (see signalMaterial).
 */
export function signalStructureGeometry() {
  const POLE = [0.32, 0.31, 0.27];
  const HOUSING = [0.12, 0.12, 0.1];
  const parts = [];
  const slide = [];
  const add = (g, s) => {
    parts.push(g);
    slide.push(s, g.attributes.position.count);
  };
  const pole = new THREE.CylinderGeometry(0.13, 0.16, 6.0, 8);
  pole.translate(0, 3.0, 0);
  add(colourise(pole, POLE), 0);
  // arm: unit length from x=0 to x=-1 (far end slides)
  const arm = box(1, 0.14, 0.14, -0.5, 5.75, 0, POLE);
  const ap = arm.attributes.position;
  const armSlide = new Float32Array(ap.count);
  for (let i = 0; i < ap.count; i++) armSlide[i] = ap.getX(i) < -0.5 ? 1 : 0;
  parts.push(arm);
  slide.push(armSlide, 0);
  add(box(0.46, 1.2, 0.3, -0.78, 5.08, 0, HOUSING), 1);
  add(box(0.66, 1.4, 0.04, -0.78, 5.08, -0.17, [0.75, 0.68, 0.2]), 1); // yellow backplate
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const aSlide = new Float32Array(total);
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    const s = slide[i * 2];
    const n = parts[i].attributes.position.count;
    if (s instanceof Float32Array) aSlide.set(s, off);
    else aSlide.fill(s, off, off + n);
    off += n;
  }
  const g = merge(parts);
  g.setAttribute('aSlide', new THREE.BufferAttribute(aSlide, 1));
  return g;
}

/** Lambert material whose arm vertices slide by the per-instance `aArm` attribute (arm length - 1). */
export function signalMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSlide;\nattribute float aArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x -= aSlide * aArm;');
  };
  m.customProgramCacheKey = () => 'gt-signal-arm';
  return m;
}

/** One signal lamp lens (faces +z). */
export function signalLampGeometry() {
  const g = new THREE.CylinderGeometry(0.145, 0.145, 0.05, 10);
  g.rotateX(Math.PI / 2);
  g.deleteAttribute('uv');
  return g;
}
