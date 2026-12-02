import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The player's quadcopter: an original GT-coloured camera drone (navy hull, Tech-gold shell,
// white prop guards and skids, Buzz-gold motors, a gimbal camera under the nose).
// Three draw calls (four at night): the merged hull, the four rotors (instanced), the unlit nav
// lights and, after dark, their additive halos.
// Model space: origin at the skids' ground contact, nose toward +Z, metres.

const NAVY = '#003057';
const NAVY_DARK = '#0d2440';
const TECH_GOLD = '#B3A369';
const BUZZ_GOLD = '#EAAA00';
const WHITE = '#f4f3ee';
const GREY = '#2b2f36';
const BLACK = '#121418';

/** Arm tips / rotor centres (x, z). +X is the drone's left (port), -X its right (starboard). */
export const MOTORS = [
  [0.44, 0.36],
  [-0.44, 0.36],
  [0.44, -0.36],
  [-0.44, -0.36],
];
const ROTOR_Y = 0.36;
/** Pivot for banking: roughly the centre of mass. */
const PIVOT_Y = 0.26;
export const SCALE = 1.25;

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();

/** Collects coloured parts and merges them into one geometry. */
class Parts {
  constructor() {
    this.list = [];
  }

  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g.attributes.uv) g.deleteAttribute('uv');
    _e.set(r[0], r[1], r[2]);
    _q.setFromEuler(_e);
    if (typeof s === 'number') _s.set(s, s, s);
    else _s.set(s[0], s[1], s[2]);
    g.applyMatrix4(_m.compose(_p.set(p[0], p[1] - PIVOT_Y, p[2]), _q, _s));
    _c.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }

  /** Thin cylinder between two points. */
  rod(a, b, r, color, seg = 6) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length();
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1).toNonIndexed();
    _q.setFromUnitVectors(_up, _d.normalize());
    _e.setFromQuaternion(_q);
    return this.add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [_e.x, _e.y, _e.z]);
  }

  merge() {
    const g = mergeGeometries(this.list);
    for (const p of this.list) p.dispose();
    this.list.length = 0;
    g.computeBoundingSphere();
    return g;
  }
}

function hullGeometry() {
  const P = new Parts();
  // hull: navy body, gold canopy shell, white nose plate, battery pack on the back
  P.add(new THREE.BoxGeometry(0.34, 0.12, 0.56), NAVY, [0, 0.25, 0]);
  P.add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), TECH_GOLD, [0, 0.305, 0.02], [0, 0, 0], [0.19, 0.08, 0.3]);
  P.add(new THREE.BoxGeometry(0.3, 0.1, 0.04), WHITE, [0, 0.25, 0.285]);
  P.add(new THREE.BoxGeometry(0.2, 0.06, 0.2), WHITE, [0, 0.33, -0.19]);
  P.add(new THREE.BoxGeometry(0.21, 0.015, 0.12), BUZZ_GOLD, [0, 0.365, -0.19]);
  P.add(new THREE.BoxGeometry(0.36, 0.03, 0.5), NAVY_DARK, [0, 0.18, 0]);
  // arms, motors, prop guards
  for (const [x, z] of MOTORS) {
    P.rod([x * 0.25, 0.27, z * 0.3], [x, 0.29, z], 0.026, NAVY_DARK, 6);
    P.add(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), BUZZ_GOLD, [x, 0.31, z]);
    P.add(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), GREY, [x, 0.355, z]);
    P.add(new THREE.TorusGeometry(0.27, 0.014, 4, 22), WHITE, [x, ROTOR_Y, z], [Math.PI / 2, 0, 0]);
    // guard spokes back to the motor
    const a = Math.atan2(x, z);
    P.rod([x, 0.3, z], [x + Math.sin(a) * 0.27, ROTOR_Y, z + Math.cos(a) * 0.27], 0.01, WHITE, 4);
  }
  // landing skids
  for (const sx of [0.19, -0.19]) {
    P.rod([sx, 0.025, -0.3], [sx, 0.025, 0.3], 0.02, WHITE, 6);
    P.rod([sx * 0.7, 0.17, 0.14], [sx, 0.03, 0.18], 0.014, WHITE, 4);
    P.rod([sx * 0.7, 0.17, -0.14], [sx, 0.03, -0.18], 0.014, WHITE, 4);
  }
  // gimbal camera under the nose
  P.add(new THREE.BoxGeometry(0.1, 0.05, 0.05), GREY, [0, 0.15, 0.24]);
  P.add(new THREE.SphereGeometry(0.055, 10, 8), BLACK, [0, 0.11, 0.27]);
  P.add(new THREE.CylinderGeometry(0.03, 0.034, 0.04, 10), GREY, [0, 0.11, 0.32], [Math.PI / 2, 0, 0]);
  P.add(new THREE.CircleGeometry(0.024, 10), '#1c3b66', [0, 0.11, 0.341]);
  // antennas
  P.rod([0.12, 0.3, -0.27], [0.2, 0.44, -0.36], 0.007, WHITE, 4);
  P.rod([-0.12, 0.3, -0.27], [-0.2, 0.44, -0.36], 0.007, WHITE, 4);
  return P.merge();
}

