// Quick controls card (H on foot / F1 / ?). Doesn't pause; fades after a few seconds.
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
      <h4>Controls</h4>
      <div class="grid">${GENERAL_CONTROLS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div>
      ${ride.length ? `<h4>${m.icon} ${m.label}</h4><div class="ridehelp">${ride.join(' · ')}</div>` : ''}
      <div class="foot">Press <kbd>H</kbd> / <kbd>F1</kbd> to close · <kbd>Esc</kbd> for the full menu</div>`;
    this.el.classList.remove('hidden');
    this._t = 10;
  }

  update(dt) {
    if (this._t <= 0) return;
    this._t -= dt;
    if (this._t <= 0) this.el.classList.add('hidden');
  }
}
