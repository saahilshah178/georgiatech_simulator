import * as THREE from 'three';
import { clamp } from '../../core/math.js';

// Web line visuals: a camera-facing ribbon from the hand to the anchor (a 1px THREE.Line is too
// faint), a small splat where it sticks, and the screen-space aim markers.

const SEG = 12;
const SHOOT_TIME = 0.08;
const FADE_TIME = 0.45;
const SPLAT_TIME = 1.6;

const _start = new THREE.Vector3();
const _end = new THREE.Vector3();
const _p = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _side = new THREE.Vector3();
const _look = new THREE.Vector3();

let splatGeo = null;
function getSplatGeo() {
  if (splatGeo) return splatGeo;
  // eight-armed splat, flat in its local XY plane (faces +Z)
  const s = new THREE.Shape();
  const arms = 8;
  for (let i = 0; i <= arms * 2; i++) {
    const a = (i / (arms * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.55 : 0.18;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  splatGeo = new THREE.ShapeGeometry(s);
  return splatGeo;
}

class Strand {
  constructor(scene) {
    const pos = new Float32Array((SEG + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xf7f4ea, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);

    this.splatMat = new THREE.MeshBasicMaterial({ color: 0xf7f4ea, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    this.splat = new THREE.Mesh(getSplatGeo(), this.splatMat);
    this.splat.visible = false;
    this.splat.renderOrder = 2;
    scene.add(this.splat);

    this.anchor = new THREE.Vector3();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.hand = new THREE.Vector3();
    this.state = 'off'; // off | shoot | attached | fade
    this.t = 0;
  }

  shoot(anchor, normal) {
    this.anchor.copy(anchor);
    this.normal.copy(normal);
    this.state = 'shoot';
    this.t = 0;
    this.mat.opacity = 0.95;
    this.splatMat.opacity = 0.9;
    this.splat.visible = false;
    this.mesh.visible = true;
    this.splat.position.copy(anchor).addScaledVector(normal, 0.04);
    _look.copy(this.splat.position).add(normal);
    this.splat.lookAt(_look);
  }

  release() {
    if (this.state === 'off') return;
    this.state = 'fade';
    this.t = 0;
  }

  off() {
    this.state = 'off';
    this.mesh.visible = false;
    this.splat.visible = false;
  }

  update(dt, hand, cam, slack) {
    if (this.state === 'off') return;
    this.t += dt;
    let sag = 0;
    let wave = 0;
    if (this.state === 'shoot') {
      const k = Math.min(1, this.t / SHOOT_TIME);
      this.hand.copy(hand);
      _start.copy(hand);
      _end.copy(hand).lerp(this.anchor, k);
      wave = (1 - k) * 0.5;
      if (k >= 1) this.state = 'attached';
    } else if (this.state === 'attached') {
      this.hand.copy(hand);
      _start.copy(hand);
      _end.copy(this.anchor);
      sag = Math.min(slack * 0.35, 6);
    } else {
      // released: the free end droops and the strand fades; the splat lingers a little longer
      _start.copy(this.hand);
      _end.copy(this.anchor);
      sag = Math.min(_start.distanceTo(_end) * 0.2, this.t * 9);
      this.mat.opacity = 0.95 * Math.max(0, 1 - this.t / FADE_TIME);
      this.splatMat.opacity = 0.9 * Math.max(0, 1 - this.t / SPLAT_TIME);
      if (this.t > FADE_TIME) this.mesh.visible = false;
      if (this.t > SPLAT_TIME) {
        this.off();
        return;
      }
    }
    this.splat.visible = this.state !== 'shoot';
    if (this.splat.visible) this.splat.scale.setScalar(clamp(cam.distanceTo(this.anchor) * 0.012, 0.5, 3));
    if (!this.mesh.visible) return;

    _dir.subVectors(_end, _start);
    const arr = this.posAttr.array;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      const bow = 4 * u * (1 - u);
      _p.copy(_start).addScaledVector(_dir, u);
      _p.y -= sag * bow;
      _toCam.subVectors(cam, _p);
      const dc = _toCam.length();
      _side.crossVectors(_dir, _toCam);
      const sl = _side.length();
      if (sl > 1e-6) _side.multiplyScalar(1 / sl);
      else _side.set(1, 0, 0);
      if (wave) _p.addScaledVector(_side, Math.sin(u * 9 + this.t * 60) * wave * bow);
      // thinner right in front of the lens, so in first person the line from your hand stays a line
      const w = clamp(dc * 0.005, Math.min(0.04, dc * 0.012), 0.9) * 0.5;
      const o = i * 6;
      arr[o] = _p.x + _side.x * w;
      arr[o + 1] = _p.y + _side.y * w;
      arr[o + 2] = _p.z + _side.z * w;
      arr[o + 3] = _p.x - _side.x * w;
      arr[o + 4] = _p.y - _side.y * w;
      arr[o + 5] = _p.z - _side.z * w;
    }
    this.posAttr.needsUpdate = true;
  }
}

/** Two strands: the live one and the previous one still fading out. */
export class WebLines {
  constructor(scene) {
    this.strands = [new Strand(scene), new Strand(scene)];
    this.live = null;
  }

  shoot(anchor, normal) {
    if (this.live) this.live.release();
    const [a, b] = this.strands;
    const s = a.state === 'off' ? a : b.state === 'off' ? b : a === this.live ? b : a;
    s.shoot(anchor, normal);
    this.live = s;
    return s;
  }

  release() {
    if (this.live) this.live.release();
    this.live = null;
  }

  update(dt, hand, cam, slack) {
    for (const s of this.strands) s.update(dt, hand, cam, s === this.live ? slack : 0);
  }

  clear() {
    for (const s of this.strands) s.off();
    this.live = null;
  }
}

function markerTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  g.lineCap = 'round';
  const stroke = (color, w) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  };
  if (kind === 'swing') {
    // gold ring with four ticks
    g.beginPath();
    g.arc(0, 0, 17, 0, Math.PI * 2);
    stroke('rgba(0,0,0,0.45)', 7);
    stroke('#EAAA00', 3.5);
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      g.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
      g.lineTo(Math.cos(a) * 29, Math.sin(a) * 29);
    }
    stroke('rgba(0,0,0,0.45)', 6);
    stroke('#ffffff', 3);
    g.beginPath();
    g.arc(0, 0, 3, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
  } else {
    // zip: white diamond with a navy outline
    g.beginPath();
    g.moveTo(0, -20); g.lineTo(20, 0); g.lineTo(0, 20); g.lineTo(-20, 0); g.closePath();
    stroke('#003057', 7);
    stroke('#ffffff', 3);
    g.beginPath();
    g.moveTo(0, -8); g.lineTo(0, 8); g.moveTo(-8, 0); g.lineTo(8, 0);
    stroke('#B3A369', 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Screen-space aim marker (constant pixel size, drawn on top). */
export class TargetMarker {
  constructor(scene, kind, size = 0.045) {
    this.mat = new THREE.SpriteMaterial({ map: markerTexture(kind), depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, opacity: 0 });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.renderOrder = 1000;
    this.sprite.visible = false;
    this.size = size;
    this.sprite.scale.setScalar(size);
    scene.add(this.sprite);
    this.on = false;
    this.t = 0;
  }

  show(x, y, z) {
    this.on = true;
    this.sprite.position.set(x, y, z);
  }

  hide() {
    this.on = false;
  }

  update(dt) {
    this.t += dt;
    const o = this.mat.opacity;
    const target = this.on ? 0.9 : 0;
    this.mat.opacity = o + (target - o) * Math.min(1, dt * 12);
    this.sprite.visible = this.mat.opacity > 0.02;
    if (this.sprite.visible) this.sprite.scale.setScalar(this.size * (1 + Math.sin(this.t * 6) * 0.08));
  }
}
