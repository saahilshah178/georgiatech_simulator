# Working on Georgia Tech Simulator

Notes for anyone (person or coding agent) changing this repo. `README.md` says what the game is,
`STATUS.md` what state it is in, `docs/BUILDINGS.md` how buildings get their looks, `docs/INTERIORS.md`
the walkable interiors.

## Ground rules

- **It is a static site.** The shipped game is HTML, JS, CSS and four data files. It calls no API,
  has no backend and holds no secrets, and it has to stay that way: nothing with a key, a token or a
  private endpoint may be reachable from `src/`, `public/` or `index.html`. The only third-party
  origin is Google Fonts. `vercel.json` sends a Content-Security-Policy that enforces this
  (`script-src 'self'`, `connect-src 'self'`); if a change needs a new origin, think twice, then
  change the policy in the same commit.
- **Reference imagery is for looking at only.** Photographs, map tiles and street-level imagery
  used to model a building never go in the repo or the bundle. What goes in is the numbers and
  colours typed into a spec.
- **Text that reaches `innerHTML` is escaped** (`esc()` and `safeHtml()` in `src/ui/html.js`),
  including text that comes from the map data, since those names were typed by strangers on
  OpenStreetMap. Toasts and prompts go through `safeHtml`, which keeps only b, i, em, strong,
  small, kbd, span and br, a `class`, and a `style` that is one hex `color` or `background`.
  A building, place, stop or route name put into a toast or prompt still goes through `esc()`
  first.
- **Anything from the URL or `localStorage` is untrusted.** Numbers are checked for being finite
  and on the map before use (`pickSpawn` in `src/main.js`, `src/game/resume.js`).
- **`window.__gt`** (the debug/test hook) exists only in dev builds or with `?debug`.
- **Commits:** one plain sentence saying what changed for the player, in the repo owner's name. No
  co-author trailers, no tool or model attribution, no "WIP".
- Don't commit `dist/`, `.vercel/`, `.env*` or logs (`.gitignore` covers them).

## Run, build, test

```bash
npm install
npx vite --port 5173 --strictPort   # dev server (localhost only; --host opens it to the network)
                                    # viewer.html is the building viewer
npx vite build                      # production bundle in dist/ (index.html only)
```

There is no unit-test suite. Changes are checked by driving the real game headless:

- `tools/playtest.cjs` loads the game in headless Chromium (software WebGL), steps the simulation
  deterministically and saves screenshots. Scripts get `ctx.step / press / tap / snap / view / state`.
  Read its header. It is slow (seconds per frame) and the whole game in a software-rendered browser
  takes 6-7 GB, so at most two run at once (a slot lock in the temp dir shared with the portrait
  tool; `GT_PLAYTEST_SLOTS` changes the count). Three at once on a 16 GB machine gets processes
  killed. Against a production build the test hook needs `--query debug`. The dev server reloads
  the page when a source file changes, which ends a running script: to keep editing while a test
  runs, test a build served by `npx vite preview` instead.
- `tools/portrait.cjs` renders contact sheets of one building or one spot with the dev viewer
  (`viewer.html`, `src/dev/viewer.js`): much lighter than the game, and the right tool for building
  work.
- Before finishing: `npx vite build` must pass, and the thing you changed must have been seen
  working in a screenshot or measured in a play-test script, not assumed.

## Map and frames

- World units are metres. **+x east, +z south** (north is −z), +y up. Headings: forward is
  `(sin h, cos h)`.
- `tools/build_campus.py` bakes `data/raw/` (an Overpass export, terrain tiles, sampled roof
  colours) into `public/data/campus.json` + `terrain.bin`; `tools/build_surfaces.py` adds
  `surfaces.json` (path surfaces, bike lanes, speed tables) and `tools/build_doors.py` adds
  `doors.json` (mapped entrances, bollards, planters, picnic tables). `src/world/data.js`,
  `src/world/surfaces.js` and `src/world/doors.js` load them; the URLs carry a content hash (`__DATA_VERSION__` from
  `vite.config.js`) so a redeploy never leaves a player on stale map data, and `vercel.json`
  caches `/data` and `/assets` for a year. A new data file must be added to that hash.
