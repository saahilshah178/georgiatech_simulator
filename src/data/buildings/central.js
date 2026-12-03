// Authored building looks: the "central" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// ---- Skiles: four white glazed-tile ribbon floors floating on pilotis over a recessed red-brick
// ground storey round a courtyard. Mapped ring: outer x -19.4..65, z 203.5..260; hole x -4..38.8, z 218.7..244.8.
const SKILES_GROUND = {
  height: 4.1, minHeight: 0,
  mat: 'brick', wall: '#8f4e3b', trim: '#cfc9bb', trimMat: 'concrete', baseH: 0.3, base: '#9a948a',
  bay: 3.2, floorH: 4.1, groundH: 0, ground: 'same', winW: 2.5, winH: 2.9, sill: 0.35, mullX: 2, mullY: 1,
  frame: '#3d4246', glass: '#1d2830', reflect: 0.4, cornice: 0, band: 0, lintel: 0, sillH: 0, parapet: 0, pierEvery: 0,
  roofPlant: false, roof: { type: 'flat', mat: 'membrane', color: '#9b9a95' },
};
const skilesCols = (side) => ({ type: 'colonnade', side, d: 1.7, h: 4.1, spacing: 7.2, colR: 0.3, color: '#ecebe6', roof: false, beam: 0.05 });

// ---- John Lewis Student Center (renovated 2022): orange-red brick blocks with a deep white precast
// band, glass ribbon groups and slot windows; Stamps Commons is a grey standing-seam metal box.
const JLSC_BRICK = {
  style: 'brick-modern',
  mat: 'brick', wall: '#c0705a', trim: '#ecebe6', trimMat: 'concrete', base: '#cfcbc2', baseMat: 'concrete', baseH: 0.6,
  bay: 6.4, floorH: 4.4, groundH: 5.0, winW: 4.2, winH: 2.6, sill: 0.9, mullX: 5, mullY: 1, group: 1,
  frame: '#3a3f44', glass: '#25323b', reflect: 0.5, band: 0, cornice: 0.5, lintel: 0, sillH: 0.08, parapet: 0.8,
  roof: { type: 'flat', mat: 'membrane', color: '#dedcd6' },
};

// ---- Van Leer (1962): concrete frame filled with pale precast screen-block grilles, red-brick end
// walls, recessed glass-block ground floor behind square columns, and the round lecture drum to the SW.
const VL_CONC = '#d4cdbe';
const VAN_LEER = {
  style: 'precast',
  mat: 'concrete', wall: VL_CONC, trim: '#ddd7ca', trimMat: 'concrete', base: '#bdb6a7', baseH: 0.3,
  // screen block: a grid of ~0.5 m cells, so one "storey" per row of cells
  bay: 0.8, floorH: 0.78, groundH: 4.6, ground: 'storefront', winW: 0.52, winH: 0.5, sill: 0.14, mullX: 1, mullY: 1,
  frame: VL_CONC, glass: '#3c3c38', reflect: 0.12, lintel: 0, sillH: 0, band: 0, cornice: 1.0, parapet: 0.5,
  lit: 0.15, blinds: 0,
  roof: { type: 'flat', mat: 'gravel', color: '#77746e' },
};
const VL_BRICK_END = { mat: 'brick', wall: '#9a5642', bay: 6, floorH: 3.9, winW: 0.01, winH: 0.01 };

// ---- Clough Commons (2011): long red-brick bar with strip windows under white sunshade blades on a
// pale stone base, a glass "lantern" at the north end, a south block with metal panels, a deep white
// roof overhang and a columned café arcade, solar panels over the bar.
const CLOUGH = {
  style: 'brick-modern',
  mat: 'brick', wall: '#a8573f', trim: '#e9e7e1', trimMat: 'concrete', base: '#cdc9c0', baseMat: 'stone', baseH: 4.6,
  bay: 2.6, floorH: 4.1, groundH: 4.8, winW: 2.1, winH: 1.55, sill: 1.1, mullX: 2, mullY: 1,
  frame: '#a9aeb1', glass: '#28343c', reflect: 0.55, band: 0, cornice: 0.3, lintel: 0, sillH: 0.06, parapet: 0.6,
  roof: { type: 'flat', mat: 'membrane', color: '#d9d8d3' },
};
const CLOUGH_GLASS = {
  style: 'curtain', mat: 'panel', wall: '#b9bec2', trim: '#c6cacc', trimMat: 'panel', base: '#cdc9c0', baseMat: 'stone', baseH: 4.6,
  bay: 1.6, floorH: 2.05, groundH: 4.6, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1, spandrel: 0,
  frame: '#aeb4b8', glass: '#55666f', reflect: 0.75, blinds: 0.05, cornice: 0.4, parapet: 0.6,
};

// ---- Price Gilbert Library (1953, rebuilt 2020): red-brick piers with tall two-storey glazing,
// white slab edges and a thin projecting flat roof; the north front is glass between white bands.
const PRICE_GILBERT = {
  style: 'brick-modern',
  mat: 'brick', wall: '#a85b43', trim: '#ecebe6', trimMat: 'concrete', base: '#d4d0c7', baseMat: 'concrete', baseH: 0.4,
  bay: 4.6, floorH: 9.6, groundH: 4.8, winW: 2.2, winH: 8.2, sill: 0.7, mullX: 2, mullY: 5,
  frame: '#4a4f53', glass: '#26323a', reflect: 0.5, band: 0.5, cornice: 0.4, lintel: 0, sillH: 0.1, parapet: 0.4,
  roof: { type: 'flat', mat: 'membrane', color: '#e3e2dd' },
};

