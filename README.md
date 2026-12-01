# Georgia Tech Simulator

A browser game that drops you onto a 1:1 Georgia Tech campus — main campus, Tech Square and the
slice of Midtown around it — built from real OpenStreetMap footprints and USGS elevation.
Walk, scoot, bike, drive the Ramblin' Wreck, or web-swing from Tech Tower to Tech Square.

**Play:** https://georgiatech-simulator.vercel.app

## What's in it

- **The real map.** 1,600 buildings, every street, footpath, stairway, lawn and parking lot from
  OpenStreetMap, on real terrain — main campus, Tech Square, the 5th Street bridge over the
  Connector and Midtown out to Bank of America Plaza. Hand-built Tech Tower, Kessler Campanile,
  Bobby Dodd Stadium, McCamish, the Kendeda canopy, George/Scheller towers, The Varsity and more.
- **Info cards** pop up as you pass 219 researched places (history, a "did you know", year built).
  Discover them all; the big map tracks what you've found and fast-travels anywhere.
- **Five ways to get around**, each with its own physics: walking, an e-scooter (turbo battery,
  speed wobble, low-sides), a bike (stamina sprint, bunny hops), the Ramblin' Wreck (a 1930 Model A
  with handbrake drifts and the ah-OO-gah horn) and web-swinging with real pendulum physics —
  pump, reel in, release on the upswing, wall-run, web-zip, glide. Webs stick to roof edges,
  towers and tall trees; over the low-rise parts of campus a companion drone hovers in as your anchor.
- **A living campus.** ~150 students walking, scooting, biking and skating the paths, class-change
  rushes when the steam whistle blows, Buzz dancing on Tech Green, squirrels, a campus tour, and
  George P. Burdell — if you can catch him.
- **Traffic that obeys the lights.** Signals at the real intersections, cars that queue, Stinger
  buses on their loops, the Connector flowing under the bridges. Run a red if you like — GTPD
  notices, and a car that hits you will knock you off your scooter.
- **Things to do.** Seven timed missions (Late for Class, the Waffle House Run…), 70 hidden
  golden T's, 30-odd achievements, stealing the T off Tech Tower, a photo mode, a day/night cycle,
  and all-procedural sound including the whistle and the fight song.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move / steer |
| Mouse | Look around (click the game to capture the pointer) |
| `Shift` | Sprint · turbo · overdrive · reel in the web |
| `Space` | Jump · hop · handbrake · shoot a web (hold) |
| `1`–`5` | Walk · Scooter · Bike · Ramblin' Wreck · Swing |
| `Tab` | Next ride |
| `E` | Interact / start a mission |
| `H` | Horn or bell on a ride · quick help on foot |
| `Q` / right click | Web-zip to the marked ledge (Swing) |
| `F` | Glide (Swing, in the air) |
| `M` | Big map and fast travel |
| `T` | Time of day |
| `N` | Mute |
| `F2` | Photo mode |
| `Backspace` | Abandon mission |
| `Esc` / `P` | Pause, settings, stats, achievements |

Touch screens get a joystick, drag-to-look and on-screen buttons.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
```

Useful URL parameters: `?fps` (stats), `?x=..&z=..&h=..` (spawn point), `?shadows=0`, `?ratio=0.75`,
`?npcs=0`, `?touch`.

### Map data

`public/data/campus.json` and `public/data/terrain.bin` are generated from the raw extracts in
`data/raw/` (an Overpass API export and AWS/Mapzen terrain tiles):

```bash
python3 tools/build_campus.py      # needs numpy + Pillow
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
Elevation from USGS 3DEP via AWS Terrain Tiles. Built with [three.js](https://threejs.org).

This is a fan project and is not affiliated with or endorsed by the Georgia Institute of Technology.
