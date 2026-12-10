import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, wrapAngle } from '../core/math.js';
import { input } from '../core/input.js';
import { bus } from '../core/events.js';

// Player camera: third-person orbit or first person (F, or V). The mouse / trackpad owns the view: yaw is
// free all the way round, pitch goes from looking up past the player to straight down, and nothing
// re-centres it unless the player opts in (settings.autoCenter, vehicles only, after a few idle
// seconds). The view direction always comes from yaw / pitch, so looking up from a low camera works.
//
// A mode's `camera` profile: { dist, height, fov, pitch, fovSpeed, maxFov, eye: {y, z}, vehicle, firstPerson }
//   pitch      the angle auto-centre eases back to
//   eye        first-person eye offset in the player's local frame (default y 1.62, z 0.1; rides may add x)
//   vehicle    true for rides: auto-centre may apply, and in first person the view turns with the ride
//   firstPerson false = this mode always uses the third-person view (e.g. tumbling)
//   pitchMax   how far the view may tip down (default PITCH_MAX)
//
// Indoors (world.interiors.room, on foot) a closer profile takes over so the camera stays in the room
// and below its ceiling; a room's spec may adjust it with `camera: {dist, height, fov}`.

const DEFAULT_PROFILE = { dist: 6.5, height: 1.9, fov: 62, pitch: 0.28, fovSpeed: 0.45, maxFov: 92, eye: null, vehicle: false, firstPerson: true, pitchMax: undefined, maxZoom: undefined };
const DEFAULT_EYE = { y: 1.62, z: 0.1 };
const PITCH_MIN = -1.3; // third person: camera low, looking up past the player
const PITCH_MAX = 1.48; // looking almost straight down
const FP_PITCH = 1.5;
const LOW = -0.12; // below this pitch the camera stops orbiting lower and slides in toward the player
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 3;
const AUTO_CENTER_WAIT = 3;
const NEAR_TP = 0.3;
const NEAR_FP = 0.1;
const NEAR_IN = 0.2; // third person indoors: the camera may sit close to a wall
const INDOOR = { height: 1.6, fov: 66, pitchMax: 0.85, maxZoom: 1.3 };
const HIDDEN_LAYER = 1; // the player's own body in first person: a layer the camera does not render
const STORE_KEY = 'gtsim.camera';