function rotorGeometry() {
  const P = new Parts();
  // two-blade prop, slightly twisted, gold tips; the y offset undoes PIVOT_Y (rotors are placed by instance)
  P.add(new THREE.BoxGeometry(0.44, 0.008, 0.05), '#1d2733', [0, PIVOT_Y, 0], [0.18, 0, 0]);
  P.add(new THREE.BoxGeometry(0.06, 0.009, 0.05), BUZZ_GOLD, [0.2, PIVOT_Y, 0], [0.18, 0, 0]);
  P.add(new THREE.BoxGeometry(0.06, 0.009, 0.05), BUZZ_GOLD, [-0.2, PIVOT_Y, 0], [0.18, 0, 0]);
  P.add(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 8), GREY, [0, PIVOT_Y, 0]);
  return P.merge();
}

// port red, starboard green on the front motors, white on the rear ones (x, y, z, colour)
const NAV = [
  [0.5, 0.31, 0.38, '#ff3b3b'],
  [-0.5, 0.31, 0.38, '#3bff7a'],
  [0.5, 0.31, -0.38, '#ffffff'],
  [-0.5, 0.31, -0.38, '#ffffff'],
];

function lightGeometry() {
  const P = new Parts();
  for (const [x, y, z, c] of NAV) P.add(new THREE.SphereGeometry(0.034, 8, 6), c, [x, y, z]);
  // two gold "eyes" on the nose and an underglow strip
  P.add(new THREE.BoxGeometry(0.07, 0.025, 0.012), '#ffd35a', [0.08, 0.27, 0.307]);
  P.add(new THREE.BoxGeometry(0.07, 0.025, 0.012), '#ffd35a', [-0.08, 0.27, 0.307]);
  P.add(new THREE.BoxGeometry(0.2, 0.01, 0.34), BUZZ_GOLD, [0, 0.16, 0]);
  return P.merge();
}

/** Soft additive glow sprites on the nav lights and under the hull (night only). */
function haloPoints() {
  const pos = [];
  const col = [];
  const add = (x, y, z, c) => {
    pos.push(x, y - PIVOT_Y, z);
    _c.set(c);
    col.push(_c.r, _c.g, _c.b);
  };
  for (const [x, y, z, c] of NAV) add(x, y, z, c);
  add(0, 0.12, 0, BUZZ_GOLD);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // radial falloff drawn once into a small canvas
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ size: 0.55, map: new THREE.CanvasTexture(cv), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  return new THREE.Points(g, mat);
}

const _rm = new THREE.Matrix4();
const _rq = new THREE.Quaternion();
const _rp = new THREE.Vector3();
const _rs = new THREE.Vector3(1, 1, 1);
const _ry = new THREE.Euler();

export class DroneModel {
  constructor() {
    this.root = new THREE.Group(); // follows the player group (position + heading)
    this.root.name = 'drone';
    this.bank = new THREE.Group(); // pitch / roll / bob, pivot at the centre of mass
    this.bank.position.y = PIVOT_Y;
    this.root.add(this.bank);
    this.root.scale.setScalar(SCALE);

    this.hullMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.hull = new THREE.Mesh(hullGeometry(), this.hullMat);
    this.hull.castShadow = true;
    this.bank.add(this.hull);

    this.rotors = new THREE.InstancedMesh(rotorGeometry(), this.hullMat, MOTORS.length);
    this.rotors.castShadow = true;
    this.rotors.frustumCulled = false; // instance bounds are the hub only
    this.bank.add(this.rotors);
    this.spin = 0;

    this.lightMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.lights = new THREE.Mesh(lightGeometry(), this.lightMat);
    this.bank.add(this.lights);
    this.halo = haloPoints();
    this.haloMat = this.halo.material;
    this.halo.visible = false;
    this.bank.add(this.halo);
    this.setRotors(0);
  }

  /** Turn the rotors to `angle` (radians) by writing the four instance matrices. */
  setRotors(angle) {
    this.spin = angle;
    for (let i = 0; i < MOTORS.length; i++) {
      // diagonal pairs counter-rotate, like a real quad
      const dir = i === 0 || i === 3 ? 1 : -1;
      _ry.set(0, angle * dir + i * 0.7, 0);
      _rq.setFromEuler(_ry);
      _rp.set(MOTORS[i][0], ROTOR_Y - PIVOT_Y, MOTORS[i][1]);
      _rm.compose(_rp, _rq, _rs);
      this.rotors.setMatrixAt(i, _rm);
    }
    this.rotors.instanceMatrix.needsUpdate = true;
  }

  /** Nav lights: dim by day, bright (and blooming, if post-processing is on) at night. */
  setNight(night, blink) {
    this.lightMat.color.setScalar(0.75 + night * 1.6 + (blink ? 0.8 : 0));
    this.halo.visible = night > 0.1;
    this.haloMat.opacity = night * (blink ? 1 : 0.7);
  }
}
