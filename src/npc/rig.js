// CPU-side skeletal posing for instanced crowd figures: no Object3D per NPC, just a few
// affine compositions per figure written straight into InstancedMesh matrix arrays.
//
// A frame is a Float64Array(12): three basis columns (x, y, z axes) followed by the translation.
import { RIG } from './models.js';

export const newFrame = () => new Float64Array(12);

/** out = T(x,y,z) * Ry(yaw) * S(s) */
export function rootFrame(out, x, y, z, yaw, s) {
  const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
  out[0] = c; out[1] = 0; out[2] = -n;
  out[3] = 0; out[4] = s; out[5] = 0;
  out[6] = n; out[7] = 0; out[8] = c;
  out[9] = x; out[10] = y; out[11] = z;
  return out;
}

/** out = P * T(tx,ty,tz) * Rx(rx) * Ry(ry) * Rz(rz)   (three.js 'XYZ' Euler order) */
export function child(out, P, tx, ty, tz, rx, ry, rz) {
  // translation
  out[9] = P[9] + P[0] * tx + P[3] * ty + P[6] * tz;
  out[10] = P[10] + P[1] * tx + P[4] * ty + P[7] * tz;
  out[11] = P[11] + P[2] * tx + P[5] * ty + P[8] * tz;
  if (rx === 0 && ry === 0 && rz === 0) {
    for (let i = 0; i < 9; i++) out[i] = P[i];
    return out;
  }
  const a = Math.cos(rx), b = Math.sin(rx);
  const c = ry === 0 ? 1 : Math.cos(ry), d = ry === 0 ? 0 : Math.sin(ry);
  const e = rz === 0 ? 1 : Math.cos(rz), f = rz === 0 ? 0 : Math.sin(rz);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  // local rotation columns
  const l0 = c * e, l1 = af + be * d, l2 = bf - ae * d;
  const l3 = -c * f, l4 = ae - bf * d, l5 = be + af * d;
  const l6 = d, l7 = -b * c, l8 = a * c;
  const p0 = P[0], p1 = P[1], p2 = P[2], p3 = P[3], p4 = P[4], p5 = P[5], p6 = P[6], p7 = P[7], p8 = P[8];
  out[0] = p0 * l0 + p3 * l1 + p6 * l2;
  out[1] = p1 * l0 + p4 * l1 + p7 * l2;
  out[2] = p2 * l0 + p5 * l1 + p8 * l2;
  out[3] = p0 * l3 + p3 * l4 + p6 * l5;
  out[4] = p1 * l3 + p4 * l4 + p7 * l5;
  out[5] = p2 * l3 + p5 * l4 + p8 * l5;
  out[6] = p0 * l6 + p3 * l7 + p6 * l8;
  out[7] = p1 * l6 + p4 * l7 + p7 * l8;
  out[8] = p2 * l6 + p5 * l7 + p8 * l8;
  return out;
}

/** Write frame F as a 4x4 column-major matrix at instance i of `arr`. */
export function put(arr, i, F) {
  const o = i * 16;
  arr[o] = F[0]; arr[o + 1] = F[1]; arr[o + 2] = F[2]; arr[o + 3] = 0;
  arr[o + 4] = F[3]; arr[o + 5] = F[4]; arr[o + 6] = F[5]; arr[o + 7] = 0;
  arr[o + 8] = F[6]; arr[o + 9] = F[7]; arr[o + 10] = F[8]; arr[o + 11] = 0;
  arr[o + 12] = F[9]; arr[o + 13] = F[10]; arr[o + 14] = F[11]; arr[o + 15] = 1;
}

// ── pose vector layout ───────────────────────────────────────────────────────────────────────
export const P = {
  lift: 0, pitch: 1, roll: 2, hipY: 3, bodyZ: 4,
  torsoX: 5, torsoY: 6, torsoZ: 7, headX: 8, headY: 9,
  aLx: 10, aLz: 11, aRx: 12, aRz: 13,
  tLx: 14, tLz: 15, tRx: 16, tRz: 17, kL: 18, kR: 19,
  yawOff: 20,
};
export const POSE_SIZE = 21;

const sin = Math.sin, cos = Math.cos;

