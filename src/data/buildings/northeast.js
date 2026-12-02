// Authored building looks: the "northeast" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// ---- McCamish Pavilion (Alexander Memorial Coliseum, 1956; rebuilt as McCamish 2012)
// Dome centre and radius measured on the satellite view: (345, -556), r 39.5 m.
const MC = [345, -556];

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
    style: 'collegiate',
    height: 12.6,
    mat: 'brick', wall: '#8d4a38', trim: '#cfc6b2', base: '#b2a993', baseH: 0.9, frame: '#d8d6cc',
    bay: 3.6, floorH: 4.2, winW: 2.4, winH: 2.6, sill: 0.9, mullX: 4, mullY: 3, group: 1, band: 0, cornice: 0.3, lintel: 0.3,
    parapet: 0.3,
    roof: { type: 'flat', mat: 'membrane', color: '#d3d1cb' },
    roofPlant: false,
    features: [{ type: 'ledge', y: 12.3, d: 1.3, th: 0.7, color: '#b35a42' }],
    parts: [
      { box: { at: [401, -352], w: 24, d: 19 }, height: 12.6, roof: { type: 'hip', mat: 'tile', color: '#b65e45', pitch: 28 } },
    ],
    note: 'sat + street views: 3-storey red-brown brick school, flat roofs edged with red clay tile, central block fully hipped in tile.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
