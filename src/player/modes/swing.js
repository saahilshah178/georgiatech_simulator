import * as THREE from 'three';
import { bus } from '../../core/events.js';
import { input } from '../../core/input.js';
import { clamp, damp, dampAngle, wrapAngle } from '../../core/math.js';
import { Mode, cameraMoveDir } from '../player.js';
import { SWING as K } from '../swing/tuning.js';
import { AnchorFinder } from '../swing/anchors.js';
import { WebLines, TargetMarker } from '../swing/web.js';
import { WebDrone } from '../swing/drone.js';
import { SpeedLines } from '../swing/fx.js';
import '../swing/poses.js';

// Web-swinging as the original "Yellow Jacket" hero.
//
// States: ground (run / super-jump), air (free fall, dive, glide), swing (on a web), zip (pulled
// along a web-zip), wall (cling / climb / wall-run). Physics runs in fixed 120 Hz sub-steps with
// its own integration so nothing tunnels at 40+ m/s, but still collides with the real world.
//
// A web is a rope: it only pulls when taut (outward radial velocity is removed, position is
// projected back onto the sphere). Reeling in conserves angular momentum about the anchor, so it
// really speeds you up; pumping pushes along the arc; a well-timed release adds a kick.

const _dir = { x: 0, z: 0 };
const _camF = { x: 0, z: 0 };
const _hand = new THREE.Vector3();
const _a = new THREE.Vector3();
const _n = new THREE.Vector3();
const _camDir = new THREE.Vector3();

const HINTS = {
  ground: '<b>Hold Space</b> super jump · <b>Click</b> web · <b>Q</b> web-zip · run into a wall to climb',
  air: '<b>Hold Space</b> swing · <b>F</b> glide · <b>S</b> dive · <b>Q</b> web-zip',
  swing: '<b>W</b> pump · <b>Shift</b> reel in · <b>A/D</b> steer · let go on the way up for a boost',
  glide: '<b>W/S</b> dive / flare · <b>A/D</b> bank · let go of <b>F</b> to drop',
  wall: '<b>W/S</b> climb · <b>A/D</b> sidestep · <b>Space</b> kick off',
};
const HINT_SECONDS = 7;

const anchorObj = () => ({ x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, length: 0, dist: 0, side: 1, kind: '', building: null });
const zipObj = () => ({ kind: '', x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0, apx: 0, apy: 0, apz: 0, nx: 0, nz: 0, building: null });
const copyInto = (dst, src) => Object.assign(dst, src);

export class SwingMode extends Mode {
  constructor(player, world) {
    super(player, world);
    this.name = 'swing';
    this.label = 'Swing';
    this.icon = '🕸️';
    this.key = 'Digit5';
    this.radius = K.radius;
    this.topSpeed = 60;
    this.tuning = K; // exposed for live tweaking from the console
    this.camera = { dist: 7.5, height: 1.5, fov: 66, pitch: 0.22, fovSpeed: 0.5, maxFov: 98 };

    this.finder = new AnchorFinder(world);
    this.webs = new WebLines(world.scene);
    this.swingMarker = new TargetMarker(world.scene, 'swing', 0.045);
    this.zipMarker = new TargetMarker(world.scene, 'zip', 0.036);
    this.lines = new SpeedLines(world.scene);
    this.drone = new WebDrone(world.scene);

    this.anchor = anchorObj();
    this.next = anchorObj();
    this.hasNext = false;
    this.zip = zipObj();
    this.zipNext = zipObj();
    this.hasZip = false;
    this.poseParams = { arm: 'R', tuck: 0, pump: 0, lean: 0, charge: 0, climb: 0 };
    this.hintShown = {};
    this.recover = false;
    this.reset();

    // after a splat (tumble -> walk) put the suit back on
    bus.on('player:mode', (e) => {
      if (this.recover && e.prev === 'tumble') {
        this.recover = false;
        if (e.name === 'walk') this.player.setMode('swing');
      }
    });
  }

  reset() {
    this.state = 'ground';
    this.ropeL = 0;
    this.ropeMax = 0;
    this.attachReel = false;
    this.webHeld = false;
    this.webDown = false;
    this.glide = false;
    this.dive = false;
    this.bank = 0;
    this.flipT = 0;
    this.flipDur = 1;
    this.rollT = 0;
    this.rollDur = 1;
    this.landT = 0;
    this.stopT = 0;
    this.charging = false;
    this.charge = 0;
    this.wallN = { x: 0, z: 1 };
    this.wallB = null;
    this.wallRun = false;
    this.wallVt = 0;
    this.wallVy = 0;
    this.wallT = 0;
    this.wallIgnoreT = 0;
    this.skimT = 0;
    this.skimN = { x: 0, z: 1 };
    this.zipT = 0;
    this.zipSpeed = 0;
    this.searchT = 0;
    this.failT = 0;
    this.windT = 0;
    this.alt = 0;
    this.handSide = 'R';
    this.lastSide = 1;
    this.pivot = K.center;
    this.ax = 0;
    this.ay = 0;
    this.moveMag = 0;
    this.swings = 0;
    this.h = 1 / K.substepHz;
    this.taut = false;
    this.reeled = false;
    this.yankSpeed = 0;
    this.work = 0;
  }

  enter() {
    const p = this.player;
    p.character.setOutfit('hero');
    p.character.blend = 12;
    this.reset();
    // switching in mid-air keeps the momentum
    this.state = p.onGround ? 'ground' : 'air';
    this.recover = false;
    this.drone.show(p.pos.x, p.pos.y, p.pos.z);
  }