function base(t) {
  t.fill(0);
  t[P.hipY] = RIG.hipY;
  t[P.aLz] = 0.09;
  t[P.aRz] = -0.09;
  t[P.kL] = 0.05;
  t[P.kR] = 0.05;
}

/** Walking gait. `phase` in radians, `v` speed m/s. */
export function poseWalk(t, phase, v, phone) {
  base(t);
  const run = v > 2.6 ? Math.min(1, (v - 2.6) / 3) : 0;
  const amp = 0.42 + run * 0.4 + Math.min(v, 2) * 0.04;
  const s = sin(phase), c = cos(phase);
  t[P.tLx] = -s * amp;
  t[P.tRx] = s * amp;
  t[P.kL] = (c < 0 ? -c : 0) * (0.75 + run * 0.8) + 0.06;
  t[P.kR] = (c > 0 ? c : 0) * (0.75 + run * 0.8) + 0.06;
  t[P.aLx] = s * (0.4 + run * 0.5);
  t[P.aRx] = -s * (0.4 + run * 0.5);
  t[P.torsoX] = 0.05 + run * 0.2;
  t[P.torsoY] = s * 0.07;
  t[P.hipY] = RIG.hipY - Math.abs(s) * 0.03 * (1 + run) - run * 0.04;
  if (phone) {
    t[P.aRx] = -1.25;
    t[P.aRz] = 0.25;
    t[P.headX] = 0.35;
  }
}

export function poseIdle(t, time, phone, look) {
  base(t);
  const b = sin(time * 1.5) * 0.02;
  t[P.torsoX] = b;
  t[P.aLx] = 0.04 + b;
  t[P.aRx] = 0.04 - b;
  t[P.headY] = look ? sin(time * 0.6) * 0.5 : sin(time * 0.4) * 0.12;
  if (phone) {
    t[P.aRx] = -1.3;
    t[P.aRz] = 0.28;
    t[P.aLx] = -0.5;
    t[P.aLz] = -0.15;
    t[P.headX] = 0.4;
  }
}

export function poseChat(t, time, seed) {
  base(t);
  const g = sin(time * 2.3 + seed * 6);
  t[P.aRx] = -0.5 - Math.max(0, g) * 0.6;
  t[P.aRz] = -0.2;
  t[P.aLx] = seed > 0.5 ? -0.25 : 0.05;
  t[P.headX] = sin(time * 1.7 + seed) * 0.08;
  t[P.headY] = sin(time * 0.9 + seed * 3) * 0.15;
  t[P.torsoZ] = sin(time * 0.8 + seed) * 0.03;
}

export function poseBench(t) {
  base(t);
  t[P.hipY] = 0.5;
  t[P.tLx] = -1.5; t[P.tRx] = -1.5;
  t[P.kL] = 1.5; t[P.kR] = 1.5;
  t[P.aLx] = -0.55; t[P.aRx] = -0.55;
  t[P.torsoX] = -0.05;
}

/** Lounging on a lawn: 0 = sitting legs out, 1 = lying on the back, 2 = cross-legged with phone. */
export function poseLounge(t, kind, time) {
  base(t);
  if (kind === 1) {
    t[P.pitch] = -1.5;
    t[P.lift] = 0.14;
    t[P.aLx] = -2.7; t[P.aRx] = -2.7; t[P.aLz] = 0.5; t[P.aRz] = -0.5;
    t[P.tRx] = -0.5; t[P.kR] = 1.0;
    t[P.headX] = -0.2;
  } else if (kind === 0) {
    t[P.hipY] = 0.13;
    t[P.tLx] = -1.45; t[P.tRx] = -1.25; t[P.kL] = 0.1; t[P.kR] = 0.6;
    t[P.torsoX] = -0.3;
    t[P.aLx] = 0.55; t[P.aRx] = 0.55; t[P.aLz] = 0.25; t[P.aRz] = -0.25;
    t[P.headX] = 0.1 + sin(time * 0.3) * 0.05;
  } else {
    t[P.hipY] = 0.14;
    t[P.tLx] = -1.4; t[P.tRx] = -1.4; t[P.tLz] = 0.9; t[P.tRz] = -0.9;
    t[P.kL] = 2.2; t[P.kR] = 2.2;
    t[P.torsoX] = 0.15;
    t[P.aRx] = -1.2; t[P.aRz] = 0.3; t[P.aLx] = -0.6;
    t[P.headX] = 0.4;
  }
}

