// Walkable interiors in the "west" zone. Format: docs/INTERIORS.md.
//
// Sources: the footprints and heights of the buildings (src/data/buildings/west.js) and a LiDAR /
// photo survey of both buildings (Dec 2026). The survey caught the outsides, and inside only one
// Peterson residence corridor, so every number below is marked: [measured] from the survey,
// [model] from the building's game massing, [assumed] a plausible stand-in.

// ---------------------------------------------------------------------------------------------
// Bud and Val Peterson Residence Hall: the double-height glass lobby link between the two towers
// (the `PETERSON_PARTS` link in src/data/buildings/west.js, x -953.96..-945.70, z -485.10..-472.39),
// and a residence corridor off it, west along the ground floor of the N-West bar (rooms N_01-N_19).
// Local frame: origin at the link's north-west corner, x east, z south.

// the corridor [measured]: 1.74 m wall to wall, ceiling 2.27 m, oak doors with 2.13 m heads set in
// 0.28 m alcoves, round downlights about every 3 m; its line down the middle of the bar [model]
const CORRIDOR = { z0: -6.41, z1: -4.67, west: -22, ceiling: 2.27 };
const ROOM_DOORS = [];
for (let i = 0; i < 6; i++) ROOM_DOORS.push({ at: [-2.2 - i * 3.5, CORRIDOR.z0] });
for (let i = 0; i < 5; i++) ROOM_DOORS.push({ at: [-3.9 - i * 3.5, CORRIDOR.z1] });

