import * as THREE from 'three';

// The companion web drone. Most of campus is three or four storeys, too low for a decent arc, so
// when no roof edge or tree is in reach the drone parks itself where a taller building would have
// been and the web sticks to it. The rest of the time it tags along above the hero.

const _c = new THREE.Color();

function box(parts, w, h, d, x, y, z, color, yaw = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (yaw) g.rotateY(yaw);
  g.translate(x, y, z);
  paint(g, color);
  parts.push(g);
}

function disc(parts, r, h, x, y, z, color) {
  const g = new THREE.CylinderGeometry(r, r, h, 10);
  g.translate(x, y, z);
  paint(g, color);
  parts.push(g);
}

function paint(g, color) {
  _c.set(color);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = _c.r;
    a[i * 3 + 1] = _c.g;
    a[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

function merge(parts) {
  let count = 0;
  let idx = 0;
  for (const g of parts) {
    count += g.attributes.position.count;
    idx += g.index.count;
  }
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const index = new Uint16Array(idx);
  let vo = 0;
  let io = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    col.set(g.attributes.color.array, vo * 3);
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i++) index[io + i] = ix[i] + vo;
    vo += g.attributes.position.count;
    io += ix.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

export class WebDrone {
  constructor(scene) {
    const body = [];
    box(body, 0.62, 0.2, 0.86, 0, 0, 0, '#e9b93c'); // gold shell
    box(body, 0.64, 0.07, 0.3, 0, 0.02, 0.1, '#16233f'); // navy stripe
    box(body, 0.3, 0.12, 0.2, 0, -0.02, 0.44, '#16233f'); // camera pod
    box(body, 1.5, 0.06, 0.1, 0, 0.04, 0, '#2a2f38', Math.PI / 4); // arms
    box(body, 1.5, 0.06, 0.1, 0, 0.04, 0, '#2a2f38', -Math.PI / 4);
    box(body, 0.1, 0.34, 0.1, 0, -0.26, 0, '#cfd3d8'); // web spool the line sticks to
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      disc(body, 0.07, 0.12, sx * 0.53, 0.1, sz * 0.53, '#2a2f38');
      box(body, 0.05, 0.2, 0.05, sx * 0.3, -0.16, sz * 0.36, '#2a2f38'); // skids
    }
    this.mesh = new THREE.Mesh(merge(body), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.mesh.name = 'web-drone';
    this.mesh.visible = false;

    const rot = [];
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) disc(rot, 0.36, 0.015, sx * 0.53, 0.18, sz * 0.53, '#dfe6ee');
    this.rotors = new THREE.Mesh(merge(rot), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }));
    this.mesh.add(this.rotors);
    scene.add(this.mesh);

    this.pos = this.mesh.position;
    this.target = new THREE.Vector3();
    this.holding = false; // true while a web hangs from it
    this.t = 0;
  }

  /** Dart to an anchor point and hold there. */
  hold(x, y, z) {
    this.holding = true;
    this.target.set(x, y + 0.42, z);
  }

  /** The web let go: back to tagging along. */
  free() {
    this.holding = false;
  }

  show(x, y, z) {
    if (this.mesh.visible) return;
    this.mesh.visible = true;
    this.pos.set(x, y + 6, z);
  }

  hide() {
    this.mesh.visible = false;
    this.holding = false;
  }

  /** (px,py,pz): hero position, (fx,fz): the view's forward (it tags along up and to the right of it). */
  update(dt, px, py, pz, fx, fz) {
    if (!this.mesh.visible) return;
    this.t += dt;
    // off to the side, so it never sits between the camera and the crosshair
    if (!this.holding) this.target.set(px - fx * 1.2 - fz * 2.6, py + 3.8 + Math.sin(this.t * 2.1) * 0.15, pz - fz * 1.2 + fx * 2.6);
    const k = 1 - Math.exp(-(this.holding ? 26 : 5) * dt);
    const dx = this.target.x - this.pos.x;
    const dz = this.target.z - this.pos.z;
    this.pos.x += dx * k;
    this.pos.y += (this.target.y - this.pos.y) * k;
    this.pos.z += dz * k;
    // lean into the move, face the way the hero is heading
    this.mesh.rotation.set(THREE.MathUtils.clamp(dz * 0.06, -0.5, 0.5), Math.atan2(fx, fz), THREE.MathUtils.clamp(-dx * 0.06, -0.5, 0.5));
    this.rotors.material.opacity = 0.3 + 0.12 * Math.sin(this.t * 70);
  }
}