  exit(next) {
    this.webs.clear();
    this.swingMarker.hide();
    this.zipMarker.hide();
    this.swingMarker.update(1);
    this.zipMarker.update(1);
    this.lines.clear();
    this.drone.hide();
    bus.emit('sfx:stop', { id: 'swing-wind' });
    if (this.world.cameraRig) this.world.cameraRig.targetRoll = 0;
    this.player.cameraLift = 0;
    this.state = 'ground';
    this.recover = next?.name === 'tumble';
  }

  // ───────────────────────────────────────────────────────────── frame ──
  update(dt) {
    const p = this.player;
    const webPressed = input.pressed('Space') || input.mouse.leftPressed;
    this.webDown = input.down('Space') || input.mouse.left;
    const zipPressed = input.pressed('KeyQ') || input.mouse.rightPressed;
    this.moveMag = cameraMoveDir(this.world, _dir);
    this.ax = input.axisX;
    this.ay = input.axisY;

    this.flipT = Math.max(0, this.flipT - dt);
    this.rollT = Math.max(0, this.rollT - dt);
    this.landT = Math.max(0, this.landT - dt);
    this.wallIgnoreT = Math.max(0, this.wallIgnoreT - dt);
    this.skimT = Math.max(0, this.skimT - dt);
    this.failT = Math.max(0, this.failT - dt);

    this.searchT -= dt;
    if (this.searchT <= 0) {
      this.searchT = 0.1;
      this.refresh();
    }

    // discrete actions
    switch (this.state) {
      case 'ground':
        if (zipPressed) this.tryZip();
        else if (input.mouse.leftPressed) this.tryAttach(true);
        else {
          if (input.pressed('Space')) {
            this.charging = true;
            this.charge = 0;
          }
          if (this.charging) {
            this.charge += dt;
            if (!input.down('Space')) this.jump();
          }
        }
        break;
      case 'air':
        if (zipPressed) this.tryZip();
        else if (webPressed) {
          this.webHeld = true;
          this.tryAttach(false);
        } else if (!this.webDown) this.webHeld = false;
        break;
      case 'swing':
        if (zipPressed) {
          this.release(false);
          this.tryZip();
        } else if (!this.webDown) this.release(true);
        break;
      case 'wall':
        if (zipPressed) this.tryZip();
        else if (webPressed) this.kickOff();
        break;
    }
    this.glide = this.state === 'air' && input.down('KeyF');
    this.dive = this.state === 'air' && !this.glide && (input.down('KeyS') || input.down('KeyC'));
    this.bank = damp(this.bank, this.glide ? this.ax * K.glideBank : 0, 4, dt);

    // fixed sub-steps
    const n = Math.max(1, Math.ceil(dt * K.substepHz - 1e-6));
    const h = dt / n;
    this.h = h;
    for (let i = 0; i < n; i++) {
      switch (this.state) {
        case 'ground': this.stepGround(h); break;
        case 'air':
        case 'swing': this.stepFlight(h); break;
        case 'zip': this.stepZip(h); break;
        case 'wall': this.stepWall(h); break;
      }
      if (p.mode !== this) return; // splatted
    }
    this.present(dt);
  }

  /** ~10 Hz: aim markers, held-web retries, altitude, keeping the arc off the ground. */
  refresh() {
    const p = this.player;
    const col = this.world.collision;
    this.alt = p.pos.y - col.terrain.heightAt(p.pos.x, p.pos.z); // height above street level
    const st = this.state;

    if (st === 'air' || st === 'swing') {
      this.hasNext = this.search(this.next);
      if (this.hasNext) this.swingMarker.show(this.next.x, this.next.y, this.next.z);
      else this.swingMarker.hide();
      // still holding the web button after a miss: fire as soon as something comes into range
      if (st === 'air' && this.webHeld && this.webDown && this.hasNext) {
        copyInto(this.anchor, this.next);
        this.attach(false);
      }
    } else this.swingMarker.hide();

    if (st === 'ground' || st === 'wall') {
      this.hasZip = this.aimZip(this.zipNext);
      if (this.hasZip) this.zipMarker.show(this.zipNext.wx, this.zipNext.wy, this.zipNext.wz);
      else this.zipMarker.hide();
    } else this.zipMarker.hide();

    if (this.state === 'swing') {
      const a = this.anchor;
      const v = p.vel;
      const vh = Math.hypot(v.x, v.z);
      if (vh > 1) {
        const safe = this.finder.safeLengthAhead(a.x, a.y, a.z, a.nx, a.nz, p.pos.x, p.pos.z, v.x / vh, v.z / vh);
        this.ropeMax = Math.max(K.minRope, Math.min(this.ropeMax, safe));
      }
    }
  }

  // ─────────────────────────────────────────────────────────── actions ──
  /** Swing anchor search from the current state (travel + camera direction, alternating sides). */
  search(out) {
    const p = this.player;
    const v = p.vel;
    const rig = this.world.cameraRig;
    if (rig) rig.forward(_camF);
    else {
      _camF.x = p.forwardX;
      _camF.z = p.forwardZ;
    }
    const vh = Math.hypot(v.x, v.z);
    const wv = vh > 0.5 ? clamp(vh / 15, 0, 0.75) : 0;
    let dx = _camF.x * (1 - wv) + (wv ? (v.x / vh) * wv : 0);
    let dz = _camF.z * (1 - wv) + (wv ? (v.z / vh) * wv : 0);
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    return this.finder.findSwing(p.pos.x, p.pos.y + K.center, p.pos.z, dx, dz, v.length(), -this.lastSide, out);
  }

  tryAttach(fromGround) {
    if (!this.search(this.anchor)) {
      this.noTarget('Too high for a web: dive (S) or glide (F) back toward the rooftops');
      return false;
    }
    this.attach(fromGround);
    return true;
  }

