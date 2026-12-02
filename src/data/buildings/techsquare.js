// Authored building looks: the "techsquare" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.
//
// Technology Square (Georgia Tech's Midtown campus, 2003 onward: Scheller, the Hotel and Conference
// Center, the Global Learning Center, the bookstore block, Centergy/TSRB, CODA, and the 2026
// George Tower | Scheller Tower) and the Midtown blocks east of the Downtown Connector round it.

/** an axis-aligned rectangle as a part ring (world metres, +x east, +z south) */
const rect = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];

// ---------------------------------------------------------------- shared looks

// George Tower: deep green reflective glass curtain wall, faint floor lines
const GEORGE_GLASS = {
  style: 'curtain', mat: 'panel', wall: '#1d3b31', trim: '#2a3a35', trimMat: 'panel', accent: '#1d2f2a', frame: '#2b3a36',
  glass: '#173d31', reflect: 0.7, bay: 1.55, floorH: 4.2, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1, spandrel: 2,
  cornice: 0.2, parapet: 1.2, lit: 0.3, blinds: 0, baseH: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#b9bab6' },
};

// Scheller Tower and the Phase III podium: white aluminium fins in front of clear-grey glass
const SCHELLER_FINS = {
  style: 'curtain', mat: 'panel', wall: '#dcdcd7', trim: '#ecebe6', trimMat: 'panel', accent: '#cfd0cc', frame: '#d8d8d3',
  glass: '#34434b', reflect: 0.5, bay: 1.5, floorH: 4.2, winW: 1.15, winH: 9, sill: 0, mullX: 1, mullY: 1, spandrel: 0,
  cornice: 0.4, parapet: 1.0, lit: 0.35, blinds: 0, baseH: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#d4d3cf' },
};


// Tech Square (2003, Thompson Ventulett Stainback): orange-red brick over a cast-stone base, white
// aluminium windows in grouped grids, shopfronts along 5th St, white steel trellis at the roof edge
const TS_BRICK = {
  style: 'brick-modern', mat: 'brick', wall: '#9a4b33', trim: '#ddd6c6', trimMat: 'concrete', base: '#cfc6b3', baseMat: 'stone', baseH: 1.2,
  accent: '#e4e2dc', frame: '#e6e6e2', glass: '#24323c', reflect: 0.5, bay: 3.6, floorH: 4.0, groundH: 5.0, ground: 'storefront',
  winW: 2.5, winH: 2.3, sill: 0.8, mullX: 3, mullY: 2, band: 0.3, cornice: 0.6, corniceProj: 1.2, lintel: 0, sillH: 0.15,
  parapet: 0.9, lit: 0.4, blinds: 0.3, roof: { type: 'flat', mat: 'membrane', color: '#c8c6c0' },
};

// 2010s-20s Midtown residential towers: light panel / stucco with grey glass and balconies
const MIDTOWN_RESI = {
  style: 'apartments', mat: 'panel', wall: '#d9d8d2', trim: '#ecebe6', trimMat: 'panel', accent: '#6e747a', frame: '#4c5258',
  glass: '#2a3640', reflect: 0.55, bay: 3.4, floorH: 3.2, groundH: 5.5, ground: 'storefront', winW: 2.4, winH: 2.4, sill: 0.4,
  mullX: 2, mullY: 1, balcony: 0, cornice: 0.5, parapet: 1.2, lit: 0.5, blinds: 0.4,
  roof: { type: 'flat', mat: 'membrane', color: '#c3c2bd' },
};

// glass office towers (2000s-20s)
const MIDTOWN_GLASS = {
  style: 'curtain', mat: 'panel', wall: '#6f8291', accent: '#3a4b58', frame: '#8a959d', glass: '#2c4152', reflect: 0.8,
  bay: 1.5, floorH: 4.1, winW: 9, winH: 9, sill: 0, spandrel: 2, cornice: 0.4, parapet: 1.5, lit: 0.35, blinds: 0.1,
  roof: { type: 'flat', mat: 'membrane', color: '#b5b5b0' },
};

// open precast parking decks
const DECK = {
  style: 'deck', wall: '#c4bfb2', accent: '#bab5a8', trim: '#c9c4b9', floorH: 3.1, bay: 8.5, winH: 1.8, sill: 1.1, pierW: 0.6, parapet: 1.1,
  roof: { type: 'flat', mat: 'concrete', color: '#8e8f8f', deck: true }, roofPlant: false,
};

