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

  // ============================================================ long tail (checked against sat; sv where noted)
  'Renaissance Atlanta Midtown Hotel': {
    ...MIDTOWN_RESI,
    mat: 'concrete', wall: '#b9a58c', trim: '#d8ccb9', accent: '#8d7a64', frame: '#4b4f52', glass: '#2e3c45', bay: 3.6, winW: 2.6, winH: 2.2, sill: 0.6,
    base: '#5b5650', baseMat: 'stone', baseH: 6, groundH: 6, balcony: 0,
    note: 'ref: sv_01 (tan precast with large windows, glazed retail base on W Peachtree), sat. Only one street view; other faces assumed alike.',
  },
  'Biltmore at Midtown Apartments': {
    ...MIDTOWN_RESI, mat: 'brick', wall: '#a2563d', trim: '#e2ddd2', frame: '#e8e6e0', bay: 3.4, winW: 1.6, winH: 2.0, sill: 0.8, groundH: 4.5, base: '#c9c1b2', baseMat: 'stone', baseH: 1,
    note: 'ref: sat only (U-plan around a raised court with a pool). No street view found; brick assumed to match its Biltmore neighbours.',
  },
  'Centergy Parking Deck': { ...DECK, wall: '#cfc8b8', accent: '#c6bfae', note: 'ref: sat (open top deck, ramps). Facade colour assumed (no street view).' },
  'Georgia Center - Hotel and Center Parking': { ...DECK, wall: '#c9c4b8', note: 'ref: sat (open top deck with cars). No street view.' },
  'NCR Parking': {
    ...DECK, wall: '#a5a8aa', accent: '#8d9194', trim: '#b0b2b4',
    note: 'ref: sat (top deck; glazed link and pool block to the S). Grey precast assumed to match NCR.',
  },
  'The Varsity Parking Deck': { ...DECK, wall: '#c3bba9', note: 'ref: sat (concrete open deck next to the Varsity). No street view.' },
  'One Georgia Center Parking': { ...DECK, wall: '#c8c3b7', bay: 9, note: 'ref: sat (low deck with landscaped forecourt). No street view.' },
  'Emory University Hospital Midtown Heliport': {
    style: 'precast', mat: 'concrete', wall: '#cfc9bc', trim: '#ddd8cc', frame: '#5b5e60', glass: '#2c3943', bay: 3.6, floorH: 4.0, winW: 2.0, winH: 1.8, sill: 1.0,
    roof: { type: 'flat', mat: 'concrete', color: '#7d7f80' },
    features: [{ type: 'box', at: [893, 775], w: 10, d: 10, h: 0.6, color: '#8b8d8e' }],
    note: 'ref: sat (helipad square on the hospital roof). Pad markings not modelled.',
  },
  'The Mark Atlanta': {
    ...MIDTOWN_RESI, wall: '#e5e4df', accent: '#4a5056', frame: '#3b4045', glass: '#2a3640', balcony: 1,
    note: 'ref: sat (white slab with roof plant, pool court). Mapped height 14 m looks too low for this student high-rise; left as mapped.',
  },
  '100 Midtown Student Apartments': {
    ...MIDTOWN_RESI, mat: 'brick', wall: '#9a4e38', trim: '#e3dfd6', frame: '#e6e5e0', bay: 3.2, winW: 1.6, winH: 2.0, sill: 0.8,
    note: 'ref: sat (long narrow slab, brick parapet edge). No street view.',
  },
  'Hub Atlanta': {
    ...MIDTOWN_RESI, mat: 'brick', wall: '#5a4a44', trim: '#ecebe6', frame: '#2f3337', glass: '#27323a', winW: 2.2,
    note: 'ref: sat (dark brick and white panel blocks, roof pool). Only the low liner is in this footprint.',
  },
  'Home2 Suites by Hilton Atlanta Midtown': {
    ...MIDTOWN_RESI, mat: 'brick', wall: '#8b5a46', trim: '#d9d2c4', frame: '#3a3e42', bay: 3.6, winW: 1.8, winH: 1.7, sill: 0.9,
    note: 'ref: sat (brick parapet, flat roof with plant). No street view.',
  },
  'the Rive Spring St': {
    ...MIDTOWN_RESI, wall: '#e4e3de', accent: '#5f666c', balcony: 1, note: 'ref: sat (white panel apartments with roof pool). No street view.',
  },
  'Parking Deck': {
    ...DECK, wall: '#d6d3cb', roof: { type: 'flat', mat: 'concrete', color: '#9b8676' },
    features: [{ type: 'box', at: [649, -470], w: 9, d: 18, h: 0.3, color: '#2fa4b0' }],
    note: 'ref: sat (podium deck under the University House pool court; the pool sits on top).',
  },
  "Pritchett Children's Center": {
    ...SHOP, mat: 'brick', wall: '#a35a43', trim: '#e2dcd0', floorH: 3.6, groundH: 3.8, bay: 3.2,
    roof: { type: 'mansard', mat: 'shingle', color: '#6b6a68', pitch: 60 },
    note: 'ref: sat (grey mansard round a flat white roof; red-roofed gazebo in the yard). Brick colour assumed.',
  },
  'Center for the Visually Impaired': {
    style: 'precast', mat: 'concrete', wall: '#cbbfa8', trim: '#ddd4c3', trimMat: 'concrete', frame: '#4e4f4f', glass: '#2b3740', bay: 3.4, floorH: 4.0,
    groundH: 4.5, ground: 'storefront', winW: 2.6, winH: 1.8, sill: 0.9, mullX: 2, cornice: 0.4, parapet: 1.0, roof: { type: 'flat', mat: 'membrane', color: '#bdbbb3' },
    note: 'ref: sat (square block, central roof plant). Material assumed buff precast.',
  },
  'The Varsity': {
    style: 'retail', mat: 'stucco', wall: '#f1ede4', trim: '#c8102e', trimMat: 'panel', accent: '#c8102e', frame: '#c8102e', glass: '#28323a', reflect: 0.5,
    floorH: 4.5, groundH: 4.5, ground: 'storefront', bay: 4, cornice: 0.8, parapet: 0.9, roof: { type: 'flat', mat: 'membrane', color: '#e9e7e1' },
    legacy: true,
    note: 'ref: sat (long white roof, red edge). legacy: true keeps the red V pylon, roof trim and THE VARSITY lettering.',
  },
  'Concentra Urgent Care': { ...SHOP, mat: 'stucco', wall: '#d9d3c6', trim: '#ece8df', note: 'ref: sat (single-storey box in a parking lot).' },
  'Law & Moran, Attorneys At Law': { ...SHOP, wall: '#8a5844', note: 'ref: sat (two-storey brick office, flat roof).' },
  'Recovery Resources of Atlanta, Inc.': { ...SHOP, wall: '#91604c', note: 'ref: sat (narrow flat-roofed storefront).' },
  'Midtown Assistance Center': { ...SHOP, mat: 'stucco', wall: '#e2ddd2', note: 'ref: sat (white flat-roofed storefront with fire escape).' },
  'Covenant Community, Inc.': { ...SHOP, wall: '#7e5444', note: 'ref: sat (narrow two-storey brick storefront).' },
  'Aroma Midtown': {
    ...SHOP, mat: 'stucco', wall: '#d7d0c3', roof: { type: 'gable', mat: 'seam', color: '#9aa1a6', pitch: 18 },
    note: 'ref: sat (standing-seam metal gable roof).',
  },
  'BP': {
    ...SHOP, mat: 'stucco', wall: '#e8e6e0', trim: '#2f8a3a', groundH: 4.5, floorH: 4.5,
    note: 'ref: sat (white flat-roofed shop with fuel canopy to the S; canopy is a separate map feature).',
  },
  'Chevron': {
    ...SHOP, mat: 'stucco', wall: '#e9e7e1', trim: '#1f5fa8', groundH: 4.5, floorH: 4.5,
    note: 'ref: sat (station shop with canopy).',
  },
  'Bank of America Plaza ATM': {
    ...SHOP, mat: 'stone', wall: '#d8cfc0', groundH: 3, floorH: 3, roof: { type: 'pyramid', mat: 'seam', color: '#e9e8e3', pitch: 30 },
    note: 'ref: sat (small kiosk with a white pyramid roof in the plaza garden).',
  },
  // North Avenue MARTA station (1982): concrete with brown roofs, a skylit pyramid on the headhouse
  // and a long sawtooth glass roof over the platforms' entrance.
  'North Avenue Bus Platform': {
    style: 'precast', mat: 'concrete', wall: '#b9b3a7', trim: '#a39d91', frame: '#3c3f42', glass: '#20282e', bay: 6, floorH: 4.5, groundH: 4.5,
    ground: 'storefront', winW: 4, winH: 2.5, cornice: 0.8, corniceProj: 1.0, roof: { type: 'flat', mat: 'membrane', color: '#7a5a46' },
    features: [{ type: 'box', at: [906, 432], w: 5, d: 5, h: 2, mat: 'glass', color: '#8ea4b0' }],
    note: 'ref: sat (brown roof, pyramidal skylight). Skylight is a glass box.',
  },
  'North Avenue Train Station': {
    style: 'precast', mat: 'concrete', wall: '#b9b3a7', trim: '#a39d91', frame: '#3c3f42', glass: '#20282e', bay: 6, floorH: 4.5, groundH: 4.5,
    ground: 'storefront', winW: 4, winH: 2.5, cornice: 0.8, roof: { type: 'sawtooth', mat: 'membrane', color: '#9fb4c0', span: 4 },
    note: 'ref: sat (diagonal sawtooth glass roof on concrete).',
  },
  'The Historic Academy of Medicine': {
    style: 'civic', mat: 'stucco', wall: '#efebe2', trim: '#f6f4ee', frame: '#3b4146', glass: '#26303a', bay: 4, floorH: 5, groundH: 5,
    winW: 1.4, winH: 3.0, sill: 0.9, cornice: 0.9, corniceProj: 0.6, parapet: 0.5,
    roof: { type: 'hip', mat: 'seam', color: '#7da59a', pitch: 22 },
    features: [{ type: 'portico', side: 'N', columns: 4, w: 10, d: 4, h: 6.5, color: '#f4f2ec' }],
    note: 'ref: sat (verdigris copper hip roofs, rotunda to the E, entrance court N). Philip Shutze 1941 Georgian revival; rotunda not modelled.',
  },
  // All Saints' Episcopal (1906): dark red brick Gothic revival with steep grey slate roofs.
  'All Saints Episcopal Church': {
    style: 'church', mat: 'brick', wall: '#7d4434', trim: '#c4b9a5', trimMat: 'stone', frame: '#3a3330', glass: '#4a3d55', bay: 4.5, floorH: 8, groundH: 8,
    winW: 1.6, winH: 5, sill: 2, roof: { type: 'gable', mat: 'slate', color: '#5d6266', pitch: 50 },
    note: 'ref: sat (steep slate gables, cross plan). Wall material from memory, low confidence.',
  },
  'Chapel': { style: 'church', mat: 'brick', wall: '#7d4434', trim: '#c4b9a5', trimMat: 'stone', glass: '#4a3d55', bay: 4, floorH: 6, winW: 1.3, winH: 3.5, sill: 1.5, roof: { type: 'gable', mat: 'slate', color: '#5d6266', pitch: 50 }, note: 'ref: all-saints sat (slate gable). Same fabric as the church.' },
  'Egleston Hall': { ...SHOP, style: 'collegiate', wall: '#7d4434', trim: '#c4b9a5', bay: 3.5, floorH: 3.8, groundH: 3.8, roof: { type: 'hip', mat: 'slate', color: '#5d6266', pitch: 40 }, note: 'ref: all-saints sat (slate roof). Church brick assumed.' },
  'Parish House / Ellis Hall': { ...SHOP, style: 'collegiate', wall: '#7d4434', trim: '#c4b9a5', bay: 3.5, floorH: 3.8, groundH: 3.8, roof: { type: 'hip', mat: 'slate', color: '#5d6266', pitch: 40 }, note: 'ref: all-saints sat. Church brick assumed.' },
  "All Saints' Church Parking Lot and Deck": { ...DECK, wall: '#c7c1b3', note: 'ref: sat (low deck by the parish buildings).' },
  'Baltimore Block': {
    ...SHOP, style: 'loft', wall: '#8c4a35', trim: '#d6ccb9', bay: 3.6, floorH: 4.2, groundH: 4.2,
    roof: { type: 'sawtooth', mat: 'shingle', color: '#4d4b49' },
    note: 'ref: sat (1880s brick row with a run of dark gabled roofs on the N, flat white roof S). One sawtooth roof over the whole footprint.',
  },
  // A 1996 Olympic torch replica on a white lattice tower over a round base.
  "Anderson's Olympic Torch Tower": {
    style: 'metal', mat: 'panel', wall: '#eeeeea', trim: '#f4f4f0', frame: '#eeeeea', glass: '#aeb6ba', glassType: 2, bay: 1.2, floorH: 3, groundH: 3,
    winW: 0.8, winH: 2.4, sill: 0.3, parapet: 0, cornice: 0, roof: { type: 'flat', mat: 'seam', color: '#e2e0da' }, roofPlant: false,
    features: [
      { type: 'cylinder', at: [626, 223], r: 3.2, h: 4, color: '#d7c48a' },
      { type: 'spire', at: [626, 223], r: 2.0, h: 3.5, y: 4, color: '#e86a1a' },
    ],
    note: 'ref: sat (round white lattice tower on a circular base, torch bowl on top). Lattice approximated by a white slatted cylinder.',
  },

  // ============================================================ CODA (2019, John Portman & Associates)
  // 21-storey L-shaped office tower in pale, reflective blue-grey glass with thin horizontal
  // spandrel lines; the lowest floors are wrapped in white bands, with a two-storey glazed lobby
  // and a big white soffit where the E wing cantilevers over the street entrance. Roof terrace
  // with turf on the S wing.
  'CODA': {
    ...MIDTOWN_GLASS,
    height: 92,
    wall: '#8fa3b3', accent: '#9fb2c0', frame: '#c9d2d8', glass: '#7f97aa', reflect: 0.9, bay: 1.5, floorH: 4.2, groundH: 9, ground: 'storefront',
    spandrel: 0.5, lit: 0.2, blinds: 0, mullX: 1, mullY: 1,
    roof: { type: 'flat', mat: 'membrane', color: '#d7d6d1' },
    features: [
      { type: 'sign', side: 'E', t: 0.5, on: 'roof', y: -7, text: 'CODA', size: 3.4, color: '#f6f6f2', glow: 0.5 },
      { type: 'ledge', side: 'S', y: 9, top: 18, every: 4.2, d: 0.35, th: 0.9, color: '#eef0f0' },
      { type: 'ledge', side: 'E', y: 9, top: 18, every: 4.2, d: 0.35, th: 0.9, color: '#eef0f0' },
      { type: 'box', at: [770, 40], w: 30, d: 14, h: 0.3, color: '#5f8f45' },
    ],
    note: 'ref: sv_02 (E face, glazed lobby, white cantilever soffit), sv_03 (S face, white bands over glazed base), sv_04 (from 5th St), sat (L plan, turf terrace). Map height 119 m reduced to ~92 m (21 storeys); not checked against photogrammetry (3D capture still queued). Cantilever not modelled.',
  },

  // ============================================================ Emory Midtown medical campus (cream precast)
  'Emory University Medical Office Tower Parking': {
    ...DECK,
    wall: '#dcd5c6', accent: '#d3ccbc', trim: '#e2dccf', bay: 9, winH: 1.6, sill: 1.2, pierW: 0.5, floorH: 3.0,
    note: 'ref: sv_01..sv_04 (cream precast deck, continuous open tiers, stair at the S corner), sat.',
  },
  'Agnes Raoul Glenn Building': {
    style: 'precast', mat: 'concrete', wall: '#ddd5c5', trim: '#e6e0d4', trimMat: 'concrete', accent: '#d3cab9', frame: '#6d6a63', glass: '#2c3a44', reflect: 0.5,
    bay: 3.2, floorH: 3.9, groundH: 4.5, ground: 'blank', winW: 0.9, winH: 2.6, sill: 0.9, mullX: 1, mullY: 1, cornice: 0.3, parapet: 1.2,
    lit: 0.4, blinds: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#bdbbb5' },
    note: 'ref: sv_02 (cream precast with tall slot windows), sv_01/sv_03 (adjoining deck), sat (cooling tower on the N). Detail low confidence.',
  },

  // ============================================================ Square on 5th (2008, student apartments)
  // Red-brick tower with a white stack of balconies at its E corner, over a grey-stone and charcoal
  // panel base holding retail on Spring St and a parking deck behind (W).
  'Square on 5th': {
    ...MIDTOWN_RESI,
    mat: 'brick', wall: '#9b4a35', trim: '#e9e8e3', trimMat: 'concrete', frame: '#d9dadb', glass: '#2a3842', bay: 3.0, winW: 1.8, winH: 2.0, sill: 0.8,
    base: '#7d7c78', baseMat: 'stone', baseH: 6,
    features: [
      { type: 'patch', side: 'E', t: 0.85, w: 12, y: 6, mat: 'concrete', wall: '#eeeeea', balcony: 1, winW: 2.8, winH: 2.4, sill: 0.2, frame: '#c9cbcc' },
      { type: 'patch', side: 'N', t: 0.9, w: 10, y: 6, mat: 'concrete', wall: '#eeeeea', balcony: 1, winW: 2.8, winH: 2.4, sill: 0.2, frame: '#c9cbcc' },
    ],
    note: 'ref: sv_02 (brick tower, white balcony corner, storefront), sv_01 (charcoal panel base), sv_04 (deck with brick piers, bridge), sat.',
  },
  // ============================================================ AT&T Midtown Center II
  // Buff precast office block with stout two-storey piers and recessed bronze-framed ground floor,
  // ribbon windows between precast spandrels above.
  'AT&T Midtown Center II': {
    style: 'precast', mat: 'concrete', wall: '#c2b6a4', trim: '#cfc5b5', trimMat: 'concrete', accent: '#b3a794', frame: '#5d5a52', glass: '#33454f', reflect: 0.6,
    bay: 4.5, floorH: 4.0, groundH: 8, ground: 'arcade', winW: 3.9, winH: 1.9, sill: 1.0, mullX: 3, mullY: 1, pierEvery: 2, pierW: 1.0,
    band: 0.3, cornice: 0.5, parapet: 1.2, lit: 0.5, blinds: 0.4, roof: { type: 'flat', mat: 'membrane', color: '#b9b7b1' },
    note: 'ref: sv_04 (piers, recessed glass base), sv_01/sv_03 (ribbon windows), sat.',
  },
  // ============================================================ Midcity Lofts
  // Brown-red brick apartments with white punched windows on a grey stone-clad parking base; a
  // glazed white top storey and a glazed lobby at the W end.
  'Midcity Lofts': {
    ...MIDTOWN_RESI,
    mat: 'brick', wall: '#7f3e2e', trim: '#e6e5e0', trimMat: 'concrete', frame: '#eeeeea', glass: '#26313a', bay: 3.4, winW: 1.7, winH: 1.9, sill: 0.8, mullX: 2,
    base: '#9e9c97', baseMat: 'stone', baseH: 7, groundH: 7, ground: 'blank', cornice: 0.4,
    note: 'ref: sv_01/sv_03 (stone garage base with porthole vents, brick), sv_04 (glazed W lobby, white top), sat.',
  },

  // ============================================================ Elevance Health Technology Center (2021)
  // 21-storey tower in charcoal glass with deep vertical fins and a faceted, raked base over a
  // glazed lobby; an exposed-concrete parking podium on the W/S.
  'Elevance Health Technology Center': {
    ...MIDTOWN_GLASS,
    wall: '#2d3338', accent: '#262b30', frame: '#3a4046', glass: '#2a3239', reflect: 0.7, bay: 1.8, floorH: 4.2, groundH: 8, ground: 'storefront',
    sides: { W: { style: 'deck', mat: 'concrete', wall: '#a9a7a1', glassType: 2, glass: '#0d0f11', reflect: 0, winW: 99, winH: 1.7, sill: 1.1, floorH: 3.2, spandrel: 0 } },
    features: [
      { type: 'fins', side: 'E', y: 9, spacing: 1.8, d: 0.6, th: 0.2, color: '#3e454b' },
      { type: 'fins', side: 'N', y: 9, spacing: 1.8, d: 0.6, th: 0.2, color: '#3e454b' },
      { type: 'fins', side: 'S', y: 9, spacing: 1.8, d: 0.6, th: 0.2, color: '#3e454b' },
    ],
    note: 'ref: sv_01 (charcoal finned glass, raked soffit over the lobby), sv_03/sv_04 (concrete parking podium), sat. The faceted base is not modelled.',
  },
  // ============================================================ The Connector (2021, apartments)
  // A 30-storey tower of pale grey-green panels pixelated with darker panels and a glazed central
  // strip, on a grey-brick ten-storey wing on Spring St; the parking block behind is charcoal metal
  // with scattered dark slots, like the Norfolk Southern deck next door.
  'The Connector Apartments': {
    ...MIDTOWN_RESI,
    wall: '#b8bdb6', trim: '#cdd1cb', accent: '#6f7670', frame: '#3b4044', glass: '#2c3a42', bay: 2.8, floorH: 3.2, winW: 1.7, winH: 2.0, sill: 0.6,
    base: '#4b4d50', baseMat: 'brick', baseH: 5,
    note: 'ref: sv_04 (tower from Spring St: pixel panels, glazed strip, brick wing), sv_03 (charcoal parking block), sat.',
  },
  '#5378520216': { ...MIDTOWN_RESI, mat: 'brick', wall: '#8d8a85', trim: '#c9c7c2', frame: '#3b4044', glass: '#2c3a42', bay: 3.2, floorH: 3.2, winW: 2.2, winH: 2.0, sill: 0.6, base: '#4b4d50', baseMat: 'brick', baseH: 5 },
  'The Connector Apartments Parking': {
    style: 'metal', mat: 'panel', wall: '#4b4e52', trim: '#43464a', trimMat: 'panel', frame: '#2b2d30', glass: '#121417', reflect: 0.2,
    bay: 2.4, floorH: 3.2, winW: 1.0, winH: 0.9, sill: 1.3, mullX: 1, mullY: 1, cornice: 0.2, parapet: 1.3, lit: 0.1, blinds: 0, baseH: 0,
    groundH: 5, ground: 'blank', roof: { type: 'flat', mat: 'concrete', color: '#8a8b8c' }, roofPlant: false,
    note: 'ref: the-connector-apartments sv_03 (charcoal pixel-slot panels, garage door).',
  },
  // ============================================================ NCR Global Headquarters (2018)
  // Two blue-glass towers (North, 17 storeys; South) with raked faceted corners, joined by a low
  // block clad in silver and charcoal vertical fin panels round a garden court.
  'NCR Global Headquarters': {
    features: [{ type: 'sign', side: 'W', t: 0.5, on: 'roof', y: -6.5, text: 'NCR', size: 3.6, color: '#ffffff', glow: 0.6 }],
    style: 'metal', mat: 'panel', wall: '#7c8389', trim: '#9ca2a7', trimMat: 'panel', accent: '#41474d', frame: '#9aa1a6', glass: '#2d3d4c', reflect: 0.7,
    bay: 1.4, floorH: 4.2, groundH: 6, ground: 'storefront', winW: 0.8, winH: 9, sill: 0, mullX: 1, mullY: 1, cornice: 0.3, parapet: 1.2,
    roof: { type: 'flat', mat: 'membrane', color: '#c6c5c0' },
    note: 'ref: ncr-global-headquarters sv_01 (silver/charcoal fin panels), sv_02/sv_04 (towers and glazed links), sat.',
  },
  'North Tower': {
    ...MIDTOWN_GLASS,
    wall: '#3b5f86', accent: '#2c4c70', frame: '#8899a8', glass: '#2b507a', reflect: 0.88, bay: 1.6, floorH: 4.1, lit: 0.15, blinds: 0,
    note: 'NCR North Tower. ref: sv_01..sv_04 (blue glass with raked facets), sat. Facets not modelled.',
  },
  'South Tower': {
    ...MIDTOWN_GLASS,
    wall: '#3b5f86', accent: '#2c4c70', frame: '#8899a8', glass: '#2b507a', reflect: 0.88, bay: 1.6, floorH: 4.1, lit: 0.15, blinds: 0,
    note: 'NCR South Tower: same skin as North Tower (ncr-global-headquarters sv_04).',
  },
  // ============================================================ Aqua Midtown (condominiums)
  // White precast tower with a full-height blue-green glass curtain on the N face and stacked glass
  // balconies, over a brick and glazed base.
  'Aqua Midtown': {
    ...MIDTOWN_RESI,
    mat: 'concrete', wall: '#e4e2dc', trim: '#efeeea', frame: '#8c979e', glass: '#3d6f7a', reflect: 0.75, winW: 2.0, winH: 2.0, sill: 0.7, floorH: 3.2,
    sides: { N: { winW: 99, winH: 99, sill: 0, mullX: 3, spandrel: 2, accent: '#4e7e88' }, E: { balcony: 1 } },
    note: 'ref: sv_01 (blue-green glass N face), sv_04 (white precast W face with punched windows), sv_02, sat.',
  },
  // ============================================================ Nine15 Midtown (2016, apartments)
  // Grey and white tower with glass balconies and a glazed corner, on a charcoal brick base; a
  // white five-storey wing with balconies along the street.
  'Nine15 Midtown': {
    ...MIDTOWN_RESI,
    wall: '#cfd0cd', trim: '#eeeeeb', accent: '#7c8084', frame: '#3b4045', glass: '#2c3a44', balcony: 1, winW: 2.2, winH: 2.2, sill: 0.4,
    base: '#3e4043', baseMat: 'brick', baseH: 5.5,
    note: 'ref: sv_01..sv_04 (grey/white tower, glass balconies, charcoal brick base), sat.',
  },
  // ============================================================ 725 Spring Street parking deck
  '725 Spring Street NW Parking': {
    ...DECK,
    wall: '#c9b99d', accent: '#c1b195', trim: '#cbbca1', bay: 7.5, winH: 1.7, sill: 1.1, pierW: 0.7,
    note: 'ref: sv_01/sv_03/sv_04 (buff precast deck with open tiers), sat.',
  },

  // ============================================================ 712 West Peachtree (2023)
  // Office tower in smoky charcoal glass with faint panel lines, a double-height glazed lobby, and a
  // raw-concrete open parking podium on the W (Spring St) side.
  '712 West Peachtree': {
    ...MIDTOWN_GLASS,
    wall: '#33383d', accent: '#2a2e33', frame: '#3d4247', glass: '#262c31', reflect: 0.75, bay: 3.0, floorH: 4.2, groundH: 7.5, ground: 'storefront',
    sides: { W: { style: 'deck', mat: 'concrete', wall: '#b8b5ad', glassType: 2, glass: '#0d0f11', reflect: 0, winW: 99, winH: 1.6, sill: 1.2, floorH: 3.2, spandrel: 0 } },
    note: 'ref: sv_02/sv_03 (charcoal glass, glazed lobby), sv_01/sv_04 (concrete parking podium on the W), sat. Podium is really a separate lower volume; drawn as the W face of the tower.',
  },
  // ============================================================ Technology Square Research Building (2003)
  // Five storeys of red-brown brick with grouped windows and a glazed top storey, shops along 5th St;
  // the Connector (W) side in white precast with ribbon glass; a long glass canopy along the E walk.
  'Technology Square Research Building (TSRB)': {
    ...TS_BRICK,
    wall: '#984d36', floorH: 4.0, groundH: 5, winW: 2.6, winH: 2.0, group: 1, mullX: 3, mullY: 2, frame: '#3c4a50', glass: '#2b4049',
    sides: { W: { mat: 'concrete', wall: '#dcdad4', winW: 99, winH: 1.9, sill: 0.9, frame: '#7f8a90', ground: 'same' } },
    features: [
      { type: 'sign', side: 'S', t: 0.5, text: 'TECHNOLOGY SQUARE RESEARCH BUILDING', y: 5.3, size: 0.6, color: '#f0ede4' },
      { type: 'canopy', side: 'E', t: 0.5, w: 60, d: 5, y: 5.5, th: 0.3, glass: true, posts: 10, color: '#d8dcdc' },
      { type: 'awning', side: 'S', t: 0.3, w: 8, d: 1.4, y: 3.3, drop: 0.5, color: '#2a2c2e' },
      { type: 'awning', side: 'S', t: 0.7, w: 8, d: 1.4, y: 3.3, drop: 0.5, color: '#2a2c2e' },
    ],
    note: 'ref: sv_03 (5th St shops, brick + glazed top floor), sv_01 (glass canopy along the E walk), sv_04 (white precast and glass from the Connector), sat.',
  },
  // ============================================================ Centergy One (2003)
  // 14-storey office tower: red-brown brick piers with paired bands of green-tinted glass, a
  // full-height glazed bay up the middle of the long faces, white metal panel and teal glass on the
  // W end; a glazed lobby under a canopy on the S plaza.
  'Centergy One': {
    style: 'brick-modern', mat: 'brick', wall: '#8f4a37', trim: '#c9c3b6', trimMat: 'concrete', base: '#8f4a37', baseH: 0, frame: '#c8cdd0', glass: '#3c6466', reflect: 0.6,
    bay: 3.4, floorH: 4.0, groundH: 6, ground: 'storefront', winW: 3.0, winH: 2.3, sill: 0.7, mullX: 3, mullY: 1, band: 0, cornice: 0.5, parapet: 1.5,
    sides: { W: { mat: 'panel', wall: '#e0e1de', frame: '#d4d6d4', winW: 1.2, group: 2, gap: 0.3 } },
    features: [
      { type: 'panel', side: 'S', t: 0.5, w: 7, y: 6, h: 58, d: 0.4, mat: 'glass', color: '#3f6a74', frame: '#cfd4d6', mullX: 3, mullY: 14 },
      { type: 'panel', side: 'N', t: 0.5, w: 7, y: 6, h: 58, d: 0.4, mat: 'glass', color: '#3f6a74', frame: '#cfd4d6', mullX: 3, mullY: 14 },
      { type: 'canopy', side: 'S', t: 0.5, w: 12, d: 4, y: 5, color: '#c9ccce' },
    ],
    note: 'ref: sv_01 (brick tower with glass bands and central glazed bay), sv_02/sv_03 (brick base, glass lobby), sv_04 (white panel W end), sat.',
  },
  // ============================================================ Technology Square Parking Deck (2003)
  // White precast deck with horizontal louvred slots, glazed stair towers, rolling shutters on the S.
  'Technology Square Parking Deck': {
    ...DECK,
    wall: '#dedcd6', accent: '#d6d4ce', bay: 8, floorH: 3.2, winH: 1.5, sill: 1.3, pierW: 0.8, glassType: 0, glass: '#6d7073', reflect: 0.1, mullX: 1, mullY: 4,
    note: 'ref: sv_02 (S side: white precast, louvred slots), sv_03 (from the Connector), sat (roof parking with ramps). Louvres drawn as slatted glazing.',
  },
  // ============================================================ Economic Development Building (2003)
  // Four storeys of brick on Spring St with white precast trim and a glazed corner bay at 5th St; it
  // fronts the parking deck behind.
  'Economic Development Building': {
    ...TS_BRICK,
    wall: '#a3583b', ground: 'same', groundH: 4.6, winW: 1.8, winH: 1.8, mullX: 2, mullY: 2,
    features: [
      { type: 'bay', at: [686, -12], w: 7, d: 1.2, square: true, style: 'curtain', mat: 'panel', wall: '#e3e3df', winW: 9, winH: 9, sill: 0, glass: '#40575f' },
      { type: 'ledge', y: 18.9, d: 1.2, th: 0.3, color: '#ececea' },
    ],
    note: 'ref: sv_01 (N end: glass corner bay, brick), sv_02 (Spring St front), sv_03 (S end), sat.',
  },
  // ============================================================ CODA data centre (High Performance Computing Center, 2019)
  // The data-centre block behind the Crum & Forster facade: almost windowless white metal panels
  // (a mural on the Spring St side), louvred plant screen on top, a glazed ground floor to the S.
  'High Performance Computing Center': {
    style: 'blank', mat: 'panel', wall: '#e2e1dc', trim: '#e9e8e4', trimMat: 'panel', baseH: 0, jointK: 0.5, parapet: 0.5,
    groundH: 6, ground: 'storefront', frame: '#c9cccc', glass: '#355057', roofPlant: true,
    roofScreen: { setback: 1, h: 3.5, color: '#c7c8c6', mat: 'ribbed' },
    note: 'ref: sv_01 (white panels with the mural), sv_02/sv_03 (glazed ground floor), sat (chillers on the roof).',
  },
  // ============================================================ Crum and Forster Building (1926, Ivey & Crook)
  // Italian Renaissance office building on Spring St: red brick, limestone trim and quoins, a
  // three-arched limestone loggia on Ionic columns over a flight of steps, red tile hip roof with
  // a green copper cornice. Since 2019 the frontispiece of CODA.
  'Crum and Forster Building': {
    style: 'collegiate', mat: 'brick', wall: '#9c4f39', trim: '#e9e1cf', trimMat: 'stone', base: '#e2d9c6', baseH: 1.2, frame: '#2f3a36',
    bay: 3.2, floorH: 4.2, winW: 1.3, winH: 2.2, sill: 0.9, mullX: 2, mullY: 3, band: 0.3, cornice: 0.8, corniceProj: 0.8, lintel: 0.35, height: 13,
    roof: { type: 'hip', mat: 'tile', color: '#9b4a33', pitch: 24, overhang: 0.9 },
    features: [
      { type: 'portal', at: [728, -5.5], w: 5, h: 8, d: 2.2, open: 3.4, arch: 1, spring: 5, color: '#ece5d4' },
      { type: 'portal', at: [728, 0], w: 5, h: 8, d: 2.2, open: 3.4, arch: 1, spring: 5, color: '#ece5d4' },
      { type: 'portal', at: [728, 5.5], w: 5, h: 8, d: 2.2, open: 3.4, arch: 1, spring: 5, color: '#ece5d4' },
      { type: 'steps', at: [728, 0], w: 16, n: 5 },
    ],
    note: 'ref: sv_04 (W front: triple-arched loggia, steps), sv_01/sv_02 (brick, stone trim, copper cornice), sat (red tile hip roof). The recessed loggia is drawn as three projecting arched porches.',
  },

  // ============================================================ Southern Company Gas HQ (Ten Peachtree Place, 1991)
  // Postmodern tower of rose-red granite: bands of dark windows between granite spandrels, deep
  // recessed glazed slots up the middle of each face, stepped setbacks to the crown, a tall recessed
  // entrance bay; a lower granite podium.
  'Southern Company Gas': {
    style: 'civic', mat: 'stone', wall: '#9b5c4d', trim: '#ab6b5b', base: '#7c4a3f', baseH: 6, frame: '#3b2f2c', glass: '#1d2730', reflect: 0.5,
    bay: 2.8, floorH: 3.8, groundH: 6, winW: 2.2, winH: 1.7, sill: 0.9, mullX: 2, mullY: 1, band: 0.2, cornice: 0.8, parapet: 1.5, lit: 0.35, blinds: 0.3,
    roof: { type: 'flat', mat: 'gravel', color: '#8d8780' },
    note: 'ref: sv_01..sv_04 (rose granite, window bands, stepped top, recessed entrance), sat. The deep central slots and stepped crown are only approximated by the mapped part heights.',
  },
  // ============================================================ Plaza Midtown (2007, condominiums)
  // Two lens-shaped towers of white precast with continuous balconies and blue glass, over a podium
  // of red brick piers and buff stucco with shopfronts and a parking deck.
  'Plaza Midtown': {
    style: 'apartments', mat: 'concrete', wall: '#e3e0d8', trim: '#ecebe6', trimMat: 'concrete', frame: '#d3d4d2', glass: '#4f7690', reflect: 0.7,
    bay: 3.4, floorH: 3.2, groundH: 5.5, ground: 'storefront', winW: 2.6, winH: 2.3, sill: 0.3, balcony: 1, cornice: 0.6, parapet: 1.3,
    base: '#a0553c', baseMat: 'brick', baseH: 5.5, lit: 0.5, blinds: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#cfcfcb' },
    note: 'ref: sv_01/sv_02 (white balconied towers, blue glass), sv_03/sv_04 (brick and stucco podium), sat (two lens-shaped towers round a pool deck).',
  },

  // ============================================================ Emory University Hospital Midtown Staff Parking (2010s)
  // A tall parking deck wrapped in a skin of angled white aluminium blades, a glazed stair/elevator
  // tower on the N corner and a glazed lobby storey; the S end is plain white precast.
  'Emory University Hospital Midtown Staff Parking': {
    ...DECK,
    wall: '#e1e2df', accent: '#d9dad7', trim: '#e7e7e4', floorH: 3.2, bay: 6, winH: 2.2, sill: 0.8, parapet: 1.4,
    groundH: 5, ground: 'storefront', glass: '#14181c',
    features: [
      { type: 'louvres', side: 'N', y: 5.5, h: 48, d: 0.7, every: 0.9, blade: 0.35, vertical: true, color: '#f1f2f0', frame: '#e8e9e7' },
      { type: 'louvres', side: 'E', y: 5.5, h: 48, d: 0.7, every: 0.9, blade: 0.35, vertical: true, color: '#f1f2f0', frame: '#e8e9e7' },
      { type: 'louvres', side: 'W', y: 5.5, h: 48, d: 0.7, every: 0.9, blade: 0.35, vertical: true, color: '#f1f2f0', frame: '#e8e9e7' },
      { type: 'tower', from: 'ground', at: [815, 679], w: 9, d: 9, h: 57, style: 'curtain', mat: 'panel', wall: '#9fb6c6', glass: '#4b6a80', reflect: 0.8,
        bay: 1.5, floorH: 3.2, winW: 9, winH: 9, sill: 0, roof: { type: 'flat', color: '#c9c9c4' } },
    ],
    note: 'ref: sv_01/sv_04 (white blade skin, glass stair tower, glazed base), sv_02/sv_03 (plain S/E ends), sat. Blade skin approximated by vertical louvres on N, E, W.',
  },
  // ============================================================ The Exchange at Tower Square (1980s, refaced 2020s)
  // Tower Square's precast podium/parking block: light grey precast with long horizontal slot
  // openings; the W Peachtree front refaced in charcoal panels with a bronze THE EXCHANGE blade.
  'The Exchange at Tower Square': {
    style: 'precast', mat: 'concrete', wall: '#d2cfc7', trim: '#dad7cf', base: '#c3bfb6', baseH: 0, frame: '#55585c', glass: '#16191c', reflect: 0.2,
    bay: 9, floorH: 4.2, winW: 7, winH: 1.3, sill: 1.6, mullX: 1, mullY: 1, band: 0, cornice: 0.6, parapet: 1.2, lit: 0.2, blinds: 0, glassType: 2,
    roof: { type: 'flat', mat: 'membrane', color: '#cbc9c3' },
    sides: { W: { mat: 'panel', wall: '#3b3e42', trim: '#3b3e42', glassType: 0, glass: '#1b1f23', winW: 8, winH: 1.6 } },
    features: [{ type: 'panel', side: 'W', t: 0.25, w: 2.2, y: 4, h: 26, d: 0.6, color: '#8a5a33' }],
    note: 'ref: sv_02/sv_03 (precast slots), sv_04 (charcoal W front, bronze sign blade), sat.',
  },
  // ============================================================ University House Midtown (2019, student housing)
  // 25-storey tower of warm grey panels with a gold-yellow stripe of panels and stacked balconies on
  // the Peachtree side, over a charcoal-brick podium with shops.
  'University House Apartments': {
    ...MIDTOWN_RESI,
    wall: '#bdb6aa', trim: '#d8d3c9', accent: '#d6a332', frame: '#3a3d40', base: '#45484b', baseMat: 'brick', baseH: 5.5,
    bay: 3.2, floorH: 3.1, winW: 1.6, winH: 1.9, sill: 0.7,
    sides: { E: { balcony: 1 } },
    note: 'ref: sv_02 (E front: gold stripe, balconies, charcoal base with shops), sv_01/sv_03, sat (tower + pool deck). Gold stripe not expressible as a stripe: accent only.',
  },
  // ============================================================ Alexan on 8th
  // Tan precast tower with stacked balconies and a blue-glass corner, on a tan two-storey base.
  'Alexan on 8th': {
    ...MIDTOWN_RESI,
    mat: 'concrete', wall: '#cdb79c', trim: '#dccab2', trimMat: 'concrete', frame: '#e4e1d9', glass: '#3e6681', reflect: 0.65,
    bay: 3.4, floorH: 3.2, groundH: 6, winW: 2.2, winH: 2.0, sill: 0.5, balcony: 1, base: '#c3a98a', baseH: 6,
    note: 'ref: sv_01/sv_02 (tan precast, balconies, blue corner glass), sv_04, sat. Blue-glass corner strip approximated by bluish glass throughout.',
  },
  // ============================================================ 759 West Peachtree (parking deck)
  // Light grey precast deck with horizontal louvred openings between flat pilasters and glazed stair towers.
  '759 West Peachtree': {
    ...DECK,
    wall: '#d4d2cc', accent: '#cbc9c3', bay: 7, winH: 1.6, sill: 1.2, pierW: 1.0, glassType: 0, glass: '#5f6265', reflect: 0.1, mullX: 1, mullY: 4,
    note: 'ref: sv_01..sv_04 (grey precast, louvred slots, glass stairs), sat (deck roof). Openings drawn as louvres rather than voids.',
  },

  // ============================================================ Scheller College of Business (2003)
  // Five storeys round a courtyard: orange-red brick over a white precast base course, grouped
  // white-framed windows, a white sunshade trellis along the top storey and the roof edge; on
  // W Peachtree (E) and the 4th St side (S) tall brick piers frame four storeys of curtain glass.
  'Scheller College of Business': {
    ...TS_BRICK,
    wall: '#a65b3d', winW: 2.2, winH: 2.1, bay: 3.4, mullX: 2, mullY: 2,
    sides: {
      E: { winW: 99, winH: 99, sill: 0, mullX: 4, mullY: 1, pierEvery: 2, pierW: 2.0, accent: '#a65b3d', frame: '#d9dcdc', glass: '#2b3b43', spandrel: 0, ground: 'same' },
      S: { winW: 99, winH: 99, sill: 0, mullX: 4, mullY: 1, pierEvery: 2, pierW: 2.0, accent: '#a65b3d', frame: '#d9dcdc', glass: '#2b3b43', spandrel: 0, ground: 'same' },
    },
    features: [
      { type: 'sign', side: 'N', t: 0.5, text: 'SCHELLER COLLEGE OF BUSINESS', y: 5.3, size: 0.8, color: '#f0ede4' },
      { type: 'ledge', y: 15.0, d: 1.4, th: 0.25, color: '#f1f1ec' },
      { type: 'louvres', side: 'N', y: 15.2, h: 3.2, d: 0.6, every: 0.45, color: '#f1f1ec', frame: '#f1f1ec' },
      { type: 'ledge', y: 19.4, d: 1.8, th: 0.3, color: '#f4f4f0' },
      { type: 'awning', side: 'N', t: 0.4, w: 9, d: 1.4, y: 3.3, drop: 0.5, color: '#1f5a3e' },
      { type: 'awning', side: 'N', t: 0.65, w: 9, d: 1.4, y: 3.3, drop: 0.5, color: '#1f5a3e' },
    ],
    note: 'ref: sv_01 (5th St front: storefronts, green awnings), sv_02 (W Peachtree: brick piers + curtain glass), sv_03 (S side), sv_04 (Spring St), sat (courtyard). Old legacy glass prow and SCHELLER lettering dropped (the prow stood on the wrong corner).',
  },
  // ============================================================ Barnes & Noble @ Georgia Tech (2003)
  // The W wing of the Scheller block on Spring St: same brick and white trellis, B&N's green awnings,
  // and the glazed stair tower with white louvre blades on the 5th / Spring corner.
  'Barnes & Noble Bookstore @ Georgia Tech': {
    ...TS_BRICK,
    wall: '#a65b3d', winW: 1.6, winH: 2.0, bay: 3.0, mullX: 2, mullY: 2,
    features: [
      { type: 'sign', side: 'N', t: 0.72, text: 'BARNES & NOBLE', y: 4.9, size: 0.75, color: '#1f5a3e', board: '#efece2' },
      { type: 'ledge', y: 15.0, d: 1.4, th: 0.25, color: '#f1f1ec' },
      { type: 'ledge', y: 19.4, d: 1.8, th: 0.3, color: '#f4f4f0' },
      { type: 'tower', from: 'ground', at: [731.5, -104.5], w: 10, d: 10, h: 23, style: 'curtain', mat: 'panel', wall: '#c9d1d3', frame: '#e8ebeb',
        glass: '#5d7a86', reflect: 0.6, bay: 1.6, floorH: 4, winW: 9, winH: 9, sill: 0, spandrel: 0, roof: { type: 'flat', color: '#e6e6e2' } },
      { type: 'louvres', at: [726, -104], w: 10, y: 6, h: 16, d: 1.0, every: 1.1, blade: 0.25, color: '#eef0ee', frame: '#eef0ee' },
      { type: 'awning', side: 'W', t: 0.3, w: 10, d: 1.4, y: 3.3, drop: 0.5, color: '#1f5a3e' },
      { type: 'awning', side: 'W', t: 0.5, w: 10, d: 1.4, y: 3.3, drop: 0.5, color: '#1f5a3e' },
      { type: 'entrance', side: 'N', t: 0.75, w: 5, h: 3.4, canopy: true },
    ],
    note: 'ref: sv_01 (glass stair tower with louvres at 5th / Spring, B&N entrance), sv_04 (Spring St front), sv_03 (S end), sat.',
  },
  // ============================================================ Georgia Tech Hotel & Conference Center (2003)
  // Eight storeys of the same orange-red brick, paired white-framed windows, white precast belt over
  // the shop storey, a white roof trellis; shops (5th St) and navy GT hotel awnings (Spring St).
  'Georgia Tech Hotel & Conference Center': {
    ...TS_BRICK,
    wall: '#a3573a', floorH: 3.4, groundH: 5.2, bay: 3.6, winW: 1.25, winH: 1.7, group: 2, gap: 0.5, sill: 0.8, mullX: 1, mullY: 2, band: 0,
    frame: '#e9e9e6', glass: '#2a3e52', reflect: 0.6,
    features: [
      { type: 'sign', side: 'N', t: 0.35, text: 'GEORGIA TECH HOTEL AND CONFERENCE CENTER', y: 5.3, size: 0.6, d: 0.18, color: '#2f3338' },
      { type: 'bands', side: 'N', y: 5.2, d: 0.4, th: 0.5, every: 99, color: '#dcd5c4' },
      { type: 'bands', side: 'E', y: 5.2, d: 0.4, th: 0.5, every: 99, color: '#dcd5c4' },
      { type: 'awning', side: 'E', t: 0.3, w: 8, d: 1.4, y: 3.4, drop: 0.5, color: '#2b3557' },
      { type: 'awning', side: 'E', t: 0.5, w: 8, d: 1.4, y: 3.4, drop: 0.5, color: '#2b3557' },
      { type: 'awning', side: 'E', t: 0.7, w: 8, d: 1.4, y: 3.4, drop: 0.5, color: '#2b3557' },
      { type: 'awning', side: 'N', t: 0.6, w: 8, d: 1.3, y: 3.4, drop: 0.5, color: '#232629' },
      { type: 'awning', side: 'N', t: 0.85, w: 7, d: 1.3, y: 3.4, drop: 0.5, color: '#1f4fb0' },
    ],
    sides: { W: { mat: 'concrete', wall: '#ddd9d0', ground: 'blank' } },
    // the mapped outline is hotel + conference centre at one height: keep it as the 4-storey
    // conference centre and stand the 8-storey hotel L (5th St and Spring St wings) on it
    height: 16,
    parts: [
      { ring: [629.2, -113.6, 688.2, -112.2, 688.3, -110.7, 698.4, -110.8, 697.6, -62, 664, -62, 663.6, -93, 629.1, -93.4], height: 34,
        features: [
          { type: 'ledge', y: 34.4, d: 2.0, th: 0.3, color: '#f2f2ee' },
          { type: 'louvres', side: 'E', y: 29.5, h: 4.4, d: 0.8, every: 0.5, color: '#f1f1ec', frame: '#f1f1ec' },
          { type: 'louvres', side: 'N', y: 29.5, h: 4.4, d: 0.8, every: 0.5, color: '#f1f1ec', frame: '#f1f1ec' },
        ] },
    ],
    note: 'ref: sv_01 (5th St shops), sv_02 (Spring St, navy awnings), sv_03 (S), sv_04 (W service side: white precast, garage door), sat (L round the courtyard).',
  },
  // ============================================================ Global Learning Center (2003)
  // Four storeys on the Connector at the 5th St Bridge: brick with white trim to 5th St, a tall glass
  // atrium with white fins on the NE corner, white precast and a curved white stair drum to the S.
  'Global Learning & Conference Center': {
    ...TS_BRICK,
    wall: '#a3573a', winW: 1.6, winH: 2.0, bay: 3.2, mullX: 2, mullY: 2,
    sides: { S: { mat: 'concrete', wall: '#e2dfd7', ground: 'blank', winW: 2.4, winH: 1.2 }, W: { mat: 'concrete', wall: '#e2dfd7' } },
    features: [
      { type: 'tower', from: 'ground', at: [618, -31], w: 16, d: 12, h: 21, style: 'curtain', mat: 'panel', wall: '#bfcacc', frame: '#e8ebeb',
        glass: '#5f7c86', reflect: 0.6, bay: 1.6, floorH: 4, winW: 9, winH: 9, sill: 0, roof: { type: 'flat', color: '#e6e6e2' } },
      { type: 'louvres', at: [618, -25], w: 15, y: 5, h: 15, d: 1.2, every: 1.4, blade: 0.2, color: '#eef0ee' },
      { type: 'ledge', y: 19.0, d: 1.4, th: 0.25, color: '#f1f1ec' },
      { type: 'awning', side: 'N', t: 0.35, w: 8, d: 1.3, y: 3.4, drop: 0.5, color: '#202326' },
    ],
    note: 'ref: sv_01 (5th St corner atrium), sv_02 (white S end, curved drum), sv_03 (from the Connector), sv_04, sat. The curved stair drum is not modelled.',
  },
  // ============================================================ The Biltmore (1924, Schultze & Weaver)
  // The old Atlanta Biltmore hotel: a long 11-storey block on W Peachtree, orange-buff brick over two
  // storeys of limestone, a columned portico on the axis of 5th St, stone trim on the top storeys,
  // blue-grey slate hips over the wings, and the two lattice radio masts (the N one carries the
  // vertical BILTMORE letters).
  'The Biltmore': {
    style: 'collegiate', mat: 'brick', wall: '#bb7650', trim: '#e3d8c2', trimMat: 'stone', base: '#ddd3c0', baseMat: 'stone', baseH: 8.5,
    frame: '#efece3', glass: '#29313a', bay: 3.0, floorH: 3.6, groundH: 5, winW: 1.15, winH: 1.8, sill: 0.85, mullX: 2, mullY: 3,
    band: 0.3, cornice: 0.9, lintel: 0.25, sillH: 0.12, parapet: 1.0, lit: 0.45, blinds: 0.5,
    roof: { type: 'flat', mat: 'membrane', color: '#c9c7c0' },
    legacy: true,
    features: [
      { type: 'portico', at: [866, -126], w: 22, d: 4, h: 9, columns: 8, color: '#e9e3d6' },
    ],
    note: 'ref: sv_04 (W front down 5th St: portico, two masts), sv_03 (from the S), sv_02 (E), sat (long wing, blue-grey hipped roofs on the S and E wings). legacy add-on kept for the masts; its BILTMORE sign is horizontal along the W edge, while the real letters run vertically up the N mast.',
  },
  '#3544136044': { hidden: true, note: 'duplicate of The Biltmore #3544136016 (same outline, other name)' },
  'Biltmore Innovation Center': {
    style: 'collegiate', mat: 'brick', wall: '#b06a47', trim: '#e3d8c2', trimMat: 'stone', base: '#ddd3c0', baseMat: 'stone', baseH: 4,
    frame: '#efece3', glass: '#29313a', bay: 3.0, floorH: 3.6, winW: 1.15, winH: 1.8, sill: 0.85, mullX: 2, mullY: 3,
    band: 0.3, cornice: 0.9, lintel: 0.25, parapet: 0, roof: { type: 'hip', mat: 'slate', color: '#6f8794', pitch: 30 },
    note: 'ref: the-biltmore sat (blue-grey hipped roof on the SE wing), sv_02 (brick service wing). Same brick as the hotel.',
  },

  // ============================================================ Norfolk Southern Headquarters (2021, Gensler)
  // Two angular towers of blue reflective glass (20 storeys on North Ave, 13 on the N half) with
  // raked corners, joined by a glazed lobby over a landscaped plaza; a charcoal metal-panel parking
  // block with scattered slot windows on W Peachtree; dark grey brick base on the Spring St side.
  'Norfolk Southern Headquarters': {
    ...MIDTOWN_GLASS,
    wall: '#4f7394', accent: '#35546f', frame: '#9aa8b3', glass: '#2f5677', reflect: 0.88, bay: 1.6, floorH: 3.9, parapet: 2.0,
    base: '#3b3d40', baseMat: 'brick', baseH: 0,
    note: 'ref: sv_02/sv_03 (blue glass towers, raked edges), sv_04 (charcoal brick base), sv_01 and sat (parking block, plaza). The raked tops are approximated as flat.',
  },
  '#5378520520': {
    style: 'metal', mat: 'panel', wall: '#45484c', trim: '#3d4044', trimMat: 'panel', frame: '#2b2d30', glass: '#121417', reflect: 0.2,
    bay: 2.6, floorH: 3.4, winW: 1.2, winH: 0.9, sill: 1.3, group: 1, mullX: 1, mullY: 1, cornice: 0.2, parapet: 1.3, lit: 0.1, blinds: 0, baseH: 0,
    roof: { type: 'flat', mat: 'concrete', color: '#8a8b8c' }, roofPlant: false,
    note: 'parking block: charcoal panels with random slot openings (sv_01, sv_04); slots made regular here.',
  },

  // ============================================================ The Standard at Atlanta (2018, student housing)
  // A 19-storey tower on the N end over a ten-storey block running S to 4th St: light grey fibre-cement
  // panels with punched windows, a glazed corner strip, timber-tone panels in the balcony recesses,
  // a dark canopy over the shops on W Peachtree; pool and amenity decks on the lower block.
  'The Standard': {
    style: 'apartments', mat: 'panel', wall: '#cdcecb', trim: '#e8e8e5', trimMat: 'panel', accent: '#a8743f', frame: '#33373b', glass: '#25313a',
    bay: 3.2, floorH: 3.2, groundH: 5.5, ground: 'storefront', winW: 1.9, winH: 2.0, sill: 0.6, mullX: 2, mullY: 1, band: 0, cornice: 0.4, parapet: 1.3,
    lit: 0.55, blinds: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#cfcfcb' },
    note: 'ref: sv_02 (E front on W Peachtree), sv_03 (lower block from the S), sv_04 (tower from the W), sat (pool deck on the lower block). Timber-tone recesses not modelled.',
  },
  '#5377702168': {
    style: 'apartments', mat: 'panel', wall: '#cdcecb', trim: '#e8e8e5', trimMat: 'panel', frame: '#33373b', glass: '#25313a',
    bay: 3.2, floorH: 3.2, groundH: 5.5, ground: 'storefront', winW: 1.9, winH: 2.0, sill: 0.6, mullX: 2, mullY: 1, cornice: 0.4, parapet: 1.3,
    lit: 0.55, blinds: 0.5, roof: { type: 'flat', mat: 'concrete', color: '#b9b7b0' }, roofPlant: false,
    features: [{ type: 'box', at: [667, 145], w: 9, d: 18, h: 0.15, color: '#59b8d8', mat: 'plain' },
      { type: 'box', at: [688, 160], w: 6, d: 30, h: 0.3, color: '#6f8f4a', mat: 'plain' }],
  },

  // ============================================================ Tower Square (Southern Bell Center, 1982, 206 m)
  // 47 storeys of white precast/granite with a deep grid of recessed windows, solid end piers at the
  // corners, a tall columned ground storey, and a louvered mechanical crown at the top.
  'Tower Square': {
    style: 'precast', mat: 'stone', wall: '#e3e1db', trim: '#e9e7e1', base: '#d6d3cb', baseH: 1.0, frame: '#3b3e42', glass: '#1c232a', reflect: 0.45,
    bay: 3.1, floorH: 4.0, groundH: 11, ground: 'arcade', winW: 2.1, winH: 1.7, sill: 1.0, mullX: 2, mullY: 1, band: 0, cornice: 0.5, lintel: 0, sillH: 0.3,
    lit: 0.3, blinds: 0.3, parapet: 1.0, roofPlant: false,
    roof: { type: 'flat', mat: 'membrane', color: '#d0cfca' },
    parts: [
      // louvered mechanical crown on the top storeys
      { inset: 0.4, minHeight: 186, height: 206, mat: 'ribbed', wall: '#d9d8d3', bay: 2.6, winW: 2.2, winH: 3.2, sill: 0.4, floorH: 4.0, glass: '#8e9195', reflect: 0.1, mullX: 1, mullY: 6, lit: 0, blinds: 0, roofPlant: false,
        ground: 'same', groundH: 0, roof: { type: 'flat', mat: 'membrane', color: '#cfcdc8' } },
    ],
    note: 'ref: sv_04 (W face: white grid of deep windows, columned base), sv_02 (E: solid corner piers), sv_01 (N: precast service podium with louvres), sat (flat roof, louvered crown visible on the S face). Crown height estimated.',
  },

  // ============================================================ Modera Midtown (2020s, 28 storeys)
  // A seven-storey liner along the Connector (white slab edges, alternating charcoal and white panels,
  // ribbon balconies), the pool deck on its N end, and the tower: a white W half with stacked
  // balconies against a charcoal E half; shops (Taco Bell) under a grey canopy on Spring St.
  '#3167401276': {
    style: 'apartments', mat: 'panel', wall: '#5a5f64', trim: '#efefeb', trimMat: 'panel', accent: '#e4e4e0', frame: '#2c2f33', glass: '#26313a',
    bay: 3.3, floorH: 3.2, groundH: 5, ground: 'storefront', winW: 2.2, winH: 2.0, sill: 0.6, band: 0.5, cornice: 0.8, parapet: 1.2, lit: 0.5, blinds: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#c6c5c0' },
    note: 'ref: sv_04 from the Connector (W liner), sv_02 (Spring St shops), sat (pool decks, tower slab).',
  },
  '#3167401284': {
    style: 'apartments', mat: 'panel', wall: '#5a5f64', trim: '#efefeb', trimMat: 'panel', frame: '#2c2f33', glass: '#26313a',
    height: 27, bay: 3.3, floorH: 3.2, winW: 2.2, winH: 2.0, sill: 0.6, band: 0.5, cornice: 0.8, parapet: 1.3,
    roof: { type: 'flat', mat: 'concrete', color: '#8fa0a8' },
    features: [{ type: 'box', at: [583, -500], w: 9, d: 7, h: 0.15, color: '#3c9ad0', mat: 'plain' }],
    note: 'map height 100 m is wrong: sat shows this is the pool deck on top of the liner block (~27 m).',
  },
  '#3167401280': {
    style: 'apartments', mat: 'panel', wall: '#33363a', trim: '#3e4246', trimMat: 'panel', frame: '#1f2225', glass: '#222b33', reflect: 0.5,
    bay: 3.2, floorH: 3.3, winW: 2.3, winH: 2.3, sill: 0.4, balcony: 1, cornice: 0.6, parapet: 2.0, lit: 0.5, blinds: 0.4,
    sides: { W: { wall: '#e9e9e5', trim: '#f2f2ee', frame: '#3a3e42' }, N: { wall: '#e9e9e5', balcony: 0 }, E: { wall: '#9d9b95', mat: 'concrete', balcony: 0 } },
    roof: { type: 'flat', mat: 'membrane', color: '#bdbcb7' },
    note: 'ref: sv_04 (two-tone tower from the W), sv_02 (grey concrete E face with balconies). Per-side colours approximate the white/charcoal split, which really runs N-S down the tower.',
  },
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
