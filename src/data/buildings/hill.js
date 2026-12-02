// Authored building looks: the "hill" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

// Shared palette for the 1888-1920s Hill: red-orange brick, white-painted / limestone trim,
// rusticated grey granite basements, blue-grey slate.
const BRICK = '#9c4634';
const TRIM = '#e8e2d2';
const GRANITE = '#aaa59b';
const SLATE = '#5f676e';

export default {
  // ---------------------------------------------------------------------------------------------
  'Lettie Pate Whithead Evans Administration Building': {
    style: 'collegiate',
    mat: 'brick', wall: BRICK, trim: TRIM, trimMat: 'stone', base: '#77726c', baseMat: 'rubble', baseH: 2.4,
    frame: '#efeadc', glass: '#26323b', reflect: 0.35,
    height: 12.8, floorH: 4.2, bay: 3.3, winW: 1.25, winH: 2.5, sill: 0.95, mullX: 2, mullY: 2,
    band: 0.22, cornice: 0.3, lintel: 0.28, sillH: 0.14,
    roof: { type: 'flat', mat: 'slate', color: SLATE },
    parts: [
      // top storey with round-headed windows under the slate hip roofs
      { inset: 0, minHeight: 12.8, height: 17.2, baseH: 0, arch: 1, winH: 2.4, sill: 0.8, cornice: 0.8, band: 0,
        roof: { type: 'hip', mat: 'slate', color: SLATE, pitch: 32, overhang: 0.5 } },
      // the octagonal bay on the east front, rising a storey higher under its own steep roof
      { ring: [184.1, 365.3, 187.5, 365.4, 189.6, 363.4, 189.6, 360.5, 187.6, 358.5, 184.1, 358.5],
        height: 20.5, bay: 2.2, winW: 1.1, arch: 0.5, cornice: 0.7,
        roof: { type: 'pyramid', mat: 'slate', color: SLATE, pitch: 55, overhang: 0.4 } },
    ],
    features: [
      // entrance porch at the foot of the tower: two brick arches over granite steps
      { type: 'portal', at: [166.6, 374], w: 7.6, d: 3.6, h: 5.2, open: 3.4, arch: 1, spring: 2.6, color: BRICK, mat: 'brick', trim: TRIM },
      { type: 'steps', at: [166.6, 374], w: 6 },
      // the deep round-arched brick porch on the west front
      { type: 'portal', at: [151.3, 356], w: 4.6, d: 2.2, h: 5.6, open: 2.8, arch: 1, spring: 3.0, color: BRICK, mat: 'brick', trim: TRIM, y: 1.2 },
      { type: 'steps', at: [151.3, 356], w: 4 },
      // gables over the wings
      { type: 'gablet', side: 'W', t: 0.5, w: 9, h: 4.2, d: 5 },
      { type: 'gablet', side: 'S', t: 0.18, w: 8, h: 3.8, d: 5 },
      { type: 'gablet', side: 'N', t: 0.35, w: 9, h: 4.2, d: 5 },
      { type: 'chimney', at: [160, 352], w: 1.2, d: 1.2, h: 3 },
      { type: 'chimney', at: [178, 345], w: 1.2, d: 1.2, h: 3 },
    ],
    note: 'ref: street views N/E/S/W, g3d (tech-tower folder), satellite. Dark fieldstone basement, 3 storeys of 1-over-1 sashes with white belts, round-headed top floor, slate hips, octagonal E bay. Tower itself is the legacy model.',
  },

  // The tower itself keeps the hand-built model (TECH letters you can steal, spire, pinnacles):
  // the spec cannot do letters or the pinnacles, and the gameplay hangs off it.
  'Tech Tower': {
    legacy: true,
    style: 'collegiate', mat: 'brick', wall: BRICK, trim: TRIM, roof: { type: 'flat', mat: 'slate', color: SLATE },
    note: 'legacy model kept: it has the four TECH signs, gables, pinnacles and the slate spire (sv S/E).',
  },

  // ---------------------------------------------------------------------------------------------
  // 1968 library tower, re-skinned 2019: E, W and N are sheer orange-red brick slabs split by
  // recessed dark-grey slots; the S front is glass behind full-height panels of pale aluminium
  // louvres, over a glazed ground floor with a pale precast surround and a cantilevered soffit.
  'Dorothy Murray Crosland Tower': {
    style: 'brick-modern',
    mat: 'brick', wall: '#c8774f', trim: '#d8d3c8', trimMat: 'concrete', base: '#d6d0c3', baseMat: 'concrete', baseH: 1.2,
    floorH: 4.0, groundH: 5.5, bay: 99, winW: 0.01, winH: 0.01, cornice: 0.4, band: 0, parapet: 1.2,
    roof: { type: 'flat', mat: 'membrane', color: '#c9c8c2' },
    parts: [
      // the brick core rises a storey above the corner slabs
      { box: { at: [123.6, 165.5], w: 14, d: 22 }, minHeight: 37.9, height: 42.5, parapet: 0.6, bay: 99, winW: 0.01, winH: 0.01,
        sides: {}, features: [{ type: 'louvres', side: 'S', w: 6, y: 38.6, h: 3.2, d: 0.3, every: 0.35, color: '#d7dadb' }] },
    ],
    sides: {
      S: { style: 'curtain', wall: '#3f4a52', glass: '#2d3b45', frame: '#9aa3a8', bay: 1.6, floorH: 4.0, groundH: 5.5,
        ground: 'storefront', spandrel: 2, accent: '#46525a', reflect: 0.5 },
    },
    features: [
      // louvre screens on the three south faces
      { type: 'louvres', at: [111.5, 183.2], w: 9.6, y: 6.2, h: 31, d: 0.9, every: 0.8, color: '#e2e4e3', frame: '#c9ced1' },
      { type: 'louvres', at: [123.4, 185.8], w: 9.6, y: 6.2, h: 31, d: 0.9, every: 0.8, color: '#e2e4e3', frame: '#c9ced1' },
      { type: 'louvres', at: [135.3, 183.5], w: 9.6, y: 6.2, h: 31, d: 0.9, every: 0.8, color: '#e2e4e3', frame: '#c9ced1' },
      // dark recessed slots where the brick slabs step back
      { type: 'panel', at: [117.8, 149.8], w: 1.6, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'panel', at: [129.7, 149.9], w: 1.6, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'panel', at: [140.1, 160.4], w: 1.6, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'panel', at: [140.0, 172.4], w: 1.5, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'panel', at: [107.1, 160.1], w: 1.6, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'panel', at: [107.1, 172.0], w: 1.4, y: 0, h: 38.5, color: '#2c2f33' },
      { type: 'canopy', at: [123.4, 185.8], w: 11, d: 2.5, y: 5.4, th: 0.6, color: '#d8d3c8' },
    ],
    note: 'ref: sv S/E/W, satellite. Louvre screens on the S faces, dark slots at the stepped corners of the brick slabs.',
  },

  // ---------------------------------------------------------------------------------------------
  // 2009: long red-brick block beside the stadium, precast ground storey and belt, brick piers
  // between paired punched windows, flat roof with a lower service strip on the east side.
  'Bill Moore Student Success Center': {
    style: 'brick-modern',
    wall: '#a65640', trim: '#d9d2c2', base: '#cfc8b8', baseH: 1.0,
    floorH: 4.2, groundH: 4.6, bay: 4.2, winW: 2.2, winH: 2.2, sill: 0.9, mullX: 2, mullY: 2, frame: '#3a3f44',
    band: 0.35, cornice: 0.7, pierEvery: 1, pierW: 0.6, accent: '#9c4f3a',
    roof: { type: 'flat', mat: 'membrane', color: '#8f8d88' },
    note: 'ref: sv W, satellite. Courtyard/entrance details simplified.',
  },
  // ---------------------------------------------------------------------------------------------
  // 1907 Carnegie library: small Beaux-Arts block, red brick on a granite basement, limestone
  // cornice and parapet, tall windows with leaded transoms, a columned entrance on the south.
  'Carnegie Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#9a4a37', trim: '#e4ddcc', base: GRANITE, baseMat: 'stone', baseH: 1.8,
    floorH: 4.6, bay: 3.6, winW: 1.6, winH: 3.0, sill: 0.8, mullX: 2, mullY: 3, arch: 0, frame: '#f1ede2',
    band: 0.3, cornice: 1.2, corniceProj: 0.5, lintel: 0.4, pierEvery: 1, pierW: 0.45, accent: '#a35240',
    parapet: 1.0, roof: { type: 'flat', mat: 'membrane', color: '#d9d8d2' },
    features: [
      { type: 'portico', at: [205.3, 367], w: 6.5, d: 2.6, h: 6.4, columns: 2, color: '#ece7da', y: 1.4 },
      { type: 'steps', at: [205.3, 367], w: 5.5 },
    ],
    note: 'ref: g3d of the Tech Tower block from S (pale cornice, white flat roof, 2-column entrance), sv E (pilasters, leaded transoms).',
  },

  // small 2-storey brick hall between the Administration Building and Carnegie: dark fieldstone
  // ground storey, canted bays, tall round-arched windows, pale wooden cornice, flat roof; a
  // one-storey brick cafe addition with a flat canopy on the north.
  'W.C. & Sarah Bradley Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#8e4a3b', trim: '#dcd6c4', base: '#6f6b66', baseMat: 'rubble', baseH: 2.6,
    floorH: 4.4, groundH: 4.0, bay: 3.4, winW: 1.3, winH: 2.8, sill: 0.9, arch: 1, mullX: 2, mullY: 3,
    frame: '#ece7da', band: 0.25, cornice: 0.9, corniceProj: 0.45, lintel: 0.2,
    parapet: 0.3, roof: { type: 'flat', mat: 'gravel', color: '#8f8a80' },
    features: [
      { type: 'canopy', at: [180, 333.6], w: 7, d: 2.4, y: 3.2, color: '#d6d2c8' },
    ],
    note: 'ref: sv from N (signed W.C. & Sarah Bradley): fieldstone base, canted bay, arched windows; g3d of Tech Tower block (flat roof). The 1-storey cafe addition is inside this footprint and not split out.',
  },
  // ---------------------------------------------------------------------------------------------
  // the campus steam plant (with the Tech whistle): tall brick boiler hall under a grey gabled
  // roof on the east, flat-roofed west wing; the free-standing brick stack is drawn by the legacy
  // add-on (map prop), which also puts the whistle on the roof, hence legacy.
  'Holland Building': {
    legacy: true,
    style: 'loft',
    mat: 'brick', wall: '#8e4636', trim: '#cfc6b4', trimMat: 'stone', base: '#9d968a', baseMat: 'concrete', baseH: 0.8,
    floorH: 7.0, bay: 7.5, winW: 2.2, winH: 4.0, sill: 1.6, arch: 0.35, mullX: 3, mullY: 5, frame: '#3a3d3f',
    sides: { N: { bay: 99, winW: 0.01, winH: 0.01 } },
    cornice: 0.5, parapet: 0.7, roof: { type: 'flat', mat: 'membrane', color: '#d7d6d0' },
    hidden: true,
    parts: [
      // flat-roofed west wing
      { ring: [148.2, 271.4, 184.0, 271.8, 184.0, 254.9, 148.4, 254.7], height: 12.5 },
      // the boiler hall under its gabled roof
      { ring: [184.0, 254.9, 197.0, 255.0, 196.8, 286.6, 183.7, 286.5], height: 14.5,
        roof: { type: 'gable', mat: 'seam', color: '#6f7376', pitch: 18, overhang: 0.4 } },
      // flat-roofed strip of plant along the east side
      { ring: [197.0, 255.0, 205.2, 255.2, 204.8, 286.7, 196.8, 286.6], height: 12.5 },
    ],
    note: 'ref: sat (white flat west wing, dark grey low-pitched boiler-hall roof, flat east plant strip, stack south of the wing), g3d of the Tech Tower block from S. Wall details from memory: no street view yet.',
  },
  // ---------------------------------------------------------------------------------------------
  // 1901 dormitory (now Student Diversity / Swann): long three-storey red-brick block on a low
  // stone base, 6-over-6 sashes under limestone jack-arch lintels with keystones, grey hipped roof
  // with a flat crown and a row of skylights along the ridge.
  'Swann Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#99503c', trim: '#ddd5c2', base: '#b4ad9f', baseMat: 'stone', baseH: 0.8,
    floorH: 4.0, bay: 3.4, winW: 1.2, winH: 2.1, sill: 0.9, mullX: 2, mullY: 3, frame: '#3b3a36',
    band: 0, cornice: 0.6, lintel: 0.45, sillH: 0.14,
    roof: { type: 'hip', mat: 'slate', color: '#6f7477', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'box', at: [112, 438], w: 1.6, d: 15, h: 0.5, y: 4.2, color: '#d6dadb', mat: 'glass' },
    ],
    note: 'ref: sat (hip roof with ridge skylights), sv from N (keystone lintels, dark sashes).',
  },
  // ---------------------------------------------------------------------------------------------
  // Collegiate Gothic (1920s): variegated dark red-brown brick, cast-stone surrounds round paired
  // dark-framed multi-pane windows, cast-stone oriel bays, grey hipped roofs.
  'William Emerson Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#8c4536', trim: '#cbc3b0', base: '#b8b09f', baseMat: 'stone', baseH: 0.9,
    floorH: 4.0, bay: 3.6, winW: 1.1, winH: 2.3, sill: 0.85, group: 2, gap: 0.3, mullX: 2, mullY: 3,
    frame: '#2d3033', glass: '#1f2830', band: 0, cornice: 0.5, lintel: 0.3, sillH: 0.3,
    roof: { type: 'hip', mat: 'slate', color: '#5f6467', pitch: 30, overhang: 0.35 },
    walls: [
      // the modern west arm: dark metal louvre bands and glass, with a stone-clad glass stair tower
      { at: [229.5, 273.3], style: 'metal', wall: '#5d6266', mat: 'ribbed', winW: 99, winH: 1.6, sill: 1.4, glass: '#26323a', frame: '#6b7176', floorH: 4.0, baseH: 0 },
      { at: [223.0, 278.0], style: 'metal', wall: '#5d6266', mat: 'ribbed', winW: 99, winH: 1.6, sill: 1.4, glass: '#26323a', frame: '#6b7176', floorH: 4.0, baseH: 0 },
    ],
    features: [
      { type: 'bay', at: [241.5, 270.0], w: 4.2, d: 1.2, y: 4.0, h: 8.0, cant: 0.8, windows: 2, mat: 'stone', wall: '#cbc3b0' },
    ],
    note: 'ref: sat (hip roofs, skylights), sv N/E (stone surrounds, oriels, dark paired sashes). Cast-stone oriel on the N face.',
  },

  // small one-storey brick service building with a grey hipped roof, beside the cooling towers
  'Georgia Tech Office of Information Technology Engineering Building': {
    style: 'collegiate',
    height: 5.2, mat: 'brick', wall: '#9a4c3a', trim: '#ece8dd', base: '#a9a294', baseMat: 'concrete', baseH: 0.5,
    floorH: 4.6, bay: 3.6, winW: 1.5, winH: 2.0, sill: 1.1, mullX: 3, mullY: 2, frame: '#f0eee8', band: 0, cornice: 0.3,
    roof: { type: 'hip', mat: 'shingle', color: '#63686b', pitch: 28, overhang: 0.5 },
    note: 'ref: sat (single hip-roofed block, about 24x10 m) and sv S. Map height 11 m is too tall: set 5.2 m.',
  },
  // ---------------------------------------------------------------------------------------------
  // 1906 chemistry building: two tall storeys of red brick on a low granite base, brick pilasters
  // between paired 1-over-1 sashes in white frames, segmental heads (round-headed in the centre
  // bay), a big white classical pediment over the south front and an arched brick doorway;
  // grey hipped roofs over the cross-shaped plan.
  'Lyman Hall Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#a04b36', trim: TRIM, base: GRANITE, baseMat: 'stone', baseH: 1.0,
    floorH: 5.4, bay: 3.0, winW: 1.15, winH: 2.6, sill: 1.0, group: 1, mullX: 1, mullY: 2, frame: '#f1ede2', arch: 0.25,
    pierEvery: 2, pierW: 0.7, accent: '#a85440', band: 0.3, cornice: 1.0, corniceProj: 0.5, lintel: 0.3,
    roof: { type: 'hip', mat: 'slate', color: '#686f74', pitch: 28, overhang: 0.6 },
    features: [
      { type: 'gablet', side: 'S', t: 0.5, w: 14, h: 4.2, d: 6, color: '#ece8dc' },
      { type: 'portal', side: 'S', t: 0.5, w: 4.4, d: 0.8, h: 4.8, open: 2.6, arch: 1, spring: 3.0, color: '#a04b36', mat: 'brick', trim: TRIM },
      { type: 'steps', side: 'S', t: 0.5, w: 4 },
    ],
    note: 'ref: sv S (pediment, pilasters, arched door), sv W (rear wing in 3 storeys of segmental windows: not split out), sat (cross plan, grey hips).',
  },
  // ---------------------------------------------------------------------------------------------
  // Collegiate Gothic (1923, renovated 2025): four storeys of red brick with limestone quoins and
  // window surrounds, steep parapeted gables with stone copings and finials, oriel windows, dark
  // slate gable roofs, stone-framed Tudor-arched doorways.
  'D. M. Smith Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#94483a', trim: '#d8d0bd', base: '#cfc7b4', baseMat: 'stone', baseH: 1.2,
    floorH: 3.9, bay: 3.3, winW: 1.15, winH: 2.2, sill: 0.85, group: 2, gap: 0.25, mullX: 2, mullY: 3,
    frame: '#2c2f33', glass: '#1f2a33', band: 0.2, cornice: 0.5, lintel: 0.3, sillH: 0.2,
    roof: { type: 'mansard', mat: 'slate', color: '#4c5155', pitch: 55, rise: 4.5 },
    features: [
      // the gable ends of the north and south wings, stone-coped, on both long fronts
      { type: 'gablet', side: 'W', t: 0.13, w: 8.5, h: 5.5, d: 6, color: '#94483a', coping: '#d8d0bd', finial: true },
      { type: 'gablet', side: 'W', t: 0.87, w: 8.5, h: 5.5, d: 6, color: '#94483a', coping: '#d8d0bd', finial: true },
      { type: 'gablet', side: 'E', t: 0.13, w: 8.5, h: 5.5, d: 6, color: '#94483a', coping: '#d8d0bd', finial: true },
      { type: 'gablet', side: 'E', t: 0.87, w: 8.5, h: 5.5, d: 6, color: '#94483a', coping: '#d8d0bd', finial: true },
      { type: 'gablet', side: 'N', t: 0.2, w: 5.5, h: 2.6, d: 3, color: '#94483a', coping: '#d8d0bd' },
      { type: 'bay', side: 'N', t: 0.2, w: 3.6, d: 0.9, y: 11.8, h: 4.0, cant: 0.6, windows: 2, mat: 'stone', wall: '#d8d0bd', roof: { h: 0.6, color: '#4c5155' } },
      { type: 'gablet', side: 'N', t: 0.82, w: 5.5, h: 2.6, d: 3, color: '#94483a', coping: '#d8d0bd' },
      { type: 'bay', side: 'N', t: 0.82, w: 3.6, d: 0.9, y: 11.8, h: 4.0, cant: 0.6, windows: 2, mat: 'stone', wall: '#d8d0bd', roof: { h: 0.6, color: '#4c5155' } },
      { type: 'portico', side: 'W', t: 0.5, w: 3.4, d: 1.2, h: 3.4, columns: 2, square: true, colR: 0.4, color: '#d8d0bd', pediment: 1.0 },
    ],
    note: 'ref: GT facilities photo of the 2025 renovation (gables, quoins, oriels, Tudor doorway), sat (slate slopes round a flat top, gabled N and S wings).',
  },

  // three-storey brick block with a low hipped roof and roof vent, white 6-over-6 sashes, a pale
  // marble basement storey and a flat canopy over the side door
  'L. W. Chapin Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#93493a', trim: '#e6e1d4', base: '#d4d1c9', baseMat: 'stone', baseH: 2.6,
    floorH: 3.8, bay: 3.0, winW: 1.05, winH: 2.0, sill: 0.9, mullX: 2, mullY: 3, frame: '#f2efe8',
    band: 0, cornice: 0.45, lintel: 0.15,
    roof: { type: 'hip', mat: 'shingle', color: '#5a5d60', pitch: 24, overhang: 0.45 },
    features: [
      { type: 'cylinder', at: [128, 262.8], r: 0.5, h: 1.6, y: 2.4, color: '#e8e6e0' },
    ],
    note: 'ref: sv from N (hipped roof with vent, white sashes, marble base). Only one corner visible.',
  },
  // the Holland plant's cooling towers north of the boiler hall (unnamed footprint): white ribbed
  // cladding over dark fill panels, three round fan stacks on top (sat + sv from N)
  '#1079543644': {
    height: 7.5, style: 'blank', mat: 'ribbed', wall: '#e1e0da', base: '#2c2a28', baseMat: 'block', baseH: 2.6,
    trim: '#cfcfca', parapet: 1.1, roof: { type: 'flat', mat: 'concrete', color: '#b9b8b2' }, roofPlant: false,
    features: [
      { type: 'cylinder', at: [182.5, 246.8], r: 3.9, h: 2.6, color: '#e9e8e2', mat: 'ribbed' },
      { type: 'cylinder', at: [191.5, 246.8], r: 3.9, h: 2.6, color: '#e9e8e2', mat: 'ribbed' },
      { type: 'cylinder', at: [200.5, 246.8], r: 3.9, h: 2.6, color: '#e9e8e2', mat: 'ribbed' },
    ],
    note: 'Holland plant cooling towers: sat + sv from N.',
  },
  // ---------------------------------------------------------------------------------------------
  // Collegiate Gothic (1939): red brick, cast-stone surrounds round triple 6-over-6 windows,
  // stone-coped parapet gables at the wing ends, slate slopes round a flat roof (mansard-like).
  'Old Civil Engineering Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#a24e3a', trim: '#cdc4b0', base: '#bdb5a4', baseMat: 'stone', baseH: 0.8,
    floorH: 4.2, bay: 4.2, winW: 0.95, winH: 2.4, sill: 0.9, group: 3, gap: 0.18, mullX: 2, mullY: 4,
    frame: '#2f3236', glass: '#1f2830', band: 0.25, cornice: 0.5, lintel: 0.3, sillH: 0.2,
    roof: { type: 'mansard', mat: 'slate', color: '#666c70', pitch: 50, rise: 3.2 },
    features: [
      { type: 'gablet', side: 'E', t: 0.5, w: 8.2, h: 4.5, d: 3, color: '#a24e3a', coping: '#cdc4b0' },
      { type: 'gablet', side: 'S', t: 0.1, w: 7.5, h: 4.2, d: 3, color: '#a24e3a', coping: '#cdc4b0' },
      { type: 'gablet', side: 'S', t: 0.9, w: 7.5, h: 4.2, d: 3, color: '#a24e3a', coping: '#cdc4b0' },
      { type: 'gablet', side: 'N', t: 0.12, w: 10, h: 4.5, d: 4, color: '#a24e3a', coping: '#cdc4b0' },
    ],
    note: 'ref: sat (slate slopes round a white flat top, gabled NW wing), sv E (stone-coped gable end, cast-stone surrounds, dark triple sashes), sv N.',
  },
  // ---------------------------------------------------------------------------------------------
  // 1899 shop building (later renovated): long three-storey red-brick block under a white flat
  // roof; tall segmental-arched windows on the south and ends, a sheer blank brick north wall over
  // a concrete base along the service lane.
  'Aaron S. French Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#94493a', trim: '#d6cfbd', base: '#c9c4b8', baseMat: 'concrete', baseH: 1.4,
    floorH: 4.6, bay: 3.4, winW: 1.4, winH: 2.8, sill: 0.9, arch: 0.3, mullX: 2, mullY: 3, frame: '#efeadc',
    band: 0.2, cornice: 0.6, lintel: 0.25, parapet: 0.8,
    roof: { type: 'flat', mat: 'membrane', color: '#dedcd5' },
    sides: { N: { bay: 99, winW: 0.01, winH: 0.01, band: 0 } },
    note: 'ref: sat (big white flat roof), sv N (blank brick wall, concrete base), g3d of Tech Tower block from S (rows of windows on the S front). S front detail assumed.',
  },

  // three/four storeys of red brick with wide dark-framed multi-pane lab windows on stone sills,
  // a Collegiate Gothic stone-trimmed entrance bay, flat roof with plant, grey slopes to the east.
  'Daniel Environmental Engineering Laboratory; Daniel Lab Addition': {
    style: 'brick-modern',
    mat: 'brick', wall: '#9a4836', trim: '#d6cebb', trimMat: 'stone', base: '#b7af9e', baseMat: 'stone', baseH: 0.9,
    floorH: 4.0, bay: 4.4, winW: 2.9, winH: 2.3, sill: 0.95, mullX: 4, mullY: 3, frame: '#2a2d30', glass: '#24323e',
    band: 0, cornice: 0.5, lintel: 0, sillH: 0.15,
    roof: { type: 'flat', mat: 'membrane', color: '#cfcdc6' },
    features: [
      { type: 'gablet', side: 'N', t: 0.08, w: 6, h: 3.2, d: 3, color: '#9a4836', coping: '#d6cebb' },
      { type: 'portal', side: 'N', t: 0.08, w: 4.0, d: 0.6, h: 4.2, open: 2.4, arch: 0.6, spring: 2.6, color: '#d6cebb', mat: 'stone' },
    ],
    note: 'ref: sv N (wide dark lab windows, Gothic entrance bay at the W end), sat (flat roof with plant, grey slopes E).',
  },
  // ---------------------------------------------------------------------------------------------
  // fraternity houses on the north edge of the Hill
  'Chi Phi': {
    style: 'greek',
    wall: '#8e4c3c', trim: '#efece4', floorH: 3.4, shutters: 0,
    roof: { type: 'hip', mat: 'shingle', color: '#55595c', pitch: 30, overhang: 0.45 },
    note: 'ref: sat only (grey hip/gable roofs with a turret-like hip, flat-roofed rear wing). Walls assumed brick with white trim.',
  },
  // Colonial Revival: red brick, white trim, white two-storey columned porch on the east (street)
  // front, gabled dormers with round-headed windows, tall chimney; grey slopes round flat tops.
  'Phi Delta Theta': {
    style: 'greek',
    wall: '#8a4a3b', trim: '#efece4', floorH: 3.3, shutters: 1, accent: '#1f2a2a',
    roof: { type: 'mansard', mat: 'shingle', color: '#5d6063', pitch: 32, rise: 2.4, overhang: 0.4 },
    features: [
      { type: 'portico', side: 'E', t: 0.5, w: 9, d: 3, h: 6.2, columns: 4, color: '#f4f2ec', pediment: true },
      { type: 'chimney', at: [213, 112], w: 1.4, d: 1.0, h: 3 },
    ],
    note: 'ref: sv N (over a retaining wall: brick, white columns, round-headed dormer, chimney), sat (grey slopes round white flat tops).',
  },
  // ---------------------------------------------------------------------------------------------
  // Colonial Revival: one tall storey of red brick over a basement, white-framed grouped sashes on
  // a white water table, grey slate gable roofs (a long E-W range on the street with a cross-gabled
  // east range), a pedimented brick entrance gable with a stone arched doorway; flat-roofed infill
  // behind.
  'Colonel Stephen C. Hall Building': {
    style: 'collegiate',
    hidden: true,
    mat: 'brick', wall: '#a35a45', trim: '#f0ece2', trimMat: 'plain', base: '#a35a45', baseMat: 'brick', baseH: 1.6,
    floorH: 4.2, bay: 3.6, winW: 0.95, winH: 2.0, sill: 0.8, group: 2, gap: 0.12, mullX: 2, mullY: 3, frame: '#f2efe8',
    band: 0, cornice: 0.35, lintel: 0, sillH: 0.12,
    roof: { type: 'flat', mat: 'membrane', color: '#d9d8d3' },
    parts: [
      // street range, ridge E-W
      { ring: [206.6, 176.0, 230.5, 176.8, 230.2, 184.4, 206.6, 183.3], height: 5.8,
        roof: { type: 'gable', mat: 'slate', color: '#6c7072', pitch: 38, overhang: 0.35 },
        features: [
          { type: 'portal', at: [218.5, 183.8], w: 4.8, d: 1.4, h: 5.2, open: 2.0, arch: 1, spring: 2.4, gable: 2.4, color: '#a35a45', mat: 'brick', trim: '#f0ece2' },
          { type: 'steps', at: [218.5, 183.8], w: 3 },
        ] },
      // east range, ridge N-S, gable end on the street
      { ring: [230.5, 161.5, 240.9, 161.7, 240.1, 184.9, 230.2, 184.4], height: 7.8, floorH: 3.9, trim: '#d4ccb8', trimMat: 'stone',
        sides: { E: { group: 4, gap: 0.1, winW: 0.75, winH: 1.9, mullY: 4, frame: '#2e3135' } },
        roof: { type: 'gable', mat: 'slate', color: '#6c7072', pitch: 38, overhang: 0.2 },
        features: [{ type: 'canopy', side: 'E', t: 0.5, w: 8, d: 1.4, y: 3.0, color: '#3a3a38' }] },
      // flat-roofed infill behind
      { ring: [210.7, 164.6, 214.2, 163.0, 224.9, 163.4, 225.0, 161.3, 230.5, 161.5, 230.5, 176.0, 206.6, 176.0, 207.1, 167.6, 210.6, 167.7], height: 7.2,
        parapet: 0.4 },
    ],
    note: 'ref: sv S (1-storey street range, slate gable, pedimented entrance), sv E (2-storey E range: stone-trimmed window groups, glazed doors under a canopy), sat. Footprint rebuilt as 3 volumes.',
  },
  // ---------------------------------------------------------------------------------------------
  // Swann's neighbour (c. 1900 dormitory, now offices): square three-storey red-brick block,
  // same keystone lintels and dark sashes as Swann, grey slopes round a flat white top, joined to
  // Swann by a short link on the south.
  'Savant Building': {
    style: 'collegiate',
    mat: 'brick', wall: '#99503c', trim: '#ddd5c2', base: '#b4ad9f', baseMat: 'stone', baseH: 0.8,
    floorH: 4.0, bay: 3.4, winW: 1.2, winH: 2.1, sill: 0.9, mullX: 2, mullY: 3, frame: '#3b3a36',
    band: 0, cornice: 0.6, lintel: 0.45, sillH: 0.14,
    roof: { type: 'mansard', mat: 'slate', color: '#6f7477', pitch: 30, rise: 3.0 },
    note: 'ref: sat (slopes round a flat top, link to Swann). Walls assumed to match Swann (sv of Swann).',
  },
  // ---------------------------------------------------------------------------------------------
  // Italianate-style brick house on North Avenue: dark red brick, granite base, tall round-arched
  // ground-floor windows with a three-bay tall glazed centre under a balcony, cast-stone belt and
  // brackets, a low hipped roof with deep bracketed eaves over the front block; the rear block
  // has slopes round a flat top.
  'L. W. Robert Alumni and Faculty House': {
    style: 'collegiate',
    mat: 'brick', wall: '#7f3d31', trim: '#e1dccd', base: '#b3ada2', baseMat: 'stone', baseH: 1.4,
    floorH: 3.8, groundH: 4.6, bay: 2.8, winW: 1.35, winH: 2.3, sill: 0.9, mullX: 2, mullY: 2, frame: '#2e2f31', glass: '#27323a',
    band: 0.4, cornice: 0.6, lintel: 0.2,
    roof: { type: 'mansard', mat: 'slate', color: '#5a5e62', pitch: 26, rise: 2.0, overhang: 1.1 },
    sides: { N: { arch: 0.9 } },
    features: [
      { type: 'ledge', side: 'N', y: 4.9, d: 1.0, th: 0.15, color: '#2b2b2b' },
      { type: 'entrance', side: 'N', t: 0.5, w: 2.4, h: 2.8, frame: '#2e2f31' },
    ],
    note: 'ref: sv N (signed L.W. "Chip" Robert Jr. Alumni/Faculty House), sat (hipped front block, flat-topped rear). Front hip modelled as a low mansard over the whole plan.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
