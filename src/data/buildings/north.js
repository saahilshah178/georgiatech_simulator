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
    features: [
      { type: 'ledge', at: KLAUS_ARC, y: 5.6, d: 0.5, th: 1.0, color: '#e4ded2', mat: 'stone' },
      { type: 'ledge', at: KLAUS_ARC, y: 10.4, every: 1.4, top: 20.5, d: 1.0, th: 0.08, color: '#dde1e2' },
      { type: 'ledge', at: KLAUS_ARC, d: 4.5, th: 0.45, color: '#f1f1ee' },
    ],
    note: 'refs: sat, street view of the curved E front (2020s). E front: brick ground storey, pale band, glass + louvres, white oversailing canopy.',
  },

  'Dalney Street Parking Deck': {
    style: 'deck', height: 13.5,
    wall: '#e0d2b8', accent: '#d8cab0', trim: '#e4d8c2',
    floorH: 3.1, bay: 7.5, winW: 6.7, winH: 1.45, sill: 1.15, mullX: 1, pierW: 0.8,
    features: [
      // stair/lift core at the NE corner with a flat shade roof on posts
      { type: 'tower', at: [-329, -510], from: 'ground', w: 6, d: 6, h: 17.5, style: 'precast', wall: '#d3cab8', winW: 1.2, winH: 1.2,
        roof: { type: 'flat', color: '#c9c0ae' } },
      { type: 'box', at: [-329, -510], y: 4.0, w: 8.5, d: 7.5, h: 0.5, color: '#e6e2da', mat: 'plain' },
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
    parts: [
      // the solar canopy: a big flat array on slender white posts, oversailing the whole building
      { ring: [-303, -301, -258, -301, -258, -380, -303, -380], minHeight: 13.2, height: 13.8, style: 'canopy',
        wall: '#eeeeea', roof: { type: 'flat', mat: 'seam', color: '#7f8d99' }, parapet: 0, roofPlant: false },
    ],
    features: [
      { type: 'colonnade', side: 'E', w: 60, d: 5, h: 13.2, spacing: 9, colR: 0.14, color: '#f2f2ee', roof: false, beam: 0.25 },
      { type: 'colonnade', side: 'W', w: 50, d: 5, h: 13.2, spacing: 9, colR: 0.14, color: '#f2f2ee', roof: false, beam: 0.25 },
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
        { type: 'fins', at, spacing: 1.3, d: 0.9, th: 0.55, y: 4.4, color: '#8d8477', mat: 'panel' })),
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
      { type: 'tower', at: [-174.5, -573], yaw: 0, from: 'ground', w: 32, d: 3, h: 22.5, style: 'curtain', glass: '#3f5866', frame: '#9aa3a8', spandrel: 0, bay: 1.6 },
      // grey metal-panel bays with louvre sunshades at the west end and east end
      { type: 'tower', at: [-226, -562], yaw: 0, from: 'ground', w: 2, d: 12, h: 21, style: 'metal', wall: '#6d7376', winW: 9, winH: 2.2, glass: '#2e4652' },
      { type: 'tower', at: [-124, -550], yaw: 0, from: 'ground', w: 2, d: 10, h: 21, style: 'metal', wall: '#6d7376', winW: 9, winH: 2.2, glass: '#2e4652' },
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
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
