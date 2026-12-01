import * as THREE from 'three';
import { PartBuilder, VCOL, glowTexture } from './mesh.js';

// Procedural low-poly vehicle models. All face +Z with the origin on the ground between the wheels.
// Each rigid piece is one merged, vertex-coloured mesh (see mesh.js), so a vehicle costs a handful
// of draw calls. Every builder returns { root, wheels:[{mesh, r}], steer, ... } for the modes to animate.

const NAVY = '#003057';
const BUZZ = '#EAAA00';
const BLACK = '#1c1c1e';
const TYRE = '#202022';
const GREY = '#8d939a';
const CHROME = '#d5d9de';
const WHITE = '#f4f2ea';
const WRECK_GOLD = '#c9a23f';

const TAU = Math.PI * 2;

/** A wheel with its axle along x: tyre, optional white wall, rim, spokes and hub. */
function wheelGeometry({ r, tyre, rimCol, spokes, spokeCol, hubCol, whitewall = false, solidHub = 0 }) {
  const b = new PartBuilder();
  const tor = (radius, tube, color, x = 0) =>
    b.add(new THREE.TorusGeometry(radius, tube, 6, 22), color, { p: [x, 0, 0], r: [0, Math.PI / 2, 0] });
  tor(r - tyre, tyre, TYRE);
  if (whitewall) {
    tor(r - tyre * 1.55, tyre * 0.5, WHITE, tyre * 0.62);
    tor(r - tyre * 1.55, tyre * 0.5, WHITE, -tyre * 0.62);
  }
  const rimR = r - tyre * 2;
  tor(rimR, Math.max(0.008, tyre * 0.35), rimCol);
  if (solidHub > 0) {
    b.add(new THREE.CylinderGeometry(rimR, rimR, solidHub, 14), rimCol, { r: [0, 0, Math.PI / 2] });
  }
  const hubR = Math.max(0.025, r * 0.16);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU;
    const side = i % 2 ? 1 : -1;
    b.tube([side * hubR * 0.4, Math.sin(a) * hubR, Math.cos(a) * hubR], [0, Math.sin(a + 0.25) * rimR, Math.cos(a + 0.25) * rimR], Math.max(0.004, r * 0.02), spokeCol, 4);
  }
  b.add(new THREE.CylinderGeometry(hubR, hubR, hubR * 2.2, 10), hubCol, { r: [0, 0, Math.PI / 2] });
  return b.geometry();
}

