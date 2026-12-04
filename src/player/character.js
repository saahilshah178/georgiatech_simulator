import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

  // ── avatar pieces (all in the head / torso / hips joint frames) ──
  const cap = (r, theta) => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, theta);
  GEO.hairCap = {
    short: GEO.hair,
    buzz: cap(0.129, Math.PI * 0.5).scale(1, 1.08, 1.05),
    curly: new THREE.IcosahedronGeometry(0.152, 1).scale(1.02, 0.86, 1).translate(0, 0.045, -0.03),
  };
  GEO.hairExtra = {
    long: new THREE.CapsuleGeometry(0.1, 0.16, 2, 8).scale(1.32, 1, 0.5).translate(0, -0.1, -0.085),
    ponytail: new THREE.CapsuleGeometry(0.042, 0.15, 2, 6).rotateX(0.45).translate(0, -0.04, -0.165),
    bun: new THREE.IcosahedronGeometry(0.066, 1).translate(0, 0.125, -0.085),
  };
  GEO.face = mergeGeometries([
    new THREE.CircleGeometry(0.016, 8).translate(-0.045, 0.018, 0.122),
    new THREE.CircleGeometry(0.016, 8).translate(0.045, 0.018, 0.122),
  ]);
  GEO.cap = mergeGeometries([
    cap(0.141, Math.PI * 0.5).scale(1, 0.72, 1.04).translate(0, 0.035, 0),
    new THREE.CylinderGeometry(0.105, 0.105, 0.014, 14).scale(1, 1, 0.82).translate(0, 0.04, 0.14),
  ]);
  GEO.glasses = mergeGeometries([
    new THREE.TorusGeometry(0.03, 0.0065, 4, 12).translate(-0.046, 0.02, 0.128),
    new THREE.TorusGeometry(0.03, 0.0065, 4, 12).translate(0.046, 0.02, 0.128),
    new THREE.BoxGeometry(0.034, 0.007, 0.007).translate(0, 0.026, 0.13),
    new THREE.BoxGeometry(0.007, 0.007, 0.12).translate(-0.118, 0.022, 0.07),
    new THREE.BoxGeometry(0.007, 0.007, 0.12).translate(0.118, 0.022, 0.07),
  ]);
  GEO.headphones = mergeGeometries([
    new THREE.TorusGeometry(0.146, 0.014, 5, 16, Math.PI).translate(0, 0.02, 0),
    new THREE.CylinderGeometry(0.046, 0.046, 0.04, 12).rotateZ(Math.PI / 2).translate(-0.142, 0.01, 0),
    new THREE.CylinderGeometry(0.046, 0.046, 0.04, 12).rotateZ(Math.PI / 2).translate(0.142, 0.01, 0),
  ]);
  GEO.hood = new THREE.TorusGeometry(0.12, 0.05, 6, 14).rotateX(Math.PI / 2 - 0.35).translate(0, 0.6, -0.06);
  GEO.trim = mergeGeometries([
    new THREE.TorusGeometry(0.085, 0.016, 4, 14).rotateX(Math.PI / 2).translate(0, 0.585, 0.01),
    new THREE.BoxGeometry(0.15, 0.17, 0.012).translate(0, 0.33, -0.124),
    new THREE.BoxGeometry(0.09, 0.1, 0.012).translate(0.07, 0.4, 0.122),
  ]);
  GEO.skirt = new THREE.CylinderGeometry(0.175, 0.255, 0.3, 14).translate(0, -0.12, 0);
  return GEO;
}

export const OUTFITS = {
  student: { skin: '#e2b08a', shirt: '#b3a369', pants: '#2c3e5a', shoes: '#f2f2f2', hair: '#3b2a1e', pack: '#003057' },
  // original web-slinging suit in Tech white & gold with a navy mask
  hero: { skin: '#f3f1ea', shirt: '#f3f1ea', pants: '#b3a369', shoes: '#003057', hair: '#003057', pack: null, mask: '#003057', accent: '#b3a369' },
};

