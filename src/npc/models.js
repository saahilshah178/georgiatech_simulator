import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Procedural low-poly models for the campus crowd, in the chunky style of player/character.js.
//
// Crowd parts are drawn with ONE shared two-tone material: every vertex carries `aMix` (0 → the
// instance colour A, 1 → the per-instance colour B). That lets e.g. an arm be sleeve (shirt) + hand
// (skin) in a single InstancedMesh. Specials (Buzz, Burdell, squirrels, puff) use vertex colours.

// ── geometry helpers ──────────────────────────────────────────────────────────────────────────
function prep(geo, attr, value) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  if (attr === 'aMix') {
    g.setAttribute('aMix', new THREE.BufferAttribute(new Float32Array(n).fill(value), 1));
  } else {
    const c = new THREE.Color(value);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return g;
}
/** Part coloured with instance colour A (mix 0) or B (mix 1). */
const A = (geo) => prep(geo, 'aMix', 0);
const B = (geo) => prep(geo, 'aMix', 1);
/** Part with a fixed vertex colour. */
const C = (geo, hex) => prep(geo, 'color', hex);

const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
/** Cylinder from point a to point b. */
function tube(a, b, r, seg = 5) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  _q.setFromUnitVectors(_up, _d.normalize());
  g.applyQuaternion(_q);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

// ── person (crowd) ───────────────────────────────────────────────────────────────────────────
// Rig (metres, model faces +Z, feet at y=0), shared with rig.js:
export const RIG = {
  hipY: 0.92, // hips pivot above the feet when standing
  legX: 0.095, legY: -0.03, // thigh pivots relative to the hips
  knee: -0.43, // knee relative to the thigh pivot
  torsoY: 0.05, // torso pivot relative to the hips
  shoulderX: 0.235, shoulderY: 0.52, // shoulders relative to the torso pivot
  neckY: 0.62, // head pivot relative to the torso pivot
};

export function personGeometries() {
  const torso = mergeGeometries([
    A(new THREE.CapsuleGeometry(0.17, 0.26, 3, 8).scale(1.1, 1, 0.72).translate(0, 0.3, 0)),
    B(new THREE.CylinderGeometry(0.055, 0.06, 0.14, 6).translate(0, 0.62, 0)), // neck (skin)
  ]);
  const head = mergeGeometries([
    A(new THREE.IcosahedronGeometry(0.125, 1).scale(1, 1.12, 1.05).translate(0, 0.08, 0)),
    // hair cap tilted back so the face shows; eyes + brows share the hair colour
    B(new THREE.SphereGeometry(0.136, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.1, 1.1).rotateX(-0.35).translate(0, 0.105, -0.012)),
    B(new THREE.BoxGeometry(0.22, 0.14, 0.07).translate(0, 0.06, -0.1)), // hair at the back
    B(new THREE.BoxGeometry(0.03, 0.035, 0.02).translate(0.047, 0.09, 0.128)),
    B(new THREE.BoxGeometry(0.03, 0.035, 0.02).translate(-0.047, 0.09, 0.128)),
    B(new THREE.BoxGeometry(0.05, 0.012, 0.02).translate(0.047, 0.125, 0.126)),
    B(new THREE.BoxGeometry(0.05, 0.012, 0.02).translate(-0.047, 0.125, 0.126)),
    A(new THREE.BoxGeometry(0.03, 0.045, 0.035).translate(0, 0.05, 0.14)), // nose
  ]);
  // ball cap / RAT cap (A = cap colour, B = brim)
  const cap = mergeGeometries([
    A(new THREE.SphereGeometry(0.142, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.8, 1.06).translate(0, 0.115, 0)),
    B(new THREE.BoxGeometry(0.19, 0.018, 0.12).translate(0, 0.118, 0.17)),
  ]);
  const elbow = -0.3;
  const fore = (g) => g.translate(0, -0.13, 0).rotateX(elbow).translate(0, -0.29, 0);
  const arm = mergeGeometries([
    A(new THREE.CapsuleGeometry(0.058, 0.22, 2, 6).translate(0, -0.14, 0)),
    B(fore(new THREE.CapsuleGeometry(0.05, 0.19, 2, 6))),
    B(new THREE.IcosahedronGeometry(0.052, 0).translate(0, -0.27, 0).rotateX(elbow).translate(0, -0.29, 0)),
  ]);
  const thigh = mergeGeometries([
    A(new THREE.CapsuleGeometry(0.084, 0.3, 2, 6).translate(0, -0.2, 0)),
    A(new THREE.SphereGeometry(0.125, 8, 5).scale(1, 0.85, 0.8).translate(0, 0.05, 0)), // half the pelvis
  ]);
  const shin = mergeGeometries([
    A(new THREE.CapsuleGeometry(0.067, 0.3, 2, 6).translate(0, -0.2, 0)),
    B(new THREE.BoxGeometry(0.11, 0.08, 0.26).translate(0, -0.43, 0.06)),
  ]);
  const pack = mergeGeometries([
    A(new THREE.BoxGeometry(0.3, 0.38, 0.14).translate(0, 0.3, -0.17)),
    A(new THREE.BoxGeometry(0.24, 0.14, 0.05).translate(0, 0.2, -0.255)),
    B(new THREE.BoxGeometry(0.05, 0.36, 0.2).translate(0.12, 0.32, -0.06)), // straps
    B(new THREE.BoxGeometry(0.05, 0.36, 0.2).translate(-0.12, 0.32, -0.06)),
  ]);
  return { torso, head, cap, arm, thigh, shin, pack };
}

