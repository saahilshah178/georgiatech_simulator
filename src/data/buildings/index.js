// Hand-authored looks for real buildings, keyed by the building's name in the map data (or '#<id>'
// for one specific footprint). Everything not listed here gets an archetype guessed from the map.
// docs/BUILDINGS.md documents the format; tools/portrait.cjs renders a building to check it.
import central, { additions as centralAdd } from './central.js';
import north, { additions as northAdd } from './north.js';
import hill, { additions as hillAdd } from './hill.js';
import east, { additions as eastAdd } from './east.js';
import west, { additions as westAdd } from './west.js';
import northeast, { additions as northeastAdd } from './northeast.js';
import techsquare, { additions as techsquareAdd } from './techsquare.js';
import midtown, { additions as midtownAdd } from './midtown.js';
import outer, { additions as outerAdd } from './outer.js';

/** name -> spec */
export const AUTHORED = { ...outer, ...midtown, ...techsquare, ...northeast, ...west, ...east, ...hill, ...north, ...central };

/** Free-standing structures that are not in the map data at all: [{ name, ring | box | circle, height, ...spec }] */
export const ADDITIONS = [...centralAdd, ...northAdd, ...hillAdd, ...eastAdd, ...westAdd, ...northeastAdd, ...techsquareAdd, ...midtownAdd, ...outerAdd];