  attach(fromGround) {
    const p = this.player;
    const a = this.anchor;
    this.state = 'swing';
    this.taut = false;
    this.ropeL = a.dist;
    this.ropeMax = a.length;
    this.attachReel = a.dist > a.length + 0.5;
    this.yankSpeed = p.vel.length() + 5;
    this.lastSide = a.side;
    this.handSide = a.side > 0 ? 'R' : 'L';
    this.glide = false;
    this.flipT = 0;
    this.rollT = 0;
    this.charging = false;
    if (fromGround || p.onGround) {
      // yank off the ground toward the anchor
      const dx = a.x - p.pos.x;
      const dz = a.z - p.pos.z;
      const dh = Math.hypot(dx, dz) || 1;
      p.vel.x += (dx / dh) * 4;
      p.vel.z += (dz / dh) * 4;
      p.vel.y = Math.max(p.vel.y, 8);
      p.pos.y += 0.05;
      p.onGround = false;
    }
    _a.set(a.x, a.y, a.z);
    _n.set(a.nx, a.ny, a.nz);
    this.webs.shoot(_a, _n);
    if (a.kind === 'drone') this.drone.hold(a.x, a.y, a.z);
    else this.drone.free();
    this.swings++;
    bus.emit('sfx', { name: 'thwip', volume: 0.8, rate: 0.9 + Math.random() * 0.2 });
  }

  release(boost) {
    if (this.state !== 'swing') return;
    const p = this.player;
    const v = p.vel;
    this.state = 'air';
    this.webs.release();
    this.drone.free();
    bus.emit('sfx', { name: 'webRelease', volume: 0.6 });
    if (!boost) return;
    const sp = v.length();
    if (sp > 4 && v.y > 0) {
      // best when let go while climbing at ~30° or more
      const q = clamp(v.y / sp / 0.5, 0, 1);
      const add = (K.releaseBoost + K.releaseBoostPerSpeed * sp) * q;
      v.multiplyScalar((sp + add) / sp);
      v.y += 1.5 * q;
      if (sp > 15 && v.y > 7) {
        this.flipT = this.flipDur = 0.7;
        bus.emit('sfx', { name: 'whoosh', volume: 0.7 });
      }
    }
  }

  jump() {
    const p = this.player;
    const f = clamp((this.charge - 0.1) / (K.chargeTime - 0.1), 0, 1);
    const hgt = K.tapJump + (K.superJump - K.tapJump) * f;
    p.vel.y = Math.sqrt(2 * K.gravity * hgt);
    p.onGround = false;
    this.state = 'air';
    this.charging = false;
    bus.emit('sfx', { name: 'jump', volume: 0.6 + f * 0.4 });
    if (f > 0.5) {
      bus.emit('sfx', { name: 'whoosh', volume: f });
      this.world.cameraRig?.addShake(0.15 * f);
    }
  }

  /** Aim ray for the web-zip: the camera's view direction, nudged up so it aims past the hero. */
  aimZip(out) {
    const p = this.player;
    const cam = this.world.camera;
    cam.getWorldDirection(_camDir);
    _camDir.y += 0.18;
    _camDir.normalize();
    return this.finder.findZip(p.pos.x, p.pos.y + 1.6, p.pos.z, _camDir.x, _camDir.y, _camDir.z, out);
  }

  tryZip() {
    const p = this.player;
    if (!this.aimZip(this.zip)) {
      this.noTarget('Nothing to web-zip to: aim the camera at a roof edge or wall');
      return false;
    }
    const z = this.zip;
    if (this.state === 'swing') this.webs.release();
    this.state = 'zip';
    this.zipT = 0;
    const dx = z.apx - p.pos.x, dy = z.apy - p.pos.y, dz = z.apz - p.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    this.zipSpeed = Math.max(8, (p.vel.x * dx + p.vel.y * dy + p.vel.z * dz) / d);
    this.handSide = 'R';
    this.glide = false;
    this.charging = false;
    this.flipT = 0;
    p.onGround = false;
    _a.set(z.wx, z.wy, z.wz);
    if (z.kind === 'perch' && !z.nx && !z.nz) _n.set(0, 1, 0);
    else _n.set(z.nx, 0, z.nz);
    this.webs.shoot(_a, _n);
    bus.emit('sfx', { name: 'zip', volume: 0.8 });
    return true;
  }

  noTarget(text) {
    if (this.failT > 0) return;
    this.failT = 0.8;
    bus.emit('hint', { text, time: 1.4 });
    bus.emit('sfx', { name: 'click', volume: 0.4 });
  }

  kickOff() {
    const p = this.player;
    const n = this.wallN;
    const rig = this.world.cameraRig;
    if (rig) rig.forward(_camF);
    else {
      _camF.x = n.x;
      _camF.z = n.z;
    }
    let kx = n.x, kz = n.z;
    if (_camF.x * n.x + _camF.z * n.z > -0.2) {
      kx += _camF.x * 0.9;
      kz += _camF.z * 0.9;
    }
    const kl = Math.hypot(kx, kz) || 1;
    const tx = -n.z, tz = n.x;
    const vt = this.wallRun ? this.wallVt : 0;
    p.vel.set((kx / kl) * 9 + tx * vt, 8, (kz / kl) * 9 + tz * vt);
    p.pos.x += n.x * 0.1;
    p.pos.z += n.z * 0.1;
    this.state = 'air';
    this.wallIgnoreT = 0.3;
    this.webHeld = false;
    this.flipT = this.flipDur = 0.55;
    bus.emit('sfx', { name: 'jump', volume: 0.8 });
  }