/** Standing on a kick-scooter. */
export function poseScooter(t, time, lean) {
  base(t);
  t[P.lift] = 0.13;
  t[P.torsoX] = 0.14;
  t[P.torsoZ] = -lean * 0.4;
  t[P.aLx] = -0.85; t[P.aRx] = -0.85;
  t[P.aLz] = 0.14; t[P.aRz] = -0.14;
  t[P.tLx] = -0.12; t[P.kL] = 0.18;
  t[P.tRx] = 0.2; t[P.kR] = 0.25;
  t[P.tLz] = 0.04; t[P.tRz] = -0.04;
  t[P.hipY] = RIG.hipY - 0.03;
  t[P.headY] = sin(time * 0.5) * 0.1;
}

/** Seated pedalling. */
export function poseBike(t, phase, lean) {
  base(t);
  t[P.hipY] = 0.99;
  t[P.bodyZ] = -0.2;
  t[P.torsoX] = 0.55;
  t[P.torsoZ] = -lean * 0.3;
  t[P.headX] = -0.4;
  t[P.aLx] = -1.0; t[P.aRx] = -1.0;
  t[P.aLz] = 0.12; t[P.aRz] = -0.12;
  const c = cos(phase), s = sin(phase);
  t[P.tLx] = -0.95 - c * 0.4; t[P.kL] = 1.25 + s * 0.45;
  t[P.tRx] = -0.95 + c * 0.4; t[P.kR] = 1.25 - s * 0.45;
}

/** Skateboard: body turned sideways to the board, knees soft, arms out for balance. */
export function poseBoard(t, time, push) {
  base(t);
  t[P.lift] = 0.11;
  t[P.yawOff] = 1.35;
  t[P.tLz] = 0.26; t[P.tRz] = -0.26;
  t[P.tLx] = -0.15; t[P.tRx] = -0.15;
  t[P.kL] = 0.35; t[P.kR] = 0.35;
  t[P.hipY] = RIG.hipY - 0.07;
  t[P.torsoX] = 0.12;
  t[P.torsoY] = -0.5;
  t[P.headY] = -1.0;
  t[P.aLz] = 0.7 + sin(time * 1.3) * 0.1; t[P.aRz] = -0.6;
  t[P.aLx] = -0.2; t[P.aRx] = 0.2;
  if (push > 0) {
    // back foot paddling
    const k = sin(push * Math.PI);
    t[P.tRz] = -0.26 - k * 0.15;
    t[P.tRx] = 0.3 * k;
    t[P.kL] = 0.6;
  }
}

/** Knocked down: flailing while flying, `fall` 0..1 rotates onto the back. */
export function poseTumble(t, time, fall) {
  base(t);
  const w = time * 12;
  t[P.pitch] = -1.5 * fall;
  t[P.lift] = 0.14 * fall;
  t[P.aLx] = sin(w) * 1.3 - 1; t[P.aRx] = cos(w * 0.9) * 1.3 - 1;
  t[P.aLz] = 1.0; t[P.aRz] = -1.0;
  t[P.tLx] = cos(w * 0.8) * 0.7 - 0.3; t[P.tRx] = sin(w * 1.1) * 0.7 - 0.3;
  t[P.kL] = 0.7; t[P.kR] = 0.5;
}

export function poseDown(t, time) {
  base(t);
  t[P.pitch] = -1.5;
  t[P.lift] = 0.14;
  t[P.aLz] = 1.3; t[P.aRz] = -1.0; t[P.aLx] = -0.4; t[P.aRx] = 0.3;
  t[P.tLx] = -0.2; t[P.tRx] = 0.25; t[P.kL] = 0.5; t[P.kR] = 0.15;
  t[P.tLz] = 0.2; t[P.tRz] = -0.25;
  t[P.headX] = -0.2 + sin(time * 2) * 0.1;
}

