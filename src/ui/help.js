// Quick controls card (H on foot / F1 / ?). Doesn't pause; fades after a few seconds.
import { icon, modeIcon } from './icons.js';
import { GENERAL_CONTROLS, MODE_HELP } from './menu.js';

export class HelpOverlay {
  constructor(world, hud) {
    this.world = world;
    this.el = document.createElement('div');
    this.el.className = 'helpcard panel hidden';
    hud.hud.appendChild(this.el);
    this._t = 0;
  }

  get open() {
    return !this.el.classList.contains('hidden');
  }

  toggle() {
    if (this.open) {
      this.el.classList.add('hidden');
      return;
    }
    const m = this.world.player.mode;
    const ride = MODE_HELP[m?.name] || [];
    this.el.innerHTML = `
      <div class="hc-head">${icon('keyboard')}<h4>Controls</h4><span class="hc-close"><kbd>H</kbd> close</span></div>
      <div class="grid">${GENERAL_CONTROLS.map(([k, d]) => `<div><span>${k.split(' / ').map((p) => `<kbd>${p}</kbd>`).join(' ')}</span><span>${d}</span></div>`).join('')}</div>
      ${ride.length ? `<div class="ridehelp"><div class="rh-t">${modeIcon(m)}<b>${m.label}</b></div><ul>${ride.map((l) => `<li>${l}</li>`).join('')}</ul></div>` : ''}
      <div class="foot"><kbd>Esc</kbd> full menu with settings</div>
      <i class="life"></i>`;
    this.el.classList.remove('hidden');
    this._t = 10;
  }

  update(dt) {
    if (this._t <= 0) return;
    this._t -= dt;
    if (this._t <= 0) this.el.classList.add('hidden');
  }
}