  enterWall(nx, nz, b) {
    const p = this.player;
    const v = p.vel;
    if (this.state === 'swing' || this.state === 'zip') this.webs.release();
    this.state = 'wall';
    this.wallN.x = nx;
    this.wallN.z = nz;
    this.wallB = b;
    const vt = v.x * -nz + v.z * nx;
    this.wallRun = Math.abs(vt) > K.wallRunMin;
    this.wallVt = vt;
    this.wallVy = this.wallRun ? clamp(v.y, -3, 8) : 0;
    this.wallT = 0;
    this.glide = false;
    this.dive = false;
    this.flipT = 0;
    this.charging = false;
    p.onGround = false;
    v.set(0, 0, 0);
    bus.emit('sfx', { name: 'land', volume: 0.35 });
  }

  /** Climbed over the top edge: step onto the roof in a crouch. */
  vault(b) {
    const p = this.player;
    const n = this.wallN;
    p.pos.y = b.top;
    p.pos.x -= n.x * 0.9;
    p.pos.z -= n.z * 0.9;
    p.vel.set(-n.x * 2.5, 0, -n.z * 2.5);
    p.onGround = true;
    this.state = 'ground';
    this.landT = 0.3;
    bus.emit('sfx', { name: 'jump', volume: 0.5 });
  }

  /**
   * Touch down: no slide. With no direction held the horizontal speed is gone within ~0.2 s
   * (stepGround brakes hard while stopT runs); holding a direction you just start running.
   */
  land() {
    const p = this.player;
    const v = p.vel;
    const vy = -v.y;
    const vh = Math.hypot(v.x, v.z);
    v.y = 0;
    p.onGround = true;
    this.state = 'ground';
    this.glide = false;
    this.dive = false;
    this.flipT = 0;
    this.stopT = 0.3;
    if (this.moveMag > 0.1) {
      // keep running, at no more than running speed
      const run = input.sprint ? K.sprintSpeed : K.runSpeed;
      const along = Math.max(0, v.x * _dir.x + v.z * _dir.z);
      const s = Math.min(run, Math.max(along, K.runSpeed * 0.6));
      v.x = _dir.x * s;
      v.z = _dir.z * s;
    }
    if (vy > 15 || vh > 16) this.rollT = this.rollDur = 0.4; // quick shoulder roll on the spot, no fall damage
    else if (vy > 6) this.landT = 0.2;
    bus.emit('sfx', { name: 'land', volume: clamp(vy / 18, 0.25, 1) });
    if (vy > 20) this.world.cameraRig?.addShake(0.3);
  }

  splat(nx, nz, impact) {
    this.webs.release();
    this.player.knockdown({ x: nx * 5, y: 4 + impact * 0.1, z: nz * 5 }, { cause: 'wall', impact });
  }

  // ─────────────────────────────────────────────────────────── physics ──
  stepGround(h) {
    const p = this.player;
    const v = p.vel;
    this.stopT = Math.max(0, this.stopT - h);
    if (this.stopT > 0 && this.moveMag < 0.1) {
      // just landed with nothing held: plant the feet
      const f = Math.exp(-28 * h);
      v.x *= f;
      v.z *= f;
      if (v.x * v.x + v.z * v.z < 0.09) v.x = v.z = 0;
    } else {
      const busy = this.rollT > 0 || this.charging || this.landT > 0.12;
      const want = busy ? 0 : input.sprint ? K.sprintSpeed : K.runSpeed;
      const tvx = _dir.x * want;
      const tvz = _dir.z * want;
      const dvx = tvx - v.x;
      const dvz = tvz - v.z;
      const dv = Math.hypot(dvx, dvz);
      if (dv > 1e-4) {
        const s = Math.min(dv, K.groundAccel * h);
        v.x += (dvx / dv) * s;
        v.z += (dvz / dv) * s;
      }
    }
    const res = p.integrate(h, { gravity: K.gravity, stepUp: 0.5, snapDown: 0.45, radius: K.radius, height: K.height });
    if (res.hit && res.building) {
      if (res.impact > K.splat) {
        this.splat(res.nx, res.nz, res.impact);
        return;
      }
      // run into a wall: start climbing it
      const into = this.moveMag > 0.5 ? -(_dir.x * res.nx + _dir.z * res.nz) / this.moveMag : 0;
      if (into > 0.6 && !this.charging && res.building.top - p.pos.y > 1.5) {
        this.enterWall(res.nx, res.nz, res.building);
        return;
      }
    }
    if (!p.onGround) this.state = 'air';
  }

  stepFlight(h) {
    const p = this.player;
    const v = p.vel;
    const pos = p.pos;
    const swinging = this.state === 'swing';
    const wasTaut = swinging && this.taut;
    const e0 = 0.5 * v.lengthSq() + K.gravity * pos.y;
    v.y -= K.gravity * h;
    const s2 = v.lengthSq();
    let sp = Math.sqrt(s2);
    if (this.glide) this.glideForces(h);
    else if (sp > 1e-4) {
      const k = this.dive ? K.drag * K.diveDrag : K.drag;
      const soft = this.dive ? K.diveSoft : K.dragSoft;
      let a = k * sp * sp;
      if (sp > soft) a += K.dragHi * (sp - soft) * (sp - soft);
      v.multiplyScalar(Math.max(0, 1 - (a * h) / sp));
    }
    if (swinging) this.swingForces(h);
    else if (!this.glide) this.airControl(h);
    sp = v.length();
    if (sp > K.maxSpeed) v.multiplyScalar(K.maxSpeed / sp);
    // work done by drag / pumping / steering this step (gravity is in e0 via height)
    this.work = 0.5 * (v.lengthSq() - s2);

    const prevY = pos.y;
    pos.addScaledVector(v, h);
    if (swinging) {
      this.ropeConstraint(h);
      // A taut rope does no work. Projecting onto the rope sphere loses a little energy every
      // step (first-order error), so restore the speed the energy budget says we should have.
      if (wasTaut && this.taut && !this.reeled) {
        const ke = e0 + this.work - K.gravity * pos.y;
        const vs2 = v.lengthSq();
        if (ke > 0 && vs2 > 1e-6) {
          const f = Math.sqrt((2 * ke) / vs2);
          if (Math.abs(f - 1) < 0.05) v.multiplyScalar(f);
        }
      }
    }
    this.collideFlight(prevY);
  }

