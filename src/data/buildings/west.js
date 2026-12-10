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
// Heights, window sizes, colours and the end-wall cladding come from a phone LiDAR/photo survey
// (Dec 2026); the plan is kept where the survey was not clearly better (see the note on PETERSON).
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

const PT_G = 3.25; // ground storey (survey 3.1-3.5)
const PT_F = 2.94; // typical storey (survey 2.90-3.00, over seven storeys)
const PT_H = PT_G + 7 * PT_F; // 23.83 m to the roof; with the 0.17 m parapet the top is 24.0 m
const PT_LIFT = PT_G + PT_F; // 6.19 m: underside of the lifted S-East bar (level 3; survey 6.25)
const PT_BAY = 3.3; // dominant window spacing along the bars
const PT_CEDAR = '#c08a5a';
const PT_STEEL = '#2a2c2f';

// residential bars: storey-high rainscreen panels in three greys (each window in a dark strip,
// light panels between some of them), charcoal-brown brick ground storey
const PT_BAR = {
  style: 'dorm',
  mat: 'panel', wall: '#807f7d', jointTone: 0.3, jointK: 0.35,
  trim: '#6e6966', trimMat: 'panel',
  accent: '#b8ada6', pierEvery: 2, pierW: 1.1, shutters: 0,
  base: '#504b44', baseMat: 'brick', baseH: PT_G,
  frame: '#2e2f31', glass: '#2f3b3a', reflect: 0.55,
  bay: PT_BAY, floorH: PT_F, groundH: PT_G,
  // 1.02 x 1.57 m windows in two lites; sill and lintel strips fill the storey so each window sits
  // in a full-height dark panel 1.16 m wide
  winW: 1.02, winH: 1.57, sill: 0.8, sillH: 0.8, lintel: PT_F - 0.8 - 1.57, mullX: 1, mullY: 2,
  band: 0, cornice: 0, parapet: 0.17, lit: 0.55, blinds: 0.5,
  roof: { type: 'flat', mat: 'membrane', color: '#9b9d9e' }, roofPlant: false,
};
// weathering-steel cladding, no windows; caps stand 0.8 m above the parapet. The survey's #6b4a3a is a
// sunlit photo value and the panel shader darkens it again, so the wall is lifted a step.
const PT_CORTEN = {
  style: 'blank', mat: 'panel', wall: '#7e5642', jointTone: 0.3, jointK: 0.15, trim: '#6b4a3a', trimMat: 'panel',
  baseH: 0, bay: 99, winW: 0.01, winH: 0.01, pierEvery: 0, cornice: 0.15, parapet: 0.6, lit: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8f9192' }, roofPlant: false,
};
const PT_CAP = PT_H + 0.17 + 0.8 - 0.6; // corten height under its 0.6 m parapet: top 0.8 m over the bars
// floor-to-ceiling lounge and stair glass (dark frames)
const PT_GLASS = {
  style: 'curtain', mat: 'panel', wall: '#2a2e33', trim: '#2a2e33', trimMat: 'panel', frame: '#25292d',
  glass: '#33505a', reflect: 0.75, accent: '#2c3034', spandrel: 2, pierEvery: 0,
  bay: 1.55, floorH: PT_F, groundH: PT_G, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1,
  baseH: 0, cornice: 0.3, parapet: 0.17, lit: 0.7, blinds: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8f9192' }, roofPlant: false,
};
// ground-floor commons: storefront glazing under a black fascia
const PT_STORE = {
  style: 'curtain', mat: 'panel', wall: '#1f2328', trim: '#1c2025', trimMat: 'panel', frame: '#1b1e22',
  glass: '#2c4048', reflect: 0.7, bay: 2.2, floorH: PT_G, groundH: 0, winW: 9, winH: 3.5, sill: 0.15, mullX: 1, mullY: 2,
  spandrel: 0, accent: '#1f2328', pierEvery: 0, baseH: 0, cornice: 1.0, parapet: 0.3, lit: 0.8, blinds: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#8c8e90' }, roofPlant: false,
};
// concrete plinth of a porch column
const PT_PLINTH = {
  style: 'blank', mat: 'concrete', wall: '#b9b5ac', trim: '#b9b5ac', trimMat: 'concrete', baseH: 0, bay: 99,
  winW: 0.01, winH: 0.01, pierEvery: 0, cornice: 0, parapet: 0, lit: 0, doors: false,
  roof: { type: 'flat', mat: 'concrete', color: '#bdb9b0' }, roofPlant: false,
};

// The windows step sideways from floor to floor (one per room; survey: period 3.3 m, mean 3.5 m).
// The facade shader keeps one window per bay in a fixed grid, so most storeys of each long wall get a
// one-storey patch of the same face, trimmed at one end and with one bay fewer or the same number:
// its windows, and the light panels between them, land somewhere else on every floor.
const STAGGER = [null, [1.0, 'L', -1], [0.6, 'R', 0], [0.3, 'L', -1], null, [1.0, 'R', -1], [0.6, 'L', 0]];
function stagger([x0, z0, x1, , , z1], { floors, y0 = PT_G, look = {}, ground = true }) {
  const L = x1 - x0, nb = Math.floor(L / PT_BAY + 0.4);
  const out = [];
  [z0, z1].forEach((z, side) => {
    // the ground storey's windows in the brick are smaller (survey 1.05 x 1.17 m)
    if (ground) {
      out.push({ type: 'patch', at: [x0 + L / 2, z], w: L, y: 0, h: PT_G, d: 0.03, bay: 3.5,
        winW: 1.05, winH: 1.17, sill: 0.85, sillH: 0, lintel: 0, pierEvery: 0, mullY: 1 });
    }
    for (let k = 0; k < floors; k++) {
      const s = STAGGER[(k + side * 3) % STAGGER.length];
      if (!s) continue;
      const [trim, end, dn] = s;
      const w = L - trim;
      out.push({ type: 'patch', at: [end === 'L' ? x0 + trim + w / 2 : x0 + w / 2, z], w, y: Math.max(0.01, y0 + k * PT_F),
        h: PT_F, d: 0.03, bay: w / (nb + dn), ...look });
    }
  });
  return out;
}
const bar = (ring, opts = {}) => ({ ring, height: PT_H, ...PT_BAR, features: stagger(ring, { floors: 7, ...opts }) });
// the N-West bar's south-east corner stops at the lobby link's north wall instead of overlapping it
const PT_NW_RING = [-986.1, -497.35, -952.56, -497.35, -952.56, -485.1, -953.96, -485.1, -953.96, -483.93, -986.1, -483.93];
// a porch column: a concrete plinth carrying two raking dark-steel legs that open into a V
// (the porch paving stands 0.7-1.1 m above the hall's floor line, so each plinth gets its own height)
const vColumn = (at, h) => ({
  box: { at, w: 0.9, d: 0.9 }, height: h, ...PT_PLINTH,
  features: [{ type: 'lattice', y: 0, w: 0.3, d: 0.02, h: PT_LIFT - h, top: 10, ribs: 0, rings: 1, th: 0.15, color: PT_STEEL }],
});

