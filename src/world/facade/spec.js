import * as THREE from 'three';
import { hash2, makeRng } from '../../core/math.js';
import { materialIndex } from './materials.js';
import { FACADE_TEXELS } from './shader.js';

// Turns "what kind of building is this" into the numbers the building shader and mesher need.
//
// A building's look is a flat object of facade fields (FACADE_DEFAULTS lists them all) plus a roof,
// optional per-side overrides and a list of features. It comes from, in order:
//   1. a named STYLE (the archetypes below), chosen by an authored spec or guessed from the map data
//   2. small seeded variations for buildings nobody has authored, so a street of them is not uniform
//   3. the authored spec for that building (src/data/buildings/*.js), which wins field by field
// docs/BUILDINGS.md explains every field with pictures-in-words; keep it in step with this file.

export const FACADE_DEFAULTS = {
  // --- surfaces
  mat: 'brick', // wall material: brick brick_flemish stone concrete stucco panel ribbed siding block timber rubble plain
  wall: '#8a5444', // wall colour
  jointTone: null, // mortar / seam brightness 0..1 (null = the material's usual)
  jointK: null, // how strongly joints show 0..1 (null = the material's usual)
  trim: '#d6cfbf', // sills, lintels, belt courses, cornice
  trimMat: 'stone',
  base: '#b9b2a4', // plinth colour
  baseMat: 'stone',
  baseH: 0.6, // plinth height (m); 0 = none
  accent: '#77736b', // piers, spandrel panels, shutters
  frame: '#e4e0d4', // window frames and glazing bars
  glass: '#1c2630', // what you see through the glass by day
  reflect: 0.45, // 0 = clear glass, 1 = mirror
  glassType: 0, // 0 window glass, 2 open void (parking deck, arcade)
  // --- layout (metres)
  bay: 3.4, // nominal bay width; bays stretch to fill each wall exactly
  floorH: 3.7, // storey height
  groundH: 0, // ground storey height when it differs (0 = same as floorH)
  ground: 'same', // ground storey: same | storefront | arcade | blank
  // --- the opening in each bay of each storey
  winW: 1.3, // width of one window (>= bay makes a continuous ribbon)
  winH: 1.8, // height (sill + winH >= storey height on a ribbon makes a curtain wall)
  sill: 0.95, // sill height above the floor line
  arch: 0, // 0 square head .. 1 semicircular head
  group: 1, // windows per bay
  gap: 0.25, // wall between grouped windows
  mullX: 2, // panes across
  mullY: 2, // panes up
  // --- trim (metres; 0 = none)
  band: 0, // belt course at every floor line
  cornice: 0.35, // band at the top of the wall
  lintel: 0.18,
  sillH: 0.1,
  pierEvery: 0, // a pier on every Nth bay line (0 = none)
  pierW: 0.5,
  spandrel: 0, // 0 spandrels are wall, 1 accent-colour panels, 2 opaque spandrel glass (curtain walls)
  shutters: 0, // 1 = shutters in the accent colour
  balcony: 0, // 1 = balcony slab + glass rail at every opening above the ground storey
  parapet: 0.6, // wall above the roof line (flat roofs)
  // --- life
  lit: 0.3, // share of windows lit at night
  blinds: 0.35, // share of windows with blinds part-drawn
};

const JOINTS = {
  brick: [0.36, 0.8], brick_flemish: [0.4, 0.8], stone: [0.2, 0.55], concrete: [0.2, 0.5], stucco: [0.3, 0], panel: [0.1, 0.6],
  ribbed: [0.15, 0.45], siding: [0.12, 0.7], block: [0.32, 0.7], timber: [0.1, 0.7], rubble: [0.24, 0.8], plain: [0.3, 0],
};