  swingForces(h) {
    const p = this.player;
    const v = p.vel;
    const a = this.anchor;
    const rx = a.x - p.pos.x, ry = a.y - (p.pos.y + K.center), rz = a.z - p.pos.z;
    const d = Math.hypot(rx, ry, rz) || 1;
    const ux = rx / d, uy = ry / d, uz = rz / d;
    const vr = v.x * ux + v.y * uy + v.z * uz;
    const tx = v.x - vr * ux, ty = v.y - vr * uy, tz = v.z - vr * uz;
    const tl = Math.hypot(tx, ty, tz);
    const sp = v.length();
    if (this.ay > 0 && tl > 0.5 && sp < K.pumpCap) {
      // pumping works best at the bottom of the arc, where the rope is near vertical
      const k = (K.pump * this.ay * (0.3 + 0.7 * Math.max(0, uy)) * h) / tl;
      v.x += tx * k;
      v.y += ty * k;
      v.z += tz * k;
    } else if (this.ay < 0 && sp > 0.5) v.multiplyScalar(1 - (K.brake * -this.ay * h) / Math.max(sp, K.brake * h));
    if (this.ax) {
      const vh = Math.hypot(v.x, v.z);
      if (vh > 0.5) {
        const k = (this.ax * K.steer * h) / vh;
        const vx = v.x;
        v.x -= v.z * k;
        v.z += vx * k;
      }
    }
  }

  ropeConstraint(h) {
    const p = this.player;
    const pos = p.pos;
    const v = p.vel;
    const a = this.anchor;
    const rx = pos.x - a.x, ry = pos.y + K.center - a.y, rz = pos.z - a.z;
    const d = Math.hypot(rx, ry, rz) || 1e-4;

    const goal = input.sprint ? K.minRope : Math.max(K.minRope, this.ropeMax);
    this.reeled = false;
    if (this.attachReel && this.ropeL > goal + 0.05) {
      // right after a long shot: yank toward the anchor, easing off as the rope reaches its
      // working length (the pull adds speed along the rope; the swing then takes over)
      const want = Math.min(K.attachReelRate, (this.ropeL - goal) * 4 + 2);
      const ux = rx / d, uy = ry / d, uz = rz / d;
      const vr = v.x * ux + v.y * uy + v.z * uz;
      if (vr > -want || this.ropeL - goal < 3) {
        // pull in at `want`; near the end also stop any faster inward motion so we don't overshoot
        const before = v.lengthSq();
        v.x += ux * (-want - vr);
        v.y += uy * (-want - vr);
        v.z += uz * (-want - vr);
        // the pull redirects momentum rather than spinning you up like a reeled tetherball
        const cap = Math.max(this.yankSpeed, want);
        const s2 = v.lengthSq();
        if (s2 > cap * cap) v.multiplyScalar(cap / Math.sqrt(s2));
        this.work += 0.5 * (v.lengthSq() - before);
      }
      this.ropeL = Math.max(goal, Math.min(this.ropeL, d)); // the rope follows; it never drags the body
      this.reeled = true;
    } else if (this.ropeL > goal + 1e-3) {
      // reel in (Shift, or the automatic ground-clearance reel, which only shortens the rope)
      this.attachReel = false;
      const rate = input.sprint ? K.reelRate : K.autoReelRate;
      const newL = Math.max(goal, this.ropeL - rate * h);
      if (input.sprint && d >= this.ropeL - 0.05 && v.lengthSq() < (K.pumpCap + 8) ** 2) {
        // Shift on a taut rope: angular momentum about the anchor is conserved, so tangential speed scales by L/L'
        const ux = rx / d, uy = ry / d, uz = rz / d;
        const vr = v.x * ux + v.y * uy + v.z * uz;
        const f = this.ropeL / newL;
        const before = v.lengthSq();
        v.x = (v.x - vr * ux) * f + vr * ux;
        v.y = (v.y - vr * uy) * f + vr * uy;
        v.z = (v.z - vr * uz) * f + vr * uz;
        this.work += 0.5 * (v.lengthSq() - before); // pulling in the rope adds energy
      }
      this.ropeL = newL;
      this.reeled = true;
    } else this.attachReel = false;

    this.taut = d >= this.ropeL;
    if (this.taut) {
      const ux = rx / d, uy = ry / d, uz = rz / d;
      const c = d - this.ropeL;
      pos.x -= ux * c;
      pos.y -= uy * c;
      pos.z -= uz * c;
      const vr = v.x * ux + v.y * uy + v.z * uz;
      if (vr > 0) {
        v.x -= vr * ux;
        v.y -= vr * uy;
        v.z -= vr * uz;
      }
    }
  }

  airControl(h) {
    const v = this.player.vel;
    if (this.moveMag < 0.05) return;
    const vh = Math.hypot(v.x, v.z);
    if (vh > 0.5 && this.ax) {
      // side force relative to the direction of travel (curves the flight path)
      const k = (this.ax * K.airSteer * h) / vh;
      const vx = v.x;
      v.x -= v.z * k;
      v.z += vx * k;
    }
    // a little push toward where you are steering, only while slow
    const along = v.x * _dir.x + v.z * _dir.z;
    if (this.ay > 0 && along < K.airPushCap * this.moveMag) {
      v.x += _dir.x * K.airPush * h;
      v.z += _dir.z * K.airPush * h;
    }
  }

