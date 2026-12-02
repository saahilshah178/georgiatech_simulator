// Authored building looks: the "west" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// ---------------------------------------------------------------------------------------------
// Bud and Val Peterson Residence Hall (Mithun / Lord Aeck Sargent, opened Aug 2026).
// The map only has a placeholder (two L-shaped blocks, ids -4 and -8). Rebuilt from the official
// floor plans (floor 5 plan, north up, ~0.078 m per plan pixel; bay = one room = 3.7 m), placed
// with the GT parking map and OSM street lines: Northside Dr ~x -1010 (W), Curran St x -888 (E),
// 9th St z -538 (N), 8th St z -436 (S). Footprint about 83 x 63 m, x -990..-907, z -511..-448.
// Two 8-storey towers, each two offset E-W bars round a core; double-height glass lobby link
// between them; the S-East bar is lifted over a "front porch".
const PX = 0.078;
const pt = (px, py) => [-990 + (px - 130) * PX, -511 + (py - 120) * PX];
/** axis-aligned rectangle in floor-plan pixels -> world ring */
const rect = (x0, y0, x1, y1) => {
  const [a, b] = pt(x0, y0), [c, d] = pt(x1, y1);
  return [a, b, c, b, c, d, a, d].map((v) => Math.round(v * 100) / 100);
};
const poly = (...xy) => {
  const out = [];
  for (let i = 0; i < xy.length; i += 2) out.push(...pt(xy[i], xy[i + 1]).map((v) => Math.round(v * 100) / 100));
  return out;
};

const PT_G = 4.5; // ground storey
const PT_F = 3.1; // typical storey
const PT_H = PT_G + 7 * PT_F; // 26.2 m to roof, + parapet
const PT_LIFT = PT_G + PT_F; // underside of the lifted S-East bar (level 3)

// residential bars: grey panel rainscreen, each window in a full-height charcoal strip
// (sill + lintel in the trim colour), light-grey panels flanking the windows (shutter slots),
// charcoal brick ground storey
const PT_BAR = {
  style: 'dorm',
  mat: 'panel', wall: '#62676b', jointTone: 0.18, jointK: 0.7,
  trim: '#2a2f34', trimMat: 'panel',
  accent: '#9c9fa2',
  shutters: 1,
  base: '#2c3135', baseMat: 'brick', baseH: PT_G,
  frame: '#1f2327', glass: '#2b3b38', reflect: 0.55,
  bay: 3.7, floorH: PT_F, groundH: PT_G,
  winW: 1.15, winH: 1.3, sill: 0.9, sillH: 0.9, lintel: 0.9, mullX: 1, mullY: 2,
  band: 0, cornice: 0.2, parapet: 0.8, lit: 0.55, blinds: 0.5,
  roof: { type: 'flat', mat: 'membrane', color: '#9b9d9e' }, roofPlant: false,
};
// weathering-steel cladding, no windows
const PT_CORTEN = {
  style: 'blank', mat: 'panel', wall: '#5c4738', jointTone: 0.3, jointK: 0.5, trim: '#3e2f27', trimMat: 'panel',
  baseH: 0, bay: 99, winW: 0.01, winH: 0.01, cornice: 0.15, parapet: 0.6, lit: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8f9192' }, roofPlant: false,
};
// floor-to-ceiling lounge glass (timber-look mullions inside, dark frames)
const PT_GLASS = {
  style: 'curtain', mat: 'panel', wall: '#2a2e33', trim: '#2a2e33', trimMat: 'panel', frame: '#25292d',
  glass: '#33505a', reflect: 0.75, accent: '#2c3034', spandrel: 2,
  bay: 1.55, floorH: PT_F, groundH: PT_G, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1,
  baseH: 0, cornice: 0.3, parapet: 0.8, lit: 0.7, blinds: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8f9192' }, roofPlant: false,
};
// ground-floor commons: storefront glazing under a black fascia
const PT_STORE = {
  style: 'curtain', mat: 'panel', wall: '#1f2328', trim: '#1c2025', trimMat: 'panel', frame: '#1b1e22',
  glass: '#2c4048', reflect: 0.7, bay: 2.2, floorH: PT_G, groundH: 0, winW: 9, winH: 3.5, sill: 0.15, mullX: 1, mullY: 2,
  spandrel: 0, accent: '#1f2328', baseH: 0, cornice: 1.0, parapet: 0.3, lit: 0.8, blinds: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8c8e90' }, roofPlant: false,
};

