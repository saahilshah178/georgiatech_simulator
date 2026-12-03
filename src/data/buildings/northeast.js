// Authored building looks: the "northeast" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// ---- McCamish Pavilion (Alexander Memorial Coliseum, 1956; rebuilt as McCamish 2012)
// Dome centre and radius measured on the satellite view: (345, -556), r 39.5 m.
const MC = [345, -556];

// O'Keefe school buildings: red-brown brick, big school windows, flat roofs edged with red clay tile
const OKEEFE = {
  style: 'collegiate',
  mat: 'brick', wall: '#8d4a38', trim: '#cfc6b2', base: '#b2a993', baseH: 0.9, frame: '#d8d6cc',
  bay: 3.6, floorH: 4.2, winW: 2.4, winH: 2.6, sill: 0.9, mullX: 4, mullY: 3, group: 1, band: 0, cornice: 0.3, lintel: 0.3,
  parapet: 0.3,
  roof: { type: 'flat', mat: 'membrane', color: '#d3d1cb' },
  roofPlant: false,
};
const tileSkirt = (y) => ({ type: 'ledge', y, d: 1.3, th: 0.7, color: '#b35a42' });

// fraternity / sorority houses: brick, white trim
const HOUSE = {
  style: 'greek',
  mat: 'brick', wall: '#93503e', trim: '#efece4', frame: '#f1efe8', accent: '#23282b',
  bay: 3.2, floorH: 3.4, winW: 1.15, winH: 1.9, sill: 0.8, mullX: 2, mullY: 3,
  roof: { type: 'hip', mat: 'shingle', color: '#5b5d60', pitch: 28, overhang: 0.5 },
};

