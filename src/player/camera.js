import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, wrapAngle } from '../core/math.js';
import { input } from '../core/input.js';

// Third-person chase camera. Mouse orbits; when the mouse is idle it eases back behind the player.
// Each player mode supplies a profile: { dist, height, fov, follow (0..1 auto-align strength), pitch }.

const DEFAULT_PROFILE = { dist: 6.5, height: 1.9, fov: 62, follow: 0.5, pitch: 0.28, fovSpeed: 0.45, maxFov: 92 };
const _target = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = Math.PI; // orbit angle: camera sits at -forward(yaw) from the player
    this.pitch = 0.28;
    this.dist = 6.5;
    this.height = 1.9;
    this.fov = 62;
    this.zoom = 1;
    this.idle = 10;
    this.shake = 0;
    this.roll = 0;
    this.targetRoll = 0;
    this.sensitivity = 0.0026;
    this.invertY = false;
    this.snap = true;
    this._pos = new THREE.Vector3();
    this.freeCam = false; // photo mode
    this._clearDist = 6.5;
  }

  /** Direction the camera is looking in the ground plane (unit x,z). */
  forward(out) {
    out.x = Math.sin(this.yaw);
    out.z = Math.cos(this.yaw);
    return out;
  }

  addShake(amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  update(dt, player) {
    const profile = { ...DEFAULT_PROFILE, ...(player.mode?.camera || {}) };
    const m = input.mouse;
    if (m.dx !== 0 || m.dy !== 0) {
      this.yaw = wrapAngle(this.yaw - m.dx * this.sensitivity);
      this.pitch = clamp(this.pitch + m.dy * this.sensitivity * (this.invertY ? -1 : 1), -1.25, 1.35);
      this.idle = 0;
    } else {
      this.idle += dt;
    }
    if (m.wheel) this.zoom = clamp(this.zoom * (1 + m.wheel * 0.12), 0.45, 3.2);

    // auto-align behind the direction of travel when the player is not steering the camera
    const speed = player.speed;
    const follow = profile.follow;
    if (follow > 0 && speed > 1.2) {
      const wait = input.pointerLocked ? 1.6 : 0.5;
      if (this.idle > wait) {
        const travelYaw = profile.followVelocity && speed > 2 ? Math.atan2(player.vel.x, player.vel.z) : player.heading;
        const rate = follow * clamp(speed / 6, 0.3, 2.2) * clamp((this.idle - wait) * 1.5, 0, 1);
        this.yaw = dampAngle(this.yaw, travelYaw, rate * 2.2, dt);
        this.pitch = damp(this.pitch, profile.pitch, rate * 1.2, dt);
      }
    }

    const snap = this.snap;
    this.dist = snap ? profile.dist : damp(this.dist, profile.dist, 3, dt);
    this.height = snap ? profile.height : damp(this.height, profile.height, 4, dt);
    const targetFov = Math.min(profile.maxFov, profile.fov + speed * profile.fovSpeed);
    this.fov = snap ? targetFov : damp(this.fov, targetFov, 3.5, dt);
    this.snap = false;
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    // orbit position
    _target.copy(player.pos);
    _target.y += this.height + (player.cameraLift || 0);
    const d = this.dist * this.zoom;
    const cp = Math.cos(this.pitch);
    _dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    // keep the camera out of buildings and above the ground
    let dd = d;
    const hit = this.world.collision.raycast(_target, _dir, d + 0.4, true);
    if (hit) dd = Math.max(0.6, hit.dist - 0.4);
    // pull in instantly when something blocks the view, ease back out afterwards
    if (snap || dd < this._clearDist) this._clearDist = dd;
    else this._clearDist = damp(this._clearDist, dd, 5, dt);
    dd = this._clearDist;
    _desired.copy(_target).addScaledVector(_dir, dd);
    const floor = this.world.collision.groundAt(_desired.x, _desired.z, _desired.y + 2) + 0.35;
    if (_desired.y < floor) _desired.y = floor;

    this._pos.copy(_desired);
    this.camera.position.copy(this._pos);
    if (this.shake > 0.001) {
      const s = this.shake * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.shake = damp(this.shake, 0, 5, dt);
    }
    _look.copy(_target);
    this.camera.lookAt(_look);
    this.roll = damp(this.roll, this.targetRoll, 4, dt);
    if (Math.abs(this.roll) > 0.0005) this.camera.rotateZ(this.roll);
  }
}