// ── vehicles (A = body colour, B = tyres / grips / saddle) ─────────────────────────────────────
export function scooterGeometry() {
  const wheel = (z) => B(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10).rotateZ(Math.PI / 2).translate(0, 0.1, z));
  return mergeGeometries([
    A(new THREE.BoxGeometry(0.16, 0.05, 0.68).translate(0, 0.11, -0.02)),
    wheel(0.38),
    wheel(-0.4),
    A(tube([0, 0.12, 0.36], [0, 1.08, 0.44], 0.024)),
    A(tube([0, 0.15, -0.36], [0, 0.12, -0.44], 0.03)),
    A(tube([-0.24, 1.08, 0.44], [0.24, 1.08, 0.44], 0.018)),
    B(tube([-0.25, 1.08, 0.44], [-0.17, 1.08, 0.44], 0.026)),
    B(tube([0.17, 1.08, 0.44], [0.25, 1.08, 0.44], 0.026)),
  ]);
}

export function bikeGeometry() {
  const wheel = (z) => B(new THREE.TorusGeometry(0.33, 0.035, 4, 14).rotateY(Math.PI / 2).translate(0, 0.34, z));
  const hub = (z) => B(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6).rotateZ(Math.PI / 2).translate(0, 0.34, z));
  const bb = [0, 0.32, -0.05], seat = [0, 0.88, -0.19], head = [0, 0.86, 0.4], rear = [0, 0.34, -0.52], front = [0, 0.34, 0.52];
  return mergeGeometries([
    wheel(0.52), wheel(-0.52), hub(0.52), hub(-0.52),
    A(tube(bb, seat, 0.026)),
    A(tube([0, 0.84, -0.17], head, 0.026)),
    A(tube(bb, head, 0.03)),
    A(tube(bb, rear, 0.02)),
    A(tube([0, 0.84, -0.17], rear, 0.018)),
    A(tube(head, front, 0.022)),
    A(tube(head, [0, 1.0, 0.36], 0.022)),
    B(tube([-0.25, 1.0, 0.38], [0.25, 1.0, 0.38], 0.02)),
    B(new THREE.BoxGeometry(0.13, 0.05, 0.25).translate(0, 0.92, -0.21)),
    B(new THREE.BoxGeometry(0.1, 0.03, 0.14).translate(0, 0.33, -0.05)), // crank
  ]);
}

