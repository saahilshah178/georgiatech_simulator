// Authored building looks: the "northeast" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// ---- McCamish Pavilion (Alexander Memorial Coliseum, 1956; rebuilt as McCamish 2012)
// Dome centre and radius measured on the satellite view: (345, -556), r 39.5 m.
const MC = [345, -556];

export default {
  // the outer wrap (2012 concourse ring) plus the service annex to the south
  '#170906564': {
    style: 'brick-modern',
    height: 12.5,
    mat: 'brick', wall: '#a65a45', trim: '#d9d9d4', trimMat: 'panel', base: '#8f877c', baseH: 0.6,
    frame: '#c9ccce', glass: '#2b3a45', reflect: 0.7,
    bay: 1.6, floorH: 4.2, groundH: 4.6, ground: 'blank',
    winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 2, spandrel: 0, cornice: 1.2, corniceProj: 1.6, band: 0,
    parapet: 0.4, roofPlant: false, blinds: 0, lit: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#c4c6c6' },
    note: 'sat + 4 street views. Brick base, glazed concourse band, white metal fascia/roof edge; annex to the S is brick + white panel.',
  },
  // the original round drum: hidden, rebuilt as an exact circle so the dome sits on it
  '#3539811280': {
    hidden: true,
    parts: [
      {
        circle: { at: MC, r: 39.5, n: 48 },
        height: 19,
        style: 'blank', mat: 'panel', wall: '#d4d5d2', trim: '#e3e3df', cornice: 0.8, baseH: 0,
        roof: { type: 'dome', rise: 9, mat: 'seam', color: '#c8cdd1' },
        roofPlant: false,
        features: [
          { type: 'cylinder', at: MC, r: 6.2, h: 2.2, y: 8.1, color: '#d9dde0', mat: 'seam' },
          { type: 'dome', at: MC, r: 6.4, h: 1.8, y: 10.2, color: '#cfd4d8' },
        ],
      },
    ],
    note: 'dome diameter ~79 m from sat; lantern ~13 m across. Heights estimated, g3d pending.',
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
