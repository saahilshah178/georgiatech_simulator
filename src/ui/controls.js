// Always-on controls panel (bottom right, above the speedometer): the key bindings for whatever the
// player is doing right now. It never fades; Settings > "Controls panel" hides it, and it is not
// shown on touch screens (they have on-screen buttons) or in photo mode (the whole HUD hides).
//
// Lines come from the active mode:
//   mode.controls = [[keys, label], ...]                 a fixed list, or
//   mode.controls = (player, world) => [[keys, label], ...]   a list that follows the mode's state
// and otherwise from CONTROLS below (keyed by mode name). `keys` is display text: ' / ' separates
// alternatives ('Q / R-Click'), '' means a plain note. A returned array may carry a `title`
// property, shown next to the mode name (e.g. Swing's 'On a web').
import { modeIcon } from './icons.js';

const VIEW = ['F', 'Switch view: first / third person'];
const SMOKE = ['X', 'Smoke bomb'];
const MISSILE = ['Z', 'Missile at the helicopter'];
// the smoke line, with the missile beside it while a GTPD helicopter is up to shoot at
const tools = (world) => (world?.missiles?.armed ? ['X / Z', 'Smoke bomb · missile'] : SMOKE);

// what Space does in each pickup game (src/game/pickup.js)
const PICKUP = {
  tennis: [['Space', 'Swing (aim where you look)'], ['Mouse', 'Look · aim']],
  pingpong: [['Space', 'Swing (aim where you look)'], ['Mouse', 'Look · aim']],
  volley: [['Space', 'Bump · set · spike as it drops'], ['Mouse', 'Look · aim the spike']],
  hoops: [['Space', 'Shoot (facing the rim) · pass'], ['Space', 'On defence: steal']],
  soccer: [['Space', 'Kick where you look'], ['Mouse', 'Look · aim']],
  football: [['Space', 'Pass to who you look at'], ['', 'Or run it in · on defence, reach the carrier']],
  diamond: [['Space', 'Swing as the pitch arrives'], ['Mouse', 'Look · aim the hit']],
  track: [['Shift', 'Sprint (while stamina lasts)']],
};

const titled = (title, lines) => Object.assign(lines, { title });

function swingControls(player, world) {
  const m = player.mode;
  // while a helicopter is up the missile takes the view line's place
  const last = world?.missiles?.armed ? MISSILE : VIEW;
  switch (m.state) {
    case 'swing':
      // hanging under a GTPD helicopter: the way in is the thing to show
      if (m.anchor?.kind === 'heli') {
        return titled('Under a helicopter', [
          ['Shift', 'Reel in to the skids'],
          ['E', 'Grab a skid at the top'],
          ['W', 'Pump'],
          ['Click / Space', 'Hold on · let go to drop'],
          last,
        ]);
      }
      return titled('On a web', [
        ['Click / Space', 'Hold on · let go to release'],
        ['', 'Let go on the way up for a boost'],
        ['W', 'Pump'],
        ['S', 'Brake'],
        ['A / D', 'Steer'],
        ['Shift', 'Reel in'],
        ['Q / R-Click', 'Web-zip where you look'],
        last,
      ]);
    case 'zip':
      return titled('Web-zip', [
        ['Click / Space', 'Swing off a web instead'],
        ['Q / R-Click', 'Zip somewhere else'],
        last,
      ]);
    case 'wall':
      return titled(m.wallRun ? 'Wall-run' : 'On a wall', [
        ['W / S', 'Climb up · down'],
        ['A / D', 'Sidestep'],
        ['Click / Space', 'Kick off toward the view'],
        ['Q / R-Click', 'Web-zip where you look'],
        last,
      ]);
    case 'air':
      if (m.glide) {
        return titled('Gliding', [
          ['W / S', 'Dive · flare'],
          ['A / D', 'Bank (or look to turn)'],
          ['G', 'Let go to drop'],
          ['Click / Space', 'Web where you look'],
          ['Q / R-Click', 'Web-zip'],
          last,
        ]);
      }
      return titled('In the air', [
        ['Click / Space', 'Web where you look (hold)'],
        ['Q / R-Click', 'Web-zip where you look'],
        ['G', 'Glide (hold)'],
        ['S / C', 'Dive'],
        ['WASD', 'Steer'],
        last,
      ]);
    default:
      return titled('On the ground', [
        ['Click', 'Web where you look'],
        ['Q / R-Click', 'Web-zip where you look'],
        ['Space', 'Jump · hold: super jump'],
        ['WASD', 'Run · into a wall: climb'],
        ['Shift', 'Sprint'],
        last,
      ]);
  }
}

