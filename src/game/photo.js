// Photo mode (P): the world freezes on the frame you pressed it, the HUD hides, and a free-fly
// camera takes over.
// WASD move · mouse look (drag or pointer lock) · Q/E down/up · Shift faster · wheel = FOV.
import * as THREE from 'three';
import { bus } from '../core/events.js';
import { input, requestPointerLock } from '../core/input.js';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class PhotoMode {
  constructor(world, hud, onExit) {
    this.world = world;
    this.hud = hud;
    this.onExit = onExit;
    this.active = false;
    this.yaw = 0;
    this.pitch = 0;
    this._mdx = 0;
    this._mdy = 0;
    this._drag = false;

    this.bar = document.createElement('div');
    this.bar.className = 'photobar panel click hidden';
    this.bar.innerHTML = `
      <span class="pt">📸 Photo mode</span>
      <span class="ph"><kbd>WASD</kbd> fly <kbd>Q</kbd>/<kbd>E</kbd> down/up <kbd>Shift</kbd> fast · wheel = zoom</span>
      <label class="fov">FOV <input type="range" min="20" max="100" value="60"></label>
      <button class="btn save">Save photo</button>
      <button class="btn ghost exit">Exit</button>`;
    hud.root.appendChild(this.bar);
    this.fovInput = this.bar.querySelector('input');
    this.fovInput.addEventListener('input', () => this._setFov(+this.fovInput.value));
    this.bar.querySelector('.save').addEventListener('click', () => this.save());
    this.bar.querySelector('.exit').addEventListener('click', () => this.exit());

    const canvas = world.canvas;
    window.addEventListener('mousemove', (e) => {
      if (!this.active || !(input.pointerLocked || this._drag)) return;
      this._mdx += e.movementX || 0;
      this._mdy += e.movementY || 0;
    });
    canvas.addEventListener('mousedown', () => {
      if (this.active) this._drag = true;
    });
    window.addEventListener('mouseup', () => (this._drag = false));
    canvas.addEventListener('wheel', (e) => {
      if (this.active) this._setFov(this.world.camera.fov + Math.sign(e.deltaY) * 3);
    }, { passive: true });
    // touch: one-finger drag looks around
    let tx = 0, ty = 0;
    canvas.addEventListener('touchstart', (e) => {
      if (!this.active) return;
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (!this.active) return;
      const t = e.touches[0];
      this._mdx += (t.clientX - tx) * 1.5;
      this._mdy += (t.clientY - ty) * 1.5;
      tx = t.clientX;
      ty = t.clientY;
    }, { passive: true });
  }

  _setFov(f) {
    const cam = this.world.camera;
    cam.fov = Math.max(20, Math.min(100, f));
    cam.updateProjectionMatrix();
    this.fovInput.value = String(Math.round(cam.fov));
  }

  enter() {
    if (this.active) return;
    const w = this.world;
    this.active = true;
    w.paused = true;
    this._fov0 = w.camera.fov;
    _euler.setFromQuaternion(w.camera.quaternion);
    this.yaw = _euler.y;
    this.pitch = _euler.x;
    this.hud.root.classList.add('photo');
    this.bar.classList.remove('hidden');
    this.fovInput.value = String(Math.round(w.camera.fov));
    if (!w.isMobile) requestPointerLock(w.canvas);
    this._last = performance.now();
    const tick = () => {
      if (!this.active) return;
      requestAnimationFrame(tick);
      const now = performance.now();
      this.fly(Math.min(0.05, (now - this._last) / 1000));
      this._last = now;
    };
    requestAnimationFrame(tick);
  }

  /** Move the free camera (also callable directly from tests). */
  fly(dt) {
    const cam = this.world.camera;
    const sens = this.world.cameraRig?.sensitivity ?? 0.0026;
    this.yaw -= this._mdx * sens;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - this._mdy * sens));
    this._mdx = this._mdy = 0;
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.quaternion.setFromEuler(_euler);
    const sp = (input.sprint ? 40 : 10) * dt;
    cam.getWorldDirection(_fwd);
    _right.crossVectors(_fwd, cam.up).normalize();
    const ay = input.axisY, ax = input.axisX;
    cam.position.addScaledVector(_fwd, ay * sp).addScaledVector(_right, ax * sp);
    if (input.down('KeyE')) cam.position.y += sp;
    if (input.down('KeyQ')) cam.position.y -= sp;
    const floor = this.world.collision.groundAt(cam.position.x, cam.position.z, cam.position.y + 1) + 0.3;
    if (cam.position.y < floor) cam.position.y = floor;
    cam.updateMatrixWorld();
  }

  /** Render one frame and save it (must happen in the same task: no preserveDrawingBuffer). */
  save() {
    const w = this.world;
    if (w.post) w.post.render();
    else w.renderer.render(w.scene, w.camera);
    w.canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const d = new Date();
      a.download = `gt-sim-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${d.getHours()}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
    bus.emit('sfx', { name: 'click' });
    this.hud.flashScreen('white');
    w.game?.progress.unlock('shutterbug');
  }

  exit() {
    if (!this.active) return;
    const w = this.world;
    this.active = false;
    this.hud.root.classList.remove('photo');
    this.bar.classList.add('hidden');
    w.camera.fov = this._fov0;
    w.camera.updateProjectionMatrix();
    if (w.cameraRig) w.cameraRig.snap = true;
    w.paused = false;
    this.onExit?.();
  }
}
