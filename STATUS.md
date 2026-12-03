# Status

Where the game stands, what the last round changed, and what is still rough. `README.md` describes
the game, `AGENTS.md` the working rules, `docs/BUILDINGS.md` the building system.

Live: https://georgiatech-simulator.vercel.app

## What the last round changed

**Buildings**

- The building renderer was rebuilt: procedural materials (brick, limestone, concrete, metal panel,
  glass, slate, tile...), parametric facades with real window grids, proper roofs (hip, gable,
  mansard, barrel, dome, sawtooth, pyramid), and a kit of features (porticos, colonnades, towers,
  bay windows, arched portals, louvres, fins, trellises, lattice crowns, dome ribs, lettering).
- About 450 named buildings have an authored spec (510 keys in `src/data/buildings/`, nine zone
  files): every named building on campus, in Tech Square and in the Midtown strip. Many are rebuilt
  from parts instead of the mapped outline (Clough, the Student Center, the Library, Van Leer,
  Boggs, the Ferst Center, the CRC, Klaus, McCamish, Peterson, the Georgia Tech Hotel, George and
  Scheller Towers, Bank of America Plaza).
- Peterson Residence Hall is there: two eight-storey grey towers with weathering-steel ends and a
  glass link, built from the published floor plans. It was missing for players because the map data
  was cached; map data URLs now carry a content hash.
- Named campus buildings carry their name in raised letters over the front door, a name board
  stands beside the nearest walk, and the HUD chip names the building you are next to.
- Unnamed buildings (houses, small commercial blocks, distant towers) get one of twenty archetypes
  picked from their size, kind and district.

**Ground**

- Streets: lane lines, bike lanes and sharrows, stop bars, zebra crossings, speed tables, curbs
  with gutters, driveway aprons, painted parking stalls, pavement that ages by district.
- Paths take their material from the map (`surfaces.json`): concrete with joints, Georgia Tech red
  brick with concrete bands, gravel, dirt, real stairs.
- Lawns: mown stripes, clover and bare spots, mulch beds; each sports surface is its own thing.
- Five kinds of tree (oak, loblolly pine, magnolia, crepe myrtle, street tree) plus shrubs.
- Districts differ on purpose (the Hill, campus, east, west, Tech Square, Midtown, Home Park).

**Play**

- Webs and web-zips go where the camera looks: the crosshair shows what a click will latch onto
  (a wall, a roof edge, a tree, or the drone flying out into open sky). `F` switches first and
  third person in every mode, including mid-swing; glide is on `G`.
- The keys for what you are doing stay on screen (controls panel, bottom right) and follow the
  mode's state. It can be turned off in Settings.
- Ground rides steer: slewed input, speed-scaled yaw, tight lock at low speed.
- Buses: get off anywhere, hold `Shift` to fast-forward a ride, `R` to take the wheel, or hijack
  one from the street. The bus you ride drives faster, gets signal priority, and people walking or
  scooting in its lane move over for it. The TransLoc tracker (`B`) is live.
- Pedestrians no longer dive out of the way of cars; a horn only startles them.
- GTPD: cruisers route and intercept over the street graph, set roadblocks and spike strips, and
  officers chase on foot. Only an officer reaching you is an arrest; a cruiser hitting you is not.
  Tasers, bean-bag rounds and nets have a visible aim line and a lock you dodge by changing
  direction; a jammer brings the drone down. Escaping means breaking line of sight and staying
  hidden. The fine is the charges times a multiplier that grows with time evaded and peak stars;
  the arrest report and the stats page keep the personal best.

**Sharing it safely**

- Static site, no backend, no keys anywhere in the repo, its history or the bundle. The only
  requests are the game's own files and Google Fonts.
- `vercel.json` sends a Content-Security-Policy (`script-src 'self'`, `connect-src 'self'`,
  `object-src 'none'`, `frame-ancestors 'self'`) plus nosniff, HSTS, Referrer-Policy,
  Permissions-Policy and COOP.
- `vercel.json` also turns off what the game does not use (`media-src 'none'`,
  `worker-src 'none'`) and sends `Cross-Origin-Resource-Policy: same-origin`.