const PT_NE = rect(640, 120, 1078, 295);
const PT_SW = rect(180, 760, 610, 932), PT_SE = rect(722, 615, 1140, 790);
const PETERSON_PARTS = [
  // ---------------- North tower
  // N-East bar along 9th St (rooms N_30-N_49)
  bar(PT_NE),
  // its east end on Curran St (survey: 13.1 m deep end, 5.4 m of weathering steel with a 1.2 m
  // full-height glass slot on its north edge, panels with a narrow window stack on the south part)
  { ring: [-916.06, -509.86, -913.4, -509.86, -913.4, -508.66, -916.06, -508.66], height: PT_H, ...PT_GLASS, cornice: 0 },
  { ring: [-916.06, -508.66, -912.94, -508.66, -912.94, -503.26, -916.06, -503.26], height: PT_CAP, ...PT_CORTEN },
  { ring: [-916.06, -503.26, -912.94, -503.26, -912.94, -497.35, -916.06, -497.35], height: PT_H, ...PT_BAR,
    bay: 5.9, winW: 0.8, pierEvery: 0 },
  // N core (lifts, stairs) clad in weathering steel, glazed corner lounge N_28 on its north
  { ring: rect(515, 215, 640, 295), height: PT_CAP, ...PT_CORTEN },
  { ring: poly(545, 135, 640, 135, 640, 215, 515, 215, 515, 165), height: PT_H, ...PT_GLASS },
  // N-West bar (rooms N_01-N_19), one bar depth further south
  // (its patches stop at the notch; the core hides the north wall's last metres)
  { ...bar(rect(180, 295, 592, 467)), ring: PT_NW_RING },
  // west end on Northside Dr: weathering-steel end wall, full-height glass stair 3.5 m wide at its
  // north corner (survey)
  { ring: rect(132, 332, 180, 467), height: PT_CAP, ...PT_CORTEN },
  { ring: [-989.6, -497.35, -986.1, -497.35, -986.1, -494.46, -989.6, -494.46], height: PT_H, ...PT_GLASS, cornice: 0 },
  // lounge stack N_23 facing the link: glass, weathering-steel flank on its north
  { ring: rect(610, 318, 690, 452), height: PT_H, ...PT_GLASS },
  { ring: rect(606, 295, 694, 318), height: PT_CAP, ...PT_CORTEN },

  // ---------------- lobby link: double-height glass (a warm wood-slat ceiling shows through it),
  // black fascia, a roof terrace at level 3 behind a frameless glass guard
  {
    ring: rect(592, 452, 698, 615), height: PT_LIFT, ...PT_STORE, floorH: 6, bay: 1.5, winH: 6, sill: 0.85, mullY: 3,
    glass: '#5a4636', lit: 0.95, cornice: 0.6, parapet: 0.25,
    roof: { type: 'flat', mat: 'concrete', color: '#b9b7b1' },
    features: [
      { type: 'box', at: [-946.1, -478.8], w: 0.08, d: 12.2, h: 1.1, yaw: 0, mat: 'glass' },
      { type: 'box', at: [-953.6, -478.8], w: 0.08, d: 12.2, h: 1.1, yaw: 0, mat: 'glass' },
      { type: 'entrance', at: [-945.7, -478.8], w: 3.2, h: 2.8, canopy: { d: 2.2, color: '#1c1f23' } },
      { type: 'entrance', at: [-954, -478.8], w: 3.0, h: 2.8 },
    ],
  },

  // ---------------- South tower
  // core + lounge stacks S_28 (north, faces the courtyards) and S_21 (south)
  { ring: rect(670, 615, 722, 830), height: PT_CAP, ...PT_CORTEN },
  { ring: poly(605, 615, 670, 615, 670, 760, 585, 760, 585, 650), height: PT_H, ...PT_GLASS },
  { ring: rect(610, 790, 716, 916), height: PT_H, ...PT_GLASS },
  // S-West bar along 8th St (rooms S_01-S_19)
  bar(PT_SW),
  { ring: rect(132, 797, 180, 932), height: PT_CAP, ...PT_CORTEN },
  { ring: [-989.6, -461.08, -986.1, -461.08, -986.1, -458.19, -989.6, -458.19], height: PT_H, ...PT_GLASS, cornice: 0 },
  // ground floor of the S tower: kitchen S128 (glass to the west court), and on 8th St a
  // double-height glass lobby with a wood-slat ceiling. Its door opens at grade (1.6 m above the
  // floor line here) onto a red-brick paver plaza under a deep steel louvre canopy.
  { ring: rect(515, 615, 600, 748), height: PT_G, ...PT_STORE },
  {
    ring: rect(600, 760, 705, 921), height: PT_LIFT, ...PT_STORE, floorH: 6, bay: 1.5, winH: 6, sill: 1.9, mullY: 2,
    cornice: 0.5, glass: '#5a4636', lit: 0.95,
    features: [
      { type: 'door', at: [-949.2, -448.52], kind: 'main', family: 'glass', w: 3.0, h: 2.8, canopy: false },
      { type: 'trellis', on: 'ground', at: [-946.5, -446.3], w: 13, d: 4.6, yaw: 0, y: 4.9, every: 0.42, slat: 0.08, th: 0.42, color: '#34373b', beam: PT_STEEL },
    ],
  },
  // S-East bar (rooms S_31-S_49), floors 3-8 lifted over the double-height front porch; the porch
  // ceiling is cedar slats
  {
    ring: PT_SE, minHeight: PT_LIFT, height: PT_H, ...PT_BAR, baseH: 0.4, base: '#2a2f34', baseMat: 'panel',
    features: [
      ...stagger(PT_SE, { floors: 6, y0: 0, look: { groundH: 0, baseH: 0 }, ground: false }),
      { type: 'box', on: 'ground', at: [-935.5, -465.57], w: 16.4, d: 13.4, h: 0.06, y: -0.07, yaw: 0, color: PT_CEDAR, mat: 'timber' },
    ],
  },
  // its east end on Curran St: weathering-steel upper floors, glass corner, dark recessed ground storey
  { ring: rect(1140, 650, 1188, 790), minHeight: PT_G, height: PT_CAP, ...PT_CORTEN },
  { ring: rect(1140, 617, 1182, 650), minHeight: PT_G, height: PT_H, ...PT_GLASS },
  { ring: rect(1145, 625, 1182, 785), height: PT_G, ...PT_STORE, cornice: 0.3, glass: '#25333a' },
  // porch columns: V pairs of raking dark steel on concrete plinths (survey: plinths ~10.5 m apart N-S)
  vColumn([-940.2, -471.1], 1.3), vColumn([-940.2, -460.0], 1.67), vColumn([-932.2, -471.1], 1.43), vColumn([-932.2, -460.0], 1.73),
];

const PETERSON = {
  hidden: true,
  ...PT_BAR,
  parts: PETERSON_PARTS,
  note: 'Rebuilt from official floor plans (floors 1 and 5), the GT parking map and housing/news photos (Aug 2026): '
    + 'two 8-storey towers of offset E-W bars, glass lobby link with roof terrace, lifted S-East bar over the porch. '
    + 'Survey (phone LiDAR + photos, Dec 2026): 8 storeys, 3.25 m brick ground storey + 7 x 2.94 m, parapet 24.0 m, '
    + 'corten caps +0.8 m, lifted bar underside 6.25 m; windows 1.02 x 1.57 m staggered floor to floor (patches); '
    + 'panels #6e6966 / #807f7d / #b8ada6 (light panels as piers on every other bay line), brick #504b44, corten '
    + 'rendered warmer (#6b4a3a) than the overcast survey read it. Plan vs survey: the survey puts the N-West bar\'s '
    + 'north face 16.1 m south of the N-East bar\'s (plans 13.65 m, survey med confidence) and the west end ~4 m '
    + 'further east (med-low). Both kept from the plans: the overall N-S depth and bar depth agree with the survey, '
    + 'the 2.5 m is within its error over a 50 m walk, and moving the N-West wing would push it into the lobby link. '
    + 'The NE-bar east end cladding (5.4 m corten, 1.2 m glass slot, panels to the south) and the 3.5 m west stair '
    + 'glass are from the survey. The real porch columns rake; the south entrance is drawn on the S tower base, '
    + 'where the survey walked past it (the plan has no doors on the lobby link\'s south end).',
};

// ---------------------------------------------------------------------------------------------
// West Village Dining Commons (2018). Two map footprints: the glass dining hall (#2066864460, 38 x 48 m)
// and the lower service block to its east (#2066864456, 30 x 18 m). Heights, the 1.0 m mullion module,
// colours and the service side are from a phone LiDAR/photo survey (Dec 2026).
// The storefront and its covered terrace face EAST, onto the lawn at the 8th St / McMillan St corner:
// the survey walk ran along the lawn path (OSM footway at z -395.6), then north along the terrace
// 1.8 m in front of the glass, which is the OSM footway at x -751.9 beside the hall's east wall, and
// came out on 8th St at the north end. The service side (corrugated box, tan brick, loading door,
// 2.1 m higher grade) is the service block's south wall on the lane by Folk Hall.
// Both footprints hang off the service block: its floor line (24.8 m, the mean ground under it) is the
// terrace level, about 1 m above the lawn path; the hall's own mean ground is 1.5 m higher, which
// would have lifted its storefront off the terrace. So the hall is hidden and rebuilt as a part.
const WV_F = 24.82; // floor line of both blocks (the service block's mean ground)
const WV_WHITE = '#e4e1dd', WV_DECK = '#b0b6c2', WV_FRAME = '#353d32', WV_CONC = '#c9c6bc';
const WV_METAL = '#b0b2b1', WV_TAN = '#c7a990';
const WV_HALL_RING = [-784.2, -426.2, -784.3, -424.0, -791.1, -424.0, -791.4, -419.6, -791.9, -389.5, -787.0, -389.3,
  -787.0, -378.7, -757.9, -378.0, -757.8, -380.0, -754.3, -380.1, -754.1, -388.7, -753.1, -425.1];