const PETERSON_PARTS = [
  // ---------------- North tower
  // N-East bar along 9th St (rooms N_30-N_49)
  { ring: rect(640, 120, 1078, 295), height: PT_H, ...PT_BAR },
  // its east end on Curran St: weathering-steel stair cap with a full-height glass slot on the north
  { ring: rect(1078, 150, 1118, 295), height: PT_H + 0.8, ...PT_CORTEN },
  { ring: rect(1078, 122, 1112, 150), height: PT_H + 0.4, ...PT_GLASS },
  // N core (lifts, stairs) clad in weathering steel, glazed corner lounge N_28 on its north
  { ring: rect(515, 215, 640, 295), height: PT_H + 0.4, ...PT_CORTEN },
  { ring: poly(545, 135, 640, 135, 640, 215, 515, 215, 515, 165), height: PT_H, ...PT_GLASS },
  // N-West bar (rooms N_01-N_19), one bar depth further south
  { ring: rect(180, 295, 610, 467), height: PT_H, ...PT_BAR },
  // west end on Northside Dr: weathering-steel end wall, glass stair slot on its north side
  { ring: rect(132, 332, 180, 467), height: PT_H + 1.2, ...PT_CORTEN },
  { ring: rect(138, 297, 180, 332), height: PT_H + 0.4, ...PT_GLASS },
  // lounge stack N_23 facing the link: glass, weathering-steel flank on its north
  { ring: rect(610, 318, 690, 452), height: PT_H, ...PT_GLASS },
  { ring: rect(606, 295, 694, 318), height: PT_H + 0.8, ...PT_CORTEN },

  // ---------------- lobby link: double-height glass, black fascia, roof terrace with glass guard
  {
    ring: rect(592, 452, 698, 615), height: 7.2, ...PT_STORE, winH: 5.6, mullY: 2, cornice: 1.3, parapet: 0.25,
    roof: { type: 'flat', mat: 'concrete', color: '#b9b7b1' },
    features: [
      // frameless glass guard round the level-3 roof terrace
      { type: 'box', at: [-946.1, -478.8], w: 0.08, d: 12.2, h: 1.1, mat: 'glass' },
      { type: 'box', at: [-953.6, -478.8], w: 0.08, d: 12.2, h: 1.1, mat: 'glass' },
      { type: 'entrance', at: [-945.7, -478.8], w: 3.2, h: 2.8, canopy: { d: 2.2, color: '#1c1f23' } },
      { type: 'entrance', at: [-954, -478.8], w: 3.0, h: 2.8 },
    ],
  },

  // ---------------- South tower
  // core + lounge stacks S_28 (north, faces the courtyards) and S_21 (south)
  { ring: rect(670, 615, 722, 830), height: PT_H + 0.4, ...PT_CORTEN },
  { ring: poly(605, 615, 670, 615, 670, 760, 585, 760, 585, 650), height: PT_H, ...PT_GLASS },
  { ring: rect(610, 790, 716, 916), height: PT_H, ...PT_GLASS },
  // S-West bar along 8th St (rooms S_01-S_19)
  { ring: rect(180, 760, 610, 932), height: PT_H, ...PT_BAR },
  { ring: rect(132, 797, 180, 932), height: PT_H + 1.2, ...PT_CORTEN },
  { ring: rect(138, 762, 180, 797), height: PT_H + 0.4, ...PT_GLASS },
  // ground floor of the S tower: kitchen S128 (glass to the west court), gym/laundry/market base
  { ring: rect(515, 615, 600, 748), height: PT_G, ...PT_STORE },
  { ring: rect(600, 760, 705, 921), height: PT_G, ...PT_STORE },
  // S-East bar (rooms S_31-S_49), floors 3-8 lifted over the double-height front porch
  {
    ring: rect(722, 615, 1140, 790), minHeight: PT_LIFT, height: PT_H, ...PT_BAR,
    baseH: 0.4, base: '#2a2f34', baseMat: 'panel',
  },
  // its east end on Curran St: weathering-steel upper floors, glass corner, dark recessed ground storey
  { ring: rect(1140, 650, 1188, 790), minHeight: PT_G, height: PT_H + 0.8, ...PT_CORTEN },
  { ring: rect(1140, 617, 1182, 650), minHeight: PT_G, height: PT_H + 0.4, ...PT_GLASS },
  { ring: rect(1145, 625, 1182, 785), height: PT_G, ...PT_STORE, cornice: 0.3, glass: '#25333a' },
  // multipurpose room S144 under the east half of the lifted bar
  { ring: rect(935, 633, 1145, 760), height: PT_LIFT - 0.3, ...PT_STORE, winH: 5.4, cornice: 0.6 },
  // porch columns (V-shaped in reality; drawn as raked pairs are not possible: straight steel posts)
  ...[760, 850].flatMap((x) => [622, 783].map((y) => ({
    box: { at: pt(x, y), w: 0.5, d: 0.5 }, height: PT_LIFT, ...PT_CORTEN, wall: '#2a2d31', cornice: 0, parapet: 0,
  }))),
];

