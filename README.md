# Georgia Tech Simulator

A browser game that drops you onto a 1:1 Georgia Tech campus — main campus, Tech Square and the
slice of Midtown around it — built from real OpenStreetMap footprints and USGS elevation.
Walk, scoot, bike, drive the Ramblin' Wreck, ride the Stinger, web-swing from Tech Tower to Tech
Square, or fly a drone over all of it.

**Play:** https://georgiatech-simulator.vercel.app

## What's in it

- **The real map.** 1,600 buildings, every street, footpath, stairway, lawn and parking lot from
  OpenStreetMap, on real terrain — main campus, Tech Square, the 5th Street bridge over the
  Connector and Midtown out to Bank of America Plaza. 226 real shops and restaurants carry their
  signs.
- **Buildings that look like themselves.** Every named building on the map (campus, Tech Square,
  Midtown and the blocks around them: about 450 of them) has a hand-authored look modelled on the
  real one: its massing and roof, brick or limestone or glass in the right colour, its window
  rhythm, its entrance and the thing you know it by (Tech Tower's TECH signs, the Campanile,
  Clough's glass and roof garden, Peterson's two grey towers, McCamish's ribbed dome, the gold
  lattice crown on Bank of America Plaza). Everything else gets a believable face from one of
  twenty archetypes, so a street of houses is not a street of boxes. Campus buildings wear their
  names in raised letters over the front door, a name sign stands outside each one, and the HUD
  tells you which building you are next to. See [docs/BUILDINGS.md](docs/BUILDINGS.md).
- **Doors everywhere.** About 1,450 of them: where OpenStreetMap maps an entrance, where a footpath
  ends at a wall, and otherwise on the wall that faces the nearest walk. Each suits its building
  (glass doors under a canopy, a stone surround, a painted door under a porch roof), sits on a
  stoop with steps where the ground falls away, has a light over it that pools on the ground at
  night, and a paved walk out to the path. Main entrances of named buildings get planters, a bench
  and a bin, and on campus a pair of lamp posts with navy and gold banners; mapped bollards and
  picnic tables stand where they really are.
- **Two buildings you can walk into.** The double-height glass lobby of Peterson Hall (front desk,
  mailroom wall, lounge, hanging tube lights under a slatted wood ceiling) with a residence corridor
  off it, and the West Village dining hall, in through its east doors off the terrace (servery stations
  under menu boards and a pizza oven, rows of tables, long tables, booths along the glass). Walk
  through the open doors on foot; rides stay outside, and GTPD officers on foot follow you in. From
  outside you see into both through their glass. See [docs/INTERIORS.md](docs/INTERIORS.md).
- **Ground you can read.** Streets have lane lines, bike lanes, stop bars, zebra crossings, curbs
  and gutters; walks are poured concrete, Georgia Tech red brick, gravel or dirt according to the
  map; lawns are mown in stripes with mulch beds under the trees; the oaks, pines, magnolias and
  crepe myrtles are different trees. Each district (the Hill, west campus, Tech Square, Midtown,
  Home Park) has its own pavement, walk and lawn, so you can tell where you are from the ground.
- **Info cards** pop up as you pass 220 researched places (history, a "did you know", year built),
  plus smaller cards for shops. The big map labels everything, shows every mission, searches,
  sets waypoints and fast-travels.
- **Six ways to get around**, each with its own physics: walking, an e-scooter (turbo battery,
  speed wobble, low-sides), a bike (stamina sprint, bunny hops), the Ramblin' Wreck (a 1930 Model A
  with handbrake drifts and the ah-OO-gah horn), web-swinging with real pendulum physics (pump,
  reel in, release on the upswing, wall-run, web-zip, glide) and a camera drone that flies
  anywhere. Webs go where you look: aim the camera at a building and the web latches onto it; aim
  at open sky and your companion drone flies out there to carry the line; aim at a GTPD helicopter
  and you hang from its skids while the pilot tries to shake you off (press `E` at the moment a
  swing brings you up level with the skids and you grab one: the helicopter is yours to fly). Any
  parked or stopped
  car can be taken with `E`, every ride has a first-person view (`F`), and the keys for whatever
  you are doing stay on screen.
- **Stinger buses on the real routes** (Red, Blue, Gold, Clough, Weekend Midtown, from GT's
  TransLoc feed) with the real stops. Board at a stop, hold `Shift` to fast-forward the ride, step
  off anywhere with `E`, or walk up to the driver's window and take the wheel. `B` opens a
  TransLoc-style tracker where the buses keep moving while you watch.
