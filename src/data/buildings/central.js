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

export default {
  'William Vernon Skiles Building': {
    style: 'midcentury',
    minHeight: 4.2, height: 19,
    mat: 'block', wall: '#e4e2da', jointTone: 0.62, jointK: 0.35, trim: '#ecebe5', trimMat: 'plain',
    base: '#e4e2da', baseH: 0, accent: '#e4e2da',
    bay: 1.6, floorH: 3.7, groundH: 4.2, winW: 9, winH: 2.05, sill: 1.05, mullX: 1, mullY: 1,
    pierEvery: 0, band: 0, cornice: 0.45, lintel: 0, sillH: 0.06,
    frame: '#8d9295', glass: '#26333c', reflect: 0.55, parapet: 0.35,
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