// ---- Weber SST I and III (1960s): blank orange-brown brick boxes; the street fronts are a colonnade
// of tall white precast piers in front of dark recessed glazing, under a thin white roof edge.
const WEBER = {
  style: 'civic',
  mat: 'brick', wall: '#9d6049', trim: '#ece8de', trimMat: 'concrete', base: '#bdb6a8', baseMat: 'concrete', baseH: 1.0,
  bay: 6, floorH: 4.5, winW: 0.01, winH: 0.01, cornice: 0.7, band: 0, lintel: 0, sillH: 0, parapet: 0.3,
  roof: { type: 'flat', mat: 'membrane', color: '#e3e2dd' },
};
const WEBER_FRONT = {
  mat: 'stone', wall: '#e6e1d5', bay: 3.0, floorH: 4.4, groundH: 0, winW: 2.0, winH: 4.3, sill: 0, mullX: 1, mullY: 2,
  frame: '#2f3438', glass: '#1d262d', reflect: 0.35,
};
const weberPiers = (side, h) => ({ type: 'fins', side, spacing: 3.0, w: 0.9, d: 1.6, y: 0, h, color: '#efebe2' });

// ---- the 1920s-30s Collegiate Gothic group on North Ave / Atlantic Dr: red brick, cast-stone window
// surrounds and piers, gables with stone coping, low slate roofs
const GOTHIC = {
  style: 'collegiate',
  mat: 'brick', wall: '#93503d', trim: '#ddd5c1', base: '#c7bfad', baseH: 1.0, accent: '#ddd5c1',
  bay: 3.6, floorH: 4.0, winW: 2.2, winH: 2.4, sill: 0.9, mullX: 4, mullY: 3, band: 0.25, cornice: 0.6, lintel: 0.35, sillH: 0.15,
  pierEvery: 1, pierW: 0.55, frame: '#f1efe8', glass: '#24303a',
  roof: { type: 'hip', mat: 'slate', color: '#5c5f63', pitch: 22, rise: 3.0, overhang: 0.2 },
};

// ---- the little eateries by the Student Center: single-storey brick-and-glass pavilions under pale
// standing-seam mono-pitch roofs (sat). Walls not visible in any ref: assumed brick with shopfront glazing.
const EATERY = {
  style: 'retail',
  mat: 'brick', wall: '#a55c45', trim: '#d9d6cf', base: '#8f8a82', baseH: 0.4,
  bay: 4.2, floorH: 5, groundH: 0, ground: 'storefront', winW: 3.4, winH: 3.0, sill: 0.4, mullX: 3, mullY: 1, frame: '#3b3f43', cornice: 0.2, band: 0,
  roof: { type: 'shed', high: 'N', pitch: 7, mat: 'seam', color: '#d8dad9', overhang: 0.9 },
};

