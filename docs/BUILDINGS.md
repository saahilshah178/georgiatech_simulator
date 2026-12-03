# Buildings

How the 1,600 buildings get their looks, and how to give a real building its real face.

Every footprint in the map is meshed by `src/world/buildings.js` and drawn by one shader
(`src/world/facade/shader.js`). What a building looks like is a **spec**: a small object of facade
fields, a roof, optional per-side or per-wall overrides, extra massing parts and features. It comes
from, in order:

1. an **archetype** (`STYLES` in `src/world/facade/spec.js`), named by the spec or guessed from the
   map data (`guessStyle`);
2. for buildings nobody has authored, small seeded variations so a street is not uniform;
3. the **authored spec** for that building in `src/data/buildings/<zone>.js`, which wins field by field.

## Authoring loop

```bash
npx vite --port 5173 --strictPort          # once, leave running
node tools/portrait.cjs --list skiles       # exact names, centres, heights
node tools/portrait.cjs --out /tmp/p "William Vernon Skiles Building"
```

`tools/portrait.cjs` renders a contact sheet (from S, E, N, W, an aerial and a top view) as
`<out>/<slug>.jpg` and prints the building's centre, bounding box, height and style. Useful options:
`--views S,SE,aerial`, `--dist 0.7` (closer), `--tw 960 --th 640` (bigger tiles), `--hour 21`,
`--eye "x,h,z>x,h,z"` (a street-level view: camera then target, h metres above ground; several
separated by `;`), `--at x,z --r 60` (a spot rather than a named building). Several names in one
call share one browser, so batch them.

Compare the sheet with photographs of the real building, edit the spec, render again. Judge it the
way a visitor would: massing and roof first, then material and colour, then the window pattern,
then the entrance and the one or two things that make the building recognisable.

World frame: metres, **+x east, +z south** (north is −z), +y up. "Side N" is the wall facing north.

## Spec files

`src/data/buildings/<zone>.js` each export an object; `index.js` merges them.

```js
export default {
  // key = the building's exact name in the map data (applies to every footprint with that name),
  // or '#<id>' for one footprint (ids are printed by the portrait tool)
  'William Vernon Skiles Building': {
    style: 'midcentury',               // archetype to start from
    wall: '#b08a66', mat: 'brick',     // any facade field overrides the archetype
    floorH: 3.6, bay: 3.2,
    roof: { type: 'flat', mat: 'gravel', color: '#9a968c' },
    sides: { S: { winW: 2.4 }, N: { style: 'blank' } },           // per compass side
    walls: [{ at: [-212, 96], style: 'curtain', glass: '#2c3d48' }], // the wall nearest a point
    features: [{ type: 'entrance', side: 'S', t: 0.3, w: 5, canopy: true }],
    parts: [{ inset: 4, minHeight: 14, height: 17.5, style: 'metal' }],
    note: 'ref: campus photo of the south front, 2019',           // free text, ignored, not shipped
  },
};
```

### Massing fields

