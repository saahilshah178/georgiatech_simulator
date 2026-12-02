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
  style: 'civic', mat: 'stone', wall: '#a07c6c', trim: '#a98272', trimMat: 'stone', base: '#7d5146', baseMat: 'stone', baseH: 2.5,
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
  frame: '#c4c9cc', glass: '#3d6478', reflect: 0.8, accent: '#5b7f90', bay: 3.0, floorH: 3.2, groundH: 5, ground: 'storefront',
  winW: 2.6, winH: 2.7, sill: 0.2, mullX: 2, mullY: 1, spandrel: 1, band: 0.3, cornice: 0.6, lintel: 0, sillH: 0, parapet: 1.2,
  lit: 0.5, blinds: 0.4, roof: { type: 'flat', mat: 'membrane', color: '#c3c4c2' },
};
// beige precast / cast-stone podiums and parking wrappers of those towers
const PRECAST_PODIUM = {
  style: 'precast', mat: 'concrete', wall: '#cdbfa8', trim: '#ddd2bf', base: '#a99c88', baseH: 0.8, frame: '#3e4348', glass: '#23303a',
  bay: 4.0, floorH: 3.4, groundH: 5, ground: 'storefront', winW: 2.2, winH: 1.8, sill: 0.8, mullX: 2, mullY: 1, band: 0.25, cornice: 0.5,
  roof: { type: 'flat', mat: 'membrane', color: '#b9b6ae' },
};
// open-sided concrete parking deck
const DECK = { style: 'deck', wall: '#c8c1b4', accent: '#bdb6a9' };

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
          { type: 'tower', at: [958.4, 535.1], w: 26, d: 26, yaw: 45, h: 0.6, y: 0, mat: 'plain', wall: '#c99a3e', winW: 0.01, winH: 0.01, bay: 99,
            roof: { type: 'pyramid', h: 27, color: '#d2a443', mat: 'seam', overhang: 0.2 } },
          { type: 'box', at: [958.4, 535.1], y: 25, w: 2.6, d: 2.6, h: 3, yaw: 45, color: '#b8963f', mat: 'plain' },
          { type: 'spire', at: [958.4, 535.1], y: 28, w: 2.2, h: 28, yaw: 45, color: '#d8ad4c', mat: 'seam' },
        ] },
    ],
    features: [
      { type: 'portal', side: 'W', t: 0.5, w: 12, h: 16, d: 1.5, open: 7, arch: 1, spring: 10, color: '#8d5c4f', mat: 'stone' },
      { type: 'portal', side: 'N', t: 0.5, w: 12, h: 16, d: 1.5, open: 7, arch: 1, spring: 10, color: '#8d5c4f', mat: 'stone' },
    ],
    note: 'ref: Google SV N/W/S, sat. Rose granite, narrow window columns, notched diamond plan (map outline), arched entrances. Crown: solid gold pyramid stands in for the open lattice. Heights guessed from 312 m tip.',
  },
  // ============================================================ ViewPoint (2008, 855 Peachtree)
  // 36-storey slab, long axis E-W: blue-green glass between light grey precast piers, cantilevered
  // glass-railed balconies in a zig-zag down the faces; a 12-storey beige precast podium (parking
  // wrapped in flats) on the N and E, two-storey shops on Peachtree.
  'ViewPoint': {
    ...GLASS_CONDO, glass: '#41708a', wall: '#c6c8c6', accent: '#557c8e', bay: 3.2, pierEvery: 3, pierW: 0.9, balcony: 1,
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
    ...GLASS_CONDO, wall: '#e3e3df', trim: '#ededea', frame: '#e6e7e4', glass: '#5d93b0', accent: '#7aa6bd', bay: 3.4, pierEvery: 2, pierW: 0.8,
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
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