// one- and two-storey Midtown shops and offices
const SHOP = {
  style: 'retail', mat: 'brick', wall: '#9b6a55', trim: '#d6cfc2', frame: '#2b2e33', floorH: 3.8, groundH: 4.2, bay: 4.5,
  roof: { type: 'flat', mat: 'membrane', color: '#b4b2ac' },
};

export default {
  // ============================================================ George Tower | Scheller Tower (Tech Square Phase III, 2026)
  // EskewDumezRipple, 2026: a four-storey podium over the whole block between Spring St, 5th St and
  // W Peachtree, wrapped in white vertical fins over a dark glazed ground floor; on it the 18-storey
  // George Tower (dark green reflective glass, GT logo on the crown) in the north-west and the
  // 14-storey Scheller Tower (white fins in three stacked tiers that shift against each other) along
  // W Peachtree. Planted terrace on the podium S of George Tower, green roof terrace on Scheller.
  // The map has the OSM outline (hidden) plus three guessed boxes from build_campus.py: the podium box
  // carries the rebuilt massing; the two guessed tower boxes are hidden.
  '#-16': { hidden: true },
  '#-20': { hidden: true },
  '#-12': {
    ...SCHELLER_FINS,
    height: 17,
    groundH: 5, ground: 'storefront', glass: '#28333a', bay: 1.9, winW: 0.75,
    sides: { N: { ground: 'blank', wall: '#dcdcd7' } },
    roofPlant: false,
    roof: { type: 'flat', mat: 'concrete', color: '#c9c6bd' },
    features: [
      // fins round the podium above the glazed ground floor
      { type: 'fins', side: 'S', y: 5.2, h: 11.4, spacing: 1.9, d: 0.35, th: 0.2, color: '#efeeea' },
      { type: 'fins', side: 'E', y: 5.2, h: 11.4, spacing: 1.9, d: 0.35, th: 0.2, color: '#efeeea' },
      { type: 'fins', side: 'W', y: 5.2, h: 11.4, spacing: 1.9, d: 0.35, th: 0.2, color: '#efeeea' },
      { type: 'fins', side: 'N', y: 5.2, h: 11.4, spacing: 1.9, d: 0.35, th: 0.2, color: '#efeeea' },
      // main entrance on 5th St, and the raked canopy at the 5th / Spring corner
      { type: 'entrance', side: 'S', t: 0.45, w: 8, h: 3.6, canopy: { d: 3, color: '#3a3c3d' } },
      { type: 'canopy', at: [733, -136], w: 18, d: 7, y: 4.6, th: 0.6, color: '#e8e6e0' },
      // planters on the podium terrace S of George Tower
      { type: 'box', at: [745, -150], w: 26, d: 8, h: 0.9, color: '#6f7a4d', mat: 'concrete' },
    ],
    parts: [
      // George Tower: 18 storeys of dark green glass across the N of the block
      { ring: rect(728, -203, 815, -168), height: 80, ...GEORGE_GLASS, roofScreen: { setback: 6, h: 3.5, color: '#8f9692', mat: 'panel' } },
      // Scheller Tower along W Peachtree: a recessed glass storey on the podium, then three tiers of
      // white fins, each shifted against the one below
      { ring: rect(796, -184, 834, -144), minHeight: 17, height: 21.5, ...GEORGE_GLASS, glass: '#2c3a40', wall: '#2c3a40', reflect: 0.5, roofPlant: false },
      { ring: rect(793, -186, 836.5, -137), minHeight: 21.5, height: 35, ...SCHELLER_FINS, roofPlant: false },
      { ring: rect(795, -187, 835, -140.5), minHeight: 35, height: 48.5, ...SCHELLER_FINS, winW: 1.0, roofPlant: false },
      { ring: rect(793.5, -186, 836, -139), minHeight: 48.5, height: 62, ...SCHELLER_FINS,
        roofScreen: { setback: 8, h: 2.5, color: '#dcdcd7', mat: 'panel' },
        features: [{ type: 'box', at: [800, -180], w: 10, d: 9, h: 0.6, color: '#6d7d4c', mat: 'concrete' }] },
    ],
    note: 'refs: gt_01 drone photo from the SE (Sept 2026), gt_04 from below, gt_05 rendering, gt_02 entrance, sv_01 (N podium: white panels with piano-key slots over a dark brick service base), sv_02/sv_03 (from E and S: Scheller tiers cantilever over the podium). sat.jpg predates construction. Storeys 18 / 14 (GT news). Tower plans estimated from the drone photo; the GT crown logo is not expressible.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
