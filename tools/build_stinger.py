#!/usr/bin/env python3
"""
Bake the Georgia Tech Stinger bus routes from the public TransLoc feed into src/data/stinger.json.

  GET https://gatech.transloc.com/Services/JSONPRelay.svc/GetRoutesForMapWithScheduleWithEncodedLine
      -> per route: name, colour, Google-encoded polyline, ordered stops (name, lat/lon), InfoText
         ("Red 1: 7:00am-10:00pm" lines = one bus each)

Output (world metres, +x east, +z south, same projection as build_campus.py):
  { source, routes: [{ id, name, color, buses, path: [x, z, ...], stops: [{ id, name, x, z }] }] }
  path   the route line, closed loop, starting just before the first stop, simplified to ~1 m
  stops  in the order the bus serves them

Routes that mostly leave the mapped area (Emory, Atlantic Station, the weekend Midtown loop) are
dropped: a loop clipped to the map would teleport buses. The charter "route" has no line.

Run:  python3 tools/build_stinger.py [--cache routes.json]   (--cache reads a saved response instead)
"""
import json
import math
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "data", "stinger.json")
URL = "https://gatech.transloc.com/Services/JSONPRelay.svc/GetRoutesForMapWithScheduleWithEncodedLine?ApiKey="

LAT0, LON0 = 33.7757, -84.3965
MX = 111320.0 * math.cos(math.radians(LAT0))
MZ = 110574.0
BOUNDS = (-1249, -917, 1249, 906)  # minX, minZ, maxX, maxZ (public/data/campus.json meta.bounds)
MIN_INSIDE = 0.97  # share of a route's line that must lie inside the map to keep it
SHORT_NAMES = {"Northside Dr. - Atlantic Station": "Northside / Atlantic Station"}


def proj(lat, lon):
    return ((lon - LON0) * MX, -(lat - LAT0) * MZ)


def decode_polyline(s):
    """Google encoded polyline -> [(lat, lon), ...]."""
    pts, i, lat, lon = [], 0, 0, 0
    while i < len(s):
        vals = []
        for _ in range(2):
            shift = result = 0
            while True:
                b = ord(s[i]) - 63
                i += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            vals.append(~(result >> 1) if result & 1 else result >> 1)
        lat += vals[0]
        lon += vals[1]
        pts.append((lat * 1e-5, lon * 1e-5))
    return pts


def inside(x, z, m=0):
    return BOUNDS[0] + m <= x <= BOUNDS[2] - m and BOUNDS[1] + m <= z <= BOUNDS[3] - m


def dedupe(pts, eps=0.5):
    out = []
    for p in pts:
        if not out or math.dist(out[-1], p) > eps:
            out.append(p)
    return out


def simplify(pts, tol=1.0):
    """Douglas-Peucker on an open polyline."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, az = pts[a]
        bx, bz = pts[b]
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz or 1e-9
        best, bi = 0.0, -1
        for i in range(a + 1, b):
            px, pz = pts[i]
            t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
            d = math.hypot(px - ax - dx * t, pz - az - dz * t)
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def nearest_on(pts, x, z):
    """Index of the segment of polyline pts closest to (x, z), and the distance."""
    best, bi = 1e18, 0
    for i in range(len(pts) - 1):
        ax, az = pts[i]
        bx, bz = pts[i + 1]
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz or 1e-9
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
        d = math.hypot(x - ax - dx * t, z - az - dz * t)
        if d < best:
            best, bi = d, i
    return bi, best


def bus_count(info):
    """'Red 1: ... \\n Red 2: ...' -> 2 (buses scheduled at the busiest time of day)."""
    n = len(re.findall(r"^\s*[^:\n]*\b\d+\s*:", info or "", re.M))
    return max(1, n)


def build(raw):
    routes = []
    for r in sorted(raw, key=lambda r: r.get("Order", 0)):
        name = SHORT_NAMES.get(r["Description"], r["Description"])
        line = r.get("EncodedPolyline") or ""
        stops = sorted(r.get("Stops") or [], key=lambda s: s.get("Order", 0))
        if not line or not stops:
            print(f"  skip {name}: no line / stops")
            continue
        pts = dedupe([proj(la, lo) for la, lo in decode_polyline(line)])
        share = sum(inside(x, z, 30) for x, z in pts) / len(pts)
        if share < MIN_INSIDE:
            print(f"  skip {name}: only {share:.0%} of the line is inside the map")
            continue
        if math.dist(pts[0], pts[-1]) > 1:
            pts.append(pts[0])  # close the loop
        # start the loop ~40 m before the first stop so the stop list and the path agree
        sx, sz = proj(stops[0]["Latitude"], stops[0]["Longitude"])
        i, _ = nearest_on(pts, sx, sz)
        back, acc = i, 0.0
        while acc < 40 and back > 0:
            acc += math.dist(pts[back], pts[back - 1])
            back -= 1
        loop = pts[back:-1] + pts[:back] + [pts[back]]
        loop = simplify(loop, 1.0)
        length = sum(math.dist(loop[k], loop[k + 1]) for k in range(len(loop) - 1))
        out_stops = []
        for s in stops:
            x, z = proj(s["Latitude"], s["Longitude"])
            _, d = nearest_on(loop, x, z)
            out_stops.append({"id": s["RouteStopID"], "name": s["Name"].strip(), "x": round(x, 1), "z": round(z, 1)})
            if d > 30:
                print(f"    warning: {name} stop '{s['Name']}' is {d:.0f} m off the line")
        buses = bus_count(r.get("InfoText"))
        routes.append({
            "id": r["RouteID"],
            "name": name,
            "color": r["MapLineColor"].lower(),
            "buses": buses,
            "path": [round(c, 1) for p in loop for c in p],
            "stops": out_stops,
        })
        print(f"  {name:28s} {r['MapLineColor']}  {len(out_stops):2d} stops  {buses} buses  {length:6.0f} m  {len(loop)} pts")
    return routes


def main():
    if "--cache" in sys.argv:
        with open(sys.argv[sys.argv.index("--cache") + 1]) as f:
            raw = json.load(f)
    else:
        req = urllib.request.Request(URL, headers={"User-Agent": "stinger-bake"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = json.load(resp)
    routes = build(raw)
    data = {"source": "Georgia Tech Stinger routes via gatech.transloc.com (public TransLoc feed)", "routes": routes}
    with open(OUT, "w") as f:
        json.dump(data, f, separators=(",", ":"))
        f.write("\n")
    print(f"wrote {OUT} ({os.path.getsize(OUT) // 1024} KB, {len(routes)} routes)")


if __name__ == "__main__":
    main()
