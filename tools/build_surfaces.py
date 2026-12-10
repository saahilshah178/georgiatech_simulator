#!/usr/bin/env python3
"""
Bake the street / path surface details that campus.json leaves out.

  data/raw/campus_osm.json.gz  ->  public/data/surfaces.json

campus.json keeps the geometry of every street and footpath but drops their `surface`, bike-lane and
traffic-calming tags. This writes those tags for the ways that carry them, each with the way's node
positions (decimetres, the same projection and rounding as tools/build_campus.py), so the game can
match them to its own street / path pieces by shared nodes (src/world/surfaces.js). Kept separate
from campus.json so the two files can be rebuilt independently.

Run:  python3 tools/build_surfaces.py
"""
import gzip
import json
import os
import sys

sys.dont_write_bytecode = True  # importing build_campus must not leave a __pycache__ behind
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_campus import RAW, OUT, proj, q, in_bounds, authored_elements  # noqa: E402

# surfaces worth sending: anything that is not the default for that kind of way
DEFAULT_SURFACE = {"asphalt", "paved", None}
SURFACE = {
    "paving_stones": "brick", "sett": "brick", "bricks": "brick", "brick": "brick", "cobblestone": "brick",
    "pebblestone": "pebble", "concrete": "concrete", "concrete:plates": "concrete", "concrete:lanes": "concrete",
    "gravel": "gravel", "fine_gravel": "gravel", "compacted": "gravel", "unpaved": "dirt", "dirt": "dirt",
    "ground": "dirt", "earth": "dirt", "grass": "grass", "wood": "wood", "metal": "metal", "asphalt": "asphalt",
    "rubber": "rubber", "artificial_turf": "turf", "tartan": "rubber",
}


def bike_flags(t):
    """'L' / 'R' painted bike lane on that side of the way (OSM direction), 'l' / 'r' shared-lane sharrows."""
    out = ""
    both = t.get("cycleway:both") or t.get("cycleway")
    left = t.get("cycleway:left") or both
    right = t.get("cycleway:right") or both
    if left in ("lane", "opposite_lane"):
        out += "L"
    elif left == "shared_lane":
        out += "l"
    if right == "lane":
        out += "R"
    elif right == "shared_lane":
        out += "r"
    return out


def main():
    with gzip.open(os.path.join(RAW, "campus_osm.json.gz"), "rt", encoding="utf-8") as f:
        els = json.load(f)["elements"]
    els += authored_elements()  # walks laid with buildings newer than the extract
    ways = []
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "way" or "highway" not in t or "geometry" not in e:
            continue
        pts = [proj(g["lat"], g["lon"]) for g in e["geometry"]]
        if not any(in_bounds(x, z, 30) for x, z in pts):
            continue
        rec = {}
        sf = t.get("surface")
        if sf not in DEFAULT_SURFACE or (sf == "asphalt" and t["highway"] in ("footway", "path", "cycleway", "pedestrian")):
            rec["sf"] = SURFACE.get(sf, "concrete")
        bl = bike_flags(t)
        if bl:
            rec["bl"] = bl
        if t.get("traffic_calming") in ("table", "hump", "bump", "cushion"):
            rec["tc"] = t["traffic_calming"]
        if not rec:
            continue
        rec["q"] = [v for x, z in pts for v in (q(x), q(z))]
        ways.append(rec)
    out = {"v": 1, "ways": ways}
    path = os.path.join(OUT, "surfaces.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print("ways", len(ways), "surfaces.json", os.path.getsize(path) // 1024, "KB")


if __name__ == "__main__":
    main()
