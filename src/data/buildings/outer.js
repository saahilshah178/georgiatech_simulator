// Authored building looks: the "outer" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.
//
// Everything round the edge of the map: the North Avenue Apartments (1996 Olympic Village) and
// the blocks along North Ave to the south, Coca-Cola HQ, the Home Park / 10th St graduate housing,
// the Marietta St / West Midtown side (NARA research park, lofts, churches, warehouses) and the
// Midtown towers along Peachtree / Spring / West Peachtree to the north-east.

/** an axis-aligned rectangle as a part ring (world metres, +x east, +z south) */
const rect = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];

// ---------------------------------------------------------------- North Avenue Apartments
// 1996 Olympic Village (Smallwood Reynolds Stewart Stewart): red brick over a one/two-storey buff
// cast-stone base, buff cast-stone belt courses and heavy cornices, punched white-framed windows
// (paired sash, 2x2 lights), stacked glazed oriel bays, gabled brick dormer-pavilions with louvred
// vents, grey asphalt-shingle hipped roofs on the lower blocks.
const NAA = {
  style: 'brick-modern', mat: 'brick', wall: '#a24f37', jointTone: 0.62,
  trim: '#d8c9a8', trimMat: 'stone', base: '#d6c7a6', baseMat: 'stone', baseH: 3.6,
  frame: '#f1efe9', glass: '#26313a', reflect: 0.45, accent: '#d8c9a8',
  bay: 3.1, floorH: 3.1, groundH: 3.6, winW: 1.25, winH: 1.7, sill: 0.8, mullX: 2, mullY: 2,
  band: 0.12, cornice: 0.9, corniceProj: 0.5, lintel: 0.14, sillH: 0.12, lit: 0.55, blinds: 0.45,
  roof: { type: 'hip', mat: 'shingle', color: '#5f6164', pitch: 30, overhang: 0.3 },
  parapet: 0,
};
const NAA_FLAT = { ...NAA, roof: { type: 'flat', mat: 'membrane', color: '#9d9b96' }, parapet: 1.0 };
// stacked glass oriel: a narrow tower rising from the base course, white frames, glazed on 3 sides
const oriel = (x, z, yaw, h, extra = {}) => ({
  type: 'bay', at: [x, z], w: 3.6, d: 1.3, y: 3.6, h: h - 3.6, cant: 0.6, windows: 2,
  mat: 'plain', wall: '#ece9e1', trim: '#e2dccb', frame: '#f4f2ec', glass: '#2c3a44', reflect: 0.5,
  winW: 9, winH: 2.3, sill: 0.45, mullX: 2, mullY: 2, band: 0.25, cornice: 0.35,
  roof: { h: 0.6, color: '#9d9b96' }, ...extra,
});

// ---------------------------------------------------------------- Tenth and Home (2005 grad / family housing)
// red brick, thin buff cast-stone stripes at each floor and a double band under the top storey,
// buff split-face block base, narrow punched windows, full-height glazed stair/lounge bays capped
// by thin white floating roof slabs, flat roofs.
const TH = {
  style: 'brick-modern', mat: 'brick', wall: '#9d4b36', jointTone: 0.6,
  trim: '#d8ccb0', trimMat: 'stone', base: '#cdbf9f', baseMat: 'block', baseH: 2.2,
  frame: '#ebe9e2', glass: '#25303a', reflect: 0.5, accent: '#d8ccb0',
  bay: 3.3, floorH: 3.2, winW: 1.0, winH: 1.75, sill: 0.85, mullX: 1, mullY: 2,
  band: 0.22, cornice: 0.45, lintel: 0, sillH: 0.1, lit: 0.55, blinds: 0.5,
  roof: { type: 'flat', mat: 'membrane', color: '#a9a8a3' }, parapet: 0.7,
};
// glazed stair / lounge bay with its floating white roof slab
const thBay = (x, z, yaw, h) => ({
  type: 'tower', from: 'ground', at: [x, z], yaw, w: 4.2, d: 1.2, h,
  mat: 'plain', wall: '#e6e3da', frame: '#efede6', glass: '#2b3944', reflect: 0.55, bay: 1.4, floorH: 3.2,
  winW: 9, winH: 2.9, sill: 0.15, mullX: 2, mullY: 2, cornice: 0.3, baseH: 0, ground: 'same', groundH: 0, parapet: 0.1,
  roof: { type: 'flat', color: '#e9e7e2' },
});

