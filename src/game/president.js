// The photo stall on Tech Tower Lawn: Georgia Tech's president, Dr. Timothy C. Lieuwen, stands by a
// camera on a tripod with Tech Tower behind him. Press E and you pose beside him; after a 3-2-1 the
// shot is framed with a caption and can be saved as a PNG to your own computer (nothing is uploaded).
//
// The likeness is built from the low-poly character (src/player/character.js) in a navy suit with a
// gold tie. Only numbers and colours describe him here: no photograph is used or shipped.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { Character } from '../player/character.js';
import { input } from '../core/input.js';

const NAME = 'Timothy C. Lieuwen';
const TITLE = 'President, Georgia Tech';
const LOOK = {
  skin: '#efc6a6',
  hair: '#7d6550', // light brown going grey
  temples: '#a59a8e',
  suit: '#1b2740',
  shirt: '#f4f4f1',
  tie: '#b3a369',
  shoes: '#151515',
  brow: '#5e4a39',
};
const CAM_DIST = 3.9; // m from the pair to the tripod camera
const CAM_H = 1.55;
const CAM_FOV = 42;
const COUNT = 3; // s of countdown

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

export class PresidentStall {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.lastBlob = null;
    this._place();
    this._buildPresident();
    this._buildStall();
    this._buildUi();
    this.spot = world.interact.add({
      x: this.px, z: this.pz, r: 3.2,
      label: 'Photo with President Lieuwen',
      enabled: () => !this.active,
      onUse: () => this.begin(),
    });
    bus.emit('map:marker', { x: this.px, z: this.pz, color: '#b3a369', size: 5, group: 'president', label: 'Photo with the President', near: true });
  }

  /** The mark in front of Tech Tower: on the lawn, the camera looking at the tower over the pair. */
  _place() {
    const w = this.world;
    const lawn = w.data.areas.find((a) => a.name === 'Tech Tower Lawn');
    const tower = w.data.buildings.find((b) => b.name === 'Tech Tower');
    let lx = 189, lz = 432;
    if (lawn) {
      lx = 0;
      lz = 0;
      const n = lawn.ring.length / 2;
      for (let i = 0; i < n; i++) {
        lx += lawn.ring[i * 2];
        lz += lawn.ring[i * 2 + 1];
      }
      lx /= n;
      lz /= n;
    }
    const tx = tower ? tower.x : 167, tz = tower ? tower.z : 368;
    // facing the camera = facing away from the tower
    const d = Math.hypot(lx - tx, lz - tz) || 1;
    this.ux = (lx - tx) / d;
    this.uz = (lz - tz) / d;
    this.heading = Math.atan2(this.ux, this.uz);
    const rx = this.uz, rz = -this.ux; // to the pair's left as the camera sees it = their right hand side
    this.rx = rx;
    this.rz = rz;
    // the pair stand 12 m short of the lawn's middle, toward the tower, on the grass beside the path
    this.mx = lx - this.ux * 12 - rx * 4;
    this.mz = lz - this.uz * 12 - rz * 4;
    this.px = this.mx - rx * 0.5;
    this.pz = this.mz - rz * 0.5;
    this.sx = this.mx + rx * 0.5; // where the player stands
    this.sz = this.mz + rz * 0.5;
    this.cx = this.mx + this.ux * CAM_DIST;
    this.cz = this.mz + this.uz * CAM_DIST;
    this.y = w.collision.groundAt(this.mx, this.mz, Infinity);
  }

  _buildPresident() {
    const L = LOOK;
    const c = new Character({ skin: L.skin, shirt: L.suit, pants: L.suit, shoes: L.shoes, hair: L.hair, pack: null });
    const m = c.meshes;
    // a suit has long sleeves
    m.foreArmL.material = lambert(L.suit);
    m.foreArmR.material = lambert(L.suit);
    // short hair swept back off the forehead (the cap would otherwise come down over the eyes)
    m.hair.rotation.x = -0.5;
    m.hair.position.z = -0.012;
    const J = c.joints;
    const add = (geo, color, parent, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, lambert(color));
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // shirt front, tie and knot, lapels, a pocket square and a name badge, on the torso's front (z ≈ 0.122)
    const vee = new THREE.BufferGeometry();
    vee.setAttribute('position', new THREE.Float32BufferAttribute([0.075, 0.6, 0, -0.075, 0.6, 0, 0, 0.32, 0], 3));
    vee.computeVertexNormals();
    add(vee, L.shirt, J.torso, 0, 0, 0.127);
    add(new THREE.BoxGeometry(0.036, 0.22, 0.01), L.tie, J.torso, 0, 0.43, 0.131);
    add(new THREE.BoxGeometry(0.03, 0.03, 0.014), L.tie, J.torso, 0, 0.565, 0.13);
    add(new THREE.BoxGeometry(0.035, 0.2, 0.008), '#131c30', J.torso, -0.06, 0.46, 0.129, 0, 0, -0.35);
    add(new THREE.BoxGeometry(0.035, 0.2, 0.008), '#131c30', J.torso, 0.06, 0.46, 0.129, 0, 0, 0.35);
    add(new THREE.BoxGeometry(0.05, 0.02, 0.008), L.tie, J.torso, -0.12, 0.47, 0.124);
    add(new THREE.BoxGeometry(0.06, 0.035, 0.006), '#ffffff', J.torso, 0.12, 0.44, 0.124);
    // face: brows, nose, ears, a smile; grey at the temples under short side-parted hair
    add(new THREE.BoxGeometry(0.038, 0.008, 0.008), L.brow, J.head, -0.045, 0.048, 0.124, 0, 0, 0.08);
    add(new THREE.BoxGeometry(0.038, 0.008, 0.008), L.brow, J.head, 0.045, 0.048, 0.124, 0, 0, -0.08);
    add(new THREE.ConeGeometry(0.016, 0.04, 6), '#e2b393', J.head, 0, -0.008, 0.136, Math.PI / 2, 0, 0);
    add(new THREE.SphereGeometry(0.024, 6, 5).scale(0.5, 1, 0.8), L.skin, J.head, -0.127, 0, 0);
    add(new THREE.SphereGeometry(0.024, 6, 5).scale(0.5, 1, 0.8), L.skin, J.head, 0.127, 0, 0);
    add(new THREE.TorusGeometry(0.027, 0.0055, 4, 10, Math.PI), '#8a4a3c', J.head, 0, -0.035, 0.122, 0, 0, Math.PI);
    add(new THREE.BoxGeometry(0.02, 0.05, 0.05), L.temples, J.head, -0.124, 0.035, 0.02);
    add(new THREE.BoxGeometry(0.02, 0.05, 0.05), L.temples, J.head, 0.124, 0.035, 0.02);
    add(new THREE.BoxGeometry(0.15, 0.03, 0.1), L.hair, J.head, 0.02, 0.135, 0.05, 0.15, 0, -0.12);
    c.group.scale.setScalar(1.03);
    c.group.position.set(this.px, this.y, this.pz);
    c.group.rotation.y = this.heading;
    c.setAnim('idle');
    this.pres = c;
    this.world.scene.add(c.group);
  }

  _buildStall() {
    const w = this.world;
    const g = new THREE.Group();
    const put = (geo, color, x, y, z, ry = 0) => {
      const mesh = new THREE.Mesh(geo, lambert(color));
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };
    // the tripod and its camera, facing the pair
    const T = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 5), lambert('#2a2a2e'));
      leg.position.set(Math.sin(a) * 0.18, 0.72, Math.cos(a) * 0.18);
      leg.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2);
      T.add(leg);
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.09), lambert('#1d1f24'));
    body.position.y = 1.5;
    T.add(body);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.08, 10), lambert('#0d0d10'));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 1.5, -0.08);
    T.add(lens);
    T.position.set(this.cx - this.mx, 0, this.cz - this.mz);
    T.rotation.y = this.heading;
    g.add(T);
    // a sign at the side so you know what's on offer
    const sx = (this.cx - this.mx) * 0.5 + this.rx * 2.6, sz = (this.cz - this.mz) * 0.5 + this.rz * 2.6;
    put(new THREE.BoxGeometry(0.06, 1.1, 0.06), '#2a2a2e', sx, 0.55, sz);
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 160;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#003057';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#b3a369';
    ctx.fillRect(0, 0, 256, 10);
    ctx.fillRect(0, 150, 256, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('PHOTO WITH', 128, 52);
    ctx.fillText('THE PRESIDENT', 128, 86);
    ctx.fillStyle = '#eaaa00';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Press E · free · take it home', 128, 124);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.03), [lambert('#003057'), lambert('#003057'), lambert('#003057'), lambert('#003057'), new THREE.MeshLambertMaterial({ map: tex }), lambert('#003057')]);
    board.position.set(sx, 1.35, sz);
    board.rotation.y = this.heading;
    board.castShadow = true;
    g.add(board);
    g.position.set(this.mx, this.y, this.mz);
    w.scene.add(g);
    this.stall = g;
    w.collision.addCircle(this.mx + sx, this.mz + sz, 0.25, this.y + 1.7, 'post');
    w.collision.addCircle(this.cx, this.cz, 0.3, this.y + 1.6, 'post');
  }

  _buildUi() {
    const root = this.world.hud.root;
    this.count = document.createElement('div');
    this.count.className = 'prescount hidden';
    root.appendChild(this.count);
    this.panel = document.createElement('div');
    this.panel.className = 'presphoto panel click hidden';
    this.panel.innerHTML = `
      <div class="pp-h">Photo with the President</div>
      <img alt="You and President Lieuwen in front of Tech Tower">
      <div class="pp-b"><button class="btn save">Save photo <kbd>Enter</kbd></button><button class="btn ghost again">Retake</button><button class="btn ghost done">Done <kbd>Esc</kbd></button></div>`;
    root.appendChild(this.panel);
    this.img = this.panel.querySelector('img');
    this.panel.querySelector('.save').addEventListener('click', () => this.save());
    this.panel.querySelector('.again').addEventListener('click', () => this.begin(true));
    this.panel.querySelector('.done').addEventListener('click', () => this.end());
  }

  /** Step up beside him and start the countdown. */
  begin(retake = false) {
    const w = this.world;
    const pl = w.player;
    const police = w.traffic?.police;
    if (!retake && this.active) return;
    if (police && police.wanted.stars > 0) {
      bus.emit('toast', { text: 'The president doesn’t pose with fugitives. Lose GTPD first.', icon: '🚓', time: 2.6 });
      return;
    }
    if (pl.modeName !== 'walk' && !pl.setMode('walk', { force: true })) return;
    this._hidePanel();
    this.active = true;
    this.t = 0;
    this.shot = false;
    pl.teleport(this.sx, this.sz, this.heading);
    pl.character.setAnim('thumbs');
    // the player's hair swept back too, so both faces are in the picture
    if (!retake) this._hairX = pl.character.meshes.hair.rotation.x;
    pl.character.meshes.hair.rotation.x = -0.5;
    this.pres.setAnim('thumbs');
    if (!retake) {
      this._fov0 = w.camera.fov;
      w.paused = true;
      w.hud.root.classList.add('photo');
      w.pausedTick = (dt) => this.tick(dt);
      if (document.pointerLockElement) document.exitPointerLock();
    }
    this.count.classList.remove('hidden');
    bus.emit('sfx', { name: 'ui' });
  }

  /** One frame of the photo session (also called directly by tests). */
  tick(dt) {
    if (!this.active) return;
    const w = this.world;
    const cam = w.camera;
    cam.fov = CAM_FOV;
    cam.updateProjectionMatrix();
    cam.position.set(this.cx, this.y + CAM_H, this.cz);
    cam.lookAt(this.mx - this.ux * 6, this.y + 1.75, this.mz - this.uz * 6);
    cam.updateMatrixWorld();
    w.player.character.update(dt);
    this.pres.update(dt);
    if (input.pressed('Escape')) {
      this.end();
      return;
    }
    if (this.shot) {
      if (input.pressed('Enter') && this.lastBlob) this.save();
      return;
    }
    this.t += dt;
    const left = Math.ceil(COUNT - this.t);
    const text = left > 0 ? String(left) : 'Go Jackets!';
    if (this.count.textContent !== text) {
      this.count.textContent = text;
      if (left > 0) bus.emit('sfx', { name: 'beep', volume: 0.5, rate: 1.4 });
    }
    if (this.t >= COUNT + 0.35) this._take();
  }

  /** Render the frame and frame it with a caption (same task as the render: no preserveDrawingBuffer). */
  _take() {
    const w = this.world;
    this.shot = true;
    this.count.classList.add('hidden');
    if (w.post) w.post.render();
    else w.renderer.render(w.scene, w.camera);
    const src = w.canvas;
    const W = src.width, H = src.height;
    const band = Math.max(48, Math.round(H * 0.13));
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H + band;
    const g = cv.getContext('2d');
    g.drawImage(src, 0, 0);
    g.fillStyle = '#003057';
    g.fillRect(0, H, W, band);
    g.fillStyle = '#b3a369';
    g.fillRect(0, H, W, Math.max(3, band * 0.06));
    const d = new Date();
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = `bold ${Math.round(band * 0.34)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    g.fillText(`With ${NAME}`, band * 0.4, H + band * 0.4);
    g.fillStyle = '#eaaa00';
    g.font = `${Math.round(band * 0.22)}px Inter, Arial, sans-serif`;
    g.fillText(`${TITLE} · Tech Tower · ${d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`, band * 0.4, H + band * 0.74);
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillText('Georgia Tech Simulator', W - band * 0.4, H + band * 0.74);
    bus.emit('sfx', { name: 'click', volume: 1 });
    w.hud.flashScreen();
    cv.toBlob((blob) => {
      if (!blob || !this.active) return;
      this.lastBlob = blob;
      if (this._url) URL.revokeObjectURL(this._url);
      this._url = URL.createObjectURL(blob);
      this.img.src = this._url;
      this.panel.classList.remove('hidden');
    }, 'image/png');
  }

  /** Download the framed photo to the player's own computer. */
  save() {
    if (!this.lastBlob) return;
    const a = document.createElement('a');
    a.href = this._url;
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    a.download = `gt-sim-president-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.png`;
    a.click();
    bus.emit('toast', { text: 'Saved to your downloads', icon: '📸', time: 2 });
    this.world.game?.progress.unlock('president');
  }

  _hidePanel() {
    this.panel.classList.add('hidden');
  }

  end() {
    if (!this.active) return;
    const w = this.world;
    this.active = false;
    this._hidePanel();
    this.count.classList.add('hidden');
    w.camera.fov = this._fov0;
    w.camera.updateProjectionMatrix();
    if (w.cameraRig) w.cameraRig.snap = true;
    w.hud.root.classList.remove('photo');
    w.pausedTick = null;
    w.paused = false;
    w.player.character.meshes.hair.rotation.x = this._hairX || 0;
    this.pres.setAnim('idle');
  }

  update(dt) {
    if (this.active) return;
    const p = this.world.player.pos;
    const d = Math.hypot(p.x - this.px, p.z - this.pz);
    this.stall.visible = this.pres.group.visible = d < 350;
    if (d > 80) return;
    // he waves you over when you come close
    this.pres.setAnim(d < 12 ? 'wave' : 'idle');
    this.pres.update(dt);
  }
}
