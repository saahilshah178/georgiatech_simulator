import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Helpers for low-poly vehicle models: parts are coloured per vertex and merged so a whole
// rigid piece (body, wheel, fork ...) is a single draw call with one shared material.

/** Shared vertex-colour material for every vehicle. */
export const VCOL = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

export class PartBuilder {
  constructor() {
    this.parts = [];
  }

  /**
   * Add a geometry (it is cloned) with a colour and an optional transform.
   * t: { p:[x,y,z], r:[rx,ry,rz], s:[sx,sy,sz] | number }
   */
  add(geo, color, t = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    const s = t.s == null ? 1 : t.s;
    if (typeof s === 'number') _s.set(s, s, s);
    else _s.set(s[0], s[1], s[2]);
    _e.set(t.r ? t.r[0] : 0, t.r ? t.r[1] : 0, t.r ? t.r[2] : 0);
    _q.setFromEuler(_e);
    _p.set(t.p ? t.p[0] : 0, t.p ? t.p[1] : 0, t.p ? t.p[2] : 0);
    g.applyMatrix4(_m.compose(_p, _q, _s));
    // color null keeps the geometry's own vertex colours (e.g. a pre-built wheel)
    if (color != null) this._paint(g, color);
    this.parts.push(g);
    return this;
  }

  /** Box from min/max corners. */
  box(x0, y0, z0, x1, y1, z1, color) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    return this.add(g, color, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  }

  /** Cylinder (tube) between two points. */
  tube(a, b, r, color, seg = 6) {
    _dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _dir.length();
    let g = new THREE.CylinderGeometry(r, r, len, seg, 1);
    g = g.toNonIndexed();
    g.deleteAttribute('uv');
    _q.setFromUnitVectors(_up, _dir.normalize());
    _p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    g.applyMatrix4(_m.compose(_p, _q, _s.set(1, 1, 1)));
    this._paint(g, color);
    this.parts.push(g);
    return this;
  }

  _paint(g, color) {
    _c.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  geometry() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    g.computeBoundingSphere();
    return g;
  }

  mesh(material = VCOL, shadow = true) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = shadow;
    return m;
  }
}

/** Radial soft-light texture for the Wreck's headlight pool. */
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,235,180,1)');
  g.addColorStop(0.45, 'rgba(255,220,150,0.45)');
  g.addColorStop(1, 'rgba(255,210,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