function wheelMesh(geo, x, y, z) {
  const m = new THREE.Mesh(geo, VCOL);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ── E-scooter ────────────────────────────────────────────────────────────────────────────
export function buildScooter() {
  const R = 0.105;
  const root = new THREE.Group();
  root.name = 'scooter';

  const f = new PartBuilder();
  f.box(-0.085, 0.085, -0.36, 0.085, 0.14, 0.27, NAVY); // deck
  f.box(-0.074, 0.14, -0.33, 0.074, 0.148, 0.24, BLACK); // grip tape
  f.box(-0.088, 0.095, -0.37, 0.088, 0.125, 0.28, BUZZ); // gold side stripe
  f.box(-0.035, 0.09, 0.26, 0.035, 0.16, 0.37, NAVY); // neck up to the head tube
  f.box(-0.048, 0.2, -0.56, 0.048, 0.222, -0.34, NAVY); // rear mudguard
  f.box(-0.03, 0.17, -0.565, 0.03, 0.2, -0.545, '#d23030'); // tail light
  f.tube([0.04, R, -0.43], [0.04, 0.12, -0.33], 0.012, GREY, 5);
  f.tube([-0.04, R, -0.43], [-0.04, 0.12, -0.33], 0.012, GREY, 5);
  const frame = f.mesh();
  root.add(frame);

  const wheelGeo = wheelGeometry({ r: R, tyre: 0.026, rimCol: BUZZ, spokes: 0, spokeCol: BUZZ, hubCol: GREY, solidHub: 0.03 });
  const rear = wheelMesh(wheelGeo, 0, R, -0.43);
  root.add(rear);

  // steering assembly pivots about the head tube
  const steer = new THREE.Group();
  steer.position.set(0, 0, 0.4);
  root.add(steer);
  const s = new PartBuilder();
  s.tube([0, 0.15, 0.0], [0, 1.12, -0.08], 0.024, NAVY, 8); // stem
  s.tube([0, 0.42, -0.025], [0, 0.86, -0.06], 0.036, BUZZ, 8); // battery sleeve
  s.tube([0.032, R, 0.03], [0.026, 0.2, 0.0], 0.012, GREY, 5); // fork
  s.tube([-0.032, R, 0.03], [-0.026, 0.2, 0.0], 0.012, GREY, 5);
  s.box(-0.045, 0.2, -0.05, 0.045, 0.22, 0.12, NAVY); // front mudguard
  s.tube([-0.26, 1.12, -0.08], [0.26, 1.12, -0.08], 0.013, BLACK, 6); // handlebar
  s.tube([0.19, 1.12, -0.08], [0.27, 1.12, -0.08], 0.021, '#333', 6); // grips
  s.tube([-0.19, 1.12, -0.08], [-0.27, 1.12, -0.08], 0.021, '#333', 6);
  s.box(-0.045, 1.12, -0.12, 0.045, 1.155, -0.05, BLACK); // display
  s.box(-0.035, 1.125, -0.115, 0.035, 1.157, -0.06, '#58c8f0');
  s.box(-0.03, 0.8, 0.0, 0.03, 0.84, 0.03, '#fff3c4'); // headlight
  steer.add(s.mesh());
  const front = wheelMesh(wheelGeo, 0, R, 0.03);
  steer.add(front);

  return {
    root,
    wheels: [{ mesh: rear, r: R }, { mesh: front, r: R }],
    steer,
    steerScale: 1,
    rider: { x: 0, y: 0.148, z: -0.06 },
  };
}

// ── Bicycle ───────────────────────────────────────────────────────────────────────────────
export function buildBike() {
  const R = 0.34;
  const FRAME = '#c9a43a';
  const root = new THREE.Group();
  root.name = 'bike';

  const BB = [0, 0.3, 0];
  const RA = [0, R, -0.42];
  const ST = [0, 0.8, -0.14];
  const HT = [0, 0.86, 0.47];
  const HB = [0, 0.7, 0.52];
  const f = new PartBuilder();
  f.tube(BB, ST, 0.019, FRAME, 7); // seat tube
  f.tube(ST, HT, 0.018, FRAME, 7); // top tube
  f.tube(BB, HB, 0.022, FRAME, 7); // down tube
  f.tube(HB, HT, 0.025, NAVY, 7); // head tube
  for (const x of [0.055, -0.055]) {
    f.tube([x * 0.5, BB[1], BB[2]], [x, RA[1], RA[2]], 0.011, FRAME, 5); // chain stays
    f.tube([x * 0.4, ST[1] - 0.02, ST[2]], [x, RA[1], RA[2]], 0.01, FRAME, 5); // seat stays
  }
  f.tube(ST, [0, 0.9, -0.17], 0.013, GREY, 6); // seat post
  f.add(new THREE.BoxGeometry(0.13, 0.05, 0.26), BLACK, { p: [0, 0.925, -0.19] }); // saddle
  f.add(new THREE.BoxGeometry(0.06, 0.035, 0.08), BLACK, { p: [0, 0.915, -0.03] }); // saddle nose
  f.add(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 18), GREY, { p: [-0.05, BB[1], 0], r: [0, 0, Math.PI / 2] }); // chainring
  f.tube([-0.05, BB[1] + 0.1, 0], [-0.05, RA[1] + 0.04, RA[2]], 0.005, '#444', 3); // chain
  f.tube([-0.05, BB[1] - 0.1, 0], [-0.05, RA[1] - 0.04, RA[2]], 0.005, '#444', 3);
  f.box(-0.05, 0.5, -0.62, 0.05, 0.52, -0.2, NAVY); // rear rack / mudguard
  f.tube([0.05, 0.5, -0.3], [0.05, RA[1], RA[2]], 0.007, GREY, 4);
  f.tube([-0.05, 0.5, -0.3], [-0.05, RA[1], RA[2]], 0.007, GREY, 4);
  f.box(-0.025, 0.46, -0.64, 0.025, 0.49, -0.62, '#d23030'); // rear reflector
  root.add(f.mesh());

  const wheelGeo = wheelGeometry({ r: R, tyre: 0.022, rimCol: CHROME, spokes: 12, spokeCol: '#b9bec4', hubCol: GREY });
  const rear = wheelMesh(wheelGeo, 0, R, RA[2]);
  root.add(rear);

  const steer = new THREE.Group();
  steer.position.set(0, 0, 0.53);
  root.add(steer);
  const s = new PartBuilder();
  for (const x of [0.045, -0.045]) s.tube([x * 0.6, 0.69, -0.01], [x, R, 0.09], 0.012, NAVY, 5); // fork
  s.tube([0, 0.86, -0.06], [0, 0.97, -0.03], 0.014, GREY, 6); // stem riser
  s.tube([0, 0.97, -0.03], [0, 0.97, 0.03], 0.014, GREY, 6);
  s.tube([-0.25, 0.97, 0.03], [0.25, 0.97, 0.03], 0.012, BLACK, 6); // bar
  s.tube([0.18, 0.97, 0.03], [0.26, 0.97, 0.03], 0.018, '#3a2a1e', 6);
  s.tube([-0.18, 0.97, 0.03], [-0.26, 0.97, 0.03], 0.018, '#3a2a1e', 6);
  s.add(new THREE.SphereGeometry(0.025, 8, 6), '#ffd23a', { p: [0.13, 0.99, 0.03] }); // the bell
  s.box(-0.04, 0.8, 0.0, 0.04, 0.84, 0.05, '#fff3c4'); // lamp
  s.box(-0.045, R + 0.33, -0.02, 0.045, R + 0.35, 0.3, NAVY); // front mudguard
  steer.add(s.mesh());
  const front = wheelMesh(wheelGeo, 0, R, 0.09);
  steer.add(front);

  // cranks + pedals (rotate with the rider's pedalling phase)
  const crank = new THREE.Group();
  crank.position.set(0, BB[1], 0);
  root.add(crank);
  const c = new PartBuilder();
  c.tube([0.07, 0, 0], [0.07, 0.17, 0], 0.012, GREY, 5);
  c.tube([-0.07, 0, 0], [-0.07, -0.17, 0], 0.012, GREY, 5);
  c.box(0.08, 0.16, -0.035, 0.17, 0.18, 0.035, BLACK);
  c.box(-0.17, -0.18, -0.035, -0.08, -0.16, 0.035, BLACK);
  c.tube([0.07, 0, 0], [-0.07, 0, 0], 0.015, GREY, 6);
  crank.add(c.mesh());

  return {
    root,
    wheels: [{ mesh: rear, r: R }, { mesh: front, r: R }],
    steer,
    steerScale: 1,
    crank,
    rider: { x: 0, y: -0.04, z: -0.19 },
  };
}

