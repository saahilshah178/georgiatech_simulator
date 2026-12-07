// Swing crosshair at the screen centre: the web goes where the crosshair points. Its look says what a
// click would get right now:
//   solid  gold ring      a building / tree is under (or right by) the crosshair: the web sticks there
//   drone  dashed blue    nothing solid that way: the companion drone flies out and holds the web
//   none   grey, slashed  nothing can hold a web (too high for the drone, or blocked)
// The small diamond on the right is the web-zip (Q): white = a ledge / wall, blue = the drone.
// Reads mode.reticle() (only Swing has one).
//
// While a GTPD helicopter is up, or the player is flying a stolen one, it is also the missile sight
// (world.missiles.reticle()), in any mode that can fire: a plain white ring ('aim') outside Swing, and red
// corner brackets that blink while the lock builds on a helicopter or cruiser under the crosshair and hold
// once it is locked. Hidden otherwise.

const KIND = { roof: 'Roof', wall: 'Wall', tree: 'Tree', heli: 'Helicopter' };

export class Reticle {
  constructor(hud) {
    this.el = document.createElement('div');
    this.el.className = 'reticle hidden';
    this.el.innerHTML = `
      <svg viewBox="-20 -20 40 40" aria-hidden="true">
        <circle class="rt-o" r="10.5"/>
        <path class="rt-t" d="M0 -18 V-14 M18 0 H14 M0 18 V14 M-18 0 H-14"/>
        <path class="rt-x" d="M-7.5 7.5 L7.5 -7.5"/>
        <circle class="rt-c" r="1.9"/>
        <path class="rt-k" d="M-17 -10 V-17 H-10 M10 -17 H17 V-10 M17 10 V17 H10 M-10 17 H-17 V10"/>
      </svg>
      <span class="rt-z"><i></i><b>Q</b></span>
      <span class="rt-l"></span>`;
    hud.appendChild(this.el);
    this.label = this.el.querySelector('.rt-l');
    this.zipEl = this.el.querySelector('.rt-z');
    this._state = null;
    this._zip = null;
    this._text = null;
    this._lock = null;
    this._on = false;
  }

  update(world) {
    const r = world.player?.mode?.reticle?.() || null;
    const ms = world.missiles?.reticle() || null;
    const web = !!(r && r.web);
    const on = web || !!ms;
    if (on !== this._on) {
      this._on = on;
      this.el.classList.toggle('hidden', !on);
    }
    if (!on) return;
    const state = web ? r.web : 'aim';
    if (state !== this._state) {
      this._state = state;
      this.el.dataset.state = state;
    }
    const zip = web ? r.zip : 'none';
    if (zip !== this._zip) {
      this._zip = zip;
      this.zipEl.dataset.state = zip;
    }
    const lock = !ms ? '' : ms.locked ? 'on' : ms.lock > 0 ? 'seek' : '';
    if (lock !== this._lock) {
      this._lock = lock;
      this.el.dataset.lock = lock;
    }
    let text;
    // a touch screen has a Missile button, not a Z key
    const touch = world.isMobile || world.params?.has?.('touch');
    if (lock === 'on') text = ms.ammo ? `Locked · ${fmt(ms.dist)}${touch ? '' : ' · Z'}` : 'Locked · no missiles';
    else if (lock === 'seek') text = 'Locking';
    else if (!web) text = ms.note || (ms.ammo ? (touch ? 'Missile' : 'Z · Missile') : 'No missiles');
    else if (r.web === 'solid') text = `${KIND[r.webKind] || 'Anchor'} · ${fmt(r.dist)}`;
    else if (r.web === 'drone') text = r.reason === 'far' ? `Drone · ${fmt(r.dist)} is too far` : 'Drone';
    else text = r.reason === 'high' ? 'Out of range · too high' : 'Out of range';
    if (text !== this._text) {
      this._text = text;
      this.label.textContent = text;
    }
  }
}

const fmt = (d) => `${d > 60 ? Math.round(d / 5) * 5 : Math.round(d)} m`;
