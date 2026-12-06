// Swing crosshair at the screen centre: the web goes where the crosshair points. Its look says what a
// click would get right now:
//   solid  gold ring      a building / tree is under (or right by) the crosshair: the web sticks there
//   drone  dashed blue    nothing solid that way: the companion drone flies out and holds the web
//   none   grey, slashed  nothing can hold a web (too high for the drone, or blocked)
// The small diamond on the right is the web-zip (Q): white = a ledge / wall, blue = the drone.
// Reads mode.reticle() (only Swing has one); hidden otherwise.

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
      </svg>
      <span class="rt-z"><i></i><b>Q</b></span>
      <span class="rt-l"></span>`;
    hud.appendChild(this.el);
    this.label = this.el.querySelector('.rt-l');
    this.zipEl = this.el.querySelector('.rt-z');
    this._state = null;
    this._zip = null;
    this._text = null;
    this._on = false;
  }

  update(world) {
    const r = world.player?.mode?.reticle?.() || null;
    const on = !!(r && r.web);
    if (on !== this._on) {
      this._on = on;
      this.el.classList.toggle('hidden', !on);
    }
    if (!on) return;
    if (r.web !== this._state) {
      this._state = r.web;
      this.el.dataset.state = r.web;
    }
    if (r.zip !== this._zip) {
      this._zip = r.zip;
      this.zipEl.dataset.state = r.zip;
    }
    let text;
    if (r.web === 'solid') text = `${KIND[r.webKind] || 'Anchor'} · ${fmt(r.dist)}`;
    else if (r.web === 'drone') text = r.reason === 'far' ? `Drone · ${fmt(r.dist)} is too far` : 'Drone';
    else text = r.reason === 'high' ? 'Out of range · too high' : 'Out of range';
    if (text !== this._text) {
      this._text = text;
      this.label.textContent = text;
    }
  }
}

const fmt = (d) => `${d > 60 ? Math.round(d / 5) * 5 : Math.round(d)} m`;