// ---------------------------------------------------------------- Midtown
const FED = {
    style: 'civic', mat: 'stone', wall: '#e9e7e1', trim: '#f0eee9', base: '#d5d2cb', baseH: 1.6, jointTone: 0.5,
    frame: '#33383c', glass: '#26313a', reflect: 0.5, bay: 3.2, floorH: 3.8, winW: 1.7, winH: 2.3, sill: 0.9,
    mullX: 1, mullY: 2, band: 0, cornice: 0.9, lintel: 0, sillH: 0.08, parapet: 1.0,
    roof: { type: 'flat', mat: 'gravel', color: '#6f706c' },
    note: 'ref: sat.jpg (roof layout, octagonal crown at the SE of the slab, eagle plaza on Peachtree). sv_01..04: white marble ashlar, recessed punched windows in a regular grid, stepped setbacks near the top of the slab, 3-storey marble base with larger windows.',
  };
const M1010 = {
    style: 'curtain', mat: 'panel', wall: '#c4ccd2', frame: '#aab4bb', glass: '#4a7899', reflect: 0.85,
    bay: 1.6, floorH: 3.2, winW: 9, winH: 9, sill: 0, spandrel: 2, accent: '#557f9c', balcony: 1, band: 0.25, cornice: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#d9d4c8' },
    features: [{ type: 'ledge', y: 9.6, every: 3.2, d: 1.5, th: 0.3, color: '#d9dfe2' }],
    note: 'ref: sat.jpg + sv_01..04: blue reflective glass, glass-railed balconies on every floor (curved plan, white balcony slab edges visible all down the curved face). Podium parts get a precast look below.',
  };
// generic Midtown residential glass tower: blue reflective curtain wall, light mullions, balconies
const GLASS_TOWER = {
  style: 'curtain', mat: 'panel', wall: '#c9d0d5', frame: '#b3bcc2', glass: '#3f6688', reflect: 0.85, accent: '#4b6e8b',
  bay: 1.6, floorH: 3.2, winW: 9, winH: 9, sill: 0, spandrel: 2, band: 0.2, cornice: 0.8, parapet: 1.2,
  roof: { type: 'flat', mat: 'membrane', color: '#d6d4ce' },
};
const GLASS_BALC = {
  ...GLASS_TOWER, balcony: 1,
  features: [{ type: 'ledge', y: 9.6, every: 3.2, d: 1.6, th: 0.3, color: '#dcdfe0' }],
  note: 'Sixty11th tower: glass with projecting white-edged glass-rail balconies (sv_02_e, sv_03_s).',
};
// orange-red brick tower face with recessed balconies
const BRICK_TOWER = {
  style: 'apartments', mat: 'brick', wall: '#a75a3e', trim: '#e4ddd0', trimMat: 'concrete', frame: '#e8e6e0', glass: '#2a343d',
  bay: 3.4, floorH: 3.2, winW: 2.3, winH: 2.1, sill: 0.3, mullX: 2, mullY: 1, balcony: 1, band: 0, cornice: 0.6, baseH: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#cfcdc6' },
};
const BRICK_POD = {
  style: 'brick-modern', mat: 'brick', wall: '#9a4c36', trim: '#ebe7de', trimMat: 'concrete', base: '#c9c4b8', baseH: 1.0,
  frame: '#ecebe6', glass: '#26313a', bay: 3.3, floorH: 3.2, groundH: 4.5, ground: 'storefront', winW: 1.5, winH: 1.9, sill: 0.8,
  mullX: 2, mullY: 2, band: 0.15, cornice: 0.8, roof: { type: 'flat', mat: 'membrane', color: '#bdbbb5' },
};
// Sixty11th: tan-brown brick podium with precast trim, big steel windows, storefronts and garage arch
const SIXTY_POD = {
  ...BRICK_POD, wall: '#8e6450', trim: '#d9d1c1', frame: '#e9e7e1', winW: 2.6, winH: 2.2, mullX: 3, mullY: 2, bay: 4.4, floorH: 3.4,
  note: 'ref: sv_01..03: podium in tan-brown brick with cast-stone trim and large white-framed windows, storefronts with awnings; sv_04_w grey stucco 5-storey apartments (low W part).',
};
// Ten Twenty Spring podium: parking wrapped in dark vertical metal fins
const TTS_POD = {
  style: 'deck', mat: 'ribbed', wall: '#2a2e33', accent: '#2a2e33', jointTone: 0.25, jointK: 0.8, bay: 1.0, winW: 0.6, winH: 2.4, sill: 0.4, floorH: 3.2,
  pierEvery: 0, glassType: 2, glass: '#0d0f11', ground: 'storefront', groundH: 5, frame: '#1d2126',
  roof: { type: 'flat', mat: 'membrane', color: '#4a4d50' },
};
// 1075 Peachtree parking podium: grey granite piers and spandrels, aluminium louvre screens
const PEACHTREE_POD = {
  style: 'deck', mat: 'stone', wall: '#8f9091', accent: '#8f9091', frame: '#c9ccce', glassType: 0, glass: '#b9bcbe', reflect: 0.2,
  bay: 4.2, floorH: 3.2, winW: 3.0, winH: 2.2, sill: 0.6, mullX: 1, mullY: 8, pierEvery: 1, pierW: 0.9, ground: 'storefront', groundH: 5,
  roof: { type: 'flat', mat: 'concrete', color: '#8b8c8d', deck: true },
};

