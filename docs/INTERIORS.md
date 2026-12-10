# Walkable interiors

A few buildings can be walked into on foot: the ground-floor lobby of the Bud and Val Peterson
Residence Hall (with a residence corridor off it) and the dining hall of the West Village Dining
Commons. Everything else on the map stays a solid block. This page says how an interior is built,
what each part touches, and how to add one.

## What the player gets

- Walk up to one of the open doors and keep walking: you are inside, on the room's floor, with the
  room's name in the place label ("Peterson Hall · Lobby", "Peterson Hall · Corridor", "West
  Village · Dining Hall") and a short hint when you step in. The `player:interior`
  `{id, name, inside}` event fires on the way in, out, and between the rooms of one interior.
- The camera comes in closer indoors (`INDOOR` in `src/player/camera.js`), stays below the ceiling
  of whichever room it is over and inside the walls (the room's walls stop the camera ray), and does
  not tip as far down.
- Rides stay outside: a scooter, bike, wreck or swing cannot get through a door (only modes with
  `indoor = true`, walking and tumbling, use the interiors), and switching to one indoors is refused
  with a toast ("No rides indoors · step outside first"; pressing more ride keys keeps the one toast
  up rather than stacking copies); the mode bar greys them out, and the "hop on a ride" tip of the
  tutorial waits until the player is outside.
- GTPD officers on foot follow you in (their pathing and collision opt in, `src/traffic/officers.js`
  and `overland.js`). Cruisers, cars, buses, the crowd and the helicopters do not. A wanted level
  indoors works as outside.
- From outside you see into the room through its glass from about 110 m (60 m on a phone); further
  away the building is exactly what it was.

## Data

Interiors are authored in `src/data/interiors/<zone>.js` and listed in `src/data/interiors/index.js`.
At most four (`MAX_INTERIORS`: one shader slot each). One spec:

```js
{
  id: 'peterson-lobby',
  name: 'Peterson Hall · Lobby',              // shown in the place label
  frame: { at: [x, z], yaw: deg, y: floorY },  // the local frame: origin, turn, floor height (omit y:
                                              // the highest ground under the room + 3 cm)
  ceiling: 5.0,                               // metres over the floor, or { below: m } under the top of
                                              // the building (follows the exterior's height)
  room: {
    inset: 0.06,                              // the room is the building's footprint moved in this far
    clip: [x0, z0, x1, z1],                   // optional: only this box of it (local metres)
    probe: [lx, lz],                          // optional: a local point inside the building (default [1, 1]
                                              // or the clip box's centre)
    sides: { N: 'shell', E: 'shell', S: 'wall', W: 'wall' },  // what each outer wall is, by compass side
    inner: 'wall',                            // what the clip box's cut edges are
  },
  openings: [{ at: [lx, lz], w, h }],         // doors on outer walls (see "Doors" below)
  glazing: { every, transoms: [y], frame, glass },  // optional: the room draws its glass walls itself
  finish: { floor: { color, mat }, walls: { color, mat, base }, ceiling: { color, slats: { color, every } },
            light: { day, night } },
  pendants: { every: [x, z], margin, drop, size, color, shape: 'tube' | 'drum', len, shade },
  columns: [{ grid: { from, every, n }, r, color }],
  furniture: [{ type, at: [lx, lz], face: 'N'|'E'|'S'|'W' or yaw, ... }],
  wings: [{ name, ring: [lx, lz, ...], open: [edge indices], ceiling, finish, doors, downlights, furniture }],
  note: 'where the numbers came from',
}
```

The building is found by place, not by id: the smallest visible footprint standing on the ground
that holds the probe point. A footprint the exterior hides and rebuilds as a part (West Village's
hall) or a part whose id moves when parts are added (Peterson's) is found all the same.

Wall types: `shell` is the building's glass wall, seen through (its facade panes are dropped between
floor and ceiling while the room is shown, and with `glazing` the whole wall there is, and the room
draws glass, mullions and rails in its place); `wall` is a lining; `open` is nothing.

Local frame: x along the frame's yaw (0 = east), z 90° clockwise from it (0 = south), metres from
`frame.at`. Furniture `face` is the local compass direction a piece faces (a sofa's seat, a desk's
front). Furniture types are in `PIECES` in `src/world/interiors/furniture.js`: rug, sofa, chair,
stool, table (`chairs` or `stools` round it), desk, counter (`guard` adds a sneeze guard and heat
lamps), mailboxes, cooler, board (`lines` and `title` make it a menu), panel (a plain block: wall
cladding, a hood over a station; `solid` to bump into it), oven, planter, bin, booth, column; `tables`
lays a grid of tables. Solid pieces (sofas, tables, counters, ovens, columns...) are what you bump
into; chairs and stools are not. Pendants come as round lamps, `tube` (hanging light tubes) or `drum`
(fabric drum shades).

A wing is another outline on the same floor, in the local frame, with its own ceiling: a corridor off
a lobby. The edges listed in `open` (index of the edge from point i to point i + 1) open onto the main
room, and the main room's wall gets a gap there up to the wing's ceiling. Wing `doors` are doors set in
0.28 m alcoves on the wing's walls (`kind: 'exit'` for a stair door with an EXIT sign); `downlights`
are lines of ceiling lights.

### Doors

An opening on an outer wall finds the building's own `entrance` feature within 1.5 m of it (one with
no `y`) and takes that feature's place and size, so the exterior stays the authority on where the doors
are. The feature is then drawn standing open: its sill moves to the interior floor (`lift`), and its
glass leaves, inner stiles and transom vanish while the room is shown (`gate`). With no feature there
the opening adds one. In the dev build a size that differs from the feature's is reported.