/** Everything the avatar editor can choose from. Colours are CSS hex strings. */
export const AVATAR_OPTIONS = {
  skin: ['#f7dcc6', '#efc4a2', '#e2b08a', '#c98f63', '#a86c45', '#7d4c2e', '#5a3520', '#3c2417'],
  hair: ['none', 'buzz', 'short', 'curly', 'long', 'ponytail', 'bun'],
  hairColor: ['#14100d', '#3b2a1e', '#6a4428', '#a8743f', '#e0bf7a', '#b5552f', '#a4a9ae', '#f1ede4', '#2e5fb3', '#c6418a'],
  top: ['tee', 'longsleeve', 'hoodie', 'jersey'],
  topColor: ['#b3a369', '#eaaa00', '#003057', '#f4f4f1', '#1d1f24', '#7c1f2c', '#2f6b4f', '#5b86c8', '#d0643c', '#7d5ba6', '#e98fae', '#8f98a3'],
  bottom: ['jeans', 'shorts', 'skirt'],
  bottomColor: ['#2c3e5a', '#5276a3', '#1d1f24', '#c9b48a', '#5b5f66', '#003057', '#b3a369', '#f2f2f2', '#6b3e2e'],
  shoes: ['#f2f2f2', '#1d1f24', '#b3a369', '#eaaa00', '#003057', '#c8453b', '#6b4a2f', '#5b86c8'],
  accColor: ['#003057', '#b3a369', '#eaaa00', '#f4f4f1', '#1d1f24', '#c8453b', '#2f6b4f', '#7d5ba6'],
};

/** The look the student outfit had before avatars existed. */
export const DEFAULT_AVATAR = {
  skin: '#e2b08a', hair: 'short', hairColor: '#3b2a1e',
  top: 'tee', topColor: '#b3a369', bottom: 'jeans', bottomColor: '#2c3e5a', shoes: '#f2f2f2',
  backpack: true, packColor: '#003057', cap: false, capColor: '#003057', glasses: false, headphones: false,
};

const HEX = /^#[0-9a-f]{6}$/i;
/** A complete, valid avatar config from anything (missing / bad fields fall back to the default). */
export function normalizeAvatar(cfg) {
  const out = { ...DEFAULT_AVATAR };
  if (!cfg || typeof cfg !== 'object') return out;
  for (const k in DEFAULT_AVATAR) {
    const v = cfg[k];
    const d = DEFAULT_AVATAR[k];
    if (typeof d === 'boolean') {
      if (typeof v === 'boolean') out[k] = v;
    } else if (AVATAR_OPTIONS[k] && !String(d).startsWith('#')) {
      if (AVATAR_OPTIONS[k].includes(v)) out[k] = v;
    } else if (typeof v === 'string' && HEX.test(v)) out[k] = v;
  }
  return out;
}

