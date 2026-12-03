// Authored building looks: the "north" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.

const KLAUS_ARC = [66, -160];

// late-1990s/2000s biotech quad (Ford ES&T, Petit IBB): red brick, limestone trim, tall grouped
// windows between brick piers, gabled brick end pavilions
const BIOQUAD = {
  style: 'brick-modern',
  wall: '#9a4d39', trim: '#ddd3bf', trimMat: 'stone', base: '#cfc6b3', baseH: 1.0,
  frame: '#c9d2d0', glass: '#2e4650', reflect: 0.6,
  floorH: 4.4, bay: 3.3, winW: 2.5, winH: 3.6, sill: 0.4, mullX: 4, mullY: 3, band: 0, cornice: 0.7, lintel: 0, sillH: 0.12,
  pierEvery: 2, pierW: 0.9, accent: '#9a4d39', spandrel: 1,
  roof: { type: 'flat', mat: 'membrane', color: '#9b9d9e' },
};

// facilities yard sheds off Hemphill: low brick buildings with flat roofs, and metal-roofed sheds
const SHED_FLAT = {
  style: 'midcentury', wall: '#8a4d3d', accent: '#8a4d3d', floorH: 4.5, bay: 6, winW: 1.4, winH: 1.3, sill: 1.6, mullX: 2, pierEvery: 0,
  roof: { type: 'flat', mat: 'membrane', color: '#5f605f' }, roofPlant: false,
};
const SHED_METAL = {
  style: 'warehouse', wall: '#b9bab4', floorH: 4.5,
  roof: { type: 'gable', pitch: 8, mat: 'seam', color: '#c2c4c1', overhang: 0.4 }, roofPlant: false,
};