// ── The Ramblin' Wreck: 1930 Ford Model A Sport Coupe ──────────────────────────────────────
export const WRECK_DIM = { wheelbase: 2.63, track: 1.44, R: 0.37, frontZ: 1.31, rearZ: -1.32 };

export function buildWreck() {
  const { R, frontZ, rearZ } = WRECK_DIM;
  const TX = WRECK_DIM.track / 2;
  const root = new THREE.Group();
  root.name = 'wreck';
  const body = new THREE.Group(); // rolls / pitches / bounces on the suspension
  root.add(body);

  const wheelGeo = wheelGeometry({ r: R, tyre: 0.068, rimCol: WRECK_GOLD, spokes: 14, spokeCol: '#e0c15a', hubCol: CHROME, whitewall: true });

  const b = new PartBuilder();
  // chassis + splash apron under the hood
  b.box(-0.42, 0.3, -1.7, 0.42, 0.48, 1.8, BLACK);
  b.box(-0.43, 0.44, 0.5, 0.43, 0.68, 1.74, BLACK);
  // running boards with black treads
  for (const sx of [1, -1]) {
    b.box(sx > 0 ? 0.64 : -0.9, 0.4, -0.84, sx > 0 ? 0.9 : -0.64, 0.46, 0.8, WHITE);
    b.box(sx > 0 ? 0.68 : -0.86, 0.46, -0.6, sx > 0 ? 0.86 : -0.68, 0.47, 0.55, '#2d2d2d');
  }
  // cab: gold lower body, cowl, rear deck with a rounded tail
  b.box(-0.7, 0.46, -0.8, 0.7, 1.17, 0.32, WRECK_GOLD);
  b.box(-0.6, 0.6, 0.3, 0.6, 1.17, 0.52, WRECK_GOLD);
  b.box(-0.68, 0.5, -1.46, 0.68, 1.08, -0.78, WRECK_GOLD);
  b.add(new THREE.CylinderGeometry(0.4, 0.4, 1.36, 10, 1, false, Math.PI / 2, Math.PI / 2), WRECK_GOLD, { p: [0, 0.68, -1.46], r: [0, 0, Math.PI / 2] });
  b.box(-0.68, 0.5, -1.86, 0.68, 0.68, -1.46, WRECK_GOLD);
  b.box(-0.69, 1.075, -1.2, 0.69, 1.09, -1.17, '#7d6626'); // rumble-seat lid seam
  b.box(-0.69, 1.075, -0.84, 0.69, 1.09, -0.81, '#7d6626');
  b.box(-0.06, 0.9, -1.88, 0.06, 0.94, -1.84, CHROME); // rumble handle
  // navy belt line + door seams
  b.box(-0.712, 1.12, -0.81, 0.712, 1.17, 0.33, NAVY);
  for (const sx of [1, -1]) {
    b.box(sx * 0.701 - 0.003, 0.5, 0.18, sx * 0.701 + 0.003, 1.12, 0.2, '#7d6626');
    b.box(sx * 0.701 - 0.003, 0.5, -0.5, sx * 0.701 + 0.003, 1.12, -0.48, '#7d6626');
    b.box(sx * 0.701 - 0.003, 0.92, -0.2, sx * 0.701 + 0.003, 0.94, -0.12, CHROME); // door handle
  }
  // greenhouse: pillars, white top with a visor, solid back panel (side windows rolled down)
  for (const sx of [1, -1]) {
    b.box(sx > 0 ? 0.6 : -0.68, 1.17, 0.24, sx > 0 ? 0.68 : -0.6, 1.66, 0.32, WRECK_GOLD);
    b.box(sx > 0 ? 0.62 : -0.68, 1.17, -0.42, sx > 0 ? 0.68 : -0.62, 1.66, -0.36, WRECK_GOLD);
  }
  b.box(-0.68, 1.17, -0.8, 0.68, 1.66, -0.66, WRECK_GOLD);
  b.box(-0.2, 1.36, -0.81, 0.2, 1.52, -0.79, '#26323a'); // small rear window
  b.box(-0.68, 1.6, 0.22, 0.68, 1.66, 0.32, WRECK_GOLD); // windshield header
  b.box(-0.7, 1.64, -0.82, 0.7, 1.76, 0.33, WHITE); // roof
  b.box(-0.66, 1.63, 0.3, 0.66, 1.68, 0.44, WHITE); // visor
  // interior: seat, wheel, dash
  b.box(-0.62, 0.7, -0.66, 0.62, 0.86, -0.25, '#5a3b22');
  b.box(-0.62, 0.86, -0.7, 0.62, 1.3, -0.6, '#5a3b22');
  b.box(-0.6, 1.0, 0.18, 0.6, 1.2, 0.3, '#3b2a1e');
  b.tube([0.33, 0.95, 0.4], [0.33, 1.18, 0.08], 0.02, BLACK, 5);
  b.add(new THREE.TorusGeometry(0.17, 0.014, 5, 16), BLACK, { p: [0.33, 1.19, 0.07], r: [-1.0, 0, 0] });
  // radiator shell, grille, cap + mascot
  b.box(-0.37, 0.5, 1.72, 0.37, 1.22, 1.86, CHROME);
  b.add(new THREE.CylinderGeometry(0.37, 0.37, 0.14, 12, 1, false, Math.PI / 2, Math.PI), CHROME, { p: [0, 1.17, 1.79], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.32] });
  b.box(-0.3, 0.58, 1.86, 0.3, 1.14, 1.875, '#4b4a45');
  for (let i = -2; i <= 2; i++) b.box(i * 0.11 - 0.012, 0.58, 1.875, i * 0.11 + 0.012, 1.14, 1.885, CHROME);
  b.tube([0, 1.28, 1.79], [0, 1.37, 1.79], 0.035, CHROME, 8);
  b.add(new THREE.ConeGeometry(0.035, 0.12, 4), BUZZ, { p: [0, 1.42, 1.8], r: [Math.PI / 2, 0, 0] });
  // fenders (white) over each wheel, sweeping down to the running boards
  const fender = (z, start, len) => {
    for (const sx of [1, -1]) {
      b.add(new THREE.CylinderGeometry(0.47, 0.47, 0.28, 14, 1, true, start, len), WHITE, { p: [sx * TX, R, z], r: [0, 0, Math.PI / 2] });
    }
  };
  fender(frontZ, 0.1, Math.PI - 0.32);
  fender(rearZ, 0.22, Math.PI - 0.3);
  // headlamp bar + lamp shells
  b.tube([-0.62, 0.92, 1.62], [0.62, 0.92, 1.62], 0.022, CHROME, 6);
  for (const sx of [1, -1]) {
    b.add(new THREE.CylinderGeometry(0.125, 0.09, 0.18, 12), CHROME, { p: [sx * 0.5, 1.0, 1.64], r: [Math.PI / 2, 0, 0] });
    b.tube([sx * 0.5, 0.92, 1.62], [sx * 0.5, 0.96, 1.62], 0.02, CHROME, 5);
  }
  // twin-bar bumpers
  for (const z of [1.98, -2.0]) {
    b.box(-0.88, 0.34, z - 0.03, 0.88, 0.4, z + 0.03, CHROME);
    b.box(-0.88, 0.45, z - 0.03, 0.88, 0.51, z + 0.03, CHROME);
  }
  // spare wheel on the back, tail lamp, exhaust
  b.add(wheelGeo, null, { p: [0, 0.82, -1.98], r: [0, Math.PI / 2, 0] });
  b.box(0.55, 0.78, -1.9, 0.66, 0.86, -1.86, '#c02424');
  b.tube([-0.36, 0.3, -0.9], [-0.36, 0.3, -2.0], 0.035, '#3b3b3b', 6);
  // two little GT flags on the front fenders: gold over white
  for (const sx of [1, -1]) {
    const x = sx * TX;
    b.tube([x, 0.84, 1.5], [x, 1.58, 1.5], 0.009, CHROME, 4);
    b.box(x - 0.006, 1.42, 1.18, x + 0.006, 1.56, 1.5, BUZZ);
    b.box(x - 0.006, 1.29, 1.18, x + 0.006, 1.42, 1.5, WHITE);
  }
  const bodyMesh = b.mesh();
  body.add(bodyMesh);

  // the hood is separate so a big crash can pop it open (hinged at the cowl)
  const hood = new THREE.Group();
  hood.position.set(0, 1.16, 0.52);
  body.add(hood);
  const h = new PartBuilder();
  h.box(-0.42, -0.48, 0, 0.42, 0.0, 1.21, WRECK_GOLD);
  h.box(-0.05, 0.0, 0, 0.05, 0.03, 1.21, WRECK_GOLD); // centre hinge ridge
  for (const sx of [1, -1]) {
    for (let i = 0; i < 6; i++) h.box(sx * 0.421 - 0.004, -0.32, 0.4 + i * 0.11, sx * 0.421 + 0.004, -0.14, 0.43 + i * 0.11, '#7d6626'); // louvres
  }
  hood.add(h.mesh());

  // glass + lamps
  const glassMat = new THREE.MeshLambertMaterial({ color: '#a9cde0', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.38), glassMat);
  glass.position.set(0, 1.41, 0.29);
  body.add(glass);
  const lampMat = new THREE.MeshLambertMaterial({ color: '#fff6dc', emissive: '#ffe3a0', emissiveIntensity: 0.25 });
  const lb = new PartBuilder();
  for (const sx of [1, -1]) lb.add(new THREE.CircleGeometry(0.105, 12), '#ffffff', { p: [sx * 0.5, 1.0, 1.735] });
  const lamps = new THREE.Mesh(lb.geometry(), lampMat);
  body.add(lamps);

  // headlight pool on the ground (additive, only shown at night)
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 9),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.06, 6.4);
  glow.visible = false;
  glow.renderOrder = 2;
  root.add(glow);

  // wheels: front ones on steering knuckles
  const wheels = [];
  const steerL = new THREE.Group();
  const steerR = new THREE.Group();
  steerL.position.set(TX, R, frontZ);
  steerR.position.set(-TX, R, frontZ);
  root.add(steerL, steerR);
  for (const k of [steerL, steerR]) {
    const m = wheelMesh(wheelGeo, 0, 0, 0);
    k.add(m);
    wheels.push({ mesh: m, r: R });
  }
  for (const sx of [1, -1]) {
    const m = wheelMesh(wheelGeo, sx * TX, R, rearZ);
    root.add(m);
    wheels.push({ mesh: m, r: R });
  }


  return {
    root,
    body,
    hood,
    wheels,
    knuckles: [steerL, steerR],
    lampMat,
    glow,
    exhaust: { x: -0.36, y: 0.3, z: -2.05 }, // local points for smoke / steam
    steam: { x: 0, y: 1.25, z: 1.5 },
    rider: { x: 0.33, y: 0.27, z: -0.36 },
  };
}
