# Georgia Tech Simulator

A browser game that drops you onto a 1:1 Georgia Tech campus — main campus, Tech Square and the
slice of Midtown around it — built from real OpenStreetMap footprints and USGS elevation.
Walk, scoot, bike, drive the Ramblin' Wreck, ride the Stinger, web-swing from Tech Tower to Tech
Square, or fly a drone over all of it.

**Play:** https://georgiatech-simulator.vercel.app

## What's in it

- **The real map.** 1,600 buildings, every street, footpath, stairway, lawn and parking lot from
  OpenStreetMap, on real terrain — main campus, Tech Square, the 5th Street bridge over the
  Connector and Midtown out to Bank of America Plaza. Roof colours are sampled from USGS aerial
  photos; Tech Tower, the Kessler Campanile, Bobby Dodd Stadium, McCamish, Klaus, the CRC and more
  are hand-built against reference photos. 226 real shops and restaurants carry their signs.
- **Info cards** pop up as you pass 220 researched places (history, a "did you know", year built),
  plus smaller cards for shops. The big map labels everything, shows every mission, searches,
  sets waypoints and fast-travels.
- **Six ways to get around**, each with its own physics: walking, an e-scooter (turbo battery,
  speed wobble, low-sides), a bike (stamina sprint, bunny hops), the Ramblin' Wreck (a 1930 Model A
  with handbrake drifts and the ah-OO-gah horn), web-swinging with real pendulum physics (pump,
  reel in, release on the upswing, wall-run, web-zip, glide) and a camera drone that flies
  anywhere. Any parked or stopped car can be taken with `E`, and every ride has a first-person view.
- **Stinger buses on the real routes** (Red, Blue, Gold, Clough, Weekend Midtown, from GT's
  TransLoc feed) with the real stops. Board at a stop, ride, ring for yours. `B` opens a
  TransLoc-style tracker with live buses and arrival times.
- **A living campus.** ~150 students walking, scooting, biking and skating the paths, class-change
  rushes when the steam whistle blows, Buzz dancing on Tech Green, squirrels, a campus tour, and
  George P. Burdell — if you can catch him.
- **Traffic and GTPD.** Signals at the real intersections, cars that queue, the Connector flowing
  under the bridges. Run reds, mow down pedestrians or take a car and the wanted stars climb:
  one star is a pull-over and a ticket, more is a pursuit with roadblocks, and getting caught
  ends in an arrest report and a walk home from GTPD headquarters.
- **Things to do.** Seven timed missions (Late for Class, the Waffle House Run…), 70 hidden
  golden T's, 30-odd achievements, stealing the T off Tech Tower, a photo mode that freezes the
  moment, a day/night cycle with lit streets, an avatar editor, and all-procedural sound.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move / steer |
| Mouse / trackpad | Look anywhere (click the game to capture the pointer, or drag) |
| Scroll | Zoom the camera |
| `V` | First person / third person |
| `Shift` | Sprint · turbo · overdrive · boost · reel in the web |
| `Space` | Jump · hop · handbrake · shoot a web (hold) · climb (drone) |
| `1`–`6` | Walk · Scooter · Bike · Ramblin' Wreck · Swing · Drone |
| `Tab` | Next ride |
| `E` | Interact · get on / off a ride · take or leave a car · board or leave a bus |
| `H` | Horn or bell on a ride · quick help on foot |
| `Q` / right click | Web-zip to the marked ledge (Swing) |
| `F` | Glide (Swing, in the air) |
| `C` | Dive (Swing) · descend (Drone) |
| `M` | Campus map (pauses) |
| `B` | Bus tracker (pauses) |
| `P` | Photo mode (freezes the moment) |
| `T` | Time of day |
| `N` | Mute |
| `Backspace` | Abandon mission |
| `Esc` | Pause, settings, avatar, stats, achievements |

Touch screens get a joystick, drag-to-look and on-screen buttons. Your spot, ride and time of day
are remembered between visits (`?fresh` starts over at Tech Green).

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
```

Useful URL parameters: `?fps` (stats), `?x=..&z=..&h=..` (spawn point), `?fresh`, `?shadows=0`,
`?ratio=0.75`, `?npcs=0`, `?touch`.

### Map data

`public/data/campus.json` and `public/data/terrain.bin` are generated from the raw extracts in
`data/raw/` (an Overpass API export and AWS/Mapzen terrain tiles):

```bash
python3 tools/sample_aerial.py --cache /tmp/aerial   # optional: re-sample roof colours from USGS imagery
python3 tools/build_campus.py                        # needs numpy + Pillow
python3 tools/build_stinger.py                       # optional: refresh the bus routes from gatech.transloc.com
```

The pipeline projects everything into a local metre grid, extrudes building footprints (using
tagged heights/levels where present), grades the terrain under every street, detects bridges over
the Downtown Connector, and bakes road / footpath graphs for traffic and pedestrians.

### Headless play-testing

`tools/playtest.cjs` drives the game in headless Chromium with deterministic stepping and
screenshots — see the header of that file.

## Layout

```
src/core      input, event bus, math, adaptive quality
src/world     terrain, collision, buildings, roads, vegetation, sky, landmarks, graphs
src/player    player, camera, character rig, transport modes
src/traffic   signals, cars, buses, GTPD
src/npc       the campus crowd
src/game      audio, missions, collectibles, achievements, info cards
src/ui        HUD, menus, map
```

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
Elevation from USGS 3DEP via AWS Terrain Tiles; roof colours from USGS aerial imagery. Bus routes
and stops from Georgia Tech's public TransLoc feed. Built with [three.js](https://threejs.org).

This is a fan project and is not affiliated with or endorsed by the Georgia Institute of Technology.