const PETERSON = {
  hidden: true,
  ...PT_BAR,
  parts: PETERSON_PARTS,
  note: 'Rebuilt from official floor plans (floors 1 and 5), the GT parking map and housing/news photos (Aug 2026): '
    + 'two 8-storey towers of offset E-W bars, glass lobby link with roof terrace, lifted S-East bar over the porch. '
    + 'Footprint position +-6 m, heights estimated (4.5 m ground, 3.1 m typical). Google imagery predates the building. '
    + 'The real panels are a staggered three-grey checker; approximated by light panels flanking each charcoal window strip.',
};

// ---------------------------------------------------------------------------------------------
// Campus Recreation Center: the 1996 Olympic natatorium (red brick with white bands, grey metal
// upper walls, a shallow barrel roof with its ridge E-W, a steel lattice mast on the W front),
// plus the 2004 expansion to the east (white metal panels, glass, curved roofs: main entrance
// facing the Ferst Dr green) and a lower glazed gym block with a curved roof to the south.
const CRC_NAT_RING = [-765, -31.5, -657, -24.3, -657, 31.5, -757.4, 24.6, -770, 13.8, -769, -11, -770.5, -26.9];
const CRC_EAST_RING = [-657, -24.3, -645.3, -23.6, -618.6, -21.8, -612.3, -18.8, -609, -15.3, -610.5, 1, -614.6, 15.2,
  -611.8, 22, -612.3, 30.4, -615.6, 30.2, -616.1, 37.3, -622.5, 36.8, -623.8, 55, -651.1, 53.6, -657, 31.5];
const CRC_GYM_RING = [-701, 36.5, -657, 31.6, -651.1, 53.6, -651.1, 75, -690.6, 72.4, -689, 43.4, -700.9, 42.9];
const CRC = {
  hidden: true,
  style: 'metal',
  parts: [
    // natatorium, lower walls: red brick, white cast-stone stripes, small square windows
    {
      ring: CRC_NAT_RING, height: 12, mat: 'brick', wall: '#994a38', trim: '#e6e3da', trimMat: 'concrete',
      band: 0.4, floorH: 4.0, bay: 4.2, winW: 0.9, winH: 0.9, sill: 1.6, mullX: 1, mullY: 1, frame: '#c9ccd0',
      base: '#8e4335', baseMat: 'brick', baseH: 0.6, cornice: 0.45, parapet: 0, lit: 0.3,
      roof: { type: 'flat', mat: 'membrane', color: '#c8c8c6' }, roofPlant: false,
    },
    // natatorium, upper walls: light grey metal panels with a clerestory band, barrel roof
    {
      ring: CRC_NAT_RING, minHeight: 12, height: 23, mat: 'panel', wall: '#c4c8cb', trim: '#e0e2e2', trimMat: 'panel',
      floorH: 5.5, bay: 4.5, winW: 4.0, winH: 2.6, sill: 2.4, mullX: 4, mullY: 2, frame: '#dfe2e4', glass: '#3a4c58',
      band: 0.5, cornice: 0.4, parapet: 0,
      roof: { type: 'vault', mat: 'seam', color: '#c9ccce', rise: 4.5 },
      features: [
        // the steel lattice mast on the west front (Olympic-era light/diving tower)
        { type: 'tower', at: [-771.5, -9], from: 'ground', w: 5.5, d: 4, h: 31, style: 'blank', mat: 'ribbed', wall: '#9ea3a8', roof: { type: 'flat', h: 0.3, color: '#8e9398' } },
      ],
    },
    // east wing (2004): white metal, glass, curved roofs; main entrance on the east
    {
      ring: CRC_EAST_RING, height: 14, mat: 'panel', wall: '#d8dbdc', trim: '#eceeee', trimMat: 'panel', frame: '#aab3ba',
      floorH: 4.6, groundH: 5, ground: 'storefront', bay: 3.6, winW: 9, winH: 1.9, sill: 1.1, mullX: 3, mullY: 1, glass: '#2f4656', reflect: 0.7,
      base: '#9a9690', baseMat: 'concrete', baseH: 0.5, cornice: 0.5, parapet: 0.3,
      roof: { type: 'vault', mat: 'seam', color: '#d2d5d6', rise: 2.5 },
      sides: { E: { winH: 3.2, sill: 0.4, glass: '#2a4658' } },
      features: [{ type: 'entrance', side: 'E', t: 0.45, w: 8, h: 3.5, canopy: { d: 5, color: '#e4e6e6' } }],
    },
    // south gym block: glass band under a white curved roof
    {
      ring: CRC_GYM_RING, height: 10.5, mat: 'panel', wall: '#d4d7d8', trim: '#e8eaea', trimMat: 'panel', frame: '#aab3ba',
      floorH: 10.5, bay: 2.6, winW: 9, winH: 4.2, sill: 2.6, mullX: 2, mullY: 2, glass: '#2d4352', reflect: 0.65,
      base: '#9a4a38', baseMat: 'brick', baseH: 2.4, cornice: 0.5, parapet: 0,
      roof: { type: 'vault', mat: 'seam', color: '#d3d5d5', rise: 2.8 },
    },
  ],
  note: 'Massing from satellite (roof plan) and street views 2025 (S, W, E). Heights estimated from street views '
    + '(natatorium ~23 m + vault); E wing detail simplified (real has several curved roof planes and a glass entrance hall).',
};