/** Bindings per mode (read from each mode's update code; keep in sync when bindings change). */
export const CONTROLS = {
  walk: (player, world) => (world.pickup?.venue ? titled('Pickup game', [
    ['WASD', 'Run'],
    ...(PICKUP[world.pickup.venue.game] || PICKUP.tennis),
    ['E', 'Leave the game'],
    VIEW,
  ]) : [
    ['WASD', 'Move'],
    ['Shift', 'Sprint'],
    ['Space', 'Jump'],
    ['E', 'Interact · take a car · board a bus'],
    ['1–6 / Tab', 'Change ride'],
    tools(world),
    VIEW,
    ['H', 'Help'],
  ]),
  scooter: (player, world) => [
    ['W / S', 'Go · brake, then reverse'],
    ['A / D', 'Steer'],
    ['Shift', 'Turbo (uses battery)'],
    ['Space', 'Hop'],
    ['H', 'Beep'],
    ['E', 'Get off (when slow)'],
    tools(world),
    VIEW,
  ],
  bike: (player, world) => [
    ['W', 'Pedal'],
    ['S', 'Brake, then reverse'],
    ['A / D', 'Steer'],
    ['Shift', 'Sprint (uses stamina)'],
    ['Space', 'Bunny hop'],
    ['H', 'Bell'],
    ['E', 'Get off (when slow)'],
    tools(world),
    VIEW,
  ],
  wreck: (player, world) => [
    ['W / S', 'Gas · brake, then reverse'],
    ['A / D', 'Steer'],
    ['Shift', 'Overdrive'],
    ['Space', 'Handbrake'],
    ['H', 'Ah-OO-gah · hold: fight song'],
    ['E', 'Get out (when slow)'],
    tools(world),
    VIEW,
  ],
  car: (player, world) => [
    ['W / S', 'Gas · brake, then reverse'],
    ['A / D', 'Steer'],
    ['Shift', 'Boost'],
    ['Space', 'Handbrake'],
    ['H', player.mode.car?.police ? 'Siren' : 'Horn'],
    ['E', 'Get out (when slow)'],
    tools(world),
    VIEW,
  ],
  swing: swingControls,
  drone: [
    ['WASD', 'Fly (where the camera faces)'],
    ['Space', 'Climb'],
    ['C', 'Descend'],
    ['Shift', 'Boost'],
    ['F', 'Gimbal camera'],
    ['1 / Tab', 'Land and walk · next ride'],
  ],
  heli: (player, world) => (player.mode.busy
    ? titled('Climbing in', [
      ['', 'Hold on: a hit now knocks you off'],
      ['Mouse', 'Look around'],
    ])
    : [
      ['WASD', 'Fly (where the camera faces)'],
      ['Space', 'Climb'],
      ['C', 'Descend'],
      ['Shift', 'Boost'],
      ['E', player.onGround ? 'Get out' : 'Bail out (land first to keep it)'],
      ['X / Z', 'Smoke · missile (fly low for cruisers)'],
      VIEW,
    ]),
  busride: [
    ['E', 'Request stop · get off'],
    ['B', 'Bus tracker'],
    ['Mouse', 'Look around'],
    VIEW,
  ],
  tumble: [['', 'Ouch. Getting back up…']],
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const keysHtml = (k) => (k ? k.split(' / ').map((p) => `<kbd>${esc(p)}</kbd>`).join('<i>/</i>') : '');

export class ControlsPanel {
  constructor(hud) {
    this.el = document.createElement('div');
    this.el.className = 'ctrlpanel panel hidden';
    this.el.setAttribute('aria-label', 'Controls');
    hud.appendChild(this.el);
    this._t = 0;
    this._key = null;
  }

  /** Lines for the current mode (mode.controls, else the table), or null. */
  lines(world) {
    const p = world.player;
    const m = p?.mode;
    if (!m) return null;
    let src = m.controls ?? CONTROLS[m.name];
    if (typeof src === 'function') src = src(p, world);
    return Array.isArray(src) && src.length ? src : null;
  }

  update(dt, world) {
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.12;
    const show = world.settings?.showControls !== false;
    const lines = show ? this.lines(world) : null;
    const m = world.player?.mode;
    const key = lines ? `${m.name}|${lines.title || ''}|${lines.map((l) => l.join('\u0001')).join('\u0002')}` : '';
    if (key === this._key) return;
    this._key = key;
    this.el.classList.toggle('hidden', !lines);
    if (!lines) return;
    this.el.innerHTML = `
      <div class="cp-h">${modeIcon(m)}<b>${esc(m.label)}</b>${lines.title ? `<span>${esc(lines.title)}</span>` : ''}</div>
      <div class="cp-rows">${lines.map(([k, l]) => `<div class="cp-r${k ? '' : ' note'}"><span class="cp-k">${keysHtml(k)}</span><span class="cp-l">${esc(l)}</span></div>`).join('')}</div>`;
  }
}
