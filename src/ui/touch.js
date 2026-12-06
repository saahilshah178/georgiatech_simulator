// On-screen controls for phones / tablets: a left virtual stick (input.touch.x/y), drag anywhere
// on the right half to look (input.mouse.dx/dy), and buttons that press virtual keys.
import { input } from '../core/input.js';
import { icon } from './icons.js';

const BUTTONS = [
  { code: 'Space', icon: 'jump', name: 'Jump', cls: 'big' },
  { code: 'ShiftLeft', icon: 'boost', name: 'Boost' },
  { code: 'KeyE', icon: 'hand', name: 'Use' },
  { code: 'KeyF', icon: 'view', name: 'View' },
  { code: 'Tab', icon: 'swap', name: 'Ride' },
  { code: 'KeyH', icon: 'horn', name: 'Horn' },
  { code: 'KeyX', icon: 'smoke', name: 'Smoke' },
  // only shown while a GTPD helicopter is up
  { code: 'KeyZ', icon: 'missile', name: 'Missile', cls: 'air' },
  // only shown while swinging (dive) or flying the drone (descend)
  { code: 'KeyC', icon: 'down', name: 'Down', cls: 'ctx down' },
  // only shown while swinging: web-zip where you look, hold to glide
  { code: 'KeyQ', icon: 'crosshair', name: 'Zip', cls: 'ctx swingonly zip' },
  { code: 'KeyG', icon: 'arrow', name: 'Glide', cls: 'ctx swingonly glide' },
];

export class TouchControls {
  constructor(world, game, hud) {
    this.world = world;
    const root = document.createElement('div');
    root.className = 'touch';
    root.innerHTML = `
      <div class="stickzone"><div class="stick"><i></i></div></div>
      <div class="lookzone"></div>
      <div class="tbtns">${BUTTONS.map((b) => `<button data-code="${b.code}" class="tb ${b.cls || ''}" aria-label="${b.name}">${icon(b.icon)}<small>${b.name}</small></button>`).join('')}</div>
      <div class="ttop">
        <button class="tb sm" data-act="map" aria-label="Map">${icon('map')}</button>
        <button class="tb sm" data-act="bus" aria-label="Bus tracker">${icon('bus')}</button>
        <button class="tb sm" data-act="photo" aria-label="Photo mode">${icon('camera')}</button>
        <button class="tb sm" data-act="pause" aria-label="Pause">${icon('pause')}</button>
      </div>`;
    hud.hud.appendChild(root);
    hud.root.classList.add('touchmode');
    this.root = root;

    // joystick
    const zone = root.querySelector('.stickzone');
    const stick = root.querySelector('.stick');
    const knob = stick.querySelector('i');
    const R = 52;
    let sid = null, ox = 0, oy = 0;
    zone.addEventListener('touchstart', (e) => {
      if (sid !== null) return;
      const t = e.changedTouches[0];
      sid = t.identifier;
      const r = zone.getBoundingClientRect();
      ox = t.clientX;
      oy = t.clientY;
      stick.style.transform = `translate(${ox - r.left - 60}px, ${oy - r.top - 60}px)`;
      stick.classList.add('on');
      input.touch.active = true;
      e.preventDefault();
    }, { passive: false });
    const moveStick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== sid) continue;
        let dx = t.clientX - ox, dy = t.clientY - oy;
        const d = Math.hypot(dx, dy);
        if (d > R) {
          dx *= R / d;
          dy *= R / d;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        input.touch.x = dx / R;
        input.touch.y = -dy / R;
        // push the stick all the way to sprint
        if (d > R * 1.25) input.virtual.add('ShiftLeft');
        else if (!this._boostHeld) input.virtual.delete('ShiftLeft');
      }
      e.preventDefault();
    };
    const endStick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== sid) continue;
        sid = null;
        knob.style.transform = '';
        stick.classList.remove('on');
        input.touch.x = input.touch.y = 0;
        input.touch.active = false;
        if (!this._boostHeld) input.virtual.delete('ShiftLeft');
      }
    };
    zone.addEventListener('touchmove', moveStick, { passive: false });
    zone.addEventListener('touchend', endStick);
    zone.addEventListener('touchcancel', endStick);

    // look
    const look = root.querySelector('.lookzone');
    let lid = null, lx = 0, ly = 0;
    look.addEventListener('touchstart', (e) => {
      if (lid !== null) return;
      const t = e.changedTouches[0];
      lid = t.identifier;
      lx = t.clientX;
      ly = t.clientY;
      e.preventDefault();
    }, { passive: false });
    look.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== lid) continue;
        input.mouse.dx += (t.clientX - lx) * 1.6;
        input.mouse.dy += (t.clientY - ly) * 1.6;
        lx = t.clientX;
        ly = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    const endLook = (e) => {
      for (const t of e.changedTouches) if (t.identifier === lid) lid = null;
    };
    look.addEventListener('touchend', endLook);
    look.addEventListener('touchcancel', endLook);

    // buttons: press on touchstart, release on touchend (multi-touch safe)
    for (const b of root.querySelectorAll('.tbtns .tb')) {
      const code = b.dataset.code;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        b.classList.add('on');
        if (code === 'ShiftLeft') this._boostHeld = true;
        input.press(code);
      }, { passive: false });
      const up = (e) => {
        e.preventDefault();
        b.classList.remove('on');
        if (code === 'ShiftLeft') this._boostHeld = false;
        input.release(code);
      };
      b.addEventListener('touchend', up, { passive: false });
      b.addEventListener('touchcancel', up, { passive: false });
    }
    const acts = { map: () => game.toggleMap(true), bus: () => game.toggleTransloc(true), photo: () => game.photo(), pause: () => game.pause() };
    for (const b of root.querySelectorAll('.ttop .tb')) b.addEventListener('click', () => acts[b.dataset.act]());
  }
}
