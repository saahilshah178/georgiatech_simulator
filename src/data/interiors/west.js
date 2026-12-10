// Walkable interiors in the "west" zone. Format: docs/INTERIORS.md.
//
// Sources: the footprints and heights of the buildings (src/data/buildings/west.js) and a LiDAR /
// photo survey of both buildings (Dec 2026). The survey caught the outsides, and inside only one
// Peterson residence corridor, so every number below is marked: [measured] from the survey,
// [model] from the building's game massing, [assumed] a plausible stand-in.

// ---------------------------------------------------------------------------------------------
// Bud and Val Peterson Residence Hall: the double-height glass lobby link between the two towers
// (the `PETERSON_PARTS` link in src/data/buildings/west.js, x -953.96..-945.70, z -485.10..-472.39),
// and a residence corridor off it, north through the corner of the N_23 lounge stack and west along
// the ground floor of the N-West bar (rooms N_01-N_19). Nothing here names a building part: the
// lobby is whatever holds its probe point, and the walls of the parts the corridor runs through are
// found by where they cross it. Local frame: origin at the link's north-west corner, x east, z south.

// the corridor [measured]: 1.74 m wall to wall, ceiling 2.27 m, oak doors with 2.13 m heads set in
// 0.28 m alcoves, round downlights about every 3 m; its line down the middle of the bar [model]
const CORRIDOR = { z0: -6.41, z1: -4.67, west: -22, ceiling: 2.27 };
const ROOM_DOORS = [];
for (let i = 0; i < 6; i++) ROOM_DOORS.push({ at: [-2.2 - i * 3.5, CORRIDOR.z0] });
for (let i = 0; i < 5; i++) ROOM_DOORS.push({ at: [-3.9 - i * 3.5, CORRIDOR.z1] });

