// Authored building looks: the "east" zone. Format: docs/BUILDINGS.md.
// Key = the building's exact name in the map data, or '#<id>' for one footprint.
//
// East Campus: the 1920s-40s collegiate-gothic residence halls round Bobby Dodd Stadium (Harris,
// Cloudman, Howell, Harrison, Brown, Smith; Glenn and Towers rebuilt 2017-19 in the same idiom),
// the 1960s brick slabs (Field, Hanson, Hopkins, Perry, Matheson), Brittain Dining Hall, and the
// fraternity / sorority houses along Techwood Drive, Fowler Street and Fifth Street.


/** an axis-aligned rectangle as a part ring (world metres, +x east, +z south) */
const rect = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];

// ---------------------------------------------------------------- shared looks

// 1920s-40s collegiate gothic dorms: orange-red brick, cast-stone window surrounds and quoins,
// steep slate gables, 6-over-6 / casement windows in stone frames, stone plinth.
const GOTHIC_DORM = {
  style: 'collegiate', mat: 'brick', wall: '#93523c', trim: '#d4cbb5', trimMat: 'stone', base: '#b8b0a0', baseMat: 'stone', baseH: 0.9,
  frame: '#ebe8de', glass: '#1f2a33', bay: 3.0, floorH: 3.2, winW: 1.15, winH: 1.65, sill: 0.9, arch: 0, mullX: 2, mullY: 3,
  band: 0, cornice: 0.3, lintel: 0.28, sillH: 0.14, lit: 0.5, blinds: 0.5, parapet: 0,
  roof: { type: 'gable', mat: 'slate', color: '#55575c', pitch: 45, overhang: 0.25 },
};

// 1960s brick slab dorms: flat roof, plain orange-red brick, small paired windows
const SLAB_DORM = {
  style: 'dorm', mat: 'brick', wall: '#9a5038', trim: '#c9c2b4', trimMat: 'concrete', base: '#b1aca2', baseMat: 'concrete', baseH: 0.8,
  frame: '#3a3c3f', glass: '#1d262e', bay: 3.4, floorH: 3.0, winW: 1.5, winH: 1.3, sill: 1.0, mullX: 2, mullY: 1,
  cornice: 0.35, lintel: 0, sillH: 0.06, lit: 0.5, blinds: 0.5, parapet: 0.4,
  roof: { type: 'flat', mat: 'membrane', color: '#a9a7a1' },
};

// 1980s-90s Techwood houses (Hayes/Gray, Stein/Goldin): red brick, white trim, gabled shingle roof
const HOUSE_DORM = {
  style: 'greek', mat: 'brick', wall: '#8f4a39', trim: '#ece9e1', trimMat: 'plain', base: '#7e5a4d', baseMat: 'brick', baseH: 0.5,
  frame: '#f0eee8', bay: 3.3, floorH: 3.0, winW: 1.0, winH: 1.55, sill: 0.85, mullX: 2, mullY: 3, shutters: 0, cornice: 0.3, lintel: 0.14,
  lit: 0.5, roof: { type: 'gable', mat: 'shingle', color: '#55504c', pitch: 30, overhang: 0.4 },
};

// fraternity / sorority houses: start from the greek archetype
const GREEK_BRICK = {
  style: 'greek', mat: 'brick', wall: '#8b4d3d', trim: '#efece4', frame: '#f1efe8', accent: '#22302a', shutters: 1,
  roof: { type: 'hip', mat: 'shingle', color: '#4f4c4a', pitch: 28, overhang: 0.5 },
};