const peterson = {
  id: 'peterson-lobby',
  name: 'Peterson Hall · Lobby',
  // floor [model]: the link's ground line plus a step up from the courtyard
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
// West Village Dining Commons: the dining hall in the north half of the main (west) block
// (#2066864460), behind the glass front. Local frame: origin at the block's north-west corner on
// 8th St (-784.2, -426.2), x along the north wall (2.03 deg south of east), z south.
//
// No survey footage from inside: the layout is [assumed]. The shell numbers are [measured] from the
// outside: ground storey about 5.0 m to the slab, glass to 4.9 m in a 1.0 m curtain-wall module,
// dark green-grey frames, the entrance a pair of doors 1.8 m wide and 2.45 m tall.

// The entrance, in one place. The game's massing has the glass front and entrance on the north
// (8th St) side; the survey's compass suggests the storefront faces east. If the exterior moves
// it, move this (local x along the north wall, z = 0; or x = 31.5 for the east wall) and `sides`.
const WV_ENTRANCE = { at: [15.55, 0], w: 1.8, h: 2.45 };

const westVillage = {
  id: 'west-village-dining',
  name: 'West Village · Dining Hall',
  frame: { at: [-784.2, -426.2], yaw: 2.03, y: 25.0 }, // floor [model]: the 8th St walk plus a step
  ceiling: 5.0, // [measured] slab underside about 5.0 m over the terrace
  room: { inset: 0.06, clip: [0, 0, 31.6, 30], sides: { N: 'shell', E: 'shell', S: 'wall', W: 'wall' }, inner: 'wall' },
  openings: [WV_ENTRANCE],
  // glass floor to ceiling [measured: 1.0 m module, frames #353d32], a transom at the door head
  glazing: { every: 1.0, transoms: [2.45], frame: '#353d32', glass: '#93abb6' },
  finish: {
    floor: { color: '#9a8f80', mat: 'floortile' }, // [assumed]
    walls: { color: '#dcd6cb', mat: 'plain', base: '#4a4440' }, // [assumed]
    ceiling: { color: '#b0b6c2', slats: null }, // [measured] metal deck colour under the terrace roof, carried inside
    light: { day: '#f4f2ec', night: '#ffd7a6' },
  },
  pendants: { every: [4.0, 4.0], margin: [2.0, 2.0], drop: 1.6, color: '#fff0d6', size: 0.7 }, // [assumed]
  // the structural grid [assumed], between the table rows; white like the terrace posts [measured #e4e1dd]
  columns: [{ grid: { from: [9.3, 8.95], every: [12.7, 9.9], n: [2, 2] }, r: 0.3, color: '#e4e1dd' }],
  furniture: [
    // servery along the back (south) wall: three stations with sneeze guards and menu boards [assumed]
    { type: 'counter', at: [6.5, 28.4], face: 'N', w: 7, d: 1.0, h: 0.95, color: '#5a4636', top: '#d9d6cf', guard: true },
    { type: 'counter', at: [15.8, 28.4], face: 'N', w: 7, d: 1.0, h: 0.95, color: '#5a4636', top: '#d9d6cf', guard: true },
    { type: 'counter', at: [25.1, 28.4], face: 'N', w: 7, d: 1.0, h: 0.95, color: '#5a4636', top: '#d9d6cf', guard: true },
    { type: 'board', at: [6.5, 29.92], face: 'N', y: 2.7, w: 4.2, h: 1.1, color: '#ffe2b0' },
    { type: 'board', at: [15.8, 29.92], face: 'N', y: 2.7, w: 4.2, h: 1.1, color: '#ffe2b0' },
    { type: 'board', at: [25.1, 29.92], face: 'N', y: 2.7, w: 4.2, h: 1.1, color: '#ffe2b0' },
    { type: 'rug', at: [15.8, 26.4], w: 26, d: 2.4, color: '#6d665d' },
    // drinks and the tray return along the west wall [assumed]
    { type: 'cooler', at: [0.45, 11], face: 'E', w: 3.6, h: 2.1 },
    { type: 'counter', at: [0.5, 16], face: 'E', w: 3.2, d: 0.9, h: 0.95, color: '#3c3f43', top: '#c8c6c0' },
    { type: 'counter', at: [0.5, 21], face: 'E', w: 3.6, d: 0.9, h: 1.0, color: '#2f3134', top: '#9fa2a5' },
    { type: 'bin', at: [0.5, 23.5] }, { type: 'bin', at: [0.5, 24.2] },
    // four-person tables either side of the walk from the door to the servery [assumed]; grey
    // stacking chairs like the terrace's [measured, colour only]
    { type: 'tables', grid: { from: [4.2, 4.0], every: [3.4, 3.3], n: [3, 6] }, w: 1.2, d: 0.8, chairs: 4, top: '#c9a57b', chairColor: '#6f7478' },
    { type: 'tables', grid: { from: [20.3, 4.0], every: [3.4, 3.3], n: [3, 6] }, w: 1.2, d: 0.8, chairs: 4, top: '#c9a57b', chairColor: '#6f7478' },
    // booths along the east glass, a long communal table near the door [assumed]
    { type: 'booth', at: [30.9, 5.0], face: 'W', w: 1.6, color: '#7a3a2e' },
    { type: 'booth', at: [30.95, 9.2], face: 'W', w: 1.6, color: '#7a3a2e' },
    { type: 'booth', at: [31.0, 13.4], face: 'W', w: 1.6, color: '#7a3a2e' },
    { type: 'booth', at: [31.05, 17.6], face: 'W', w: 1.6, color: '#7a3a2e' },
    { type: 'table', at: [15.8, 12], w: 1.0, d: 6.0, h: 0.95, top: '#8b6a48', stools: 6, chairColor: '#2a2b2d' },
    // lime-green lounge chairs by the front glass, like the terrace's [measured, colour only]
    { type: 'sofa', at: [10.4, 1.4], face: 'S', w: 0.9, color: '#a9c23f' },
    { type: 'sofa', at: [21.2, 1.4], face: 'S', w: 0.9, color: '#a9c23f' },
    { type: 'planter', at: [12.6, 2.0], r: 0.45, h: 0.6, plant: 1.8 },
    { type: 'planter', at: [18.5, 2.0], r: 0.45, h: 0.6, plant: 1.8 },
  ],
  note: 'Shell heights, glazing module, frame colour and door size from the outside survey; the dining layout is assumed.',
};

export default [peterson, westVillage];
