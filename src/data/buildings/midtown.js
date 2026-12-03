// Authored building looks: the "midtown" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.
//
// Midtown / Downtown Atlanta east and south-east of campus: the skyline seen from Tech (Bank of
// America Plaza's gold-crowned rose granite shaft, the Peachtree condo towers), the Emory Midtown
// hospital campus, the Fox Theatre and Georgian Terrace at Peachtree & Ponce, and the low streets
// round them. Several buildings are mapped as many building:part footprints under one name: a
// name-keyed spec styles all of them, so per-footprint massing goes under '#<id>' keys (which
// replace the name spec for that footprint, hence the `...LOOK` spreads).

// ---------------------------------------------------------------- Bank of America Plaza (1992)
// 55 storeys, 312 m to the spire tip. A square set at 45 degrees with deeply notched corners, clad
// in rose-brown granite; narrow dark windows in tall vertical columns, glazed slots in the corner
// notches. Near the top the shaft steps in, then an open gold-leafed lattice pyramid and an obelisk
// spire. Base: a granite podium with big concentric round-arched entrances.
const BOA = {
  style: 'civic', mat: 'stone', wall: '#8f6556', trim: '#9a6e5e', trimMat: 'stone', base: '#7d5146', baseMat: 'stone', baseH: 2.5,
  frame: '#3a3f46', glass: '#26313c', reflect: 0.7, accent: '#7d5146',
  bay: 1.9, floorH: 4.0, groundH: 9, ground: 'blank', winW: 1.0, winH: 3.3, sill: 0.35, mullX: 1, mullY: 1,
  band: 0, cornice: 0.4, lintel: 0, sillH: 0, parapet: 0.8, lit: 0.35, blinds: 0.15, roofPlant: false,
  roof: { type: 'flat', mat: 'membrane', color: '#8c6a5c' },
};


// ---------------------------------------------------------------- shared looks for the condo towers
// 2000s Midtown condo / apartment tower: blue-green glass in a light frame, slab-edge bands,
// glass-railed balconies.
const GLASS_CONDO = {
  style: 'curtain', mat: 'panel', wall: '#c9ccca', trim: '#d8dad8', trimMat: 'panel', base: '#8e8b85', baseMat: 'stone', baseH: 0.6,
  frame: '#c4c9cc', glass: '#3d6478', reflect: 0.8, accent: '#5b7f90', bay: 1.6, floorH: 3.2, groundH: 5, ground: 'storefront',
  winW: 9, winH: 2.75, sill: 0.15, mullX: 1, mullY: 1, spandrel: 1, band: 0.3, cornice: 0.6, lintel: 0, sillH: 0, parapet: 1.2,
  lit: 0.5, blinds: 0.15, roof: { type: 'flat', mat: 'membrane', color: '#c3c4c2' },
};
// beige precast / cast-stone podiums and parking wrappers of those towers
const PRECAST_PODIUM = {
  style: 'precast', mat: 'concrete', wall: '#cdbfa8', trim: '#ddd2bf', base: '#a99c88', baseH: 0.8, frame: '#3e4348', glass: '#23303a',
  bay: 4.0, floorH: 3.4, groundH: 5, ground: 'storefront', winW: 2.2, winH: 1.8, sill: 0.8, mullX: 2, mullY: 1, band: 0.25, cornice: 0.5,
  roof: { type: 'flat', mat: 'membrane', color: '#b9b6ae' },
};
// open-sided concrete parking deck
const DECK = { style: 'deck', wall: '#c8c1b4', accent: '#bdb6a9' };

// Georgian Terrace (1911) and its 1991 tower: buff brick over a two-storey limestone base,
// paired double-hung windows with cream terracotta trim, heavy cornices.
const TERRACE = {
  style: 'civic', mat: 'brick', wall: '#d2bf9d', trim: '#e9dfca', trimMat: 'stone', base: '#e0d5bf', baseMat: 'stone', baseH: 7.5,
  frame: '#ece8de', glass: '#26313a', reflect: 0.4, bay: 3.0, floorH: 3.4, groundH: 5, ground: 'same',
  winW: 1.15, winH: 1.85, sill: 0.85, mullX: 2, mullY: 2, band: 0, cornice: 1.0, corniceProj: 0.6, lintel: 0.22, sillH: 0.12, parapet: 1.0,
  lit: 0.5, blinds: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#b8b5ae' },
};
// Fox Theatre (1929): Moorish / Egyptian revival in buff brick striped with cream courses,
// few openings (pointed / horseshoe arches), onion-domed minaret, small domes over the Ponce front.
const FOX = {
  style: 'civic', mat: 'brick', wall: '#c4a179', trim: '#e6d3ae', trimMat: 'stone', base: '#b89a74', baseMat: 'stone', baseH: 1.2,
  frame: '#3a2e24', glass: '#2a2522', reflect: 0.3, bay: 7.0, floorH: 6.0, groundH: 5.5, ground: 'same',
  winW: 1.4, winH: 3.2, sill: 1.2, arch: 1, mullX: 2, mullY: 4, band: 0.45, cornice: 0.9, lintel: 0, sillH: 0.1, parapet: 1.4,
  lit: 0.25, blinds: 0, roof: { type: 'flat', mat: 'membrane', color: '#a39d93' },
};
const FOX_STRIPES = (side) => ({ type: 'bands', side, every: 1.1, th: 0.35, d: 0.04, y: 2, color: '#e7d6b4' });

// early-20th-century Midtown apartment houses: red-brown brick, white sash windows, limestone base
const OLD_APTS = {
  style: 'greek', mat: 'brick', wall: '#8a4636', trim: '#e6e1d4', trimMat: 'stone', base: '#cfc6b3', baseMat: 'stone', baseH: 1.2,
  frame: '#f0eee6', bay: 3.0, floorH: 3.4, winW: 1.3, winH: 1.8, sill: 0.85, mullX: 2, mullY: 2, shutters: 0, cornice: 0.6, lintel: 0.2,
  parapet: 0.8, lit: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#a7a39c' },
};
// one- and two-storey shop buildings
const SHOPS = {
  style: 'retail', mat: 'brick', wall: '#93533f', trim: '#e2d9c6', frame: '#2b2e33', groundH: 4.2, floorH: 3.8, ground: 'storefront', cornice: 0.6,
};