- **A living campus.** ~150 students walking, scooting, biking and skating the paths, class-change
  rushes when the steam whistle blows, Buzz dancing on Tech Green, squirrels, a campus tour, and
  George P. Burdell, if you can catch him. People hold their line when you drive at them; hit one
  and it is on you. From morning to evening the courts and fields are in use: tennis at Ken Byers,
  football on Grant Field, soccer on Roe Stamps, baseball at Russ Chandler, basketball, sand
  volleyball, and runners lapping the tracks. Walk onto any of them where a game is on and press
  `E` to join in: a tennis or table-tennis tiebreak to 7 with a racket or paddle in your hand
  (get to the ball, `Space` to swing, aim where you look), volleyball to 15 (get under the ball,
  `Space` as it drops; you spike where you look), two-on-two basketball to 11 (`Space` shoots
  facing the rim, passes otherwise, steals on defence), soccer to 3 goals (`Space` kicks where you
  look, at goal it is a shot), football as the running back (run it, or `Space` passes to the
  receiver you look at), a turn at bat at the diamond (`Space` swings as the pitch arrives, then
  run to first), or a one-lap race against the runners on the track.
- **Traffic and GTPD.** Signals at the real intersections, cars that queue, the Connector flowing
  under the bridges. Run reds, knock people down, take a car or hijack a Stinger and the wanted
  stars climb. One star is a pull-over and a ticket. From two stars it is a pursuit: cruisers
  route and cut you off over the real street grid, set roadblocks and spike strips, and officers
  get out and chase on foot. You are only busted when an officer actually reaches you; a cruiser
  hitting you just knocks you about. Swing or fly away and they open up with tasers, bean-bag
  rounds and nets, each with a visible aim line that you dodge by changing direction when it
  locks. Lose them by breaking line of sight and staying hidden. Off the roads, where no cruiser
  fits (Grant Field through the slots between the stands, a courtyard), officers come in on foot
  and throw spike strips in front of a ride; a second strip on flat tyres puts it on its rims, a
  crawl they can pull you out of. `X` throws a smoke bomb (you carry five, one comes back every
  14 seconds): GTPD can't see into or through the cloud, officers caught in it stagger about
  coughing, helicopters lose you for a few seconds, and the search starts at the smoke. The fine grows with how long you
  held out (a multiplier on the charges), and the arrest report keeps your personal best. Run
  Buzz over with a car and it is five stars on the spot. Run an officer over and they go flying
  like anyone else, but it is a star more (three at least) and a fine over three times a
  civilian's. From three stars GTPD jams drone
  take-off and fast travel is off until you lose some. Helicopters take off from GTPD
  headquarters: at three stars one comes for you if you stand on a roof where the officers can't
  reach, at four and five they come whatever you do and more join the longer you hold out. They
  light you up, fire bean-bags from the door and rope an officer down onto your roof. You can
  lose them under a roof, a bridge or the crown of a tree, or in smoke, and you can shoot them
  down: hold the crosshair on one until it locks and `Z` fires a missile that follows it (you
  carry three, one comes back every 14 seconds). A helicopter down is four stars at least and
  $20,000 on the report, and it buys half a minute before the next one takes off. Or steal one:
  hook a web on it, reel in with `Shift`, and press `E` at the top of a swing, when you are up
  level with the skids and moving with them (too early or too late is a fumble and a second's
  wait). Then hold on for the couple of seconds it takes to climb in, because a bean-bag from
  anyone else knocks you off. Then you fly it (`W A S D`, `Space` up, `C` down, `Shift`
  faster), and GTPD keeps shooting: its hull takes six hits or hard knocks before it goes down
  and throws you out. `E` in the air bails out, `E` once landed gets out and leaves it waiting
  for you. Stealing one is a star more (four at least) and $25,000. From its seat the missiles
  take cruisers too, if you fly within 40 m of the street and hold the crosshair on one until
  it locks: the cruiser is left burning, its crew gets out and comes after you on foot, and that
  is $12,000 more a cruiser. Hiding on a Stinger no longer works while GTPD knows
  where you are: a cruiser pulls the bus over and an officer boards to ticket you or take you off
  in cuffs, unless you get off first. The blue-light emergency phones work:
  press one and a cruiser comes to check on you (press them for fun and that is a charge; press
  one while wanted and you have told them where you are).
- **Things to do.** Seven timed missions (Late for Class, the Waffle House Run…), 70 hidden
  golden T's, 30-odd achievements, stealing the T off Tech Tower, a photo with Georgia Tech's
  president, Dr. Timothy C. Lieuwen, at his stall on Tech Tower Lawn (a camera pin on the map;
  press `E`, smile for the 3-2-1, save the framed picture to your computer), a photo mode that freezes the moment, a day/night cycle with lit streets (or stop the clock at any hour in Settings), an
  avatar editor, and all-procedural sound.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move / steer |
