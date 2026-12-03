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
  style: 'brick-modern', mat: 'brick', wall: '#b35f44', jointTone: 0.62,
  trim: '#d8c9a8', trimMat: 'stone', base: '#d6c7a6', baseMat: 'stone', baseH: 3.6,
  frame: '#f1efe9', glass: '#26313a', reflect: 0.45, accent: '#d8c9a8',
  bay: 3.1, floorH: 3.1, groundH: 3.6, winW: 1.25, winH: 1.7, sill: 0.8, mullX: 2, mullY: 2,
  band: 0.12, cornice: 0.9, corniceProj: 0.5, lintel: 0.14, sillH: 0.12, lit: 0.55, blinds: 0.45,
  roof: { type: 'hip', mat: 'shingle', color: '#5f6164', pitch: 30, overhang: 0.3 },
  parapet: 0,
};
const NAA_FLAT = { ...NAA, roof: { type: 'hip', mat: 'shingle', color: '#6a6b6d', pitch: 30, overhang: 0.3 } };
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
  style: 'blank', mat: 'ribbed', wall: '#4a4f54', trim: '#3a3e42', trimMat: 'panel', jointTone: 0.2, jointK: 0.9, bay: 99, winW: 0.01, winH: 0.01,
  floorH: 3.2, baseH: 0, cornice: 0.3, parapet: 1.2, lit: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#55585b' },
  features: [{ type: 'panel', side: 'E', t: 0.5, y: 0.2, w: 30, h: 4.5, color: '#2a3138', mat: 'glass', frame: '#1d2126', mullX: 8 }],
};
// 1075 Peachtree parking podium: grey granite piers and spandrels, aluminium louvre screens
const PEACHTREE_POD = {
  style: 'deck', mat: 'stone', wall: '#8f9091', accent: '#8f9091', frame: '#c9ccce', glassType: 0, glass: '#b9bcbe', reflect: 0.2,
  bay: 4.2, floorH: 3.2, winW: 3.0, winH: 2.2, sill: 0.6, mullX: 1, mullY: 8, pierEvery: 1, pierW: 0.9, ground: 'storefront', groundH: 5,
  roof: { type: 'flat', mat: 'concrete', color: '#8b8c8d', deck: true },
};
// Momentum / Kinetic parking podium: dark mesh panels in a grey panel frame, timber slats over the shops
const MESH_POD = {
  style: 'deck', mat: 'panel', wall: '#5d6165', accent: '#5d6165', frame: '#5d6165', glassType: 0, glass: '#24272a', reflect: 0.1,
  bay: 6, floorH: 3.1, winW: 4.6, winH: 2.4, sill: 0.4, mullX: 1, mullY: 1, pierEvery: 1, pierW: 1.2, ground: 'storefront', groundH: 5,
  base: '#6a6c6e', baseMat: 'brick', baseH: 1,
  features: [{ type: 'louvres', y: 5.2, h: 4, d: 0.3, every: 0.35, vertical: true, color: '#9a6a44' }],
  roof: { type: 'flat', mat: 'concrete', color: '#8b8c8d' },
};
// 2010s-20s podium apartments: panel / fibre-cement cladding, balconies, storefront base
const APT_MOD = {
  style: 'apartments', mat: 'panel', wall: '#d8d6d0', trim: '#ecebe7', trimMat: 'panel', base: '#5d5f61', baseMat: 'brick', baseH: 4.5,
  frame: '#2e3236', glass: '#2b3640', reflect: 0.55, bay: 3.4, floorH: 3.1, groundH: 4.5, ground: 'storefront', winW: 1.8, winH: 1.9, sill: 0.7,
  mullX: 2, mullY: 1, band: 0.1, cornice: 0.6, balcony: 1, parapet: 1.0,
  roof: { type: 'flat', mat: 'membrane', color: '#c9c8c3' },
};
// GT office buildings on Hemphill Ave (Grants and Contracts / GTRC): 4-storey red brick with buff bands, stepped gable ends
const GT_BRICK_OFFICE = {
  style: 'brick-modern', mat: 'brick', wall: '#9c4e38', trim: '#d6ccb4', trimMat: 'stone', base: '#d0c6af', baseMat: 'stone', baseH: 0.8,
  frame: '#e8e6e0', glass: '#26313a', bay: 3.2, floorH: 3.4, winW: 1.3, winH: 1.8, mullX: 2, mullY: 2, band: 0, cornice: 0.4, parapet: 0,
  height: 13.5, roof: { type: 'gable', mat: 'shingle', color: '#4f4f52', pitch: 35, overhang: 0.2 },
  features: [{ type: 'gablet', side: 'E', t: 0.3, w: 8, h: 4, d: 4, coping: '#d6ccb4' }, { type: 'gablet', side: 'E', t: 0.75, w: 8, h: 4, d: 4, coping: '#d6ccb4' }],
  note: 'ref: sv_02_e: 4-storey red-brick office row along the street with gable ends and buff string courses; sv_01_n shows the houses behind.',
};
// Inspire Atlanta (student housing off Marietta St): white roofs, red-brick lower floors and corners,
// grey and white panel upper floors with big windows
const INSPIRE = {
  ...APT_MOD, wall: '#cfd0cf', accent: '#9a4c36', base: '#9a4c36', baseMat: 'brick', baseH: 7, winW: 2.2, winH: 2.0,
  roof: { type: 'flat', mat: 'membrane', color: '#e3e2de' },
  note: 'ref: sat.jpg (white roofs, courtyards with pool deck, red-brick strips at the edges), sv_02_ne background (red brick and grey panel with large windows). Facades only partly seen: approximate.',
};
// one-storey shop: plain walls, storefront glazing, flat roof
const SMALL_SHOP = {
  style: 'retail', mat: 'stucco', wall: '#d6cfc2', trim: '#e4dfd5', trimMat: 'plain', base: '#7c7870', baseH: 0.4, frame: '#2b2e33',
  ground: 'storefront', groundH: 4.0, floorH: 4.0, bay: 4.4, height: 5, cornice: 0.5, parapet: 0.8,
  roof: { type: 'flat', mat: 'membrane', color: '#d9d7d1' },
};
// MARTA Midtown station street entrances on 10th St: low granite-and-concrete headhouses with glazed fronts
const MARTA = {
  style: 'civic', mat: 'stone', wall: '#a39a8c', trim: '#c9c3b7', base: '#8d867b', baseH: 0.6, frame: '#3a3d40', glass: '#2a3440',
  bay: 3, floorH: 4, ground: 'storefront', groundH: 4, cornice: 0.6, parapet: 0.6, height: 4.6,
  roof: { type: 'flat', mat: 'membrane', color: '#8e8c87' },
  note: 'sat.jpg: small flat-roofed headhouses on the 10th St sidewalk. Granite and glass assumed from the station idiom.',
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
          { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.2, w: 9, h: 4.5, d: 5 }, { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.5, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.8, w: 9, h: 4.5, d: 5 }, { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.25, w: 9, h: 4.5, d: 5 },
          { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.75, w: 9, h: 4.5, d: 5 },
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
    wall: '#bb6648', height: 26.5,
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
    wall: '#a9573f', height: 46,
    features: [
      oriel(503.6, 660, 0, 45), oriel(503.6, 700, 0, 45),
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.2, w: 9, h: 4.5, d: 5 }, { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.5, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'E', t: 0.8, w: 9, h: 4.5, d: 5 }, { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.3, w: 9, h: 4.5, d: 5 },
      { type: 'gablet', coping: '#d8c9a8', side: 'W', t: 0.7, w: 9, h: 4.5, d: 5 },
    ],
    note: 'ref: housing.gatech.edu photo from the plaza steps (W front). About 15 storeys over a buff base; stepped pavilion tops. E side faces the Connector, assumed the same.',
  },
  'North Avenue Apartments West': {
    ...NAA,
    wall: '#bb6648', height: 19.5,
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
    roof: { type: 'hip', mat: 'seam', color: '#6faea3', pitch: 24, overhang: 1.2 },
    features: [
      { type: 'colonnade', side: 'N', w: 30, d: 3.5, h: 4.5, spacing: 4.5, square: true },
      { type: 'ledge', side: 'S', y: 8.5, d: 1.5, th: 0.25, color: '#6faea3' },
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
    ...GLASS_TOWER, roof: { type: 'flat', mat: 'membrane', color: '#5d6063' }, glass: '#22384c', reflect: 0.85, frame: '#1d2126', wall: '#1f2328', bay: 1.5, floorH: 4.2, balcony: 0, accent: '#1f2a33', band: 0.4,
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
    style: 'brick-modern', mat: 'brick', wall: '#9a5038', trim: '#d9d4c8', trimMat: 'concrete', base: '#bdb8ad', baseH: 0.4,
    frame: '#e4e2dc', glass: '#2d4a48', reflect: 0.5, bay: 3.4, floorH: 4.2, winW: 1.5, winH: 2.3, sill: 0.9, mullX: 1, mullY: 2, band: 0, cornice: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#e4e3df' },
    features: [{ type: 'patch', side: 'W', t: 0.85, w: 8, style: 'curtain', glass: '#3b5a5c', frame: '#c9ccce' }],
    note: 'ref: sv_03_w: 3-4 storey red-brick block with punched white-framed windows, a glazed stair corner, concrete columns of a bridge; sv_02_s: blank brick studio walls. White roofs (sat).',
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
  '#5739930200': { ...GLASS_TOWER, glass: '#3e6a92', note: 'Loews lower tower slice: blue glass.' },
  'Loews Atlanta Hotel': {
    ...GLASS_TOWER, glass: '#3e6a92', frame: '#a9b2b8', bay: 1.5, floorH: 3.4, balcony: 0,
    features: [{ type: 'panel', side: 'S', t: 0.3, y: 96, w: 4, h: 20, color: '#c9a86a' }, { type: 'panel', side: 'N', t: 0.7, y: 96, w: 4, h: 20, color: '#c9a86a' }],
    note: 'ref: sv_01_n: blue reflective glass tower with a gold-tan stripe up the top floors; sv_02_e: podium in bronze-brown stone with louvred panels and storefront.',
  },
  '#5739930268': { style: 'retail', mat: 'stone', wall: '#7a6553', trim: '#8a7462', frame: '#2b2e31', glass: '#26313a', bay: 4, winW: 3, winH: 2.6, note: 'Loews podium: bronze-brown stone, storefronts (sv_02_e).' },
  // ============================================================ Momentum Midtown / Kinetic (2020s, same idiom)
  // tower: panel cladding with staggered (checkerboard) windows; podium: big dark mesh parking panels in
  // a grey frame, a band of vertical timber slats over the storefronts, grey brick base.
  'Momentum Midtown': {
    style: 'apartments', mat: 'panel', wall: '#5e6368', trim: '#6b7075', trimMat: 'panel', base: '#6a6c6e', baseMat: 'brick', baseH: 4.5,
    frame: '#2a2d30', glass: '#2b3540', reflect: 0.6, bay: 3.0, floorH: 3.1, winW: 1.8, winH: 2.2, sill: 0.5, group: 1, mullX: 1, mullY: 1,
    band: 0, cornice: 0.4, balcony: 0, roof: { type: 'flat', mat: 'membrane', color: '#5e6164' },
    note: 'ref: sv_01..03: charcoal panel tower with staggered punched windows; parking podium of dark mesh panels in a grey panel grid, timber slats over the storefronts. Stagger not expressible: regular grid.',
  },
  '#5202396284': { ...MESH_POD, note: 'Momentum podium (sv_02_e / sv_03_s).' },
  'Kinetic': {
    style: 'apartments', mat: 'panel', wall: '#d8d9d8', trim: '#e6e6e4', trimMat: 'panel', base: '#6a6c6e', baseMat: 'brick', baseH: 4.5,
    frame: '#3a3d40', glass: '#2b3540', reflect: 0.6, bay: 3.0, floorH: 3.1, winW: 1.7, winH: 2.2, sill: 0.5, mullX: 1, mullY: 1,
    band: 0, cornice: 0.4, balcony: 0, roof: { type: 'flat', mat: 'membrane', color: '#cfcfcc' },
    note: 'ref: sv_01_n / sv_02_e: light grey-white panel tower with staggered windows; podium of light grey perforated panels and dark mesh with timber slats.',
  },
  '#5720442640': { ...MESH_POD, wall: '#b8bbbd', accent: '#b8bbbd', note: 'Kinetic podium: light grey perforated panels, dark mesh insets, timber slats (sv_02_e).' },
  // ============================================================ 10 10th (office) and its garage
  '10 10th': {
    style: 'brick-modern', mat: 'brick', wall: '#9b5640', trim: '#cfd1d0', trimMat: 'panel', base: '#b9bab8', baseMat: 'stone', baseH: 5,
    frame: '#9ea4a8', glass: '#3a4752', reflect: 0.6, bay: 1.6, floorH: 3.9, groundH: 5, ground: 'storefront', winW: 9, winH: 1.9, sill: 0.9,
    mullX: 1, mullY: 1, spandrel: 1, accent: '#a7acaf', band: 0.2, cornice: 0.8, pierEvery: 6, pierW: 1.2,
    roof: { type: 'flat', mat: 'membrane', color: '#c8c7c2' },
    note: 'ref: sv_02_e / sv_03_s: red-brick office with continuous grey ribbon windows over grey metal spandrels, brick piers at the corners, glazed lobby.',
  },
  '10 10th Parking Garage': {
    style: 'deck', wall: '#cbc3b2', accent: '#9b5640', bay: 8, floorH: 3.0, pierEvery: 3, pierW: 2.5,
    note: 'ref: sv of 10 10th (sv_01_n): beige precast deck with continuous open tiers, red-brick end towers.',
  },
  // ============================================================ churches, chapels, small Midtown / West Midtown buildings
  'H. M. Patterson & Son Spring Hill Chapel': {
    style: 'house', mat: 'brick', wall: '#efede7', jointTone: 0.75, jointK: 0.3, trim: '#f6f5f1', trimMat: 'plain', base: '#9c968b', baseMat: 'rubble', baseH: 0.6,
    frame: '#f4f3ef', accent: '#2c3a33', shutters: 1, glass: '#25303a', bay: 3.4, floorH: 3.6, winW: 1.1, winH: 1.9, sill: 0.8, mullX: 3, mullY: 4,
    height: 4.2, parapet: 0, roof: { type: 'hip', mat: 'slate', color: '#7c786f', pitch: 48, rise: 5.5, overhang: 0.3 },
    features: [
      { type: 'gablet', side: 'N', t: 0.2, w: 7, h: 5, d: 6 }, { type: 'gablet', side: 'N', t: 0.75, w: 6, h: 4.5, d: 5 },
      { type: 'gablet', side: 'E', t: 0.3, w: 7, h: 5, d: 6 },
      { type: 'bay', side: 'N', t: 0.2, w: 3, d: 1, square: false, cant: 0.5, windows: 3 },
      { type: 'portal', side: 'W', t: 0.4, w: 7, h: 5, d: 8, open: 4.5, arch: 1, spring: 2.6, mat: 'rubble', color: '#a69c8b', door: false },
    ],
    note: 'ref: sv_01_n / sv_02_e: 1920s Cotswold-cottage funeral chapel in white-painted brick, steep grey slate roofs with many steep gables, bow windows with shutters, a fieldstone arched porte-cochere. Map height 8 m includes the roof.',
  },
  'Tenth Street Underwood Memorial United Methodist Church': {
    style: 'church', mat: 'brick', wall: '#c9b07f', jointTone: 0.75, trim: '#ece6d6', base: '#9f9581', baseMat: 'rubble', baseH: 1.4,
    frame: '#f1efe8', glass: '#3a3440', hidden: true,
    parts: [
      { ring: rect(-412.1, -687, -398.2, -659.4), height: 9, style: 'church', mat: 'brick', wall: '#c9b07f', jointTone: 0.75, trim: '#ece6d6', base: '#9f9581', baseMat: 'rubble', baseH: 1.4,
        frame: '#f1efe8', bay: 4, floorH: 7.6, winW: 1.4, winH: 3.6, sill: 1.8, arch: 1, mullX: 2, mullY: 4,
        roof: { type: 'gable', mat: 'shingle', color: '#5b5752', pitch: 38, overhang: 0.3 },
        features: [{ type: 'portico', side: 'S', w: 9, d: 3.5, h: 6.5, columns: 4, pediment: true, color: '#ece6d6' }, { type: 'steps', side: 'S', w: 6, n: 4 }] },
      { ring: rect(-427.7, -700.7, -390.5, -686.7), height: 7.5, style: 'collegiate', mat: 'brick', wall: '#c9b07f', jointTone: 0.75, trim: '#ece6d6', base: '#9f9581', baseMat: 'rubble', baseH: 1.4,
        frame: '#f1efe8', bay: 3.2, floorH: 3.6, winW: 1.0, winH: 1.7, mullX: 2, mullY: 3, band: 0, cornice: 0.3,
        roof: { type: 'gable', mat: 'shingle', color: '#5b5752', pitch: 35, overhang: 0.3 } },
    ],
    note: 'ref: sv_02_e: buff-yellow brick sanctuary with tall round-arched windows and a gable roof, granite fieldstone base; two-storey education wing in the same brick with gable ends. S front (free end of the nave) portico assumed (classical Methodist front).',
  },
  'Grace Midtown Church Sanctuary': {
    style: 'retail', mat: 'brick', wall: '#a8806a', jointTone: 0.6, trim: '#cfc9bd', trimMat: 'concrete', base: '#8f8a82', baseH: 0.4,
    frame: '#2b2e31', glass: '#26313a', bay: 3.2, floorH: 4.5, ground: 'same', groundH: 0, winW: 2.6, winH: 2.6, sill: 0.6, mullX: 2, mullY: 1, cornice: 0.5,
    height: 5.5, roof: { type: 'flat', mat: 'membrane', color: '#b9b7b0' },
    features: [{ type: 'canopy', side: 'N', t: 0.2, w: 8, d: 6, y: 3.6, posts: true, color: '#d8d3c8' }],
    note: 'ref: sv_02_ne: one-storey tan-brown brick building, flat roof, storefront window band, flat entrance canopy on posts. Map height 8 m reduced.',
  },
  'Airgas': {
    style: 'warehouse', mat: 'ribbed', wall: '#d9dad6', trim: '#cfd0cc', base: '#a4a39d', baseH: 0.6, height: 7,
    features: [{ type: 'panel', side: 'N', t: 0.85, w: 6, h: 2.6, y: 0, mat: 'glass', frame: '#3b3f44', mullX: 3 }, { type: 'panel', side: 'N', t: 0.55, w: 9, h: 0.8, y: 4.5, color: '#c8473a' }],
    note: 'ref: sv_01_n: white corrugated-metal warehouse, flat roof, glazed office corner, red sign band.',
  },
  "The Children's Campus at Alston & Bird": {
    style: 'retail', mat: 'brick', wall: '#b79a77', trim: '#5d6d80', trimMat: 'panel', ground: 'same', groundH: 0, floorH: 4, bay: 4, winW: 2, winH: 1.6, sill: 0.9,
    height: 4.5, cornice: 0.8, roof: { type: 'flat', mat: 'membrane', color: '#b7b5ae' },
    note: 'ref: sv_02_e: one-storey tan brick child-care building with a blue-grey metal fascia, flat roof, blue shade sails over the playground. (The map has it as 8 m / 2 levels.)',
  },
  // ============================================================ mid-rise apartment blocks (West Midtown / Midtown)
  'The Rive Atlanta': {
    ...APT_MOD, wall: '#c9c7c2', accent: '#3b3f44', base: '#6d6e6f', baseH: 7,
    walls: [{ at: [-1092, -970], wall: '#8d8b87', mat: 'brick' }],
    note: 'ref: sv_01_n / sv_02_e: 6-7 storeys, two-storey charcoal brick base with shopfronts, upper floors in white, grey and charcoal panels with grey brick bays, Juliet balconies; parking deck beside it.',
  },
  'Tens On West': {
    ...APT_MOD, wall: '#e8e7e3', accent: '#b9502f',
    walls: [{ at: [700, -734], wall: '#b9502f' }],
    features: [{ type: 'colonnade', side: 'S', w: 40, d: 3, h: 5, spacing: 6 }],
    note: 'ref: sv_03_s: 6-storey white-panel block with orange-red panel sections, balconies, retail base behind tall round columns, grey brick. sv_01_n: large colourful mural on the N wall (not modelled).',
  },
  '935M Apartments': {
    ...APT_MOD, wall: '#4d5257', accent: '#6c7176', trim: '#7b8085', base: '#3f4246', baseH: 4,
    note: 'ref: sv_01_n / sv_02_e: 7-storey charcoal and mid-grey panel apartments with balconies and a vertical "935M" sign.',
  },
  '77 12th Street': { ...GLASS_BALC, glass: '#5d8aa8', wall: '#e2e5e6', note: 'ref: sv_01_n / sv_02_e: white-framed glass tower with continuous projecting balconies.' },
  '#5859871592': { ...BRICK_POD, wall: '#8d6a55', winW: 2.8, winH: 2.4, mullX: 3, bay: 4.2, note: '77 12th St podium: tan-brown brick, cream trim, big glazing, shopfronts and garage entry (sv_01_n).' },
  '#5859871596': { ...BRICK_POD, wall: '#8d6a55' },
  'Stella at Star Metals': {
    style: 'apartments', mat: 'panel', wall: '#3e4246', trim: '#2f3236', trimMat: 'panel', base: '#9c9a95', baseMat: 'concrete', baseH: 5,
    frame: '#2a2d30', glass: '#33414b', reflect: 0.6, bay: 3.0, floorH: 3.2, groundH: 5, ground: 'storefront', winW: 2.4, winH: 2.4, sill: 0.3, balcony: 1,
    band: 0.3, cornice: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#77797a' },
    features: [{ type: 'fins', side: 'N', spacing: 1.6, d: 0.5, th: 0.12, y: 5, color: '#8a4f33' }],
    note: 'ref: sv_01_n / sv_02_e: new dark-panel residential block with rust-copper vertical fins and glass balcony rails over a board-formed concrete colonnade; tan brick lower neighbour. Map height kept (sv suggests it may be taller).',
  },
  '765 Echo': {
    style: 'curtain', mat: 'panel', wall: '#3b3a38', frame: '#33302d', glass: '#3a4a52', reflect: 0.6, accent: '#3b3a38',
    bay: 3.0, floorH: 4.2, winW: 9, winH: 9, sill: 0, spandrel: 1, band: 0.5, pierEvery: 1, pierW: 0.45, cornice: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#9a9893' },
    features: [{ type: 'ledge', y: 4.2, every: 4.2, d: 1.2, th: 0.5, color: '#3d3a36' }],
    note: 'ref: sv_01_n: 4-storey office on the curve of Echo St behind an exposed dark steel frame (columns and floor beams stood off the glass), weathered-steel remnants of the old metal works in front.',
  },
  '745 Echo': {
    style: 'curtain', mat: 'panel', wall: '#2f3134', frame: '#2a2c2e', glass: '#3a4a52', reflect: 0.6, accent: '#2f3134', base: '#a9a69f', baseMat: 'concrete', baseH: 4,
    bay: 3.0, floorH: 3.6, winW: 9, winH: 9, sill: 0, spandrel: 1, band: 0.4, pierEvery: 1, pierW: 0.4, cornice: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#9a9893' },
    note: 'ref: sv_01_n: dark steel and glass block on a board-formed concrete base with garage entry.',
  },
  'Arc / RIOT Color': {
    style: 'retail', mat: 'block', wall: '#3f4542', trim: '#3f4542', frame: '#232527', bay: 4, ground: 'storefront', groundH: 4.2, height: 5.5, cornice: 0.4,
    features: [{ type: 'awning', side: 'N', w: 22, d: 1.5, y: 3.2, drop: 0.3, color: '#26282a' }],
    note: 'ref: sv_01_n: one-storey dark green-grey painted block shop, storefront glazing under a dark awning, white sign letters.',
  },
  'QuikTrip': {
    style: 'retail', mat: 'block', wall: '#c9c3b8', trim: '#c8102e', trimMat: 'plain', base: '#8a1c24', baseMat: 'brick', baseH: 1.0, ground: 'storefront', groundH: 4.5,
    height: 6, cornice: 1.2, bay: 4,
    note: 'sv_01_n shows only the forecourt (building hidden by trees): standard QuikTrip store assumed, beige block with red base and red fascia band, glazed front.',
  },
  'Saint Mark Baptist Church': {
    style: 'church', height: 7.5, mat: 'brick', wall: '#9a4a37', trim: '#efece4', base: '#8a6f62', baseMat: 'brick', frame: '#efece4', glass: '#2c2a30',
    bay: 3.6, floorH: 7, winW: 1.2, winH: 3, sill: 1.2, arch: 0.6, mullX: 2, mullY: 4,
    roof: { type: 'gable', mat: 'shingle', color: '#5a5551', pitch: 30, overhang: 0.3 },
    features: [
      { type: 'portico', side: 'N', w: 17, d: 4, h: 7.5, columns: 4, pediment: true, color: '#efece4' },
      { type: 'spire', at: [-1214.5, 305], y: 2, h: 10, w: 2.6, color: '#f1efe9', mat: 'plain' },
    ],
    note: 'ref: sv_01_n: red-brick church with a full-width white portico of four columns under a pediment with a round window, three white-framed doors, white steeple behind the front.',
  },
  'Trap Music Museum': {
    style: 'warehouse', mat: 'brick', wall: '#8a5a44', trim: '#7a5040', base: '#6b625b', bay: 5, winW: 2, winH: 1.4, sill: 2.4, floorH: 4.4,
    roof: { type: 'vault', mat: 'seam', color: '#2b2c2e', rise: 2 },
    note: 'ref: sv_01_n: long low brick warehouse under a black barrel-vault roof (map: round roof on the main part).',
  },
  'Turner Construction': {
    style: 'greek', mat: 'brick', wall: '#9c4e3b', trim: '#f1efe8', shutters: 0, height: 4.5, floorH: 4.0,
    roof: { type: 'hip', mat: 'shingle', color: '#4f4c4a', pitch: 20, overhang: 0.4 },
    note: 'ref: sv_01_n: one-storey red-brick office with white trim among small houses on Spring St; roof shape assumed.',
  },
  'Georgia Tech Grants and Contracts': { ...GT_BRICK_OFFICE },
  'Georgia Tech Research Corporation': { ...GT_BRICK_OFFICE, note: 'Same building group as Grants and Contracts (sv_02_e of that building): red brick with stepped gable ends.' },
  'Prime Cigar Bar': {
    style: 'retail', mat: 'brick', wall: '#1f2022', trim: '#1f2022', frame: '#141516', ground: 'blank', groundH: 4.5, winW: 0.01, winH: 0.01, bay: 99, height: 5, cornice: 0.3,
    features: [{ type: 'panel', side: 'N', t: 0.6, w: 4.5, h: 1.8, y: 2.2, color: '#5a3d28' }],
    note: 'ref: sv_01_n: one-storey building painted black all over, no windows to the street, a wood "Prime Cigar" sign; black fence and murals at the side.',
  },
  'Prime On Peachtree': {
    style: 'retail', mat: 'brick', wall: '#2a2b2d', trim: '#2a2b2d', frame: '#141516', ground: 'storefront', groundH: 4.5, height: 5, cornice: 0.4,
    note: 'assumed to match Prime Cigar Bar next door (same owner, black-painted single storey) with a glazed front to Peachtree.',
  },
  'Inspire Atlanta 1': { ...INSPIRE },
  'Inspire Atlanta 2': { ...INSPIRE },
  'Inspire Atlanta 3': { ...INSPIRE },
  'Grace Midtown Church Old Auditorium': {
    style: 'retail', mat: 'brick', wall: '#9a6a52', trim: '#cfc9bd', trimMat: 'concrete', ground: 'same', groundH: 0, floorH: 4, bay: 4, winW: 1.6, winH: 1.6, sill: 1.2,
    height: 4.6, cornice: 0.4, roof: { type: 'flat', mat: 'membrane', color: '#77736d' },
    note: 'ref: sat.jpg (flat dark grey roof, low block among parking), sv_03_ne (low building seen through the fence). Brick assumed like the sanctuary.',
  },
  'Kidtown': {
    style: 'house', mat: 'siding', wall: '#d6cfc0', trim: '#efece4', height: 3.8, floorH: 3.6, winW: 1.2, winH: 1.4, bay: 4,
    roof: { type: 'gable', mat: 'seam', color: '#c9bc9c', pitch: 12, overhang: 0.6 },
    features: [{ type: 'canopy', side: 'W', w: 30, d: 2.5, y: 2.8, color: '#c9bc9c', posts: true }],
    note: 'ref: sat.jpg: long narrow building under a low-pitched tan metal roof with a covered walk on the W, shade sails over the play yard. Walls barely visible in sv: assumed light siding.',
  },
  'Grace Midtown Church Pavilion': { style: 'canopy', roof: { type: 'gable', mat: 'seam', color: '#d8d2c2', pitch: 15 }, note: 'ref: sat.jpg: open shelter by the play yard with fabric shade sails.' },
  // ============================================================ West Midtown / English Ave fringe
  'Antioch Baptist Church North': {
    style: 'church', mat: 'brick', wall: '#9b6a52', trim: '#e2ddd2', base: '#8a7b6c', baseMat: 'brick', frame: '#e8e6e0', glass: '#3b3440',
    bay: 4.5, floorH: 7, winW: 1.3, winH: 3.6, sill: 1.5, arch: 0.3, mullX: 2, mullY: 5, height: 7,
    roof: { type: 'hip', mat: 'seam', color: '#5e4c40', pitch: 30, overhang: 0.5 },
    features: [{ type: 'spire', at: [-815, 866], y: 4, h: 12, w: 3, color: '#e9e6df', mat: 'plain' }],
    note: 'ref: sat.jpg only (no street coverage): large cross-plan sanctuary under brown standing-seam hipped/gabled roofs with a glazed ridge skylight, flat-roofed white annexes on the E. Walls and steeple assumed (brown-red brick, white steeple at the crossing).',
  },
  'Public Storage': {
    style: 'warehouse', mat: 'stucco', wall: '#d9cdb5', trim: '#e57b2a', trimMat: 'plain', base: '#b9ad97', baseMat: 'block', baseH: 1.2,
    bay: 5, winW: 1.6, winH: 1.2, sill: 2.2, floorH: 3.8, cornice: 0.7, parapet: 0.9,
    roof: { type: 'flat', mat: 'membrane', color: '#3a3d40' },
    note: 'ref: sat.jpg only: stepped-corner block with a dark membrane roof by the railway. Walls assumed from the chain standard (beige stucco, orange cornice band).',
  },
  'Live 8 West Apartments': {
    ...APT_MOD, wall: '#e3ddd0', accent: '#7f8a8f', base: '#7d6a5c',
    walls: [{ at: [-1028, -330], wall: '#a85d43', mat: 'brick' }],
    note: 'ref: sat.jpg only: 4-storey courtyard block with a pool court, white membrane roof, row of tan facade bays. Walls assumed from the usual idiom of these 2010s blocks (cream panels, brick base and accents).',
  },
  'Williams Street Productions, LLC.': {
    style: 'warehouse', mat: 'brick', wall: '#8e5b45', trim: '#7c5040', base: '#6f6760', bay: 6, winW: 2.4, winH: 1.6, sill: 2.4, floorH: 4,
    roof: { type: 'flat', mat: 'membrane', color: '#dedcd6' },
    note: 'ref: sat.jpg: big white-roofed industrial block between Williams St and the Connector (Adult Swim studios). Walls not seen (sv points elsewhere): old brick assumed.',
  },
  'The Grace Residences': {
    ...APT_MOD, wall: '#d4d1c9', accent: '#4a4f55', base: '#8a4a36',
    note: 'ref: sat.jpg: new 4-5 storey U-shaped block with white roofs, nearly complete when imaged. Facades assumed (light panels, brick base).',
  },
  'Lily of the Valley Baptist Church': {
    style: 'church', mat: 'brick', wall: '#a7413c', trim: '#efece4', base: '#8b3b35', baseMat: 'brick', baseH: 0.8, frame: '#efece4', height: 5.5, floorH: 5,
    winW: 1.0, winH: 2.4, sill: 1.2, arch: 0.4, mullX: 1, mullY: 3, bay: 3.6,
    roof: { type: 'gable', mat: 'shingle', color: '#5a5450', pitch: 38, overhang: 0.35 },
    features: [{ type: 'canopy', side: 'N', w: 3.5, d: 1.8, y: 2.8, posts: true, color: '#efece4' }, { type: 'steps', side: 'N', w: 3, n: 6 }],
    note: 'ref: sv_01_n: small derelict church, brick painted red, gable front with an arched fanlight and white cross, little gabled door canopy on white posts, steps up from the street.',
  },
  'Peachtree Walk Resident and Guest Parking': {
    style: 'deck', wall: '#c2bdb2', accent: '#b7b1a5', bay: 8, floorH: 3.0,
    note: 'sv_01/02 unusable (blanked). Plain concrete deck assumed.',
  },
  // ============================================================ North Avenue Research Area (GT research park off North Ave)
  // No street-level coverage inside the park and no photogrammetry captured: roofs and footprints from
  // sat.jpg, walls from what is known of each building.
  'Carbon Neutral Energy Solutions Lab': {
    style: 'metal', mat: 'panel', wall: '#bfc5c9', trim: '#9aa1a6', trimMat: 'panel', base: '#8d8a84', baseMat: 'concrete', baseH: 1.2,
    frame: '#4c5359', glass: '#2b3b47', reflect: 0.6, bay: 4.0, floorH: 4.6, winW: 9, winH: 1.8, sill: 1.0, mullX: 3, mullY: 1, cornice: 0.4, parapet: 0.8,
    roofPlant: false, roof: { type: 'flat', mat: 'membrane', color: '#b9bab7' },
    features: [
      { type: 'trellis', at: [-495, 518], yaw: 0, w: 48, d: 12, y: 0.8, every: 1.0, slat: 0.9, th: 0.08, color: '#26303d' },
      { type: 'trellis', at: [-495, 534], yaw: 0, w: 48, d: 13, y: 0.8, every: 1.0, slat: 0.9, th: 0.08, color: '#26303d' },
      { type: 'trellis', at: [-489.7, 565.4], yaw: 0, w: 33, d: 11, on: 'ground', y: 3.4, every: 1.0, slat: 0.9, th: 0.1, posts: 4, color: '#26303d', beam: '#8d9399' },
      { type: 'patch', side: 'S', t: 0.3, w: 14, style: 'curtain', glass: '#33495a', frame: '#7f878d' },
    ],
    note: 'ref: sat.jpg: flat roof almost entirely covered in solar arrays, a solar carport in the S lot. 2012 GT net-zero lab: silver metal panel high-bay with strip windows and a glazed office end (from knowledge; walls not seen in any capture).',
  },
  // the CNES Lab solar carport, mapped as an unnamed 11 m box: drawn as an open canopy of dark panels on posts
  // the CNES Lab solar carport, mapped as an unnamed 11 m box: hidden, and drawn as a trellis feature of the lab
  '#4086980812': { hidden: true, note: 'ref: CNES sat.jpg: solar-panel carport, not a building.' },
  'Zinn Aerospace Combustion Laboratory': {
    style: 'metal', mat: 'ribbed', wall: '#d6d3cb', trim: '#b9b6ae', base: '#9c988f', baseMat: 'block', baseH: 1.2,
    frame: '#4b4f54', bay: 6, floorH: 5.5, winW: 3, winH: 1.2, sill: 3.4, mullX: 3, mullY: 1, cornice: 0.2,
    height: 9, roof: { type: 'gable', mat: 'seam', color: '#dcdedd', pitch: 10, overhang: 0.6 },
    note: 'ref: sat.jpg: two long parallel sheds under light standing-seam roofs with a plant court of tanks and stacks between them. Walls assumed: light corrugated metal high-bay. Map height 15.6 m looks high for these sheds; 9 m eaves used.',
  },
  'Technology Enterprise Park': {
    style: 'brick-modern', mat: 'brick', wall: '#9a5a44', trim: '#d6cfc0', trimMat: 'concrete', base: '#c9c2b3', baseH: 1.0,
    frame: '#3b4046', glass: '#26313a', bay: 3.6, floorH: 4.3, winW: 9, winH: 1.8, sill: 0.9, spandrel: 1, accent: '#c9c2b3', mullX: 4, mullY: 1, band: 0.3, cornice: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#b4b3ae' },
    roofScreen: { setback: 4, h: 2.5, color: '#9da1a3', mat: 'ribbed' },
    note: 'ref: sat.jpg: 3-storey lab block with a heavy plant deck (fans, ducts) on the roof, a lower wing at the E end. Walls assumed: brick with precast bands and strip windows (late-1990s GT lab idiom).',
  },
  'NARA Food Processing Technology Research': {
    style: 'brick-modern', mat: 'brick', wall: '#9d5b43', trim: '#d6cfc0', trimMat: 'concrete', base: '#c9c2b3', baseH: 1.0,
    frame: '#3b4046', glass: '#26313a', bay: 3.6, floorH: 4.6, winW: 2.2, winH: 2.2, mullX: 2, mullY: 2, band: 0.25, cornice: 0.6,
    roof: { type: 'flat', mat: 'gravel', color: '#9b9891' },
    features: [{ type: 'canopy', side: 'E', w: 8, d: 3, y: 3.6, posts: true, color: '#d6cfc0' }],
    note: 'ref: sat.jpg: 3-storey bar with a lower S wing, grey roof with a perimeter rail and plant, entrance drive on the E. Walls assumed (GTRI food processing building: brick with precast trim).',
  },
  'Tech Way Building': {
    style: 'precast', mat: 'concrete', wall: '#d6cfbf', trim: '#e2dccf', frame: '#4a4f54', glass: '#26313a', bay: 3.4, floorH: 4.2,
    winW: 2.4, winH: 2.0, mullX: 2, mullY: 1, band: 0.3, cornice: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#e3e1db' },
    note: 'ref: sat.jpg: square block with a bright white membrane roof and roof hatches, small wing on the W. Walls assumed: buff precast office/lab.',
  },
  'Science Square Labs': {
    style: 'curtain', mat: 'panel', wall: '#c9ccca', frame: '#8a9196', glass: '#3d5566', reflect: 0.75, accent: '#6f7b84',
    bay: 1.6, floorH: 4.4, groundH: 6, winW: 9, winH: 9, sill: 0, spandrel: 2, band: 0.5, cornice: 0.8, parapet: 1.5,
    height: 58, roof: { type: 'flat', mat: 'membrane', color: '#c8c7c2' },
    roofScreen: { setback: 6, h: 5, color: '#8f969b', mat: 'ribbed' },
    note: 'ref: sat.jpg shows the concrete frame under construction. Science Square phase 1 lab tower (about 13 storeys, about 370k sq ft, which matches the 74x36 m footprint): height raised from the map 15 m to 58 m; glass and panel lab facade with deep plant floors assumed from renderings, not verified.',
  },
  // ============================================================ small shops and houses (sat only: no street-level coverage could be captured)
  'Electric Saturation': { ...SMALL_SHOP, mat: 'brick', wall: '#8c5442', height: 6.5, note: 'sat.jpg: small flat-roofed shop on the street front; walls assumed brick.' },
  'Tokyo Valentino': { ...SMALL_SHOP, mat: 'stucco', wall: '#5a5d62', roof: { type: 'flat', mat: 'membrane', color: '#5b5b58' }, note: 'sat.jpg: one-storey box with a dark brown-grey roof and its own lot; walls assumed dark painted stucco.' },
  'Steamhouse Lounge': {
    style: 'house', mat: 'siding', wall: '#d8d0bf', trim: '#f1eee6', height: 5.8, floorH: 2.9,
    roof: { type: 'hip', mat: 'shingle', color: '#6d6b66', pitch: 26, overhang: 0.5 },
    features: [{ type: 'colonnade', side: 'S', w: 14, d: 3, h: 3, spacing: 3, square: true }],
    note: 'sat.jpg: converted two-storey house with a grey hipped shingle roof among trees (seafood bar); porch assumed on the street (S) side.',
  },
  'GX Market': { ...SMALL_SHOP, wall: '#d2c8b5', mat: 'block', note: 'sat.jpg: one-storey convenience store with a white roof beside the Exxon canopy.' },
  'Exxon': {
    style: 'canopy', wall: '#f1f1ef', trim: '#d0161f', roof: { type: 'flat', mat: 'membrane', color: '#e9e9e6' },
    features: [{ type: 'ledge', y: 3.8, d: 0.05, th: 0.9, color: '#d0161f' }],
    note: 'sat.jpg: fuel canopy (white, with the chain red fascia band assumed).',
  },
  "Delia's Chicken Sausage Stand": {
    ...SMALL_SHOP, mat: 'block', wall: '#e9e4d8', trim: '#b8322b', height: 4.5,
    features: [{ type: 'awning', side: 'E', w: 10, d: 1.6, y: 2.8, color: '#b8322b' }],
    note: 'sat.jpg: one-storey white-roofed stand at the fork of Howell Mill / Marietta; red trim and awning assumed (brand colours).',
  },
  'Broadband Institute Residential Laboratory': {
    style: 'house', mat: 'siding', wall: '#c9c4b8', trim: '#f1eee6', height: 5.8,
    roof: { type: 'gable', mat: 'shingle', color: '#4f5254', pitch: 35, overhang: 0.4 },
    note: 'sat.jpg: two-storey house under a dark grey gable roof set back from 10th St (the GT Aware Home). Siding colour assumed.',
  },
  'MARTA - Midtown Transit Station Entrance - Northbound': MARTA,
  'MARTA - Midtown Transit Station Entrance - Southbound': MARTA,
  '401': {
    style: 'house', mat: 'siding', wall: '#dcd6ca', trim: '#f1eee6', height: 6,
    roof: { type: 'shed', mat: 'membrane', color: '#9a9b98', pitch: 4, high: 'N' },
    note: 'sat.jpg: narrow two-storey house with a near-flat light roof among cottages. Walls assumed light siding.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