const WV_PLAIN = {
  style: 'blank', mat: 'concrete', wall: WV_CONC, trim: WV_CONC, trimMat: 'concrete', baseH: 0, bay: 99, winW: 0.01, winH: 0.01,
  pierEvery: 0, cornice: 0, parapet: 0, lit: 0, doors: false, roofPlant: false, roofScreen: null,
  roof: { type: 'flat', mat: 'concrete', color: WV_CONC },
};
// corrugated metal over a tan brick base, a strip of windows high up (the service side, both blocks)
const WV_SERVICE = {
  mat: 'ribbed', wall: WV_METAL, jointK: 0.3, base: WV_TAN, baseMat: 'brick', baseH: 1.2, frame: WV_FRAME, glass: '#3a454c',
  winW: 9, winH: 0.8, sill: 9.0, mullX: 3, mullY: 1, spandrel: 0, band: 0, pierEvery: 0,
};
// the covered terrace in front of the storefront, at the hall's floor, with three 0.27 m steps down
// to the lawn on its open sides (collidable, so you can walk up them)
const wvTerrace = (grow, drop) => ({
  ring: [-753.5 + (grow ? 0 : 0), -425.3 - grow, -746.4 + grow, -425.3 - grow, -746.4 + grow, -395.6 + Math.min(grow, 1.0),
    -754.3, -395.6 + Math.min(grow, 1.0)],
  height: 0.01 - drop, ...WV_PLAIN,
});

const WEST_VILLAGE = {
  style: 'metal', height: 12.2, ...WV_SERVICE, trim: WV_CONC, trimMat: 'concrete',
  bay: 3.0, floorH: 12.2, groundH: 0, ground: 'same', cornice: 0.3, parapet: 0.3, lit: 0.3,
  roof: { type: 'flat', mat: 'membrane', color: '#c8c7cd' }, roofPlant: false,
  features: [
    // service side on the lane: a 21 m corrugated box between tan brick piers, the lower tan brick
    // service block with louvres and a white door to the west of it
    ...[[-745.6, -377.0], [-724.6, -376.4]].map((at) => ({ type: 'patch', at, w: 1.2, y: 0, d: 0.15, style: 'blank', mat: 'brick', wall: WV_TAN, baseH: 0, cornice: 0 })),
    { type: 'patch', at: [-748.7, -377.15], w: 5.0, y: 0, h: 4.1, d: 0.3, style: 'blank', mat: 'brick', wall: WV_TAN, baseH: 0, cornice: 0 },
    { type: 'louvres', at: [-749.6, -377.15], w: 2.2, y: 1.6, h: 1.6, d: 0.35, every: 0.12, color: '#c9c9c4', frame: '#bdbdb8' },
    { type: 'panel', at: [-747.2, -377.15], w: 1.0, y: 1.45, h: 2.15, d: 0.33, color: '#ecebe6', frame: true },
    { type: 'patch', at: [-721.5, -380.8], w: 1.2, y: 0, d: 0.15, style: 'blank', mat: 'brick', wall: WV_TAN, baseH: 0, cornice: 0 },
    // a glazed corner toward the lawn, beside the hall
    { type: 'patch', at: [-746.8, -393.9], w: 8, y: 0, d: 0.05, style: 'curtain', bay: 1.0, winW: 9, winH: 20, sill: 0, mullX: 1, mullY: 4,
      spandrel: 0, frame: WV_FRAME, glass: '#3d4a52', reflect: 0.6, baseH: 0.3, base: WV_CONC, baseMat: 'concrete', floorH: 12.2 },
  ],
  parts: [
    // the dining hall: a glass ground storey to the second-floor slab (30.0-30.4 m above sea level here,
    // 5.2-5.6 m over the terrace; survey 5.0-5.4) under a tall glazed upper storey to 13.9 m, 1.0 m
    // mullions on both, transoms near 9.9 and 11.9 m. The dining room floor inside is 25.0 m, a
    // 0.18 m threshold above the terrace.
    {
      ring: WV_HALL_RING, height: 13.9,
      style: 'curtain', mat: 'panel', wall: '#d6d4cf', trim: WV_WHITE, trimMat: 'panel', frame: WV_FRAME,
      glass: '#3b4a51', reflect: 0.55, spandrel: 0, accent: '#d6d4cf', pierEvery: 0,
      bay: 1.0, groundH: 5.18, floorH: 8.72, ground: 'same', winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 4,
      base: WV_CONC, baseMat: 'concrete', baseH: 0.3, band: 0.4, cornice: 0, parapet: 0, lit: 0.75, blinds: 0,
      roof: { type: 'flat', mat: 'membrane', color: '#d9d8d4' }, roofPlant: false,
      nameplate: 'WEST VILLAGE',
      // the parking (W) and lane (S) sides are the service skin: corrugated metal on tan brick
      sides: {
        W: { ...WV_SERVICE, baseH: 3.0, winH: 1.4, sill: 1.0, mullX: 3, bay: 3.0 },
        S: { ...WV_SERVICE, baseH: 3.0, winH: 1.4, sill: 1.0, mullX: 3, bay: 3.0 },
      },
      features: [
        // main doors, a 1.8 x 2.45 m pair in the storefront, opening onto the terrace
        { type: 'entrance', at: [-753.66, -404.55], w: 1.8, h: 2.45 },
        // second-floor slab carried out over the terrace as a balcony with a glass guard
        { type: 'ledge', side: 'E', y: 5.58, th: 0.4, d: 3.2, color: WV_WHITE, mat: 'concrete' },
        { type: 'ledge', side: 'N', y: 5.58, th: 0.4, d: 2.0, color: WV_WHITE, mat: 'concrete' },
        { type: 'box', on: 'ground', at: [-750.35, -410.0], w: 0.05, d: 29, h: 1.0, y: 5.58, yaw: -1.57, mat: 'glass' },
        // slender round white posts at the terrace edge and along 8th St carry the roof plane
        { type: 'colonnade', at: [-753.6, -410.5], w: 29, d: 7.0, h: 13.95, spacing: 9.5, colR: 0.17, color: WV_WHITE, beam: 0.05, roof: false },
        { type: 'colonnade', at: [-768.6, -425.7], w: 30, d: 4.6, h: 13.95, spacing: 9.5, colR: 0.17, color: WV_WHITE, beam: 0.05, roof: false },
      ],
    },
    // the thin white roof plane oversailing the hall (top 14.5 m), its underside a grey-blue metal deck
    {
      ring: [-792.9, -431.0, -745.9, -431.0, -745.9, -395.0, -753.0, -395.0, -753.0, -377.0, -792.9, -377.0],
      minHeight: 13.95, height: 14.5, ...WV_PLAIN, mat: 'plain', wall: WV_WHITE, trim: WV_WHITE,
      roof: { type: 'flat', mat: 'membrane', color: '#dcdbd7' },
      features: [
        { type: 'box', on: 'ground', at: [-772.95, -404.0], w: 39.9, d: 53.9, h: 0.02, y: -0.03, yaw: 0, color: WV_DECK, mat: 'ribbed' },
        { type: 'box', on: 'ground', at: [-749.45, -413.0], w: 7.0, d: 35.9, h: 0.02, y: -0.03, yaw: 0, color: WV_DECK, mat: 'ribbed' },
      ],
    },
    // the terrace and its steps
    wvTerrace(0, 0), wvTerrace(0.6, 0.27), wvTerrace(1.2, 0.54), wvTerrace(1.8, 0.81),
  ],
  note: 'Survey (phone LiDAR + photos, Dec 2026), heights above the terrace: storefront glass 4.9, slab underside 5.0, '
    + 'second floor 5.4, upper glazing 13.9 (transoms 9.9 / 11.9), roof plane ~14.5 (low conf.); 1.0 m mullions; door '
    + 'pair 1.8 x 2.45 m; posts / slab #e4e1dd, deck #b0b6c2, frames #353d32, concrete #c9c6bc. Service side: corrugated '
    + '#b0b2b1 box ~21 m x 10.4 m over the 2.1 m higher back grade, strip windows 7.2-8.0 m, tan brick #c7a990 piers and '
    + 'a 2.7 m service block. Entrance moved from the 8th St (N) side to the east storefront: the survey magnetometer said '
    + 'east (low-med) and its walk matches the OSM footways along the east wall and the lawn exactly; the N side keeps '
    + 'glass and posts (street view) but no door. Terrace depth 7 m and post spacing 9.5 m are visual guesses.',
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
  mat: 'brick', wall: '#a8543a', trim: '#ddd6c4', trimMat: 'stone', base: '#cfc6b2', baseMat: 'stone', baseH: 0.9,
  frame: '#ece9e0', glass: '#1e262d', bay: 3.2, floorH: 3.2, winW: 1.15, winH: 1.7, sill: 0.85, mullX: 2, mullY: 2,
  band: 0.3, cornice: 0.5, lintel: 0.22, sillH: 0.12, lit: 0.5, blinds: 0.5,
  roof: { type: 'hip', mat: 'slate', color: '#55575b', pitch: 32, overhang: 0.35 },
};

