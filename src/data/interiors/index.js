// Walkable interiors, by zone. Format: docs/INTERIORS.md. Each spec is a ground-floor room of one
// building that the player can walk into on foot; everything else about the building (its walls,
// glass, doors as seen from outside) still comes from its building spec in src/data/buildings/.
import west from './west.js';

/** Every interior spec in the game (at most four: the shader has four slots). */
export const INTERIORS = [...west];