| field | meaning |
|---|---|
| `height` | eaves height in metres above the floor line (replaces the map's height) |
| `minHeight` | lift the building off the ground (bridges, upper volumes) |
| `hidden: true` | do not draw or collide the mapped footprint (use with `parts` to rebuild it) |
| `parts: [...]` | extra volumes, each a building in its own right (collidable, with its own walls and roof) |
| `legacy: true` | keep the old hand-built add-ons for this building from `src/world/landmarks/` (they are dropped by default once a building has a spec) |

A **part** has an outline, a `height`, optional `minHeight` (its underside; set it to the parent's
height for something standing on the roof), and any facade/roof/feature fields. It starts from the
parent's look. Outline, one of:

- `ring: [x0, z0, x1, z1, ...]` world coordinates
- `box: { at: [x, z], w, d, yaw }` (yaw in degrees)
- `circle: { at: [x, z], r, rz, n, from, to }` (an ellipse or a pie slice; angles in compass degrees)
- `inset: 3` the parent's outline moved in by 3 m (a setback top floor, a penthouse)

Things that are not in the map at all go in `ADDITIONS` in `index.js` (same fields as a part, plus `name`).

### Facade fields

All lengths in metres. `FACADE_DEFAULTS` in `spec.js` is the authoritative list.

| field | meaning |
|---|---|
| `mat` | wall material: `brick` `brick_flemish` `stone` `concrete` `stucco` `panel` (metal/composite panels) `ribbed` (corrugated metal) `siding` `block` `timber` `rubble` `plain` |
| `wall` | wall colour |
| `jointTone`, `jointK` | mortar/seam brightness 0..1 and strength 0..1 (default per material) |
| `trim`, `trimMat` | colour/material of sills, lintels, belt courses, cornice, coping |
| `base`, `baseMat`, `baseH` | plinth colour, material, height (0 = none) |
| `accent` | piers, spandrel panels, shutters |
| `frame` | window frames and glazing bars |
| `glass`, `reflect` | glass tint; 0 = clear .. 1 = mirror |
| `glassType` | 0 glass, 2 an open void (parking decks, arcades) |
| `bay` | nominal bay width; bays stretch so a whole number fills each wall |
| `floorH` | storey height (storeys stretch so a whole number fills the wall) |
| `groundH`, `ground` | ground-storey height (0 = same as `floorH`) and treatment: `same` `storefront` `arcade` `blank` |
| `winW`, `winH`, `sill` | window width, height, sill height above the floor. `winW >= bay` makes a continuous ribbon; a ribbon with `sill: 0` and `winH >= floorH` is a curtain wall |
| `arch` | 0 square head .. 1 semicircular |
| `group`, `gap` | windows per bay and the wall between them |
| `mullX`, `mullY` | panes across / up |
| `band` | belt course at every floor line |
| `cornice` | band at the top of the wall (>= 0.6 also projects as real geometry; `corniceProj` sets how far) |
| `lintel`, `sillH` | lintel and sill thickness |
| `pierEvery`, `pierW` | a pier on every Nth bay line, in the accent colour |
| `spandrel` | under ribbons: 0 wall, 1 accent panels, 2 spandrel glass |
| `shutters` | 1 = shutters in the accent colour |
| `balcony` | 1 = balcony slab and glass rail at each opening above the ground storey |
| `parapet` | wall above the roof line (flat roofs) |
| `lit`, `blinds` | share of windows lit at night / with blinds part-drawn |
| `roofPlant: false` | no automatic roof-top plant |
| `roofScreen: { setback, h, color, mat }` | a screen wall round roof plant, set back from the edge |

Storeys carry on below the floor line where the ground falls away, and the plinth steps with it, so
you do not need to author basements.

### Roof

`roof: { type, mat, color, pitch, overhang, rise, ridge, high, span }`

| type | shape |
|---|---|
| `flat` | flat with a parapet. `deck: true` paints parking stalls |
| `gable` | two slopes, gables on the short ends (`ridge: 'short'` turns the ridge) |
| `hip`, `pyramid` | slopes on all sides (works on any plan; L- and U-shaped plans get valleys) |
| `mansard` | steep slopes to a flat top; `rise` is the height of the steep part |
| `shed` | one slope, rising toward `high: 'N'|'E'|'S'|'W'` |
| `vault` | barrel vault across the short axis; `rise` is its height |
| `dome` | dome over the plan's bounding ellipse; `rise` is its height |
| `sawtooth` | row of north-light sheds every `span` metres |

`pitch` in degrees; `rise` caps the height. Materials: `membrane` `gravel` `shingle` `slate`
`seam` (standing-seam metal) `tile` `sedum` (green roof) `concrete`.

### Features

`features: [{ type, ...placement, ...fields }]`. Placement is one of:

- `at: [x, z]` snaps to the nearest wall and faces out from it
- `side: 'N'|'E'|'S'|'W'` and `t` (0..1 along the longest wall on that side, left to right as you
  face it; default 0.5)

`face` (compass degrees) overrides the facing. `y` is metres above the floor line.

| type | what | main fields |
|---|---|---|
| `entrance` | glazed doors in a frame | `w`, `h`, `surround` (true or a colour), `canopy` (true or canopy fields) |
| `door` | a door at grade and what stands round it: a stoop (with steps where the ground falls away), a canopy, stone hood or porch chosen by the style, lights, and at a named building's main door planters, a bench and a bin, with a pair of banner lamp posts on campus | `kind` (`'main'`, `'side'`, `'back'`), `family` (`'glass'`, `'modern'`, `'classic'`, `'house'`, `'service'`; default from the style), `w`, `h`, `y`, `color`, `frame`, `canopy: false`, `stoop: false`, `dress: false` |
| `canopy` | flat slab over a door | `w`, `d`, `y`, `th`, `posts`, `glass`, `color` |
| `portico` | steps, columns, entablature | `w`, `d`, `h`, `columns`, `square`, `pediment` (true or its rise), `color` |
| `colonnade` | row of columns carrying a beam | `w`, `d`, `h`, `spacing`, `square`, `roof` |
| `ledge` | slab projecting from a wall and following it round curves: sunshades, long balconies, an oversailing roof | `at` or `side` (omit both for all the way round), `y`, `d`, `th`, `every` (repeat spacing), `top`, `color`, `mat: 'glass'` |
| `fins` | vertical blades standing off a wall | `w`, `spacing`, `d`, `th`, `y`, `h` |
| `bands` | straight horizontal blades | `w`, `d`, `th`, `every`, `y`, `top` |
| `awning` | sloped fabric awning | `w`, `d`, `y`, `drop`, `color` |
| `steps` | flight of steps down from the floor line | `w`, `n` |
| `gablet` | wall gable rising above the eaves | `w`, `h`, `d`, `coping` (true or a colour: stone coping along the rakes), `copingW`, `finial` |
| `bay` | bay window with the building's own windows: from the ground, or an oriel on a corbel when `y` > 0 | `w`, `d` (projection), `y`, `h` (default: to the eaves), `cant` (how far the corners are cut back) or `square: true`, `windows` (lights in the front face), `roof: { h, color, mat }` for a little hipped top, any facade field |
| `portal` | projecting porch with an arched opening | `w`, `h`, `d`, `open` (opening width), `arch` (1 round .. 0 square), `spring` (height the arch starts at), `gable` (true or its rise), `color`, `mat`, `trim`, `door: false` |
| `louvres` | framed screen of blades standing off a wall: sunscreens, plant screens | `w`, `y`, `h`, `d` (stand-off), `every`, `blade`, `vertical: true`, `mullion`, `color`, `frame` |
| `patch` | a stretch of wall with a different face (a curtain-wall bay in a brick front, a blank stretch, another window rhythm); storeys line up with the wall | `w`, `y`, `h` (default: full height), `d` (how proud of the wall), `style`, any facade field |
| `trellis` | open lattice of slats on two beams: roof trellis, pergola, solar canopy (wide dark slats) | `at`, `w`, `d`, `yaw`, `y` (above the roof, or the floor line with `on: 'ground'`), `every`, `slat`, `th`, `posts` (true or a count per side), `color`, `beam` |
| `lattice` | open pyramid of ribs and rings on the roof: a lattice crown | `at`, `w`, `d`, `h`, `y`, `yaw`, `top` (width at the top as a share of the base), `ribs` (per side), `rings`, `th`, `color`, `glow` (0..1: lit after dark) |
| `ribs` | radial ribs lying on a dome roof | `at`, `r`, `rz`, `rise` (match the dome roof), `n`, `th`, `from` (0..1: where they start, from the crown), `color` |
| `sign` | raised capital lettering on a wall, or standing on the roof | `text` (A-Z, 0-9, `& - . ' / +`), `side`+`t` or `at`, `y` (bottom of the letters), `size` (letter height, default 1.2), `color`, `vertical` (stacked, reads downward), `board` (backing colour), `glow` (0..1: neon after dark), `on: 'roof'` with `at`, `free: true`, `face` |
| `panel` | flat rectangle on a wall: a dark recessed slot, a coloured panel, a big glazed opening, a loading door | `w`, `y`, `h`, `d`, `color`, `mat` (`'glass'` for glazing), `frame` (true or a colour), `mullX`, `mullY` |
| `tower` | a block with its own windows and roof. Stands on the roof at `at`, or `from: 'ground'` | `at`, `w`, `d`, `h`, `yaw`, `sides` (>4 = polygonal), `style`, any facade field, `roof: { type: 'flat'|'pyramid'|'dome', h, color, mat }` |
| `box`, `cylinder`, `dome`, `spire` | plain solids on the roof (`on: 'ground'` for the floor line) | `at`, `w`/`d`/`h` or `r`/`h`, `y`, `yaw`, `color`, `mat` (`'glass'` for a glass box) |
| `chimney` | chimney through a pitched roof | `at`, `w`, `d`, `h` |

Named campus buildings also get their name in raised letters over the front door (the first ground-level `entrance`, else the first low `canopy`, else a placed main door when the name is sixteen characters or fewer) without being asked. A spec with its own `sign` keeps just that; `nameplate: false` turns the automatic one off, and `nameplate: 'SHORTER NAME'` words it differently.

### Doors

Every building that can have a door gets one without being asked (`src/world/doors.js`). In order:
the entrance nodes mapped on its outline (`public/data/doors.json`, baked from
`data/raw/entrances_osm.json` by `tools/build_doors.py`), footpaths that stop dead at a wall, and
for a building that still has none, one front door on the wall that faces the nearest walk or
street. Each is drawn as a `door` feature sized and dressed for the building's style, at the height
of the ground outside it.

A placed door steps aside for an authored `entrance`, `portico`, `portal`, `colonnade`, low `canopy`
or `door` within a few metres, and a building whose spec has one of those gets no rule-made front
door at all, so a spec that draws its own way in keeps it. `doors: false` in a spec turns placed
doors off for that footprint. Doors are drawn from single faces rather than boxes (`shell` in
`features.js`): there are about 1,450 of them, and together they add a fifth to the building
triangles.

When a feature needs more than this, add a type to `TYPES` in `src/world/facade/features.js`
(each is a short function that pushes boxes and quads into the chunk) and document it here.

## Archetypes

`collegiate` (historic brick and limestone, hipped slate roof) · `midcentury` (brick piers, strip
windows) · `brick-modern` (1990s-2010s red brick, precast bands) · `curtain` (glass curtain wall) ·
`precast` (concrete grid) · `brutalist` (exposed concrete, deep strips) · `dorm` · `apartments` ·
`deck` (parking deck) · `house` · `greek` (brick house, white trim) · `retail` · `warehouse` ·
`loft` · `church` · `civic` (stone-faced) · `metal` · `blank` · `canopy`.

## How it is drawn

- **Materials** (`facade/materials.js`): a procedural texture array, one layer per material, each a
  brightness multiplier around mid-grey with joints in alpha. The building's own colour tints it.
- **Facade table** (`FacadeTable` in `spec.js`): each distinct facade is one 12-texel row of a float
  texture. Walls carry the row index, their length and height, the distance along the wall and the
  height above the floor line (in metres), and the ground height along the wall.
- **Shader** (`facade/shader.js`): lays out bays, storeys, openings, frames, sills, lintels, piers,
  plinth and cornice analytically from the row, filtered against the pixel footprint so distant
  facades settle to their average instead of shimmering. Glass reflects the sky; at night a share
  of rooms light up.
- **Mesher** (`buildings.js`, `facade/mesh.js`, `facade/roofs.js`, `facade/features.js`): walls,
  parapets, projecting cornices, flat or pitched roofs, roof plant and features, merged into
  260 m chunks: a handful of draw calls for the whole map.
- **Collision** uses the same records, including authored heights, parts and the exact roof surface.

Photographs are for looking at only: never commit reference imagery or anything derived from it
other than the numbers and colours you type into a spec.