export function boardGeometry() {
  const wheel = (x, z) => B(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 6).rotateZ(Math.PI / 2).translate(x, 0.035, z));
  return mergeGeometries([
    A(new THREE.BoxGeometry(0.21, 0.025, 0.66).translate(0, 0.095, 0)),
    A(new THREE.BoxGeometry(0.21, 0.025, 0.12).rotateX(-0.35).translate(0, 0.115, 0.38)),
    A(new THREE.BoxGeometry(0.21, 0.025, 0.12).rotateX(0.35).translate(0, 0.115, -0.38)),
    B(new THREE.BoxGeometry(0.16, 0.04, 0.05).translate(0, 0.065, 0.24)),
    B(new THREE.BoxGeometry(0.16, 0.04, 0.05).translate(0, 0.065, -0.24)),
    wheel(0.08, 0.24), wheel(-0.08, 0.24), wheel(0.08, -0.24), wheel(-0.08, -0.24),
  ]);
}

export function blobGeometry() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return g;
}

export function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,0.85)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/**
 * The shared two-tone crowd material: colour = mix(instanceColor, aColorB, aMix).
 * Every crowd InstancedMesh must have instanceColor set and an `aColorB` instanced attribute.
 */
export function createCrowdMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aColorB;\nattribute float aMix;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.xyz = mix(instanceColor.xyz, aColorB, aMix);\n#endif');
  };
  m.customProgramCacheKey = () => 'gt-crowd-2tone';
  return m;
}

// ── Buzz: an original stylised yellow-jacket mascot ───────────────────────────────────────────
// Separate parts so he can dance: body (torso + head + wings), two arms, two legs. Faces +Z.
const GOLD = '#eaaa00', BLACK = '#1b1b1f', WHITE = '#f6f6f2', NAVY = '#003057';
export function buzzGeometries() {
  const parts = [];
  // round striped body
  const body = new THREE.SphereGeometry(0.36, 12, 10).scale(1, 1.18, 0.95);
  parts.push(C(body.translate(0, 1.0, 0), GOLD));
  for (const y of [0.86, 1.1]) parts.push(C(new THREE.CylinderGeometry(0.352, 0.352, 0.09, 12).scale(1, 1, 0.95).translate(0, y, 0), BLACK));
  parts.push(C(new THREE.CylinderGeometry(0.3, 0.33, 0.1, 12).translate(0, 0.68, 0), BLACK)); // shorts band
  // jersey "letters" patch on the chest
  parts.push(C(new THREE.BoxGeometry(0.26, 0.12, 0.04).translate(0, 1.22, 0.33), WHITE));
  parts.push(C(new THREE.BoxGeometry(0.2, 0.06, 0.045).translate(0, 1.22, 0.335), NAVY));
  // big head with a wide grin, large eyes and antennae
  parts.push(C(new THREE.SphereGeometry(0.3, 12, 10).scale(1.05, 1, 1).translate(0, 1.66, 0.02), GOLD));
  parts.push(C(new THREE.SphereGeometry(0.31, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.32).scale(1.05, 1, 1).translate(0, 1.68, 0.02), BLACK)); // cap of the head
  for (const s of [-1, 1]) {
    parts.push(C(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.25, 0.6).translate(0.11 * s, 1.72, 0.26), WHITE));
    parts.push(C(new THREE.SphereGeometry(0.05, 6, 5).scale(1, 1.2, 0.6).translate(0.11 * s + 0.01 * s, 1.72, 0.31), BLACK));
    parts.push(C(new THREE.BoxGeometry(0.15, 0.03, 0.03).rotateZ(-0.35 * s).translate(0.12 * s, 1.85, 0.27), BLACK)); // brows
    parts.push(C(tube([0.08 * s, 1.92, 0.02], [0.2 * s, 2.18, 0.1], 0.018, 4), BLACK));
    parts.push(C(new THREE.SphereGeometry(0.045, 6, 5).translate(0.2 * s, 2.19, 0.1), GOLD));
    // translucent-looking wings (pale blue-white)
    parts.push(C(new THREE.SphereGeometry(0.28, 8, 6).scale(0.12, 1, 0.55).rotateZ(0.5 * s).translate(0.22 * s, 1.35, -0.34), '#dfe9f3'));
  }
  parts.push(C(new THREE.TorusGeometry(0.12, 0.025, 4, 10, Math.PI).rotateZ(Math.PI).translate(0, 1.56, 0.27), BLACK)); // grin
  parts.push(C(new THREE.ConeGeometry(0.07, 0.18, 6).rotateX(-2.2).translate(0, 0.72, -0.34), BLACK)); // stinger
  const arm = mergeGeometries([
    C(new THREE.CapsuleGeometry(0.075, 0.3, 2, 6).translate(0, -0.2, 0), GOLD),
    C(new THREE.CylinderGeometry(0.078, 0.078, 0.06, 6).translate(0, -0.3, 0), BLACK),
    C(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 1.1, 0.8).translate(0, -0.46, 0), WHITE), // glove
  ]);
  const leg = mergeGeometries([
    C(new THREE.CapsuleGeometry(0.08, 0.38, 2, 6).translate(0, -0.27, 0), BLACK),
    C(new THREE.BoxGeometry(0.17, 0.12, 0.32).translate(0, -0.55, 0.06), WHITE), // sneakers
    C(new THREE.BoxGeometry(0.175, 0.04, 0.33).translate(0, -0.6, 0.06), NAVY),
  ]);
  return { body: mergeGeometries(parts), arm, leg };
}