  /**
   * Wingsuit glide, tuned for a slow, floaty descent: the suit carries you at ~K.glideSpeed while
   * sinking ~K.glideSink (glide ratio about 8). A fast fall when F goes down is swooped out into
   * forward speed. W dives (faster, steeper), S flares (slower, almost level; with speed to spare it
   * climbs a little). A/D bank into a turn.
   */
  glideForces(h) {
    const p = this.player;
    const v = p.vel;
    const dive = Math.max(0, this.ay);
    const flare = Math.max(0, -this.ay);
    let vt = K.glideSpeed + (K.glideDiveSpeed - K.glideSpeed) * dive - (K.glideSpeed - K.glideFlareSpeed) * flare;
    let sink = K.glideSink + (K.glideDiveSink - K.glideSink) * dive - (K.glideSink - K.glideFlareSink) * flare;
    let vh = Math.hypot(v.x, v.z);
    if (flare > 0 && vh > K.glideFlareSpeed + 4) sink = -2.5 * flare; // trade spare speed for height
    // the suit carries the weight (gravity was applied this step) and settles the sink rate
    v.y += K.gravity * h;
    const vy0 = v.y;
    v.y += (-sink - v.y) * Math.min(1, K.glideSettle * h);
    // falling faster than the glide sink: that vertical speed swoops into forward speed
    const gained = v.y > vy0 ? (v.y - vy0) * 0.45 : 0;
    let ux = p.forwardX;
    let uz = p.forwardZ;
    if (vh > 0.5) {
      ux = v.x / vh;
      uz = v.z / vh;
    }
    vh += gained;
    if (!flare) vt = Math.max(vt, Math.min(vh, K.glideDiveSpeed + 6)); // a swoop's extra speed bleeds off slowly
    const rate = vh < vt ? K.glideAccel : K.glideDecel * (1 + 2 * flare);
    vh += clamp(vt - vh, -rate * h, rate * h);
    if (v.y > 0 && vh > 1) vh = Math.max(1, vh - (K.gravity * v.y * h) / vh); // climbing costs speed
    // bank: turn the track
    const turn = this.bank * K.glideTurn * h;
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    v.x = (ux * c - uz * sn) * vh;
    v.z = (ux * sn + uz * c) * vh;
  }

  collideFlight(prevY) {
    const p = this.player;
    const pos = p.pos;
    const v = p.vel;
    const col = this.world.collision;
    // thin poles / trunks only matter at low speed (a swing passes through the canopy)
    const hit = col.resolveCircle(pos, K.radius, K.height, 0.6, v.lengthSq() < 144);
    if (hit.hit) {
      const nx = hit.nx, nz = hit.nz;
      const vn = v.x * nx + v.z * nz;
      if (vn < 0) {
        const impact = -vn;
        const vh = Math.hypot(v.x, v.z);
        const b = hit.building;
        if (b && impact > K.splat && impact > 0.75 * vh) {
          this.splat(nx, nz, impact);
          return;
        }
        const below = b ? b.top - pos.y : 0;
        if (b && below > 0 && below < 1.3 && Math.abs(col.groundAt(pos.x - nx * 0.7, pos.z - nz * 0.7, b.top + 0.1, 0.2) - b.top) < 0.05) {
          // caught the roof edge: mantle up onto it
          pos.x -= nx * 0.7;
          pos.z -= nz * 0.7;
          pos.y = b.top;
          this.land();
          return;
        }
        const sp = v.length();
        if (b && this.wallIgnoreT <= 0 && below > 1.3 && (this.state === 'air' || (sp < 8 && this.ay > 0.5))) {
          this.enterWall(nx, nz, b);
          return;
        }
        v.x -= vn * nx;
        v.z -= vn * nz;
        if (this.state === 'swing' && b) {
          // brushing a wall mid-swing: run along it and push off, keeping the momentum
          if (this.skimT <= 0) {
            v.x += nx * 2;
            v.z += nz * 2;
          }
          this.skimT = 0.3;
          this.skimN.x = nx;
          this.skimN.z = nz;
        }
        if (impact > 8) bus.emit('sfx', { name: 'thud', volume: clamp(impact / 25, 0.2, 0.8) });
      }
    }
    const bnd = this.world.bounds;
    const m = 6;
    if (pos.x < bnd.minX + m) { pos.x = bnd.minX + m; if (v.x < 0) v.x = 0; }
    if (pos.x > bnd.maxX - m) { pos.x = bnd.maxX - m; if (v.x > 0) v.x = 0; }
    if (pos.z < bnd.minZ + m) { pos.z = bnd.minZ + m; if (v.z < 0) v.z = 0; }
    if (pos.z > bnd.maxZ - m) { pos.z = bnd.maxZ - m; if (v.z > 0) v.z = 0; }

    if (v.y > 0) {
      const c = col.ceilingAt(pos.x, pos.z, pos.y + K.height * 0.5);
      if (pos.y + K.height > c) {
        pos.y = c - K.height;
        v.y = 0;
      }
    }
    const g = col.groundAt(pos.x, pos.z, Math.max(prevY, pos.y), 0.65);
    if (pos.y <= g) {
      pos.y = g;
      if (this.state === 'swing') {
        // skimming the ground on a web: run it out
        if (v.y < 0) v.y = 0;
        p.onGround = true;
        const vh = Math.hypot(v.x, v.z);
        if (vh > 0.1) {
          const f = Math.max(0, 1 - (2.5 * this.h) / vh);
          v.x *= f;
          v.z *= f;
        }
      } else this.land();
    } else p.onGround = false;
  }