// 1960s halls re-clad/renovated (Montag, Freeman, Fitten): brick, paired punched windows with dark
// frames, a dark glazed clerestory band crowning the walls
function sixtiesPunched(H, note) {
  return {
    style: 'midcentury', mat: 'brick', wall: '#a6593b', trim: '#c9c3b6', trimMat: 'concrete', base: '#a6593b', baseMat: 'brick', baseH: 0.3,
    bay: 3.4, floorH: 3.3, winW: 0.85, winH: 1.5, group: 2, gap: 0.25, sill: 0.95, mullX: 1, mullY: 2, frame: '#2c3034', glass: '#1c242b',
    band: 0, cornice: 0, lintel: 0, sillH: 0.08, parapet: 0, lit: 0.5, blinds: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#a7a6a1' },
    parts: [{ inset: 0.05, minHeight: H, height: H + 1.3, style: 'curtain', mat: 'panel', wall: '#26292d', frame: '#2b2f33', glass: '#28323a',
      bay: 1.4, floorH: 1.3, winW: 9, winH: 9, sill: 0, spandrel: 0, parapet: 0.15, cornice: 0.15, trim: '#2b2f33',
      roof: { type: 'flat', mat: 'membrane', color: '#a7a6a1' } }],
    note,
  };
}

// Woodruff North/South (1980s): brick towers with stacked horizontal window bands, concrete canopies on round columns
const WOODRUFF = {
  style: 'midcentury', mat: 'brick', wall: '#a2513a', trim: '#c7c1b3', trimMat: 'concrete', base: '#bdb6a8', baseMat: 'concrete', baseH: 0.8,
  bay: 3.6, floorH: 3.0, winW: 2.5, winH: 1.15, sill: 1.0, mullX: 3, mullY: 1, frame: '#3a3d40', glass: '#1d252c',
  band: 0, cornice: 0.25, lintel: 0, sillH: 0.06, parapet: 0.5, lit: 0.5,
  roof: { type: 'flat', mat: 'gravel', color: '#9b978e' },
  note: 'housing photos: brick, horizontal windows, glazed stair/lounge stacks, concrete entry canopies on round columns '
    + '(canopies not modelled: their exact place is not known)',
};

function PALOMA(height, ground, note) {
  return {
    style: 'apartments', height, mat: 'brick', wall: '#9c4a37', trim: '#e3dccd', trimMat: 'plain', frame: '#f0eee8',
    base: '#d9ceb5', baseMat: 'brick', baseH: ground === 'storefront' ? 4.8 : 1.0, bay: 3.6, floorH: 3.1, groundH: 4.8, ground,
    winW: 1.8, winH: 1.75, sill: 0.7, mullX: 2, mullY: 2, balcony: 0, band: 0, cornice: 0.5, parapet: 0.9, glass: '#25303a',
    accent: '#747b80', pierEvery: 3, pierW: 3.2,
    roof: { type: 'flat', mat: 'membrane', color: '#cfd0cd' },
    note,
  };
}

// low brick service/office buildings (1970s-90s): brown or red brick, small windows, flat light roof
function serviceBrick(height, wall, note, extra = {}) {
  return {
    style: 'midcentury', height, mat: 'brick', wall, trim: '#c2baa8', trimMat: 'concrete', base: wall, baseMat: 'brick', baseH: 0.3,
    bay: 4.0, floorH: 4.0, winW: 1.0, winH: 2.0, sill: 0.9, mullX: 1, mullY: 2, frame: '#2e3236', glass: '#20272d',
    band: 0, cornice: 0.35, lintel: 0, sillH: 0.06, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#d6d5cf' },
    note, ...extra,
  };
}

// 1980s ISyE brick group: orange-red brick with long dark ribbon windows
function iseBrick(height, note, extra = {}) {
  return {
    style: 'midcentury', height, mat: 'brick', wall: '#a8502f', trim: '#a8502f', frame: '#2a2d30', glass: '#252e35',
    reflect: 0.35, bay: 3.2, floorH: 3.9, groundH: 4.2, winW: 3.2, winH: 1.3, sill: 1.0, mullX: 3, parapet: 0.8,
    cornice: 0, band: 0, base: '#a8502f', baseH: 0,
    roof: { type: 'flat', mat: 'gravel', color: '#8e8d88' },
    note, ...extra,
  };
}