export default {
  'Christopher W. Klaus Advanced Computing Building': {
    style: 'brick-modern',
    wall: '#9a4a36', trim: '#e2ddd2', base: '#c9c2b4', frame: '#e9e9e4',
    floorH: 4.3, groundH: 5.0, bay: 3.6, winW: 2.2, winH: 2.4, mullX: 3, mullY: 2,
    glass: '#3c505c', reflect: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#d6d6d4' },
    walls: [
      // the long curved north-east front: brick base storey, then glass with sunshades
      { at: KLAUS_ARC, style: 'curtain', mat: 'brick', wall: '#9a4a36', ground: 'blank', groundH: 5.0,
        floorH: 4.3, bay: 1.7, frame: '#e6e8e8', glass: '#56686c', reflect: 0.5, spandrel: 0, mullY: 2, parapet: 0.3 },
    ],
    parts: [
      // the inner wedge of labs rises a storey above the curved office bar (photogrammetry)
      { ring: [6, -204, 28, -214, 44, -196, 50, -152, 20, -151, 6, -170], minHeight: 21.5, height: 25.5, style: 'curtain',
        mat: 'panel', wall: '#d9dcdc', glass: '#56686c', frame: '#e6e8e8', spandrel: 1, accent: '#d9dcdc', roof: { type: 'flat', color: '#d6d6d4' } },
      // glazed bridge west to the College of Computing
      { box: { at: [-26, -164], w: 25, d: 4.5, yaw: 0 }, minHeight: 5.5, height: 10, style: 'curtain', glass: '#56686c', frame: '#d9dcdc',
        spandrel: 0, parapet: 0.4, roofPlant: false, roof: { type: 'flat', color: '#c9cac8' } },
    ],
    features: [
      { type: 'ledge', at: KLAUS_ARC, y: 5.6, d: 0.5, th: 1.0, color: '#e4ded2', mat: 'stone' },
      { type: 'ledge', at: KLAUS_ARC, y: 10.4, every: 1.4, top: 20.5, d: 1.0, th: 0.08, color: '#dde1e2' },
      // white roof trellis oversailing the curved front, in straight runs following the arc
      ...[[56.2, -94.6, 68, 23], [62.6, -117.4, 79, 27], [64.5, -145.2, 92, 31], [61.0, -172.4, 103, 27], [52.6, -195.7, 117, 26],
        [39.7, -216.4, 127, 26], [23.8, -234.3, 137, 24]].map(([x, z, yaw, w]) => (
        { type: 'trellis', at: [x, z], yaw, w, d: 9, y: 1.2, slat: 0.22, every: 0.7, th: 0.25, color: '#f1f1ee', posts: 2 })),
    ],
    note: 'refs: sat, street views of the curved E front, photogrammetry (4 obliques + top). E front: brick ground storey, pale band, glass + louvres, white oversailing canopy; inner lab wedge a storey higher; glass bridge to CoC. Inner-wedge outline approximate.',
  },

  'Dalney Street Parking Deck': {
    style: 'deck', height: 13.5,
    wall: '#e0d2b8', accent: '#d8cab0', trim: '#e4d8c2',
    floorH: 3.1, bay: 7.5, winW: 6.7, winH: 1.45, sill: 1.15, mullX: 1, pierW: 0.8,
    features: [
      // stair/lift core at the NE corner with a flat shade roof on posts
      { type: 'tower', at: [-329, -510], from: 'ground', w: 6, d: 6, h: 17.5, style: 'precast', wall: '#d3cab8', winW: 1.2, winH: 1.2,
        roof: { type: 'flat', color: '#c9c0ae' } },
      { type: 'box', at: [-329, -510], y: 5.2, w: 8.5, d: 7.5, h: 0.5, color: '#e6e2da', mat: 'plain' },
      // horizontal louvre screens across the upper part of each level's openings
      ...['N', 'E', 'W'].flatMap((side) => [0, 1, 2, 3].map((k) => (
        { type: 'louvres', side, y: k * 3.1 + 1.55, h: 1.0, d: 0.12, blade: 0.18, every: 0.24, mullion: 7.5, color: '#e8e1d2' }))),
    ],
    note: 'refs: sat + 4 street views (2025). Beige precast deck, 4 levels, horizontal louvre screens in the openings (approximated as multi-pane voids). Entry from the E side.',
  },

  'Kendeda Building for Innovative Sustainable Design': {
    style: 'brick-modern', height: 9.6,
    mat: 'timber', wall: '#cfa268', trim: '#cfa268', trimMat: 'timber', base: '#9b9890', baseMat: 'concrete', baseH: 0.3,
    frame: '#3a3f44', glass: '#2c3d48', reflect: 0.5,
    floorH: 4.6, bay: 4.4, winW: 3.7, winH: 3.3, sill: 0.4, mullX: 3, mullY: 2, band: 0, cornice: 0.3,
    ground: 'storefront',
    roof: { type: 'flat', mat: 'sedum', color: '#6f7d58' },
    features: [
      // the solar canopy: rows of dark PV panels on white beams and slender posts, oversailing the whole building
      { type: 'trellis', on: 'ground', at: [-280.5, -340.5], yaw: 0, w: 45, d: 80, y: 13.4, slat: 1.0, every: 1.25, th: 0.1,
        color: '#3e4853', beam: '#eeeeea', posts: 6, postW: 0.18 },
    ],
    note: 'refs: GT news photos (2019-21). Two storeys, golden timber cladding and big glazed bays, dark brick auditorium wing, solar canopy on thin white posts. Canopy extent approximate.',
  },

  'Ford Motor Company Environmental Science and Technology Building': {
    ...BIOQUAD,
    height: 20.5,
    sides: {
      // long west front on Ferst/Atlantic: glass with horizontal sunshades over a brick base
      W: { style: 'curtain', mat: 'brick', wall: '#9a4d39', ground: 'blank', groundH: 4.0, glass: '#6f8a8e', reflect: 0.55,
        frame: '#d8dcd8', bay: 1.6, mullY: 2, spandrel: 0 },
    },
    features: [
      { type: 'ledge', side: 'W', y: 6.0, every: 1.6, top: 19.5, d: 0.9, th: 0.08, color: '#dfe3e0' },
      // rooftop air handlers with ductwork (sat)
      { type: 'box', at: [23, -407], w: 6, d: 11, h: 3.5, color: '#6f7375' },
      { type: 'box', at: [70, -399], w: 6, d: 11, h: 3.5, color: '#6f7375' },
      { type: 'box', at: [22, -302], w: 6, d: 11, h: 3.5, color: '#6f7375' },
      { type: 'box', at: [71, -296], w: 6, d: 11, h: 3.5, color: '#6f7375' },
      { type: 'gablet', at: [62, -402], w: 10, h: 3.2, d: 1.2 },
      { type: 'gablet', at: [62, -284], w: 10, h: 3.2, d: 1.2 },
      // glass stair drums at the north and south ends
      { type: 'tower', at: [47.5, -411], from: 'ground', w: 7, d: 7, h: 22, sides: 12, style: 'curtain', glass: '#4d7178', frame: '#c9d2d0', roof: { type: 'flat', color: '#a3a6a6' } },
      { type: 'tower', at: [46, -287], from: 'ground', w: 7, d: 7, h: 22, sides: 12, style: 'curtain', glass: '#4d7178', frame: '#c9d2d0', roof: { type: 'flat', color: '#a3a6a6' } },
    ],
    note: 'refs: sat + 4 street views (2024-25). Red brick with limestone trim, tall grouped windows, glass stair drums at the ends, W front glazed with louvres. Curved E atrium kept from the map footprint.',
  },

  'Dalney Street Office Building': {
    style: 'precast', height: 14.8,
    wall: '#dccfb6', trim: '#e2d6c0', base: '#a8a296', frame: '#7c8286', glass: '#33454f', reflect: 0.6,
    floorH: 3.9, bay: 3.0, winW: 9, winH: 1.8, sill: 0.9, mullX: 2, band: 0, cornice: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#cfd0ce' },
    features: [
      { type: 'ledge', y: 5.5, every: 0.55, top: 7.2, d: 0.6, th: 0.07, color: '#e8e1d2' },
      { type: 'ledge', y: 9.4, every: 0.55, top: 11.1, d: 0.6, th: 0.07, color: '#e8e1d2' },
      { type: 'box', at: [-352, -442], w: 8, d: 26, h: 0.25, y: 0.3, color: '#2c3d5a', mat: 'plain' },
    ],
    note: 'refs: sat + street views (2025). Beige precast liner on the S face of the Dalney deck, ribbon windows behind horizontal louvres, glass lobby at the E end, solar array on the roof.',
  },

  'Bernie Marcus Nanotechnology Building': {
    // the big lab/cleanroom block is glass wrapped in staggered bronze-grey vertical metal fins;
    // the east office wing is red brick with a glazed south front
    style: 'curtain', height: 21,
    mat: 'panel', wall: '#7a7268', glass: '#3b4a50', reflect: 0.5, frame: '#6a645b', bay: 1.5, spandrel: 2, accent: '#4f4a43',
    floorH: 4.4, ground: 'storefront', parapet: 1.2,
    roof: { type: 'flat', mat: 'membrane', color: '#e1e1df' },
    walls: [
      ...[[-124, -318], [-126, -335], [-150, -345]].map((at) => ({
        at, style: 'brick-modern', mat: 'brick', wall: '#984c3a', trim: '#d8d0bf', frame: '#3a3f44', glass: '#2c3c46', reflect: 0.55,
        bay: 3.4, winW: 2.4, winH: 2.6, sill: 0.8, mullX: 3, mullY: 2, spandrel: 0, ground: 'same', parapet: 0.6,
      })),
      { at: [-150, -314], frame: '#c8ccce', glass: '#3c535e', bay: 1.6, spandrel: 0, mullY: 2 },
    ],
    features: [
      ...[[-228, -340], [-217, -376], [-200, -394], [-195, -307], [-173, -370], [-216, -390]].map((at) => (
        { type: 'louvres', at, vertical: true, y: 4.4, every: 1.1, blade: 0.75, th: 0.35, d: 1.0, color: '#8d8477', frame: '#7a7268', mat: 'panel' })),
      // cleanroom exhaust stacks along the north edge
      ...[-212, -206, -200, -194, -188].map((x) => ({ type: 'cylinder', at: [x, -389], r: 1.1, h: 4.5, color: '#d6d6d2' })),
      { type: 'box', at: [-200, -330], w: 18, d: 10, h: 2.5, color: '#9c9e9d' },
      { type: 'box', at: [-150, -330], w: 20, d: 12, h: 3, color: '#a4a6a5' },
    ],
    note: 'refs: sat + 4 street views. Lab block: staggered bronze-grey metal fins over glass (approximated with fins); E office wing red brick, glazed S front. Fin rhythm approximate; heights not checked against photogrammetry.',
  },

  'Rodger A. and Helen B. Krone Engineered Biosystems Building': {
    style: 'brick-modern', height: 22,
    wall: '#a5583f', trim: '#cfc8b9', base: '#bdb6a8', frame: '#3a3f44', glass: '#22323c',
    // tall narrow slot windows, some with angled hoods
    floorH: 4.6, groundH: 5.0, bay: 3.0, winW: 1.0, winH: 3.0, sill: 0.6, mullX: 1, mullY: 2, band: 0, cornice: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#e2e2df' },
    features: [
      // the big glass curtain-wall bay in the middle of the north front
      { type: 'patch', at: [-174.5, -572], w: 32, d: 0.6, style: 'curtain', glass: '#3f5866', frame: '#9aa3a8', spandrel: 0, bay: 1.6, ground: 'same' },
      // grey metal-panel bays with louvre sunshades at the west end and east end
      { type: 'patch', at: [-226, -562], w: 12, d: 0.5, style: 'metal', wall: '#6d7376', winW: 9, winH: 2.2, glass: '#2e4652', ground: 'same' },
      ...[0, 1, 2, 3].map((k) => ({ type: 'louvres', at: [-227, -562], w: 11, y: 5.0 + k * 4.6 + 2.0, h: 1.2, d: 0.6, every: 0.3, color: '#c4c9cb' })),
      { type: 'patch', at: [-124, -550], w: 10, d: 0.5, style: 'metal', wall: '#6d7376', winW: 9, winH: 2.2, glass: '#2e4652', ground: 'same' },
      { type: 'ledge', at: [-174, -573], y: 22, d: 2.2, th: 0.25, color: '#b9bec0' },
      { type: 'box', at: [-175, -556], yaw: 0, w: 30, d: 8, h: 3.5, color: '#b7b9b8' },
    ],
    note: 'refs: sat + street views + GT news photos (2015). Red brick with tall slot windows, central glass curtain bay on the N lawn front, grey metal louvred bays, loading undercroft on S.',
  },

  'Parker H. Petit Biotechnology Building': {
    ...BIOQUAD,
    height: 18,
    walls: [
      // the curved east atrium: glass with white metal spandrels between brick ends
      { at: [-37, -350], style: 'curtain', glass: '#4b6a70', frame: '#d6dadb', mat: 'panel', wall: '#d9dcdc', accent: '#d9dcdc',
        bay: 1.8, spandrel: 1, winH: 3.2, sill: 0.6, floorH: 4.4, ground: 'same', parapet: 0.6 },
    ],
    features: [
      { type: 'gablet', at: [-87, -317], w: 11, h: 3.4, d: 1.2 },
      { type: 'gablet', at: [-52, -412], w: 10, h: 3.2, d: 1.2 },
      { type: 'ledge', at: [-37, -350], y: 13.6, d: 1.4, th: 0.3, color: '#e2e4e2' },
      { type: 'box', at: [-86, -400], w: 10, d: 7, h: 3, color: '#6f7375' },
      { type: 'box', at: [-86, -330], w: 10, d: 7, h: 3, color: '#6f7375' },
    ],
    note: 'refs: sat + street views (2024-25). Sister of Ford ES&T: red brick, limestone trim, gabled brick end pavilion on the S, curved glass/white-panel E atrium. Height from the map (not photogrammetry-checked).',
  },

  'Howey Building': {
    // 1960s physics building: orange-red brick, largely blank walls between brick piers, few narrow windows
    style: 'midcentury',
    wall: '#a65a3f', accent: '#9a5038', trim: '#c9c1b2', base: '#a39d92', frame: '#5d5f60', glass: '#1d2830',
    floorH: 4.2, bay: 5.0, winW: 1.2, winH: 1.8, sill: 1.0, mullX: 1, mullY: 1, pierEvery: 1, pierW: 1.2, cornice: 0.5,
    roof: { type: 'flat', mat: 'gravel', color: '#8d8a84' },
    features: [
      { type: 'entrance', side: 'W', t: 0.5, w: 5, h: 3, canopy: false },
      { type: 'box', at: [-200, -190], w: 14, d: 10, h: 3, color: '#7d7f7e' },
    ],
    note: 'refs: sat + street views (W entrance, NE corner). Orange-red brick, mostly blank piered walls. Window rhythm guessed from partial views; E block assumed the same.',
  },

  'College of Computing Building': {
    style: 'brick-modern',
    wall: '#a65b40', trim: '#cbc4b6', base: '#b8b1a3', frame: '#5b5f62', glass: '#1f2b33',
    floorH: 4.0, bay: 3.6, winW: 1.3, winH: 1.7, sill: 0.9, mullX: 1, mullY: 2, band: 0, cornice: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#e6e6e3' },
    features: [
      // dark glazed gable roof light over the south entrance
      { type: 'tower', at: [-95, -163], w: 7, d: 9, h: 0.5, y: -1, style: 'blank', roof: { type: 'pyramid', h: 3.5, color: '#3b4249', mat: 'seam' } },
      // glass-roofed covered walkway on brick piers along the south plaza
      { type: 'colonnade', side: 'S', t: 0.6, w: 34, d: 5, h: 3.6, spacing: 4.5, square: true, colR: 0.35, color: '#a65b40', roofColor: '#6c8590' },
    ],
    note: 'refs: sat + 2 custom street views of the S entrance (the default street views actually show Cherry Emerson). Orange-red brick, small punched windows, glazed gable at the SW entrance, glass-roofed walkway on brick piers.',
  },

  'Glen P. Robinson, Jr. Building': {
    // Molecular Science & Engineering: red brick lab blocks cut by full-height green glass strips,
    // limestone-clad volumes, grey metal penthouses, glass atrium link in the middle
    style: 'brick-modern', height: 18,
    wall: '#984f3b', trim: '#d8d2c4', base: '#c8c1b2', frame: '#8f9a9a', glass: '#3e6763', reflect: 0.65,
    floorH: 4.5, bay: 5.2, winW: 1.5, winH: 4.5, sill: 0, mullX: 2, mullY: 3, band: 0, cornice: 0.5, lintel: 0, sillH: 0,
    roof: { type: 'flat', mat: 'membrane', color: '#c9cac8' },
    walls: [
      { at: [-1, -434], style: 'curtain', glass: '#4b6d70', frame: '#d3d7d6', spandrel: 0, mullY: 2 },
      { at: [-6, -448], style: 'curtain', glass: '#4b6d70', frame: '#d3d7d6', spandrel: 0, mullY: 2 },
      { at: [5, -478], style: 'curtain', glass: '#4b6d70', frame: '#d3d7d6', spandrel: 0, mullY: 2 },
      { at: [-88, -458], mat: 'stone', wall: '#d6d0c3', winW: 1.2, winH: 1.8, sill: 1.0, mullY: 1, bay: 4.5 },
    ],
    features: [
      { type: 'tower', at: [-55, -458], w: 34, d: 20, h: 4.5, yaw: 0, style: 'metal', wall: '#a9aeb1', winW: 0.01, winH: 0.01, roof: { type: 'flat', color: '#9c9e9e' } },
      { type: 'tower', at: [27, -457], w: 32, d: 20, h: 4.5, yaw: 0, style: 'metal', wall: '#a9aeb1', winW: 0.01, winH: 0.01, roof: { type: 'flat', color: '#9c9e9e' } },
      { type: 'canopy', side: 'N', t: 0.75, w: 26, d: 5, y: 4.2, color: '#3c4044' },
    ],
    note: 'refs: sat + 4 street views (2024-25). Two red-brick lab blocks with full-height green glass strips, stone-clad W end, glass atrium link, grey penthouses, loading dock canopy on N. Which block end is stone is a guess.',
  },

  'U.A. Whitaker Building': {
    // biomedical engineering: brick body; the Ferst Drive (S) front and the curved W end are
    // glass behind dense horizontal sunshades over a brick base, with a white top band
    ...BIOQUAD, height: 17,
    sides: {
      S: { style: 'curtain', mat: 'brick', wall: '#9a4d39', ground: 'blank', groundH: 3.6, glass: '#6d878d', reflect: 0.55,
        frame: '#dfe2e0', bay: 1.6, mullY: 2, spandrel: 0, parapet: 1.2, trim: '#ecebe6', cornice: 1.0 },
    },
    walls: [
      { at: [-62, -312], style: 'curtain', mat: 'brick', wall: '#9a4d39', ground: 'blank', groundH: 3.6, glass: '#6d878d', reflect: 0.55,
        frame: '#dfe2e0', bay: 1.6, mullY: 2, spandrel: 0, parapet: 1.2, trim: '#ecebe6', cornice: 1.0 },
    ],
    features: [
      { type: 'ledge', side: 'S', y: 5.0, every: 1.2, top: 15.6, d: 0.9, th: 0.07, color: '#e2e5e3' },
      { type: 'ledge', at: [-62, -312], y: 5.0, every: 1.2, top: 15.6, d: 0.9, th: 0.07, color: '#e2e5e3' },
      { type: 'colonnade', side: 'N', t: 0.5, w: 34, d: 3, h: 4.2, spacing: 4.2, colR: 0.3, color: '#eeece6' },
      { type: 'box', at: [-20, -308], w: 16, d: 8, h: 3, color: '#7a7d7d' },
    ],
    note: 'refs: sat + 4 street views (2024-25). S front and curved W end: glass with horizontal louvres over a brick base; brick N side with a white colonnade along the lawn (the colonnade position is a guess).',
  },

  'Cherry L. Emerson Building': {
    // 1950s chemistry block: long N and S fronts of aluminium ribbon windows over light spandrel
    // panels, blank red-brick end walls
    style: 'midcentury', height: 13.5,
    wall: '#9a5340', accent: '#c9c6bb', trim: '#c9c5ba', frame: '#a9adb0', glass: '#26323b',
    floorH: 4.0, bay: 3.2, winW: 9, winH: 1.9, sill: 1.0, mullX: 4, pierEvery: 0, spandrel: 1, cornice: 0.4,
    roof: { type: 'flat', mat: 'membrane', color: '#e3e3e0' },
    sides: {
      E: { winW: 0.01, winH: 0.01, spandrel: 0 },
      W: { winW: 0.01, winH: 0.01, spandrel: 0 },
    },
    features: [
      { type: 'box', at: [-66, -247], w: 14, d: 8, h: 2.5, color: '#9a9c9c' },
    ],
    note: 'refs: sat + 4 street views (2024-25). Three storeys of ribbon windows with light spandrels on the long fronts, blank brick ends. Spandrel colour approximate.',
  },

  'North Campus Parking Deck': {
    style: 'deck', height: 13,
    wall: '#d6cfbf', accent: '#9a4f3b', trim: '#ddd6c7',
    floorH: 3.1, bay: 8.2, winW: 7.2, winH: 1.75, sill: 1.1, pierW: 1.0,
    features: [
      // round concrete stair tower at the NE corner, brick stair pavilions at the W corners
      { type: 'tower', at: [-136, -517], from: 'ground', w: 8, d: 8, h: 18, sides: 10, style: 'precast', wall: '#cbc6b9',
        winW: 0.9, winH: 1.6, bay: 2.5, roof: { type: 'flat', color: '#b3afa6' } },
      { type: 'tower', at: [-222, -514], yaw: 0, from: 'ground', w: 10, d: 10, h: 16, style: 'brick-modern', wall: '#9a4f3b',
        trim: '#eeece6', winW: 2.2, winH: 1.8, mullX: 3, roof: { type: 'flat', color: '#b3afa6' } },
      { type: 'tower', at: [-222, -466], yaw: 0, from: 'ground', w: 10, d: 10, h: 16, style: 'brick-modern', wall: '#9a4f3b',
        trim: '#eeece6', winW: 2.2, winH: 1.8, mullX: 3, roof: { type: 'flat', color: '#b3afa6' } },
      { type: 'canopy', side: 'S', t: 0.25, w: 16, d: 3, y: 3.4, color: '#eeece6' },
    ],
    note: 'refs: sat + 4 street views. Light precast spandrels between red brick piers, brick stair pavilions with white trim, round concrete stair tower at NE. Pavilion positions approximate.',
  },

  'Baker Building': {
    // GTRI lab block: red brick, thin white precast bands at each floor, grouped deep-set windows
    style: 'brick-modern', height: 13.8,
    wall: '#9c5642', trim: '#e3ded3', base: '#bdb6a8', frame: '#3a3f44', glass: '#1d2a33',
    floorH: 4.4, bay: 7.0, winW: 0.95, winH: 1.9, sill: 1.0, group: 4, gap: 0.25, mullX: 1, mullY: 2, band: 0.35, cornice: 0.6,
    pierEvery: 3, pierW: 1.4, accent: '#94503e',
    roof: { type: 'flat', mat: 'gravel', color: '#77736d' },
    features: [
      { type: 'canopy', side: 'W', t: 0.15, w: 14, d: 4, y: 4.2, color: '#efeeea', posts: 3 },
      { type: 'panel', side: 'W', t: 0.6, w: 4, h: 4, color: '#3d4247' },
      { type: 'box', at: [-277, -500], w: 8, d: 12, h: 2.5, color: '#8f908e' },
    ],
    note: 'refs: sat + 4 street views (2025). Three storeys of red brick, white bands at floor lines, grouped windows, white loading canopy on W.',
  },

  'Centennial Research Building': {
    // buff precast frame, ribbon windows over red-brick spandrel bands on the curved E and W
    // faces, full-height red-brick stair towers
    style: 'precast', height: 22,
    wall: '#dcd1bd', trim: '#e2d9c6', accent: '#a5523b', base: '#a5523b', baseMat: 'brick', baseH: 1.2,
    frame: '#8b9196', glass: '#304452', reflect: 0.55,
    floorH: 3.6, bay: 3.2, winW: 9, winH: 1.5, sill: 1.0, mullX: 3, spandrel: 1, band: 0.25, cornice: 0.6,
    roof: { type: 'flat', mat: 'membrane', color: '#e3e3df' },
    sides: {
      N: { winW: 1.7, winH: 1.5, spandrel: 0 },
      S: { winW: 1.7, winH: 1.5, spandrel: 0 },
    },
    features: [
      { type: 'tower', at: [-374, -558], yaw: 0, from: 'ground', w: 5, d: 5, h: 22.5, style: 'blank', mat: 'brick', wall: '#a5523b' },
      { type: 'tower', at: [-343, -558], yaw: 0, from: 'ground', w: 5, d: 5, h: 22.5, style: 'blank', mat: 'brick', wall: '#a5523b' },
      { type: 'tower', at: [-374, -615], yaw: 0, from: 'ground', w: 5, d: 5, h: 22.5, style: 'blank', mat: 'brick', wall: '#a5523b' },
      { type: 'tower', at: [-342, -615], yaw: 0, from: 'ground', w: 5, d: 5, h: 22.5, style: 'blank', mat: 'brick', wall: '#a5523b' },
    ],
    note: 'refs: sat + 4 street views (2025). Six storeys; buff precast with red brick spandrels on the bowed E/W faces, brick stair towers at the corners (positions from the footprint notches).',
  },

  "Veteran's Resource Center": {
    style: 'brick-modern', height: 9,
    wall: '#984f3b', frame: '#3d4246', glass: '#3c5b5c', floorH: 4.2, winW: 2.6, winH: 2.6, mullX: 3,
    roof: { type: 'shed', high: 'E', pitch: 8, mat: 'seam', color: '#9aa1a6' },
    features: [{ type: 'entrance', side: 'S', w: 4, canopy: true }],
    note: 'refs: sat (grey standing-seam monopitch roof) + street views that mostly show the neighbouring MoSE loading dock. Walls assumed brick like its neighbours; low confidence.',
  },

  'Machine Shop': {
    style: 'loft', height: 5.5,
    wall: '#8c4c3c', frame: '#2f3337', floorH: 5.5, bay: 4.5, winW: 1.6, winH: 1.9, sill: 1.4, mullX: 3, mullY: 3, parapet: 0,
    roof: { type: 'sawtooth', span: 7, mat: 'seam', color: '#b4b2aa' },
    note: 'refs: sat (ribbed metal north-light roof) + street view of the brick W wall with steel windows.',
  },

  "President's House": {
    // Georgian-revival residence behind a stone wall on Tenth Street
    style: 'greek', height: 7.2,
    wall: '#e4dac6', mat: 'brick', trim: '#f2efe8', frame: '#f4f2ec', accent: '#2b3530', base: '#b9b0a0',
    floorH: 3.4, bay: 3.2, winW: 1.15, winH: 1.9,
    roof: { type: 'hip', mat: 'slate', color: '#4d5257', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'portico', side: 'S', w: 7, d: 2.8, h: 6.6, columns: 4, pediment: true, color: '#f2efe8' },
      { type: 'chimney', at: [60, -584], h: 2 },
      { type: 'chimney', at: [69, -578], h: 2 },
    ],
    note: 'refs: sat (grey hipped roof, pale walls) only; street views show just the stone boundary wall. Wall colour and portico are assumptions.',
  },

  'Solid Waste & Recycling': { ...SHED_FLAT, height: 5.0, note: 'refs: sat (dark flat roof) + street view of the facilities yard gate.' },
  'Landscape & Construction': { ...SHED_FLAT, height: 4.5, note: 'refs: sat (dark flat roof) + gate street view.' },
  'Old Area 2': { ...SHED_METAL, height: 4.8, note: 'refs: sat (light ribbed metal roof) + yard street views (fenced, building barely visible).' },
  'Landscape Offices': { ...SHED_METAL, style: 'midcentury', height: 4.2, wall: '#7f4637', winW: 1.2, winH: 1.3, pierEvery: 0, mullX: 2,
    note: 'refs: sat (light ribbed roof) + W street view (dark red brick, small barred windows).' },
  'Facilities Waste Storage': { ...SHED_METAL, height: 4.5, roof: { type: 'gable', pitch: 8, mat: 'seam', color: '#8e9294' }, note: 'refs: sat (darker ribbed roof) + gate street view.' },
  'Facilities Motor Pool': { ...SHED_METAL, height: 4.5, note: 'refs: sat (light ribbed roof) + gate street view.' },
  'President"s Cottage': {
    style: 'house', height: 3.2, mat: 'brick', wall: '#8c5a46', trim: '#efece4',
    roof: { type: 'hip', mat: 'shingle', color: '#5a5048', pitch: 26 },
    note: 'refs: sat (roof hidden by trees) + street views of the stone gate piers. Small brick cottage assumed; low confidence.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