// ---------------------------------------------------------------------------------------------
// West Campus 1960s residence halls (Caldwell, Folk, Armstrong, Fulmer, Hefner): orange-brown brick,
// long sides of deep brick fins with the windows and dark spandrel panels in the slots between
// them, blank brick end walls carrying the hall's name, and a heavy projecting concrete roof slab.
const BLANK_END = { winW: 0.01, winH: 0.01, sillH: 0, lintel: 0, shutters: 0 };
function finHall(H, long, extra = {}) {
  const ends = long === 'EW' ? ['N', 'S'] : ['E', 'W'];
  const longs = long === 'EW' ? ['E', 'W'] : ['N', 'S'];
  return {
    style: 'midcentury',
    mat: 'brick', wall: '#a2603f', trim: '#3c3e41', trimMat: 'panel', accent: '#a2603f',
    base: '#a2603f', baseMat: 'brick', baseH: 0.3,
    bay: 2.3, floorH: 3.3, winW: 0.95, winH: 1.35, sill: 0.95, sillH: 0.95, lintel: 1.0, mullX: 1, mullY: 2,
    frame: '#2f3236', glass: '#1d2328', pierEvery: 1, pierW: 0.55, band: 0, cornice: 0, parapet: 0.6, lit: 0.5, blinds: 0.5,
    roof: { type: 'flat', mat: 'gravel', color: '#9c978c' },
    sides: { [ends[0]]: BLANK_END, [ends[1]]: BLANK_END },
    features: [
      ...longs.map((s) => ({ type: 'fins', side: s, spacing: 2.3, d: 0.75, th: 0.55, y: 0, h: H + 0.3, mat: 'brick', color: '#a2603f' })),
      { type: 'ledge', y: H + 0.75, top: H + 0.8, d: 1.2, th: 0.95, color: '#cdc7b8', mat: 'concrete' },
    ],
    ...extra,
  };
}

// 1990s-2000s neo-collegiate residence halls (Nelson-Shell, Maulding, Eighth Street, Zbar):
// orange-red brick striped with cast-stone bands, punched double-hung windows, slate-grey hipped
// roofs with steep wall gables
const NEO = {
  style: 'dorm',
  mat: 'brick', wall: '#9b4a35', trim: '#ddd6c4', trimMat: 'stone', base: '#cfc6b2', baseMat: 'stone', baseH: 0.9,
  frame: '#ece9e0', glass: '#1e262d', bay: 3.2, floorH: 3.2, winW: 1.15, winH: 1.7, sill: 0.85, mullX: 2, mullY: 2,
  band: 0.3, cornice: 0.5, lintel: 0.22, sillH: 0.12, lit: 0.5, blinds: 0.5,
  roof: { type: 'hip', mat: 'slate', color: '#55575b', pitch: 32, overhang: 0.35 },
};

export default {
  'Caldwell Residence Hall': finHall(14.3, 'EW', { note: 'housing photo: fins on the long E/W sides, blank N/S ends with the name' }),
  'Folk Residence Hall': finHall(14.3, 'EW', { note: 'housing photo; same 1960s fin-wall type as Caldwell' }),
  'Armstrong Residence Hall': finHall(11.1, 'EW', { note: 'housing photo; same 1960s fin-wall type as Caldwell' }),
  'Fulmer Residence Hall': finHall(11.1, 'NS', { note: 'housing photo: fins on the long N/S sides, blank ends' }),
  'Hefner Residence Hall': finHall(14.3, 'EW', { note: 'no own photo yet: assumed same type as its neighbours Armstrong/Caldwell' }),
  'Campus Recreation Center': CRC,
  '#-4': PETERSON,
  '#-8': { hidden: true, note: 'second placeholder footprint of Peterson; the whole building hangs off #-4' },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [
  // Peterson: the herringbone brick walk from Curran St through the east courtyard to the lobby doors.
  // It carries the building's name so the campus name sign stands on Curran St (the parts of a
  // hidden footprint get no sign), where the real monument sign is.
  {
    name: 'Bud and Val Peterson Residence Hall', kind: 'dormitory',
    box: { at: [-918.5, -478.8], w: 54, d: 4.2 }, height: 0.12,
    style: 'blank', mat: 'brick', wall: '#9a4e3c', parapet: 0, cornice: 0, roofPlant: false,
    roof: { type: 'flat', mat: 'concrete', color: '#a2563f' },
  },
];
