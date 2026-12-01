# Georgia Tech Simulator

A browser game that drops you onto a 1:1 Georgia Tech campus — main campus, Tech Square and the
slice of Midtown around it — built from real OpenStreetMap footprints and USGS elevation.
Walk, scoot, bike, drive the Ramblin' Wreck, or web-swing from Tech Tower to Tech Square.

**Play:** https://georgiatech-simulator.vercel.app

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | Move / steer |
| Mouse | Look around (click the game to capture the pointer) |
| `Shift` | Sprint / boost |
| `Space` | Jump · brake · shoot a web (depends on the ride) |
| `1`–`5` | Walk · Scooter · Bike · Ramblin' Wreck · Swing |
| `Tab` | Next ride |
| `E` | Interact |
| `H` | Horn / bell |
| `M` | Big map |
| `T` | Time of day |
| `Esc` | Pause & settings |

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
```

Useful URL parameters: `?fps` (stats), `?x=..&z=..&h=..` (spawn point), `?shadows=0`, `?ratio=0.75`.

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
src/game      audio, missions, collectibles, info cards
src/ui        HUD, menus, map
```

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
Elevation from USGS 3DEP via AWS Terrain Tiles. Built with [three.js](https://threejs.org).

This is a fan project and is not affiliated with or endorsed by the Georgia Institute of Technology.