// ── George P. Burdell: trench coat, fedora, hands in pockets ──────────────────────────────────
export function burdellGeometry() {
  const coat = '#8a7a5a', hat = '#2b2622', skin = '#d9b08c';
  return mergeGeometries([
    C(new THREE.CylinderGeometry(0.21, 0.31, 1.02, 8).translate(0, 0.86, 0), coat), // coat skirt + body
    C(new THREE.CylinderGeometry(0.235, 0.21, 0.32, 8).translate(0, 1.43, 0), coat),
    C(new THREE.BoxGeometry(0.34, 0.05, 0.3).translate(0, 1.0, 0.03), '#4a3f2c'), // belt
    C(new THREE.BoxGeometry(0.16, 0.3, 0.06).rotateZ(0.4).translate(0.09, 1.48, 0.19), '#7a6a4c'), // lapels
    C(new THREE.BoxGeometry(0.16, 0.3, 0.06).rotateZ(-0.4).translate(-0.09, 1.48, 0.19), '#7a6a4c'),
    C(new THREE.CapsuleGeometry(0.07, 0.42, 2, 6).rotateZ(0.12).rotateX(-0.15).translate(0.27, 1.25, 0.03), coat), // arms
    C(new THREE.CapsuleGeometry(0.07, 0.42, 2, 6).rotateZ(-0.12).rotateX(-0.15).translate(-0.27, 1.25, 0.03), coat),
    C(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 6).translate(0.09, 0.18, 0), '#2a2a2e'), // trousers
    C(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 6).translate(-0.09, 0.18, 0), '#2a2a2e'),
    C(new THREE.BoxGeometry(0.11, 0.07, 0.25).translate(0.09, 0.035, 0.05), '#1a1410'),
    C(new THREE.BoxGeometry(0.11, 0.07, 0.25).translate(-0.09, 0.035, 0.05), '#1a1410'),
    C(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8).translate(0, 1.64, 0.01), '#d8d2c0'), // turned-up collar
    C(new THREE.IcosahedronGeometry(0.12, 1).scale(1, 1.12, 1.05).translate(0, 1.73, 0.02), skin),
    C(new THREE.BoxGeometry(0.2, 0.035, 0.05).translate(0, 1.7, 0.12), '#141414'), // dark glasses
    C(new THREE.CylinderGeometry(0.25, 0.25, 0.025, 12).translate(0, 1.83, 0.02), hat), // fedora brim
    C(new THREE.CylinderGeometry(0.13, 0.15, 0.15, 10).translate(0, 1.91, 0.02), hat),
    C(new THREE.CylinderGeometry(0.152, 0.152, 0.035, 10).translate(0, 1.86, 0.02), '#b3a369'), // gold hat band
  ]);
}