  stepZip(h) {
    const p = this.player;
    const pos = p.pos;
    const v = p.vel;
    const z = this.zip;
    const dx = z.apx - pos.x, dy = z.apy - pos.y, dz = z.apz - pos.z;
    const d = Math.hypot(dx, dy, dz);
    this.zipSpeed = Math.min(K.zipSpeed, this.zipSpeed + K.zipAccel * h);
    this.zipT += h;
    const s = Math.min(this.zipSpeed, 8 + d * 5);
    if (d < Math.max(0.5, s * h * 1.5) || this.zipT > 5) {
      this.arriveZip();
      return;
    }
    v.set((dx / d) * s, (dy / d) * s, (dz / d) * s);
    pos.addScaledVector(v, h);
    const col = this.world.collision;
    const hit = col.resolveCircle(pos, K.radius, K.height, 0.6, false);
    if (hit.hit && hit.building) {
      if (hit.building === z.building && d < 6) {
        this.arriveZip();
        return;
      }
      if (hit.building !== z.building) {
        // something in the way: grab it
        this.enterWall(hit.nx, hit.nz, hit.building);
        return;
      }
    }
    const g = col.groundAt(pos.x, pos.z, pos.y, 0.65);
    if (pos.y < g) pos.y = g;
  }

  arriveZip() {
    const p = this.player;
    const z = this.zip;
    this.webs.release();
    if (z.kind === 'wall') {
      p.pos.set(z.x, z.y, z.z);
      this.enterWall(z.nx, z.nz, z.building);
      this.wallRun = false;
      return;
    }
    // hop over the edge onto the roof and land in a crouch
    let ix = z.x - p.pos.x, iz = z.z - p.pos.z;
    const il = Math.hypot(ix, iz);
    if (il > 1e-3) {
      ix /= il;
      iz /= il;
    }
    p.vel.set(ix * Math.min(7, il * 3 + 2), 3.5, iz * Math.min(7, il * 3 + 2));
    this.state = 'air';
    this.flipT = this.flipDur = 0.45;
    this.wallIgnoreT = 0.4;
    bus.emit('sfx', { name: 'whoosh', volume: 0.5 });
  }

  stepWall(h) {
    const p = this.player;
    const pos = p.pos;
    const v = p.vel;
    const n = this.wallN;
    const col = this.world.collision;
    this.wallT += h;
    if (this.wallRun) {
      this.wallVt -= Math.sign(this.wallVt) * 3 * h;
      this.wallVy -= K.gravity * 0.3 * h;
      if (this.ay > 0) this.wallVy = Math.max(this.wallVy, 0);
      if (Math.abs(this.wallVt) < 4 || this.wallT > 1.8) this.wallRun = false;
      v.set(-n.z * this.wallVt, this.wallVy, n.x * this.wallVt);
    } else {
      // facing the wall: right = (n.z, -n.x)
      const strafe = this.ax * K.wallStrafe;
      v.set(n.z * strafe, this.ay * K.climbSpeed, -n.x * strafe);
    }
    pos.addScaledVector(v, h);
    // stay pressed against the wall; losing contact means a corner or the top
    pos.x -= n.x * 0.08;
    pos.z -= n.z * 0.08;
    const hit = col.resolveCircle(pos, K.radius, K.height, 0, false);
    if (!hit.hit || !hit.building) {
      const b = this.wallB;
      if (b && pos.y + 1.2 >= b.top) this.vault(b);
      else {
        pos.x += n.x * 0.08;
        pos.z += n.z * 0.08;
        this.state = 'air';
        this.wallIgnoreT = 0.25;
      }
      return;
    }
    this.wallB = hit.building;
    n.x = hit.nx;
    n.z = hit.nz;
    if (pos.y + 1.2 >= hit.building.top) {
      this.vault(hit.building);
      return;
    }
    const g = col.groundAt(pos.x, pos.z, pos.y, 0.3);
    if (pos.y <= g) {
      pos.y = g;
      if (this.ay < 0 || this.wallRun) {
        pos.x += n.x * 0.1;
        pos.z += n.z * 0.1;
        p.onGround = true;
        this.state = 'ground';
        this.wallRun = false;
      }
    }
  }