export default {
  'Caldwell Residence Hall': finHall(14.3, 'EW', { note: 'housing photo: fins on the long E/W sides, blank N/S ends with the name' }),
  'Folk Residence Hall': finHall(14.3, 'EW', { note: 'housing photo; same 1960s fin-wall type as Caldwell' }),
  'Armstrong Residence Hall': finHall(11.1, 'EW', { note: 'housing photo; same 1960s fin-wall type as Caldwell' }),
  'Fulmer Residence Hall': finHall(11.1, 'NS', { note: 'housing photo: fins on the long N/S sides, blank ends' }),
  'Hefner Residence Hall': finHall(14.3, 'EW', { note: 'no own photo yet: assumed same type as its neighbours Armstrong/Caldwell' }),
  'Harold E. Montag Residence Hall': sixtiesPunched(11.1, 'housing photo: brick, paired punched windows, dark glazed clerestory band on top, glass link to Freeman'),
  'Y. Frank Freeman Residence Hall': sixtiesPunched(11.1, 'housing photo: as Montag; glass-roofed lobby link on the S'),
  'Louise M. Fitten Hall': sixtiesPunched(14.3, 'housing photo: brick, paired windows, low glazed entrance wing with dark canopy'),
  'George W. and Irene K. Woodruff Residence Hall North': WOODRUFF,
  'George W. and Irene K. Woodruff Residence Hall South': WOODRUFF,
  'Center Street Apartments': {
    ...NEO, wall: '#9a4934', floorH: 3.1, bay: 3.3, winW: 1.2, winH: 1.55, band: 0.28, baseH: 1.0,
    roof: { type: 'hip', mat: 'slate', color: '#5b5d60', pitch: 26, overhang: 0.3 },
    features: [
      { type: 'gablet', at: [-544, -520], w: 9, h: 4, coping: true }, { type: 'gablet', at: [-544, -502], w: 9, h: 4, coping: true },
      { type: 'gablet', at: [-484, -463], w: 9, h: 4, coping: true }, { type: 'gablet', at: [-484, -445], w: 9, h: 4, coping: true },
      // half-round bay stacks in buff brick with a parapet above the eaves (housing photos)
      ...[[-578, -520], [-556, -520], [-532, -520], [-510, -520], [-578, -502], [-510, -502], [-532, -463], [-516, -463], [-500, -463], [-484, -463], [-468, -463], [-452, -463], [-436, -463], [-532, -445], [-436, -445]].map((at) => ({
        type: 'tower', at, from: 'ground', w: 5, d: 5, h: 17.2, sides: 10, style: 'dorm', mat: 'brick', wall: '#b9a58a',
        trim: '#ddd6c4', band: 0.3, bay: 2, winW: 1.0, winH: 1.5, roof: { type: 'flat', h: 0.4, color: '#9d9a92' },
      })),
    ],
    note: 'housing photos (N and S buildings): orange brick with cast-stone bands, buff-brick half-round bay stacks, '
      + 'hipped grey roofs with a cross gable mid-bar; turret positions read off the satellite view',
  },
  'John Patrick Crecine Apartments': {
    ...NEO, wall: '#a24d33', floorH: 3.1, cornice: 0.6, trim: '#d9d2c0',
    roof: { type: 'hip', mat: 'slate', color: '#5f6164', pitch: 24, overhang: 0.3 },
    features: [
      // round corner tower with a copper (verdigris) drum cap over the entrance
      { type: 'tower', at: [-617, -461], from: 'ground', w: 10, d: 10, h: 18, sides: 16, style: 'dorm', mat: 'brick', wall: '#a24d33',
        trim: '#d9d2c0', bay: 2.2, winW: 1.6, winH: 2.2, band: 0.3, roof: { type: 'dome', h: 1.6, color: '#6f9c94' } },
    ],
    note: 'housing photo + satellite: brick + cast-stone, grey pitched roofs with light cross gables, round glazed tower with a green copper cap at the elbow of the two wings',
  },
  'Nelson-Shell Residence Hall': {
    ...NEO,
    features: [
      // gabled entrance pavilion with the round cast-stone portico (housing photos)
      { type: 'gablet', at: [-845, -298.5], w: 11, h: 5, d: 5, coping: true },
      { type: 'portico', at: [-845, -298.5], w: 9, d: 4.5, h: 7, columns: 4, color: '#e0dacb' },
      { type: 'gablet', at: [-842, -312.5], w: 10, h: 4.5, d: 5, coping: true },
      { type: 'gablet', at: [-849, -226], w: 8, h: 3.5 },
      { type: 'gablet', at: [-876.5, -270], w: 8, h: 3.5 },
    ],
    note: 'housing photos (2): brick + cast-stone bands, slate hip roof, gabled pavilion with a round cast-stone '
      + 'portico on the inner face of the N wing facing the paved courtyard (satellite); street views N and W show '
      + 'stone-striped ground storey and gabled bays',
  },
  'William R. and Jeanette S. Maulding Residence Hall': {
    ...NEO, floorH: 3.3,
    features: [
      { type: 'gablet', at: [-862, -142], w: 9, h: 4.5 },
      { type: 'gablet', at: [-836, -99.5], w: 9, h: 4.5 },
      // tall brick chimney stack beside the entry bay (photo)
      { type: 'tower', at: [-857, -104], from: 'ground', w: 2.4, d: 2.4, h: 26, style: 'blank', mat: 'brick', wall: '#9b4a35', roof: { type: 'flat', h: 0.4, color: '#d8d2c2' } },
    ],
    note: 'housing photo: cast-stone bay under a steep gable, brick chimney stack, arched passage; positions approximate',
  },
  'Eighth Street Apartments West': {
    ...NEO,
    features: [-858, -850, -842].map((x) => ({ type: 'gablet', at: [x, -512], w: 7.5, h: 4 })),
    note: 'housing photo: triple steep gables over the cast-stone entry bays; side approximate',
  },
  'Eighth Street Apartments East': {
    ...NEO,
    features: [{ type: 'gablet', at: [-724.5, -477], w: 8, h: 4 }, { type: 'gablet', at: [-750, -512], w: 8, h: 4 }],
    note: 'housing photo: gable with louvre over a cast-stone window bay',
  },
  'Eighth Street Apartments South': {
    ...NEO,
    features: [-807, -799, -791].map((x) => ({ type: 'gablet', at: [x, -449.5], w: 7.5, h: 4.2 })),
    note: 'housing photo: three steep gables (centre one with a stone plaque) over the 8th St front',
  },
  'Zbar Residence Hall': {
    ...NEO,
    features: [{ type: 'gablet', at: [-768, -219.5], w: 9, h: 5 }, { type: 'gablet', at: [-768, -205.5], w: 9, h: 5 }],
    note: 'housing photo: central gable with oculus over a white cast-stone bay window stack',
  },
  'Campus Recreation Center': CRC,
  'Georgia Tech Police': {
    style: 'midcentury', height: 10, mat: 'brick', wall: '#b0683f', trim: '#c9c3b6', trimMat: 'concrete', frame: '#8e959b',
    glass: '#3d4c55', reflect: 0.45, bay: 4, floorH: 4.6, groundH: 4.8, winW: 3.2, winH: 1.8, sill: 1.0, mullX: 4,
    parapet: 0.5, cornice: 0.25,
    roof: { type: 'flat', mat: 'membrane', color: '#e7e5df' },
    features: [
      { type: 'sign', side: 'S', t: 0.62, text: 'GEORGIA TECH POLICE', y: 7.3, size: 0.8, color: '#f3f0e8' },
      // W end: three-storey glass box under an up-swept white roof blade; glass wraps onto the S front
      { type: 'patch', side: 'W', t: 0.5, w: 17, style: 'curtain', winW: 3, winH: 4.4, sill: 0, mullX: 2, mullY: 2, frame: '#b4bbc0', glass: '#3e4f58' },
      { type: 'patch', at: [-655, -600], w: 14, style: 'curtain', winW: 3, winH: 4.4, sill: 0, mullX: 2, mullY: 2, frame: '#b4bbc0', glass: '#3e4f58' },
      { type: 'ledge', side: 'W', y: 10.2, top: 10.3, d: 2.2, th: 0.35, color: '#eeeeea' },
      { type: 'entrance', at: [-645, -600], w: 3, h: 3, canopy: true },
      { type: 'panel', side: 'E', t: 0.35, w: 3.5, y: 0, h: 3.6, color: '#c2bcb0' },
      { type: 'panel', side: 'E', t: 0.6, w: 3.5, y: 0, h: 3.6, color: '#c2bcb0' },
    ],
    note: 'street views N/E/S/W 2025 + satellite: long tan-orange brick station with strip windows, a three-storey glass '
      + 'W end under an up-swept white roof edge, garage doors on the E; map height 8 raised to 10',
  },
  'CREATE-X': {
    style: 'midcentury', height: 8, mat: 'brick', wall: '#9b4f37', trim: '#c4bcab', frame: '#2c3034', glass: '#2a343b',
    bay: 3.4, floorH: 4, winW: 2.4, winH: 1.8, sill: 0.9, mullX: 2, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#ecebe6' },
    features: [...[-950, -945, -940, -935].map((x) => ({ type: 'box', at: [x, -376], w: 3, d: 14, h: 1.2, color: '#9aa3a8', mat: 'glass' }))],
    note: 'satellite only (no street view returned): low brick building with a white roof and a row of skylights; storeys '
      + 'and wall colour assumed; map height 14.2 cut to 8',
  },
  'Georgia Tech Human Resources Building': {
    style: 'midcentury', height: 8, mat: 'brick', wall: '#a35a3e', trim: '#d8d2c4', frame: '#33373b', glass: '#2c3840',
    bay: 3.4, floorH: 4, winW: 2.2, winH: 1.8, sill: 0.9, mullX: 2, band: 0.3, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#eeede8' },
    note: 'satellite only (no street view returned): two-storey office with rounded corners and a white roof; brick assumed',
  },
  'Commander Building': {
    style: 'midcentury', height: 11, mat: 'brick', wall: '#a35a3e', trim: '#cfc8b8', frame: '#33373b', glass: '#2c3840',
    bay: 3.2, floorH: 3.6, winW: 1.3, winH: 1.6, sill: 0.9, mullX: 1, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#e8e7e2' },
    note: 'satellite only: square three-storey block with a white roof between the West Campus dorms; brick assumed '
      + '(the brick wall with a roll-up door in the West Village street view may be this building)',
  },
  'Southern Regional Education Board': {
    style: 'midcentury', height: 11, mat: 'brick', wall: '#9a4d38', trim: '#d6d0c3', frame: '#3b4045', glass: '#2d3b44',
    reflect: 0.4, bay: 3.4, floorH: 3.7, winW: 2.8, winH: 1.7, sill: 0.9, mullX: 2, band: 0.35, parapet: 0.7,
    roof: { type: 'flat', mat: 'membrane', color: '#eceae4' },
    features: [{ type: 'entrance', side: 'S', t: 0.5, w: 4, h: 3.2, canopy: true }],
    note: 'satellite only (street views came back blank): three-storey office block with a white roof and S parking; '
      + 'red brick with strip windows assumed',
  },
  'Colonel Frank F. Groseclose Building': iseBrick(12, 'street views W/SW/NW 2025 + satellite: three-storey orange-red '
    + 'brick ISyE block with long dark ribbon windows, glazed recessed corner entrance with a white column, grey gravel roof',
    { features: [{ type: 'patch', at: [-509, -12], w: 7, y: 0, h: 8, winW: 3, winH: 3.4, sill: 0.3, mullX: 2, mullY: 2, wall: '#e9e8e4', mat: 'panel' },
      { type: 'steps', at: [-509, -12], w: 4, n: 8 }] }),
  'ISyE Annex': iseBrick(10, 'satellite only (no street view returned): grey gravel roof with a plant box, same complex and '
    + 'brick/ribbon look as Groseclose assumed; map height 16.4 cut to 10',
    { features: [{ type: 'box', at: [-470, 40], w: 7, d: 7, h: 2.5, color: '#8a8a86' }] }),
  'Environmental Science, Health, and Safety': {
    style: 'midcentury', height: 7.5, mat: 'block', wall: '#cfc6b4', trim: '#bdb4a2', frame: '#3a3c3e', glass: '#2c353b',
    bay: 4, floorH: 3.7, winW: 2.4, winH: 1.4, sill: 0.9, mullX: 2, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#e6e5df' },
    note: 'satellite only (no street view returned): two-storey block with a white membrane roof and plant, parking E/S; '
      + 'wall material and colour are a guess (tan block); map height 14.1 cut to 7.5',
  },
  'Office of Information Technology Planning and Programming': {
    style: 'midcentury', height: 5.5, mat: 'stucco', wall: '#d9dad6', trim: '#cfd0cc', accent: '#6a4636', frame: '#2c2f33',
    glass: '#2a3238', bay: 4, floorH: 5.5, winW: 3.2, winH: 1.6, sill: 1.0, mullX: 2, pierEvery: 2, pierW: 1.4,
    base: '#6a4636', baseMat: 'brick', baseH: 1.0, parapet: 0.8, cornice: 0.3,
    roof: { type: 'flat', mat: 'membrane', color: '#e3e2dc' },
    note: 'street views N/E/S 2025 (partly blacked out) + satellite: one-storey pale stucco office (two offset blocks) '
      + 'with brown-brick piers and plinth, strip windows, white roof with plant; map height 14.3 cut to 5.5',
  },
  'Capital Assets Accounting Staging': serviceBrick(6, '#a8613f', 'street views N/E/S/W 2025 + satellite: single-storey '
    + 'orange-brown brick office/warehouse, a short row of windows on the E, long blank W wall, white roof; map height 15.9 cut to 6',
    { bay: 4.5, winW: 1.6, winH: 1.6, sill: 1.0, mullX: 2 }),
  'Ivan Allen College of Liberal Arts': {
    style: 'collegiate', height: 7.8, mat: 'brick', wall: '#a54a35', trim: '#f2f0ea', frame: '#f2f0ea', glass: '#2f3a40',
    bay: 3.2, floorH: 3.8, winW: 1.3, winH: 2.0, sill: 0.9, mullX: 2, mullY: 3, lintel: 0.3, sillH: 0.15,
    base: '#8c4030', baseH: 0.5, cornice: 0.45,
    roof: { type: 'hip', mat: 'slate', color: '#6d7175', pitch: 30, overhang: 0.5 },
    features: [
      { type: 'portico', side: 'S', t: 0.55, w: 9, d: 3, h: 7.8, columns: 4, pediment: true, color: '#f4f2ec' },
      { type: 'gablet', side: 'S', t: 0.2, w: 9, h: 3.2, d: 0.4 },
      { type: 'gablet', side: 'S', t: 0.85, w: 9, h: 3.2, d: 0.4 },
    ],
    note: 'street views S/W 2025 + satellite: two-storey red-brick Georgian office (former commercial building on '
      + 'Northside/10th), grey hipped roof with front gables, white columned entrance portico, white sash windows. '
      + 'Map height 16 cut to 7.8 eaves',
  },
  'Georgia Tech Research Institute South Building': {
    style: 'midcentury', height: 12, mat: 'brick', wall: '#9e4b36', trim: '#9e4b36', frame: '#2c3034', glass: '#2a343b',
    bay: 4.5, floorH: 4, winW: 1.4, winH: 1.6, sill: 1.0, group: 2, gap: 0.6, parapet: 0.7, cornice: 0,
    roof: { type: 'flat', mat: 'membrane', color: '#7e7569' },
    features: [{ type: 'entrance', side: 'N', t: 0.5, w: 4, h: 3, surround: '#7a3a2b' }],
    note: 'street views N/W/NE 2025 + satellite: plain three-storey red-brick block, few deep-set windows, brown roof '
      + 'with a raised centre section',
  },
  'The Salvation Army': {
    style: 'retail', height: 6.5, mat: 'brick', wall: '#c8ad86', trim: '#9c8e78', trimMat: 'ribbed', accent: '#9c8e78',
    frame: '#3a3a38', glass: '#323c40', bay: 4, floorH: 6.5, ground: 'storefront', groundH: 3.6, parapet: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#2f3234' },
    features: [
      // the standing-seam metal mansard canopy along the N and E fronts
      { type: 'awning', side: 'N', d: 3.2, y: 4.6, drop: 1.8, color: '#9d9078' },
      { type: 'awning', side: 'E', d: 3.2, y: 4.6, drop: 1.8, color: '#9d9078' },
      { type: 'entrance', side: 'E', t: 0.15, w: 4, h: 3, surround: '#cbb58f' },
    ],
    note: 'street views N/E/W 2025 + satellite: one-to-two storey tan-brick community centre, a sloping brown metal '
      + 'canopy roof over the N/E storefronts, blank tan W wall, black flat roof. Map height 12 cut to 6.5',
  },
  'Georgia Tech School of Music - Couch Building': {
    style: 'collegiate', height: 11, mat: 'brick', wall: '#8d4434', trim: '#c9bfa7', trimMat: 'stone', frame: '#e8e4da',
    glass: '#2b3338', bay: 3.6, floorH: 4.2, groundH: 3.2, winW: 2.6, winH: 2.6, sill: 0.9, mullX: 3, mullY: 3,
    band: 0.25, cornice: 0.5, parapet: 0.9, base: '#9c9384', baseMat: 'stone', baseH: 1.2,
    roof: { type: 'flat', mat: 'membrane', color: '#d8d6cf' },
    features: [
      { type: 'portal', side: 'E', t: 0.6, w: 9, h: 6, d: 1.2, open: 2.4, arch: 1, color: '#8d4434' },
      { type: 'steps', side: 'E', t: 0.6, w: 5, n: 10 },
      // N recital hall: tall round-arched windows over a row of small ones
      { type: 'patch', side: 'N', t: 0.5, w: 12, y: 4.5, h: 6.5, d: 0.05, bay: 2.4, floorH: 6.5, winW: 1.3, winH: 4.4, sill: 0.9, arch: 1, mullX: 2, mullY: 4 },
    ],
    note: 'street views N/E/S/W 2025: 1930s red-brick school (former Couch School) with stone trim, big multi-pane '
      + 'windows, raised basement and a long stair up to an arched entrance on the E; the N recital hall has tall '
      + 'round-arched windows (patch on the N wall)',
  },
  'Structural Engineering and Materials Research Lab': {
    style: 'warehouse', height: 13, mat: 'ribbed', wall: '#d8cfaa', accent: '#ecebe4', trim: '#d0c79f', trimMat: 'ribbed',
    frame: '#4a4a48', glass: '#3a4248', bay: 6, floorH: 13, groundH: 0, ground: 'blank', winW: 0.01, winH: 0.01,
    base: '#9a968b', baseMat: 'concrete', baseH: 0.4, parapet: 0,
    roof: { type: 'gable', mat: 'ribbed', color: '#b9bcbc', pitch: 6 },
    features: [
      // two-tone checker of beige and white panels, a big high-bay door on the W yard
      { type: 'panel', side: 'W', t: 0.5, w: 7, y: 0, h: 7.5, color: '#2d2c2a' },
      { type: 'panel', side: 'W', t: 0.2, w: 9, y: 3.5, h: 4.5, color: '#eceae2', mat: 'ribbed' },
      { type: 'panel', side: 'W', t: 0.8, w: 9, y: 7.5, h: 4.5, color: '#eceae2', mat: 'ribbed' },
      { type: 'panel', side: 'S', t: 0.3, w: 12, y: 3.5, h: 5, color: '#eceae2', mat: 'ribbed' },
      { type: 'panel', side: 'S', t: 0.75, w: 12, y: 8, h: 4.5, color: '#eceae2', mat: 'ribbed' },
    ],
    note: 'street views S/SW/W 2025: tall beige-and-white corrugated high-bay shed with a large truck door and a lower '
      + 'side shed; satellite: grey ribbed low-pitch roof',
  },
  'Advanced Wood Products Lab': {
    style: 'warehouse', height: 8, mat: 'block', wall: '#e3ddcc', trim: '#d6cfbd', frame: '#5a5a58', glass: '#3c4548',
    bay: 4, floorH: 8, ground: 'same', winW: 3.2, winH: 1.2, sill: 4.6, mullX: 3, parapet: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#e2ddd0' },
    features: [{ type: 'panel', side: 'N', t: 0.3, w: 4.5, y: 0, h: 4.5, color: '#bdb8ac', mat: 'ribbed' }],
    note: 'street views N/E 2025 + satellite: low cream block-and-metal industrial shed along the rail line, high strip '
      + 'windows; map height 14.6 cut to 8 m',
  },
  'Instructional Center': {
    style: 'midcentury', height: 10, mat: 'brick', wall: '#9d5039', trim: '#c9c1b0', frame: '#30343a', glass: '#33434c',
    bay: 3.4, floorH: 4.6, winW: 2.8, winH: 2.2, sill: 0.9, mullX: 2, band: 0.3, cornice: 0.5, parapet: 0.8,
    roof: { type: 'flat', mat: 'gravel', color: '#7d7f80' },
    features: [{ type: 'box', at: [-439, 20], w: 9, d: 9, h: 2.5, color: '#8a8c8c' }],
    note: 'satellite only (no street view captured): red-brick two-storey lecture block with a canted plan, grey roof '
      + 'and a central roof plant box; wall detail assumed from neighbouring GT brick',
  },
  'Joseph B. Whitehead Student Health Center': {
    style: 'curtain', height: 10, mat: 'brick', wall: '#9a4c37', trim: '#eeeeea', trimMat: 'panel', frame: '#9fa5aa',
    glass: '#45616b', reflect: 0.55, bay: 2.2, floorH: 4.8, groundH: 5, ground: 'same', winW: 2.2, winH: 4.8, sill: 0,
    mullX: 1, mullY: 2, cornice: 0.35, parapet: 0.2,
    sides: {
      E: { mat: 'panel', wall: '#c8ccce' },
      N: { mat: 'panel', wall: '#c8ccce' },
    },
    roof: { type: 'flat', mat: 'membrane', color: '#a29a8e' },
    features: [
      { type: 'ledge', y: 10.1, top: 10.2, d: 1.6, th: 0.5, color: '#f0f0ed', mat: 'concrete' },
      { type: 'fins', side: 'E', spacing: 1.4, d: 0.5, th: 0.12, color: '#dadcdd' },
      { type: 'fins', side: 'N', spacing: 1.4, d: 0.5, th: 0.12, color: '#dadcdd' },
      { type: 'entrance', side: 'E', t: 0.4, w: 4, h: 3.2, canopy: true },
    ],
    note: 'street views E/NE/S 2025: two-storey curtain wall with slim vertical fins wrapping a rounded NE end under a '
      + 'thin white roof edge; brick and punched glass on the S/W; map height 15 cut to 10',
  },
  'Exhibition Hall': {
    style: 'metal', height: 10, mat: 'panel', wall: '#c4c8cb', trim: '#c9cdd0', trimMat: 'panel', frame: '#2a2e32', glass: '#2d3c47',
    bay: 3.0, floorH: 5.0, groundH: 4.6, ground: 'storefront', winW: 9, winH: 2.2, sill: 1.4, mullX: 3, mullY: 1, reflect: 0.6,
    base: '#9c4936', baseMat: 'brick', baseH: 0.6, cornice: 0.3, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#dcdcd7' },
    features: [
      { type: 'sign', side: 'S', t: 0.5, text: 'EXHIBITION HALL', y: 6.6, size: 1.0, color: '#2a2e32' },
      // the upper storey is wrapped in a screen of vertical aluminium fins
      ...['N', 'S', 'E', 'W'].map((side) => ({ type: 'louvres', side, y: 4.8, h: 5.4, d: 0.7, every: 0.55, vertical: true, color: '#d0d3d6', frame: '#c2c6c9' })),
      // three steel grain silos beside the S service yard
      ...[-490.8, -483.9, -477.9].map((x) => ({ type: 'cylinder', on: 'ground', at: [x, 151], r: 2.8, h: 9, color: '#c9ccce', mat: 'ribbed' })),
    ],
    note: 'street views (S, W) 2025 + satellite: recessed glazed ground floor on slim columns under an upper storey '
      + 'screened by vertical silver fins, red-brick service parts, three steel silos at the S yard',
  },
  'Walter H. Hopkins Building': serviceBrick(8, '#b28763', 'street views (N, E, S, W) 2025: plain buff-tan brick shed, almost windowless, flat dark roof; a lower brown hip-roofed annex at the SW is not modelled; map height 15.5 m cut to 8', { winW: 0.9, winH: 1.2, sill: 1.5, bay: 9, roof: { type: 'flat', mat: 'membrane', color: '#6b6966' } }),
  'Business Services Building': serviceBrick(8, '#7d4a3a', 'street views (N, E) 2025: low brown-brick block with narrow vertical windows, loading yard on the E, white roof; map height 16 m cut to 8'),
  'Printing and Copying Services': {
    style: 'loft', height: 9.5, mat: 'brick', wall: '#8e4636', trim: '#b2a690', trimMat: 'concrete', base: '#8e4636', baseMat: 'brick', baseH: 0.3,
    bay: 4.2, floorH: 4.5, winW: 1.6, winH: 1.5, sill: 1.2, arch: 0, mullX: 2, mullY: 2, frame: '#2f3134', cornice: 0.3, parapet: 0.7,
    roof: { type: 'flat', mat: 'membrane', color: '#e1e0da' },
    features: [0.25, 0.42, 0.59].map((t) => ({ type: 'panel', side: 'S', t, w: 3.6, h: 4.2, y: 0, color: '#e6e5e0', frame: '#b9b4a8' })),
    note: 'street views (N, E, S, W) 2025: plain 2-storey red-brown brick block, small punched windows, white roll-up '
      + 'loading doors on the yard side, white roof; map height 16 m cut to 9.5',
  },
  'Georgia Tech Research Institute North Building': {
    style: 'midcentury', height: 11, mat: 'brick', wall: '#a2523b', accent: '#a2523b', trim: '#a2523b', trimMat: 'brick',
    base: '#a2523b', baseMat: 'brick', baseH: 0.3, bay: 5, floorH: 4.3, winW: 4.2, winH: 1.3, sill: 1.2, mullX: 3, mullY: 1,
    pierEvery: 0, frame: '#3a3631', glass: '#23292e', cornice: 0.5, parapet: 0.6, band: 0,
    roof: { type: 'flat', mat: 'gravel', color: '#8a8780' },
    parts: [{ ring: [-470, -612, -436, -612, -436, -598, -470, -598], height: 15, winW: 0.01, winH: 0.01 }],
    note: 'street view (N) 2025 + satellite: 1970s-80s orange-red brick, long recessed horizontal window bands, '
      + 'a taller blank brick block behind; heights estimated',
  },
  'Adult Rehabilitation Center': {
    style: 'warehouse', height: 8, mat: 'block', wall: '#c8ae86', trim: '#b49870', trimMat: 'concrete', base: '#a8916c', baseMat: 'block',
    baseH: 0.8, bay: 6, floorH: 4, winW: 1.4, winH: 1.2, sill: 1.6, mullX: 2, mullY: 1, frame: '#3b3a37', cornice: 0.5, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#4a4b4d' },
    walls: [{ at: [-626, 360], mat: 'brick', wall: '#9b3c31', winW: 0.01, winH: 0.01 }],
    note: 'street views (N, W, NW) 2025: low tan block/stucco warehouse-like building with a red-painted brick '
      + 'wall topped with razor wire on the W, black roofs; map height 12 m cut to 8',
  },
  'Paloma West Midtown (Building 1)': PALOMA(23, 'storefront', 'street views (E front, and from building 2) 2025: red brick with grey ribbed-metal bays, buff brick base, shops under a dark canopy, black balconies; ~7 storeys (map height 14 m too low)'),
  'Paloma West Midtown (building 2)': { ...PALOMA(24, 'storefront', 'street views (N, S, W) 2025: 7-storey block, red brick wings and cream panel sections with stacked balconies over a buff brick base; pool courtyard'), accent: '#e2ddd2', pierEvery: 2, pierW: 3.6 },
  'Fuller E. Callaway Jr. Manufacturing Research Center': {
    style: 'midcentury', mat: 'brick', wall: '#7f4034', accent: '#7f4034', trim: '#d8d6cf', trimMat: 'concrete',
    base: '#7f4034', baseMat: 'brick', baseH: 0.4, bay: 3.6, floorH: 4.4, winW: 9, winH: 1.25, sill: 1.3, mullX: 3, mullY: 1,
    pierEvery: 0, frame: '#c9cbcb', glass: '#26313a', reflect: 0.6, band: 0.35, cornice: 0.6, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#cfcfcb' }, roofScreen: { setback: 9, h: 2.5, color: '#b9bbbb', mat: 'ribbed' },
    features: [[-468, -256], [-428, -256], [-468, -164], [-428, -164]].map((at) => ({
      type: 'tower', at, from: 'ground', w: 6.5, d: 6.5, h: 20, sides: 16, style: 'midcentury', mat: 'brick', wall: '#7f4034',
      accent: '#7f4034', trim: '#d8d6cf', bay: 2.5, floorH: 4.4, winW: 9, winH: 0.9, sill: 1.6, mullX: 2, band: 0.35, pierEvery: 0,
      roof: { type: 'flat', h: 0.5, color: '#8d8f90' },
    })),
    note: 'street views 2025 (N, W, NW) + satellite: dark red-brown brick bands and strip windows with white sills, '
      + 'a round brick stair tower at each corner rising above the roof',
  },
  'Institute of Paper Science and Technology': {
    style: 'midcentury', mat: 'brick', wall: '#c08663', trim: '#8c5a44', trimMat: 'brick', accent: '#c08663',
    base: '#8c5a44', baseMat: 'brick', baseH: 0.8, bay: 3.2, floorH: 4.0, winW: 9, winH: 1.45, sill: 1.15, mullX: 2, mullY: 1,
    pierEvery: 0, frame: '#3a3633', glass: '#25292c', reflect: 0.55, band: 0.45, cornice: 0.5, parapet: 0.6,
    roof: { type: 'flat', mat: 'gravel', color: '#7f7d78' }, roofScreen: { setback: 8, h: 2.5, color: '#b0aca3', mat: 'ribbed' },
    features: [{ type: 'fins', side: 'S', t: 0.08, w: 1.6, spacing: 1.6, d: 1.2, th: 0.4, y: 0, h: 20, mat: 'brick', color: '#c08663' }],
    note: 'street views (N, E, S, W) 2025: salmon-tan brick, continuous dark ribbon windows with brown-brick bands, '
      + 'a glazed stair slot near the SW corner; 5 storeys',
  },
  'North Avenue Research Area (NARA)': {
    style: 'warehouse', mat: 'plain', wall: '#e6e3da', trim: '#857a6a', trimMat: 'panel', accent: '#857a6a',
    base: '#6e6b66', baseMat: 'concrete', baseH: 2.4, bay: 7.5, floorH: 6, winW: 0.01, winH: 0.01,
    pierEvery: 1, pierW: 0.3, band: 0.3, cornice: 0.4, parapet: 0.4, lit: 0,
    roof: { type: 'flat', mat: 'membrane', color: '#45474a' }, roofPlant: false,
    features: [{ type: 'tower', side: 'S', t: 0.45, from: 'ground', w: 13, d: 6, h: 16.5, style: 'blank', mat: 'plain', wall: '#5d5953',
      roof: { type: 'flat', h: 0.3, color: '#4a4744' } }],
    note: 'street views (S, W) 2025: windowless shed, large cream panels in a brown-grey frame over a grey base, '
      + 'a dark grey taller block on the North Ave front, black roof',
  },
  'J. Erskine Love Manufacturing Building': {
    style: 'metal', mat: 'panel', wall: '#aab4bd', trim: '#c6ccd1', trimMat: 'panel', frame: '#8796a6', glass: '#3f6690', reflect: 0.7,
    bay: 3.6, floorH: 4.2, winW: 9, winH: 1.8, sill: 1.0, mullX: 3, mullY: 1, spandrel: 1, accent: '#98a3ad',
    base: '#9a4a36', baseMat: 'brick', baseH: 1.2, cornice: 0.4, parapet: 0.8,
    sides: { N: { mat: 'brick', wall: '#9d4b36', winW: 1.6, winH: 1.8, mullX: 2, spandrel: 0 },
      S: { mat: 'brick', wall: '#9d4b36', winW: 1.6, winH: 1.8, mullX: 2, spandrel: 0 } },
    roof: { type: 'flat', mat: 'membrane', color: '#c9cbcb' },
    roofScreen: { setback: 6, h: 3, color: '#b8bec3', mat: 'ribbed' },
    note: 'street views 2025 (W): silver-blue metal panel and blue ribbon glazing, red-brick end and stair blocks, '
      + 'rooftop lab exhaust; per-wall brick/panel split simplified to brick N/S ends',
  },
  'Campus Recreation Parking Deck': {
    style: 'deck', height: 6.5, wall: '#bcb8ae',
    features: [
      // buff precast stair/elevator towers with square framed openings (street view from the W)
      { type: 'box', at: [-752, -60], w: 7, d: 6, h: 4.5, color: '#cdbfa6', mat: 'concrete' },
      { type: 'box', at: [-700, -72], w: 6, d: 6, h: 4.5, color: '#cdbfa6', mat: 'concrete' },
    ],
    note: 'street views 2025: dug into the slope; from the N only a low concrete wall with a fence and the top '
      + 'parking level show; buff precast stair towers. Height cut to ~6.5 m above the mean ground',
  },
  'Curran Street Parking Deck': {
    style: 'deck', height: 6, wall: '#bfbbb2',
    parts: [
      // the western half is roofed by a landscaped plaza (circular lawn/paving in the satellite view)
      { ring: [-873, -426, -838, -426, -838, -340, -872, -342], height: 6.2, style: 'deck', wall: '#b9b4aa',
        roof: { type: 'flat', mat: 'concrete', color: '#b49c80' }, parapet: 0.9 },
    ],
    features: [
      // brick stair towers with louvred caps (street view, S entrance)
      { type: 'tower', at: [-801, -342], from: 'ground', w: 5, d: 5, h: 10.5, style: 'blank', mat: 'brick', wall: '#9a4d38',
        roof: { type: 'flat', h: 1.2, color: '#c8c2b5' } },
      { type: 'tower', at: [-801, -424], from: 'ground', w: 5, d: 5, h: 10.5, style: 'blank', mat: 'brick', wall: '#9a4d38',
        roof: { type: 'flat', h: 1.2, color: '#c8c2b5' } },
    ],
    note: 'street views (S and N entrances) + satellite: low concrete deck mostly below grade, roof parking on the E, '
      + 'plaza on the W, brick stair towers; tower positions approximate',
  },
  '#-4': PETERSON,
  '#2066864456': WEST_VILLAGE,
  '#2066864460': { hidden: true, note: 'West Village dining hall: rebuilt as a part of the service block (#2066864456) so both stand on the terrace level' },
  '#-8': { hidden: true, note: 'second placeholder footprint of Peterson; the whole building hangs off #-4' },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [
  // Peterson: multipurpose room S144, the glass box under the east half of the lifted S-East bar. It
  // carries the building's name (the parts of a hidden footprint carry none), so Peterson has a name
  // sign, an info card and a place on the map; the walks round it are paths in the map data. As a
  // footprint of its own it stands on the ground under it (about 0.75 m above the hall's floor line),
  // so its roof is kept just under the lifted bar.
  {
    name: 'Bud and Val Peterson Residence Hall', kind: 'dormitory',
    ring: rect(935, 633, 1145, 760), height: 5.4, ...PT_STORE, winH: 5, sill: 0.5, cornice: 0.6,
    doors: false, nameplate: false,
  },
];