- A building record: `{ id, name, kind, ring, holes, x, z, radius, area, height, base, top, ... }`.
  Authored specs can change heights, hide a footprint and add `parts` (extra volumes, negative ids).

## Where things live

```
src/main.js            boot: renderer, data, terrain, buildings, systems, the frame loop
src/systems.js         everything created after the world exists (landmarks, signs, traffic, game)
src/core               input, event bus, math, adaptive quality
src/world              terrain, ground, roads, surfaces (districts, path materials), collision,
                       vegetation, sky, night lights, street signs, building name signs
src/world/buildings.js the building mesher: walls, parapets, cornices, roofs, chunks (and the
                       doorways and glass cut into them for interiors)
src/world/interiors    walkable interiors: room outlines, opt-in walk-in collision, streamed
                       geometry and the indoor light; see docs/INTERIORS.md
src/world/facade       facade shader, material atlas, roof shapes, features, spec resolution
src/data/buildings     authored looks per zone (central, north, hill, east, west, northeast,
                       techsquare, midtown, outer); see docs/BUILDINGS.md
src/data/interiors     authored interiors (the Peterson lobby, the West Village dining hall)
src/world/landmarks    hand-built one-offs (Campanile, stadium bowl, skyline, street furniture)
src/player             player, camera rig, character, modes (walk, scooter, bike, wreck, car,
                       swing, drone, bus ride, a stolen GTPD helicopter: modes/heli.js),
                       swing physics and aiming, smoke bombs (smoke.js),
                       missiles for GTPD helicopters, and for cruisers from a stolen one flown
                       low, and the fire and smoke they make (missiles.js)
src/traffic            road network, signals, cars, parked cars, Stinger buses, and GTPD: police.js
                       (wanted level, crimes, fines), units.js (cruisers), officers.js (on foot),
                       weapons.js (taser, bean-bag, net, jammer), pathing.js (routes for both),
                       overland.js (grid paths for officers through gaps the footpaths miss),
                       helicopters.js (the air unit), passenger.js (a wanted bus passenger)
src/npc                the campus crowd, and the people playing on courts and fields (sports.js)
src/game               missions, collectibles, achievements, info cards, audio, settings, resume,
                       pickup games (pickup.js), the president's photo stall (president.js)
src/ui                 HUD, controls panel, reticle, big map, TransLoc tracker, menus, pursuit HUD,
                       arrest report, html.js (escaping)
src/dev                the building viewer (dev only, not in the production bundle)
tools                  data pipeline (Python) and headless test tools (Node)
```

Systems talk through the event bus (`src/core/events.js`: `bus.emit('toast', ...)`,
`'player:mode'`, `'police:chase'`, ...) and the shared `world` object; they do not import each
other's internals.

## Conventions

- Plain ES modules, no framework, no TypeScript, three.js r170. Two-space indent, single quotes,
  semicolons.
- Comments say why, in a sentence. No banner comments, no commented-out code.
- Performance is a feature: the whole map draws in a few hundred calls. New world geometry gets
  merged into chunks or instanced; per-frame work for anything far from the player gets throttled.
  Phones matter: honour `world.isMobile` / `?lowres`.
- Player-facing text is short and plain. Key names shown to the player come from the controls
  panel (`src/ui/controls.js`), which is always on screen for the current mode; when a key
  changes, change it there, in the start screen, in the README table and in `src/ui/help.js`.
- State saved in `localStorage` (`gtsim.*`) is read defensively: anything malformed is ignored, and
  nothing read from it is used as text on the page.

## Deploy

Production is https://georgiatech-simulator.vercel.app (Vercel project `georgiatech-simulator`).
Git pushes do not deploy by themselves: after merging to `main`, deploy `main` to production with
the Vercel CLI (`vercel deploy --prod`) or the Vercel API, then check the live site: it loads, the
response carries the security headers, and `window.__gt` is undefined.
