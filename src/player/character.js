import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';

// Low-poly articulated person with procedural animation. Used for the player (and close-up NPCs).
// The model faces +Z; the root (group) origin is at the feet.

const matCache = new Map();
function mat(color) {
  const key = typeof color === 'string' ? color : color.getHexString();
  let m = matCache.get(key);
  if (!m) matCache.set(key, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
}

const GEO = {};
function geos() {
  if (GEO.ready) return GEO;
  GEO.ready = true;
  GEO.upperArm = new THREE.CapsuleGeometry(0.055, 0.22, 2, 6).translate(0, -0.14, 0);
  GEO.foreArm = new THREE.CapsuleGeometry(0.048, 0.2, 2, 6).translate(0, -0.13, 0);
  GEO.thigh = new THREE.CapsuleGeometry(0.082, 0.3, 2, 6).translate(0, -0.2, 0);
  GEO.shin = new THREE.CapsuleGeometry(0.066, 0.3, 2, 6).translate(0, -0.2, 0);
  GEO.foot = new THREE.BoxGeometry(0.11, 0.08, 0.26).translate(0, -0.42, 0.06);
  GEO.torso = new THREE.CapsuleGeometry(0.17, 0.26, 3, 8).scale(1.1, 1, 0.72).translate(0, 0.3, 0);
  GEO.hips = new THREE.CapsuleGeometry(0.15, 0.08, 2, 8).scale(1.12, 1, 0.75).rotateZ(Math.PI / 2).translate(0, 0, 0);
  GEO.head = new THREE.IcosahedronGeometry(0.125, 1).scale(1, 1.12, 1.05);
  GEO.hair = new THREE.SphereGeometry(0.134, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 1.1, 1.08);
  GEO.pack = new THREE.BoxGeometry(0.3, 0.38, 0.14).translate(0, 0.3, -0.17);
  GEO.hand = new THREE.IcosahedronGeometry(0.052, 0).translate(0, -0.27, 0);
  GEO.eye = new THREE.PlaneGeometry(0.075, 0.06);
  return GEO;
}

export const OUTFITS = {
  student: { skin: '#e2b08a', shirt: '#b3a369', pants: '#2c3e5a', shoes: '#f2f2f2', hair: '#3b2a1e', pack: '#003057' },
  // original web-slinging suit in Tech white & gold with a navy mask
  hero: { skin: '#f3f1ea', shirt: '#f3f1ea', pants: '#b3a369', shoes: '#003057', hair: '#003057', pack: null, mask: '#003057', accent: '#b3a369' },
};

const JOINTS = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'];

export class Character {
  constructor(outfit = OUTFITS.student) {
    const g = geos();
    this.group = new THREE.Group();
    this.joints = {};
    this.meshes = {};
    const J = this.joints;
    const mk = (geo, color) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.castShadow = true;
      return m;
    };
    // body lives in an inner pivot so modes can tilt/roll the whole figure around its centre
    this.body = new THREE.Group();
    this.group.add(this.body);
    J.hips = new THREE.Group();
    J.hips.position.y = 0.94;
    this.body.add(J.hips);
    this.meshes.hips = mk(g.hips, outfit.pants);
    J.hips.add(this.meshes.hips);

    J.torso = new THREE.Group();
    J.torso.position.y = 0.04;
    J.hips.add(J.torso);
    this.meshes.torso = mk(g.torso, outfit.shirt);
    J.torso.add(this.meshes.torso);
    this.meshes.pack = mk(g.pack, outfit.pack || '#000000');
    this.meshes.pack.visible = !!outfit.pack;
    J.torso.add(this.meshes.pack);

    J.head = new THREE.Group();
    J.head.position.y = 0.66;
    J.torso.add(J.head);
    this.meshes.head = mk(g.head, outfit.skin);
    J.head.add(this.meshes.head);
    this.meshes.hair = mk(g.hair, outfit.hair);
    this.meshes.hair.position.y = 0.012;
    J.head.add(this.meshes.hair);
    // hero mask eyes (hidden for the civilian outfit)
    this.eyes = new THREE.Group();
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(g.eye, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      e.position.set(0.052 * s, 0.015, 0.128);
      e.rotation.z = -0.35 * s;
      this.eyes.add(e);
    }
    this.eyes.visible = false;
    J.head.add(this.eyes);

    const arm = (side) => {
      const sh = new THREE.Group();
      sh.position.set(0.235 * side, 0.52, 0);
      J.torso.add(sh);
      const up = mk(g.upperArm, outfit.shirt);
      sh.add(up);
      const el = new THREE.Group();
      el.position.y = -0.29;
      sh.add(el);
      const fo = mk(g.foreArm, outfit.skin);
      el.add(fo);
      const hand = mk(g.hand, outfit.skin);
      el.add(hand);
      return [sh, el, up, fo, hand];
    };
    let a = arm(1);
    J.armL = a[0]; J.foreL = a[1];
    this.meshes.upperArmL = a[2]; this.meshes.foreArmL = a[3]; this.meshes.handL = a[4];
    a = arm(-1);
    J.armR = a[0]; J.foreR = a[1];
    this.meshes.upperArmR = a[2]; this.meshes.foreArmR = a[3]; this.meshes.handR = a[4];

    const leg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(0.095 * side, -0.04, 0);
      J.hips.add(hip);
      const th = mk(g.thigh, outfit.pants);
      hip.add(th);
      const kn = new THREE.Group();
      kn.position.y = -0.43;
      hip.add(kn);
      const sh = mk(g.shin, outfit.pants);
      kn.add(sh);
      const ft = mk(g.foot, outfit.shoes);
      kn.add(ft);
      return [hip, kn, th, sh, ft];
    };
    let l = leg(1);
    J.legL = l[0]; J.shinL = l[1];
    this.meshes.thighL = l[2]; this.meshes.shinL = l[3]; this.meshes.footL = l[4];
    l = leg(-1);
    J.legR = l[0]; J.shinR = l[1];
    this.meshes.thighR = l[2]; this.meshes.shinR = l[3]; this.meshes.footR = l[4];

    // animation state
    this.anim = 'idle';
    this.phase = 0;
    this.speed = 0; // m/s, drives the gait
    this.params = {}; // free-form extras for poses (lean, steer, cadence, ...)
    this.blend = 14; // joint smoothing rate
    this._t = {};
    for (const j of JOINTS) this._t[j] = { x: 0, y: 0, z: 0 };
    this._hipY = 0.94;
    this.time = Math.random() * 10;
    this.outfitName = 'student';
    this.setOutfit(outfit);
  }

  setOutfit(outfit) {
    if (typeof outfit === 'string') {
      this.outfitName = outfit;
      outfit = OUTFITS[outfit];
    }
    const m = this.meshes;
    const set = (mesh, c) => { mesh.material = mat(c); };
    set(m.hips, outfit.pants);
    set(m.torso, outfit.shirt);
    set(m.head, outfit.mask || outfit.skin);
    set(m.hair, outfit.hair);
    m.hair.visible = !outfit.mask;
    set(m.upperArmL, outfit.shirt); set(m.upperArmR, outfit.shirt);
    set(m.foreArmL, outfit.mask ? outfit.shirt : outfit.skin); set(m.foreArmR, outfit.mask ? outfit.shirt : outfit.skin);
    set(m.handL, outfit.accent || outfit.skin); set(m.handR, outfit.accent || outfit.skin);
    set(m.thighL, outfit.pants); set(m.thighR, outfit.pants);
    set(m.shinL, outfit.mask ? outfit.shoes : outfit.pants); set(m.shinR, outfit.mask ? outfit.shoes : outfit.pants);
    set(m.footL, outfit.shoes); set(m.footR, outfit.shoes);
    m.pack.visible = !!outfit.pack;
    if (outfit.pack) set(m.pack, outfit.pack);
    this.eyes.visible = !!outfit.mask;
  }

  /** World position of a hand (for web lines / handlebars). side: 'L' | 'R'. */
  handWorld(side, out) {
    const el = side === 'L' ? this.joints.foreL : this.joints.foreR;
    out.set(0, -0.28, 0);
    return el.localToWorld(out);
  }

  setAnim(name, params) {
    this.anim = name;
    if (params) this.params = params;
  }

  update(dt) {
    this.time += dt;
    const pose = POSES[this.anim] || POSES.idle;
    const T = this._t;
    for (const j of JOINTS) {
      T[j].x = 0; T[j].y = 0; T[j].z = 0;
    }
    this._hipTarget = 0.94;
    this._bodyPitch = 0;
    pose(this, T, dt);
    const k = 1 - Math.exp(-this.blend * dt);
    const J = this.joints;
    for (const j of JOINTS) {
      const r = J[j].rotation;
      r.x += (T[j].x - r.x) * k;
      r.y += (T[j].y - r.y) * k;
      r.z += (T[j].z - r.z) * k;
    }
    this._hipY = damp(this._hipY, this._hipTarget, this.blend, dt);
    J.hips.position.y = this._hipY;
  }
}