/** Archetypes. Each is a partial facade + roof; authored specs name one with `style` and override fields. */
export const STYLES = {
  // Georgia Tech's historic core: dark red brick in Flemish bond, limestone trim, tall double-hung sashes
  collegiate: {
    mat: 'brick_flemish', wall: '#84463a', trim: '#d9d1bd', base: '#c9c1ae', baseH: 1.0, frame: '#ece8dc',
    bay: 3.0, floorH: 4.0, winW: 1.15, winH: 2.25, sill: 0.85, mullX: 3, mullY: 4, band: 0.22, cornice: 0.7, lintel: 0.26, sillH: 0.12,
    parapet: 0, roof: { type: 'hip', mat: 'slate', color: '#4b4e54', pitch: 32 },
  },
  // 1950s-70s teaching blocks: brick piers, continuous aluminium strip windows, concrete coping
  midcentury: {
    mat: 'brick', wall: '#8f5644', trim: '#c9c5ba', trimMat: 'concrete', base: '#b5b0a5', baseMat: 'concrete', baseH: 0.5, frame: '#b9bcc0',
    bay: 3.6, floorH: 3.8, winW: 9, winH: 1.7, sill: 0.95, mullX: 3, mullY: 1, pierEvery: 1, pierW: 0.5, accent: '#8f5644',
    cornice: 0.3, lintel: 0, sillH: 0.08, glass: '#1b2732', reflect: 0.5,
    roof: { type: 'flat', mat: 'gravel', color: '#9c988e' },
  },
  // 1990s-2010s campus buildings: red brick with big punched openings, precast bands and base, dark frames
  'brick-modern': {
    mat: 'brick', wall: '#8d4c3b', trim: '#cfc8b9', trimMat: 'concrete', base: '#c7c0b1', baseMat: 'concrete', baseH: 1.1, frame: '#3b4046',
    bay: 3.8, floorH: 4.3, winW: 2.5, winH: 2.3, sill: 0.8, mullX: 3, mullY: 2, band: 0.28, cornice: 0.5, lintel: 0, sillH: 0.14,
    glass: '#1a252e', reflect: 0.55, blinds: 0.25,
    roof: { type: 'flat', mat: 'membrane', color: '#bdbbb4' },
  },
  // glass curtain wall with opaque spandrel bands
  curtain: {
    mat: 'panel', wall: '#8795a0', trim: '#aeb4b9', trimMat: 'panel', base: '#6f7478', baseMat: 'stone', baseH: 0.5, frame: '#7e868d',
    bay: 1.5, floorH: 4.0, winW: 9, winH: 9, sill: 0, mullX: 1, mullY: 1, spandrel: 2, accent: '#3d4b57', cornice: 0.4, lintel: 0, sillH: 0,
    glass: '#2a3a47', reflect: 0.85, blinds: 0.1, lit: 0.42, parapet: 0.9,
    roof: { type: 'flat', mat: 'membrane', color: '#a9aaa8' },
  },
  // concrete-framed tower or slab with a regular grid of windows
  precast: {
    mat: 'concrete', wall: '#c8c3b8', trim: '#d8d4ca', trimMat: 'concrete', base: '#aeaaa0', baseMat: 'concrete', baseH: 0.8, frame: '#55595e',
    bay: 3.3, floorH: 3.4, winW: 2.2, winH: 1.9, sill: 0.8, mullX: 2, mullY: 1, band: 0.2, cornice: 0.5, lintel: 0, sillH: 0.08,
    glass: '#1e2a34', reflect: 0.6, roof: { type: 'flat', mat: 'gravel', color: '#98958d' },
  },
  // exposed concrete, deep-set strip windows between heavy fins
  brutalist: {
    mat: 'concrete', wall: '#b9b3a6', trim: '#c4beb1', trimMat: 'concrete', base: '#a39e93', baseMat: 'concrete', baseH: 0, frame: '#34383c',
    bay: 3.0, floorH: 4.0, winW: 9, winH: 1.5, sill: 1.15, mullX: 2, mullY: 1, pierEvery: 1, pierW: 0.55, accent: '#b0aa9d',
    cornice: 1.0, lintel: 0, sillH: 0, glass: '#141c23', reflect: 0.4, parapet: 0.4,
    roof: { type: 'flat', mat: 'gravel', color: '#8f8c84' },
  },
  // brick residence hall: small regular windows, close floors
  dorm: {
    mat: 'brick', wall: '#8c5241', trim: '#d2cbbb', base: '#bcb5a6', baseH: 0.7, frame: '#e2ded2',
    bay: 3.1, floorH: 3.15, winW: 1.25, winH: 1.55, sill: 0.95, mullX: 2, mullY: 2, cornice: 0.35, lintel: 0.16, sillH: 0.1,
    lit: 0.5, blinds: 0.5, roof: { type: 'flat', mat: 'membrane', color: '#b2b0a9' },
  },
  // mid-rise apartments: panel/stucco fronts, wide windows, balconies
  apartments: {
    mat: 'stucco', wall: '#cbbfae', trim: '#e2ddd2', trimMat: 'plain', base: '#8f8a80', baseMat: 'block', baseH: 0.5, frame: '#30343a',
    bay: 3.7, floorH: 3.1, winW: 1.9, winH: 1.75, sill: 0.75, mullX: 2, mullY: 1, band: 0.12, cornice: 0.35, lintel: 0, sillH: 0.06,
    lit: 0.5, blinds: 0.45, glass: '#1b242c', roof: { type: 'flat', mat: 'membrane', color: '#b7b5ae' },
  },
  // parking deck: open strips between concrete spandrel walls
  deck: {
    mat: 'concrete', wall: '#beb9ae', trim: '#c9c4b9', trimMat: 'concrete', base: '#aaa69c', baseMat: 'concrete', baseH: 0, frame: '#8c8a84',
    bay: 8.5, floorH: 3.1, winW: 99, winH: 1.85, sill: 1.1, mullX: 1, mullY: 1, pierEvery: 1, pierW: 0.6, accent: '#b3aea3',
    glassType: 2, glass: '#0b0d10', reflect: 0, cornice: 0, lintel: 0, sillH: 0, lit: 0.9, blinds: 0, parapet: 1.1,
    roof: { type: 'flat', mat: 'concrete', color: '#8b8c8d', deck: true },
  },
  // timber-frame house with lap siding
  house: {
    mat: 'siding', wall: '#d9cdb8', trim: '#f1eee6', trimMat: 'plain', base: '#8c8177', baseMat: 'block', baseH: 0.55, frame: '#f4f2ec',
    bay: 3.3, floorH: 2.9, winW: 0.95, winH: 1.5, sill: 0.85, mullX: 2, mullY: 2, cornice: 0.14, lintel: 0.1, sillH: 0.07, accent: '#2e3b33',
    parapet: 0, lit: 0.4, blinds: 0.5, roof: { type: 'gable', mat: 'shingle', color: '#55504c', pitch: 30, overhang: 0.45 },
  },
  // brick house / fraternity house with white trim
  greek: {
    mat: 'brick', wall: '#8b4d3d', trim: '#efece4', trimMat: 'plain', base: '#7d6f66', baseMat: 'brick', baseH: 0.6, frame: '#f1efe8',
    bay: 3.4, floorH: 3.3, winW: 1.1, winH: 1.85, sill: 0.8, mullX: 3, mullY: 4, cornice: 0.45, lintel: 0.2, sillH: 0.1, shutters: 1, accent: '#22302a',
    parapet: 0, lit: 0.45, roof: { type: 'hip', mat: 'shingle', color: '#4f4c4a', pitch: 28, overhang: 0.5 },
  },
  // one- or two-storey shops: glazed ground floor under a sign band
  retail: {
    mat: 'brick', wall: '#a3836b', trim: '#d8d2c6', trimMat: 'plain', base: '#7c7870', baseMat: 'concrete', baseH: 0.35, frame: '#2b2e33',
    bay: 5.2, floorH: 3.9, groundH: 4.4, ground: 'storefront', winW: 1.6, winH: 1.7, sill: 0.9, mullX: 2, mullY: 1, cornice: 0.5, band: 0.25,
    lit: 0.5, parapet: 0.9, roof: { type: 'flat', mat: 'membrane', color: '#aeaca6' },
  },
  // big sheds: metal cladding, a few high windows
  warehouse: {
    mat: 'ribbed', wall: '#b9bbb8', trim: '#9da1a3', trimMat: 'panel', base: '#8d8a84', baseMat: 'block', baseH: 1.2, frame: '#4b4f54',
    bay: 6.5, floorH: 5.5, winW: 2.4, winH: 1.0, sill: 3.2, mullX: 3, mullY: 1, cornice: 0.2, lintel: 0, sillH: 0, lit: 0.12, blinds: 0, parapet: 0.3,
    roof: { type: 'flat', mat: 'seam', color: '#b3b6b6' },
  },
  // old brick industrial lofts: big multi-pane steel windows
  loft: {
    mat: 'brick', wall: '#7c4a3c', trim: '#b9b1a2', trimMat: 'concrete', base: '#8d877c', baseMat: 'concrete', baseH: 0.6, frame: '#2e3338',
    bay: 4.2, floorH: 4.2, winW: 2.9, winH: 2.6, sill: 0.9, arch: 0.12, mullX: 4, mullY: 4, cornice: 0.4, lintel: 0, sillH: 0.12, parapet: 0.8,
    roof: { type: 'flat', mat: 'gravel', color: '#8c8982' },
  },
  // churches: tall pointed/round-headed windows, steep roof
  church: {
    mat: 'rubble', wall: '#b9ad99', trim: '#ddd6c6', base: '#9d9484', baseMat: 'rubble', baseH: 0.9, frame: '#3a3027',
    bay: 4.4, floorH: 7.5, winW: 1.25, winH: 4.4, sill: 1.4, arch: 1, mullX: 2, mullY: 5, cornice: 0.3, lintel: 0.2, sillH: 0.14, glass: '#3b2f3f', reflect: 0.25,
    parapet: 0, lit: 0.6, blinds: 0, roof: { type: 'gable', mat: 'slate', color: '#4a4c50', pitch: 45, overhang: 0.3 },
  },
  // stone-faced civic / commercial blocks
  civic: {
    mat: 'stone', wall: '#cfc7b6', trim: '#ded8ca', base: '#aaa394', baseH: 1.4, frame: '#3a3d40',
    bay: 3.8, floorH: 4.2, winW: 1.7, winH: 2.4, sill: 0.9, mullX: 2, mullY: 3, band: 0.3, cornice: 0.9, lintel: 0.25, sillH: 0.14,
    roof: { type: 'flat', mat: 'gravel', color: '#9a978f' },
  },
  // metal-panel athletics / lab buildings with strip glazing
  metal: {
    mat: 'panel', wall: '#bfc4c8', trim: '#9aa0a5', trimMat: 'panel', base: '#8b877f', baseMat: 'block', baseH: 1.0, frame: '#50555b',
    bay: 4.0, floorH: 4.5, winW: 9, winH: 1.6, sill: 1.2, mullX: 3, mullY: 1, cornice: 0.3, lintel: 0, sillH: 0, glass: '#22303b', reflect: 0.6,
    roof: { type: 'flat', mat: 'seam', color: '#c2c5c6' },
  },
  // small utility structures: no windows
  blank: {
    mat: 'block', wall: '#b9b6ae', trim: '#c4c0b7', trimMat: 'concrete', baseH: 0, bay: 99, winW: 0.01, winH: 0.01, cornice: 0.15, lintel: 0, sillH: 0,
    lit: 0, blinds: 0, parapet: 0.2, roof: { type: 'flat', mat: 'membrane', color: '#a9a8a2' },
  },
  // canopies and open roofs
  canopy: {
    mat: 'plain', wall: '#d7d4cc', trim: '#d7d4cc', trimMat: 'plain', baseH: 0, bay: 99, winW: 0.01, winH: 0.01, cornice: 0, lintel: 0, sillH: 0, lit: 0, blinds: 0, parapet: 0,
    roof: { type: 'flat', mat: 'seam', color: '#c9c6bd' },
  },
};