/** Getting up: k 0 (lying) .. 1 (standing). */
export function poseGetUp(t, k) {
  base(t);
  const r = 1 - k;
  t[P.pitch] = -1.5 * r * r;
  t[P.lift] = 0.14 * r;
  t[P.hipY] = RIG.hipY - Math.sin(k * Math.PI) * 0.45;
  t[P.tLx] = -1.6 * Math.sin(k * Math.PI); t[P.tRx] = -1.2 * Math.sin(k * Math.PI);
  t[P.kL] = 2.0 * Math.sin(k * Math.PI); t[P.kR] = 1.8 * Math.sin(k * Math.PI);
  t[P.torsoX] = 0.6 * Math.sin(k * Math.PI);
  t[P.aLx] = -0.6 * r; t[P.aRx] = 0.2 * r;
}

/** Shaking a fist at the player. */
export function poseFist(t, time) {
  base(t);
  t[P.aRx] = -2.5 + sin(time * 16) * 0.25;
  t[P.aRz] = -0.15;
  t[P.aLx] = 0.1; t[P.aLz] = 0.35;
  t[P.torsoX] = -0.08;
  t[P.headX] = -0.1;
}

/** Startled: arms up, leaning back. */
export function poseFlinch(t) {
  base(t);
  t[P.aLx] = -1.5; t[P.aRx] = -1.6; t[P.aLz] = 0.6; t[P.aRz] = -0.6;
  t[P.torsoX] = -0.25;
  t[P.headX] = -0.2;
  t[P.tLx] = -0.3; t[P.kL] = 0.5;
}

/** Waving / cheering (both arms up). */
export function poseCheer(t, time) {
  base(t);
  const b = sin(time * 10);
  t[P.aLx] = -2.8; t[P.aRx] = -2.8;
  t[P.aLz] = 0.4 + b * 0.15; t[P.aRz] = -0.4 - b * 0.15;
  t[P.lift] = Math.abs(b) * 0.05;
}

// ── athletes (npc/sports.js) ────────────────────────────────────────────────────────────────

/** Athletic ready stance: knees bent, weight forward, hands out in front. */
export function poseReady(t, time, seed = 0) {
  base(t);
  const b = sin(time * 5 + seed * 6) * 0.03;
  t[P.hipY] = RIG.hipY - 0.13 + b;
  t[P.tLx] = -0.45; t[P.tRx] = -0.45;
  t[P.tLz] = 0.12; t[P.tRz] = -0.12;
  t[P.kL] = 0.85; t[P.kR] = 0.85;
  t[P.torsoX] = 0.38;
  t[P.aLx] = -0.75; t[P.aRx] = -0.75;
  t[P.aLz] = 0.3; t[P.aRz] = -0.3;
  t[P.headX] = -0.3;
}

/** Racket stroke, k -1 (wound up) .. 1 (follow-through); a backhand comes across the body. */
export function poseSwing(t, k, backhand) {
  poseReady(t, 0);
  const s = Math.max(-1, Math.min(1, k));
  if (!backhand) {
    t[P.torsoY] = s * 1.0;
    t[P.aRz] = -1.15;
    t[P.aRx] = -0.35 - (s + 1) * 0.35;
    t[P.aLx] = -1.0 + s * 0.4;
    t[P.aLz] = 0.6;
  } else {
    t[P.torsoY] = -s * 0.9;
    t[P.aRz] = 0.35 - s * 1.3;
    t[P.aRx] = -1.3;
    t[P.aLx] = -0.9;
    t[P.aLz] = -0.1;
  }
  t[P.headY] = -t[P.torsoY] * 0.7;
}

/** Overhand throw, serve or spike, k 0 (arm cocked overhead) .. 1 (released, arm forward and down). */
export function poseThrow(t, k) {
  base(t);
  const s = Math.max(0, Math.min(1, k));
  t[P.aRx] = -3.3 + s * 2.8;
  t[P.aRz] = -0.25;
  t[P.aLx] = -2.4 + s * 2.0;
  t[P.aLz] = 0.3;
  t[P.torsoX] = -0.15 + s * 0.45;
  t[P.torsoY] = -0.5 + s * 0.9;
  t[P.tRx] = 0.3 - s * 0.3; t[P.tLx] = -0.35 + s * 0.2;
  t[P.kL] = 0.3; t[P.kR] = 0.15 + s * 0.4;
}