  // ────────────────────────────────────────────────────── presentation ──
  present(dt) {
    const p = this.player;
    const c = p.character;
    const v = p.vel;
    const sp = v.length();
    const vh = Math.hypot(v.x, v.z);
    const st = this.state;
    const P = this.poseParams;

    // heading
    let th = p.heading;
    if (st === 'wall') {
      const n = this.wallN;
      th = this.wallRun ? Math.atan2(-n.z * Math.sign(this.wallVt), n.x * Math.sign(this.wallVt)) : Math.atan2(-n.x, -n.z);
    } else if (st === 'ground') {
      if (this.moveMag > 0.1 && this.rollT <= 0 && !this.charging) th = Math.atan2(_dir.x, _dir.z);
      else if (vh > 1) th = Math.atan2(v.x, v.z);
    } else if (st === 'zip') th = Math.atan2(this.zip.apx - p.pos.x, this.zip.apz - p.pos.z);
    else if (vh > 1.5) th = Math.atan2(v.x, v.z);
    p.heading = dampAngle(p.heading, th, st === 'wall' ? 14 : 9, dt);

    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const lx = Math.cos(p.heading), lz = -Math.sin(p.heading); // model-local +X (the hero's left)
    let tx = 0, ty = 0, tz = 0;
    let rate = 9;
    let direct = false;
    let pivot = K.center;

    // align the body's up axis with a direction (rope, flight path); tilt pivots at the body centre
    const alignTo = (rx, ry, rz) => {
      const d = Math.hypot(rx, ry, rz) || 1;
      tx = Math.atan2(rx * fx + rz * fz, ry);
      tz = Math.asin(clamp(-(rx * lx + rz * lz) / d, -1, 1));
    };

    switch (st) {
      case 'swing': {
        const a = this.anchor;
        alignTo(a.x - p.pos.x, a.y - p.pos.y - K.center, a.z - p.pos.z);
        P.arm = this.handSide;
        P.tuck = input.sprint ? 1 : 0;
        P.pump = this.ay;
        P.lean = clamp((v.x * fx + v.z * fz) / 25, -1, 1);
        if (this.skimT > 0) {
          // running along the wall at the bottom of the arc
          c.speed = vh;
          c.setAnim('walk', P);
        } else c.setAnim('webSwing', P);
        rate = 12;
        break;
      }
      case 'zip':
        alignTo(this.zip.apx - p.pos.x, this.zip.apy - p.pos.y - K.center, this.zip.apz - p.pos.z);
        c.setAnim('webZip', P);
        rate = 14;
        break;
      case 'air': {
        const vf = v.x * fx + v.z * fz;
        if (this.flipT > 0) {
          const k = 1 - this.flipT / this.flipDur;
          tx = wrapAngle(k * Math.PI * 2);
          direct = true;
          c.setAnim('flip', P);
        } else if (this.glide) {
          tx = Math.atan2(vf, v.y);
          ty = -this.bank;
          c.setAnim('glide', P);
          rate = 6;
        } else if (this.dive && sp > 8) {
          tx = Math.atan2(vf, v.y);
          c.setAnim('dive', P);
          rate = 6;
        } else {
          tx = clamp(vf * 0.012, -0.3, 0.5);
          c.setAnim(v.y > 2 ? 'jump' : 'fall', P);
        }
        break;
      }
      case 'ground':
        c.speed = vh;
        if (this.rollT > 0) {
          const k = 1 - this.rollT / this.rollDur;
          tx = wrapAngle(k * Math.PI * 2);
          direct = true;
          pivot = 0.55;
          c.setAnim('flip', P);
        } else if (this.charging) {
          P.charge = clamp(this.charge / K.chargeTime, 0, 1);
          c.setAnim('charge', P);
        } else if (this.landT > 0) c.setAnim('crouch', P);
        else c.setAnim(vh > 0.4 ? 'walk' : 'idle', P);
        break;
      case 'wall':
        if (this.wallRun) {
          c.speed = Math.abs(this.wallVt);
          const nl = this.wallN.x * lx + this.wallN.z * lz;
          tz = -Math.asin(clamp(nl * 0.5, -1, 1));
          c.setAnim('walk', P);
        } else {
          P.climb = Math.hypot(v.y, vh);
          c.setAnim('climb', P);
        }
        break;
    }

    const tilt = p.tilt.rotation;
    if (direct) tilt.x = tx;
    else tilt.x = dampAngle(tilt.x, tx, rate, dt);
    tilt.y = dampAngle(tilt.y, ty, rate, dt);
    tilt.z = dampAngle(tilt.z, tz, rate, dt);
    this.pivot = damp(this.pivot, pivot, 12, dt);
    p.tilt.position.y = this.pivot;
    c.group.position.y = -this.pivot;

    this.updateCamera(dt, sp, tz);

    // visuals that need the hand / camera this frame
    p.syncVisual();
    p.group.updateMatrixWorld(true);
    c.handWorld(this.handSide, _hand);
    const cam = this.world.camera.position;
    let slack = 0;
    if (st === 'swing') {
      const a = this.anchor;
      slack = Math.max(0, this.ropeL - Math.hypot(a.x - p.pos.x, a.y - p.pos.y - K.center, a.z - p.pos.z));
    }
    this.webs.update(dt, _hand, cam, slack);
    this.swingMarker.update(dt);
    this.zipMarker.update(dt);
    this.lines.update(dt, cam, v);
    if (st !== 'swing') this.drone.free();
    this.drone.update(dt, p.pos.x, p.pos.y, p.pos.z, p.forwardX, p.forwardZ);

    this.windT -= dt;
    if (this.windT <= 0) {
      this.windT = 0.1;
      const w = clamp((sp - 6) / 40, 0, 1);
      bus.emit('sfx:loop', { id: 'swing-wind', name: 'wind', volume: w * 0.8, rate: 0.8 + w * 0.6 });
    }

    const hk = this.hintKey();
    if (hk) this.hintShown[hk] = (this.hintShown[hk] || 0) + dt;
  }

  updateCamera(dt, sp, bodyRoll) {
    const cam = this.camera;
    const st = this.state;
    // only the distance breathes with speed; where the camera looks is the player's call
    if (st === 'ground') {
      cam.dist = 6.2;
      cam.height = 1.6;
    } else if (st === 'wall') {
      cam.dist = 6.5;
      cam.height = 1.4;
    } else {
      cam.dist = 5.8 + clamp(sp / 40, 0, 1) * 3 + (this.glide && this.alt > 35 ? 1 : 0);
      cam.height = 1.4;
    }
    const rig = this.world.cameraRig;
    if (rig) {
      const roll = st === 'swing' ? clamp(-bodyRoll * 0.25, -0.12, 0.12) : this.glide ? -this.bank * 0.25 : 0;
      rig.targetRoll = damp(rig.targetRoll, roll, 6, dt);
    }
  }

  hintKey() {
    if (this.state === 'air' && this.glide) return 'glide';
    return HINTS[this.state] ? this.state : null;
  }

  hud() {
    const alt = Math.max(0, this.alt);
    const hk = this.hintKey();
    const hint = hk && (this.hintShown[hk] || 0) < HINT_SECONDS ? HINTS[hk] : '';
    return { gauge: clamp(alt / 150, 0, 1), gaugeLabel: `ALT ${Math.round(alt)} m`, hint };
  }
}