const darker = (hex, f) => `#${new THREE.Color(hex).multiplyScalar(f).getHexString()}`;
const isLight = (hex) => {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.55;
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
    // avatar pieces: hidden until an avatar (or outfit) asks for them
    const extra = (name, geo, parent) => {
      const m = mk(geo, '#000000');
      m.visible = false;
      parent.add(m);
      this.meshes[name] = m;
    };
    extra('hairExtra', g.hairExtra.long, J.head);
    this.meshes.hairExtra.position.y = 0.012;
    extra('face', g.face, J.head);
    this.meshes.face.castShadow = false;
    extra('cap', g.cap, J.head);
    extra('glasses', g.glasses, J.head);
    extra('headphones', g.headphones, J.head);
    extra('hood', g.hood, J.torso);
    extra('trim', g.trim, J.torso);
    extra('skirt', g.skirt, J.hips);
    this.avatar = null;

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
    // something held in the right fist (a racket, a paddle, a bat), built on first use
    this.held = new THREE.Group();
    this.held.position.y = -0.29;
    J.foreR.add(this.held);
    this.heldKind = null;
    this._heldParts = {};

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
    // head turn toward where the player looks (radians, relative to the body); added on top of any pose
    this.look = { yaw: 0, pitch: 0 };
    this._t = {};
    for (const j of JOINTS) this._t[j] = { x: 0, y: 0, z: 0 };
    this._hipY = 0.94;
    this.time = Math.random() * 10;
    this.outfitName = 'student';
    this.setOutfit(outfit);
  }

  /** Customise the look (see AVATAR_OPTIONS). The 'student' outfit shows it; the hero suit is worn over it. */
  applyAvatar(config) {
    this.avatar = normalizeAvatar(config);
    this.setOutfit(this.outfitName);
    return this.avatar;
  }

  setOutfit(outfit) {
    if (typeof outfit === 'string') {
      this.outfitName = outfit;
      if (outfit === 'student' && this.avatar) {
        this._applyAvatarLook(this.avatar);
        return;
      }
      outfit = OUTFITS[outfit];
    }
    const m = this.meshes;
    const set = (mesh, c) => { mesh.material = mat(c); };
    // a plain outfit: no avatar extras, except the hairdo poking out of the hero mask
    for (const k of ['cap', 'glasses', 'headphones', 'hood', 'trim', 'skirt']) m[k].visible = false;
    m.face.visible = !outfit.mask;
    set(m.face, '#1c1a1d');
    const style = this.avatar?.hair;
    m.hairExtra.visible = !!(outfit.mask && GEO.hairExtra[style]);
    if (m.hairExtra.visible) {
      m.hairExtra.geometry = GEO.hairExtra[style];
      set(m.hairExtra, this.avatar.hairColor);
    }
    m.hair.geometry = GEO.hair;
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

  _applyAvatarLook(a) {
    const m = this.meshes;
    const set = (mesh, c) => { mesh.material = mat(c); };
    const skin = a.skin;
    // hair: a cap shape plus an optional extra piece (long / ponytail / bun); a cap squashes curls
    const capStyle = a.hair === 'none' ? null : a.hair === 'buzz' || (a.hair === 'curly' && !a.cap) ? a.hair : 'short';
    m.hair.visible = !!capStyle;
    if (capStyle) {
      m.hair.geometry = GEO.hairCap[capStyle];
      set(m.hair, a.hairColor);
    }
    m.hairExtra.visible = !!GEO.hairExtra[a.hair];
    if (m.hairExtra.visible) {
      m.hairExtra.geometry = GEO.hairExtra[a.hair];
      set(m.hairExtra, a.hairColor);
    }
    set(m.head, skin);
    m.face.visible = true;
    set(m.face, '#1c1a1d');
    this.eyes.visible = false;
    // top
    const sleeves = a.top === 'longsleeve' || a.top === 'hoodie';
    set(m.torso, a.topColor);
    set(m.upperArmL, a.top === 'jersey' ? skin : a.topColor);
    set(m.upperArmR, a.top === 'jersey' ? skin : a.topColor);
    set(m.foreArmL, sleeves ? a.topColor : skin);
    set(m.foreArmR, sleeves ? a.topColor : skin);
    set(m.handL, skin);
    set(m.handR, skin);
    m.hood.visible = a.top === 'hoodie';
    if (m.hood.visible) set(m.hood, darker(a.topColor, 0.86));
    m.trim.visible = a.top === 'jersey';
    if (m.trim.visible) set(m.trim, isLight(a.topColor) ? '#003057' : '#f4f4f1');
    // bottoms
    const legs = a.bottom === 'jeans' ? a.bottomColor : skin;
    set(m.hips, a.bottomColor);
    set(m.thighL, a.bottom === 'skirt' ? skin : a.bottomColor);
    set(m.thighR, a.bottom === 'skirt' ? skin : a.bottomColor);
    set(m.shinL, legs);
    set(m.shinR, legs);
    m.skirt.visible = a.bottom === 'skirt';
    if (m.skirt.visible) set(m.skirt, a.bottomColor);
    set(m.footL, a.shoes);
    set(m.footR, a.shoes);
    // accessories
    m.pack.visible = a.backpack;
    set(m.pack, a.packColor);
    m.cap.visible = a.cap;
    set(m.cap, a.capColor);
    m.glasses.visible = a.glasses;
    set(m.glasses, '#15181d');
    m.headphones.visible = a.headphones;
    set(m.headphones, '#22252b');
  }

  /** World position of a hand (for web lines / handlebars). side: 'L' | 'R'. */
  handWorld(side, out) {
    const el = side === 'L' ? this.joints.foreL : this.joints.foreR;
    out.set(0, -0.28, 0);
    return el.localToWorld(out);
  }

  /** Hold a racket, paddle or bat in the right hand (null: empty-handed). */
  hold(kind) {
    if (kind === this.heldKind) return;
    this.heldKind = kind;
    for (const g of Object.values(this._heldParts)) g.visible = false;
    if (!kind) return;
    let g = this._heldParts[kind];
    if (!g) {
      g = this._heldParts[kind] = heldGeometry(kind);
      this.held.add(g);
    }
    g.visible = true;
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
    // a swing, a kick or a shot laid over whatever the legs are doing (pickup games)
    if (this.overlay) this.overlay(this, T, dt);
    const lk = this.look;
    if (lk.yaw || lk.pitch) {
      T.head.y += lk.yaw * 0.65;
      T.torso.y += lk.yaw * 0.35;
      T.head.x += lk.pitch;
    }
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

/** The held items, in the forearm's frame below the fist: the grip in the hand, the head beyond. */
function heldGeometry(kind) {
  const g = new THREE.Group();
  const part = (geo, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  if (kind === 'racket') {
    part(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 6), '#1c1c1c', 0, -0.06, 0);
    part(new THREE.TorusGeometry(0.13, 0.014, 4, 14).scale(0.88, 1.2, 1), '#d8d8d8', 0, -0.38, 0);
    part(new THREE.CylinderGeometry(0.12, 0.12, 0.006, 14).rotateX(Math.PI / 2).scale(0.86, 1.17, 1), '#f0f2ea', 0, -0.38, 0);
  } else if (kind === 'paddle') {
    part(new THREE.BoxGeometry(0.025, 0.1, 0.03), '#8a5a2b', 0, -0.03, 0);
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 14).rotateX(Math.PI / 2), '#b0242a', 0, -0.15, 0);
  } else if (kind === 'bat') {
    // gripped in the fist, the barrel out past the thumb
    const b = new THREE.CylinderGeometry(0.036, 0.02, 0.84, 8).translate(0, 0.38, 0).rotateX(Math.PI / 2 - 0.25);
    part(b, '#c99a5e', 0, 0, 0.02);
  }
  return g;
}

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
  // a friendly wave with the right hand
  wave(c, T) {
    const b = sin(c.time * 7);
    T.armL.z = 0.1; T.armL.x = 0.04; T.foreL.x = -0.12;
    T.armR.z = -2.35; T.armR.x = -0.25;
    T.foreR.z = b * 0.35; T.foreR.x = -0.5;
    T.head.z = -0.06;
  },
  // posing for a photo: thumbs up in front of the chest, the other arm relaxed
  thumbs(c, T) {
    T.armL.z = 0.1; T.armL.x = 0.04; T.foreL.x = -0.15;
    T.armR.x = -0.55; T.armR.z = -0.25;
    T.foreR.x = -1.9; T.foreR.y = 0.3;
    T.head.z = 0.05;
  },
  sit(c, T) {
    T.legL.x = -1.5; T.shinL.x = 1.5;
    T.legR.x = -1.5; T.shinR.x = 1.5;
    T.armL.x = -0.5; T.armR.x = -0.5; T.foreL.x = -0.6; T.foreR.x = -0.6;
    c._hipTarget = 0.52;
  },
};

export { POSES };