const peterson = {
  id: 'peterson-lobby',
  name: 'Peterson Hall · Lobby',
  // floor [model]: 4-6 cm over the courtyard walks at both doors (31.50-31.52). The link's floor line
  // (31.12) is 0.38 m under the courtyard, so its entrance features' sills are lifted to this floor.
  frame: { at: [-953.96, -485.1], yaw: 0, y: 31.56 },
  // double height [measured ~6.2 m: 3.25 m ground storey + 2.94 m]: up to the link's roof slab, so
  // it follows the link's height in the exterior spec
  ceiling: { below: 0.6 },
  // probed in the middle: the N-West bar's footprint overlaps the link's north-west corner
  room: { inset: 0.06, probe: [4.13, 6.3], sides: { E: 'shell', W: 'shell', N: 'wall', S: 'wall' } },
  // both courtyard doors, on the entrance features of the link [model]
  openings: [
    { at: [8.26, 6.3], w: 3.2, h: 2.8 },
    { at: [0, 6.3], w: 3.0, h: 2.8 },
  ],
  // the link's east and west walls: floor-to-ceiling glass in dark frames [measured #2e2f31], drawn by the room
  glazing: { every: 2.1, transoms: [2.8], frame: '#2e2f31', glass: '#8fa9b5' },
  finish: {
    floor: { color: '#8e8b85', mat: 'terrazzo' }, // [assumed]
    walls: { color: '#e4e0d8', mat: 'plain', base: '#3a3633' }, // [assumed]
    // wood-slat ceiling [measured: seen through the glass, cedar tone like the porch soffit]
    ceiling: { color: '#2b2c2e', slats: { color: '#b98d5f', every: 0.3 } },
    light: { day: '#f2efe8', night: '#ffd29a' },
  },
  // hanging linear lights [measured: seen through the glass]; their grid [assumed]
  pendants: { shape: 'tube', every: [2.0, 2.4], margin: [1.2, 1.4], drop: 1.4, len: 1.3, color: '#ffe2b8' },
  furniture: [
    // lounge in the north half, clear of the corridor door in the north-west corner [assumed]
    { type: 'rug', at: [4.9, 2.6], w: 4.4, d: 3.0, color: '#5b6a72' },
    { type: 'sofa', at: [5.0, 0.75], face: 'S', w: 2.6, color: '#4f5a61' },
    { type: 'sofa', at: [2.9, 2.7], face: 'E', w: 1.0, color: '#b4743f' },
    { type: 'sofa', at: [7.3, 2.7], face: 'W', w: 1.0, color: '#b4743f' },
    { type: 'table', at: [5.0, 2.7], w: 1.3, d: 0.65, h: 0.42, top: '#7a5a3c' },
    { type: 'planter', at: [2.75, 0.55], r: 0.3, h: 0.5, plant: 1.4 },
    { type: 'planter', at: [7.66, 0.6], r: 0.35, h: 0.55, plant: 1.4 },
    // front desk facing the entrance axis, the mailroom wall behind it [assumed]
    { type: 'desk', at: [5.6, 9.7], face: 'N', w: 3.4, d: 0.8, color: '#2d3034', top: '#d8d2c6', panel: '#a37a52' },
    { type: 'stool', at: [5.0, 10.6], color: '#2a2b2d' },
    { type: 'stool', at: [6.3, 10.6], color: '#2a2b2d' },
    { type: 'mailboxes', at: [5.4, 12.62], face: 'N', w: 4.6, h: 2.1, cols: 18, rows: 8, color: '#b7b9bb' },
    // west half of the south side: a bench under a notice screen, a plant [assumed]
    { type: 'sofa', at: [1.8, 12.15], face: 'N', w: 2.0, color: '#3d4a52', back: 0.5 },
    { type: 'board', at: [1.8, 12.62], face: 'N', y: 1.5, w: 1.6, h: 0.9, color: '#b9d6ff' },
    { type: 'planter', at: [0.5, 9.0], r: 0.3, h: 0.5, plant: 1.3 },
    { type: 'bin', at: [3.6, 12.35] },
  ],
  wings: [
    {
      name: 'Peterson Hall · Corridor',
      // north out of the lobby's north-west corner, then west down the bar; edge 0 opens onto the
      // lobby, a hand's width inside its wall so the two meet without a crack
      ring: [0.3, 0.2, 2.04, 0.2, 2.04, CORRIDOR.z0, CORRIDOR.west, CORRIDOR.z0, CORRIDOR.west, CORRIDOR.z1, 0.3, CORRIDOR.z1],
      open: [0],
      ceiling: CORRIDOR.ceiling,
      finish: {
        // [measured] white walls with a black rubber base, grey block carpet tiles, white lay-in ceiling
        floor: { color: '#474545', mat: 'carpet' },
        walls: { color: '#c9c5bd', mat: 'plain', base: '#1d1d1d' },
        ceiling: { color: '#e6e4df' },
        door: '#8e7863',
        doorFrame: '#a9a49b',
      },
      doors: [...ROOM_DOORS, { at: [CORRIDOR.west, (CORRIDOR.z0 + CORRIDOR.z1) / 2], kind: 'exit', w: 0.95 }],
      downlights: [
        { from: [1.17, -0.9], to: [1.17, -3.9], every: 3 },
        { from: [-1.0, (CORRIDOR.z0 + CORRIDOR.z1) / 2], to: [-20.5, (CORRIDOR.z0 + CORRIDOR.z1) / 2], every: 3 },
      ],
      furniture: [
        { type: 'board', at: [-0.7, CORRIDOR.z0 + 0.02], face: 'S', y: 1.0, w: 1.2, h: 0.9, color: '#b08a5a' },
      ],
    },
  ],
  note: 'Lobby: link footprint from the floor plans, double height and fit-out from the survey where seen, the rest assumed. Corridor: survey numbers.',
};