### Where the numbers came from

Mark them in the spec: `[measured]` from a survey, `[model]` from the game's massing, `[assumed]` a
stand-in. The Peterson corridor is measured; the lobby is the link footprint with a measured double
height, measured glass framing colour and the slatted ceiling and hanging tube lights that can be seen
through the glass; the West Village shell (5.0 m to the slab, a 1.0 m mullion module, frame colour, a
1.8 x 2.45 m door pair in the east storefront, onto the terrace) is measured from outside and its
layout and finishes assumed. Photographs and scans are for
looking at only and never go in the repo.

## How it works

```
src/data/interiors/        the specs
src/world/interiors/
  prepare.js   at boot, before the buildings are meshed: the room's outline, floor and ceiling,
               wall types, doors, wings, the collider; portals and doorways on the building records
  collider.js  InteriorCollider: walls with door gaps, doorway throats, furniture boxes and circles,
               the floor (and furniture tops) and ceiling of each area, rays from inside
  furniture.js the furniture kit, run once for collision and once for geometry
  build.js     the room's geometry, when it first comes near: floor, ceiling, linings, glass, door
               reveals, lights, alcoves, furniture
  index.js     the system: streaming, the indoor lighting, which room the player is in
```

- **Collision is opt-in.** `collision.resolveCircle(..., walkIn)` and `blockedAt(..., walkIn)`: only
  walk-in callers (the player on foot, officers on foot) are let into a building, and only where its
  interior "claims" the point (in a room, a wing or a doorway throat, between floor and ceiling).
  There the building's footprint stops pushing them out and the interior's walls and furniture push
  instead. Everyone else hits the building as before. `groundAt(x, z, y)` returns the room's floor
  for a body below the ceiling (with `y = Infinity` it is the roof, as before), `ceilingAt` includes
  the room's ceiling, `solidAt(x, z, y)` is `buildingAt` for walk-in callers and `interiorAt` names
  the room. A ray that starts inside a room meets the room's walls, ceiling and floor and skips the
  buildings the room is in and the terrain.
- **Walls are cut.** The mesher (`addWalls` in `src/world/buildings.js`) splits a building's walls at
  its `portals`: a `cut` leaves out the wall between two heights (the doors, and other buildings'
  walls that stand inside a room or wing, which happens where footprints overlap or a wing runs into
  the next block); a `see` span gets a facade row carrying the interior's slot, plus an inward copy.
- **The shader drops what is in the way.** `uInterior[4]` (`src/world/facade/shader.js`): per slot
  (shown, floor, ceiling). A facade row with slot s (1-4) discards its window panes between floor and
  ceiling while slot s is shown and the fragment is near; with s + 4 the whole wall there. Features
  built with `cb.gate = s` (a door's glass) discard while it is shown. The ground shader
  (`groundCuts` in `src/world/ground.js`) discards terrain above the floor inside the room's box.
- **Streamed, two draws each.** An interior is built the first time the camera comes within 1.5 x the
  show radius (desktop), shown within 110 m (60 m with `world.isMobile` / `?lowres`) and hidden past
  130 m (75 m); a phone frees it past twice that. It is one opaque mesh (the facade shader with flat
  indoor light: day white, warm at night) and one single-pass transparent mesh (glass). Neither casts
  or takes shadows. The room the player is in is always shown.

Measured with `tools/playtest.cjs`: the same draw calls as before at the Tech Green spawn, +2 with
one interior shown near Peterson or West Village.

Budget: an interior stays under 40,000 triangles on desktop (the West Village dining hall is about
29,500, the Peterson lobby and corridor about 5,700) and about half that with `?lowres`, which drops
chair legs, sneeze guards, menu lines, slats and pendant cords.

## Adding one

1. Pick the building and check its footprint and entrance features with the viewer
   (`node tools/portrait.cjs --views plan,SE --interior 1 --at x,z --r 20`: `plan` is the nearest
   interior from above, cut away under its ceiling).
2. Write the spec; leave `frame.y` out at first and look at the `[interiors]` warnings in the browser
   console (a room corner outside the building, a door that is not on an outer wall, a floor far off
   the ground outside a door, a wing whose floor the ground comes through).
3. Look at it with `--eye "x,y,z>x,y,z"` views (heights over the room's floor indoors) by day and with
   `--hour 21`, and walk it with a play-test script: in through each door, round the room, out again.