export default {
  'Bank of America Plaza': {
    ...BOA,
    height: 236,
    parts: [
      // first set-back stage
      { inset: 2.5, minHeight: 236, height: 247, ...BOA, groundH: 0, ground: 'same', baseH: 0 },
      // second stage, the base of the crown
      { inset: 5.5, minHeight: 247, height: 256, ...BOA, groundH: 0, ground: 'same', baseH: 0, winW: 0.8,
        features: [
          // gold pyramid (an open lattice in reality) and obelisk spire
          { type: 'lattice', at: [958.4, 535.1], w: 26, d: 26, yaw: 45, h: 27, top: 0.1, ribs: 5, rings: 9, th: 0.5, color: '#d9ab45', glow: 0.75 },
          // the dark core seen through the lattice
          { type: 'tower', at: [958.4, 535.1], w: 13, d: 13, yaw: 45, h: 0.4, y: 0, mat: 'plain', wall: '#6d5a3a', winW: 0.01, winH: 0.01, bay: 99,
            roof: { type: 'pyramid', h: 20, color: '#7a6337', mat: 'seam', overhang: 0 } },
          { type: 'box', at: [958.4, 535.1], y: 25, w: 2.6, d: 2.6, h: 3, yaw: 45, color: '#b8963f', mat: 'plain' },
          { type: 'spire', at: [958.4, 535.1], y: 28, w: 2.2, h: 28, yaw: 45, color: '#d8ad4c', mat: 'seam' },
        ] },
    ],
    features: [
      { type: 'portal', side: 'W', t: 0.5, w: 12, h: 16, d: 1.5, open: 7, arch: 1, spring: 10, color: '#8d5c4f', mat: 'stone' },
      { type: 'portal', side: 'N', t: 0.5, w: 12, h: 16, d: 1.5, open: 7, arch: 1, spring: 10, color: '#8d5c4f', mat: 'stone' },
    ],
    note: 'ref: Google SV N/W/S, sat. Rose granite, narrow window columns, notched diamond plan (map outline), arched entrances. Crown: open gold lattice pyramid (lit at night) round a dark core, obelisk spire. Heights guessed from 312 m tip.',
  },
  // ============================================================ ViewPoint (2008, 855 Peachtree)
  // 36-storey slab, long axis E-W: blue-green glass between light grey precast piers, cantilevered
  // glass-railed balconies in a zig-zag down the faces; a 12-storey beige precast podium (parking
  // wrapped in flats) on the N and E, two-storey shops on Peachtree.
  'ViewPoint': {
    ...GLASS_CONDO, glass: '#41708a', wall: '#c6c8c6', accent: '#557c8e', pierEvery: 4, pierW: 0.9, balcony: 1,
    note: 'ref: Google SV S/W (tower faces, podium), sat. Tower faces, balconies and grey piers from SV; N face not seen, assumed the same.',
  },
  '#2146687656': { ...PRECAST_PODIUM, wall: '#cfc3ae', bay: 3.6, note: 'ViewPoint podium: beige precast, punched windows (SV S).' },
  '#3544145924': { ...PRECAST_PODIUM, style: 'retail', mat: 'brick', wall: '#8b4f3e', ground: 'storefront', groundH: 4.5, floorH: 3.5 },
  '#3544145932': { ...PRECAST_PODIUM, style: 'retail', mat: 'brick', wall: '#8b4f3e', ground: 'storefront', groundH: 4.5, floorH: 3.5 },

  // ============================================================ Spire (2005, 860 Peachtree)
  // 28-storey condo slab, long axis E-W: white precast frame, pale blue glass, balconies along the S
  // face, a full-height glass wedge on the E (Peachtree) end that rises above the roof to a crown and
  // a tall mast. Sits on an 8-storey beige precast parking podium with a pool deck at its W end.
  'Spire': {
    ...PRECAST_PODIUM, style: 'deck', wall: '#d5cdbd', accent: '#cbc2b2', glassType: 2, bay: 7.5, floorH: 3.2, ground: 'storefront', groundH: 5,
    winW: 99, winH: 1.6, sill: 1.0, pierEvery: 1, pierW: 0.7, parapet: 1.1,
    note: 'ref: Google SV S/N, sat. Podium: beige precast parking with retail at the base (SV N/S).',
  },
  '#2147367336': {
    ...GLASS_CONDO, wall: '#e3e3df', trim: '#ededea', frame: '#e6e7e4', glass: '#5d93b0', accent: '#7aa6bd', pierEvery: 2, pierW: 0.5,
    balcony: 1, height: 97, roofPlant: true,
    sides: { E: { balcony: 0, winW: 9, winH: 9, sill: 0, spandrel: 2, pierEvery: 0 } },
    parts: [
      { box: { at: [1099, -273], w: 17, d: 21, yaw: 0 }, minHeight: 97, height: 104, ...GLASS_CONDO, wall: '#e3e3df', glass: '#5d93b0',
        winW: 9, winH: 9, sill: 0, spandrel: 2, balcony: 0, roofPlant: false,
        roof: { type: 'shed', high: 'E', rise: 7, mat: 'seam', color: '#dfe1e0' },
        features: [{ type: 'spire', at: [1105, -272], y: 6, w: 1.0, h: 20, color: '#e9eae8', mat: 'plain' }] },
    ],
    note: 'Spire tower: white frame, light blue glass, balconies (SV S). E glass wedge crown and mast approximated by a raised shed-roofed box and a slim spire.',
  },

  // ============================================================ Winship Cancer Institute at Emory Midtown (2023)
  // 17-storey tower clad in blue glass behind close-set white vertical fins (E face) and bands of
  // timber-coloured horizontal louvres (N); a long podium of alternating white and dark-glass
  // vertical stripes over a glazed ground floor; a deep cantilevered porte-cochere with an oval
  // oculus on Linden Avenue.
  'Winship Cancer Institute at Emory Midtown': {
    style: 'curtain', mat: 'panel', wall: '#e4e6e6', trim: '#e9ebea', trimMat: 'panel', base: '#40484e', baseH: 0.3, frame: '#d9dcdc',
    glass: '#28394a', reflect: 0.75, accent: '#2d3c4a', bay: 1.5, floorH: 4.5, groundH: 6, ground: 'storefront',
    winW: 0.75, winH: 4.5, sill: 0, mullX: 1, mullY: 1, spandrel: 0, cornice: 0.5, parapet: 1.0, lit: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#c7c9c8' },
    note: 'ref: Google SV N/E/S. Podium: alternating white panels and dark glass stripes over a glass base (SV N).',
  },
  '#5353386296': {
    style: 'curtain', mat: 'panel', wall: '#dfe4e7', trim: '#e2e6e8', glass: '#3f6f9c', reflect: 0.85, frame: '#e7eaec', accent: '#3a5f85',
    bay: 1.4, floorH: 4.3, groundH: 6, ground: 'storefront', winW: 9, winH: 9, sill: 0, spandrel: 2, mullX: 1, mullY: 1, cornice: 0.8, parapet: 1.5,
    features: [
      { type: 'fins', side: 'E', y: 10, spacing: 1.2, d: 0.5, th: 0.12, color: '#e8ecee' },
      { type: 'fins', side: 'W', y: 10, spacing: 1.2, d: 0.5, th: 0.12, color: '#e8ecee' },
      { type: 'ledge', side: 'N', y: 14, every: 4.3, d: 1.0, th: 0.35, color: '#b48a5e' },
      { type: 'ledge', side: 'S', y: 14, every: 4.3, d: 1.0, th: 0.35, color: '#b48a5e' },
    ],
    note: 'Winship tower: blue glass behind white fins (E, SV E), timber-tone louvre bands (N, SV N). W/S faces assumed similar.',
  },
  // ============================================================ Metropolis (2008, 935-945 Peachtree)
  // Twin 18-storey condo towers of green-blue glass with stacked balconies, on a board-formed
  // concrete parking podium with roll-up service doors on Juniper; pool deck between the towers.
  'Metropolis Condominium': {
    ...GLASS_CONDO, glass: '#3f7480', accent: '#4f8590', wall: '#bfc3c1', pierEvery: 5, pierW: 0.6, balcony: 1,
    note: 'ref: Google SV N/E/S/W, sat. Glass towers with balconies over a grey concrete podium (SV W).',
  },
  '#3544145896': { ...PRECAST_PODIUM, wall: '#a9a8a3', trim: '#b4b3ae', base: '#8f8e89', ground: 'storefront', bay: 6, winW: 3.2, winH: 1.4, sill: 1.0, band: 0, note: 'Metropolis podium: board-formed concrete with recessed openings (SV W).' },
  '#3185429624': { ...PRECAST_PODIUM, wall: '#a9a8a3', trim: '#b4b3ae', bay: 6, winW: 3.2, winH: 1.4, sill: 1.0, band: 0 },
  '#3544145908': { ...PRECAST_PODIUM, wall: '#a9a8a3', trim: '#b4b3ae', bay: 6, winW: 3.2, winH: 1.4, sill: 1.0, band: 0 },
  '#3544145960': { ...PRECAST_PODIUM, wall: '#a9a8a3', trim: '#b4b3ae', bay: 6, winW: 3.2, winH: 1.4, sill: 1.0, band: 0 },

  // ============================================================ 999 Peachtree (1987)
  // 28-storey postmodern office tower in cream / buff granite: a grid of punched windows, piers
  // carried up as vertical stripes, chamfered set-back corners, the top storeys stepping in round a
  // taller centre. Granite-faced base with a deep loggia and a beige precast deck behind.
  '999 Peachtree': {
    style: 'civic', mat: 'stone', wall: '#d8ccb6', trim: '#e2d8c5', base: '#bfb29a', baseH: 3, frame: '#2f3a44', glass: '#2a3f52', reflect: 0.65,
    bay: 2.2, floorH: 3.9, groundH: 6, ground: 'arcade', winW: 1.35, winH: 2.4, sill: 0.7, mullX: 2, mullY: 1, band: 0.12, cornice: 0.8, lintel: 0,
    pierEvery: 2, pierW: 0.55, accent: '#cfc2aa', parapet: 1.2, roof: { type: 'flat', mat: 'gravel', color: '#b4ad9f' },
    note: 'ref: Google SV N/E/S/W, sat. Cream granite, punched grid, set-back stepped crown (map parts).',
  },

  // ============================================================ 903 Peachtree (2008)
  // 31-storey condo tower: big grey concrete panels with exposed ties framing ribbons of blue glass,
  // glass-railed balconies at the corners; brick-and-concrete podium with restaurants on Peachtree.
  '903 Peachtree': {
    ...GLASS_CONDO, mat: 'concrete', wall: '#a7a9a8', trim: '#b6b8b6', trimMat: 'concrete', glass: '#3f6f8c', accent: '#9ea19f',
    bay: 1.6, winW: 9, winH: 2.2, sill: 0.6, pierEvery: 6, pierW: 2.2, balcony: 0,
    note: 'ref: Google SV (E, Peachtree base) and sat. Concrete panels with blue glass ribbons; sides other than E assumed the same.',
  },
  '#5137951756': { ...PRECAST_PODIUM, mat: 'concrete', wall: '#a9aaa7', ground: 'storefront', bay: 5, note: '903 Peachtree podium/deck.' },

  // ============================================================ Crest on Peachtree (1960s office tower, 2020s apartments)
  // Plain white precast slab with continuous ribbon windows and white spandrels, re-clad; a white
  // two-storey retail podium on Peachtree with big black-framed shop windows.
  'Crest On Peachtree': {
    style: 'precast', mat: 'concrete', wall: '#e2e0da', trim: '#e9e7e2', base: '#cfcdc7', baseH: 0.5, frame: '#5a6168', glass: '#3c5560', reflect: 0.6,
    bay: 3.0, floorH: 3.4, groundH: 5, ground: 'storefront', winW: 9, winH: 1.45, sill: 0.95, mullX: 2, mullY: 1, band: 0, cornice: 0.5, parapet: 1.0,
    roof: { type: 'flat', mat: 'membrane', color: '#c7c3ba' },
    note: 'ref: Google SV N/E/S, sat. White precast with ribbon windows (SV N).',
  },
  // ============================================================ The Georgian Terrace Hotel (1911 + 1991 tower)
  // The 10-storey 1911 hotel at Peachtree & Ponce: buff brick over a limestone base, a giant
  // two-storey Corinthian colonnade along the Ponce (S) front, rounded corner. Behind it the 1991
  // 19-storey residential tower in the same buff with a round corner turret under a cone.
  'The Georgian Terrace Hotel': { ...TERRACE, note: 'ref: Google SV (Peachtree/Ponce fronts, colonnade), sat. Buff brick + limestone base.' },
  '#3544164248': {
    ...TERRACE,
    features: [
      { type: 'colonnade', side: 'S', t: 0.5, w: 34, d: 3.2, h: 8.5, spacing: 3.4, color: '#ece4d2' },
      { type: 'steps', side: 'S', t: 0.5, w: 10, n: 3 },
    ],
    note: '1911 hotel: colonnade along Ponce (SV); round Peachtree corner comes from the map outline.',
  },
  '#3544164240': { ...TERRACE, wall: '#d8c7a7', baseH: 4, note: '1991 tower, same buff (SV from Peachtree).' },
  '#5367792688': { ...TERRACE, wall: '#d8c7a7', baseH: 0, roof: { type: 'pyramid', pitch: 50, mat: 'seam', color: '#8f8f86' } },
  '#5367792692': { ...TERRACE, wall: '#d8c7a7', baseH: 0, roof: { type: 'pyramid', pitch: 50, mat: 'seam', color: '#8f8f86' } },

  // ============================================================ Hotel Indigo (1920s Carlton / Cox-Carlton hotel)
  // 12-storey red-brown brick hotel with a two-storey limestone base, plain punched windows, black
  // awning over the Peachtree door.
  'Hotel Indigo': {
    ...TERRACE, wall: '#87503d', trim: '#ddd2bd', base: '#ddd4c2', baseH: 7, winW: 1.0, bay: 2.8,
    features: [{ type: 'awning', side: 'W', t: 0.6, w: 8, d: 2.5, y: 3.2, drop: 0.5, color: '#1f2226' }],
    note: 'ref: Google SV (Georgian Terrace sheet shows its Peachtree front): red brick, limestone base, black awning.',
  },

  // ============================================================ Fox Theatre (1929)
  'Fox Theatre': {
    ...FOX,
    features: [FOX_STRIPES('S'), FOX_STRIPES('E'), FOX_STRIPES('W')],
    note: 'ref: own knowledge of the building + map parts (onion minaret, three domes on the Ponce front). Street captures were not available when authored.',
  },
  '#5367792712': { ...FOX, roof: { type: 'dome', rise: 3, mat: 'tile', color: '#b98c4a' },
    features: [{ type: 'spire', y: 2.5, w: 0.8, h: 3.5, round: true, color: '#c99b52' }], note: 'Fox minaret, onion dome approximated by a dome + finial.' },
  '#5367792716': { ...FOX, roof: { type: 'dome', rise: 3, mat: 'tile', color: '#b78a4c' } },
  '#5367792720': { ...FOX, roof: { type: 'dome', rise: 3, mat: 'tile', color: '#b78a4c' } },
  '#5367792724': { ...FOX, roof: { type: 'dome', rise: 4.5, mat: 'tile', color: '#b78a4c' } },
  '#5367792744': {
    ...FOX, groundH: 8, floorH: 8,
    features: [
      { type: 'canopy', side: 'E', t: 0.5, w: 16, d: 4, y: 4.2, th: 0.9, color: '#d8cba8' },
      { type: 'portal', side: 'E', t: 0.5, w: 12, h: 8, d: 0.8, open: 6, arch: 1, spring: 4.5, color: '#d9c39a', mat: 'stone' },
    ],
    note: 'Fox Peachtree entrance: arched portal under the marquee.',
  },
  '#5367792740': {
    ...FOX, winW: 0.01, winH: 0.01, bay: 99,
    features: [
      { type: 'panel', side: 'E', t: 0.5, w: 2.6, y: 9, h: 13, d: 0.6, color: '#b62b2b', frame: '#e9e1c8' },
      { type: 'sign', side: 'E', t: 0.5, text: 'FOX', vertical: true, y: 10.1, size: 3.0, d: 0.62, color: '#ffe9a8', glow: 0.9 },
    ],
    note: 'the tall vertical FOX sign on Peachtree: a red blade with lit letters.',
  },

  // ============================================================ Midtown Center (1970s office)
  'Midtown Center': {
    style: 'precast', mat: 'concrete', wall: '#c9c8c3', trim: '#d4d3ce', base: '#9e9c96', baseH: 1, frame: '#55606a', glass: '#33475a', reflect: 0.7,
    bay: 3.0, floorH: 3.9, groundH: 6, ground: 'arcade', winW: 2.2, winH: 2.6, sill: 0.6, mullX: 2, mullY: 1, band: 0.3, cornice: 0.7,
    pierEvery: 1, pierW: 0.6, accent: '#c3c2bd', parapet: 1.2,
    note: 'ref: Google SV (light grey precast grid with recessed glass), sat. Unverified sides assumed the same.',
  },

  // ============================================================ 505 Courtland (2000s apartments)
  '505 Courtland': {
    ...GLASS_CONDO, mat: 'stucco', wall: '#d9c79c', trim: '#ece2c8', trimMat: 'plain', glass: '#2a3640', frame: '#3b3f44', accent: '#c58a3a',
    bay: 3.4, winW: 1.9, winH: 1.9, sill: 0.7, mullX: 2, spandrel: 0, balcony: 1, band: 0.15, pierEvery: 0, blinds: 0.4,
    note: 'ref: Google SV (cream and mustard panel tower, dark balconies; mural podium), sat.',
  },

  // ============================================================ Rambler (2020 student apartments)
  'Rambler Atlanta': {
    ...GLASS_CONDO, mat: 'panel', wall: '#3b3f44', trim: '#e6e6e2', glass: '#24303a', frame: '#2b2f33', accent: '#e9e9e5',
    bay: 3.2, winW: 2.2, winH: 2.3, sill: 0.4, mullX: 2, spandrel: 0, balcony: 1, pierEvery: 3, pierW: 1.6, band: 0, blinds: 0.4,
    note: 'ref: Google SV: charcoal and white panel slab with stacked black balconies, glass base.',
  },

  // ============================================================ 131 Ponce (2010s apartments)
  '131 Ponce Apartments': {
    style: 'apartments', mat: 'brick', wall: '#8a4a3b', trim: '#e3e1dc', base: '#5d5f61', baseMat: 'block', frame: '#2c3034', glass: '#222b33',
    bay: 3.4, floorH: 3.2, winW: 1.8, winH: 1.8, sill: 0.6, balcony: 1, cornice: 0.5, parapet: 1.0,
    walls: [
      { at: [1283, 374], mat: 'panel', wall: '#4a4e53' },
      { at: [1341, 424], mat: 'panel', wall: '#dfe0dd' },
    ],
    note: 'ref: Google SV N/E: red brick blocks with charcoal and white panel bays and balconies; sat (U-plan round courtyards).',
  },
  // ============================================================ the long tail: old apartments, shops, houses
  'Manor Building': { ...OLD_APTS, wall: '#8c4535', note: 'ref: Google SV: 1920s red-brick apartments, white sashes, U-shaped court, limestone entrance.' },
  'Palmer House': {
    ...OLD_APTS, wall: '#7f3f30', bay: 3.4, winW: 1.8, mullX: 4, roof: { type: 'hip', mat: 'tile', color: '#7e4b3a', pitch: 22, overhang: 0.6 }, parapet: 0,
    note: 'ref: Google SV: 1910s red-brick apartment block, wide multi-pane windows, limestone base, low red tile roof.',
  },
  'Phelan House Apartments': {
    ...OLD_APTS, wall: '#8a4434', bay: 3.6, winW: 2.2, mullX: 4, mullY: 3, roof: { type: 'gable', mat: 'tile', color: '#7e4b3a', pitch: 35 }, parapet: 0,
    note: 'ref: Google SV: red brick with big steel multi-pane windows, front gables, tile roof.',
  },
  'Margaret Mitchell House': {
    ...OLD_APTS, style: 'house', mat: 'brick', wall: '#94402f', trim: '#efe9dc', baseH: 0.8, floorH: 3.6, winW: 1.0, winH: 1.9,
    roof: { type: 'hip', mat: 'shingle', color: '#4d4a48', pitch: 32, overhang: 0.5 }, parapet: 0,
    note: 'ref: Google SV: red brick Tudor-revival house (1899, apartments "The Dump"), dark shingle roof; front porch not modelled.',
  },
  'Rufus M. Rose House': {
    ...OLD_APTS, style: 'house', mat: 'brick', wall: '#8e3b2c', trim: '#eae2d0', floorH: 3.8, winW: 1.0, winH: 2.1, arch: 0.3,
    roof: { type: 'gable', mat: 'slate', color: '#4b4b4d', pitch: 45, overhang: 0.4 }, parapet: 0,
    note: 'ref: Google SV: 1901 red brick Queen Anne house with steep gables (now derelict, painted with graffiti at the base).',
  },
  'Community Friendship Incorporated': {
    ...OLD_APTS, mat: 'stucco', wall: '#b9b6ad', trim: '#d2cfc6', base: '#a29f96', baseH: 1.0, frame: '#ece9e0',
    features: [{ type: 'portal', side: 'W', t: 0.5, w: 3.6, h: 4.2, d: 0.4, open: 2.2, arch: 1, spring: 2.6, color: '#c4c0b5' }],
    note: 'ref: Google SV: 1920s grey cast-stone / stucco three-storey with a round-arched door.',
  },
  'Ascensa Health at St. Jude\'s Recovery Center - Men\'s Residential Treatment': {
    ...OLD_APTS, mat: 'stucco', wall: '#d8cdb3', trim: '#eee8da', base: '#8d877c', frame: '#2d3036', winW: 1.6,
    features: [{ type: 'awning', side: 'W', t: 0.5, w: 3, d: 1.4, y: 2.8, drop: 0.6, color: '#20328a' }],
    note: 'ref: Google SV: cream stucco three-storey with balconies and a blue awning over the door.',
  },
  '691 Juniper': {
    ...OLD_APTS, wall: '#c9ad7c', trim: '#ece3cc', base: '#8f8574', frame: '#f0ede5', winW: 1.2,
    roof: { type: 'hip', mat: 'seam', color: '#3e4246', pitch: 18, overhang: 1.2 }, parapet: 0,
    note: 'ref: Google SV: buff brick walk-up apartments with wide-eaved dark metal hip roofs.',
  },
  'Seventh Midtown': {
    ...GLASS_CONDO, mat: 'brick', wall: '#8b4f3e', glass: '#2e4652', winW: 2.6, bay: 3.2, mullX: 2, spandrel: 0, balcony: 0, pierEvery: 0, ground: 'storefront',
    note: 'ref: Google SV: low brick and glass mixed-use block with shopfronts on 7th St.',
  },
  '33 Ponce Loft Condominiums': {
    ...GLASS_CONDO, mat: 'stucco', wall: '#e9e8e3', trim: '#f2f1ee', glass: '#2f3e47', frame: '#30353a', bay: 3.4, winW: 2.6, mullX: 2, spandrel: 0,
    balcony: 1, ground: 'same', groundH: 0, note: 'ref: Google SV: white modern lofts with deep glass balconies.',
  },
  'Shakespeare Tavern': {
    ...SHOPS, mat: 'brick', wall: '#d6d2c7', ground: 'blank', winW: 0.01, winH: 0.01, bay: 99,
    sides: { E: { mat: 'stucco', wall: '#e6dcc4', accent: '#3e2a1e', pierEvery: 1, pierW: 0.35, bay: 1.4, winW: 0.9, winH: 1.4, sill: 1.0, mullX: 2, mullY: 3, ground: 'same', band: 0.3 } },
    note: 'ref: Google SV: Tudor half-timbered front on Peachtree (approximated by dark piers on cream stucco); long side walls painted with large murals (plain here).',
  },
  'Atlanta Shakespeare Academy': {
    ...SHOPS, mat: 'brick', wall: '#c7c9c8', trim: '#e9e9e6', groundH: 3.8, floorH: 3.3, winW: 1.3, bay: 3.2,
    note: 'ref: Google SV: 1920s white / grey glazed-brick three-storey shop building with paired windows.',
  },
  'Charity Hamidullah & Nicole King Ahn - Artists In Residence': {
    ...SHOPS, mat: 'brick', wall: '#ecebe7', trim: '#f4f3f0', note: 'ref: Google SV: small white painted-brick shop between mural walls.',
  },
  'Peasant Building': {
    ...SHOPS, wall: '#c7a77e', trim: '#ebe1cc', groundH: 4.5, floorH: 4.2, winW: 2.4, winH: 2.2, mullX: 3,
    features: [{ type: 'awning', side: 'N', t: 0.5, w: 20, d: 1.4, y: 3.6, drop: 0.5, color: '#262a2e' }],
    note: 'ref: Google SV: 1920s buff brick and cream terracotta two-storey with a big arched centre window; awnings over the shops.',
  },
  'Commercial Row': {
    ...SHOPS, wall: '#8e4c39', trim: '#ece2cc', groundH: 4.6, winW: 1.6,
    features: [{ type: 'awning', side: 'E', t: 0.5, w: 24, d: 1.6, y: 3.0, drop: 0.6, color: '#1d6b5c' }],
    note: 'ref: Google SV: 1920s one-storey red brick shop row on Peachtree with cream cornice, clerestory windows and green awnings.',
  },
  'Caduceus USA': {
    ...SHOPS, wall: '#8a4b3a', features: [{ type: 'awning', side: 'W', t: 0.5, w: 8, d: 1.2, y: 2.8, drop: 0.5, color: '#2d5a46' }],
    note: 'ref: Google SV: one-storey brick shop with a green awning.',
  },
  'Set The Stage': {
    ...SHOPS, mat: 'stucco', wall: '#efeeea', trim: '#f4f3ef', ground: 'blank', winW: 0.01, winH: 0.01, bay: 99, parapet: 1.2,
    features: [{ type: 'entrance', side: 'S', t: 0.3, w: 2.2, h: 2.6 }],
    note: 'ref: Google SV: plain white stucco one-storey studio with dark doors.',
  },
  'The Marquee Club': { ...FOX, note: 'Fox Theatre annex on Peachtree: same striped buff brick (SV of the Fox E front).', features: [FOX_STRIPES('E')] },
  'Station Eleven': {
    ...OLD_APTS, mat: 'stucco', wall: '#eeece6', trim: '#f6f5f1', base: '#d0cdc4', frame: '#33363a', floorH: 4.0, winW: 1.6, winH: 2.2, arch: 0,
    features: [{ type: 'portal', side: 'W', t: 0.5, w: 4.2, h: 4.4, d: 0.3, open: 3.2, arch: 1, spring: 2.6, color: '#f2f0ea', door: false }],
    note: 'ref: Google SV: 1907 former fire station 11, white-painted two-storey with an arched engine door (now a restaurant).',
  },
  'Midtown Village Atlanta': {
    ...OLD_APTS, mat: 'brick', wall: '#8f4b3b', frame: '#ece8de', roof: { type: 'hip', mat: 'shingle', color: '#5a5652', pitch: 22, overhang: 0.5 }, parapet: 0,
    note: 'map says hotel with hipped roof; refs not captured, assumed brick motel-style block.',
  },
  'Linden Medical Center Rooftop Parking': {
    ...SHOPS, mat: 'stucco', wall: '#eceae4', trim: '#f2f0ea', ground: 'same', groundH: 0, winW: 0.9, winH: 1.8, arch: 1, bay: 3.4,
    roof: { type: 'flat', mat: 'concrete', color: '#8c8d8e', deck: true },
    note: 'ref: Google SV: white one-storey with small arched windows, parking on the roof.',
  },
  'Wells Fargo ATM': {
    style: 'canopy', wall: '#c8b8a0', trim: '#b09a7e', roof: { type: 'flat', mat: 'membrane', color: '#bfb3a2' }, cornice: 0.8,
    note: 'ref: Google SV: beige drive-up ATM canopy on square piers.',
  },

  // ---- parking decks
  'Crest On Peachtree Building Parking': { ...DECK, wall: '#d5d3ce', note: 'ref: Google SV: white concrete open deck.' },
  'Cornerstone Village Parking': { ...DECK, note: 'ref: sat + SV of the street; plain concrete deck.' },
  'Circa 730 Building Parking': {
    ...DECK, wall: '#3a3d41', accent: '#34373b', glassType: 2, mat: 'panel', winH: 2.0,
    note: 'ref: Google SV: deck screened in dark grey perforated metal panels.',
  },
  'Ponce Condominium Parking': {
    ...DECK, wall: '#d4d1c9', base: '#9b8c74', baseMat: 'rubble', baseH: 3,
    note: 'ref: Google SV: white deck over a rubble-stone base.',
  },
  'Emory Proton Therapy Center Parking': { ...DECK, wall: '#cfccc5', note: 'ref: one SV frame; plain deck assumed.' },
  // ============================================================ mid-rise and second-rank towers
  'Trace Midtown': {
    ...GLASS_CONDO, mat: 'stucco', wall: '#d8cdb8', trim: '#ece6da', trimMat: 'plain', glass: '#2b3740', frame: '#e8e6e0', accent: '#c9bba2',
    bay: 3.4, winW: 1.8, winH: 2.0, sill: 0.6, mullX: 2, spandrel: 0, balcony: 1, band: 0.15, pierEvery: 0, blinds: 0.4, cornice: 0.9,
    note: 'ref: Google SV N/E/S, sat. Cream stucco apartments with balconies and a white concrete deck inside the block.',
  },
  'Hanover Midtown': {
    ...GLASS_CONDO, mat: 'panel', wall: '#4c5257', trim: '#d9d0bd', glass: '#33495a', accent: '#d6ccb7', base: '#d6ccb7', baseMat: 'stone', baseH: 5,
    bay: 1.6, winW: 9, winH: 2.4, sill: 0.4, pierEvery: 3, pierW: 1.2, balcony: 0, blinds: 0.25,
    note: 'ref: Google SV, sat: wavy-plan block, buff stone base storeys, dark grey metal panel and glass above.',
  },
  'Emory Midtown Medical Office Tower': {
    style: 'precast', mat: 'concrete', wall: '#e4ded0', trim: '#ece7dc', base: '#cfc8b8', baseH: 1.0, frame: '#6c757c', glass: '#40566a', reflect: 0.6,
    bay: 1.8, floorH: 3.7, groundH: 5.5, ground: 'storefront', winW: 9, winH: 2.0, sill: 0.8, mullX: 1, mullY: 1, spandrel: 0, cornice: 0.8, parapet: 1.5,
    note: 'ref: Google SV (550 Peachtree): cream precast tower with continuous window bands.',
  },
  'Emory University Hospital Midtown': {
    style: 'precast', mat: 'concrete', wall: '#ddd5c4', trim: '#e7e1d4', base: '#c5bca9', baseH: 1.0, frame: '#58616a', glass: '#2c3c4a', reflect: 0.55,
    bay: 3.2, floorH: 3.9, groundH: 5, winW: 2.0, winH: 1.8, sill: 0.9, mullX: 2, mullY: 1, band: 0.25, cornice: 0.8, parapet: 1.2,
    note: 'ref: Google SV N/E/S/W, sat. Cream precast / cast-stone hospital blocks with punched windows, ribbon-glazed tower.',
  },
  '#5825483228': {
    style: 'precast', mat: 'concrete', wall: '#e6e3da', trim: '#eceae3', frame: '#6c757c', glass: '#486478', reflect: 0.65,
    bay: 1.6, floorH: 3.6, winW: 9, winH: 2.1, sill: 0.7, mullX: 1, spandrel: 0, cornice: 0.8, parapet: 1.5,
    note: 'Emory Midtown 19-storey tower: white with continuous glass bands (SV W).',
  },
  '715 Peachtree': {
    style: 'brutalist', mat: 'concrete', wall: '#e9e6df', trim: '#efede8', accent: '#e6e3dc', frame: '#3c434a', glass: '#2c3a45',
    bay: 2.6, floorH: 3.7, groundH: 6, ground: 'arcade', winW: 9, winH: 2.4, sill: 0.6, pierEvery: 1, pierW: 0.55, cornice: 1.0, parapet: 1.0,
    features: [{ type: 'panel', side: 'W', t: 0.3, w: 14, y: 0, h: 5.5, d: 0.3, color: '#9a4a2a' }],
    note: 'ref: Google SV: 1960s white concrete grid of deep fins and floor edges; rust-brown panels at the base.',
  },
  'The Reynolds': {
    ...GLASS_CONDO, mat: 'stucco', wall: '#cdb79a', trim: '#e7dcc8', trimMat: 'plain', glass: '#2b3740', frame: '#e8e2d4', accent: '#a98c6c',
    bay: 3.4, winW: 2.0, winH: 2.1, sill: 0.5, mullX: 2, spandrel: 0, balcony: 1, pierEvery: 0, band: 0.2, cornice: 1.0, blinds: 0.4,
    roofScreen: { setback: 3, h: 3, color: '#a98c6c' },
    note: 'ref: Google SV: tan stucco condo tower, darker tan top storeys, cream two-storey base.',
  },
  'Windsor Over Peachtree': {
    ...GLASS_CONDO, mat: 'brick', wall: '#9b6e52', trim: '#d8cdb8', trimMat: 'concrete', glass: '#28333c', frame: '#2d3135', accent: '#d8cdb8',
    bay: 3.2, winW: 2.2, winH: 2.1, sill: 0.5, mullX: 2, spandrel: 0, balcony: 1, band: 0.35, pierEvery: 0, ground: 'arcade', groundH: 6, blinds: 0.4,
    note: 'ref: Google SV: 1970s brown brick slab with continuous concrete balcony bands, on pilotis over shops.',
  },
  'Peachtree Lofts': {
    style: 'precast', mat: 'concrete', wall: '#d9ccb2', trim: '#e4d9c4', base: '#8c3a2e', baseMat: 'panel', baseH: 0.4, frame: '#2b3138', glass: '#26323c',
    bay: 2.0, floorH: 3.4, groundH: 4.8, ground: 'storefront', winW: 9, winH: 1.5, sill: 0.9, mullX: 1, cornice: 0.6, parapet: 1.0,
    note: 'ref: Google SV: 1960s beige precast office block (now lofts) with continuous dark ribbon windows; shops at the base.',
  },
  'SkyHouse South': {
    ...GLASS_CONDO, wall: '#e2e2de', glass: '#4f7c94', pierEvery: 4, pierW: 0.6, balcony: 1,
    note: 'ref: Google SV: 23-storey glass tower in a white frame, stacked balconies; base podium with retail.',
  },
  // ============================================================ Emory Midtown campus, other blocks
  'Davis-Fischer Building': {
    ...OLD_APTS, style: 'civic', wall: '#8e4a38', trim: '#ece6d8', base: '#d9d1c0', baseH: 3, floorH: 3.8, winW: 1.3, winH: 2.0, cornice: 1.0, corniceProj: 0.5,
    note: 'ref: Google SV: Crawford Long 1908-1920s red brick with white trim and limestone base; glass skybridges not modelled.',
  },
  '#5825483296': {
    ...OLD_APTS, style: 'civic', wall: '#8e4a38', trim: '#ece6d8', base: '#d9d1c0', baseH: 3, floorH: 3.8, winW: 1.3, winH: 2.0, cornice: 1.0, corniceProj: 0.5,
    features: [
      { type: 'colonnade', side: 'S', t: 0.55, w: 18, d: 3.5, h: 7.5, spacing: 3.6, color: '#f1ede4' },
      { type: 'steps', side: 'S', t: 0.55, w: 8, n: 5 },
    ],
    note: 'Crawford Long Memorial Hospital front: two-storey white colonnade with balcony (SV N side of Linden). Side assumed S of footprint.',
  },
  'Peachtree Building': {
    style: 'precast', mat: 'concrete', wall: '#d8d2c4', trim: '#e2ddd1', base: '#bbb3a2', frame: '#58616a', glass: '#2e3e4c',
    bay: 1.8, floorH: 3.8, winW: 0.9, winH: 2.6, sill: 0.6, pierEvery: 1, pierW: 0.4, cornice: 0.8, parapet: 1.2,
    note: 'ref: SV of Davis-Fischer sheet (left): beige precast with narrow vertical slot windows. Low confidence.',
  },
  'W. W. Orr Building': {
    style: 'civic', mat: 'brick', wall: '#b9a58a', trim: '#e0d6c3', base: '#d3c9b6', baseH: 2.5, frame: '#3a3d40', bay: 3.0, floorH: 3.6, winW: 1.3, winH: 1.9,
    note: '1930 Medical Arts-era office block (Orr Building, now Emory). Not captured: buff brick with stone base assumed from period photos I know of. Low confidence.',
  },
  'Emory Proton Therapy Center': {
    style: 'metal', mat: 'panel', wall: '#dcdcd8', trim: '#c9cac6', base: '#7c7f80', baseH: 1.2, glass: '#2c3c48', bay: 4.5, floorH: 4.5,
    winW: 9, winH: 2.0, sill: 1.0, mullX: 3,
    note: 'ref: SV from Davis-Fischer/Courtyard sheets only: light grey metal-panel block with glass bands. Low confidence.',
  },
  'Premier Academy - Renaissance Child Development Center': {
    ...SHOPS, mat: 'stucco', wall: '#e4dccb', trim: '#f0ebe0', ground: 'same', groundH: 0, winW: 1.8,
    note: 'ref: Google SV: low cream stucco building behind a brick-pier fence with blue mesh.',
  },
  'Sonder Midtown South': {
    ...GLASS_CONDO, mat: 'stucco', wall: '#e7e5df', glass: '#2a3640', frame: '#2c3034', accent: '#d39a3a', bay: 3.4, winW: 1.9, winH: 2.0, sill: 0.6, mullX: 2,
    spandrel: 0, balcony: 1, pierEvery: 0, blinds: 0.4,
    walls: [{ at: [1244, 714], mat: 'brick', wall: '#3e3f42' }],
    note: 'ref: Courtyard/Sonder SV (Premier Academy sheet): white and orange stucco with balconies, dark brick base. Medium confidence.',
  },
  'The Byron on Peachtree': {
    ...GLASS_CONDO, mat: 'panel', wall: '#bcc0c1', glass: '#2c3a44', frame: '#e7e7e3', accent: '#d7c53a', bay: 3.2, winW: 2.0, winH: 2.0, sill: 0.5, mullX: 2,
    spandrel: 0, balcony: 1, pierEvery: 0, ground: 'storefront', blinds: 0.4,
    note: 'ref: Google SV: grey panel mid-rise with white-framed windows, yellow-green accent panels and balconies.',
  },
  'Windsor Resident/Customer Parking': { ...DECK, wall: '#d9d5cc', base: '#8a7966', baseMat: 'rubble', baseH: 2.5, note: 'ref: Google SV: white deck over a stone base.' },
  'Marq on Ponce Resident Parking': {
    ...DECK, wall: '#d9d9d6', base: '#4b4a4a', baseMat: 'brick', baseH: 4, note: 'ref: Google SV: white deck with dark brick ground storey.',
  },
  'Marq on Ponce': {
    ...OLD_APTS, style: 'apartments', mat: 'stucco', wall: '#e8e6e0', base: '#9b6a50', baseMat: 'brick', baseH: 3.5, frame: '#2e3236', winW: 1.4, balcony: 1, bay: 3.4,
    note: 'ref: Marq parking SV: white stucco apartments with Juliet balconies, tan brick ground floor.',
  },
  'Midtown Transit Station': {
    style: 'brutalist', wall: '#bdb5a6', winW: 0.01, winH: 0.01, bay: 99, parapet: 0.6, cornice: 1.2,
    features: [{ type: 'trellis', on: 'ground', at: [932, -577], w: 30, d: 10, y: 6, posts: true, color: '#b9b1a2' }],
    note: 'ref: Google SV: MARTA headhouse, low concrete box under a deep concrete-slat canopy. Trellis placed on the N entrance (approx.).',
  },
  'North Avenue Presbyterian Church Parking': { ...DECK, note: 'ref: Google SV: one-level deck behind the church (low).' },
  'Cornerstone Village Resident Parking': { ...DECK, note: 'ref: Google SV: plain concrete deck.' },

  // ============================================================ churches
  // North Avenue Presbyterian (1900): rock-faced grey granite Gothic revival, rose window,
  // square corner tower with a pinnacled top at Peachtree & North Ave.
  'North Avenue Presbyterian Church': {
    style: 'church', mat: 'rubble', wall: '#8f8a82', trim: '#b4aea2', base: '#7b766e', frame: '#3a3027', glass: '#3b3446',
    roof: { type: 'gable', mat: 'slate', color: '#4e4f53', pitch: 45 },
    note: 'ref: Google SV: grey rock-faced granite, rose window, Gothic lancets, slate roofs.',
  },
  '#5244312712': {
    style: 'church', mat: 'rubble', wall: '#8f8a82', trim: '#b4aea2', base: '#7b766e', height: 26, floorH: 6, winW: 1.0, winH: 3.0,
    roof: { type: 'flat', mat: 'slate', color: '#4e4f53' }, parapet: 1.5,
    features: [{ type: 'spire', w: 2, h: 2.5, color: '#8f8a82', mat: 'rubble' }],
    note: 'NAPC corner tower, raised to ~26 m (map 16 m); pinnacles approximated by one short spire.',
  },
  '#5244312716': { style: 'church', mat: 'rubble', wall: '#8f8a82', roof: { type: 'pyramid', pitch: 60, mat: 'slate', color: '#4e4f53' } },
  'Lutheran Church of the Redeemer': {
    style: 'church', mat: 'brick', wall: '#a39684', trim: '#d6cebd', base: '#8a7f70',
    roof: { type: 'gable', mat: 'slate', color: '#55565a', pitch: 40 },
    note: '1950s-era Lutheran church on Peachtree: buff brick/stone Gothic, slate roof. Not captured; from memory. Low confidence. Bell tower not modelled (not in map).',
  },

  // ============================================================ other towers and blocks
  'Circa 730': {
    style: 'precast', mat: 'concrete', wall: '#ebe9e4', trim: '#f1efea', frame: '#4c555c', glass: '#3a5363', reflect: 0.65,
    bay: 1.7, floorH: 3.8, groundH: 6, ground: 'storefront', winW: 9, winH: 2.0, sill: 0.8, cornice: 0.6, parapet: 1.0,
    features: [{ type: 'canopy', side: 'S', t: 0.5, w: 22, d: 5, y: 4.5, th: 0.6, color: '#4a4f54', posts: false }],
    note: 'ref: Circa 730 parking SV sheet: renovated white office block with ribbon windows over a dark slatted entrance canopy and stepped plaza.',
  },
  'Lilli Midtown': {
    ...GLASS_CONDO, glass: '#41637a', wall: '#d9d6cf', balcony: 1, pierEvery: 3, pierW: 0.7,
    note: 'map says glass; 24-storey apartments. Not captured: glass condo tower assumed. Low confidence.',
  },
  'Ponce Condominium': {
    ...OLD_APTS, style: 'civic', mat: 'stucco', wall: '#d9c9ad', trim: '#ece2cf', baseH: 4, floorH: 3.3, balcony: 0, winW: 1.4,
    roof: { type: 'flat', mat: 'membrane', color: '#a9a69e' },
    note: 'ref: Georgian Terrace sheet (Ponce side): tan precast condo with pyramid-capped corner towers (map parts). Medium confidence.',
  },
  '#5825535972': { ...OLD_APTS, style: 'civic', mat: 'stucco', wall: '#d9c9ad', roof: { type: 'pyramid', pitch: 50, mat: 'seam', color: '#6f7a70' }, parapet: 0 },
  '#5825535976': { ...OLD_APTS, style: 'civic', mat: 'stucco', wall: '#d9c9ad', roof: { type: 'pyramid', pitch: 50, mat: 'seam', color: '#6f7a70' }, parapet: 0 },
  'Cotting Court Midtown': {
    ...OLD_APTS, wall: '#8b4a39', roof: { type: 'hip', mat: 'shingle', color: '#5a5550', pitch: 22 }, parapet: 0, balcony: 1,
    note: 'map: 7-storey hipped apartments near the Margaret Mitchell House. Not captured; red brick assumed from the street. Low confidence.',
  },
  'Society Atlanta': {
    ...GLASS_CONDO, mat: 'brick', wall: '#34373b', trim: '#e9e9e5', glass: '#2a3640', frame: '#2a2d31', bay: 3.2, winW: 2.2, mullX: 2, spandrel: 0, pierEvery: 0,
    note: 'ref: Manor Building SV sheet shows its corner: dark charcoal brick base with white upper panels and glass. Only the podium footprint is in the map.',
  },
  'Hyatt Centric Midtown Atlanta': {
    style: 'civic', mat: 'stone', wall: '#d2c3a9', trim: '#e3d8c4', base: '#a99a80', baseH: 4, frame: '#3a3d40', glass: '#2d3c48',
    bay: 2.8, floorH: 3.4, groundH: 5, ground: 'storefront', winW: 1.6, winH: 2.0, band: 0.2, cornice: 1.0,
    note: 'Hyatt Centric (2000s, Peachtree & 10th, ex-Hotel Palomar). Not captured: buff precast hotel assumed. Low confidence.',
  },
  'AT&T Peachtree Place': {
    style: 'civic', mat: 'stone', wall: '#8c5a49', trim: '#9c6a58', base: '#6d4338', baseH: 2, frame: '#2f3438', glass: '#2a3540',
    bay: 3.2, floorH: 4.2, winW: 2.2, winH: 2.2, cornice: 0.6,
    note: 'Low granite-clad block at the AT&T Midtown Center / Midtown MARTA site; rose granite taken from the Midtown Station SV (right frame). Medium-low confidence.',
  },
  '930 Juniper Street NE Parking': { ...DECK, note: 'Not captured; plain deck (Metropolis / 999 neighbours show the same white concrete).' },
  '999 Peachtree Parking Garage': { ...DECK, wall: '#d2c6b0', note: 'Not captured; beige precast deck behind 999 Peachtree assumed to match the tower base.' },
  '715 Peachtree Street NE Parking': { ...DECK, wall: '#e0ddd6', note: 'Not captured; white concrete deck like 715 Peachtree.' },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