export default {
  // ============================================================ Brittain Dining Hall (1928, collegiate gothic)
  // Long hall running N-S, its show front facing W onto the Brittain lawn: a ground-storey loggia of
  // paired pointed arches, then five tall stone-mullioned windows each side of a square brick
  // entrance tower (oriel over the door, paired lancets, open stone parapet). Slate gable roof with
  // gable ends N and S; kitchen and service wing behind (E), lower and flat.
  'Marion L. Brittain Dining Hall': {
    nameplate: false, // the door is inside the tower's arcade: lettering on the hall wall behind would be cut in two
    ...GOTHIC_DORM,
    hidden: true,
    wall: '#7f3f30', trim: '#d9cfb8',
    parts: [
      // loggia storey under the W half of the hall
      { ring: rect(469, 337, 489, 383), height: 4.6, ...GOTHIC_DORM, wall: '#7f3f30', trim: '#d9cfb8', bay: 2.9, floorH: 4.6,
        ground: 'arcade', groundH: 4.6, winW: 1.6, winH: 3.2, sill: 0.6, arch: 1, mullX: 1, mullY: 1, baseH: 0.4, cornice: 0.35,
        roof: { type: 'flat', mat: 'membrane', color: '#77736d' }, parapet: 0, roofPlant: false,
        features: [
          { type: 'tower', from: 'ground', at: [466.5, 360], w: 7.2, d: 5.8, yaw: 0, h: 26, mat: 'brick', wall: '#7f3f30', trim: '#d9cfb8',
            bay: 3.0, floorH: 9.5, winW: 0.95, winH: 6.5, sill: 1.2, arch: 1, mullX: 2, mullY: 6, cornice: 0.6, band: 0.35, parapet: 1.3,
            roof: { type: 'flat', color: '#6d6a66' } },
          { type: 'entrance', at: [463, 360], w: 2.6, h: 3.2, surround: '#d9cfb8', surroundW: 0.6, frame: '#3a2c22', glass: '#1c1a18' },
          { type: 'steps', at: [463, 360], w: 9, n: 4 },
        ] },
      // the hall proper
      { ring: rect(469, 337, 489, 383), minHeight: 4.6, height: 12.5, ...GOTHIC_DORM, wall: '#7f3f30', trim: '#d9cfb8',
        bay: 5.4, floorH: 7.9, winW: 2.6, winH: 5.6, sill: 0.9, arch: 0.12, mullX: 4, mullY: 4, baseH: 0, band: 0.3, cornice: 0.5, lintel: 0.3,
        glass: '#2c3238', reflect: 0.35, roof: { type: 'hip', mat: 'slate', color: '#7d776f', pitch: 36 }, roofPlant: false },
      // kitchen / service wing behind
      { ring: [489, 338, 499, 338, 499, 353, 496, 353, 496, 374, 488, 374, 488, 381, 489, 381], height: 6.5, ...SLAB_DORM,
        wall: '#7f3f30', trim: '#cfc6b2', frame: '#e8e4da', bay: 3.0, floorH: 6.0, winW: 1.6, winH: 3.4, sill: 1.0, mullX: 3, mullY: 4, roofPlant: true },
    ],
    note: 'ref: news.gatech.edu photo of the W front after the 2026 renovation. Loggia + hall split into two parts so the arcade and the tall windows can have different bays. Tower lancets and oriel approximated by tall arched windows. sv_02 from the E: one-storey brick service wing with tall white-framed windows, the hall roof behind.',
  },
  // ============================================================ Peters Parking Deck (1989)
  // Long low deck dug into the slope between Fowler St and Techwood Dr. From the streets it shows
  // two or three open tiers between plain buff precast spandrels; its roof carries the East Campus
  // tennis courts (N) and basketball courts (S), green-blue acrylic, with a strip of rooftop parking
  // between them and along the E edge.
  'Peters Parking Deck': {
    style: 'deck',
    wall: '#b2ab9c', accent: '#a8a191', trim: '#bdb6a6', floorH: 3.0, bay: 9, winH: 1.7, sill: 1.15, pierW: 0.5, parapet: 1.2,
    roof: { type: 'flat', mat: 'concrete', color: '#4a6a69', deck: false },
    roofPlant: false,
    features: [
      // the parking strip between the two court blocks, and the light-pole fence round the courts
      { type: 'box', at: [272, 90], w: 34, d: 20, h: 0.05, yaw: 17, color: '#8e8d89', mat: 'concrete' },
    ],
    note: 'ref: sat.jpg (courts on the roof, parking strip in the middle) and sv_04 from Fowler St (buff precast spandrels, open tiers). Low parapet fences round the courts only hinted.',
  },

  // ============================================================ Rich Computer Center (1955, additions 1970s-90s)
  // The campus data centre: low, almost windowless orange-red brick boxes with big rounded brick
  // corners (NW corner on Ferst/Atlantic, the curved walls of the entrance court), stepped down the
  // slope, flat gravel roofs crowded with chillers. A few small windows and service doors only.
  'Rich Computer Center Building': {
    style: 'brick-modern',
    mat: 'brick', wall: '#a0553d', trim: '#c9c0ae', base: '#a19a8c', baseH: 0.6, frame: '#3a3f44',
    bay: 7.5, floorH: 4.4, winW: 1.6, winH: 1.0, sill: 2.2, mullX: 2, mullY: 1, cornice: 0.6, band: 0, lintel: 0, parapet: 0.9,
    glass: '#1c242b', lit: 0.15, blinds: 0.1,
    roof: { type: 'flat', mat: 'gravel', color: '#7d7a74' },
    roofScreen: { setback: 6, h: 2.6, color: '#b7b4ad', mat: 'ribbed' },
    note: 'ref: sv_01 (curved windowless brick corner from the N), sv_04 (long blank brick walls from the W), sat (gravel roofs, rooftop chillers). Footprint corners are faceted, not truly rounded.',
  },

  // ============================================================ Architecture East (1952, Bush-Brown & Gailey / Heffernan)
  // International-style teaching block: three storeys of continuous aluminium ribbon windows
  // between thin buff concrete floor bands, open ground-floor piloti at the W court, flat white
  // roof; lower red-brick studio wing with a clerestory band to the S.
  'Architecture East': {
    style: 'midcentury',
    mat: 'concrete', wall: '#d2cdc1', trim: '#dcd8ce', trimMat: 'concrete', base: '#c3bdb0', baseMat: 'concrete', baseH: 0.3,
    accent: '#d2cdc1', frame: '#b9bdbf', glass: '#2b3a43', reflect: 0.5,
    bay: 1.6, floorH: 4.0, winW: 9, winH: 2.3, sill: 1.05, mullX: 1, mullY: 2, pierEvery: 0, band: 0, cornice: 0.5, lintel: 0, sillH: 0,
    parapet: 0.3, roof: { type: 'flat', mat: 'membrane', color: '#dad9d4' },
    sides: {
      E: { mat: 'brick', wall: '#9a5642', accent: '#9a5642', trim: '#d6d1c6', bay: 3.2, winW: 1.6, winH: 1.5, sill: 1.0, mullX: 2, mullY: 1, frame: '#3c4044' },
      W: { mat: 'brick', wall: '#9a5642', accent: '#9a5642', trim: '#d6d1c6', bay: 3.2, winW: 9, winH: 1.3, sill: 1.6, mullX: 3, mullY: 1, frame: '#3c4044' },
      S: { mat: 'brick', wall: '#9a5642', accent: '#9a5642', trim: '#d6d1c6', bay: 3.2, winW: 9, winH: 1.3, sill: 1.6, mullX: 3, mullY: 1, frame: '#3c4044' },
    },
    note: 'ref: g3d_n/e/s/w/top (N bar: four storeys of ribbon glazing between concrete bands; the stem and S block are red brick with smaller windows / window bands; white roofs), sv_01 from the N (ribbon windows between concrete floor bands, glass entrance), sv_04 from the W (piloti, set-back glazing), sat (white roofs). sv_03 shows a low red-brick studio wing with a clerestory band on the S that the map merges into this footprint at full height: not split out. Piloti not modelled.',
  },

  'Thomas Hinman Highbay Research Building': {
    style: 'midcentury',
    wall: '#8c4a38', accent: '#8c4a38', trim: '#cbc6ba', base: '#b0aaa0', frame: '#3b3f43',
    bay: 4.0, floorH: 5.5, winW: 9, winH: 1.5, sill: 1.1, mullX: 4, mullY: 1, pierEvery: 2, pierW: 0.45, cornice: 0.45, parapet: 0.5,
    glass: '#1e272e', reflect: 0.45,
    roof: { type: 'flat', mat: 'membrane', color: '#e2e1dc' },
    note: 'ref: sv_04 from the W (low dark-red brick block with a continuous window band, recessed entrance steps), sv_03 (concrete retaining wall and buff panel service yard on the S), sat (white membrane roofs).',
  },

  // ============================================================ North Avenue Dining Hall (2007)
  // Two-storey-high glass dining pavilion on North Ave under the North Ave Apartments: a tall
  // aluminium curtain wall on a low brick sill, a white metal-panel band above, flat planted roof.
  'North Avenue Dining Hall': {
    style: 'curtain',
    height: 8.5, mat: 'panel', wall: '#e4e3de', trim: '#ecebe6', trimMat: 'panel', base: '#97503b', baseMat: 'brick', baseH: 0.9,
    frame: '#c9ccce', glass: '#3a4d58', reflect: 0.6, bay: 1.7, floorH: 8.0, winW: 9, winH: 6.4, sill: 0.3, mullX: 1, mullY: 2, spandrel: 0,
    cornice: 0.2, parapet: 0.4, roof: { type: 'flat', mat: 'sedum', color: '#6f7458' }, roofPlant: false,
    sides: { S: { mat: 'brick', wall: '#9c5741', winW: 1.4, winH: 2.2, bay: 4, floorH: 4 } },
    note: 'ref: sv_01 from North Ave (glass curtain wall on brick sill, white panel band), sv_03 (S terrace against the apartment towers), sat (planted roof). Map height 12.9 is too tall from the street side: set 8.5.',
  },

  // ============================================================ Glenn and Towers (1947, rebuilt 2017-19)
  // Twin five-storey halls either side of the green N of Brittain, each a long N-S spine with
  // cross wings, in the East Campus idiom: orange-red brick, cast-stone window surrounds, string
  // course over the ground floor, steep slate gables with stone copings on every wing end.
  'William H. Glenn Residence Hall': {
    ...GOTHIC_DORM,
    hidden: true,
    wall: '#9a5039', floorH: 3.2, winW: 1.25, winH: 1.75, mullX: 2, mullY: 3, band: 0, lintel: 0.3,
    roof: { type: 'gable', mat: 'slate', color: '#5d5a58', pitch: 45, overhang: 0.2 },
    parts: [
      { ring: rect(452, 211, 464, 278), height: 16 },
      { ring: rect(436, 223, 468, 235), height: 16 },
      { ring: rect(438, 266, 450, 294), height: 16 },
      { ring: rect(450, 266, 466, 273), height: 16, roof: { type: 'gable', mat: 'slate', color: '#5d5a58', pitch: 45, ridge: 'short' } },
    ],
    features: [],
    note: 'ref: housing.gatech.edu photo (W gable end with name plate). Five storeys + slate gables checked against photo; wing roofs built as one gabled part per wing. Footprint from the map.',
  },
  'Donigan Dean Towers Residence Hall': {
    ...GOTHIC_DORM,
    hidden: true,
    wall: '#9a5039', floorH: 3.2, winW: 1.25, winH: 1.75, mullX: 2, mullY: 3, band: 0, lintel: 0.3,
    roof: { type: 'gable', mat: 'slate', color: '#5d5a58', pitch: 45, overhang: 0.2 },
    parts: [
      { ring: rect(498, 212, 510, 278), height: 16 },
      { ring: rect(494, 224, 525, 236), height: 16 },
      { ring: rect(511, 266, 523, 290), height: 16 },
      { ring: rect(496, 266, 511, 273), height: 16, roof: { type: 'gable', mat: 'slate', color: '#5d5a58', pitch: 45, ridge: 'short' } },
    ],
    note: 'ref: housing.gatech.edu photo of the W entrance (stone door surround, five storeys). Mirror image of Glenn.',
  },

  // ============================================================ Wardlaw Center (south end zone, 1980s; 2016 refit)
  // Office block forming the S end of Bobby Dodd Stadium, its N face the end-zone wall and its S face
  // a long shallow curve on North Ave: red brick with white precast bands at every floor, wide
  // punched windows in long rows, flat roof with the end-zone terrace and scoreboard behind.
  'Wardlaw Center': {
    style: 'brick-modern',
    wall: '#a65a44', trim: '#e2ddd2', trimMat: 'concrete', base: '#cfc9bc', baseH: 1.2, frame: '#5a6066',
    bay: 3.6, floorH: 4.0, winW: 2.5, winH: 1.8, sill: 0.95, mullX: 3, mullY: 1, band: 0.45, cornice: 0.8, sillH: 0.12, lintel: 0,
    glass: '#24323c', reflect: 0.55,
    roof: { type: 'flat', mat: 'membrane', color: '#c4c1ba' },
    sides: { N: { mat: 'concrete', wall: '#c9c6bf', bay: 7, winW: 4.5, winH: 2.4, band: 0.3, frame: '#c8c8c4' } },
    note: 'ref: sv_02 / sv_04 from North Ave (curved brick front, white bands, rows of wide windows), sv_03 (grey precast frame on the stadium side), sat (flat roof, curved S edge). The stadium itself is a separate landmark.',
  },
  'Glenn-Towers Connector': {
    style: 'curtain',
    height: 8, wall: '#9aa3a8', frame: '#e6e6e2', glass: '#334650', reflect: 0.55, bay: 1.6, floorH: 4.0, spandrel: 0, baseH: 0.4, base: '#8d8a84',
    parapet: 0.3, roof: { type: 'flat', mat: 'sedum', color: '#6d6b55' }, roofPlant: false,
    features: [{ type: 'ledge', y: 8.1, d: 1.2, th: 0.35, color: '#efefea' }],
    note: 'ref: sv_01 from the N (two-storey glass box under a thin white roof edge), sat (planted roof, white frame). Brick wings either side belong to Glenn and Towers.',
  },

  // ============================================================ the 1920s-40s collegiate gothic halls
  'Harris Residence Hall': {
    ...GOTHIC_DORM,
    wall: '#8c4a36', floorH: 3.25, roof: { type: 'hip', mat: 'slate', color: '#57585c', pitch: 52, rise: 5.5 },
    features: [
      { type: 'tower', from: 'ground', at: [442, 401], w: 5.2, d: 5.2, yaw: 0, h: 18.5, winW: 1.0, winH: 1.5, bay: 2.6, parapet: 1.0, cornice: 0.5 },
      { type: 'gablet', side: 'S', t: 0.3, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.75, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'N', t: 0.5, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'W', t: 0.5, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'entrance', at: [443, 409], w: 2.0, h: 2.8, surround: true, surroundW: 0.5, frame: '#3a2c22' },
    ],
    note: 'ref: housing.gatech.edu photo: four storeys, cast-stone surrounds, steep gables and a square entrance tower in the re-entrant corner (position estimated). Gables approximated with gablets on a steep hipped roof.',
  },
  'Josiah Cloudman Residence Hall': {
    ...GOTHIC_DORM,
    wall: '#965039', floorH: 3.25, roof: { type: 'hip', mat: 'slate', color: '#57585c', pitch: 52, rise: 5.5 },
    features: [
      { type: 'tower', from: 'ground', at: [437.5, 320], w: 6, d: 5.5, yaw: 0, h: 19.5, winW: 1.3, winH: 1.9, bay: 2.8, parapet: 1.0, cornice: 0.5 },
      { type: 'portal', side: 'W', t: 0.55, w: 3.6, h: 3.6, d: 1.0, arch: 1, color: '#d4cbb5', mat: 'stone' },
      { type: 'gablet', side: 'W', t: 0.2, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'W', t: 0.85, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.6, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'E', t: 0.3, w: 7, h: 4.5, d: 5, coping: '#d4cbb5' },
    ],
    note: 'ref: housing.gatech.edu photo + sv_03 from the W (Techwood): four storeys, a square entrance tower rising above the eaves in the middle of the W front with a pointed stone doorway, stone-coped gables either side; sv_02 (S wing, slate roof).',
  },
  'Clark Howell Residence Hall': {
    ...GOTHIC_DORM,
    wall: '#9a5139', floorH: 3.3, roof: { type: 'hip', mat: 'slate', color: '#5a5a5d', pitch: 50, rise: 5 },
    features: [
      { type: 'gablet', side: 'W', t: 0.35, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'W', t: 0.6, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'N', t: 0.5, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.5, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'entrance', side: 'W', t: 0.47, w: 2.0, h: 2.8, surround: true, surroundW: 0.55, frame: '#3a2c22' },
    ],
    note: 'ref: housing.gatech.edu photo: three storeys, twin stone-coped gables flanking a pointed-arch stone doorway, bay window. Which wall the photo shows is estimated (W, onto the Brittain lawn).',
  },
  'Harrison Residence Hall': {
    ...GOTHIC_DORM,
    wall: '#9a5139', floorH: 3.3, roof: { type: 'hip', mat: 'slate', color: '#5a5a5d', pitch: 50, rise: 5 },
    features: [
      { type: 'gablet', side: 'W', t: 0.5, w: 7, h: 4.6, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.5, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'E', t: 0.5, w: 6, h: 4.2, d: 5, coping: '#d4cbb5' },
      { type: 'entrance', side: 'W', t: 0.5, w: 2.0, h: 2.8, surround: true, surroundW: 0.55, frame: '#3a2c22' },
    ],
    note: 'ref: housing.gatech.edu photo: three storeys + attic gable over a stone oriel / entrance bay. Wall the photo shows estimated.',
  },
  'Julis L. Brown Residence Hall': {
    ...GOTHIC_DORM,
    height: 13, wall: '#8e4a37', floorH: 3.2, roof: { type: 'gable', mat: 'slate', color: '#56575b', pitch: 50 },
    features: [
      { type: 'gablet', side: 'E', t: 0.2, w: 6, h: 4.3, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'E', t: 0.6, w: 6, h: 4.3, d: 5, coping: '#d4cbb5' },
      { type: 'gablet', side: 'W', t: 0.4, w: 6, h: 4.3, d: 5, coping: '#d4cbb5' },
      { type: 'entrance', side: 'E', t: 0.42, w: 2.0, h: 2.8, surround: true, surroundW: 0.5, frame: '#3a2c22' },
    ],
    note: 'ref: housing.gatech.edu photo + sv_01/03/04: four storeys on the street side (map says 3, height raised), stone oriel over the arched door, twin stone-coped gables at the S end, dark slate.',
  },
  'John M. Smith Residence Hall': {
    ...GOTHIC_DORM,
    wall: '#8f4b3a', floorH: 3.2, winW: 1.2, roof: { type: 'hip', mat: 'slate', color: '#55565b', pitch: 55, rise: 4.5 },
    features: [
      { type: 'gablet', side: 'N', t: 0.5, w: 9, h: 6, d: 6, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.25, w: 4, h: 2.8, d: 4, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.5, w: 4, h: 2.8, d: 4, coping: '#d4cbb5' },
      { type: 'gablet', side: 'S', t: 0.75, w: 4, h: 2.8, d: 4, coping: '#d4cbb5' },
      { type: 'gablet', side: 'N', t: 0.2, w: 4, h: 2.8, d: 4, coping: '#d4cbb5' },
      { type: 'gablet', side: 'N', t: 0.8, w: 4, h: 2.8, d: 4, coping: '#d4cbb5' },
    ],
    note: 'ref: gt renderings of the Smith/Howell pavilion show Smith behind: four brick storeys under a steep dark slate roof with a row of gabled dormers and a big central gable with an arched window (dormers approximated by small gablets). sv_01 (N entrance gable with tall arched stone window), sv_03 (long S front from North Ave), sv_04 (stone surrounds, darker purple-red brick).',
  },

  // ============================================================ 1960s brick slabs N of Glenn/Towers
  'Floyd Field Residence Hall': {
    ...SLAB_DORM,
    bay: 4.3, floorH: 3.0, winW: 3.4, winH: 0.95, sill: 1.15, mullX: 4, mullY: 1, glass: '#15191d', frame: '#2a2a2a', reflect: 0.3,
    sides: { N: { bay: 99, winW: 1.1, winH: 2.6, sill: 0.25, mullX: 1, mullY: 2, frame: '#2e3033' }, S: { bay: 99, winW: 1.1, winH: 2.6, sill: 0.25, mullX: 1, mullY: 2, frame: '#2e3033' } },
    features: [
      { type: 'canopy', side: 'S', t: 0.5, w: 6, d: 5, y: 3.2, posts: 2, color: '#e4e1da' },
      { type: 'ledge', side: 'E', y: 2.3, every: 3.0, top: 14, d: 0.6, th: 0.2, color: '#8f4b35', mat: 'brick' },
      { type: 'ledge', side: 'W', y: 2.3, every: 3.0, top: 14, d: 0.6, th: 0.2, color: '#8f4b35', mat: 'brick' },
    ],
    note: 'ref: housing.gatech.edu photo + sv_01..04: hooded window strips on the long sides like Hopkins; plain orange-red brick slab, flat roof, blank end wall with a single vertical strip of stair windows, flat white entrance canopy.',
  },
  'Arthur Hanson Residence Hall': {
    ...SLAB_DORM,
    bay: 4.3, floorH: 3.0, winW: 3.4, winH: 0.95, sill: 1.15, mullX: 4, mullY: 1, glass: '#15191d', frame: '#2a2a2a', reflect: 0.3,
    sides: { N: { bay: 99, winW: 1.1, winH: 2.6, sill: 0.25, mullX: 1, mullY: 2, frame: '#2e3033' }, S: { bay: 99, winW: 1.1, winH: 2.6, sill: 0.25, mullX: 1, mullY: 2, frame: '#2e3033' } },
    features: [
      { type: 'canopy', side: 'S', t: 0.3, w: 6, d: 5, y: 3.2, posts: 2, color: '#e4e1da' },
      { type: 'ledge', side: 'E', y: 2.3, every: 3.0, top: 14, d: 0.6, th: 0.2, color: '#8f4b35', mat: 'brick' },
      { type: 'ledge', side: 'W', y: 2.3, every: 3.0, top: 14, d: 0.6, th: 0.2, color: '#8f4b35', mat: 'brick' },
    ],
    note: 'ref: housing.gatech.edu photo: twin of Field (blank end with stair-window slot, hooded strips on the long sides).',
  },
  'Isaac Stiles Hopkins Residence Hall': {
    ...SLAB_DORM,
    bay: 4.3, floorH: 3.0, winW: 3.4, winH: 0.95, sill: 1.15, mullX: 4, mullY: 1, glass: '#15191d', frame: '#2a2a2a', reflect: 0.3,
    features: [{ type: 'ledge', y: 2.3, every: 3.0, top: 14, d: 0.7, th: 0.2, color: '#8f4b35', mat: 'brick' }],
    note: 'ref: housing.gatech.edu photo: five storeys of short dark window strips, each under a projecting brick hood; plain brick between. Hoods approximated by continuous ledges at each floor.',
  },
  'Perry Residence Hall': {
    ...SLAB_DORM,
    bay: 4.3, floorH: 3.0, winW: 3.4, winH: 0.95, sill: 1.15, mullX: 4, mullY: 1, glass: '#15191d', frame: '#2a2a2a', reflect: 0.3,
    features: [{ type: 'ledge', side: 'S', y: 2.3, every: 3.0, top: 14, d: 0.7, th: 0.2, color: '#8f4b35', mat: 'brick' }],
    note: 'ref: housing.gatech.edu photo: the same hooded window strips as Hopkins, with a vertical glazed stair slot; sv_01 shows the N side with plain paired windows and no hoods, sv_04 a concrete stair/service block at the W end.',
    sides: { N: { winW: 1.1, group: 2, gap: 0.3, winH: 1.2, sill: 1.0, mullX: 2 } },
  },
  'Kenneth Gordon Matheson Residence Hall': {
    ...SLAB_DORM,
    bay: 3.6, floorH: 3.0, winW: 1.1, winH: 1.2, sill: 1.0, group: 2, gap: 0.3, mullX: 2, mullY: 1, glass: '#1a2026', frame: '#d8d4ca',
    note: 'ref: housing.gatech.edu photo + sv_01..04: four-storey plain orange-red brick, pairs of small horizontal windows, flat roof, stack of projecting concrete balconies at the W end (not modelled), broad entrance stair on Techwood. No hoods (unlike Perry/Hopkins).',
  },
  'Hayes and Gray Houses': {
    ...HOUSE_DORM,
    roof: { type: 'hip', mat: 'shingle', color: '#55504c', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'gablet', side: 'S', t: 0.25, w: 8, h: 3.5, d: 5, color: '#8f4a39' },
      { type: 'gablet', side: 'S', t: 0.75, w: 8, h: 3.5, d: 5, color: '#8f4a39' },
      { type: 'entrance', side: 'S', t: 0.25, w: 1.8, h: 2.4, frame: '#f0eee8', glass: '#2a3238' },
      { type: 'entrance', side: 'S', t: 0.75, w: 1.8, h: 2.4, frame: '#f0eee8', glass: '#2a3238' },
    ],
    note: 'ref: housing.gatech.edu photos: three-storey red-brick houses, white trim, front gables with louvred vents over the doors, shingle roofs.',
  },
  'Jack C. Stein and Goldin Houses': {
    ...HOUSE_DORM,
    roof: { type: 'hip', mat: 'shingle', color: '#55504c', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'gablet', side: 'N', t: 0.25, w: 8, h: 3.5, d: 5, color: '#8f4a39' },
      { type: 'gablet', side: 'N', t: 0.75, w: 8, h: 3.5, d: 5, color: '#8f4a39' },
    ],
    note: 'ref: housing.gatech.edu photos: twin of Hayes/Gray.',
  },
  // ============================================================ Greek and religious houses
  'Alpha Delta Chi': {
    style: 'house', height: 6.6, mat: 'siding', wall: '#4b5a70', trim: '#f2f0ea', frame: '#f2f0ea', base: '#6d6259', accent: '#2a2f38', shutters: 0,
    floorH: 3.0, bay: 3.2, winW: 1.0, winH: 1.5,
    roof: { type: 'gable', mat: 'shingle', color: '#3d3e42', pitch: 38, overhang: 0.4 },
    features: [{ type: 'colonnade', side: 'E', w: 9, d: 2.2, h: 2.7, spacing: 2.2, colR: 0.12, square: true, color: '#f2f0ea', roofColor: '#3d3e42' }],
    note: 'ref: sv_03/sv_04: slate-blue clapboard house, white trim and porch rail, dark shingle gable roof. Footprint rotated 45 deg; porch side estimated.',
  },
  'Paul H. Heffernan Architecture Archive House': {
    style: 'greek', height: 6.2, wall: '#8a4636', shutters: 0, floorH: 3.0, winW: 1.5, winH: 1.4, mullX: 3, mullY: 2,
    roof: { type: 'hip', mat: 'shingle', color: '#6a6966', pitch: 24, overhang: 0.7 },
    sides: { N: { winW: 2.6, winH: 2.2, sill: 0.4, mullX: 4, mullY: 2, bay: 2.8, frame: '#f2f0ea' } },
    note: 'ref: sv_01 (glazed porch under a hipped roof on 5th St), sv_03 (brick split-level behind, wooden deck). Glass porch approximated by big N windows.',
  },
  'Methodist Center (Wesley Foundation)': {
    style: 'midcentury', mat: 'stucco', wall: '#e7e3d9', trim: '#efece5', trimMat: 'plain', accent: '#ece9e1', frame: '#e9e6df',
    height: 5.6, base: '#9b5843', baseMat: 'brick', baseH: 0.8, bay: 3.0, floorH: 4.8, winW: 2.4, winH: 3.6, sill: 0.3, mullX: 2, mullY: 1, pierEvery: 1, pierW: 0.45,
    glass: '#2d3a40', reflect: 0.4, cornice: 0.8, parapet: 0.2, roof: { type: 'flat', mat: 'membrane', color: '#5e6064' },
    features: [{ type: 'ledge', d: 1.4, th: 0.5, color: '#efece5' }],
    note: 'ref: sv_01/sv_02/sv_03: 1960s pavilion, white piers framing full-height glass, thin white roof edge, brick plinth and planters; sv_04: plain brick block at the back (not split out).',
  },
  'Grace House': {
    style: 'house', height: 5.6, mat: 'siding', wall: '#e6e2d8', trim: '#f4f2ec', base: '#8d7f6c', baseMat: 'rubble', baseH: 0.9, shutters: 0,
    roof: { type: 'gable', mat: 'shingle', color: '#6b6865', pitch: 40, overhang: 0.35 },
    walls: [{ at: [310, -116], mat: 'rubble', wall: '#a39684' }],
    features: [{ type: 'chimney', at: [312, -110], w: 1.2, d: 1.2, h: 2 }, { type: 'entrance', side: 'N', t: 0.5, w: 1.1, h: 2.2, frame: '#9c2a24', glass: '#9c2a24' }],
    note: 'ref: sv_01 from 5th St: storybook cottage, fieldstone front, white siding, steep grey gable, red door, chimney. Back (sv_03) is a raised screened porch over parking.',
  },
  'Sigma Phi Epsilon': {
    ...GREEK_BRICK, height: 7.2, wall: '#9a4a3a', shutters: 0, floorH: 3.4,
    roof: { type: 'hip', mat: 'shingle', color: '#4c4d52', pitch: 30, overhang: 0.5 },
    features: [
      { type: 'colonnade', side: 'N', t: 0.6, w: 14, d: 3, h: 3.4, spacing: 2.8, square: true, colR: 0.25, color: '#f1efe8', roofColor: '#4c4d52' },
      { type: 'gablet', side: 'N', t: 0.3, w: 2.6, h: 1.6, d: 2.5, color: '#f1efe8' },
      { type: 'gablet', side: 'N', t: 0.55, w: 2.6, h: 1.6, d: 2.5, color: '#f1efe8' },
      { type: 'gablet', side: 'N', t: 0.8, w: 2.6, h: 1.6, d: 2.5, color: '#f1efe8' },
    ],
    note: 'ref: grace-house/sv_04 (looks at SigEp from 5th St): red brick, white-columned front porch, white gabled dormers on a hipped roof, red doors.',
  },
  'Delta Chi': {
    ...GREEK_BRICK, height: 7.6, wall: '#9a4b3b', shutters: 0, floorH: 3.4,
    features: [
      { type: 'portico', side: 'N', t: 0.45, w: 8, d: 3.2, h: 6.6, columns: 4, color: '#f4f2ec' },
      { type: 'colonnade', side: 'N', t: 0.8, w: 9, d: 3, h: 3.2, spacing: 2.2, square: true, colR: 0.18, color: '#f4f2ec', roofColor: '#f4f2ec' },
    ],
    note: 'ref: heffernan/sv_04 and grace-house/sv_02: red brick, two-storey white Ionic portico with the name on the entablature, white side porches with lattice rails.',
  },
  'Delta Tau Delta': {
    ...GREEK_BRICK, height: 7.4, wall: '#a0533f', shutters: 0, floorH: 3.4,
    roof: { type: 'gable', mat: 'slate', color: '#5f6268', pitch: 42, overhang: 0.3 },
    features: [
      { type: 'gablet', at: [146.5, -40], w: 3.6, h: 2.6, d: 3 },
      { type: 'gablet', at: [148.5, -35.5], w: 3.6, h: 2.6, d: 3 },
      { type: 'gablet', at: [150.5, -31], w: 3.6, h: 2.6, d: 3 },
      { type: 'chimney', at: [150, -42], w: 1.6, d: 1.2, h: 3.5 },
      { type: 'chimney', at: [163, -24], w: 1.6, d: 1.2, h: 3.5 },
      { type: 'entrance', at: [149.5, -33], w: 1.6, h: 2.6, surround: '#efece4' },
    ],
    note: 'ref: sv_03 from 4th St (new red-brick house: steep grey roof, three brick gabled dormers, tall end chimneys, arched white doorway); also seen in architecture-east/sv_02.',
  },
  'Alpha Tau Omega': {
    ...GREEK_BRICK, height: 8.6, wall: '#985241', trim: '#e2ddd0', shutters: 0, floorH: 3.4, winW: 1.4, mullX: 3,
    roof: { type: 'hip', mat: 'slate', color: '#76767a', pitch: 48, overhang: 0.3 },
    features: [
      { type: 'gablet', side: 'S', t: 0.25, w: 6, h: 4.2, d: 5 },
      { type: 'gablet', side: 'S', t: 0.7, w: 6, h: 4.2, d: 5 },
      { type: 'gablet', side: 'W', t: 0.5, w: 6, h: 4.2, d: 5 },
      { type: 'entrance', side: 'S', t: 0.48, w: 1.6, h: 2.6, surround: '#e2ddd0' },
    ],
    note: 'ref: sv_03 (Tudor-revival front: red brick, several steep stone-coped gables, grey slate roof, arched door), sv_02 (rear with steel fire stairs), sat.',
  },
  'Phi Kappa Theta': {
    ...GREEK_BRICK, height: 7.2, wall: '#9a4c3c', shutters: 0, floorH: 3.4,
    features: [{ type: 'portico', side: 'E', t: 0.5, w: 9, d: 3.4, h: 6.6, columns: 4, pediment: 1.8, color: '#f4f2ec' }],
    note: 'ref: sv_02 (E front: red brick, two-storey white portico of four columns under a pediment with the letters), sv_01 (plain brick N side).',
  },
  'Delta Upsilon': {
    ...GREEK_BRICK, height: 7.0, wall: '#98493a', shutters: 0, floorH: 3.2,
    roof: { type: 'hip', mat: 'shingle', color: '#6a6865', pitch: 24, overhang: 0.6 },
    features: [
      { type: 'colonnade', side: 'N', t: 0.2, w: 8, d: 3, h: 3.0, spacing: 2.6, square: true, colR: 0.2, color: '#f1efe8', roofColor: '#6a6865' },
      { type: 'chimney', at: [386, -110], w: 1.6, d: 1, h: 2.5 },
    ],
    note: 'ref: sv_01 / sv_02: two-storey red-brick house, low hipped shingle roof, white-posted porch at the W end, brick chimney.',
  },
  'Phi Kappa Sigma': {
    ...GREEK_BRICK, height: 6.8, wall: '#8a6440', accent: '#5a4130', trim: '#d8c9a8', frame: '#e8e0cc', shutters: 0, floorH: 3.2, winW: 2.2, winH: 1.5, mullX: 3, mullY: 1,
    roof: { type: 'hip', mat: 'shingle', color: '#5b5650', pitch: 18, overhang: 0.8 },
    features: [{ type: 'colonnade', side: 'W', t: 0.5, w: 10, d: 2.4, h: 3.0, spacing: 3.3, square: true, colR: 0.2, color: '#6d5038', roofColor: '#6d5038' }],
    note: 'ref: sv_04 from the W: 1960s two-storey house painted brown/tan with wide windows, a central balcony and low hipped roof. Low confidence: other sv frames show neighbours.',
  },
  'Chi Psi': {
    ...GREEK_BRICK, height: 7.0, wall: '#94493a', shutters: 0, floorH: 3.3,
    roof: { type: 'hip', mat: 'shingle', color: '#5c5753', pitch: 26, overhang: 0.5 },
    features: [{ type: 'box', on: 'ground', at: [364, 50], w: 7, d: 4, h: 6.2, yaw: -45, mat: 'glass', color: '#dfe2e0' }],
    note: 'ref: sv_02 (long two-storey red-brick house, white glazed sun-porch bay at the front), alpha-delta-chi/sv_02 (letters, white balcony). Sun-porch position estimated.',
  },
  'Kappa Alpha': {
    ...GREEK_BRICK, wall: '#9a4a39', shutters: 0, floorH: 3.6, height: 8,
    roof: { type: 'hip', mat: 'shingle', color: '#4f4f52', pitch: 24, overhang: 0.4 },
    features: [{ type: 'portico', side: 'W', t: 0.5, w: 13, d: 3.8, h: 7.2, columns: 6, pediment: 2.4, color: '#f4f2ec' }],
    note: 'ref: sv_custom_01 from Techwood Dr: two-storey red-brick Georgian, big white pedimented portico of six columns with the letters in the tympanum, facing W.',
  },
  'Phi Mu': {
    ...GREEK_BRICK, wall: '#9c4b3a', accent: '#1d1f22', shutters: 1, floorH: 3.5, height: 7.5, winW: 1.15,
    roof: { type: 'hip', mat: 'shingle', color: '#4b4c50', pitch: 24, overhang: 0.4 },
    features: [{ type: 'portico', side: 'N', t: 0.5, w: 9, d: 3, h: 6.8, columns: 4, color: '#f4f2ec' }],
    note: 'ref: sv_custom_01 from 5th St: two-storey red-brick house, black shutters, white four-column portico with a flat entablature, French doors below.',
  },
  'Sigma Alpha Epsilon': {
    ...GREEK_BRICK, wall: '#9a5a44', shutters: 0, floorH: 3.3,
    roof: { type: 'hip', mat: 'shingle', color: '#585653', pitch: 28, overhang: 0.4 },
    note: 'ref: sv_custom_01 only shows the back across a parking lot: brick, hipped roof, rear deck. Front not verified.',
  },
  'Delta Sigma Phi': {
    ...GREEK_BRICK, wall: '#9a503d', shutters: 0, floorH: 3.2, height: 9.6, base: '#a99d8b', baseMat: 'stone', baseH: 1.1, winW: 1.0,
    roof: { type: 'hip', mat: 'shingle', color: '#55565a', pitch: 38, overhang: 0.35 },
    features: [
      { type: 'gablet', side: 'S', t: 0.3, w: 7, h: 4, d: 5, coping: true },
      { type: 'gablet', side: 'W', t: 0.5, w: 7, h: 4, d: 5, coping: true },
      { type: 'gablet', side: 'E', t: 0.5, w: 7, h: 4, d: 5, coping: true },
    ],
    note: 'ref: sv_02/03/04: 2000s three-storey red-brick house, steep grey roof with several front gables, stone plinth, granite retaining walls and steps to the street.',
  },
  'Theta Xi': {
    ...GREEK_BRICK, mat: 'timber', wall: '#ebe6d8', trim: '#4a3c30', frame: '#2f2a26', accent: '#4a3c30', shutters: 0,
    base: '#a69683', baseMat: 'rubble', baseH: 3.4, floorH: 3.2, winW: 1.1, mullX: 2, mullY: 3,
    roof: { type: 'hip', mat: 'shingle', color: '#5c5e62', pitch: 46, overhang: 0.4 },
    features: [
      { type: 'gablet', side: 'W', t: 0.3, w: 8, h: 5.5, d: 6, color: '#ebe6d8' },
      { type: 'gablet', side: 'W', t: 0.75, w: 6, h: 4.5, d: 5, color: '#ebe6d8' },
      { type: 'gablet', side: 'E', t: 0.5, w: 8, h: 5.5, d: 6, color: '#ebe6d8' },
      { type: 'portal', side: 'W', t: 0.45, w: 3.2, h: 3.2, d: 1.6, arch: 1, color: '#a69683', mat: 'rubble' },
    ],
    note: 'ref: sv_03 (W front) and sv_01: Tudor revival, fieldstone ground storey, cream stucco with dark half-timbering above, several steep front gables, grey shingles, arched stone entry.',
  },
  'Beta Theta Pi': {
    ...GREEK_BRICK, wall: '#984a39', accent: '#2b3135', shutters: 1, floorH: 3.4, height: 7.5,
    roof: { type: 'hip', mat: 'shingle', color: '#5e5c5a', pitch: 34, overhang: 0.4 },
    features: [
      { type: 'colonnade', side: 'E', t: 0.5, w: 16, d: 3, h: 6.6, spacing: 3.2, colR: 0.3, color: '#f4f2ec', roofColor: '#f4f2ec' },
      { type: 'gablet', side: 'E', t: 0.3, w: 4, h: 2.8, d: 3, color: '#f1efe8' },
      { type: 'gablet', side: 'E', t: 0.5, w: 4, h: 2.8, d: 3, color: '#f1efe8' },
      { type: 'gablet', side: 'E', t: 0.7, w: 4, h: 2.8, d: 3, color: '#f1efe8' },
    ],
    note: 'ref: sv_02 (E front: red brick, white two-storey colonnade, three white-trimmed gabled dormers, dark shutters, brick terrace wall), sv_01 (gabled N wing).',
  },
  'Sigma Nu': {
    ...GREEK_BRICK, wall: '#9a4b3a', shutters: 0, floorH: 3.4, height: 7.2, base: '#9a9184', baseMat: 'rubble', baseH: 1.2,
    roof: { type: 'hip', mat: 'shingle', color: '#55524f', pitch: 26, overhang: 0.5 },
    features: [
      { type: 'portico', side: 'E', t: 0.5, w: 9, d: 3.2, h: 6.6, columns: 4, pediment: 1.8, color: '#f4f2ec' },
      { type: 'colonnade', side: 'E', t: 0.15, w: 8, d: 2.8, h: 3.2, spacing: 2.6, square: true, colR: 0.15, color: '#f4f2ec', roofColor: '#f4f2ec' },
    ],
    note: 'ref: sv_01/02/04 from Fowler St: two-storey red brick on a granite retaining wall, white pedimented portico with balcony rail, white side porches.',
  },
  'Sigma Chi': {
    ...GREEK_BRICK, wall: '#9b5240', shutters: 0, floorH: 3.2, height: 9.6,
    roof: { type: 'hip', mat: 'shingle', color: '#615f5c', pitch: 26, overhang: 0.5 },
    features: [{ type: 'portico', at: [402.5, 9.5], w: 6, d: 2.6, h: 6.2, columns: 4, color: '#f4f2ec' }],
    note: 'ref: sv_01..04 from Techwood Dr: three-storey red brick with hipped roofs, a curved white-columned entrance portico at the rounded SE corner (straight portico here), granite street wall.',
  },
  'Catholic Center': {
    style: 'brick-modern', height: 8.0, wall: '#9a4e3b', trim: '#c8c2b5', frame: '#3b3f44', bay: 4.2, floorH: 3.8, winW: 1.0, winH: 2.6, sill: 0.6, mullX: 1, mullY: 3,
    roof: { type: 'flat', mat: 'membrane', color: '#a9a8a3' },
    features: [
      { type: 'panel', side: 'N', t: 0.6, w: 1.4, h: 8, y: 0.6, mat: 'glass', frame: true, mullY: 6 },
      { type: 'trellis', on: 'ground', at: [318, -7], w: 6, d: 4, y: 3, yaw: 30, posts: true, color: '#5a4735' },
    ],
    note: 'ref: alpha-delta-chi/sv_01 (looks at it from the N): modern red-brick block with a tall slot window, a timber pergola over the patio. sat: flat roof; sv_01: brick upper storey with a band of square windows oversailing glazing.',
  },
  'Phi Kappa Tau': {
    ...GREEK_BRICK, wall: '#9e5442', shutters: 0, floorH: 3.4, height: 9.6, arch: 0.4,
    roof: { type: 'hip', mat: 'shingle', color: '#5d5a57', pitch: 28, overhang: 0.4 },
    features: [
      { type: 'chimney', at: [329, -50], w: 1.8, d: 1.2, h: 3 },
      { type: 'trellis', on: 'ground', at: [339, -38], w: 6, d: 4, y: 3, yaw: 22, posts: true, color: '#6d5843' },
    ],
    note: 'ref: sv_02 (three-storey red brick, white-framed arched windows, timber pergola on the lawn), sv_04 (tall chimney, glazed stair bay).',
  },
  'Alpha Chi Omega': {
    ...GREEK_BRICK, wall: '#eeece5', mat: 'brick', jointTone: 0.85, jointK: 0.3, trim: '#f7f6f2', accent: '#1f2326', shutters: 1, floorH: 3.4, height: 7.4,
    roof: { type: 'hip', mat: 'shingle', color: '#5a5a5d', pitch: 26, overhang: 0.4 },
    features: [{ type: 'colonnade', side: 'W', t: 0.5, w: 10, d: 3, h: 3.2, spacing: 2.5, colR: 0.2, color: '#f7f6f2', roofColor: '#f7f6f2' }],
    note: 'ref: sv_04 (W front): white-painted brick two-storey colonial, black shutters, white-columned front porch, steps up the bank; sv_01 white gable end.',
  },
  'Christian Campus Fellowship': {
    ...GREEK_BRICK, height: 7.6, wall: '#9c5440', shutters: 0, floorH: 3.3,
    roof: { type: 'hip', mat: 'shingle', color: '#5e5d5c', pitch: 30, overhang: 0.4 },
    features: [
      { type: 'gablet', side: 'W', t: 0.5, w: 8, h: 4, d: 6, color: '#9c5440' },
      { type: 'panel', side: 'W', t: 0.5, y: 6.6, w: 1.4, h: 1.4, mat: 'glass', frame: '#f1efe8' },
    ],
    note: 'ref: sv_03 (W front: red brick with a front gable pierced by a round window), sv_01/04 (hipped brick wings behind).',
  },
  'Pi Kappa Phi': {
    ...GREEK_BRICK, wall: '#efe8d6', trim: '#f8f7f3', accent: '#2d3236', shutters: 0, floorH: 3.5, height: 10.5,
    roof: { type: 'hip', mat: 'shingle', color: '#5a5a5e', pitch: 24, overhang: 0.5 },
    features: [{ type: 'portico', side: 'N', t: 0.5, w: 11, d: 3.6, h: 9.6, columns: 6, pediment: 2.4, color: '#f8f7f3' }],
    note: 'ref: sv_01 from 5th St: big cream-painted three-storey house, full-height white portico of six columns under a pediment with an oculus.',
  },
  'Pi Kappa Alpha': {
    ...GREEK_BRICK, wall: '#9a4e3c', shutters: 0, floorH: 3.4, height: 7.2,
    roof: { type: 'hip', mat: 'shingle', color: '#55565a', pitch: 24, overhang: 0.4 },
    features: [{ type: 'portico', side: 'N', t: 0.5, w: 8, d: 3, h: 6.6, columns: 4, pediment: 1.8, color: '#f6f4ef' }],
    note: 'ref: sv_01/02/03: long two-storey red-brick house, white pedimented four-column portico on the N front.',
  },
  'Alpha Delta Pi': {
    ...GREEK_BRICK, wall: '#9b5240', shutters: 0, floorH: 3.4, height: 7.4,
    roof: { type: 'hip', mat: 'shingle', color: '#5f6064', pitch: 32, overhang: 0.4 },
    features: [
      { type: 'colonnade', side: 'W', t: 0.5, w: 10, d: 3, h: 3.4, spacing: 2.5, colR: 0.22, color: '#f6f4ef', roofColor: '#f6f4ef' },
      { type: 'gablet', side: 'W', t: 0.3, w: 3.4, h: 2.4, d: 3, color: '#9b5240' },
      { type: 'gablet', side: 'W', t: 0.7, w: 3.4, h: 2.4, d: 3, color: '#9b5240' },
    ],
    note: 'ref: sv_04 (W front on Techwood: two-storey red brick, gabled dormers in a grey roof, white-columned porch), sv_01/03 (porch columns, dark shutters).',
  },
  'Lambda Chi Alpha': {
    ...GREEK_BRICK, wall: '#94493a', shutters: 0, floorH: 3.6, height: 9.5, cornice: 0.7,
    roof: { type: 'hip', mat: 'shingle', color: '#65686c', pitch: 18, overhang: 0.6 },
    sides: { W: { mat: 'block', wall: '#7a6a62', jointTone: 0.15, jointK: 1, bay: 99, winW: 0.01, winH: 0.01, baseH: 0.3 } },
    features: [
      { type: 'colonnade', side: 'N', t: 0.2, w: 9, d: 3, h: 3.4, spacing: 2.6, colR: 0.22, color: '#f6f4ef', roofColor: '#6a6b6e' },
      { type: 'chimney', at: [376, -73], w: 1.8, d: 1.2, h: 3 },
    ],
    note: 'ref: sv_01 (N front: red brick, white-columned porch, big brick chimney), sv_04 (W wall entirely a 1960s pierced breeze-block screen under a deep white eave, arched windows on the S). Screen approximated by dark block wall.',
  },
  'Alpha Epsilon Pi': {
    style: 'brick-modern', wall: '#c9b18c', trim: '#7a5a45', trimMat: 'concrete', base: '#7a5a45', baseMat: 'brick', baseH: 0.8, frame: '#2a2d31',
    bay: 3.6, floorH: 3.4, winW: 2.2, winH: 1.6, sill: 0.9, mullX: 2, mullY: 1, band: 0.4, cornice: 0.6, glass: '#1e262d',
    roof: { type: 'flat', mat: 'membrane', color: '#b4b2ac' },
    features: [{ type: 'ledge', side: 'E', y: 3.4, d: 1.8, th: 0.25, color: '#5f4a3c' }],
    note: 'ref: sv_custom_01 from Techwood Dr: 2000s three-storey buff brick with brown brick bands and base, dark punched windows, flat roof with a deep cornice, timber balcony over the entrance.',
  },
  'Alpha Phi': {
    ...GREEK_BRICK, wall: '#9e5440', shutters: 0, floorH: 3.4, height: 10.2, winW: 1.2,
    roof: { type: 'hip', mat: 'shingle', color: '#6e7074', pitch: 26, overhang: 0.4 },
    features: [
      { type: 'colonnade', side: 'W', t: 0.3, w: 8, d: 3, h: 3.4, spacing: 2.6, colR: 0.25, color: '#f6f4ef', roofColor: '#f6f4ef' },
      { type: 'ledge', side: 'W', y: 6.8, d: 1.2, th: 0.25, color: '#f6f4ef' },
    ],
    note: 'ref: sv_custom_01 from Fowler St: three-storey red brick, white-columned entrance porch, arched porch openings and iron balconies, grey hipped roof.',
  },
  'Westminster Christian Fellowship (WCF)': {
    style: 'midcentury', height: 4.2, wall: '#8d5a45', accent: '#8d5a45', trim: '#3c3a37', trimMat: 'plain', frame: '#2e3033',
    bay: 3.6, floorH: 4.0, winW: 2.4, winH: 2.0, sill: 0.6, mullX: 2, mullY: 1, cornice: 0.7, parapet: 0.2,
    roof: { type: 'flat', mat: 'membrane', color: '#5a5a5a' },
    features: [{ type: 'ledge', d: 1.0, th: 0.6, color: '#3c3a37' }],
    note: 'ref: sv_custom_01 from Techwood Dr: low one-storey 1960s brick pavilion, dark deep fascia, glass entrance. Map height 12.3 is far too tall: set 4.2.',
  },
};

/** Free-standing structures in this zone that are not in the map data. */
export const additions = [];