| Mouse / trackpad | Look anywhere (click the game to capture the pointer, or drag) |
| Scroll | Zoom the camera |
| `F` (or `V`) | First person / third person, in every mode |
| `Shift` | Sprint · turbo · overdrive · boost · reel in the web · fast-forward a bus ride |
| `Space` | Jump · hop · handbrake · shoot a web where you look (hold) · climb (drone, helicopter) · swing, kick, shoot, pass or bat in a pickup game |
| `1`–`6` | Walk · Scooter · Bike · Ramblin' Wreck · Swing · Drone |
| `Tab` | Next ride |
| `E` | Interact · get on / off a ride · take or leave a car · board or leave a bus (anywhere) · press a blue-light phone · grab a GTPD helicopter's skid from a swing · bail out of one |
| `R` | Take the wheel of the bus you are riding |
| `H` | Horn or bell on a ride · quick help on foot |
| `Q` / right click | Web-zip to whatever you are looking at (Swing) |
| `G` | Glide (Swing, in the air) |
| `C` | Dive (Swing) · descend (drone, helicopter) |
| `M` | Campus map (pauses) |
| `B` | Live bus tracker |
| `P` | Photo mode (freezes the moment) |
| `X` | Throw a smoke bomb (five, one back every 14 s) |
| `Z` | Fire a missile at a GTPD helicopter, or from a stolen one flown low at a cruiser (three, one back every 14 s) |
| `T` | Time of day |
| `N` | Mute |
| `Backspace` | Abandon mission |
| `Esc` | Pause, settings, avatar, stats, achievements |

Touch screens get a joystick, drag-to-look and on-screen buttons. Your spot, ride and time of day
are remembered between visits (`?fresh` starts over at Tech Green).

## Develop

```bash
npm install
npm run dev        # http://localhost:5173 (add `-- --host` to reach it from a phone on your network)
npm run build      # production bundle in dist/
```

Useful URL parameters: `?fps` (stats), `?x=..&z=..&h=..` (spawn point), `?fresh`, `?shadows=0`,
`?ratio=0.75`, `?npcs=0`, `?touch`, `?lowres`, `?debug` (exposes the test hook `window.__gt`).

`AGENTS.md` has the working rules for contributors and coding agents, `STATUS.md` the current
state and known gaps.

### Buildings

How a building gets its look, the spec format and the authoring loop are in
[docs/BUILDINGS.md](docs/BUILDINGS.md). `viewer.html` (dev server only) is a light viewer for one
building at a time, and `tools/portrait.cjs` renders contact sheets with it:

```bash
node tools/portrait.cjs --out /tmp/p "Van Leer Building"
```

The two walkable interiors (Peterson's lobby, the West Village dining hall) are authored in
`src/data/interiors`; how they work and how to add one is in [docs/INTERIORS.md](docs/INTERIORS.md).

### Map data

`public/data/campus.json`, `terrain.bin`, `surfaces.json` and `doors.json` are generated from the
raw extracts in `data/raw/` (an Overpass API export, entrance nodes from the OpenStreetMap API and
AWS/Mapzen terrain tiles):

```bash
python3 tools/sample_aerial.py --cache /tmp/aerial   # optional: re-sample roof colours from USGS imagery
python3 tools/build_campus.py                        # needs numpy + Pillow
python3 tools/build_surfaces.py                      # path surfaces, bike lanes and speed tables -> surfaces.json
python3 tools/build_doors.py                         # mapped entrances and the furniture round them -> doors.json
python3 tools/build_stinger.py                       # optional: refresh the bus routes from gatech.transloc.com
```

The pipeline projects everything into a local metre grid, extrudes building footprints (using
tagged heights/levels where present), grades the terrain under every street, detects bridges over
the Downtown Connector, and bakes road / footpath graphs for traffic and pedestrians.

### Headless play-testing

`tools/playtest.cjs` drives the game in headless Chromium with deterministic stepping and
screenshots — see the header of that file.

### Security

The game is a static site: no backend, no accounts, no API keys, nothing fetched at run time
except its own files and Google Fonts. `vercel.json` sends a strict Content-Security-Policy and
the usual hardening headers; names that come from the map data are escaped before they reach the
page; saved state lives in the player's own `localStorage` and is treated as untrusted when read;
a link with a bad spawn point just starts at Tech Green. `STATUS.md` lists what was checked.

## Layout

```
src/core      input, event bus, math, adaptive quality
src/world     terrain, ground and road surfaces, collision, buildings (mesher + facade shader),
              walkable interiors, vegetation, sky, signs
src/data      authored building looks and interiors per zone, researched info cards
src/player    player, camera, character rig, transport modes
src/traffic   signals, cars, buses, GTPD
src/npc       the campus crowd and the people playing on the courts and fields
src/game      audio, missions, collectibles, achievements, info cards, pickup games, the president's
              photo stall
src/ui        HUD, menus, map
```

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
Elevation from USGS 3DEP via AWS Terrain Tiles; roof colours from USGS aerial imagery. Bus routes
and stops from Georgia Tech's public TransLoc feed. Built with [three.js](https://threejs.org).

This is a fan project and is not affiliated with or endorsed by the Georgia Institute of Technology.