export default {
  'Flag Building (Charles A. Smithgall Jr. Building)': {
    style: 'brick-modern', height: 11,
    mat: 'brick', wall: '#b4664c', trim: '#e9e6de', base: '#c8c2b6', baseH: 0.5,
    bay: 5.0, floorH: 4.6, groundH: 0, winW: 3.8, winH: 2.0, sill: 1.0, mullX: 4, mullY: 1, frame: '#eceae4', glass: '#26323a',
    band: 0, cornice: 0.4, lintel: 0, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#e2e0da' },
    features: [
      { type: 'tower', at: [-290, 132], w: 5, d: 5, h: 2.5, style: 'blank', wall: '#cfd7cf', roof: { type: 'pyramid', h: 1.8, color: '#6f9a86', mat: 'seam' } },
      { type: 'tower', at: [-283, 132], w: 5, d: 5, h: 2.5, style: 'blank', wall: '#cfd7cf', roof: { type: 'pyramid', h: 1.8, color: '#6f9a86', mat: 'seam' } },
      { type: 'tower', at: [-283, 139], w: 5, d: 5, h: 2.5, style: 'blank', wall: '#cfd7cf', roof: { type: 'pyramid', h: 1.8, color: '#6f9a86', mat: 'seam' } },
      { type: 'entrance', side: 'S', t: 0.55, w: 5, h: 3.2 },
    ],
    note: 'ref: street view from the S across the parking lot (two storeys of orange-red brick, wide white-framed window groups, flat roof), sat (white flat roof, three green hipped roof lights near the N edge). N and W faces not seen. Map height 15.4 cut to 11 to match the two visible storeys.',
  },
  'Boggs Chemistry Building': {
    hidden: true,
    parts: [
      { ring: [-285.4, -32.0, -326.5, -32.7, -327.8, 41.4, -286.7, 41.6], height: 17,
        style: 'brick-modern', mat: 'brick', wall: '#8c4d3a', trim: '#cfc8b9', base: '#bdb5a6', baseH: 0.8,
        bay: 3.2, floorH: 4.1, winW: 1.0, winH: 2.6, sill: 0.8, mullX: 1, mullY: 2, group: 1, band: 0, cornice: 0.5, lintel: 0, frame: '#3a3f44', parapet: 1.0,
        roof: { type: 'flat', mat: 'membrane', color: '#dcdad4' }, roofPlant: false,
        features: [
          // lab exhaust ductwork on the roof
          { type: 'box', at: [-311, -6], w: 2.2, d: 50, h: 1.6, y: 0.6, color: '#c9ccce', mat: 'panel' },
          { type: 'box', at: [-294, 2], w: 2.2, d: 60, h: 1.6, y: 0.6, color: '#c9ccce', mat: 'panel' },
          { type: 'box', at: [-307, -18], w: 8, d: 16, h: 2.4, color: '#a9adb0', mat: 'ribbed' },
          { type: 'cylinder', at: [-312, -26], r: 0.7, h: 6, color: '#b9bcbe' },
          { type: 'cylinder', at: [-312, -21], r: 0.7, h: 6, color: '#b9bcbe' },
        ] },
      // brick stair/shaft towers at the four corners
      ...[[-324, -32], [-289, -32], [-324, 30], [-289, 30]].map(([x, z]) => ({ box: { at: [x, z], w: 9, d: 10 }, height: 20.5,
        style: 'brick-modern', mat: 'brick', wall: '#8c4d3a', trim: '#cfc8b9', bay: 99, winW: 0.01, winH: 0.01, cornice: 0.5, parapet: 0.6, roofPlant: false,
        roof: { type: 'flat', mat: 'membrane', color: '#dcdad4' } })),
      // lower south annex
      { ring: [-297.5, 41.9, -298.2, 79.5, -272.7, 79.9, -272.1, 41.9], height: 9,
        style: 'brick-modern', mat: 'brick', wall: '#8c4d3a', trim: '#cfc8b9', bay: 3.6, floorH: 4.3, winW: 1.6, winH: 2.0, mullX: 2, frame: '#3a3f44',
        roof: { type: 'flat', mat: 'membrane', color: '#e4e3de' } },
    ],
    note: 'ref: sat ONLY (no street view or 3D capture inside the campus block): long lab block with four corner towers standing proud of the roof and big exhaust ducts, lower white-roofed annex to the S, red-brick parapet visible at the S end. Wall material/window rhythm assumed (dark red brick, narrow vertical windows).',
  },
  'Robert H. Ferst Center for the Arts': {
    hidden: true,
    parts: [
      // backstage / scene dock
      { box: { at: [-251, 32.5], w: 27, d: 16 }, height: 15, style: 'brick-modern', mat: 'brick', wall: '#9a5340', trim: '#d4cec0', bay: 99, winW: 0.01, winH: 0.01, cornice: 0.5, parapet: 0.6, roof: { type: 'flat', mat: 'membrane', color: '#5b5a57' } },
      // fly tower with its green metal top
      { box: { at: [-251, 46.8], w: 25, d: 12.5 }, height: 24, style: 'brick-modern', mat: 'brick', wall: '#9a5340', trim: '#d4cec0', bay: 99, winW: 0.01, winH: 0.01, cornice: 0.6, parapet: 0,
        roof: { type: 'gable', mat: 'seam', color: '#6f9b8c', pitch: 14, ridge: 'short' } },
      // fan-shaped auditorium
      { ring: [-263.5, 53, -238.5, 53, -235.5, 83, -266.5, 83], height: 15, style: 'brick-modern', mat: 'brick', wall: '#9a5340', trim: '#d4cec0', bay: 99, winW: 0.01, winH: 0.01,
        band: 0.4, cornice: 0.6, parapet: 0.6, roof: { type: 'flat', mat: 'membrane', color: '#5b5a57' } },
      // glazed lobby across the south front
      { box: { at: [-251, 90.2], w: 36, d: 14.5 }, height: 10, style: 'brick-modern', mat: 'brick', wall: '#9a5340', trim: '#d4cec0', base: '#c8c1b2', baseH: 0.6,
        bay: 1.8, floorH: 5, groundH: 0, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 2, frame: '#3a3f44', glass: '#2b3842', reflect: 0.6, cornice: 0.6, parapet: 0.6,
        sides: { E: { winW: 0.01, winH: 0.01, bay: 99 }, W: { winW: 0.01, winH: 0.01, bay: 99 } },
        roof: { type: 'flat', mat: 'membrane', color: '#5b5a57' } },
      // green-roofed entrance pavilion
      { box: { at: [-251.5, 96.5], w: 10.5, d: 10 }, height: 11, style: 'curtain', bay: 1.75, floorH: 5.5, frame: '#3a3f44', glass: '#2b3842',
        roof: { type: 'gable', mat: 'seam', color: '#6f9b8c', pitch: 30, overhang: 0.6 },
        features: [{ type: 'entrance', side: 'S', w: 5, h: 3.6 }] },
    ],
    note: 'ref: sat ONLY: rebuilt as scene dock, fly tower with a green metal top, fan-shaped auditorium, glazed lobby and a green-roofed entrance pavilion on the S (Campus side). Red brick and the glass lobby are from general knowledge of the building, not checked against a photo.',
  },
  'Bunger-Henry Building': {
    style: 'midcentury',
    mat: 'brick', wall: '#94543f', bay: 3.4, floorH: 4.0, winW: 9, winH: 1.6, sill: 1.0, mullX: 3, pierEvery: 1, pierW: 0.5, accent: '#94543f',
    trim: '#e2dfd8', cornice: 0.6, frame: '#a9adb0',
    roof: { type: 'flat', mat: 'membrane', color: '#dad8d1' }, roofPlant: false,
    features: [
      { type: 'box', at: [-160, 3], w: 10, d: 22, h: 4.5, color: '#c7cacb', mat: 'ribbed' },
      { type: 'box', at: [-160, -13], w: 13, d: 7, h: 3.5, color: '#55575a', mat: 'panel' },
      { type: 'box', at: [-160, 19], w: 13, d: 7, h: 3.5, color: '#55575a', mat: 'panel' },
      { type: 'louvres', side: 'S', w: 40, y: 4, h: 12, d: 0.8, every: 0.6, color: '#d7d9da' },
    ],
    note: 'ref: sat ONLY: flat white roof with a ribbed metal penthouse between two dark plant enclosures, a fine pale screen along the S edge. Brick strip-window walls assumed (1960s), not checked against a photo.',
  },
  'Manufacturing Related Disciplines Complex': {
    style: 'precast',
    mat: 'concrete', wall: '#cdbb9b', trim: '#ddd0b6', base: '#b8a98c', baseH: 0.6, accent: '#cdbb9b',
    bay: 3.4, floorH: 4.2, winW: 9, winH: 1.5, sill: 1.1, mullX: 3, band: 0.3, cornice: 0.8, frame: '#4a4f53', glass: '#26323a', reflect: 0.55,
    roof: { type: 'flat', mat: 'membrane', color: '#5d5c59' },
    note: 'ref: sat (cross-shaped blocks with round drum towers on the corners, dark flat roofs, plant along the spine), street view from the E lot shows a tan curved wall with a dark window band in the distance. Drums kept at full height as mapped (on the sat they look slightly lower with railings).',
  },
  'Jesse W. Mason Building': {
    style: 'brick-modern', height: 17,
    mat: 'brick', wall: '#9a5741', trim: '#cbc4b5', base: '#b7b0a2', baseH: 0.8,
    bay: 7.5, floorH: 4.2, winW: 0.9, winH: 3.0, sill: 0.6, group: 2, gap: 1.2, mullX: 1, mullY: 2, band: 0, cornice: 0.4, lintel: 0, frame: '#3a3f44', parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#e1dfd9' },
    features: [{ type: 'box', at: [-210, -103], w: 9, d: 14, h: 3.5, color: '#d8d6d0', mat: 'panel' }],
    note: 'ref: street view N (tall nearly blank red-brick walls in Flemish-free stretcher bond, a recessed brick service court), sat (white roofs, W block plus E wing). Window slots assumed sparse.',
  },
  'Joseph M. Pettit Microelectronics Research Center': {
    style: 'brick-modern',
    mat: 'brick', wall: '#9b5642', trim: '#d5cfc2', base: '#bdb6a8', baseH: 0.8,
    bay: 4, floorH: 4.6, winW: 2.4, winH: 2.0, sill: 1.0, mullX: 3, mullY: 1, band: 0.3, cornice: 0.5, frame: '#3a3f44',
    roof: { type: 'flat', mat: 'gravel', color: '#77756f' }, roofPlant: false,
    features: [
      // teal metal roof monitors
      { type: 'box', at: [-84.5, -97.5], w: 5.5, d: 24, h: 2.6, color: '#5d9fb3', mat: 'seam' },
      { type: 'box', at: [-95.7, -97.5], w: 14, d: 4.6, h: 2.4, color: '#5d9fb3', mat: 'seam' },
      { type: 'box', at: [-95.2, -127.6], w: 15, d: 5, h: 2.4, color: '#5d9fb3', mat: 'seam' },
      { type: 'box', at: [-83, -127], w: 6.5, d: 4.5, h: 2.4, color: '#5d9fb3', mat: 'seam' },
      { type: 'box', at: [-70, -104], w: 10, d: 26, h: 3.0, color: '#a9adb0', mat: 'ribbed' },
    ],
    note: 'ref: sat (stepped dark gravel roofs with teal metal roof monitors, clean-room plant on the E), street view E shows only planting. Brick walls assumed, not checked against a photo.',
  },
  'The Pavilion': { ...EATERY, height: 6.5, note: 'ref: sat only (two pale standing-seam mono-pitch roofs). Walls assumed.' },
  "Dunkin'": { ...EATERY, height: 5.5, note: 'ref: sat only (shares a standing-seam roof with Jimmy John\'s, patio with umbrellas on the W). Walls assumed.' },
  "Jimmy John's": { ...EATERY, height: 5.5, note: 'ref: sat only. Walls assumed.' },
  'Lamar Allen Sustainable Education Building': {
    style: 'midcentury', height: 13,
    mat: 'brick', wall: '#93533f', bay: 3.6, floorH: 4.0, winW: 2.4, winH: 1.8, pierEvery: 0, mullX: 2,
    roof: { type: 'flat', mat: 'gravel', color: '#a39a86' },
    note: 'ref: sat only (plain flat gravel roof, three small plant boxes). Brick midcentury walls assumed from the campus context.',
  },
  'Student Center Parking Deck': {
    style: 'deck',
    height: 12.5,
    wall: '#c9c4b8', accent: '#bdb8ac', floorH: 3.1, bay: 8.5, winH: 1.7, sill: 1.15,
    features: [{ type: 'ledge', y: 12.5, d: 0.3, th: 0.9, color: '#d0cbc0', mat: 'concrete' }],
    note: 'ref: street views S/W/SE (open concrete deck, pale spandrel bands and slim railings, about four levels), sat (flat deck roof with stalls).',
  },
  'Hampton Inn Atlanta-Georgia Tech Downtown': {
    style: 'apartments',
    height: 21,
    mat: 'stucco', wall: '#cdbd9f', trim: '#e2d8c4', base: '#7d5d43', baseMat: 'stucco', baseH: 4.0,
    bay: 3.6, floorH: 2.95, groundH: 4.2, ground: 'storefront', winW: 1.2, winH: 1.5, sill: 0.8, mullX: 1, mullY: 2,
    pierEvery: 3, pierW: 0.9, accent: '#d9cbb0', band: 0, cornice: 0.8, frame: '#ece6da', balcony: 0,
    roof: { type: 'hip', mat: 'membrane', color: '#cdb996', pitch: 18, rise: 3 },
    features: [{ type: 'canopy', side: 'S', t: 0.5, w: 10, d: 6, y: 4, color: '#cdbd9f', posts: 2 }],
    note: 'ref: street views N/E/S/W (tan EIFS hotel, seven storeys of small punched windows between shallow pilasters, dark brown ground storey, porte-cochère), sat (pale hipped roof). Map height 12 m was too low.',
  },
  'Wells Fargo': {
    style: 'retail',
    height: 6,
    mat: 'stucco', wall: '#f0eeea', trim: '#c8102e', trimMat: 'plain', base: '#d8d5cf', baseH: 0.4,
    bay: 4.5, floorH: 6, groundH: 0, winW: 2.4, winH: 2.6, sill: 0.6, mullX: 2, mullY: 1, cornice: 1.0, band: 0, frame: '#4a4d50',
    features: [{ type: 'canopy', side: 'S', t: 0.6, w: 12, d: 8, y: 4.2, color: '#f0eeea', posts: 2 }],
    note: 'ref: street views N/W (single-storey white bank, red sign band along the top, drive-through canopy), sat.',
  },
  'Reck Garage': {
    style: 'metal',
    height: 4.2,
    mat: 'panel', wall: '#c9cdd0', bay: 2.5, floorH: 4.2, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1,
    glass: '#3c4a53', reflect: 0.6, frame: '#9aa0a4', cornice: 0, parapet: 0,
    roof: { type: 'flat', mat: 'seam', color: '#2f3946' },
    features: [{ type: 'ledge', y: 4.4, d: 3.2, th: 0.45, color: '#e9eaea' }],
    note: 'ref: GT photo + street views (glass-and-panel pavilion for the Ramblin\' Wreck under a thin white cantilevered roof, solar panels on top per sat).',
  },
  'John and Joyce Caddell Building': {
    style: 'brick-modern',
    mat: 'brick', wall: '#9c5440', bay: 4, floorH: 4.4, winW: 2.6, winH: 2.2, mullX: 3,
    roof: { type: 'shed', high: 'W', pitch: 6, mat: 'seam', color: '#d9dcdd' },
    note: 'ref: sat (pale standing-seam metal roof), street view E (red brick wall). Windows not visible in refs: assumed.',
  },
  'Engineering Science and Mechanics Building': {
    ...GOTHIC, height: 12.5,
    features: [
      { type: 'portal', side: 'E', t: 0.82, w: 4.6, h: 5.2, d: 0.8, open: 2.2, arch: 0.6, color: '#ddd5c1' },
      { type: 'gablet', side: 'E', t: 0.92, w: 9, h: 4, coping: '#ddd5c1' },
    ],
    note: 'ref: street views E (red brick, cast-stone piers framing three floors of multi-pane steel windows, Tudor-arched stone entrance under a coped gable), N, S, W. Low slate roof assumed hipped.',
  },
  'Daniel Guggenheim School of Aerospace Engineering': {
    ...GOTHIC, wall: '#a0604c', height: 11, pierEvery: 0, mullY: 4,
    roof: { type: 'gable', mat: 'slate', color: '#5c5f63', pitch: 32, rise: 5, overhang: 0.2 },
    features: [
      { type: 'portal', side: 'S', t: 0.5, w: 5, h: 6, d: 1.0, open: 2.4, arch: 0.8, color: '#e1dac8' },
      { type: 'gablet', side: 'E', t: 0.3, w: 8, h: 4.5, coping: '#e1dac8' },
      { type: 'gablet', side: 'N', t: 0.7, w: 8, h: 4.5, coping: '#e1dac8' },
    ],
    note: 'ref: street views S (1930 red-pink brick, limestone-trimmed windows, round-arched stone entrance, dormered slate roof), E, N, W (coped gables, later stair addition). gt_01 is a rendering of a proposed building, not used.',
  },
  'Montgomery Knight Building': {
    style: 'brick-modern', height: 16,
    mat: 'brick', wall: '#a35f45', trim: '#ece8de', base: '#cfc9bc', baseH: 0.6,
    bay: 6, floorH: 4.0, winW: 1.2, winH: 2.2, sill: 1.0, mullX: 1, mullY: 2, band: 0, cornice: 0.5, lintel: 0, sillH: 0.1, frame: '#3b4045',
    sides: { W: { winW: 0.01, winH: 0.01 } },
    features: [
      { type: 'panel', side: 'N', t: 0.5, w: 2.6, y: 4.2, h: 11, color: '#26323a', mat: 'glass', frame: '#ece8de', mullX: 1, mullY: 4 },
      { type: 'entrance', side: 'N', t: 0.5, w: 6, h: 3.4, canopy: { color: '#e5e0d4', d: 3 } },
      { type: 'fins', side: 'W', spacing: 2.6, w: 1.2, d: 0.6, y: 9.5, h: 4, color: '#ece8de' },
      { type: 'ledge', side: 'W', y: 9.5, d: 0.5, th: 0.6, color: '#ece8de' },
    ],
    note: 'ref: street views N (1960s plain brick block, central glazed stair strip over a canopied entrance), W (brick wall in a white precast frame topped by a row of precast fins). E/S views show the neighbouring ESM building.',
  },
  'Weber Space Science and Technology Building I': {
    ...WEBER, height: 15,
    sides: { W: WEBER_FRONT, S: WEBER_FRONT },
    features: [weberPiers('W', 15), weberPiers('S', 15), { type: 'ledge', y: 15, d: 2.0, th: 0.7, color: '#efebe2' }, { type: 'entrance', side: 'W', t: 0.5, w: 4, h: 3.4 }],
    note: 'ref: street views W/S (tall white precast piers over dark glazing, the W wall stepped in plan as on the sat), N/E (blank orange-brown brick over a concrete base). The serrated W wall comes from the mapped outline.',
  },
  'Weber Space Science & Technology Building III': {
    ...WEBER, height: 17.5,
    sides: { W: WEBER_FRONT },
    features: [weberPiers('W', 17.5), { type: 'ledge', y: 17.5, d: 2.0, th: 0.7, color: '#efebe2' }, { type: 'box', at: [10, 345], w: 8, d: 6, h: 3.5, color: '#a8623f', mat: 'brick' }],
    note: 'ref: street views N (blank brick wall with a raised brick plant box), S (brick wall framed by white piers), W (white pier colonnade). Same family as Weber I.',
  },
  'John Saylor Coon Building': {
    style: 'collegiate',
    height: 13,
    mat: 'brick', wall: '#8e4a39', trim: '#d8d0bd', base: '#b9b1a1', baseH: 0.9,
    bay: 3.4, floorH: 4.2, winW: 1.9, winH: 2.6, sill: 0.9, mullX: 4, mullY: 4, band: 0, cornice: 0.5, lintel: 0.3,
    frame: '#f0eee6', glass: '#24303a',
    roof: { type: 'hip', mat: 'slate', color: '#5f6164', pitch: 18, rise: 3.5, overhang: 0.3 },
    features: [{ type: 'entrance', side: 'E', t: 0.5, w: 3, h: 3.2, surround: '#d8d0bd' }],
    note: 'ref: street views N/E/S (1920 red brick, three storeys of large multi-pane steel/wood windows, stone sill line, low slate roofs), sat (long N-S ranges under pitched grey roofs). Hip roofs on the complex mapped outline approximate the real gabled ranges.',
  },
  'Architecture West': {
    style: 'brutalist',
    height: 13.5,
    mat: 'concrete', wall: '#cdc8bb', trim: '#d6d1c5', accent: '#c4bfb2', base: '#b9b4a8', baseH: 0,
    bay: 7.2, floorH: 4.3, winW: 9, winH: 2.9, sill: 0.75, mullX: 4, mullY: 2, pierEvery: 1, pierW: 0.7,
    frame: '#3a3f43', glass: '#26323a', reflect: 0.5, cornice: 0.9, parapet: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#e2e1dc' },
    features: [
      { type: 'ledge', y: 4.3, every: 4.3, top: 9, d: 1.4, th: 0.4, color: '#d6d1c5', mat: 'concrete' },
      { type: 'ledge', y: 13.5, d: 1.4, th: 0.9, color: '#d6d1c5', mat: 'concrete' },
      { type: 'entrance', side: 'S', t: 0.55, w: 5, h: 3.2 },
      { type: 'entrance', side: 'N', t: 0.75, w: 5, h: 3.2 },
    ],
    note: 'ref: street views S/E/N (1952 concrete frame: three storeys of recessed glass bands between projecting slab edges and concrete piers, white tile end walls), sat. The raised roof light visible on the sat is not modelled.',
  },
  'Price Gilbert Memorial Library': {
    hidden: true,
    parts: [
      { box: { at: [65.8, 145.3], w: 55.2, d: 35.4 }, height: 14.4, ...PRICE_GILBERT,
        sides: { N: { bay: 1.8, floorH: 4.8, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 2, frame: '#3f4449', glass: '#2c3a43', reflect: 0.65 } },
        features: [
          { type: 'ledge', y: 14.4, d: 1.3, th: 0.45, color: '#efeeea' },
          { type: 'ledge', side: 'N', y: 4.8, every: 4.8, top: 10, d: 0.7, th: 0.5, color: '#efeeea' },
          { type: 'ledge', side: 'S', y: 4.9, d: 1.0, th: 0.35, color: '#efeeea' },
          { type: 'entrance', side: 'N', t: 0.3, w: 7, h: 3.6 },
          { type: 'entrance', side: 'S', t: 0.55, w: 5, h: 3.4 },
        ] },
      { box: { at: [64.5, 144.3], w: 37.8, d: 15 }, minHeight: 14.4, height: 18.5, style: 'metal', mat: 'panel', wall: '#cfccc5',
        bay: 99, winW: 0.01, winH: 0.01, cornice: 0.2, parapet: 0.3, roofPlant: false, roof: { type: 'flat', mat: 'membrane', color: '#e3e2dd' } },
      // low glazed link to Crosland Tower
      { box: { at: [99.5, 155], w: 13, d: 17 }, height: 9.5, ...PRICE_GILBERT, floorH: 4.7, groundH: 0, bay: 1.8, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 2, roofPlant: false },
    ],
    note: 'Footprint split from sat: main block 55x35 + roof penthouse + link to Crosland. ref: street views of N front (glass between white slab bands, brick end piers, glass bridge), S front (brick piers, tall windows, thin white roof edge). Storey heights estimated.',
  },

  'G. Wayne Clough Undergraduate Learning Commons': {
    hidden: true,
    ...CLOUGH,
    parts: [
      // the long bar: east face on the service drive, west face over the garden
      { box: { at: [19.5, 117], w: 23, d: 80 }, height: 22.5, ...CLOUGH, ground: 'blank',
        roof: { type: 'flat', mat: 'seam', color: '#34404d' }, roofPlant: false, // solar array
        features: [
          { type: 'ledge', side: 'E', y: 6.55, every: 4.1, top: 19, d: 0.9, th: 0.08, color: '#eeede9' },
          { type: 'ledge', side: 'W', y: 6.55, every: 4.1, top: 19, d: 0.9, th: 0.08, color: '#eeede9' },
        ] },
      // metal-clad top storey of the bar (set back slightly)
      { box: { at: [19.5, 117], w: 22, d: 78 }, minHeight: 22.5, height: 25.5, style: 'metal', mat: 'panel', wall: '#b4b9bc',
        bay: 99, winW: 0.01, winH: 0.01, parapet: 0.2, cornice: 0.2, roofPlant: false, roof: { type: 'flat', mat: 'seam', color: '#34404d' } },
      // glass lantern + stair towers at the north end, on a stone base
      { box: { at: [15.5, 67], w: 33, d: 20 }, height: 25, ...CLOUGH_GLASS,
        nameplate: 'CLOUGH UNDERGRADUATE LEARNING COMMONS',
        features: [{ type: 'entrance', side: 'N', t: 0.6, w: 6, h: 3.6 }, { type: 'box', at: [20, 66], w: 16, d: 10, h: 3, color: '#b4b9bc', mat: 'panel' }] },
      // south block: brick and silver metal screens, glazed top floor, upswept white roof, café arcade
      { box: { at: [9, 147.5], w: 44, d: 36 }, height: 20, ...CLOUGH, ground: 'storefront', baseH: 0.4,
        roof: { type: 'shed', high: 'S', pitch: 6, mat: 'seam', color: '#e6e6e3', overhang: 1.5 },
        features: [
          { type: 'louvres', side: 'S', w: 24, y: 5.2, h: 11, d: 1.0, vertical: true, every: 0.45, color: '#c3c8cb', frame: '#aeb3b7' },
          { type: 'colonnade', side: 'S', d: 2.4, h: 4.8, spacing: 6, colR: 0.4, color: '#cfccc5', roofColor: '#e9e8e4' },
          { type: 'entrance', side: 'S', t: 0.3, w: 6, h: 3.4 },
          { type: 'entrance', side: 'W', t: 0.5, w: 6, h: 3.4, canopy: true },
        ] },
      // west wing on the Tech Green walk: two brick strip-window floors over a recessed, columned ground
      // floor, with a roof garden of trees; white-roofed light monitors stand behind it
      { box: { at: [-4.2, 101], w: 24.4, d: 56 }, height: 12.5, ...CLOUGH, baseH: 0, groundH: 4.5, ground: 'storefront', glass: '#1f2a31', floorH: 4.0,
        roofPlant: false, parapet: 1.1,
        roof: { type: 'flat', mat: 'sedum', color: '#5e7f3e' },
        features: [
          { type: 'ledge', side: 'W', y: 7.2, every: 4.0, top: 12, d: 0.9, th: 0.08, color: '#eeede9' },
          { type: 'colonnade', side: 'W', d: 1.2, h: 4.5, spacing: 7, colR: 0.35, color: '#d9d7d1', roof: false, beam: 0.05 },
          ...[[-12, 78], [-6, 80], [-12, 92], [-5, 97], [-12, 106], [-5, 110], [-12, 120], [-5, 124], [-9, 86], [-9, 115]].map(([x, z], i) =>
            ({ type: 'dome', at: [x, z], free: true, r: 2.6 + (i % 3) * 0.4, h: 2.8, y: 2.2, color: i % 2 ? '#4a6e32' : '#557a38', mat: 'plain' })),
          { type: 'box', at: [4, 86], w: 9, d: 11, h: 4.5, color: '#e4e4e1', mat: 'seam' },
          { type: 'box', at: [4, 112.5], w: 9, d: 11, h: 4.5, color: '#e4e4e1', mat: 'seam' },
        ] },
    ],
    note: 'Footprint rebuilt from sat into bar (solar roof), N glass lantern, S block, W garden podium. ref: street views of the E face (brick strip windows with white blades on a stone base, metal top), N face (glass curtain wall over stone base), S face (brick + silver panels, café arcade), a terrace under the white roof slab. Photogrammetry obliques (W, S): W wing = 2 brick strip floors over a columned recessed ground floor with a tree-planted roof garden; light monitors; S block with silver vertical screens and upswept white roof. Replaces the old campus.js add-on (canopy + roof planters).',
  },

  'Van Leer Building': {
    hidden: true,
    ...VAN_LEER,
    parts: [
      { box: { at: [-59.55, -31.3], w: 58.5, d: 56 }, height: 20, ...VAN_LEER,
        sides: { E: VL_BRICK_END, W: VL_BRICK_END },
        features: [
          { type: 'ledge', y: 8.5, every: 3.9, top: 20.1, d: 0.3, th: 0.35, color: '#c8c1b1', mat: 'concrete' }, // floor slabs edge
          { type: 'fins', side: 'S', spacing: 8.3, w: 0.7, d: 0.5, y: 4.6, h: 15.4, color: '#cfc8b8' },
          { type: 'fins', side: 'N', spacing: 8.3, w: 0.7, d: 0.5, y: 4.6, h: 15.4, color: '#cfc8b8' },
          { type: 'ledge', y: 4.6, d: 0.6, th: 0.9, color: '#cfc8b8', mat: 'concrete' },
          { type: 'entrance', side: 'S', t: 0.35, w: 5, h: 3.4 },
          { type: 'dome', at: [-60.2, -16.7], r: 2.2, h: 1.2, color: '#f2f2ef', mat: 'plain' },
        ] },
      { box: { at: [-59.9, -49.6], w: 40, d: 19.5 }, minHeight: 20, height: 24.2, style: 'precast', mat: 'concrete', wall: '#cfc8ba',
        bay: 4, floorH: 4.2, winW: 2.6, winH: 1.2, sill: 2.0, roofPlant: true, parapet: 0.4, cornice: 0.4, roof: { type: 'flat', mat: 'gravel', color: '#7d7a73' } },
      { box: { at: [-81.3, 3.2], w: 10, d: 13.5 }, height: 7.5, ...VAN_LEER, roofPlant: false },
      // lecture drum: brick lower wall under a deep white band
      { circle: { at: [-81.6, 22.2], r: 12.4, n: 32 }, height: 11, style: 'precast', mat: 'brick', wall: '#9b5541',
        trim: '#ecebe5', trimMat: 'plain', bay: 99, winW: 0.01, winH: 0.01, cornice: 3.2, corniceProj: 0.15, parapet: 0.3, baseH: 0.4,
        roofPlant: false, roof: { type: 'flat', mat: 'membrane', color: '#e3e2dd' } },
    ],
    note: 'Footprint split from sat: square main block, N roof penthouse, link, round lecture hall. ref: street views of the E/S faces (screen-block grille panels between concrete piers, brick end walls, columned ground floor), sat. Which faces carry grilles vs brick is partly assumed (N and W faces not in refs).',
  },

  'John Lewis Student Center': {
    hidden: true,
    ...JLSC_BRICK,
    parts: [
      // north block (dining, Burdell's side), facing the Campanile plaza on its east
      { box: { at: [-215.1, 164.5], w: 42, d: 59 }, height: 13.5, ...JLSC_BRICK,
        sides: { W: { winW: 0.6, winH: 3.0, group: 2, gap: 0.8, bay: 4.2 } },
        features: [
          { type: 'ledge', side: 'E', y: 5.6, d: 1.8, th: 1.1, color: '#f4f3ef' },
          { type: 'ledge', side: 'N', y: 5.6, d: 1.4, th: 1.1, color: '#f4f3ef' },
          { type: 'entrance', side: 'E', t: 0.55, w: 6, h: 3.4, canopy: true },
          { type: 'entrance', side: 'N', t: 0.5, w: 5, h: 3.4 },
        ] },
      { box: { at: [-220, 182], w: 20, d: 22 }, minHeight: 13.5, height: 17, style: 'metal', mat: 'ribbed', wall: '#d9d9d5', bay: 99, winW: 0.01, winH: 0.01, roofPlant: false, parapet: 0.2, roof: { type: 'flat', mat: 'membrane', color: '#d9d8d3' } },
      // south-west block (2 tall storeys, white band)
      { box: { at: [-217.6, 205.4], w: 37.2, d: 22.8 }, height: 12.5, ...JLSC_BRICK,
        features: [{ type: 'ledge', side: 'S', y: 5.6, d: 0.8, th: 1.4, color: '#ecebe6' }] },
      // Penny and Roe Stamps Student Center Commons: grey vertical-seam metal, tall two-storey windows
      { box: { at: [-170.8, 210.6], w: 56.6, d: 32.8 }, height: 15.5,
        style: 'metal', mat: 'ribbed', wall: '#80848a', trim: '#6c7075', trimMat: 'panel', base: '#b5b1a8', baseMat: 'concrete', baseH: 0.4,
        bay: 7.2, floorH: 10.5, groundH: 5.0, ground: 'storefront', winW: 2.6, winH: 8.6, sill: 0.9, mullX: 2, mullY: 4,
        frame: '#2d3135', glass: '#26323a', reflect: 0.55, cornice: 0.3, parapet: 0.4,
        roof: { type: 'flat', mat: 'membrane', color: '#dcdad4' },
        features: [
          { type: 'entrance', side: 'N', t: 0.25, w: 7, h: 3.8 },
          { type: 'ledge', side: 'N', y: 10.3, d: 2.4, th: 0.5, color: '#5d6166' },
          { type: 'box', at: [-172.8, 208.5], w: 19, d: 15, h: 3.6, color: '#dcdcd8', mat: 'panel' },
          { type: 'cylinder', at: [-188, 232.6], on: 'ground', r: 2.6, h: 8.5, color: '#c6c9cb', mat: 'ribbed' }, // rainwater cistern
        ] },
    ],
    note: 'Footprint rebuilt from sat: brick N block 42x59 (+ roof penthouse), brick SW block, grey Stamps Commons SE block. ref: GT news photos 2022 (brick + white band, grey metal commons facing the Campanile), street view from S (Burdell\'s brick, grey commons, silo). Window counts approximate; NW corner open stair/terrace of the commons not modelled.',
  },

  'William Vernon Skiles Building': {
    style: 'midcentury',
    minHeight: 4.2, height: 19,
    mat: 'block', wall: '#f2f0ea', jointTone: 0.7, jointK: 0.2, trim: '#ecebe5', trimMat: 'plain',
    base: '#e4e2da', baseH: 0, accent: '#e4e2da',
    bay: 1.6, floorH: 3.7, groundH: 4.2, winW: 9, winH: 2.05, sill: 1.05, mullX: 1, mullY: 1,
    pierEvery: 0, band: 0, cornice: 0.45, lintel: 0, sillH: 0.06,
    frame: '#8d9295', glass: '#323d42', reflect: 0.45, blinds: 0.15, parapet: 0.35,
    roof: { type: 'flat', mat: 'membrane', color: '#8f8e89' },
    features: [
      { type: 'ledge', y: 19.0, d: 0.7, th: 0.45, color: '#ecebe6' }, // thin projecting roof fascia
    ],
    parts: [
      { box: { at: [22.8, 212.35], w: 79.4, d: 12.7 }, ...SKILES_GROUND, features: [skilesCols('N'), { type: 'entrance', side: 'N', t: 0.62, w: 6, h: 3.2 }] },
      { box: { at: [22.8, 251.15], w: 79.4, d: 12.7 }, ...SKILES_GROUND, features: [skilesCols('S')] },
      { box: { at: [-10.45, 231.75], w: 12.9, d: 26.1 }, ...SKILES_GROUND, features: [skilesCols('W')] },
      { box: { at: [50.65, 231.75], w: 23.7, d: 26.1 }, ...SKILES_GROUND, features: [skilesCols('E')] },
    ],
    note: 'ref: street view of the N front (white glazed-tile spandrels, 4 continuous ribbon floors cantilevered over round pilotis, recessed red-brick ground floor), sat (courtyard, flat roof). Pilotis assumed on all four sides; S/E/W not visible in refs (construction fencing).',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