// ---------------------------------------------------------------------------------------------
// West Village Dining Commons: the dining hall in the north part of the glass hall (the hall part of
// the service block in src/data/buildings/west.js, found by the room's probe point, not by id),
// behind the glass of its north (8th St) and east (terrace) sides. Local frame: origin at the hall's
// north-west corner on 8th St (-784.2, -426.2), x along the north wall (2.03 deg south of east), z south.
//
// No survey footage from inside: the layout and finishes are [assumed]. The shell numbers are
// [measured] from the outside: ground storey about 5.0 m to the slab, glass in a 1.0 m curtain-wall
// module, dark green-grey frames #353d32, the entrance a pair of doors 1.8 m wide and 2.45 m tall.

// The entrance [measured]: the door pair in the east storefront, onto the terrace (the exterior's
// entrance feature at (-753.66, -404.55); the opening takes its place and size). Its axis runs west
// through the hall to the servery.
const WV_ENTRANCE = { at: [31.29, 20.55], w: 1.8, h: 2.45 };
const WV_AXIS = WV_ENTRANCE.at[1];

// the servery along the back (west) wall [assumed]: stations facing the room, each under a coloured
// hood with its menu board on the wall, a stainless back counter behind; a pizza oven at the end of
// the door's axis
const STATIONS = [
  { z: 4.6, w: 5.0, color: '#b5562f' },
  { z: 11.2, w: 5.0, color: '#2f6b5a' },
  { z: WV_AXIS, w: 4.2, color: '#c69a2b', oven: true },
  { z: 27.4, w: 5.0, color: '#5d7a3a' },
];
const servery = [
  // timber cladding on the back wall, under the menu boards
  { type: 'panel', at: [0.03, 17], face: 'E', w: 33.6, h: 3.0, d: 0.03, color: '#8a5d3b', mat: 'timber' },
];
for (const st of STATIONS) {
  servery.push(
    { type: 'counter', at: [2.1, st.z], face: 'E', w: st.w, d: 0.9, h: 0.95, color: '#4a3a2e', top: '#d9d6cf', guard: !st.oven },
    { type: 'panel', at: [1.25, st.z], face: 'E', y: 3.05, w: st.w + 0.2, h: 0.42, d: 2.5, color: st.color },
    { type: 'board', at: [0.04, st.z], face: 'E', y: 3.62, w: st.w - 1.0, h: 0.95, color: '#f3ead8', glow: 0.6, lines: 6, title: st.color },
  );
  if (st.oven) servery.push({ type: 'oven', at: [0.85, st.z], face: 'E', r: 0.7, color: '#b5562f', flue: 2.4 });
  else servery.push({ type: 'panel', at: [0.36, st.z], face: 'E', w: st.w, h: 0.92, d: 0.62, color: '#a9adb1', solid: true });
}
// a window bar along the north glass, stools facing out [assumed]
const windowBar = [{ type: 'counter', at: [17.4, 0.5], face: 'N', w: 18, d: 0.5, h: 1.05, color: '#6e4b33', top: '#c9a57b' }];
for (let x = 9.2; x < 26; x += 0.9) windowBar.push({ type: 'stool', at: [x, 1.15], h: 0.75, color: '#2a2b2d' });