export default {
  // ============================================================ North Avenue Apartments
  'North Avenue Apartments North': {
    ...NAA,
    hidden: true,
    parts: [
      // north wing along North Ave service road: 7 storeys, hipped roof, gabled pavilions
      { ring: rect(457, 511, 522.5, 528.6), height: 25.3, ...NAA,
        features: [
          { type: 'gablet', coping: '#d8c9a8', side: 'S', t: 0.25, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', coping: '#d8c9a8', side: 'S', t: 0.62, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', coping: '#d8c9a8', side: 'N', t: 0.35, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', coping: '#d8c9a8', side: 'N', t: 0.75, w: 9, h: 4.5, d: 5 },
        ] },
      // the tall east wing: 11 storeys, flat top behind a deep cornice, end pavilions
      { ring: rect(504, 528.6, 522, 611.3), height: 35.5, ...NAA_FLAT,
        features: [
          oriel(502.9, 548, 0, 32.4), oriel(502.9, 594, 0, 32.4),
          { type: 'tower', at: [513, 569], w: 12, d: 9, h: 4.5, yaw: 0, ...NAA_FLAT, winW: 1.4, winH: 2.0, ground: 'same', groundH: 0, baseH: 0 },
        ] },
      // courtyard block with the arched entrance loggia (the "N" entrance)
      { ring: rect(482.5, 566, 504, 583.6), height: 22.2, ...NAA,
        features: [
          { type: 'gablet', coping: '#d8c9a8', side: 'W', w: 10, h: 5, d: 6 },
          { type: 'entrance', side: 'W', w: 3, h: 3, canopy: { d: 2.2, color: '#d6c7a6' } },
        ] },
    ],
    note: 'ref: housing.gatech.edu courtyard photo (looking E at the tall wing and the gabled courtyard block). Mapped footprint is one blob: split into the 7-storey N wing, 11-storey E wing and the gabled courtyard block. Heights from storey counts in the photo; N side not in refs.',
  },
  'North Avenue Apartments South': {
    ...NAA,
    wall: '#ad5a3e', height: 26.5,
    features: [
      oriel(422.8, 668, 0, 23.4), oriel(422.8, 696, 0, 23.4), oriel(443.0, 680, 0, 23.4),
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.3, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.7, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.5, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'N', t: 0.45, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'S', t: 0.6, w: 9, h: 4.5, d: 5 },
    ],
    note: 'ref: housing.gatech.edu photo across the sand volleyball court (E front of the W wing). 8 storeys (buff base + 7 brick), oriels and gables placed from the photo; S and W fronts assumed the same.',
  },
  'North Avenue Apartments East': {
    ...NAA_FLAT,
    wall: '#9a4934', height: 48,
    features: [
      oriel(503.6, 660, 0, 45), oriel(503.6, 700, 0, 45),
      { type: 'tower', at: [514, 646], w: 15, d: 10, h: 3.5, yaw: 0, ...NAA_FLAT, winW: 1.2, winH: 1.6, ground: 'same', groundH: 0, baseH: 0 },
      { type: 'tower', at: [514, 728], w: 15, d: 10, h: 3.5, yaw: 0, ...NAA_FLAT, winW: 1.2, winH: 1.6, ground: 'same', groundH: 0, baseH: 0 },
    ],
    note: 'ref: housing.gatech.edu photo from the plaza steps (W front). About 15 storeys over a buff base; stepped pavilion tops. E side faces the Connector, assumed the same.',
  },
  'North Avenue Apartments West': {
    ...NAA,
    wall: '#ad5a3e', height: 19.5,
    features: [
      oriel(442.2, 551, 0, 16.4), oriel(442.2, 580, 0, 16.4),
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.42, w: 9, h: 4.8, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.92, w: 9, h: 4.8, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.5, w: 9, h: 4.8, d: 5 },
      { type: 'entrance', at: [441, 590], w: 2.4, h: 2.8 },
    ],
    note: 'ref: housing.gatech.edu photo of the E (courtyard) front: buff ground storey with arched window, 5 brick storeys, two oriel stacks, two gabled pavilions. W side assumed the same.',
  },
  'North Avenue Apartments Gym': {
    style: 'brick-modern', mat: 'block', wall: '#d2c0a0', jointTone: 0.55, trim: '#d8c9a8', base: '#c7b494', baseH: 0.8,
    accent: '#93452f', pierEvery: 1, pierW: 1.2, frame: '#3b4046', glass: '#26313a',
    bay: 4.6, floorH: 5.5, winW: 2.6, winH: 2.2, sill: 1.6, mullX: 1, mullY: 1, band: 0.3, cornice: 0.5,
    height: 12,
    roof: { type: 'gable', mat: 'seam', color: '#4f8f86', pitch: 22, overhang: 1.2 },
    features: [
      { type: 'colonnade', side: 'N', w: 30, d: 3.5, h: 4.5, spacing: 4.5, square: true },
      { type: 'ledge', side: 'S', y: 8.5, d: 1.5, th: 0.25, color: '#4f8f86' },
    ],
    note: 'ref: housing.gatech.edu NAA East photo shows the Recreation Center: buff split-face block with brick piers, louvred clerestory, green standing-seam gable roof with deep eaves, square-pier arcade at the plaza.',
  },

  // ============================================================ Federal Reserve Bank of Atlanta (2001)
  // white limestone-clad block on Peachtree at 10th: punched windows in a tight grid, flat gravel
  // roofs, the 10-storey office slab along Peachtree with an octagonal drum crown at its SE end and
  // a colonnade on the Peachtree front; 3-storey operations base behind with two roof courts.
  'Federal Reserve Bank of Atlanta': FED,
  '#5828088908': {
    ...FED,
    features: [{ type: 'tower', at: [1096, -712], w: 19, d: 19, sides: 8, yaw: 22.5, h: 5, mat: 'stone', wall: '#e1dbcd',
      bay: 2.4, floorH: 5, winW: 1.2, winH: 3.2, sill: 0.8, mullX: 1, mullY: 2, cornice: 0.8, parapet: 1.2, roof: { type: 'flat', color: '#6f706c' } }],
  },
  '#5828088912': {
    ...FED,
    features: [{ type: 'colonnade', side: 'E', w: 54, d: 4, h: 11, spacing: 4.2, square: true, color: '#e8e3d8' }],
  },

  // ============================================================ 1010 Midtown (2008, Novare / Smallwood)
  // 35-storey crescent of blue-green glass, every floor a continuous balcony with a white slab edge
  // and glass rail; a buff precast podium (pool deck on top) on the W and lower townhouse blocks.
  '1010 Midtown': M1010,
  '#939741116': { style: 'deck', mat: 'concrete', wall: '#cfc3ad', accent: '#c6b9a1', bay: 3.6, winW: 2.6, winH: 1.9, sill: 1.0, floorH: 2.9, pierEvery: 1, pierW: 0.9, ground: 'storefront', groundH: 5, roof: { type: 'flat', mat: 'concrete', color: '#cdbfa6' }, note: 'sv_01/04: beige precast parking podium with square openings, granite-clad storefronts below.' },
  '#5816753296': { style: 'precast', mat: 'concrete', wall: '#d6c8ad', trim: '#e2d9c7', frame: '#44494e', winW: 1.9, winH: 1.8, bay: 3.4, floorH: 3.2, ground: 'storefront', groundH: 4.5, balcony: 0 },
  '#5816753300': { style: 'precast', mat: 'concrete', wall: '#d6c8ad', trim: '#e2d9c7', frame: '#44494e', winW: 1.9, winH: 1.8, bay: 3.4, floorH: 3.2, ground: 'storefront', groundH: 4.5, balcony: 0 },

  // ============================================================ Sixty11th (glass tower on a brick podium)
  'Sixty11th': SIXTY_POD,
  '#3181947192': GLASS_BALC,
  // ============================================================ MAA Midtown: blue glass tower, orange-brick W face, brick podium
  'MAA Midtown': { ...GLASS_TOWER, glass: '#456f96', note: 'ref: sv_01_n / sv_02_e (blue glass E and N faces, brick podium with white trim), sv_04_w (W face orange brick with recessed balconies).' },
  '#5720442604': { ...BRICK_TOWER, note: 'W slice of MAA Midtown: orange brick with recessed balconies (sv_04_w).' },
  '#5720442600': { ...BRICK_TOWER },
  '#5720442596': { ...BRICK_TOWER },
  '#3544136000': { ...BRICK_POD, note: 'MAA Midtown podium: red brick, white trim, punched windows, storefront base (sv_02_e).' },
  // ============================================================ Sora at Spring Quarter (2024)
  'Sora at Spring Quarter': {
    ...GLASS_TOWER, glass: '#3e5d78', frame: '#2a2f35', wall: '#e9e8e4', accent: '#2f343a', bay: 1.5, balcony: 1,
    note: 'ref: sv_01..04: glass towers with white and charcoal panel bands and balconies; podium below in white/beige panels over a charcoal brick base.',
  },
  '#5827128244': {
    style: 'apartments', mat: 'panel', wall: '#d9d3c6', trim: '#efede8', trimMat: 'panel', base: '#3d4045', baseMat: 'brick', baseH: 7,
    frame: '#2a2e33', glass: '#2e3c48', bay: 3.2, floorH: 3.3, groundH: 5, ground: 'storefront', winW: 1.8, winH: 2.0, sill: 0.6, mullX: 2, mullY: 1,
    band: 0.15, cornice: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#d8d6d0' },
    note: 'Sora podium: beige and white panels, charcoal brick base with storefronts and garage entry (sv_03_s).',
  },
  // ============================================================ Ten Twenty Spring (2023 office)
  'Ten Twenty Spring': {
    ...GLASS_TOWER, glass: '#22384c', reflect: 0.85, frame: '#1d2126', wall: '#1f2328', bay: 1.5, floorH: 4.2, balcony: 0, accent: '#1f2a33', band: 0.4,
    note: 'ref: sv_01..04: dark blue-black glass office tower with dark mullion grid and stepped crowns, on a podium wrapped in dark vertical metal fins with a warm timber-soffit amenity level.',
  },
  '#5726070932': TTS_POD, '#5726070940': TTS_POD, '#5827128260': TTS_POD, '#5726070936': TTS_POD, '#5202403444': TTS_POD,

  // ============================================================ graduate housing along 10th St / Hemphill
  'Graduate Living Center': {
    style: 'brick-modern', mat: 'brick', wall: '#a8603f', jointTone: 0.6,
    trim: '#dedad0', trimMat: 'concrete', base: '#a8603f', baseMat: 'brick', baseH: 0.6,
    frame: '#5a4b3d', glass: '#28323a', reflect: 0.45, accent: '#dedad0',
    bay: 3.3, floorH: 3.15, groundH: 4.0, winW: 1.55, winH: 1.45, sill: 0.9, mullX: 2, mullY: 2,
    band: 0, cornice: 0.9, corniceProj: 0.45, lintel: 0.12, sillH: 0.1, lit: 0.5, blinds: 0.5,
    height: 23, parapet: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#a9a8a3' },
    features: [
      { type: 'tower', from: 'ground', at: [3, -735], w: 12, d: 12, sides: 12, h: 23.5, mat: 'brick', wall: '#b77a58',
        trim: '#dedad0', frame: '#5a4b3d', bay: 3.0, floorH: 3.15, groundH: 4.0, winW: 1.5, winH: 1.45, sill: 0.9, mullX: 2, mullY: 2,
        band: 0.25, cornice: 1.0, baseH: 0, parapet: 1.6, roof: { type: 'flat', color: '#a9a8a3' } },
      { type: 'gablet', coping: '#e6e3dc', side: 'N', t: 0.2, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', coping: '#e6e3dc', side: 'N', t: 0.55, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', coping: '#e6e3dc', side: 'S', t: 0.3, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', coping: '#e6e3dc', side: 'S', t: 0.75, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', coping: '#e6e3dc', side: 'E', t: 0.5, w: 11, h: 3.5, d: 3, color: '#a8603f' },
    ],
    note: 'ref: housing.gatech.edu photo of the 10th St corner: orange-red brick, white precast cornices and stepped-gable parapets, a lighter-brick round corner drum with a diamond brick pattern and open top storey, bronze frames, recessed ground-floor loggia. Drum approximated by a 12-sided tower; diamond pattern not expressible.',
  },
  'Tenth and Home Building A': {
    ...TH, height: 22,
    features: [thBay(80, -660.5, 0, 23.5), thBay(110, -660.5, 0, 23.5), thBay(47, -700, 90, 23.5)],
    note: 'ref: housing.gatech.edu courtyard photo: 6 storeys of red brick with buff stripes, glazed lounge bays with floating roof slabs. Bay positions approximate.',
  },
  'Tenth and Home Building B': { ...TH, note: 'ref: housing.gatech.edu photo. Same idiom as A.' },
  'Tenth and Home Building C': { ...TH, note: 'ref: housing.gatech.edu photo. Same idiom as A.' },
  'Tenth and Home Building D': { ...TH, note: 'ref: housing.gatech.edu photo: 3-4 storeys, glazed stair bays with floating roofs.' },
  'Tenth and Home Building E': { ...TH, note: 'ref: housing.gatech.edu photo: 3-4 storeys.' },
  'Tenth and Home Building F': { ...TH, note: 'ref: housing.gatech.edu photo: buff split-face base storey.' },
  'Tenth and Home Building G': { ...TH, note: 'ref: housing.gatech.edu photo.' },
  'Family Housing Parking Deck': {
    style: 'deck', wall: '#c4bdae', accent: '#9d4b36', pierEvery: 2, pierW: 1.2,
    note: 'assumed: concrete deck with brick piers matching Tenth and Home; verify against sat.',
  },

  // ============================================================ North Ave / Luckie St side
  'North Avenue Apartments South Parking Deck': {
    style: 'deck', mat: 'brick', wall: '#9a4a35', accent: '#9a4a35', trim: '#c9c4b9', trimMat: 'concrete',
    bay: 7.5, floorH: 3.0, winW: 99, winH: 1.9, sill: 1.0, pierEvery: 1, pierW: 0.9, height: 9.5, parapet: 1.1,
    walls: [{ at: [516, 777], style: 'blank', mat: 'concrete', wall: '#b4b0a6', jointTone: 0.3, jointK: 0.6, glassType: 0, winW: 0.01, winH: 0.01, bay: 1.2, pierEvery: 0 }],
    note: 'ref: sv_03_w (red brick deck, open tiers with brick piers, concrete top tier) and sv_01_e/sv_04_ne (tall vertically ribbed concrete screen wall along the Connector). Map height 3.2 m is wrong: three tiers visible.',
  },
  'Arthur M. Blank Family Youth YMCA': {
    style: 'retail', mat: 'stucco', wall: '#e6e1d4', trim: '#f0ece2', trimMat: 'plain', base: '#8b8780', baseMat: 'stone', baseH: 0.8,
    frame: '#5c6b63', glass: '#3f6a5c', reflect: 0.6, bay: 3.0, floorH: 4.5, groundH: 4.5, ground: 'same', winW: 9, winH: 2.6, sill: 0.8, mullX: 2, mullY: 2,
    cornice: 0.4, band: 0, height: 9.5, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#c3c1bb' },
    features: [
      { type: 'tower', from: 'ground', at: [104, 575], w: 9, d: 7, h: 12.5, mat: 'stucco', wall: '#b8553c', winW: 0.01, winH: 0.01, bay: 99, cornice: 0.3, roof: { type: 'flat', color: '#9a9893' } },
      { type: 'canopy', side: 'W', w: 9, d: 3.5, y: 3.6, color: '#d8d6cf' },
    ],
    note: 'ref: sv_02_w / sv_04_sw: low cream stucco block with a band of green-tinted glazing, a rust-red stucco tower piece and a tall entry; granite walls and parking round it. Tower position approximate.',
  },
  // ============================================================ Turner campus (Techwood Dr / 10th St)
  'Turner Broadcasting System': {
    style: 'brick-modern', mat: 'brick', wall: '#9a5038', trim: '#e4e0d6', trimMat: 'concrete', base: '#d9d4c8', baseMat: 'concrete', baseH: 4,
    frame: '#3b4046', glass: '#2a3842', bay: 3.4, floorH: 3.9, winW: 2.6, winH: 1.9, mullX: 2, mullY: 1, band: 0.2, cornice: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#e4e3df' },
    note: 'ref: sat.jpg (white membrane roofs), sv_03_s (10-storey office: red brick with buff precast base and bands, a glazed top storey under a thin projecting roof), sv_04_w (blank red-brick studio walls with ductwork).',
  },
  '#2210036192': {
    style: 'brick-modern', mat: 'brick', wall: '#9a5038', trim: '#e4e0d6', trimMat: 'concrete', base: '#d9d4c8', baseMat: 'concrete', baseH: 7.5,
    frame: '#3b4046', glass: '#2a3842', bay: 3.2, floorH: 3.7, groundH: 4.2, winW: 2.2, winH: 1.8, mullX: 2, mullY: 1, band: 0.25, cornice: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#e4e3df' },
    features: [{ type: 'ledge', d: 2.2, th: 0.35, color: '#e9e8e4' }],
    note: 'sv_03_s: Turner office slab, brick with precast base, glassy top floor and thin projecting roof slab.',
  },
  'TBS': {
    style: 'blank', mat: 'brick', wall: '#9a5038', trim: '#d9d4c8', trimMat: 'concrete', baseH: 0, cornice: 0.4, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#e4e3df' },
    note: 'sv_04_w (Turner Broadcasting): studio block in plain red brick, almost windowless, louvres and ducts; white roof (sat).',
  },
  'Turner Studios': {
    style: 'blank', mat: 'brick', wall: '#9a5038', trim: '#d9d4c8', trimMat: 'concrete', baseH: 0, cornice: 0.4, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#e4e3df' },
    features: [{ type: 'panel', side: 'W', t: 0.3, w: 5, h: 5, y: 0, color: '#6c6f72' }],
    note: 'Studio box: windowless red brick like the TBS studios (sv_04_w of Turner Broadcasting System); loading door assumed.',
  },
  // ============================================================ small GT-related and Midtown buildings
  'R. Kirk Landon Learning Center': {
    style: 'greek', mat: 'brick', wall: '#91523f', trim: '#efece4', frame: '#ecebe5', shutters: 0, height: 4.6, floorH: 4.6,
    winW: 1.4, winH: 1.8, bay: 3.2, roof: { type: 'hip', mat: 'shingle', color: '#58585a', pitch: 24, overhang: 0.6 },
    features: [{ type: 'gablet', side: 'S', w: 7, h: 2.8, d: 4, color: '#91523f' }, { type: 'entrance', side: 'S', w: 2.2, h: 2.4, canopy: true }],
    note: 'ref: sv_01_n: GT child-care centre, a low one-storey red-brick building under a grey hipped shingle roof with gabled entry pavilions. Map height 16 m is wrong.',
  },
  'Residence Inn Atlanta Midtown/Georgia Tech': {
    style: 'brick-modern', mat: 'brick', wall: '#a0533c', trim: '#ddd4c0', trimMat: 'stone', base: '#d2c6ad', baseMat: 'stone', baseH: 3.8,
    frame: '#ecebe5', glass: '#26313a', bay: 3.2, floorH: 2.9, groundH: 3.8, winW: 1.3, winH: 1.6, mullX: 2, mullY: 2, band: 0, cornice: 0.7, balcony: 1,
    roof: { type: 'flat', mat: 'membrane', color: '#b5b3ad' },
    features: [{ type: 'gablet', side: 'E', t: 0.2, w: 7, h: 3.5, d: 4, coping: '#ddd4c0' }, { type: 'awning', side: 'N', t: 0.8, w: 8, d: 2, y: 3, color: '#1f4a3a' }],
    note: 'ref: sv_01_n / sv_02_e: 8-storey red-brick hotel (former apartments) with small balconies, cast-stone base, stepped brick gable at the corner, green awning.',
  },
  'Burge Parking Deck': {
    style: 'deck', wall: '#bdb8ad', accent: '#b2ada2', bay: 8, floorH: 3.0, height: 9,
    note: 'ref: sv_01_n: plain grey concrete deck with continuous open tiers and a pedestrian bridge.',
  },
  // ============================================================ Coca-Cola headquarters (North Ave at Luckie St)
  'One Coca-Cola Plaza': {
    style: 'precast', mat: 'concrete', wall: '#ddd3c1', trim: '#e3dacb', trimMat: 'concrete', base: '#bdb4a4', baseMat: 'stone', baseH: 0,
    frame: '#3a3b3a', glass: '#1d2328', reflect: 0.45, bay: 2.3, floorH: 3.9, groundH: 7.5, ground: 'arcade', winW: 1.5, winH: 2.3, sill: 0.8,
    mullX: 1, mullY: 1, band: 0.25, cornice: 1.2, lintel: 0, sillH: 0, parapet: 1.5, lit: 0.45,
    roof: { type: 'flat', mat: 'membrane', color: '#cfcac0' },
    features: [{ type: 'panel', side: 'S', y: 113, w: 14, h: 4.5, color: '#c8102e' }],
    note: 'ref: sv_01..04: 29-storey tower in buff precast, a deep egg-crate grid of small square windows, solid flush corners, tall recessed ground storey behind piers; red Coca-Cola script near the top of the S face (sv_03). sat: glazed pyramids on the roof (not modelled).',
  },
  'Coca-Cola USA Building': {
    style: 'curtain', mat: 'panel', wall: '#8b949a', frame: '#a3abb0', glass: '#4c5a64', reflect: 0.7, accent: '#5c6a74',
    bay: 1.55, floorH: 3.9, winW: 9, winH: 9, sill: 0, spandrel: 2, band: 0.15, cornice: 0.6, parapet: 1.2, mullX: 1, mullY: 2,
    base: '#a9a49a', baseMat: 'concrete', baseH: 8,
    roof: { type: 'flat', mat: 'gravel', color: '#6e6f6c' },
    note: 'ref: sv_01/sv_03: 20-storey slab of grey-tinted glass in a light grey mullion grid; base of board-formed concrete decks and granite (sv_02/sv_04). sat: stepped glazed terraces at the S end (not modelled).',
  },
  // ============================================================ 1075 Peachtree (2008 office) and Loews
  '1075 Peachtree': {
    ...GLASS_TOWER, glass: '#3d6a8f', frame: '#9aa6ae', bay: 1.5, floorH: 4.0, balcony: 0, band: 0.3,
    note: 'ref: sv_01/sv_02: blue reflective glass office tower; podium of grey granite and aluminium louvred parking screens with storefront (Post Office).',
  },
  '#5739930292': PEACHTREE_POD, '#5739930296': PEACHTREE_POD,
  '1065-1075 Peachtree St. NE Parking Garage': { ...PEACHTREE_POD, note: 'same podium as 1075 Peachtree (sv of 1075): granite and louvred screens.' },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
