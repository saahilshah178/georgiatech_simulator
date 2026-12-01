import { POSES } from '../character.js';

// Extra character poses for web-swinging. Forward swing of a limb is negative x (see character.js).
const sin = Math.sin;

/** Hanging from a web: one arm overhead on the line, the other out for balance, legs trailing.
 *  params: arm 'L'|'R', tuck 0..1 (reeling in), pump -1..1 (leg drive), lean -1..1 (along the arc). */
POSES.webSwing = (c, T) => {
  const p = c.params;
  const left = p.arm === 'L';
  const tuck = p.tuck || 0;
  const pump = p.pump || 0;
  const lean = p.lean || 0;
  const flutter = sin(c.time * 7) * 0.05;
  const webArm = left ? T.armL : T.armR;
  const freeArm = left ? T.armR : T.armL;
  const webFore = left ? T.foreL : T.foreR;
  const freeFore = left ? T.foreR : T.foreL;
  const s = left ? 1 : -1;
  webArm.x = -2.95; webArm.z = 0.12 * s; webFore.x = -0.08;
  freeArm.x = 0.25 - lean * 0.5; freeArm.z = -1.0 * s; freeFore.x = -0.5;
  // legs trail behind the swing, kick through at the bottom when pumping
  const trail = 0.25 + lean * 0.35;
  T.legL.x = trail - pump * 0.75 - tuck * 1.3 + flutter; T.shinL.x = 0.35 + tuck * 1.2 + Math.max(0, -pump) * 0.6;
  T.legR.x = trail - pump * 0.55 - tuck * 1.1 - flutter + 0.18; T.shinR.x = 0.6 + tuck * 1.0 + Math.max(0, -pump) * 0.5;
  T.legL.z = 0.06; T.legR.z = -0.06;
  T.torso.x = -0.1 + tuck * 0.35 - pump * 0.1;
  T.torso.z = -0.08 * s;
  T.head.x = -0.35;
};

/** Pulled along a web-zip: both hands on the line ahead, body stretched out behind. */
POSES.webZip = (c, T) => {
  const f = sin(c.time * 11) * 0.06;
  T.armL.x = -2.8; T.armR.x = -2.65; T.armL.z = 0.12; T.armR.z = -0.12;
  T.foreL.x = -0.15; T.foreR.x = -0.25;
  T.legL.x = 0.15 + f; T.legR.x = 0.35 - f; T.shinL.x = 0.25; T.shinR.x = 0.7;
  T.torso.x = -0.08;
  T.head.x = -0.45;
};

/** Super-jump wind-up: deep crouch, arms back. params.charge 0..1. */
POSES.charge = (c, T) => {
  const k = c.params.charge || 0;
  T.legL.x = -0.9 - k * 0.8; T.shinL.x = 1.3 + k * 0.9;
  T.legR.x = -0.9 - k * 0.8; T.shinR.x = 1.3 + k * 0.9;
  T.torso.x = 0.35 + k * 0.3;
  T.armL.x = 0.6 + k * 0.5; T.armR.x = 0.6 + k * 0.5; T.armL.z = 0.25; T.armR.z = -0.25;
  T.foreL.x = -0.3; T.foreR.x = -0.3;
  T.head.x = -0.35 - k * 0.2;
  c._hipTarget = 0.82 - k * 0.32;
};