const PALETTE = {
  brick: ['#8a5444', '#8f4d3b', '#7f4a3c', '#98634f', '#86594a', '#8d5040', '#7a4436', '#9a5a47'],
  buff: ['#c4a983', '#bba07a', '#cdb491', '#b89c78', '#c9b79a'],
  concrete: ['#b9b6ae', '#c4c0b7', '#aeaba3', '#cfcabf', '#bdb7aa'],
  stucco: ['#d8cdb9', '#cbbfae', '#e0d6c4', '#c2b6a6', '#d4cdc0', '#b9b0a2', '#dcd3c8'],
  house: ['#e6dccb', '#d9cdb8', '#c9d3d6', '#e3d2c0', '#b8c4b0', '#d6c7c7', '#ead9b9', '#c5b8a5', '#f0e8dc', '#a9b7c0', '#c7b08f', '#8d9a8a', '#d8d2c2'],
  glass: ['#2a3a47', '#24384a', '#2f4046', '#34424c', '#1f3140', '#3a4a4f'],
  glassWall: ['#8795a0', '#7f97ab', '#93a2a8', '#7b8f99', '#9aa7ad'],
  metal: ['#c9cdd1', '#bcc2c8', '#d4d7da', '#aeb5ba'],
  stone: ['#d8d0c0', '#cfc7b6', '#c9c2b4'],
  roofFlat: ['#8d8c88', '#99978f', '#a8a6a0', '#b4b2ab', '#7e7d7a', '#c2c0b9'],
  roofHouse: ['#5a5350', '#6a5b52', '#4f4c4b', '#6e625a', '#58514a', '#474a4e', '#6b4f44'],
  shutters: ['#22302a', '#1f2a36', '#3a2420', '#2b2b2d', '#5a2a24'],
};

