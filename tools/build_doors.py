#!/usr/bin/env python3
"""
Bake where the doors are.

  data/raw/entrances_osm.json  ->  public/data/doors.json

campus.json has every footprint but none of the `entrance=*` nodes mapped on them. This writes those
nodes (decimetres, the same projection and rounding as tools/build_campus.py), plus the few kinds of
street furniture that stand around entrances and were not in the first export: bollards, planters,
picnic tables and the real blue-light phones. The game snaps each door to the nearest wall when it
builds the buildings (src/world/doors.js); buildings with no mapped door get one by rule there.

The raw file is the nodes with those tags from the OpenStreetMap API `map` call over the campus
bounding box (the query in data/raw/overpass_query.txt did not ask for them).

Run:  python3 tools/build_doors.py
"""
import json
import os
import sys

sys.dont_write_bytecode = True  # importing build_campus must not leave a __pycache__ behind
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_campus import RAW, OUT, proj, q, in_bounds  # noqa: E402

# 1 = the main entrance, 0 = any other door people use, 2 = a back door (fire exit, service, stairs)
DOOR_KIND = {"main": 1, "yes": 0, "secondary": 0, "home": 0, "shop": 0, "garage": 2, "exit": 2, "service": 2, "emergency": 2, "staircase": 2}
PROP_KIND = {"bollard": "bollard", "planter": "planter", "picnic_table": "table", "phone": "phone"}


def main():
    with open(os.path.join(RAW, "entrances_osm.json"), encoding="utf-8") as f:
        els = json.load(f)["elements"]
    doors, props = [], []
    for e in els:
        t = e.get("tags", {})
        x, z = proj(e["lat"], e["lon"])
        if not in_bounds(x, z, 10):
            continue
        if "entrance" in t:
            if t["entrance"] == "no":
                continue
            doors += [q(x), q(z), DOOR_KIND.get(t["entrance"], 0)]
            continue
        kind = PROP_KIND.get(t.get("barrier") or t.get("leisure") or t.get("emergency"))
        if kind:
            props.append([kind, q(x), q(z)])
    out = {"v": 1, "doors": doors, "props": props}
    path = os.path.join(OUT, "doors.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print("doors", len(doors) // 3, "props", len(props), "doors.json", os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