- Text from the map data is escaped before it reaches the page; toasts go through an allow-list
  sanitiser that keeps a handful of inline tags and one hex colour; saved progress is normalised
  when read; a spawn point in the link is used only if it is a finite spot on the map.
- The debug hook `window.__gt` exists only in dev builds or with `?debug`.
- Reference imagery used while modelling is not in the repo or the bundle. The authoring notes on
  the specs are stripped from the production build, apart from about twenty in `west.js` that are
  passed through helper functions; those only describe what a building looks like.
- An independent review of the tree, the history and the bundle found no key, token or private
  endpoint and no way for a link or saved state to run script. What it did find (a crafted link
  that stopped the game from starting, map names that reached toasts unescaped) is fixed.

## How it was checked

Headless play-tests against a production build served with the production headers:

- Swing aiming: 160 looks at each of five spots; every look gets a target, clicks latch onto what
  the crosshair showed.
- Police: a cruiser at 18 m/s knocks a walker down without an arrest; an officer 29 m away makes
  the arrest in about 5 s and the card follows. Standing still, a taser or bean-bag hits; turning
  when the line locks, it misses. Fines and the personal best survive a reload.
- Buses: the bus being ridden averages 7.6 m/s over a minute against 5.5 for the others; a full
  loop of a route has no stuck episodes; stepping off mid-route, taking the wheel and hijacking
  work; the tracker shows all thirteen buses moving while it is open.
- Handling: tight low-speed turns, a lane change in about 1.4 s and slaloms in the car, on the bike
  and on the scooter without a crash.
- Sharing: hostile markup fed to the toast sanitiser comes out as plain text, with and without the
  Content-Security-Policy; links with `?x=a`, `?x=Infinity` and `?h=NaN` start at Tech Green; the
  bundle holds only `index.html`, one script, one stylesheet and the three data files, with no
  source maps; every source file passes a static check for undefined names.
- Buildings: contact sheets of each authored building from the dev viewer, and street-level
  screenshots in the game at Tech Green, the Library, Tech Tower, Klaus, Tech Square, Peterson,
  West Village, the Fox and Bank of America Plaza.
- Draw calls stay between 80 and 350 a frame; triangles between 0.4 and 1.3 million.

## Known gaps

- Roughly a hundred building specs were authored from the satellite view and general knowledge
  only, because street-level reference was not available for them; their `note:` says so. The
  least certain: Boggs, the Ferst Center, Bunger-Henry and Pettit (walls), several fraternity
  houses, the research park north of 10th Street, and the small shops.
- Things the building kit cannot express yet: sloped or faceted curtain walls (NCR, Elevance),
  cantilevers over open ground (CODA, Scheller Tower), onion domes (the Fox), skybridges, murals,
  staggered window patterns, a gable per wing on complex plans.
- Map data errors worked around in specs rather than fixed in the data: some heights (CODA,
  Modera, Hampton Inn, the Flag Building), merged footprints (the hotel, Zelnak), a missing tower
  (Society Atlanta), the mapped name "Whithead" for the Evans Administration Building.
- Curbs are drawn, not collided with: the player still rides the terrain.
- Tree crowns are low-poly; trees more than about 260 m away are simple blobs.
- The ground shader does more per pixel than before. It was measured only in software rendering;
  it has not been profiled on a phone. `?lowres` and the mobile path use the cheaper variant.
- Not play-tested: spike strips biting the player's tyres, bikes and scooters in a chase, the
  one-star pull-over after the pursuit rewrite, the pursuit HUD at phone width, the touch layout of
  the Swing buttons.
- Officers walking back to their car disappear after 20 s even if you are watching.
- Away from the bus being ridden, traffic still waits behind anyone walking in its lane.
- Fonts come from Google Fonts, the one third-party request the page makes.
- No automated test suite: checks are play-test scripts run by hand (`tools/playtest.cjs`).

## Deploying

`main` is production. Pushing does not deploy: deploy `main` with the Vercel CLI or API, then
check the live site loads, sends the security headers and has no `window.__gt` (see `AGENTS.md`).
