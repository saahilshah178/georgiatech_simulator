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
  type: 'tower', from: 'ground', at: [x, z], yaw, w: 3.4, d: 1.4, h,
  mat: 'plain', wall: '#ece9e1', trim: '#e2dccb', frame: '#f4f2ec', glass: '#2c3a44', reflect: 0.5,
  bay: 1.1, floorH: 3.1, groundH: 3.6, ground: 'blank', winW: 9, winH: 2.3, sill: 0.45, mullX: 1, mullY: 2,
  band: 0.25, cornice: 0.35, baseH: 3.6, base: '#d6c7a6', baseMat: 'stone', parapet: 0.3,
  roof: { type: 'flat', color: '#9d9b96' }, ...extra,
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
    style: 'civic', mat: 'stone', wall: '#e1dbcd', trim: '#ebe6db', base: '#c8c1b2', baseH: 1.6, jointTone: 0.5,
    frame: '#3d4246', glass: '#2b3740', reflect: 0.55, bay: 3.0, floorH: 3.8, winW: 1.5, winH: 2.3, sill: 0.9,
    mullX: 1, mullY: 2, band: 0, cornice: 0.9, lintel: 0, sillH: 0.08, parapet: 1.0,
    roof: { type: 'flat', mat: 'gravel', color: '#6f706c' },
    note: 'ref: sat.jpg (roof layout, octagonal crown at the SE of the slab, eagle plaza on Peachtree). Facade from memory of the building (white stone, punched grid).',
  };
const M1010 = {
    style: 'curtain', mat: 'panel', wall: '#cfd3d2', frame: '#c9cfd2', glass: '#3c6470', reflect: 0.75,
    bay: 1.6, floorH: 3.2, winW: 9, winH: 9, sill: 0, spandrel: 2, accent: '#4b6d77', balcony: 1, band: 0.25, cornice: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#d9d4c8' },
    features: [{ type: 'ledge', y: 9.6, every: 3.2, d: 1.5, th: 0.3, color: '#e9e9e4' }],
    note: 'ref: sat.jpg (curved plan, white balcony slab edges visible all down the curved face). Podium parts get a precast look below.',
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
          { type: 'gablet', side: 'S', t: 0.25, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', side: 'S', t: 0.62, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', side: 'N', t: 0.35, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', side: 'N', t: 0.75, w: 9, h: 4.5, d: 5 },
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
          { type: 'gablet', side: 'W', w: 10, h: 5, d: 6 },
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
      { type: 'gablet', side: 'E', t: 0.3, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', side: 'E', t: 0.7, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', side: 'W', t: 0.5, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', side: 'N', t: 0.45, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', side: 'S', t: 0.6, w: 9, h: 4.5, d: 5 },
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
      { type: 'gablet', side: 'E', t: 0.42, w: 9, h: 4.8, d: 5 },
      { type: 'gablet', side: 'E', t: 0.92, w: 9, h: 4.8, d: 5 },
      { type: 'gablet', side: 'W', t: 0.5, w: 9, h: 4.8, d: 5 },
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
  '#939741116': { style: 'precast', mat: 'concrete', wall: '#d6c8ad', trim: '#e2d9c7', frame: '#44494e', winW: 1.9, winH: 1.8, bay: 3.4, floorH: 3.2, ground: 'storefront', groundH: 4.5, balcony: 0 },
  '#5816753296': { style: 'precast', mat: 'concrete', wall: '#d6c8ad', trim: '#e2d9c7', frame: '#44494e', winW: 1.9, winH: 1.8, bay: 3.4, floorH: 3.2, ground: 'storefront', groundH: 4.5, balcony: 0 },
  '#5816753300': { style: 'precast', mat: 'concrete', wall: '#d6c8ad', trim: '#e2d9c7', frame: '#44494e', winW: 1.9, winH: 1.8, bay: 3.4, floorH: 3.2, ground: 'storefront', groundH: 4.5, balcony: 0 },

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
      { type: 'gablet', side: 'N', t: 0.2, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', side: 'N', t: 0.55, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', side: 'S', t: 0.3, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', side: 'S', t: 0.75, w: 11, h: 3.5, d: 3, color: '#a8603f' },
      { type: 'gablet', side: 'E', t: 0.5, w: 11, h: 3.5, d: 3, color: '#a8603f' },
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
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