/** Batting: k 0 (stance, bat up behind the head) .. 1 (follow-through). */
export function poseBat(t, k) {
  base(t);
  const s = Math.max(0, Math.min(1, k));
  t[P.hipY] = RIG.hipY - 0.08;
  t[P.tLz] = 0.22; t[P.tRz] = -0.22;
  t[P.kL] = 0.4; t[P.kR] = 0.4;
  t[P.torsoX] = 0.2;
  t[P.torsoY] = -1.0 + s * 2.3;
  t[P.aRx] = -1.35 + s * 1.0; t[P.aRz] = 0.45;
  t[P.aLx] = -1.35 + s * 1.0; t[P.aLz] = -0.45;
  t[P.headY] = 1.0 - s * 1.2;
}

/** Low stance: kind 0 is a lineman's three-point stance, 1 a catcher's squat. */
export function poseCrouch(t, kind) {
  base(t);
  if (kind === 1) {
    t[P.hipY] = 0.42;
    t[P.tLx] = -1.55; t[P.tRx] = -1.55; t[P.tLz] = 0.35; t[P.tRz] = -0.35;
    t[P.kL] = 2.3; t[P.kR] = 2.3;
    t[P.torsoX] = 0.25;
    t[P.aLx] = -1.3; t[P.aRx] = -0.9; t[P.aLz] = 0.2; t[P.aRz] = -0.2;
    return;
  }
  t[P.hipY] = 0.66;
  t[P.torsoX] = 1.15;
  t[P.tLx] = -1.25; t[P.tRx] = -0.95; t[P.tLz] = 0.15; t[P.tRz] = -0.15;
  t[P.kL] = 1.7; t[P.kR] = 1.4;
  t[P.aRx] = -1.35; t[P.aRz] = -0.05;
  t[P.aLx] = -0.75; t[P.aLz] = 0.25;
  t[P.headX] = -0.9;
}

/** Kicking a ball, k 0 (leg back) .. 1 (follow-through). */
export function poseKick(t, k) {
  base(t);
  const s = Math.max(0, Math.min(1, k));
  t[P.tRx] = 0.55 - s * 1.75;
  t[P.kR] = 1.1 * (1 - s) + 0.1;
  t[P.tLx] = -0.15; t[P.kL] = 0.3;
  t[P.torsoX] = -0.1 - s * 0.15;
  t[P.aLx] = -0.6 + s * 0.6; t[P.aLz] = 0.8;
  t[P.aRx] = 0.4 - s * 0.8; t[P.aRz] = -0.6;
  t[P.hipY] = RIG.hipY - 0.06;
}

/** Volleyball forearm pass: arms together, low and straight out in front. */
export function poseBump(t) {
  base(t);
  t[P.hipY] = RIG.hipY - 0.2;
  t[P.tLx] = -0.6; t[P.tRx] = -0.6; t[P.tLz] = 0.2; t[P.tRz] = -0.2;
  t[P.kL] = 1.1; t[P.kR] = 1.1;
  t[P.torsoX] = 0.45;
  t[P.aLx] = -0.95; t[P.aRx] = -0.95;
  t[P.aLz] = -0.32; t[P.aRz] = 0.32;
  t[P.headX] = -0.35;
}

/** Both arms overhead (set, block, jump shot, catch); `lift` raises the whole body for a jump. */
export function poseReach(t, lift) {
  base(t);
  t[P.lift] = lift;
  t[P.aLx] = -2.85; t[P.aRx] = -2.85;
  t[P.aLz] = 0.12; t[P.aRz] = -0.12;
  t[P.headX] = -0.35;
  if (lift > 0.05) {
    t[P.kL] = 0.35; t[P.kR] = 0.35;
    t[P.tLx] = -0.15; t[P.tRx] = -0.15;
  }
}

/** Goalkeeper's dive, side +1 to the figure's left, k 0..1 through the dive. */
export function poseDive(t, side, k) {
  base(t);
  const s = Math.max(0, Math.min(1, k));
  t[P.roll] = -side * 1.35 * s;
  t[P.lift] = 0.55 * sin(s * Math.PI) + 0.12 * s;
  t[P.aLx] = -2.9; t[P.aRx] = -2.9;
  t[P.aLz] = 0.2 * side; t[P.aRz] = 0.2 * side;
  t[P.tLz] = 0.3; t[P.tRz] = -0.3; t[P.kL] = 0.4; t[P.kR] = 0.2;
}