const _target = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _eye = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = Math.PI; // the view's heading: camera looks along (sin yaw, cos yaw)
    this.pitch = 0.28; // + = camera above the player looking down
    this.dist = 6.5;
    this.height = 1.9;
    this.fov = 62;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.firstPerson = false;
    this.idle = 10;
    this.shake = 0;
    this.roll = 0;
    this.targetRoll = 0;
    this.sensitivity = 0.0026;
    this.invertY = false;
    this.snap = true;
    this.freeCam = false; // photo mode
    this._clearDist = 6.5;
    this._profile = { ...DEFAULT_PROFILE };
    this._lastHeading = 0;
    this._lastMode = null;
    this._fpActive = false;
    this._saveT = 0;
    camera.rotation.order = 'YXZ';
    this._hideMesh = (o) => o.layers.set(HIDDEN_LAYER);
    this._showMesh = (o) => o.layers.set(0);
    this._load();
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

  setFirstPerson(on) {
    this.firstPerson = !!on;
    this._saveT = 0.5;
    bus.emit('hint', { text: on ? 'First person · <kbd>F</kbd> to switch back' : 'Third person', time: 1.2 });
  }

  update(dt, player) {
    const prof = Object.assign(this._profile, DEFAULT_PROFILE, player.mode?.camera);
    const room = player.mode?.indoor ? this.world.interiors?.room : null;
    if (room) Object.assign(prof, INDOOR, { dist: clamp((this.world.interiors.area || room).minSide * 0.45, 2.6, 4) }, room.spec.camera);
    this._room = room;
    const m = input.mouse;
    // F in every mode (also mid-swing / mid-zip); V is kept as an alias
    if (input.pressed('KeyF') || input.pressed('KeyV')) this.setFirstPerson(!this.firstPerson);
    const fp = this.firstPerson && prof.firstPerson !== false;
    const modeChanged = player.mode !== this._lastMode;
    this._lastMode = player.mode;

    // look
    if (m.dx !== 0 || m.dy !== 0) {
      this.yaw = wrapAngle(this.yaw - m.dx * this.sensitivity);
      this.pitch += m.dy * this.sensitivity * (this.invertY ? -1 : 1);
      this.idle = 0;
    } else this.idle += dt;
    this.pitch = fp ? clamp(this.pitch, -FP_PITCH, FP_PITCH) : clamp(this.pitch, PITCH_MIN, prof.pitchMax ?? PITCH_MAX);

    // in first person you sit in the ride, so the view turns with it
    const dh = wrapAngle(player.heading - this._lastHeading);
    this._lastHeading = player.heading;
    if (fp && prof.vehicle && !modeChanged && !this.snap) this.yaw = wrapAngle(this.yaw + dh);

    // optional: ease back behind a ride after a few seconds without look input
    const speed = player.speed;
    if (!fp && prof.vehicle && this.world.settings?.autoCenter && speed > 2 && this.idle > AUTO_CENTER_WAIT) {
      const k = clamp((this.idle - AUTO_CENTER_WAIT) * 0.8, 0, 1) * clamp(speed / 8, 0.3, 1.5);
      this.yaw = dampAngle(this.yaw, player.heading, 2.2 * k, dt);
      this.pitch = damp(this.pitch, prof.pitch, 1.2 * k, dt);
    }

    // scroll zoom: eased, remembered
    if (m.wheel) {
      this.zoomTarget = clamp(this.zoomTarget * Math.exp(m.wheel * 0.0012), ZOOM_MIN, ZOOM_MAX);
      this._saveT = 0.8;
    }
    this.zoom = this.snap ? this.zoomTarget : damp(this.zoom, this.zoomTarget, 10, dt);
    if (this._saveT > 0) {
      this._saveT -= dt;
      if (this._saveT <= 0) this._save();
    }

    const snap = this.snap;
    this.snap = false;
    this.dist = snap ? prof.dist : damp(this.dist, prof.dist, 3, dt);
    this.height = snap ? prof.height : damp(this.height, prof.height, 4, dt);
    const targetFov = Math.min(prof.maxFov, prof.fov + speed * prof.fovSpeed) + (fp ? 6 : 0);
    this.fov = snap ? targetFov : damp(this.fov, targetFov, 3.5, dt);
    const near = fp ? NEAR_FP : room ? NEAR_IN : NEAR_TP;
    if (Math.abs(this.camera.fov - this.fov) > 0.05 || this.camera.near !== near) {
      this.camera.fov = this.fov;
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    if (fp) this._placeFirstPerson(player, prof);
    else this._placeThirdPerson(dt, player, snap);
    // also hide the body when a wall has pushed the third-person camera into it
    this._setBodyHidden(player, fp || this._clearDist < 0.9);

    const cam = this.camera;
    if (this.shake > 0.001) {
      const s = this.shake * (fp ? 0.12 : 0.35);
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.position.z += (Math.random() - 0.5) * s;
      this.shake = damp(this.shake, 0, 5, dt);
    }
    this.roll = damp(this.roll, this.targetRoll, 4, dt);
    cam.rotation.set(-this.pitch, this.yaw + Math.PI, Math.abs(this.roll) > 0.0005 ? this.roll : 0);
  }

  _placeThirdPerson(dt, player, snap) {
    const col = this.world.collision;
    _target.copy(player.pos);
    _target.y += this.height + (player.cameraLift || 0);
    // below LOW the orbit flattens and the camera slides in, so it ends up low behind the player looking up
    const pp = Math.max(this.pitch, LOW);
    const low = this.pitch < LOW ? (LOW - this.pitch) / (LOW - PITCH_MIN) : 0;
    const room = this._room;
    const d = this.dist * (room ? Math.min(this.zoom, this._profile.maxZoom ?? ZOOM_MAX) : this.zoom) * lerp(1, 0.4, low);
    const cp = Math.cos(pp);
    _dir.set(-Math.sin(this.yaw) * cp, Math.sin(pp), -Math.cos(this.yaw) * cp);
    // keep the camera out of buildings and the ground: pull in at once, ease back out
    let dd = d;
    const hit = col.raycast(_target, _dir, d + 0.4, true);
    if (hit) dd = Math.max(0.4, hit.dist - (room ? 0.5 : 0.4));
    if (snap || dd < this._clearDist) this._clearDist = dd;
    else this._clearDist = damp(this._clearDist, dd, 5, dt);
    _desired.copy(_target).addScaledVector(_dir, this._clearDist);
    // indoors, ask for the floor under the camera (higher up the query would find the roof)
    const floor = col.groundAt(_desired.x, _desired.z, room ? _desired.y : _desired.y + 2) + 0.3;
    if (_desired.y < floor) _desired.y = floor;
    if (room) _desired.y = Math.min(_desired.y, room.collider.ceilAt(_desired.x, _desired.z) - 0.25);
    this.camera.position.copy(_desired);
  }

  _placeFirstPerson(player, prof) {
    const eye = prof.eye || DEFAULT_EYE;
    if (prof.vehicle) {
      // ride along with the vehicle's lean / pitch
      _eye.set(eye.x || 0, eye.y ?? DEFAULT_EYE.y, eye.z ?? DEFAULT_EYE.z);
      player.tilt.updateWorldMatrix(true, false);
      player.tilt.localToWorld(_eye);
    } else {
      const ez = eye.z ?? DEFAULT_EYE.z;
      _eye.set(player.pos.x + Math.sin(player.heading) * ez, player.pos.y + (eye.y ?? DEFAULT_EYE.y), player.pos.z + Math.cos(player.heading) * ez);
    }
    this.camera.position.copy(_eye);
  }

  /** In first person (or with the camera squeezed against the player) the body is not drawn; the vehicle stays. */
  _setBodyHidden(player, hidden) {
    const group = player.character?.group;
    if (!group) return;
    // re-applied every frame while hidden: the avatar editor may rebuild the meshes
    if (hidden) group.traverse(this._hideMesh);
    else if (this._fpActive) group.traverse(this._showMesh);
    this._fpActive = hidden;
  }

  _load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (s) {
        if (Number.isFinite(s.zoom)) this.zoom = this.zoomTarget = clamp(s.zoom, ZOOM_MIN, ZOOM_MAX);
        this.firstPerson = !!s.firstPerson;
      }
    } catch { /* storage blocked: defaults */ }
  }

  _save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ zoom: +this.zoomTarget.toFixed(3), firstPerson: this.firstPerson }));
    } catch { /* storage blocked */ }
  }
}