const sin = Math.sin;
const cos = Math.cos;

// Each pose writes target joint angles (radians). Forward swing of a limb is negative x.
const POSES = {
  idle(c, T) {
    const b = sin(c.time * 1.6) * 0.02;
    T.torso.x = b;
    T.armL.z = 0.1; T.armR.z = -0.1;
    T.armL.x = 0.04 + b; T.armR.x = 0.04 - b;
    T.foreL.x = -0.12; T.foreR.x = -0.12;
    T.head.y = sin(c.time * 0.5) * 0.15;
  },
  walk(c, T, dt) {
    const v = Math.max(c.speed, 0.3);
    const run = clamp((v - 3) / 4, 0, 1);
    const stride = 1.45 + run * 1.3;
    c.phase += (v / stride) * Math.PI * 2 * dt;
    const p = c.phase;
    const amp = 0.5 + run * 0.45;
    T.legL.x = -sin(p) * amp;
    T.legR.x = sin(p) * amp;
    T.shinL.x = Math.max(0, -cos(p)) * (0.7 + run * 0.9) + 0.06;
    T.shinR.x = Math.max(0, cos(p)) * (0.7 + run * 0.9) + 0.06;
    T.armL.x = sin(p) * (0.45 + run * 0.55);
    T.armR.x = -sin(p) * (0.45 + run * 0.55);
    T.foreL.x = -0.25 - run * 1.0;
    T.foreR.x = -0.25 - run * 1.0;
    T.armL.z = 0.08; T.armR.z = -0.08;
    T.torso.x = 0.05 + run * 0.22;
    T.torso.y = sin(p) * 0.08;
    T.hips.y = -sin(p) * 0.06;
    c._hipTarget = 0.94 - Math.abs(sin(p)) * 0.035 * (1 + run) - run * 0.03;
  },
  jump(c, T) {
    T.legL.x = -0.5; T.shinL.x = 0.9;
    T.legR.x = 0.15; T.shinR.x = 0.5;
    T.armL.x = -1.2; T.armR.x = -0.9;
    T.armL.z = 0.35; T.armR.z = -0.35;
    T.foreL.x = -0.5; T.foreR.x = -0.5;
    T.torso.x = 0.1;
  },
  fall(c, T) {
    const w = sin(c.time * 9) * 0.15;
    T.legL.x = -0.25 + w; T.shinL.x = 0.5;
    T.legR.x = 0.2 - w; T.shinR.x = 0.7;
    T.armL.z = 1.1; T.armR.z = -1.1;
    T.armL.x = -0.3 - w; T.armR.x = -0.3 + w;
    T.foreL.x = -0.3; T.foreR.x = -0.3;
    T.torso.x = 0.12;
  },
  // standing on a kick scooter, hands on the bar
  scooter(c, T) {
    const lean = c.params.lean || 0;
    const kick = c.params.kick || 0;
    T.torso.x = 0.16 + (c.params.tuck || 0) * 0.3;
    T.torso.z = -lean * 0.4;
    T.armL.x = -0.95; T.armR.x = -0.95;
    T.armL.z = 0.12; T.armR.z = -0.12;
    T.foreL.x = -0.35; T.foreR.x = -0.35;
    T.legL.x = -0.12; T.shinL.x = 0.2;
    T.legR.x = 0.12 + kick * 0.7; T.shinR.x = 0.22 + kick * 0.5;
    T.legR.y = -0.25; T.legL.y = 0.1;
    T.head.y = -lean * 0.3;
    c._hipTarget = 0.9;
  },
  // seated, pedalling
  bike(c, T, dt) {
    const cad = c.params.cadence ?? 0;
    c.phase += cad * dt;
    const p = c.phase;
    const lean = c.params.lean || 0;
    const stand = c.params.stand || 0;
    T.torso.x = 0.62 + stand * 0.15;
    T.torso.z = -lean * 0.3;
    T.head.x = -0.45;
    T.armL.x = -1.05; T.armR.x = -1.05;
    T.armL.z = 0.1; T.armR.z = -0.1;
    T.foreL.x = -0.18; T.foreR.x = -0.18;
    T.legL.x = -0.95 - cos(p) * 0.42; T.shinL.x = 1.25 + sin(p) * 0.45;
    T.legR.x = -0.95 + cos(p) * 0.42; T.shinR.x = 1.25 - sin(p) * 0.45;
    c._hipTarget = 0.98 + stand * 0.12;
  },
  // seated in a car
  drive(c, T) {
    const steer = c.params.steer || 0;
    T.torso.x = -0.08;
    T.legL.x = -1.45; T.shinL.x = 1.2;
    T.legR.x = -1.45; T.shinR.x = 1.2;
    T.armL.x = -1.05 + steer * 0.25; T.armR.x = -1.05 - steer * 0.25;
    T.armL.z = -0.1; T.armR.z = 0.1;
    T.foreL.x = -0.55; T.foreR.x = -0.55;
    T.head.y = -steer * 0.3;
    c._hipTarget = 0.5;
  },
  // hanging from a web line: one arm up, legs trailing. params.arm: 'L'|'R', params.tuck 0..1
  swing(c, T) {
    const left = c.params.arm === 'L';
    const tuck = c.params.tuck || 0;
    const sway = sin(c.time * 2.2) * 0.08;
    const up = -2.75;
    if (left) {
      T.armL.x = up; T.armL.z = 0.15; T.foreL.x = -0.15;
      T.armR.x = 0.5; T.armR.z = -0.55; T.foreR.x = -0.7;
    } else {
      T.armR.x = up; T.armR.z = -0.15; T.foreR.x = -0.15;
      T.armL.x = 0.5; T.armL.z = 0.55; T.foreL.x = -0.7;
    }
    T.legL.x = 0.35 - tuck * 1.3 + sway; T.shinL.x = 0.55 + tuck * 1.0;
    T.legR.x = -0.2 - tuck * 1.1 - sway; T.shinR.x = 0.9 + tuck * 0.7;
    T.torso.x = -0.12 + tuck * 0.3;
    T.head.x = -0.25;
  },
  // forward dive / fast fall
  dive(c, T) {
    T.armL.x = 0.35; T.armR.x = 0.35; T.armL.z = 0.3; T.armR.z = -0.3;
    T.foreL.x = -0.1; T.foreR.x = -0.1;
    T.legL.x = 0.12; T.legR.x = 0.2; T.shinL.x = 0.15; T.shinR.x = 0.3;
    T.torso.x = -0.1; T.head.x = -0.5;
  },
  // arms spread glide
  glide(c, T) {
    const w = sin(c.time * 5) * 0.04;
    T.armL.z = 1.45 + w; T.armR.z = -1.45 - w;
    T.armL.x = 0.1; T.armR.x = 0.1;
    T.legL.x = 0.1; T.legR.x = 0.1; T.legL.z = 0.22; T.legR.z = -0.22;
    T.shinL.x = 0.1; T.shinR.x = 0.1;
    T.head.x = -0.7;
  },
  // mid-air somersault ball
  flip(c, T) {
    T.legL.x = -1.9; T.shinL.x = 2.2;
    T.legR.x = -1.9; T.shinR.x = 2.2;
    T.armL.x = -1.2; T.armR.x = -1.2; T.foreL.x = -1.6; T.foreR.x = -1.6;
    T.torso.x = 0.7; T.head.x = 0.5;
  },
  // clinging to / climbing a wall. params.climb = speed
  climb(c, T, dt) {
    c.phase += (c.params.climb || 0) * 3.2 * dt;
    const p = c.phase;
    T.armL.x = -2.4 + sin(p) * 0.45; T.armR.x = -2.4 - sin(p) * 0.45;
    T.armL.z = 0.35; T.armR.z = -0.35;
    T.foreL.x = -0.6 - sin(p) * 0.3; T.foreR.x = -0.6 + sin(p) * 0.3;
    T.legL.x = -1.0 - sin(p) * 0.45; T.shinL.x = 1.5 + sin(p) * 0.3;
    T.legR.x = -1.0 + sin(p) * 0.45; T.shinR.x = 1.5 - sin(p) * 0.3;
    T.legL.z = 0.35; T.legR.z = -0.35;
    T.head.x = -0.5;
  },
  // crouched landing / perch
  crouch(c, T) {
    T.legL.x = -1.6; T.shinL.x = 2.2;
    T.legR.x = -1.2; T.shinR.x = 2.3;
    T.torso.x = 0.55;
    T.armL.x = -0.6; T.armR.x = 0.3; T.armL.z = 0.5; T.armR.z = -0.6;
    T.foreL.x = -0.3; T.foreR.x = -0.2;
    T.head.x = -0.4;
    c._hipTarget = 0.5;
  },
  // knocked down: limbs flailing
  tumble(c, T) {
    const t = c.time * 11;
    T.armL.x = sin(t) * 1.4; T.armR.x = cos(t * 0.9) * 1.4;
    T.armL.z = 0.9; T.armR.z = -0.9;
    T.legL.x = cos(t * 0.8) * 0.9; T.legR.x = sin(t * 1.1) * 0.9;
    T.shinL.x = 0.6 + sin(t) * 0.4; T.shinR.x = 0.6 + cos(t) * 0.4;
    T.torso.x = sin(t * 0.5) * 0.3;
  },
  // lying on the ground after a crash
  down(c, T) {
    T.armL.z = 1.3; T.armR.z = -1.0; T.armL.x = -0.4; T.armR.x = 0.3;
    T.legL.x = -0.2; T.legR.x = 0.25; T.shinL.x = 0.5; T.shinR.x = 0.15;
    T.legL.z = 0.2; T.legR.z = -0.25;
  },
  cheer(c, T) {
    const b = sin(c.time * 10);
    T.armL.x = -2.8; T.armR.x = -2.8;
    T.armL.z = 0.4 + b * 0.15; T.armR.z = -0.4 - b * 0.15;
    T.foreL.x = -0.3; T.foreR.x = -0.3;
    c._hipTarget = 0.94 + Math.abs(b) * 0.06;
  },
  sit(c, T) {
    T.legL.x = -1.5; T.shinL.x = 1.5;
    T.legR.x = -1.5; T.shinR.x = 1.5;
    T.armL.x = -0.5; T.armR.x = -0.5; T.foreL.x = -0.6; T.foreR.x = -0.6;
    c._hipTarget = 0.52;
  },
};

export { POSES };