export function puffGeometry() {
  const parts = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const r = 0.25 + (i % 3) * 0.12;
    parts.push(C(new THREE.IcosahedronGeometry(0.28 + (i % 4) * 0.06, 0).translate(Math.cos(a) * r, 0.3 + (i * 0.13) % 1.7, Math.sin(a) * r), i % 2 ? '#e8e6e0' : '#cfccc4'));
  }
  return mergeGeometries(parts);
}

// ── squirrel (faces +Z) ───────────────────────────────────────────────────────────────────────
export function squirrelGeometry() {
  const fur = '#8a6a4a', belly = '#c9b49a';
  return mergeGeometries([
    C(new THREE.SphereGeometry(0.07, 7, 5).scale(0.8, 0.75, 1.3).translate(0, 0.08, 0), fur),
    C(new THREE.SphereGeometry(0.05, 6, 4).scale(0.7, 0.6, 1).translate(0, 0.07, 0.03), belly),
    C(new THREE.SphereGeometry(0.045, 6, 5).translate(0, 0.13, 0.09), fur),
    C(new THREE.ConeGeometry(0.015, 0.035, 4).translate(0.025, 0.18, 0.08), fur),
    C(new THREE.ConeGeometry(0.015, 0.035, 4).translate(-0.025, 0.18, 0.08), fur),
    C(new THREE.SphereGeometry(0.055, 6, 5).scale(0.8, 1.9, 0.8).rotateX(-0.5).translate(0, 0.16, -0.12), '#9a7a58'), // bushy tail
  ]);
}

// ── athletes' gear (npc/sports.js) ──────────────────────────────────────────────────────────

/** Football helmet over personGeometries().head (A = shell, B = face mask). */
export function helmetGeometry() {
  return mergeGeometries([
    A(new THREE.SphereGeometry(0.16, 10, 7).scale(1, 1.07, 1.1).translate(0, 0.095, -0.012)),
    A(new THREE.BoxGeometry(0.03, 0.03, 0.3).translate(0, 0.27, -0.01)),
    B(tube([-0.1, 0.035, 0.155], [0.1, 0.035, 0.155], 0.013, 4)),
    B(tube([-0.09, -0.01, 0.15], [0.09, -0.01, 0.15], 0.013, 4)),
    B(tube([0, 0.09, 0.16], [0, -0.04, 0.155], 0.013, 4)),
    B(tube([-0.1, 0.09, 0.14], [-0.09, -0.01, 0.15], 0.012, 4)),
    B(tube([0.1, 0.09, 0.14], [0.09, -0.01, 0.15], 0.012, 4)),
  ]);
}

// Gear held in the right hand, modelled in the arm's frame: the hand sits at the end of the forearm,
// which personGeometries() bends forward at the elbow.
const HAND = [0, -0.548, 0.08];
const inHand = (g) => g.rotateX(-0.3).translate(HAND[0], HAND[1], HAND[2]);

/** Tennis racket continuing the line of the forearm, face square to the swing. */
export function racketGeometry() {
  return inHand(mergeGeometries([
    C(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 5).translate(0, -0.08, 0), '#1c1c1c'),
    C(new THREE.TorusGeometry(0.13, 0.016, 4, 12).scale(0.9, 1.2, 1).translate(0, -0.37, 0), '#d8d8d8'),
    C(new THREE.CylinderGeometry(0.125, 0.125, 0.008, 12).rotateX(Math.PI / 2).scale(0.85, 1.16, 1).translate(0, -0.37, 0), '#f0f2ea'),
  ]));
}

/** Baseball bat standing out of the fist at right angles to the forearm. */
export function batGeometry() {
  const d = new THREE.Vector3(0, -0.3, 1).normalize();
  const g = new THREE.CylinderGeometry(0.038, 0.022, 0.84, 6);
  g.translate(0, 0.36, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, d));
  return inHand(C(g, '#c99a5e'));
}

/** Unit ball (radius 1), coloured per instance. */
export function ballGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute('uv');
  return g;
}