const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

function isOnCampus(b) {
  // main campus sits west of the Downtown Connector, between North Ave and 10th St
  return b.x < 560 && b.x > -1000 && b.z > -640 && b.z < 520;
}

/** Guess an archetype for a building nobody has authored, from its map tags, size and where it stands. */
export function guessStyle(b) {
  const k = b.kind;
  const name = b.name || '';
  const wm = b.wallMaterial;
  if (k === 'roof' || k === 'carport') return 'canopy';
  if (k === 'parking' || (k === 'garage' && b.area > 400) || /Parking|Deck$/i.test(name)) return 'deck';
  if (['house', 'detached', 'semidetached_house', 'static_caravan', 'bungalow', 'terrace'].includes(k)) return 'house';
  if (k === 'residential' && b.area < 420 && b.height < 10) return 'house';
  if (['garage', 'garages', 'shed', 'hut', 'kiosk', 'guardhouse', 'service', 'toilets'].includes(k)) return 'blank';
  if (k === 'church' || k === 'chapel' || k === 'cathedral') return 'church';
  if (k === 'industrial' || k === 'warehouse') return b.height > 9 && b.area < 2500 ? 'loft' : 'warehouse';
  if (wm === 'glass') return 'curtain';
  if (wm === 'metal') return 'metal';
  if (wm === 'stone') return b.height > 60 ? 'precast' : 'civic';
  if (wm === 'concrete') return b.height > 30 ? 'precast' : 'brutalist';
  if (wm === 'siding') return b.area < 500 ? 'house' : 'apartments';
  if (k === 'dormitory') return 'dorm';
  if (b.height > 45) return hash2(b.id & 0xffff, 91) < 0.7 ? 'curtain' : 'precast';
  if (k === 'apartments' || k === 'residential' || k === 'hotel') return b.height > 26 ? (hash2(b.id & 0xffff, 17) < 0.5 ? 'curtain' : 'precast') : 'apartments';
  if (k === 'office' || k === 'commercial') return b.height > 22 ? 'curtain' : b.height > 9 ? 'brick-modern' : 'retail';
  if (['retail', 'supermarket', 'restaurant', 'fast_food', 'bank'].includes(k)) return b.height > 16 ? 'curtain' : 'retail';
  if (isOnCampus(b)) {
    if (b.area < 90) return 'blank';
    if (b.area < 900 && b.height < 13.5) return 'greek';
    return wm === 'tan' ? 'midcentury' : 'brick-modern';
  }
  if (b.area < 80) return 'blank';
  if (b.height > 26) return 'curtain';
  if (b.area < 380 && b.height < 9) return 'house';
  if (b.area > 2600 && b.height < 12) return 'warehouse';
  return hash2(b.id & 0xffff, 5) < 0.5 ? 'retail' : 'loft';
}