const westVillage = {
  id: 'west-village-dining',
  name: 'West Village · Dining Hall',
  // floor: the terrace (the exterior's floor line 24.82, the terrace 1 cm above it) plus a 3 cm threshold
  frame: { at: [-784.2, -426.2], yaw: 2.03, y: 24.86 },
  ceiling: 5.0, // [measured] slab underside about 5.0 m over the terrace
  // the 31 x 36 m front of the hall: glass to the north and east, an inner wall to the west and south
  room: { inset: 0.06, clip: [0, 0, 31.6, 36], sides: { N: 'shell', E: 'shell', S: 'wall', W: 'wall' }, inner: 'wall' },
  openings: [WV_ENTRANCE],
  // glass floor to ceiling [measured: 1.0 m module, frames #353d32], a transom at the door head
  glazing: { every: 1.0, transoms: [2.45], frame: '#353d32', glass: '#93abb6' },
  finish: {
    floor: { color: '#9c7754', mat: 'timber' }, // [assumed] wood-look plank floor
    walls: { color: '#dccdb6', mat: 'plain', base: '#4e3d30' }, // [assumed]
    // [assumed] timber slats under a dark acoustic ceiling
    ceiling: { color: '#34302c', slats: { color: '#c19466', every: 0.4 } },
    light: { day: '#f5ead8', night: '#ffcf96' },
  },
  // fabric drum pendants over the tables [assumed]
  pendants: { shape: 'drum', every: [4.4, 4.0], margin: [2.6, 2.0], drop: 1.5, size: 1.0, shade: '#e3cfae', color: '#fff0d2' },
  // four columns framing the walk from the door to the servery; white like the terrace posts [measured #e4e1dd]
  columns: [{ grid: { from: [11.3, WV_AXIS - 2.15], every: [9.9, 4.3], n: [2, 2] }, r: 0.3, color: '#e4e1dd' }],
  furniture: [
    ...servery,
    // drinks: coolers on the back wall past the last station, a fountain counter on the south wall [assumed]
    { type: 'cooler', at: [0.45, 33.4], face: 'E', w: 3.0, h: 2.1 },
    { type: 'counter', at: [5.4, 35.5], face: 'N', w: 3.2, d: 0.8, h: 0.95, color: '#3c3f43', top: '#c8c6c0' },
    // tray return and bins on the south wall, near the way out [assumed]
    { type: 'counter', at: [25.6, 35.5], face: 'N', w: 3.6, d: 0.8, h: 1.0, color: '#2f3134', top: '#9fa2a5' },
    { type: 'bin', at: [28.0, 35.5] }, { type: 'bin', at: [28.6, 35.5] },
    ...windowBar,
    // north of the walk: four-seat tables in rows [assumed]; grey chairs like the terrace's [measured, colour only]
    { type: 'tables', grid: { from: [8.6, 4.4], every: [3.3, 3.0], n: [6, 5] }, w: 1.2, d: 0.8, chairs: 4, top: '#c9a57b', chairColor: '#6f7478' },
    // south of it: two long communal tables, then round tables [assumed]
    { type: 'table', at: [12.0, 25.6], w: 7.0, d: 1.0, chairs: 12, top: '#8b6a48', chairColor: '#6f7478' },
    { type: 'table', at: [21.5, 25.6], w: 7.0, d: 1.0, chairs: 12, top: '#8b6a48', chairColor: '#6f7478' },
    { type: 'tables', grid: { from: [8.6, 29.2], every: [3.3, 3.2], n: [6, 2] }, shape: 'round', r: 0.5, chairs: 4, top: '#c9a57b', chairColor: '#a9c23f' },
    // booths along the east glass either side of the door [assumed], oxblood like the terrace umbrellas [assumed]
    ...[3.0, 6.6, 10.2, 13.8].map((z) => ({ type: 'booth', at: [30.95 + z * 0.008, z], face: 'W', w: 1.6, color: '#7a3a2e' })),
    ...[27.6, 31.2, 34.4].map((z) => ({ type: 'booth', at: [30.95 + z * 0.008, z], face: 'W', w: 1.6, color: '#7a3a2e' })),
    // just inside the door: a card-swipe stand to the south of the walk, plants either side [assumed]
    { type: 'desk', at: [27.8, WV_AXIS + 3.1], face: 'N', w: 1.6, d: 0.6, color: '#2d3034', top: '#d8d2c6', panel: '#8a5d3b' },
    { type: 'planter', at: [30.75, WV_AXIS - 2.6], r: 0.4, h: 0.6, plant: 1.7 },
    { type: 'planter', at: [30.75, WV_AXIS + 2.6], r: 0.4, h: 0.6, plant: 1.7 },
    { type: 'rug', at: [27.4, WV_AXIS], w: 6.0, d: 2.6, color: '#5a4a3e' },
  ],
  note: 'Shell heights, glazing module, frame colour and door (east, onto the terrace) from the outside survey; the dining layout and finishes are assumed.',
};

export default [peterson, westVillage];