export default {
  // the outer wrap (2012 concourse ring: dark glass under a broad light-grey oversailing roof band)
  // plus the brick service annex to the south
  '#170906564': {
    style: 'curtain',
    height: 8,
    mat: 'panel', wall: '#6d7378', trim: '#d4d6d6', trimMat: 'panel', base: '#9c4f3b', baseMat: 'brick', baseH: 1.2,
    frame: '#9ea4a8', glass: '#27333c', reflect: 0.75, accent: '#3b464e',
    bay: 1.8, floorH: 4, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 2, spandrel: 2, cornice: 0.9, band: 0,
    parapet: 0.3, roofPlant: false, blinds: 0, lit: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#c1c4c5' },
    walls: [
      // annex walls (S end of this footprint): brick + white panel, punched windows
      ...[[323.5, -493], [341, -485], [359, -497], [354, -488.5], [329.5, -484.5]].map((at) => ({
        at, style: 'brick-modern', mat: 'brick', wall: '#a2523d', baseH: 0.4, bay: 4, floorH: 4, winW: 2.2, winH: 1.8, sill: 1, spandrel: 0, mullY: 1,
      })),
    ],
    features: [{ type: 'ledge', y: 8, d: 2.2, th: 0.8, color: '#cfd2d3' }],
    note: 'sat + g3d (4 obliques) + street views. Outer ring ~8 m, brick middle ring ~10 m with brown roof, dome springs from it.',
  },
  // the original arena: hidden, rebuilt as a brick ring + exact circle so the dome sits on it
  '#3539811280': {
    hidden: true,
    parts: [
      {
        // brick middle ring with brown flat roof (ducts on it), between the wrap and the dome
        circle: { at: [MC[0], MC[1] + 1], r: 47, rz: 45, n: 48 },
        height: 10.3,
        style: 'blank', mat: 'brick', wall: '#9a4d3a', trim: '#cfcfcb', cornice: 0.3, baseH: 0, parapet: 0.5,
        roof: { type: 'flat', mat: 'membrane', color: '#8d877d' },
        roofPlant: false,
        features: [0, 50, 100, 140, 200, 250, 300].map((a) => ({
          type: 'box', at: [MC[0] + Math.sin(a * Math.PI / 180) * 43, MC[1] - Math.cos(a * Math.PI / 180) * 43],
          w: 2, d: 7, h: 1.4, yaw: -a, color: '#a9adae',
        })),
      },
      {
        circle: { at: MC, r: 39.5, n: 64 },
        height: 10.6,
        style: 'blank', mat: 'panel', wall: '#cfd2d3', trim: '#e3e3df', cornice: 0.4, baseH: 0, parapet: 0,
        roof: { type: 'dome', rise: 7.6, mat: 'membrane', color: '#e3e6e9' },
        roofPlant: false,
        features: [
          { type: 'ribs', at: MC, r: 39.5, rise: 7.6, n: 32, th: 0.45, from: 0.16, color: '#c6cbcf' },
          { type: 'cylinder', at: MC, r: 6.0, h: 1.3, y: 7.0, color: '#d9dde0', mat: 'seam' },
          { type: 'dome', at: MC, r: 6.3, h: 1.5, y: 8.2, color: '#cfd4d8', mat: 'seam' },
          { type: 'cylinder', at: MC, r: 0.8, h: 0.8, y: 9.6, color: '#c3c8cc' },
        ],
      },
    ],
    note: 'dome ~79 m across (sat); g3d surface ~16 m above ground 13 m off centre -> spring ~10 m, rise ~7.6. Real dome has radial ribs (not expressible).',
  },

  // ---- Brock Indoor Practice Facility: barrel vault across the short (E-W) axis
  'Brock Football Practice Facility': {
    style: 'warehouse',
    height: 10.5,
    mat: 'ribbed', wall: '#a3a6a5', trim: '#e6e7e4', trimMat: 'panel', base: '#9e4f3a', baseMat: 'brick', baseH: 2.4,
    bay: 9, floorH: 10.5, winW: 0.01, winH: 0.01, cornice: 0.5, corniceProj: 1.2, parapet: 0,
    pierEvery: 1, pierW: 0.25, accent: '#e8e8e4',
    sides: {
      S: { wall: '#e4e5e2', pierEvery: 0 },
      N: { wall: '#e4e5e2', pierEvery: 0 },
    },
    roof: { type: 'vault', rise: 9.5, mat: 'seam', color: '#d9dcdc', overhang: 1 },
    roofPlant: false,
    features: [
      { type: 'box', on: 'ground', at: [116, -398], w: 14, d: 6, h: 4.6, color: '#3e5560', mat: 'glass' },
      { type: 'canopy', side: 'S', t: 0.12, w: 16, d: 3, y: 4.8, color: '#e8e8e6' },
    ],
    note: 'sat + 4 street views: grey ribbed long sides with downspout lines, white horizontal-rib arched ends on a red brick plinth, glazed entry at SW.',
  },

  // ---- Ken Byers Tennis Complex: indoor-court hall, low vault running E-W, cream ribbed metal on brick
  'Ken Byers Tennis Complex': {
    style: 'warehouse',
    height: 7.2,
    mat: 'ribbed', wall: '#e2dfd4', trim: '#eeede8', trimMat: 'panel', base: '#9a4d3a', baseMat: 'brick', baseH: 2.3,
    bay: 11, floorH: 7.2, winW: 1.3, winH: 1.0, sill: 4.3, mullX: 1, mullY: 4, frame: '#5d5c57', glass: '#3a3a36', reflect: 0.1,
    cornice: 0.3, corniceProj: 0.8, parapet: 0, lit: 0, blinds: 0,
    roof: { type: 'vault', rise: 4.8, mat: 'seam', color: '#dcdedd' },
    roofPlant: false,
    parts: [
      // brick entrance block on the east end (sign "KEN BYERS TENNIS COMPLEX")
      { box: { at: [251.5, -596], w: 8, d: 30 }, height: 6.8, style: 'brick-modern', mat: 'brick', wall: '#9c4c38', baseH: 0.3,
        bay: 8, winW: 4.2, winH: 2.2, sill: 1.0, mullX: 3, mullY: 2, frame: '#d8d8d2', cornice: 0.3, parapet: 0.5,
        roof: { type: 'flat', mat: 'membrane', color: '#d0d0cc' } },
      // single-storey support strip along the south side, by the outdoor courts
      { box: { at: [222, -584], w: 52, d: 9 }, height: 4.2, style: 'brick-modern', mat: 'brick', wall: '#9c4c38', baseH: 0.3,
        bay: 6, winW: 1.6, winH: 1.6, sill: 1.0, frame: '#d8d8d2', cornice: 0.2, parapet: 0.3,
        roof: { type: 'flat', mat: 'membrane', color: '#c9c3b6' } },
    ],
    note: 'sat + N and E street views: cream vertical-ribbed hall with louvres on a 2.3 m red brick plinth; brick entrance block at the E end.',
  },

  // ---- Zelnak Basketball Practice Facility (2007): silver ribbed-metal gym box on a tall brick base,
  // clerestory glass band under a thin oversailing shed roof; lower brick link to the north
  'Zelnak Basketball Practice Facility': {
    hidden: true,
    style: 'brick-modern',
    mat: 'brick', wall: '#9f4e3a', baseH: 0.4, frame: '#c8cbcd', bay: 4, floorH: 4.2, winW: 2.2, winH: 1.8,
    roof: { type: 'flat', mat: 'membrane', color: '#d9d9d6' },
    parts: [
      // lower brick link on the north side (toward Luck Building / McCamish)
      { ring: [371, -475.5, 409, -475.5, 409, -472, 406, -473, 406, -484, 393, -485, 393, -492, 384, -493, 381, -495, 371, -484],
        height: 8.5 },
      {
        box: { at: [388.6, -457.5], w: 39, d: 35 },
        height: 13.5,
        style: 'metal', mat: 'ribbed', wall: '#c4c8cb', jointK: 0.35,
        base: '#9f4e3a', baseMat: 'brick', baseH: 4.2, groundH: 4.2, ground: 'blank',
        floorH: 9.3, bay: 4, winW: 99, winH: 1.7, sill: 7.3, mullX: 4, mullY: 1, frame: '#d3d6d8', glass: '#4a5b66', reflect: 0.7,
        cornice: 0.2, parapet: 0, blinds: 0,
        roof: { type: 'shed', high: 'S', pitch: 5, mat: 'seam', color: '#d0d3d4' },
        roofPlant: false,
        features: [
          { type: 'ledge', side: 'S', y: 13.5, d: 3.0, th: 0.5, color: '#e6e7e6' },
          { type: 'ledge', side: 'E', y: 13.2, d: 2.0, th: 0.5, color: '#e6e7e6' },
          { type: 'ledge', side: 'W', y: 13.2, d: 2.0, th: 0.5, color: '#e6e7e6' },
          { type: 'louvres', side: 'S', t: 0.2, w: 7, y: 5.2, h: 1.6, d: 0.15, color: '#5d6266' },
          { type: 'louvres', side: 'S', t: 0.8, w: 7, y: 5.2, h: 1.6, d: 0.15, color: '#5d6266' },
          { type: 'panel', side: 'E', t: 0.85, w: 10, y: 1.4, h: 2.4, color: '#a9adb0' },
        ],
      },
    ],
    note: 'sat + 4 street views (E side with ZELNAK sign, S side): ribbed silver panels over ~4 m brick, clerestory strip, roof oversails S.',
  },

  // ---- James K. Luck Jr. Facilities Building: brick ground storey, silver metal-panel upper storey with ribbon windows
  'James K. Luck Jr. Facilities Building': {
    style: 'metal',
    height: 9.2,
    mat: 'panel', wall: '#c3c7c9', base: '#9c4c38', baseMat: 'brick', baseH: 4.4, groundH: 4.4, ground: 'blank',
    floorH: 4.8, bay: 4.5, winW: 99, winH: 1.3, sill: 1.5, mullX: 3, mullY: 1, frame: '#3d4247', glass: '#28333b',
    cornice: 0.3, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#d8d7d3' },
    parts: [
      // taller brick block in the middle of the roof (sat), with the GT block
      { box: { at: [337, -471.5], w: 19, d: 19 }, height: 12.5, style: 'blank', mat: 'brick', wall: '#9c4c38', baseH: 0,
        roof: { type: 'flat', mat: 'membrane', color: '#dcdbd7' } },
    ],
    note: 'sat + 4 street views: brick base, silver panel upper with a ribbon window (W side with GT logo); raised core from sat.',
  },

  // ---- O'Keefe Gymnasium (old school gym): brick, very low gable roof, big steel-sash clerestory windows
  "O'Keefe Gymnasium": {
    style: 'loft',
    height: 8,
    mat: 'brick', wall: '#8e4a39', trim: '#c7c0ae', base: '#8a8378', baseH: 0.5, frame: '#7d7666',
    bay: 3.6, floorH: 4, winW: 1.5, winH: 1.9, sill: 0.9, arch: 0, mullX: 2, mullY: 3, cornice: 0.25, parapet: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#d2d0ca' },
    parts: [
      { box: { at: [450.3, -409.5], w: 36, d: 33 }, height: 11,
        floorH: 5.5, bay: 6.2, winW: 4.8, winH: 1.8, sill: 3.1, mullX: 4, mullY: 2, parapet: 0,
        roof: { type: 'gable', ridge: 'short', pitch: 8, mat: 'membrane', color: '#dcdcd8', overhang: 0.3 } },
    ],
    note: 'sat + N/E/W street views: gym hall with a white low-pitch gable (ridge N-S) and lower 2-storey brick wings.',
  },

  // ---- O'Keefe Main Building (former O'Keefe school, brick with Spanish-tile roof skirts)
  "O'Keefe Main Building": {
    ...OKEEFE,
    height: 12.6,
    features: [tileSkirt(12.3)],
    parts: [
      { box: { at: [401, -352], w: 24, d: 19 }, height: 12.6, roof: { type: 'hip', mat: 'tile', color: '#b65e45', pitch: 28 } },
    ],
    note: 'sat + street views: 3-storey red-brown brick school, flat roofs edged with red clay tile, central block fully hipped in tile.',
  },
  "O'Keefe Custodial Services Building": {
    ...OKEEFE,
    height: 12.2,
    features: [tileSkirt(11.9)],
    note: 'sat only (sv blocked): same tile-edged flat roof and brick as the O\'Keefe Main Building it joins.',
  },
  "O'Keefe Storage Facility": {
    style: 'warehouse', height: 4.2, wall: '#b3b6b4', bay: 99, winW: 0.01, winH: 0.01, baseH: 0.4,
    roof: { type: 'flat', mat: 'seam', color: '#b8bcbd' }, roofPlant: false,
    note: 'sat: small grey metal shed in the yard W of O\'Keefe Main.',
  },

  // ---- Luck Building (between McCamish and Zelnak): brick, 3 storeys, white canopy on round columns at the N entry
  'Luck Building': {
    style: 'brick-modern',
    height: 11,
    wall: '#9d4c39', base: '#c9c3b6', baseH: 0.6, frame: '#3b4046', glass: '#1d262e',
    bay: 4, floorH: 3.7, winW: 1.6, winH: 2.0, sill: 0.9, mullX: 2, mullY: 2, band: 0, cornice: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#e0e0dc' },
    features: [{ type: 'canopy', at: [380, -497], w: 12, d: 6, y: 4.6, th: 0.7, posts: 3, color: '#e2e4e5' }],
    note: 'sat + Zelnak N street view: brick block, curved white canopy on round columns by the drive (approximated as a flat canopy).',
  },

  // ---- softball: Shirley Clements Mewborn Field grandstand, ticket office, dugout
  'Shirley Clements Mewborn Field': {
    style: 'brick-modern',
    height: 7,
    mat: 'brick', wall: '#b39573', trim: '#d9cdb5', base: '#8f8473', baseH: 0.6, frame: '#3a3d40',
    bay: 4, floorH: 3.5, winW: 2.2, winH: 1.3, sill: 1.0, cornice: 0.4,
    roof: { type: 'gable', mat: 'seam', color: '#4b4f55', pitch: 22, overhang: 0.8 },
    features: [
      { type: 'tower', at: [297, -385], w: 4.5, d: 4.5, h: 4, style: 'blank', mat: 'brick', wall: '#b39573', roof: { type: 'flat', color: '#4b4f55' } },
    ],
    note: 'sat + softball street views: tan brick grandstand building with dark metal gable roofs and a square tan tower by the gate.',
  },
  'Softball Ticketing Office': {
    style: 'retail',
    height: 4.2,
    mat: 'stucco', wall: '#c4b08d', trim: '#4e5358', trimMat: 'plain', base: '#7e7a73', baseH: 0.4, frame: '#2f3337',
    bay: 5, floorH: 4.2, groundH: 0, ground: 'same', winW: 1.6, winH: 1.4, sill: 1.1, cornice: 0.5, band: 0,
    roof: { type: 'hip', mat: 'shingle', color: '#64676b', pitch: 14, overhang: 0.6 },
    note: 'sat + 4 street views: one storey, tan panels with a dark band and GT logo, low grey hip roof.',
  },
  'Softball Dugout': {
    style: 'blank', height: 2.8, mat: 'block', wall: '#8f8b84', parapet: 0.2,
    roof: { type: 'flat', mat: 'membrane', color: '#5f6367' }, roofPlant: false,
    note: 'sat: sunken dugout along the 3rd-base line; walls not visible in sv.',
  },

  // ---- Georgia Tech Landscaping/Facilities Building: orange brick blocks + white panel volume with ribbon windows
  'Georgia Tech Landscaping/Facilities Building': {
    style: 'metal',
    height: 8,
    mat: 'panel', wall: '#dfe0de', base: '#ad5a42', baseMat: 'brick', baseH: 3.6, groundH: 3.6, ground: 'blank',
    floorH: 4.4, bay: 4, winW: 99, winH: 1.3, sill: 1.4, mullX: 3, frame: '#3f4448', glass: '#26313a', cornice: 0.3,
    roof: { type: 'flat', mat: 'membrane', color: '#dad9d5' },
    walls: [{ at: [304.5, -466], style: 'blank', mat: 'brick', wall: '#ad5a42', baseH: 0 }],
    note: 'sat + 4 street views: orange brick base and end wall (GT logo), white metal-panel upper with a ribbon window.',
  },

  // ---- fraternity row north of Bobby Dodd Way
  'Tau Kappa Epsilon': {
    ...HOUSE,
    hidden: true,
    parts: [
      // 3-storey brick chapter house; top storey white with deep bracketed eaves
      { box: { at: [382.5, -175], w: 27, d: 18 }, height: 8.8, wall: '#9a4f3a', bay: 3.4, winW: 1.0, winH: 2.6, group: 2, gap: 0.3, mullY: 4, frame: '#3f3c36',
        roof: { type: 'flat', mat: 'membrane', color: '#7a7a76' }, parapet: 0, cornice: 0.4 },
      { box: { at: [382.5, -175], w: 27, d: 18 }, minHeight: 8.8, height: 12.2, mat: 'siding', wall: '#eeece5', baseH: 0, shutters: 0,
        winW: 1.2, winH: 1.3, sill: 0.9, frame: '#f4f3ee', cornice: 0.2,
        roof: { type: 'hip', mat: 'shingle', color: '#5c5e60', pitch: 15, overhang: 1.6 } },
      // the older white-painted one-storey house in front (S), with a pedimented porch
      { box: { at: [382.5, -156.5], w: 27, d: 19 }, height: 4.4, mat: 'stucco', wall: '#ecebe4', shutters: 0, floorH: 4.4,
        roof: { type: 'hip', mat: 'shingle', color: '#6b6b67', pitch: 24, overhang: 0.6 },
        features: [{ type: 'portico', side: 'S', w: 9, d: 3, h: 3.6, columns: 4, pediment: true, color: '#f2f1ec' }] },
    ],
    note: 'sat + 4 street views: brick 3-storey block with white top storey under deep eaves (N), white bungalow at the street (S).',
  },
  'Phi Gamma Delta': {
    ...HOUSE,
    height: 10.5,
    wall: '#a4553f', trim: '#e7dccb', shutters: 0, band: 0.3, floorH: 3.5, winW: 1.3,
    roof: { type: 'hip', mat: 'shingle', color: '#6e6a64', pitch: 21, overhang: 0.6 },
    features: [
      { type: 'tower', at: [301, -213], from: 'ground', w: 6.5, d: 6.5, h: 14.5, sides: 12, mat: 'stucco', wall: '#efeae0', winW: 1.0, winH: 2.0,
        roof: { type: 'flat', color: '#efeae0' } },
      { type: 'colonnade', side: 'S', t: 0.3, w: 14, d: 3, h: 6.6, spacing: 3.2, roof: true },
    ],
    note: 'sat + S/W street views: red brick with tan upper storey and white trim, round white rotunda at the inner corner, 2-storey white porch.',
  },
  'Kappa Sigma': {
    ...HOUSE,
    style: 'collegiate',
    height: 10.7,
    wall: '#8b4434', trim: '#d8d0bc', shutters: 0, floorH: 3.5, bay: 3.0, winW: 1.2, winH: 1.9,
    roof: { type: 'hip', mat: 'slate', color: '#4b4f55', pitch: 30, overhang: 0.3 },
    features: [
      { type: 'gablet', side: 'W', t: 0.85, w: 8, h: 4.5, d: 1, coping: true },
      { type: 'portal', side: 'W', t: 0.4, w: 10, h: 4, d: 1.5, open: 2.6, arch: 1, color: '#8b4434', trim: '#d8d0bc' },
      { type: 'steps', side: 'W', t: 0.4, w: 9, n: 6 },
    ],
    note: 'sat + 4 street views: dark red brick, stone bands, slate roof, front gable on the W end, arched entrance loggia over steps.',
  },
  'Zeta Beta Tau': {
    ...HOUSE,
    style: 'midcentury',
    height: 7,
    wall: '#9b5440', trim: '#f0efe9', trimMat: 'plain', shutters: 0, pierEvery: 0, floorH: 3.4, bay: 3.6, winW: 2.0, winH: 1.2, sill: 1.0, mullX: 2, mullY: 1,
    frame: '#e9e8e2', cornice: 0.7, corniceProj: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#9c9890' },
    features: [{ type: 'canopy', side: 'N', t: 0.55, w: 8, d: 2.5, y: 3.0, color: '#f0efe9' }],
    note: 'sat + 4 street views: long 2-storey 1960s brick block, flat roof with white fascia, ZBT letters by the N door.',
  },
  'Theta Chi': {
    ...HOUSE,
    height: 10,
    roof: { type: 'mansard', mat: 'slate', color: '#55585c', pitch: 40, rise: 3.2 },
    note: 'sat only (no clear street view): 3-storey brick house, slate mansard/hip ring with dormers round a flat top. Walls assumed.',
  },
  'Phi Sigma Kappa': {
    ...HOUSE,
    height: 9,
    roof: { type: 'hip', mat: 'shingle', color: '#6e6c68', pitch: 26, overhang: 0.5 },
    note: 'sat only: two hipped roofs (brown-grey) on a brick house. Walls assumed like its neighbours.',
  },
  'Alpha Xi Delta': {
    ...HOUSE,
    height: 9,
    roof: { type: 'hip', mat: 'shingle', color: '#5e5a54', pitch: 24, overhang: 0.5 },
    note: 'sat only: hipped brown-grey roof with wings. Walls assumed.',
  },
  'Alpha Gamma Delta': {
    ...HOUSE,
    height: 9.7,
    roof: { type: 'hip', mat: 'shingle', color: '#6f7377', pitch: 30, overhang: 0.5 },
    note: 'sat only: long hipped grey roof with cross gables. Walls assumed brick.',
  },
  'Kappa Alpha Theta': {
    ...HOUSE,
    style: 'brick-modern',
    height: 10.1,
    wall: '#8e4b3a', trim: '#cbbfa6', base: '#cbbfa6', baseH: 1.0, frame: '#3c3a36', shutters: 0, floorH: 3.4, bay: 3.2, winW: 1.3, winH: 2.0, mullY: 3,
    roof: { type: 'hip', mat: 'shingle', color: '#5d6064', pitch: 28, overhang: 0.6 },
    features: [
      { type: 'portal', side: 'S', t: 0.55, w: 9, h: 4.2, d: 2, open: 2.8, arch: 1, color: '#8e4b3a', trim: '#cbbfa6', gable: false },
      { type: 'bay', side: 'S', t: 0.2, w: 5, d: 0.6, square: true, mat: 'stone', wall: '#b9ae97' },
    ],
    note: 'sat + S/W street views: brick with tan cast-stone bay and base, arched entry porch with a balcony over it, grey hip roof.',
  },
  'Zeta Tau Alpha': {
    ...HOUSE,
    height: 9,
    wall: '#93513f', accent: '#1f2326',
    roof: { type: 'gable', mat: 'shingle', color: '#4c5157', pitch: 38, overhang: 0.4 },
    features: [{ type: 'portico', side: 'W', w: 9, d: 3, h: 7.5, columns: 4, color: '#f3f2ee' }],
    note: 'sat + 4 street views: red brick colonial with black shutters, gable roof (white-sided gable ends), 2-storey white portico on the W.',
  },
  'Psi Upsilon': {
    ...HOUSE,
    style: 'brick-modern',
    height: 9.5,
    wall: '#9b4f3a', shutters: 0, frame: '#3b4046', bay: 3.6, winW: 1.4, winH: 1.8, floorH: 3.2,
    roof: { type: 'flat', mat: 'membrane', color: '#8f8c86' },
    note: 'sat + W street view: modern brick block with a flat roof, recessed white-framed entry.',
  },
  'Alpha Sigma Phi': {
    ...HOUSE,
    style: 'house',
    height: 6.2,
    mat: 'stucco', wall: '#efede6', trim: '#ffffff', accent: '#2a2d30', shutters: 0, floorH: 3.1, winW: 1.2, winH: 1.5,
    roof: { type: 'hip', mat: 'shingle', color: '#6a6b6c', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'portico', side: 'S', w: 3, d: 1.6, h: 2.8, columns: 2, pediment: true, color: '#f6f5f0' },
      { type: 'chimney', at: [339, -156], w: 1.2, d: 1.0, h: 2 },
    ],
    note: 'sat + 4 street views: small white-painted 2-storey house, red door under a pedimented porch, grey roof.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