/** Seeded variation for unauthored buildings: colour from a palette that suits the style, proportions nudged. */
function vary(style, b, f) {
  const rng = makeRng((b.id & 0x7fffffff) ^ 0x51ed);
  const r = () => rng();
  const jit = (v, k) => v * (1 + (r() - 0.5) * 2 * k);
  const mapColour = b.colour && /^#|^[a-z]+$/i.test(b.colour) ? b.colour : null;
  switch (style) {
    case 'house': {
      f.wall = pick(PALETTE.house, r());
      const kind = r();
      if (kind < 0.22) { f.mat = 'brick'; f.wall = pick(PALETTE.brick, r()); f.trimMat = 'plain'; }
      else if (kind < 0.3) { f.mat = 'stucco'; }
      f.shutters = r() < 0.3 ? 1 : 0;
      f.accent = pick(PALETTE.shutters, r());
      f.roof = { ...f.roof, color: pick(PALETTE.roofHouse, r()), type: r() < 0.68 ? 'gable' : 'hip', pitch: 24 + r() * 14 };
      f.winW = jit(f.winW, 0.12);
      break;
    }
    case 'greek':
      f.wall = pick(PALETTE.brick, r());
      if (r() < 0.2) { f.mat = 'stucco'; f.wall = pick(PALETTE.stucco, r()); }
      f.shutters = r() < 0.55 ? 1 : 0;
      f.accent = pick(PALETTE.shutters, r());
      f.roof = { ...f.roof, color: pick(PALETTE.roofHouse, r()), type: r() < 0.5 ? 'hip' : 'gable' };
      break;
    case 'curtain': {
      f.glass = pick(PALETTE.glass, r());
      f.wall = pick(PALETTE.glassWall, r());
      f.bay = 1.35 + r() * 0.5;
      f.floorH = 3.6 + r() * 0.6;
      f.reflect = 0.7 + r() * 0.3;
      const t = r();
      if (t < 0.3) { f.pierEvery = 2 + Math.floor(r() * 3); f.pierW = 0.35 + r() * 0.3; f.accent = pick(PALETTE.concrete, r()); }
      else f.accent = new THREE.Color(f.glass).multiplyScalar(0.75 + r() * 0.5).getStyle();
      if (b.kind === 'apartments' || b.kind === 'residential' || b.kind === 'hotel') { f.balcony = r() < 0.6 ? 1 : 0; f.bay = 3.2 + r() * 0.8; f.mullX = 3; f.lit = 0.5; f.blinds = 0.4; f.floorH = 3.1; }
      break;
    }
    case 'precast':
      f.wall = pick(PALETTE.concrete.concat(PALETTE.buff), r());
      f.bay = jit(f.bay, 0.15);
      f.winW = jit(f.winW, 0.2);
      f.group = r() < 0.25 ? 2 : 1;
      if (f.group === 2) f.winW *= 0.55;
      if (b.kind === 'apartments' || b.kind === 'residential') { f.balcony = r() < 0.4 ? 1 : 0; f.floorH = 3.05; }
      break;
    case 'apartments': {
      const t = r();
      if (t < 0.4) { f.mat = 'brick'; f.wall = pick(PALETTE.brick.concat(PALETTE.buff), r()); }
      else if (t < 0.55) { f.mat = 'panel'; f.wall = pick(PALETTE.metal.concat(['#5d6b73', '#7b6a58', '#3f4a52']), r()); }
      else f.wall = pick(PALETTE.stucco, r());
      f.balcony = r() < 0.45 ? 1 : 0;
      f.ground = b.height > 15 && r() < 0.4 ? 'storefront' : 'same';
      if (f.ground === 'storefront') f.groundH = 4.6;
      f.bay = jit(f.bay, 0.12);
      break;
    }
    case 'dorm':
      f.wall = pick(PALETTE.brick, r());
      break;
    case 'brick-modern':
    case 'midcentury':
      f.wall = pick(b.wallMaterial === 'tan' ? PALETTE.buff : PALETTE.brick, r());
      if (style === 'midcentury') f.accent = f.wall;
      f.bay = jit(f.bay, 0.1);
      break;
    case 'retail': {
      const t = r();
      if (t < 0.45) f.wall = pick(PALETTE.brick.concat(PALETTE.buff), r());
      else if (t < 0.75) { f.mat = 'stucco'; f.wall = pick(PALETTE.stucco, r()); }
      else { f.mat = 'block'; f.wall = pick(PALETTE.concrete, r()); }
      f.groundH = Math.min(4.6, Math.max(3.4, b.height - 0.9));
      break;
    }
    case 'loft':
      f.wall = pick(PALETTE.brick, r());
      break;
    case 'warehouse': {
      const t = r();
      if (t < 0.35) { f.mat = 'brick'; f.wall = pick(PALETTE.brick, r()); }
      else if (t < 0.55) { f.mat = 'block'; f.wall = pick(PALETTE.concrete, r()); }
      else f.wall = pick(PALETTE.metal.concat(['#a7a08f', '#8e9aa0']), r());
      break;
    }
    case 'church':
      if (r() < 0.6) { f.mat = 'brick'; f.wall = pick(PALETTE.brick, r()); f.base = '#a59c8c'; }
      else f.wall = pick(PALETTE.stone, r());
      break;
    case 'deck':
      f.wall = pick(PALETTE.concrete, r());
      f.accent = f.wall;
      break;
    case 'blank':
      f.wall = pick(PALETTE.concrete, r());
      if (r() < 0.3) { f.mat = 'brick'; f.wall = pick(PALETTE.brick, r()); }
      break;
    case 'civic':
      f.wall = pick(PALETTE.stone, r());
      break;
    default:
      break;
  }
  if (mapColour) f.wall = mapColour;
  // flat roofs take the colour sampled from the aerial photo when there is one
  if (b.roofColour && /^#|^[a-z]+$/i.test(b.roofColour) && f.roof.type === 'flat' && !f.roof.deck) f.roof = { ...f.roof, color: b.roofColour };
  else if (f.roof.type === 'flat' && !f.roof.deck) f.roof = { ...f.roof, color: pick(PALETTE.roofFlat, r()) };
}

const SIDE_KEYS = ['N', 'E', 'S', 'W'];
const NOT_FACADE = new Set(['sides', 'walls', 'features', 'style', 'parts', 'height', 'minHeight', 'hidden', 'legacy', 'note', 'sign']);

/**
 * The full look of one building: facade fields, roof, per-side overrides, features.
 * @param b       building record from the map data
 * @param authored  the authored spec for it (or undefined)
 */
export function resolveBuilding(b, authored) {
  const a = authored || {};
  const styleName = a.style && STYLES[a.style] ? a.style : guessStyle(b);
  const preset = STYLES[styleName];
  const f = { ...FACADE_DEFAULTS, ...preset, roof: { type: 'flat', mat: 'membrane', color: '#a9a8a2', ...(preset.roof || {}) } };
  if (!authored) vary(styleName, b, f);
  else if (b.roofColour && f.roof.type === 'flat' && !f.roof.deck && !(a.roof && a.roof.color)) f.roof.color = b.roofColour;
  // OSM roof shapes still count when nothing authored says otherwise
  if (!(a.roof && a.roof.type) && ['gabled', 'hipped', 'pyramidal'].includes(b.roofShape)) {
    f.roof = { ...f.roof, type: b.roofShape === 'gabled' ? 'gable' : b.roofShape === 'hipped' ? 'hip' : 'pyramid' };
    if (f.roof.mat === 'membrane' || f.roof.mat === 'gravel') { f.roof.mat = 'shingle'; f.roof.color = '#55504c'; }
  }
  for (const key of Object.keys(a)) {
    if (key === 'roof') f.roof = { ...f.roof, ...a.roof };
    else if (!NOT_FACADE.has(key)) f[key] = a[key];
  }
  if (f.roof.type !== 'flat') f.parapet = a.parapet ?? 0;
  if (!f.groundH) f.groundH = 0;
  f.style = styleName;
  f.sides = a.sides ? expandSides(a.sides) : null;
  f.walls = a.walls || null;
  f.features = a.features || [];
  f.parts = a.parts || null;
  return f;
}

/** Per-side overrides may name a style of their own: fold its preset in (without its roof). */
function expandSides(sides) {
  const out = {};
  for (const k of Object.keys(sides)) {
    const { style, ...o } = sides[k];
    const { roof, ...preset } = style && STYLES[style] ? STYLES[style] : {};
    out[k] = { ...preset, ...o };
  }
  return out;
}

/** Facade fields for one side of a building (compass key N/E/S/W by which way the wall faces). */
export function sideFacade(f, side) {
  const o = f.sides && f.sides[side];
  return o ? { ...f, ...o } : f;
}

/** Which compass side a wall with outward normal (nx, nz) belongs to. -z is north. */
export function sideOf(nx, nz) {
  if (Math.abs(nx) > Math.abs(nz)) return nx > 0 ? 'E' : 'W';
  return nz > 0 ? 'S' : 'N';
}

export { SIDE_KEYS };

const GROUND = { same: 0, storefront: 1, arcade: 2, blank: 3 };
const _c = new THREE.Color();

/** Collects distinct facades into rows of a float texture the shader reads. */
export class FacadeTable {
  constructor() {
    this.rows = [];
    this.index = new Map();
  }
  /** Row index for a facade (identical facades share a row). */
  row(f) {
    const j = JOINTS[f.mat] || JOINTS.plain;
    const v = [
      materialIndex(f.mat), f.jointTone ?? j[0], f.jointK ?? j[1], f.interiorSlot || 0,
      ...rgb(f.trim), materialIndex(f.trimMat),
      ...rgb(f.frame), f.glassType,
      ...rgb(f.glass), f.reflect,
      f.bay, f.floorH, f.groundH || 0, f.baseH,
      f.winW, f.winH, f.sill, f.arch,
      f.mullX, f.mullY, f.pierEvery, f.pierW,
      f.band, f.cornice, f.lintel, f.sillH,
      GROUND[f.ground] || 0, f.group, f.gap, f.balcony,
      ...rgb(f.base), materialIndex(f.baseMat),
      ...rgb(f.accent), f.spandrel,
      f.lit, f.blinds, f.shutters, f.parapet,
    ];
    const key = v.map((x) => Math.round(x * 1000)).join(',');
    let i = this.index.get(key);
    if (i === undefined) {
      i = this.rows.length;
      this.rows.push(v);
      this.index.set(key, i);
    }
    return i;
  }
  texture() {
    const h = Math.max(1, this.rows.length);
    const data = new Float32Array(FACADE_TEXELS * 4 * h);
    this.rows.forEach((v, i) => data.set(v, i * FACADE_TEXELS * 4));
    const tex = new THREE.DataTexture(data, FACADE_TEXELS, h, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }
}

function rgb(hex) {
  _c.set(hex);
  return [_c.r, _c.g, _c.b];
}
