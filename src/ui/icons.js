// One icon set for the whole UI, all on a 32-unit grid with rounded geometry.
// Ride icons are small flat illustrations in the GT palette (old gold, white, navy); UI icons are
// 2.4-unit rounded line drawings in currentColor so they take the colour of the text around them.

const GOLD = '#B3A369';
const GOLD_DK = '#8f8150';
const BUZZ = '#EAAA00';
const NAVY = '#003057';
const INK = '#0b1622';
const WHITE = '#F7F5EE';
const GLASS = '#25496b';
const TYRE = '#14181d';

const svg = (body, cls = '') => `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${body}</svg>`;
const line = (body) => `<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const wheel = (x, y, r, wall = false) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${TYRE}"/>` +
  (wall ? `<circle cx="${x}" cy="${y}" r="${r * 0.66}" fill="none" stroke="${WHITE}" stroke-width="${r * 0.3}"/>` : '') +
  `<circle cx="${x}" cy="${y}" r="${r * 0.36}" fill="${wall ? GOLD : '#9aa3ad'}"/>`;

/** Ride icons (flat illustrations). */
const MODE_BODIES = {
  walk:
    `<circle cx="17.5" cy="5.6" r="3.3" fill="${WHITE}"/>` +
    `<rect x="9.6" y="10.6" width="5.2" height="7.4" rx="1.6" transform="rotate(14 12.2 14.3)" fill="${NAVY}" stroke="${GOLD}" stroke-width="1.2"/>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M16.4 11.2 L14.6 19" stroke="${GOLD}" stroke-width="4.4"/>` +
    `<path d="M16.2 12.4 L20.6 15.6 M15.8 12.4 L12.6 16.8" stroke="${WHITE}" stroke-width="2.4"/>` +
    `<path d="M14.6 19 L11.2 26.4 M14.6 19 L19.4 21.8 L18.6 27" stroke="${WHITE}" stroke-width="2.8"/></g>`,
  scooter:
    `<path d="M21.4 23.2 L18.6 7.4" stroke="${WHITE}" stroke-width="2.4" stroke-linecap="round" fill="none"/>` +
    `<path d="M15.4 7.2 H21.6" stroke="${WHITE}" stroke-width="2.6" stroke-linecap="round"/>` +
    `<rect x="5.6" y="21.4" width="16.6" height="3" rx="1.5" fill="${GOLD}"/>` +
    wheel(7.4, 25.2, 3.3) + wheel(23.4, 25.2, 3.3),
  bike:
    `<circle cx="8" cy="21" r="5.4" fill="none" stroke="${WHITE}" stroke-width="2.2"/>` +
    `<circle cx="24" cy="21" r="5.4" fill="none" stroke="${WHITE}" stroke-width="2.2"/>` +
    `<g fill="none" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21 L14 21 L20.2 12.2 L11.8 12.2 Z M14 21 L10.8 9.2 M20.2 12.2 L24 21"/></g>` +
    `<path d="M8.4 9 H13.4 M18.8 9 L20.2 12.2 M18.2 8.4 H22" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round" fill="none"/>` +
    `<circle cx="14" cy="21" r="1.6" fill="${WHITE}"/>`,
  // the Ramblin' Wreck: 1930 Ford Model A Sport Coupe, old gold with white trim and white-wall tyres
  wreck:
    // rear + front fenders and the running board
    `<path d="M2.6 23.4 C3 18.6 6 17.2 9 17.2 C12.4 17.2 14.2 19.4 14.6 22.2 L18.6 22.2 C19 19.4 21 17.2 24.2 17.2 C27.6 17.2 29.6 19.4 30 23.4 Z" fill="${GOLD_DK}"/>` +
    // body: rumble-seat deck, coupe cabin with its tall roof, long hood, radiator
    `<path d="M3.2 20.4 V16.4 C3.2 15 4.4 14.2 6 14.2 H8.4 L8.8 9.4 C8.9 8.6 9.4 8.2 10.2 8.2 H15.6 C16.3 8.2 16.8 8.6 17 9.3 L18.2 13.6 H27.4 C28.4 13.6 28.9 14.1 28.9 15 V20.4 Z" fill="${GOLD}"/>` +
    // windows
    `<path d="M10.4 10 H13 V13.2 H10.2 Z M14.4 10 H15.4 L16.4 13.2 H14.4 Z" fill="${GLASS}"/>` +
    // white trim: belt line, hood louvres, roof edge
    `<path d="M3.6 15.4 H28.4" stroke="${WHITE}" stroke-width="0.9"/>` +
    `<path d="M20.6 16.6 V19 M22.2 16.6 V19 M23.8 16.6 V19" stroke="${WHITE}" stroke-width="0.7" stroke-linecap="round"/>` +
    `<path d="M8.9 8.9 H16.6" stroke="${WHITE}" stroke-width="0.8"/>` +
    // radiator shell, headlamp, bumper
    `<rect x="27.6" y="13.2" width="1.8" height="7" rx="0.6" fill="${WHITE}"/>` +
    `<circle cx="27.4" cy="12.6" r="1.25" fill="${WHITE}" stroke="${GOLD_DK}" stroke-width="0.5"/>` +
    `<rect x="27.8" y="20.6" width="2.8" height="1.1" rx="0.5" fill="${WHITE}"/>` +
    `<rect x="1.6" y="20" width="2.4" height="1.1" rx="0.5" fill="${WHITE}"/>` +
    wheel(8.9, 23.2, 4, true) + wheel(24.2, 23.2, 4, true),
  swing:
    `<path d="M29 2 L19 11.4" stroke="${WHITE}" stroke-width="1.3" stroke-linecap="round"/>` +
    `<path d="M26.4 2 L29 4.6 M29 2 L31 1.2" stroke="${WHITE}" stroke-width="1" stroke-linecap="round" opacity="0.7"/>` +
    `<circle cx="15.2" cy="13.6" r="3" fill="${NAVY}" stroke="${WHITE}" stroke-width="1.4"/>` +
    `<path d="M13.9 13.2 L15 13.8 M16.5 13.2 L15.5 13.8" stroke="${WHITE}" stroke-width="0.9" stroke-linecap="round"/>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M14 16.8 L10.8 22.4" stroke="${WHITE}" stroke-width="4.2"/>` +
    `<path d="M16.4 15.4 L19 11.4 M13.6 17.6 L18.6 19.4" stroke="${WHITE}" stroke-width="2.3"/>` +
    `<path d="M10.8 22.4 L6.4 24.6 M10.8 22.4 L9.6 28" stroke="${GOLD}" stroke-width="2.6"/></g>` +
    `<path d="M11.6 20.6 L13.6 21.6" stroke="${GOLD}" stroke-width="1.6" stroke-linecap="round"/>`,
  drone:
    `<g stroke="${WHITE}" stroke-width="2.4" stroke-linecap="round"><path d="M9 9 L23 23 M23 9 L9 23"/></g>` +
    [[8, 8], [24, 8], [8, 24], [24, 24]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.4" ry="2.2" fill="rgba(234,170,0,0.28)" stroke="${GOLD}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="1.4" fill="${WHITE}"/>`).join('') +
    `<rect x="11.4" y="12.4" width="9.2" height="7.2" rx="3" fill="${WHITE}"/>` +
    `<rect x="11.4" y="14.6" width="9.2" height="1.6" fill="${GOLD}"/>` +
    `<circle cx="16" cy="18.4" r="1.6" fill="${NAVY}"/>`,
  car:
    `<path d="M2.8 22 V18 C2.8 16.6 3.8 15.8 5.4 15.4 L9.4 14.6 L12.4 10.6 C12.9 10 13.6 9.6 14.4 9.6 H20.4 C21.2 9.6 21.9 10 22.4 10.6 L25.4 14.6 L27.6 15.2 C28.8 15.6 29.4 16.4 29.4 17.6 V22 Z" fill="${WHITE}"/>` +
    `<path d="M11.2 14.6 L13.6 11.4 H17.4 V14.6 Z M18.8 14.6 V11.4 H21.4 L23.6 14.6 Z" fill="${GLASS}"/>` +
    `<path d="M3.2 18.4 H29" stroke="${GOLD}" stroke-width="1"/>` +
    `<rect x="27.2" y="16.2" width="2" height="1.4" rx="0.6" fill="${BUZZ}"/>` +
    wheel(9.4, 22.4, 3.6) + wheel(23.2, 22.4, 3.6),
  busride:
    `<rect x="2.4" y="7.4" width="27.2" height="15.6" rx="3" fill="${WHITE}"/>` +
    `<rect x="2.4" y="17.6" width="27.2" height="2.2" fill="${GOLD}"/>` +
    `<rect x="2.4" y="19.8" width="27.2" height="1.2" fill="${NAVY}"/>` +
    `<path d="M5 10 H11 V15 H5 Z M12.6 10 H18.6 V15 H12.6 Z M20.2 10 H24.6 V15 H20.2 Z" fill="${GLASS}"/>` +
    `<path d="M26 10 H28.4 C28.9 10 29.6 10.6 29.6 11.4 V16 H26 Z" fill="${GLASS}"/>` +
    wheel(8.6, 23.2, 2.9) + wheel(23.4, 23.2, 2.9),
};

/** UI line icons. */
const UI_BODIES = {
  map: line('<path d="M4 8 L11.5 5 L20.5 8.5 L28 5.5 V24 L20.5 27 L11.5 23.5 L4 26.5 Z M11.5 5 V23.5 M20.5 8.5 V27"/>'),
  bus: line('<rect x="6" y="4" width="20" height="21" rx="4"/><path d="M6 14 H26 M6 9 H26 M10 25 V28 M22 25 V28"/><circle cx="10.5" cy="19.5" r="0.6"/><circle cx="21.5" cy="19.5" r="0.6"/>'),
  camera: line('<path d="M4 11 C4 9.9 4.9 9 6 9 H10 L12.5 5.5 H19.5 L22 9 H26 C27.1 9 28 9.9 28 11 V24 C28 25.1 27.1 26 26 26 H6 C4.9 26 4 25.1 4 24 Z"/><circle cx="16" cy="17" r="5"/>'),
  smoke: line('<path d="M9 21 C5.6 21 4 18.7 4 16.6 C4 14.2 5.9 12.3 8.5 12.4 C9.1 8.9 12 6.5 15.5 6.5 C19 6.5 21.6 8.8 22.2 11.8 C25.4 11.8 28 14.1 28 17.2 C28 19.5 26.2 21 23.5 21 Z M8 25.5 H14 M18 25.5 H24"/>'),
  pause: line('<path d="M11 7 V25 M21 7 V25"/>'),
  play: '<path d="M10 6.2 V25.8 C10 26.6 10.9 27.1 11.6 26.6 L26 17.3 C26.6 16.9 26.6 16 26 15.6 L11.6 6.4 C10.9 5.9 10 6.4 10 7.2 Z" fill="currentColor"/>',
  mute: line('<path d="M5 12 H10 L16 6.5 V25.5 L10 20 H5 Z M21 12 L28 19 M28 12 L21 19"/>'),
  sound: line('<path d="M5 12 H10 L16 6.5 V25.5 L10 20 H5 Z M21 11.5 C23 13.5 23 18.5 21 20.5 M24.5 8 C28.5 12 28.5 20 24.5 24"/>'),
  sun: line('<circle cx="16" cy="16" r="5.5"/><path d="M16 3 V5.5 M16 26.5 V29 M3 16 H5.5 M26.5 16 H29 M6.8 6.8 L8.6 8.6 M23.4 23.4 L25.2 25.2 M6.8 25.2 L8.6 23.4 M23.4 8.6 L25.2 6.8"/>'),
  moon: line('<path d="M25.5 19.5 C20 21.5 13.5 17.5 13.5 11 C13.5 8.8 14.1 6.8 15.2 5 C9.4 5.5 5 10.4 5 16.2 C5 22.4 10 27 16 27 C20.4 27 24 24.2 25.5 19.5 Z"/>'),
  clock: line('<circle cx="16" cy="16" r="12"/><path d="M16 9 V16 L21 19"/>'),
  flag: line('<path d="M7 28 V4.5 M7 5.5 C12 3 16 8.5 25 5.5 V18 C16 21 12 15.5 7 18"/>'),
  pin: line('<path d="M16 28.5 C16 28.5 25 19.8 25 13 C25 8 21 4 16 4 C11 4 7 8 7 13 C7 19.8 16 28.5 16 28.5 Z"/><circle cx="16" cy="13" r="3.4"/>'),
  star: '<path d="M16 3.6 L19.7 11.1 L28 12.3 L22 18.1 L23.4 26.4 L16 22.5 L8.6 26.4 L10 18.1 L4 12.3 L12.3 11.1 Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  token: `<circle cx="16" cy="16" r="13" fill="${BUZZ}"/><circle cx="16" cy="16" r="10.6" fill="none" stroke="${INK}" stroke-opacity="0.25" stroke-width="1.2"/><path d="M9.5 9.5 H22.5 V13.4 H18.2 V23.5 H13.8 V13.4 H9.5 Z" fill="${NAVY}"/>`,
  police: line('<path d="M16 3.5 L26 7.5 V15 C26 21.5 21.6 26.4 16 28.5 C10.4 26.4 6 21.5 6 15 V7.5 Z"/><path d="M16 10 L17.6 13.4 L21.3 13.9 L18.6 16.4 L19.3 20 L16 18.3 L12.7 20 L13.4 16.4 L10.7 13.9 L14.4 13.4 Z" stroke-width="1.6"/>'),
  search: line('<circle cx="14" cy="14" r="8.5"/><path d="M20.5 20.5 L27.5 27.5"/>'),
  close: line('<path d="M8 8 L24 24 M24 8 L8 24"/>'),
  waypoint: line('<path d="M16 3.5 L26 16 L16 28.5 L6 16 Z"/><circle cx="16" cy="16" r="3"/>'),
  gear: line('<circle cx="16" cy="16" r="4"/><path d="M16 3.5 V7 M16 25 V28.5 M3.5 16 H7 M25 16 H28.5 M7.2 7.2 L9.6 9.6 M22.4 22.4 L24.8 24.8 M7.2 24.8 L9.6 22.4 M22.4 9.6 L24.8 7.2"/><circle cx="16" cy="16" r="9"/>'),
  keyboard: line('<rect x="3" y="8" width="26" height="17" rx="3"/><path d="M8 13 H8.5 M12.5 13 H13 M17 13 H17.5 M21.5 13 H22 M8 17 H8.5 M23.5 17 H24 M11 21 H21"/>'),
  user: line('<circle cx="16" cy="10.5" r="5.5"/><path d="M5.5 28 C5.5 21.5 10 18 16 18 C22 18 26.5 21.5 26.5 28"/>'),
  chart: line('<path d="M5 27 H27 M9 27 V17 M15 27 V9 M21 27 V13 M27 27 V5"/>'),
  trophy: line('<path d="M10 5 H22 V13 C22 16.9 19.3 19.5 16 19.5 C12.7 19.5 10 16.9 10 13 Z M10 8 H5.5 C5.5 12 7 14 10.4 14.6 M22 8 H26.5 C26.5 12 25 14 21.6 14.6 M16 19.5 V24 M10.5 27.5 H21.5 M12.5 24 H19.5 V27.5"/>'),
  info: line('<circle cx="16" cy="16" r="12"/><path d="M16 14.5 V22.5 M16 9.6 V10"/>'),
  shuffle: line('<path d="M4 9.5 H9 C15 9.5 17 22.5 23 22.5 H28 M4 22.5 H9 C11.5 22.5 13.2 20.4 14.5 18 M17.5 14 C18.8 11.6 20.5 9.5 23 9.5 H28 M24.5 6 L28 9.5 L24.5 13 M24.5 19 L28 22.5 L24.5 26"/>'),
  check: line('<path d="M6 16.5 L13 23.5 L26 9"/>'),
  lock: line('<rect x="6.5" y="14" width="19" height="14" rx="3"/><path d="M10.5 14 V10 C10.5 6.8 13 4.5 16 4.5 C19 4.5 21.5 6.8 21.5 10 V14"/>'),
  compass: line('<circle cx="16" cy="16" r="12"/><path d="M20.5 11.5 L18 18 L11.5 20.5 L14 14 Z"/>'),
  food: line('<path d="M9 4 V12 C9 14 10.3 15.3 12 15.3 C13.7 15.3 15 14 15 12 V4 M12 4 V28 M22.5 28 V4 C20 5.5 19 9.5 19 14 C19 16.5 20.2 17.5 22.5 17.5"/>'),
  coffee: line('<path d="M5 12 H23 V18 C23 22.4 19.4 26 15 26 H13 C8.6 26 5 22.4 5 18 Z M23 14 H25 C27 14 28 15.3 28 17 C28 18.7 26.6 20 25 20 H22.5 M11 4.5 V7.5 M16 4.5 V7.5"/>'),
  shop: line('<path d="M6 10 H26 L24.5 28 H7.5 Z M11.5 13 V8.5 C11.5 6 13.5 4 16 4 C18.5 4 20.5 6 20.5 8.5 V13"/>'),
  medal: line('<path d="M11 3.5 L15 12 M21 3.5 L17 12"/><circle cx="16" cy="19.5" r="8"/><path d="M16 15.5 V23.5"/>'),
  layers: line('<path d="M16 4 L29 11 L16 18 L3 11 Z M3 16.5 L16 23.5 L29 16.5 M3 22 L16 29 L29 22"/>'),
  view: line('<path d="M3 16 C6.5 9.5 11 6.5 16 6.5 C21 6.5 25.5 9.5 29 16 C25.5 22.5 21 25.5 16 25.5 C11 25.5 6.5 22.5 3 16 Z"/><circle cx="16" cy="16" r="4.5"/>'),
  jump: line('<path d="M16 22 V5 M9 11.5 L16 4.5 L23 11.5 M7 27.5 H25"/>'),
  boost: '<path d="M18.5 3 L7 18 H15 L13 29 L25 13 H17 Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  horn: line('<path d="M4 13 V19 H8 L22 26 V6 L8 13 Z M8 19 L10 26.5 H13.5 L12 20.8 M26 12 C27.4 13.6 27.4 18.4 26 20"/>'),
  swap: line('<path d="M5 11 H25 M20 6 L25 11 L20 16 M27 21 H7 M12 16 L7 21 L12 26"/>'),
  hand: line('<path d="M11 15 V6.5 C11 5.1 12.1 4 13.5 4 C14.9 4 16 5.1 16 6.5 V14 M16 13 V11 C16 9.6 17.1 8.5 18.5 8.5 C19.9 8.5 21 9.6 21 11 V15 M21 13 C21 11.6 22.1 10.5 23.5 10.5 C24.9 10.5 26 11.6 26 13 V19 C26 24.5 22 28 17 28 C13 28 10.5 26 8.5 22.5 L5.5 17.5 C4.8 16.3 5.2 14.8 6.4 14.2 C7.5 13.7 8.8 14 9.5 15 L11 17"/>'),
  down: line('<path d="M16 5 V24 M9 17.5 L16 24.5 L23 17.5 M7 28.5 H25"/>'),
  route: line('<circle cx="8" cy="24" r="3.5"/><circle cx="24" cy="8" r="3.5"/><path d="M11.5 24 H21 C23.8 24 26 21.8 26 19 C26 16.2 23.8 14 21 14 H11 C8.2 14 6 11.8 6 9 C6 6.2 8.2 4 11 4 H20.5"/>'),
  stop: line('<circle cx="16" cy="11" r="7"/><path d="M16 18 V28.5 M11.5 28.5 H20.5"/>'),
  missile: line('<path d="M27.5 4.5 C22.5 4.5 17 7 13 12 L9.5 16.5 L15.5 22.5 L20 19 C25 15 27.5 9.5 27.5 4.5 Z M9.5 16.5 L5 15.5 L8.5 11.5 L13 12 M15.5 22.5 L16.5 27 L20.5 23.5 L20 19 M8.5 20.5 L5.5 23.5 M11.5 23.5 L8.5 26.5"/><circle cx="20.5" cy="11.5" r="1.8"/>'),
  crosshair: line('<circle cx="16" cy="16" r="10"/><path d="M16 2.5 V9 M16 23 V29.5 M2.5 16 H9 M23 16 H29.5"/>'),
  plus: line('<path d="M16 6 V26 M6 16 H26"/>'),
  minus: line('<path d="M6 16 H26"/>'),
  home: line('<path d="M4.5 15 L16 5 L27.5 15 M8 12.5 V27 H24 V12.5 M13 27 V19.5 H19 V27"/>'),
  sparkle: '<path d="M16 3 C17 10.5 21.5 15 29 16 C21.5 17 17 21.5 16 29 C15 21.5 10.5 17 3 16 C10.5 15 15 10.5 16 3 Z" fill="currentColor"/>',
  tree: line('<path d="M16 28.5 V20 M16 3.5 L25 15.5 H20.5 L26.5 22 H5.5 L11.5 15.5 H7 Z"/>'),
  building: line('<path d="M5 28 H27 M8 28 V5 H19 V28 M19 12 H24 V28 M12 9.5 H15 M12 14 H15 M12 18.5 H15 M12 23 H15"/>'),
  hex: line('<path d="M16 3.5 L27 9.8 V22.2 L16 28.5 L5 22.2 V9.8 Z"/>'),
  waffle: line('<rect x="5" y="5" width="22" height="22" rx="5"/><path d="M12.3 5 V27 M19.7 5 V27 M5 12.3 H27 M5 19.7 H27"/>'),
  heli: line('<path d="M5 7 H27 M16 7 V11 M9 16 C9 13.2 11.2 11 14 11 H20 C23.3 11 26 13.7 26 17 C26 19.2 24.2 21 22 21 H13 C10.8 21 9 19.2 9 17 Z M9 15.5 H3.5 M3.5 12.5 V18.5 M11 25.5 H25 M14 21 V25.5 M22 21 V25.5"/>'),
  tower: line('<path d="M9 28 V12 L16 4 L23 12 V28 M5 28 H27 M13 16 H19 M13 21 H19"/>'),
  arrow: '<path d="M16 3 L27 27.5 L16 21.5 L5 27.5 Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
};

export const MODE_ICONS = {};
for (const k in MODE_BODIES) MODE_ICONS[k] = svg(MODE_BODIES[k], `mode m-${k}`);
MODE_ICONS.heli = svg(UI_BODIES.heli, 'mode m-heli'); // a stolen GTPD helicopter is a ride too

/** A UI icon as an inline SVG string. */
export function icon(name, cls = '') {
  const b = UI_BODIES[name] ?? MODE_BODIES[name];
  return b ? svg(b, cls) : '';
}

/** A ride's icon: the custom SVG, or its emoji when no icon exists for it. */
export function modeIcon(mode) {
  return MODE_ICONS[mode?.name] || `<span class="emoji">${mode?.icon || ''}</span>`;
}

/** Icon per mission id (the mission's emoji is the fallback). */
export const MISSION_ICONS = { late: 'clock', scooter: 'scooter', ferst: 'bike', parade: 'wreck', hill: 'swing', highline: 'swing', waffle: 'waffle' };

// emoji the game layer sends with toasts / hints → the matching icon from this set
const EMOJI = {
  '📍': 'pin', '🧭': 'compass', '🔇': 'mute', '🔊': 'sound', '🏆': 'trophy', '🥇': 'medal', '🥈': 'medal', '🥉': 'medal',
  '⏱️': 'clock', '⏰': 'clock', '🌙': 'moon', '☀️': 'sun', '🌅': 'sun', '🌇': 'sun', '🚓': 'police', '🚔': 'police', '🚨': 'police', '🚁': 'heli',
  '✅': 'check', '❌': 'close', '📸': 'camera', '🗺️': 'map', '🚌': 'busride', '🛸': 'drone', '🚶': 'walk', '🛴': 'scooter',
  '🚲': 'bike', '🚗': 'wreck', '🚙': 'car', '🕸️': 'swing', '💡': 'sparkle', '⚡': 'boost', '🔄': 'swap', '🐝': 'sparkle', '🏁': 'flag', '👋': 'hand',
};
const EMOJI_RE = /^\s*(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*/u;

/** The icon for an emoji, or '' when the set has none. */
export function emojiIcon(e, cls = '') {
  const n = EMOJI[e] || EMOJI[`${e}️`] || EMOJI[String(e).replace(/️/g, '')];
  return n ? icon(n, cls) : '';
}

/** Split a leading emoji off a string: [emoji, rest]. */
export function splitEmoji(s) {
  const m = EMOJI_RE.exec(s || '');
  return m ? [m[1], s.slice(m[0].length)] : ['', s || ''];
}

/** Rasterisable copy of an icon for canvas drawing (currentColor → colour). Loads asynchronously. */
const _imgs = new Map();
export function iconImage(name, color = '#fff', onload) {
  const key = `${name}|${color}`;
  let img = _imgs.get(key);
  if (!img) {
    img = new Image();
    const body = (UI_BODIES[name] ?? MODE_BODIES[name] ?? '').replaceAll('currentColor', color);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64">${body}</svg>`)}`;
    _imgs.set(key, img);
    if (onload) img.addEventListener('load', onload, { once: true });
  }
  return img;
}

/** The brand mark: a honeycomb cell around a stylised clock tower (original art, not a GT logo). */
export const BRAND_MARK = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z" fill="${NAVY}" stroke="${BUZZ}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M32 12 L37 20 V24 H27 V20 Z" fill="${GOLD}"/>
  <rect x="26" y="24" width="12" height="25" fill="${WHITE}"/>
  <path d="M29 28 H35 M29 33 H35 M29 38 H35 M29 43 H35" stroke="${NAVY}" stroke-width="1.8"/>
  <path d="M18 49 H46" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>
  <rect x="20" y="36" width="6" height="13" fill="${GOLD}"/><rect x="38" y="36" width="6" height="13" fill="${GOLD}"/>
</svg>`;
