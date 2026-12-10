#!/usr/bin/env python3
"""
Build the game's map data from raw OpenStreetMap + elevation tiles.

  data/raw/campus_osm.json.gz   Overpass extract (see data/raw/overpass_query.txt)
  data/raw/terrain/15_X_Y.png   AWS "terrarium" elevation tiles (zoom 15)

      ->  public/data/campus.json   buildings, roads, paths, areas, points
          public/data/terrain.bin   Int16 LE height grid (centimetres)

World frame: metres, +x = east, +z = south (so -z is north), +y = up.
Run:  python3 tools/build_campus.py [--debug-png out.png]
"""
import gzip
import json
import math
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "public", "data")

LAT0, LON0 = 33.7757, -84.3965
MX = 111320.0 * math.cos(math.radians(LAT0))
MZ = 110574.0
BBOX = (33.7675, -84.4100, 33.7840, -84.3830)  # S, W, N, E


def proj(lat, lon):
    return ((lon - LON0) * MX, -(lat - LAT0) * MZ)


MINX, MAXZ = proj(BBOX[0], BBOX[1])
MAXX, MINZ = proj(BBOX[2], BBOX[3])
MINX, MAXX, MINZ, MAXZ = math.ceil(MINX), math.floor(MAXX), math.ceil(MINZ), math.floor(MAXZ)

CELL = 5.0
GX0, GZ0 = MINX - 50.0, MINZ - 50.0
GNX = int(math.ceil((MAXX + 50.0 - GX0) / CELL)) + 1
GNZ = int(math.ceil((MAXZ + 50.0 - GZ0) / CELL)) + 1

TILE_Z = 15
TILE_XS = [8700, 8701, 8702, 8703]
TILE_YS = [13111, 13112, 13113, 13114, 13115]


# ----------------------------------------------------------------------------
# terrain
# ----------------------------------------------------------------------------
def load_dem():
    big = np.zeros((256 * len(TILE_YS), 256 * len(TILE_XS)), dtype=np.float64)
    for i, tx in enumerate(TILE_XS):
        for j, ty in enumerate(TILE_YS):
            im = np.asarray(Image.open(os.path.join(RAW, "terrain", f"{TILE_Z}_{tx}_{ty}.png")).convert("RGB")).astype(np.float64)
            big[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = im[:, :, 0] * 256 + im[:, :, 1] + im[:, :, 2] / 256 - 32768
    return big


def dem_px(lat, lon):
    n = 2 ** TILE_Z
    x = (lon + 180.0) / 360.0 * n
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
    return (x - TILE_XS[0]) * 256.0, (y - TILE_YS[0]) * 256.0


def gauss_blur(a, sigma):
    r = int(math.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.pad(a, ((r, r), (0, 0)), mode="edge")
    a = sum(k[i] * p[i:i + a.shape[0], :] for i in range(2 * r + 1))
    p = np.pad(a, ((0, 0), (r, r)), mode="edge")
    a = sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * r + 1))
    return a


def build_height_grid():
    dem = load_dem()
    xs = GX0 + np.arange(GNX) * CELL
    zs = GZ0 + np.arange(GNZ) * CELL
    X, Z = np.meshgrid(xs, zs)
    lat = LAT0 - Z / MZ
    lon = LON0 + X / MX
    px, py = dem_px(lat, lon)
    x0 = np.clip(np.floor(px).astype(int), 0, dem.shape[1] - 2)
    y0 = np.clip(np.floor(py).astype(int), 0, dem.shape[0] - 2)
    fx = np.clip(px - x0, 0, 1)
    fy = np.clip(py - y0, 0, 1)
    h = (dem[y0, x0] * (1 - fx) * (1 - fy) + dem[y0, x0 + 1] * fx * (1 - fy)
         + dem[y0 + 1, x0] * (1 - fx) * fy + dem[y0 + 1, x0 + 1] * fx * fy)
    h = gauss_blur(h, 1.6)
    return h  # [GNZ, GNX], metres above sea level


class Grid:
    def __init__(self, h):
        self.h = h

    def at(self, x, z):
        gx = min(max((x - GX0) / CELL, 0.0), GNX - 1.001)
        gz = min(max((z - GZ0) / CELL, 0.0), GNZ - 1.001)
        ix, iz = int(gx), int(gz)
        fx, fz = gx - ix, gz - iz
        h = self.h
        return (h[iz, ix] * (1 - fx) * (1 - fz) + h[iz, ix + 1] * fx * (1 - fz)
                + h[iz + 1, ix] * (1 - fx) * fz + h[iz + 1, ix + 1] * fx * fz)


# ----------------------------------------------------------------------------
# geometry helpers
# ----------------------------------------------------------------------------
def poly_area(p):
    a = 0.0
    n = len(p)
    for i in range(n):
        x1, z1 = p[i]
        x2, z2 = p[(i + 1) % n]
        a += x1 * z2 - x2 * z1
    return a / 2.0


def centroid(p):
    a = poly_area(p)
    if abs(a) < 1e-6:
        return (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    cx = cz = 0.0
    n = len(p)
    for i in range(n):
        x1, z1 = p[i]
        x2, z2 = p[(i + 1) % n]
        f = x1 * z2 - x2 * z1
        cx += (x1 + x2) * f
        cz += (z1 + z2) * f
    return (cx / (6 * a), cz / (6 * a))


def pip(pt, poly):
    x, z = pt
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def in_bounds(x, z, m=0.0):
    return MINX - m <= x <= MAXX + m and MINZ - m <= z <= MAXZ + m


def ring_from_geom(geom):
    pts = [proj(g["lat"], g["lon"]) for g in geom]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    # drop consecutive duplicates
    out = []
    for p in pts:
        if not out or (abs(p[0] - out[-1][0]) > 0.02 or abs(p[1] - out[-1][1]) > 0.02):
            out.append(p)
    return out


def assemble_rings(members, role):
    """Join relation member ways into closed rings."""
    segs = [[(g["lat"], g["lon"]) for g in m["geometry"]] for m in members
            if m["type"] == "way" and m.get("role", "") == role and "geometry" in m]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == cur[-1]:
                    cur = cur + s[1:]
                elif s[-1] == cur[-1]:
                    cur = cur + s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s + cur[1:]
                elif s[0] == cur[0]:
                    cur = s[::-1] + cur[1:]
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if len(cur) >= 4 and cur[0] == cur[-1]:
            rings.append(ring_from_geom([{"lat": a, "lon": b} for a, b in cur]))
    return [r for r in rings if len(r) >= 3]


def q(v):
    """quantise metres -> decimetres int"""
    return int(round(v * 10))


def flat(pts):
    out = []
    for x, z in pts:
        out.append(q(x))
        out.append(q(z))
    return out


def num(s, default=None):
    if s is None:
        return default
    s = str(s).strip().lower().replace(",", ".")
    mult = 1.0
    if s.endswith("ft") or s.endswith("'"):
        mult = 0.3048
        s = s.rstrip("ft'").strip()
    s = s.replace("m", "").strip()
    try:
        return float(s.split(";")[0]) * mult
    except ValueError:
        return default


def hash01(i):
    i = (i ^ 61) ^ (i >> 16)
    i = (i * 9) & 0xFFFFFFFF
    i ^= i >> 4
    i = (i * 0x27D4EB2D) & 0xFFFFFFFF
    i ^= i >> 15
    return (i & 0xFFFF) / 65535.0


# ----------------------------------------------------------------------------
# buildings
# ----------------------------------------------------------------------------
# Heights (m) for landmark buildings whose OSM entry lacks height/levels.
# Heights that replace a wrong OSM tag (the WREK hut carries its mast's height; the mast is a landmark model).
HEIGHT_FORCED = {"Wrek Transmitter & Tower": 4}

HEIGHT_OVERRIDES = {
    "Lettie Pate Whithead Evans Administration Building": 17,
    "Tech Tower": 30,
    "Dorothy Murray Crosland Tower": 38,
    "Price Gilbert Memorial Library": 20,
    "G. Wayne Clough Undergraduate Learning Commons": 25,
    "Christopher W. Klaus Advanced Computing Building": 22,
    "College of Computing Building": 15,
    "John Lewis Student Center": 15,
    "Van Leer Building": 20,
    "Howey Building": 18,
    "William Vernon Skiles Building": 19,
    "Boggs Chemistry Building": 17,
    "Manufacturing Related Disciplines Complex": 17,
    "J. Erskine Love Manufacturing Building": 17,
    "Fuller E. Callaway Jr. Manufacturing Research Center": 15,
    "Kendeda Building for Innovative Sustainable Design": 13,
    "Rodger A. and Helen B. Krone Engineered Biosystems Building": 26,
    "Bernie Marcus Nanotechnology Building": 20,
    "Parker H. Petit Biotechnology Building": 19,
    "U.A. Whitaker Building": 18,
    "Ford Motor Company Environmental Science and Technology Building": 24,
    "Campus Recreation Center": 21,
    "Alexander Memorial Coliseum in McCamish Pavilion": 24,
    "Instructional Center": 12,
    "Robert H. Ferst Center for the Arts": 16,
    "Bunger-Henry Building": 18,
    "Daniel Guggenheim School of Aerospace Engineering": 14,
    "Montgomery Knight Building": 16,
    "Jesse W. Mason Building": 18,
    "Cherry L. Emerson Building": 16,
    "Joseph M. Pettit Microelectronics Research Center": 15,
    "Centennial Research Building": 22,
    "Georgia Tech Research Institute North Building": 16,
    "Marion L. Brittain Dining Hall": 12,
    "Carnegie Building": 11,
    "D. M. Smith Building": 16,
    "Swann Building": 14,
    "Savant Building": 14,
    "Lyman Hall Building": 13,
    "Bill Moore Student Success Center": 18,
    "Wardlaw Center": 18,
    "Graduate Living Center": 22,
    "Institute of Paper Science and Technology": 20,
    "Molecular Science and Engineering Building": 22,
    "West Village Dining Commons": 14,
    "Zelnak Basketball Practice Facility": 14,
    "Brock Football Practice Facility": 16,
    "O'Keefe Gymnasium": 12,
    "Wrek Transmitter & Tower": 60,
    "The Varsity": 7,
    "Fox Theatre": 26,
    "Midtown Transit Station": 6,
    "North Avenue Train Station": 6,
    "Student Center Parking Deck": 13,
    "North Campus Parking Deck": 15,
    "Peters Parking Deck": 12,
    "Curran Street Parking Deck": 12,
    "Campus Recreation Parking Deck": 12,
    "Family Housing Parking Deck": 12,
    "Dalney Street Parking Deck": 15,
    "Burge Parking Deck": 10,
}

# Buildings finished after the OSM / aerial snapshot (or mapped only as a construction site there).
# Footprints in world metres, authored against the site outline + reference photos.
# Their construction-site outlines (way ids in COMPLETED_SITES) are dropped so they don't bake as dirt.
COMPLETED_SITES = {
    1451249433,  # Bud and Val Peterson Residence Hall (opened Aug 2026)
    1258403890,  # Tech Square Phase 3 (George / Scheller towers, opened 2026)
    1209228407,  # Stella at Star Metals (opened 2025)
}
AUTHORED = [
    # Peterson: 860 beds in two 8-storey wings around a courtyard, linked on floors 1 and 3.
    ({"building": "dormitory", "building:levels": "8", "name": "Bud and Val Peterson Residence Hall"},
     [(-988, -533), (-930, -533), (-930, -515), (-970, -515), (-970, -441), (-988, -441)]),
    ({"building": "dormitory", "building:levels": "8", "name": "Bud and Val Peterson Residence Hall"},
     [(-912, -533), (-894, -533), (-894, -441), (-950, -441), (-950, -459), (-912, -459)]),
    # Tech Square Phase 3: a 3-storey podium over the whole block (the OSM outline) with two towers.
    ({"building:part": "yes", "height": "14", "name": "George Tower | Scheller Tower"},
     [(725, -205), (837, -205), (837, -135.5), (725, -135.5)]),
    ({"building:part": "yes", "height": "76", "name": "George Tower | Scheller Tower"},  # George Tower, 18 storeys
     [(730, -200), (776, -200), (776, -152), (730, -152)]),
    ({"building:part": "yes", "height": "60", "name": "George Tower | Scheller Tower"},  # Scheller Tower, 14 storeys
     [(792, -200), (832, -200), (832, -158), (792, -158)]),
    ({"building": "apartments", "building:levels": "6", "name": "Stella at Star Metals"},
     [(-1199, -799), (-1118, -799), (-1118, -740), (-1199, -749)]),
]


# Facade material class per building (checked against reference photos). Classes the client maps to a
# facade style + palette: brick (red), tan (buff / tan brick), concrete, glass, metal, stone, siding.
# Unlisted buildings use their building:material tag, else the client's own guess.
WALLS = {
    "brick": [
        "Lettie Pate Whithead Evans Administration Building", "Swann Building", "Lyman Hall Building", "Carnegie Building",
        "Aaron S. French Building", "Savant Building", "Holland Building", "John Saylor Coon Building", "L. W. Chapin Building",
        "Colonel Stephen C. Hall Building", "W.C. & Sarah Bradley Building", "William Emerson Building", "D. M. Smith Building",
        "Old Civil Engineering Building", "Daniel Guggenheim School of Aerospace Engineering", "Montgomery Knight Building",
        "William Vernon Skiles Building", "Howey Building", "Boggs Chemistry Building", "Bunger-Henry Building",
        "Fuller E. Callaway Jr. Manufacturing Research Center", "J. Erskine Love Manufacturing Building",
        "Manufacturing Related Disciplines Complex", "Christopher W. Klaus Advanced Computing Building",
        "College of Computing Building", "Instructional Center", "Price Gilbert Memorial Library",
        "Rodger A. and Helen B. Krone Engineered Biosystems Building", "Parker H. Petit Biotechnology Building",
        "U.A. Whitaker Building", "Ford Motor Company Environmental Science and Technology Building",
        "Molecular Science and Engineering Building", "Marion L. Brittain Dining Hall", "Bill Moore Student Success Center",
        "Robert H. Ferst Center for the Arts", "Scheller College of Business", "Georgia Tech Hotel & Conference Center",
        "Barnes & Noble Bookstore @ Georgia Tech", "Global Learning & Conference Center", "The Biltmore",
        "Biltmore Innovation Center", "The Historic Academy of Medicine", "Bud and Val Peterson Residence Hall",
        "North Avenue Apartments East", "North Avenue Apartments North", "North Avenue Apartments South",
        "North Avenue Apartments West", "North Avenue Dining Hall", "Graduate Living Center",
        "Alexander Memorial Coliseum in McCamish Pavilion",
    ],
    "tan": ["Fox Theatre", "Technology Square Research Building (TSRB)",
            "Economic Development Building", "Centennial Research Building", "Stella at Star Metals"],
    "concrete": ["Dorothy Murray Crosland Tower", "Van Leer Building",
                 "Joseph M. Pettit Microelectronics Research Center", "Georgia Tech Research Institute North Building",
                 "Institute of Paper Science and Technology", "Student Center Parking Deck"],
    "glass": ["G. Wayne Clough Undergraduate Learning Commons", "Bernie Marcus Nanotechnology Building", "CODA",
              "High Performance Computing Center", "Centergy One", "George Tower | Scheller Tower",
              "Tower Square", "One Coca-Cola Plaza", "Elevance Health Technology Center"],
    "metal": ["Campus Recreation Center", "Zelnak Basketball Practice Facility", "Brock Football Practice Facility"],
    "stone": ["Bank of America Plaza", "Crum and Forster Building", "The Georgian Terrace Hotel", "Federal Reserve Bank of Atlanta",
              "Coca-Cola USA Building"],
    "siding": ["Kendeda Building for Innovative Sustainable Design"],
}
WALL_BY_NAME = {n: k for k, names in WALLS.items() for n in names}
MATERIAL_TAG = {"brick": "brick", "glass": "glass", "concrete": "concrete", "reinforced_concrete": "concrete",
                "metal": "metal", "steel": "metal", "stone": "stone", "sandstone": "stone", "limestone": "stone",
                "granite": "stone", "wood": "siding", "timber_framing": "siding", "vinyl": "siding", "plaster": "concrete"}


def wall_material(t, name):
    if name in WALL_BY_NAME:
        return WALL_BY_NAME[name]
    m = t.get("building:material") or t.get("building:facade:material")
    return MATERIAL_TAG.get(m)


# Campuses mapped as a named landuse area around unnamed building parts: the parts take the area's name
# (so the place gets its info card).
NAME_FROM_AREA = {"Norfolk Southern Headquarters"}


def name_from_areas(els):
    areas = []
    for e in els:
        t = e.get("tags", {})
        if e["type"] == "way" and t.get("name") in NAME_FROM_AREA and "building" not in t and "geometry" in e:
            areas.append((t["name"], ring_from_geom(e["geometry"])))
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "way" or "name" in t or "geometry" not in e or not ("building" in t or "building:part" in t):
            continue
        c = centroid(ring_from_geom(e["geometry"]))
        for name, ring in areas:
            if pip(c, ring):
                e["tags"] = dict(t, name=name)
                break


def unproj(x, z):
    return {"lat": LAT0 - z / MZ, "lon": LON0 + x / MX}


# Walks and paving laid with those buildings, tagged as OSM would tag them. A point is (x, z) or
# (x, z, node id): a real OSM node where a walk meets the mapped network, or a new id (>= NEW_NODE)
# shared by the walks that meet there. NODE_SPLICES puts new nodes into mapped ways first.
NEW_NODE = 9 * 10 ** 14
NODE_SPLICES = [
    # (way, the node the new one follows, new node, x, z): Curran St sidewalk, opposite Peterson's brick walk
    (44116854, 560604345, NEW_NODE + 1, -884.75, -478.8),
]
AUTHORED_WAYS = [
    # Peterson: brick walk from Curran St through the east courtyard to the lobby link's east doors
    ({"highway": "footway", "surface": "paving_stones", "width": "4.2"},
     [(-884.75, -478.8, NEW_NODE + 1), (-936.0, -478.8, NEW_NODE + 2), (-945.6, -478.8)]),
    # ...and from the west doors across the west courtyard to the Northside Dr sidewalk
    ({"highway": "footway", "width": "3"}, [(-954.06, -478.8), (-997.8, -477.9, 6000960582)]),
    # the front porch under the lifted S-East bar: concrete paving, a walk through it from 8th St
    ({"highway": "pedestrian", "area": "yes", "surface": "concrete"},
     [(-943.6, -472.2), (-927.4, -472.2), (-927.4, -458.9), (-943.6, -458.9)]),
    ({"highway": "footway", "surface": "concrete", "width": "3"},
     [(-936.0, -478.8, NEW_NODE + 2), (-935.8, -466.0), (-935.5, -446.0, NEW_NODE + 3), (-935.3, -434.9)]),
    # red-brick paver plaza in front of the south lobby, under its louvre canopy
    ({"highway": "footway", "surface": "paving_stones", "width": "5"},
     [(-952.5, -446.0), (-949.2, -446.0, NEW_NODE + 4), (-935.5, -446.0, NEW_NODE + 3)]),
    ({"highway": "footway", "surface": "paving_stones", "width": "6"},
     [(-949.2, -448.3), (-949.2, -446.0, NEW_NODE + 4), (-949.2, -434.9)]),
]


def authored_elements():
    out = []
    for i, (tags, ring) in enumerate(AUTHORED):
        geom = [unproj(x, z) for x, z in ring + ring[:1]]
        out.append({"type": "way", "id": -(i + 1), "tags": tags, "geometry": geom, "nodes": list(range(len(geom)))})
    fresh = [NEW_NODE + 1000]
    for i, (tags, pts) in enumerate(AUTHORED_WAYS):
        closed = tags.get("area") == "yes"
        nodes = []
        for p in pts:
            if len(p) > 2:
                nodes.append(p[2])
            else:
                fresh[0] += 1
                nodes.append(fresh[0])
        geom = [unproj(p[0], p[1]) for p in pts]
        if closed:
            geom, nodes = geom + geom[:1], nodes + nodes[:1]
        out.append({"type": "way", "id": -(1000 + i), "tags": tags, "geometry": geom, "nodes": nodes})
    return out


def splice_nodes(els):
    """Insert NODE_SPLICES into their mapped ways (in place), so authored walks can join them."""
    ways = {e["id"]: e for e in els if e["type"] == "way"}
    for wid, after, node, x, z in NODE_SPLICES:
        w = ways.get(wid)
        if not w or after not in w["nodes"] or node in w["nodes"]:
            continue
        k = w["nodes"].index(after) + 1
        w["nodes"].insert(k, node)
        if "geometry" in w:
            w["geometry"].insert(k, unproj(x, z))


LEVEL_H = {"university": 4.2, "office": 3.9, "commercial": 3.9, "retail": 4.2, "hospital": 4.0,
           "hotel": 3.2, "apartments": 3.1, "residential": 3.1, "dormitory": 3.2, "parking": 3.0}


def building_height(t, name, area, oid):
    kind = t.get("building", t.get("building:part", "yes"))
    if name in HEIGHT_FORCED:
        return float(HEIGHT_FORCED[name])
    if name in HEIGHT_OVERRIDES and not t.get("height"):
        return float(HEIGHT_OVERRIDES[name])
    h = num(t.get("height"))
    if h and h > 1:
        return min(h, 320.0)
    lv = num(t.get("building:levels"))
    if lv and lv > 0:
        return lv * LEVEL_H.get(kind, 3.6) + (1.5 if lv > 2 else 0.8)
    r = hash01(oid)
    if kind in ("house", "detached", "semidetached_house", "static_caravan"):
        return 5.2 + r * 1.6
    if kind == "roof":
        return 4.5
    if kind in ("garage", "garages", "shed", "hut", "kiosk", "guardhouse", "service"):
        return 3.2
    if kind == "dormitory":
        return 13.0 + r * 2
    if kind == "apartments":
        return 14.0 + r * 4
    if kind in ("university", "school", "hospital"):
        return 14.0 + r * 4
    if kind == "parking":
        return 12.0
    if kind == "church":
        return 12.0
    if kind in ("retail", "commercial", "supermarket"):
        return 6.5 + r * 2
    if kind in ("grandstand",):
        return 18.0
    if area < 60:
        return 3.5
    if area < 250:
        return 6.5 + r * 2
    if area < 900:
        return 9.5 + r * 3
    return 12.0 + r * 5


def process_buildings(els, grid, aerial):
    outs, parts = [], []
    for e in els:
        t = e.get("tags", {})
        is_b = "building" in t and t["building"] not in ("no",)
        is_p = "building:part" in t and t["building:part"] != "no"
        if not (is_b or is_p):
            continue
        rings, holes = [], []
        if e["type"] == "way" and "geometry" in e:
            r = ring_from_geom(e["geometry"])
            if len(r) >= 3:
                rings = [r]
        elif e["type"] == "relation":
            rings = assemble_rings(e.get("members", []), "outer")
            holes = assemble_rings(e.get("members", []), "inner")
            if not rings:
                rings = assemble_rings(e.get("members", []), "")
        for ri, r in enumerate(rings):
            c = centroid(r)
            if not in_bounds(c[0], c[1], 30):
                continue
            a = abs(poly_area(r))
            if a < 6:
                continue
            if poly_area(r) > 0:  # make counter-clockwise in x/z as seen from +y looking down (-area)
                r = r[::-1]
            my_holes = [h if poly_area(h) < 0 else h[::-1] for h in holes if pip(centroid(h), r)]
            my_holes = [h[::-1] for h in my_holes]
            rec = {
                "id": e["id"] * 4 + (1 if e["type"] == "relation" else 0) + ri * 0,
                "ring": r, "holes": my_holes, "t": t, "area": a, "c": c,
                "part": is_p and not is_b,
                "name": t.get("name"),
            }
            (parts if rec["part"] else outs).append(rec)

    # outlines that are replaced by their parts
    for o in outs:
        o["kids"] = []
    for p in parts:
        best = None
        for o in outs:
            if abs(p["c"][0] - o["c"][0]) > 250 or abs(p["c"][1] - o["c"][1]) > 250:
                continue
            if pip(p["c"], o["ring"]):
                if best is None or o["area"] < best["area"]:
                    best = o
        p["parent"] = best
        if best is not None:
            best["kids"].append(p)

    result = []

    def emit(rec, parent=None, hidden=False):
        t = rec["t"]
        name = rec["name"] or (parent["name"] if parent else None)
        kind = t.get("building") or (parent["t"].get("building") if parent else None) or t.get("building:part") or "yes"
        if kind == "yes" and parent is not None:
            kind = parent["t"].get("building", "yes")
        h = building_height(t, rec["name"] or "", rec["area"], rec["id"])
        if parent is not None and not (t.get("height") or t.get("building:levels") or (rec["name"] in HEIGHT_OVERRIDES)):
            h = building_height(parent["t"], parent["name"] or "", parent["area"], parent["id"])
        mh = num(t.get("min_height"), 0.0) or 0.0
        if not mh and t.get("building:min_level"):
            mh = (num(t.get("building:min_level"), 0) or 0) * 3.6
        if kind == "roof" and mh == 0:
            mh = max(h - 0.6, 2.4)
        if kind == "bridge" and mh == 0:
            mh = max(h - 4.0, 4.5)
        if mh >= h:
            mh = max(0.0, h - 3.0)
        ring = rec["ring"]
        gs = [grid.at(x, z) for x, z in ring]
        b = {
            "id": rec["id"],
            "k": kind,
            "h": round(h, 1),
            "p": flat(ring),
            "g": [round(min(gs), 2), round(sum(gs) / len(gs), 2), round(max(gs), 2)],
        }
        if mh > 0:
            b["mh"] = round(mh, 1)
        if rec["holes"]:
            b["holes"] = [flat(hh) for hh in rec["holes"]]
        if name:
            b["n"] = name
        if hidden:
            b["hid"] = 1
        rs = t.get("roof:shape")
        if rs and rs != "flat":
            b["rs"] = rs
            rh = num(t.get("roof:height"))
            if rh:
                b["rh"] = round(rh, 1)
        col = t.get("building:colour") or t.get("building:color")
        if col:
            b["c"] = col
        # roof colour: sampled from the aerial imagery when available, else the OSM tag
        rcol = aerial.get(str(rec["id"])) or t.get("roof:colour") or t.get("roof:color")
        if rcol:
            b["rc"] = rcol
        wm = wall_material(t, name) or (wall_material(parent["t"], parent["name"]) if parent else None)
        if wm:
            b["wm"] = wm
        lv = num(t.get("building:levels"))
        if lv:
            b["lv"] = int(lv)
        result.append(b)

    for o in outs:
        if o["kids"]:
            # parts replace the outline when they cover most of it
            cover = sum(k["area"] for k in o["kids"] if (num(k["t"].get("min_height"), 0) or 0) < 1)
            if cover > 0.6 * o["area"]:
                emit(o, hidden=True)
                for k in o["kids"]:
                    emit(k, parent=o)
                continue
            emit(o)
            for k in o["kids"]:
                emit(k, parent=o)
        else:
            emit(o)
    for p in parts:
        if p["parent"] is None:
            emit(p)
    return result


# ----------------------------------------------------------------------------
# ways: roads and paths
# ----------------------------------------------------------------------------
ROAD_KINDS = {
    "motorway": (4, 3.7), "motorway_link": (1, 4.6), "trunk": (4, 3.4), "trunk_link": (1, 4.4),
    "primary": (4, 3.3), "primary_link": (1, 4.4), "secondary": (4, 3.3), "secondary_link": (1, 4.2),
    "tertiary": (2, 3.6), "tertiary_link": (1, 4.2), "residential": (2, 3.3), "unclassified": (2, 3.3),
    "living_street": (2, 3.0), "service": (1, 4.4), "pedestrian": (1, 6.0), "busway": (1, 4.0),
}
MAJOR = ("motorway", "motorway_link", "trunk", "trunk_link", "primary")
PATH_KINDS = {"footway": 2.4, "path": 1.8, "cycleway": 2.8, "steps": 2.4, "track": 2.6, "bridleway": 2}


def is_underground(t, kind):
    if kind in MAJOR:
        return False
    if t.get("tunnel") not in (None, "no") and t.get("tunnel") != "building_passage":
        return True
    if t.get("covered") == "yes" and t.get("tunnel") != "building_passage" and kind not in ("footway", "path", "cycleway", "steps", "pedestrian"):
        return True
    if t.get("indoor") in ("yes", "corridor") or t.get("level") not in (None, "0"):
        return True
    try:
        if int(t.get("layer", "0")) < 0:
            return True
    except ValueError:
        pass
    return False


def clip_runs(pts, ids):
    """Split a polyline into runs inside the world bounds (cut at the edge)."""
    runs, cur, cur_ids = [], [], []

    def cut(a, b):
        # point on segment a->b at the bounds edge (binary search)
        lo, hi = 0.0, 1.0
        ina = in_bounds(*a)
        for _ in range(18):
            m = (lo + hi) / 2
            p = (a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)
            if in_bounds(*p) == ina:
                lo = m
            else:
                hi = m
        m = lo if ina else hi
        return (a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)

    for i, p in enumerate(pts):
        inside = in_bounds(*p)
        if i > 0:
            prev = pts[i - 1]
            pin = in_bounds(*prev)
            if pin and not inside:
                cur.append(cut(prev, p)); cur_ids.append(-1)
                runs.append((cur, cur_ids)); cur, cur_ids = [], []
            elif not pin and inside:
                cur = [cut(prev, p)]; cur_ids = [-1]
        if inside:
            cur.append(p); cur_ids.append(ids[i])
    if len(cur) >= 2:
        runs.append((cur, cur_ids))
    return [r for r in runs if len(r[0]) >= 2]


def seg_dist(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    t = 0.0 if l2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
    cx, cz = ax + dx * t, az + dz * t
    return math.hypot(px - cx, pz - cz), t


def densify(pts, ids, step):
    op, oi = [pts[0]], [ids[0]]
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        n = int(d // step)
        for k in range(1, n + 1):
            f = k / (n + 1)
            op.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)); oi.append(-1)
        op.append(b); oi.append(ids[i])
    return op, oi


def process_ways(els, grid):
    node_index = {}

    def nid(osm_id):
        if osm_id < 0:
            return -1
        if osm_id not in node_index:
            node_index[osm_id] = len(node_index)
        return node_index[osm_id]

    synth = [0]

    def new_node():
        synth[0] += 1
        return nid(10 ** 15 + synth[0])

    raw_roads, raw_paths, areas = [], [], []
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "way" or "highway" not in t or "geometry" not in e:
            continue
        kind = t["highway"]
        if kind in ("proposed", "construction", "platform", "bus_stop", "elevator", "corridor", "razed", "abandoned"):
            continue
        pts = [proj(g["lat"], g["lon"]) for g in e["geometry"]]
        ids = list(e["nodes"])
        if t.get("area") == "yes" or (kind == "pedestrian" and len(pts) > 3 and ids[0] == ids[-1]):
            ring = ring_from_geom(e["geometry"])
            if len(ring) >= 3 and in_bounds(*centroid(ring), 20):
                areas.append({"k": "plaza", "p": flat(ring), **({"n": t["name"]} if "name" in t else {})})
            continue
        if is_underground(t, kind):
            continue
        if kind in ROAD_KINDS:
            lanes_default, lane_w = ROAD_KINDS[kind]
            oneway = t.get("oneway") in ("yes", "1", "true") or kind in ("motorway", "motorway_link") or t.get("junction") == "roundabout"
            rev = t.get("oneway") == "-1"
            lanes = num(t.get("lanes"))
            if not lanes:
                lanes = lanes_default if not (oneway and lanes_default > 2) else max(2, lanes_default // 2)
            lanes = int(max(1, min(lanes, 9)))
            width = num(t.get("width")) or lanes * lane_w
            sub = t.get("service", "")
            if kind == "service":
                width = {"parking_aisle": 5.6, "driveway": 3.4, "alley": 4.0, "drive-through": 3.2}.get(sub, 4.8)
                lanes = 1
            if kind in ("residential", "unclassified", "living_street") and "lanes" not in t:
                width = 6.4
            if kind == "pedestrian":
                width = 5.5
            if rev:
                pts, ids = pts[::-1], ids[::-1]
                oneway = True
            for rp, ri in clip_runs(pts, ids):
                raw_roads.append({
                    "k": kind, "sub": sub, "n": t.get("name"), "w": round(width, 1), "l": lanes, "o": 1 if oneway else 0,
                    "bridge": t.get("bridge") not in (None, "no"), "pts": rp, "ids": ri, "id": e["id"],
                    "ms": num(t.get("maxspeed")),
                })
        elif kind in PATH_KINDS:
            width = PATH_KINDS[kind]
            sub = t.get("footway", "")
            if sub == "sidewalk":
                width = 2.0
            if sub == "crossing":
                width = 3.0
            if t.get("width"):
                width = max(1.2, min(num(t.get("width"), width), 6.0))
            for rp, ri in clip_runs(pts, ids):
                raw_paths.append({
                    "k": kind, "sub": sub, "n": t.get("name"), "w": round(width, 1),
                    "bridge": t.get("bridge") not in (None, "no"), "pts": rp, "ids": ri, "id": e["id"],
                    "bp": t.get("tunnel") == "building_passage" or t.get("covered") == "yes",
                    "cm": t.get("crossing:markings") or t.get("crossing") or "",
                })

    # ---- bridges over the freeway trench -----------------------------------
    mw = [r for r in raw_roads if r["k"] in ("motorway", "motorway_link") and not r["bridge"]]
    mw_segs = []
    for r in mw:
        for i in range(1, len(r["pts"])):
            a, b = r["pts"][i - 1], r["pts"][i]
            mw_segs.append((a[0], a[1], b[0], b[1], r["w"] / 2))

    def near_motorway(x, z, margin):
        best = None
        for ax, az, bx, bz, hw in mw_segs:
            if abs(x - ax) > 220 and abs(x - bx) > 220:
                continue
            if abs(z - az) > 220 and abs(z - bz) > 220:
                continue
            d, _ = seg_dist(x, z, ax, az, bx, bz)
            if d <= hw + margin:
                return True
        return False

    def crosses_motorway(a, b):
        for ax, az, bx, bz, hw in mw_segs:
            d1 = (bx - ax) * (a[1] - az) - (bz - az) * (a[0] - ax)
            d2 = (bx - ax) * (b[1] - az) - (bz - az) * (b[0] - ax)
            d3 = (b[0] - a[0]) * (az - a[1]) - (b[1] - a[1]) * (ax - a[0])
            d4 = (b[0] - a[0]) * (bz - a[1]) - (b[1] - a[1]) * (bx - a[0])
            if (d1 > 0) != (d2 > 0) and (d3 > 0) != (d4 > 0):
                return True
        return False

    def split_bridges(w, is_road):
        """Return list of pieces: (pts, ids, bridge_flag)."""
        if w["bridge"]:
            return [(w["pts"], w["ids"], True)]
        if w["k"] in ("motorway", "motorway_link"):
            return [(w["pts"], w["ids"], False)]
        pts, ids = w["pts"], w["ids"]
        if not any(crosses_motorway(pts[i - 1], pts[i]) for i in range(1, len(pts))):
            return [(pts, ids, False)]
        dp, di = densify(pts, ids, 4.0)
        over = [near_motorway(x, z, 13.0) for x, z in dp]
        # only keep 'over' runs that actually contain a crossing
        pieces = []
        i = 0
        n = len(dp)
        runs = []
        while i < n:
            j = i
            while j + 1 < n and over[j + 1] == over[i]:
                j += 1
            runs.append((i, j, over[i]))
            i = j + 1
        for (a, b, ov) in runs:
            if ov:
                lo, hi = max(a - 1, 0), min(b + 1, n - 1)
                if not any(crosses_motorway(dp[k], dp[k + 1]) for k in range(lo, hi)):
                    ov = False
            pieces.append([a, b, ov])
        # merge adjacent same-flag
        merged = []
        for pc in pieces:
            if merged and merged[-1][2] == pc[2]:
                merged[-1][1] = pc[1]
            else:
                merged.append(pc)
        out = []
        for a, b, ov in merged:
            lo = max(a - 1, 0) if ov else a
            hi = min(b + 1, n - 1) if ov else b
            if not ov:
                lo, hi = a, b
            sp, si = dp[lo:hi + 1], di[lo:hi + 1]
            if len(sp) >= 2:
                out.append((sp, si, ov))
            elif out:
                pass
        # give shared split points a synthetic node id; undo densify on non-bridge pieces
        final = []
        for sp, si, ov in out:
            si = list(si)
            if not ov:
                keep = [k for k in range(len(sp)) if si[k] != -1 or k in (0, len(sp) - 1)]
                sp = [sp[k] for k in keep]
                si = [si[k] for k in keep]
            final.append((sp, si, ov))
        # stitch endpoints so consecutive pieces share a node
        for k in range(1, len(final)):
            a_sp, a_si, a_ov = final[k - 1]
            b_sp, b_si, b_ov = final[k]
            if a_sp[-1] != b_sp[0]:
                # bridge pieces were extended by one sample; trim the neighbour to meet them
                if a_ov:
                    b_sp[0] = a_sp[-1]
                else:
                    a_sp[-1] = b_sp[0]
            node = new_node()
            a_si[-1] = ("s", node)
            b_si[0] = ("s", node)
        return final

    roads, paths = [], []

    def finish(w, sp, si, br, is_road):
        ni = []
        for v in si:
            if isinstance(v, tuple):
                ni.append(v[1])
            else:
                ni.append(nid(v) if v >= 0 else -1)
        rec = {"k": w["k"], "w": w["w"], "p": flat(sp), "ni": ni, "_pts": sp, "_br": br, "id": w["id"]}
        if w.get("n"):
            rec["n"] = w["n"]
        if w.get("sub"):
            rec["s"] = w["sub"]
        if is_road:
            rec["l"] = w["l"]
            rec["o"] = w["o"]
            if w.get("ms"):
                rec["ms"] = w["ms"]
        else:
            if w.get("bp"):
                rec["bp"] = 1
            if w.get("cm"):
                rec["cm"] = w["cm"]
        return rec

    for w in raw_roads:
        for sp, si, br in split_bridges(w, True):
            roads.append(finish(w, sp, si, br, True))
    for w in raw_paths:
        for sp, si, br in split_bridges(w, False):
            paths.append(finish(w, sp, si, br, False))
    return roads, paths, areas, node_index


def grade_terrain(h, roads):
    """Flatten the terrain across each (non-bridge) road so the road ribbon sits on it."""
    grid = Grid(h)
    sum_w = np.zeros_like(h)
    sum_wh = np.zeros_like(h)
    max_w = np.zeros_like(h)
    for r in roads:
        if r["_br"]:
            continue
        pts = r["_pts"]
        # sample the centreline
        samples = []
        for i in range(1, len(pts)):
            a, b = pts[i - 1], pts[i]
            d = math.hypot(b[0] - a[0], b[1] - a[1])
            n = max(1, int(d / 2.0))
            for k in range(n + (1 if i == len(pts) - 1 else 0)):
                f = k / n
                samples.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
        if len(samples) < 2:
            continue
        prof = np.array([grid.at(x, z) for x, z in samples])
        # smooth the longitudinal profile (~24 m window), keep the ends fixed-ish
        win = 6
        if len(prof) > 3:
            pad = np.pad(prof, (win, win), mode="edge")
            ker = np.ones(2 * win + 1) / (2 * win + 1)
            prof = np.convolve(pad, ker, mode="valid")
        hw = r["w"] / 2
        core = hw + 3.0
        R = hw + 11.0
        cells = int(math.ceil(R / CELL)) + 1
        for (x, z), ph in zip(samples, prof):
            ix = int(round((x - GX0) / CELL))
            iz = int(round((z - GZ0) / CELL))
            x0, x1 = max(ix - cells, 0), min(ix + cells + 1, GNX)
            z0, z1 = max(iz - cells, 0), min(iz + cells + 1, GNZ)
            if x0 >= x1 or z0 >= z1:
                continue
            gx = GX0 + np.arange(x0, x1) * CELL
            gz = GZ0 + np.arange(z0, z1) * CELL
            dx = gx[None, :] - x
            dz = gz[:, None] - z
            d = np.sqrt(dx * dx + dz * dz)
            inf = np.clip((R - d) / (R - core), 0.0, 1.0)
            inf = inf * inf * (3 - 2 * inf)
            w = np.where(d < R, 1.0 / (1.0 + (d / 3.0) ** 4), 0.0) * (inf > 0)
            sum_w[z0:z1, x0:x1] += w
            sum_wh[z0:z1, x0:x1] += w * ph
            np.maximum(max_w[z0:z1, x0:x1], inf, out=max_w[z0:z1, x0:x1])
    target = np.where(sum_w > 0, sum_wh / np.maximum(sum_w, 1e-9), h)
    return h * (1 - max_w) + target * max_w


def bridge_heights(ways, grid, roads=None):
    """Attach deck end heights to bridge pieces (linear in between)."""
    for w in ways:
        if not w["_br"]:
            continue
        pts = w["_pts"]
        y0 = grid.at(*pts[0])
        y1 = grid.at(*pts[-1])
        w["by"] = [round(y0, 2), round(y1, 2)]


# ----------------------------------------------------------------------------
# areas & points
# ----------------------------------------------------------------------------
def classify_area(t):
    lu, le, na, am = t.get("landuse"), t.get("leisure"), t.get("natural"), t.get("amenity")
    if na == "water" or le == "swimming_pool" or am == "fountain":
        return "water"
    if na in ("wood",):
        return "wood"
    if na in ("scrub", "shrubbery") or lu in ("flowerbed", "greenery"):
        return "shrub"
    if na == "sand":
        return "sand"
    if le == "pitch":
        return "pitch"
    if le == "track":
        return "track"
    if le in ("park", "garden", "dog_park", "Private Greenspace") or lu in ("grass", "recreation_ground", "cemetery", "village_green", "meadow", "greenfield") or na in ("grassland", "wetland"):
        return "grass"
    if le in ("playground",):
        return "playground"
    if le in ("Private Urban Plaza",) or t.get("man_made") == "courtyard":
        return "plaza"
    if am == "parking" and t.get("parking") not in ("multi-storey", "underground", "rooftop") and "building" not in t:
        return "parking"
    if lu in ("construction", "brownfield"):
        return "dirt"
    if le == "stadium":
        return "stadium"
    if am == "bicycle_parking":
        return "bikepark"
    return None


def process_areas(els, extra):
    areas = list(extra)
    for e in els:
        t = e.get("tags", {})
        if "building" in t or "highway" in t:
            continue
        k = classify_area(t)
        if not k:
            continue
        rings = []
        if e["type"] == "way" and "geometry" in e:
            if e["nodes"][0] != e["nodes"][-1]:
                continue
            rings = [ring_from_geom(e["geometry"])]
        elif e["type"] == "relation":
            rings = assemble_rings(e.get("members", []), "outer")
        for r in rings:
            if len(r) < 3:
                continue
            c = centroid(r)
            if not in_bounds(c[0], c[1], 150):
                continue
            a = {"k": k, "p": flat(r)}
            if "name" in t:
                a["n"] = t["name"]
            if k == "pitch" and "sport" in t:
                a["sp"] = t["sport"]
            if "surface" in t:
                a["sf"] = t["surface"]
            areas.append(a)
    order = {"dirt": 0, "grass": 1, "stadium": 1, "parking": 2, "plaza": 3, "wood": 4, "shrub": 5, "sand": 5,
             "playground": 5, "track": 6, "pitch": 7, "water": 8, "bikepark": 9}
    areas.sort(key=lambda a: order.get(a["k"], 5))
    return areas


POINT_AMENITIES = {"bench", "fountain", "waste_basket", "bicycle_parking", "bicycle_rental", "bicycle_repair_station",
                   "post_box", "atm", "vending_machine", "drinking_water", "clock"}
FOOD = {"cafe", "fast_food", "restaurant", "bar", "pub", "food_court", "ice_cream"}


def process_points(els, node_index, buildings, areas):
    trees, signals, crossings, stops, bus, props, pois = [], [], [], [], [], [], []
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "node":
            continue
        x, z = proj(e["lat"], e["lon"])
        if not in_bounds(x, z):
            continue
        ni = node_index.get(e["id"], -1)
        hw = t.get("highway", "")
        if t.get("natural") == "tree":
            trees += [q(x), q(z)]
        elif hw.startswith("traffic_signals"):
            signals.append({"x": q(x), "z": q(z), "ni": ni})
        elif hw == "crossing":
            c = {"x": q(x), "z": q(z), "ni": ni}
            cr = t.get("crossing", "")
            mk = t.get("crossing:markings", "")
            if cr == "traffic_signals":
                c["sig"] = 1
            if mk not in ("", "no") or cr in ("marked", "zebra", "traffic_signals"):
                c["mk"] = 1
            crossings.append(c)
        elif hw == "stop":
            stops.append({"x": q(x), "z": q(z), "ni": ni})
        elif hw == "bus_stop":
            bus.append({"x": q(x), "z": q(z), "n": t.get("name", "")})
        am = t.get("amenity")
        if am in POINT_AMENITIES:
            props.append({"k": am, "x": q(x), "z": q(z)})
        if t.get("man_made") in ("flagpole", "mast", "tower", "chimney", "surveillance", "water_tap", "manhole"):
            props.append({"k": t["man_made"], "x": q(x), "z": q(z)})
        name = t.get("name")
        if name:
            k = None
            if am in FOOD or t.get("shop") in ("bakery", "confectionery", "ice_cream", "convenience", "supermarket"):
                k = "food"
            elif t.get("tourism") == "artwork":
                k = "art"
            elif t.get("historic") in ("monument", "memorial"):
                k = "monument"
            elif t.get("tourism") in ("museum", "hotel", "information"):
                k = t["tourism"]
            elif t.get("railway") == "station":
                k = "station"
            elif am in ("theatre", "library", "police", "bank", "post_office", "pharmacy", "place_of_worship", "bicycle_rental"):
                k = am
            if k:
                p = {"n": name, "k": k, "x": q(x), "z": q(z)}
                if am:
                    p["a"] = am
                if t.get("cuisine"):
                    p["cu"] = t["cuisine"].split(";")[0]
                pois.append(p)
    # named ways that are artworks / monuments etc. (non-buildings)
    for e in els:
        t = e.get("tags", {})
        if e["type"] == "node" or "name" not in t or "building" in t or "highway" in t:
            continue
        k = None
        if t.get("tourism") == "artwork":
            k = "art"
        elif t.get("historic") in ("monument", "memorial"):
            k = "monument"
        elif t.get("amenity") == "fountain":
            k = "fountain"
        if k and "bounds" in e:
            b = e["bounds"]
            x, z = proj((b["minlat"] + b["maxlat"]) / 2, (b["minlon"] + b["maxlon"]) / 2)
            if in_bounds(x, z):
                pois.append({"n": t["name"], "k": k, "x": q(x), "z": q(z)})
    return trees, signals, crossings, stops, bus, props, pois


# ----------------------------------------------------------------------------
# storefronts: named shops / restaurants / cafes, each placed on the nearest facade
# ----------------------------------------------------------------------------
SHOP_AMENITY = {
    "restaurant": "food", "fast_food": "food", "food_court": "food", "cafe": "cafe", "ice_cream": "cafe",
    "bar": "bar", "pub": "bar", "biergarten": "bar", "nightclub": "bar", "bank": "service", "pharmacy": "service",
    "post_office": "service", "dentist": "service", "doctors": "service", "clinic": "service", "veterinary": "service",
    "car_rental": "service", "fuel": "fuel",
}
SHOP_CAFE = {"bakery", "pastry", "coffee", "tea", "confectionery", "ice_cream"}
SHOP_SERVICE = {"beauty", "hairdresser", "massage", "laundry", "dry_cleaning", "optician", "piercing", "tattoo", "mobile_phone"}
SHOP_SKIP = {"erotic", "vacant", "no"}
# named buildings that are themselves the shop (no separate OSM node)
SHOP_BUILDINGS = {"Barnes & Noble Bookstore @ Georgia Tech": ("Barnes & Noble", "shop")}
FACADE_MAX = 22.0  # m: farther from any wall -> free-standing post sign


def shop_kind(t):
    am = t.get("amenity")
    if am in SHOP_AMENITY:
        return SHOP_AMENITY[am]
    sh = t.get("shop")
    if not sh or sh in SHOP_SKIP:
        return None
    if sh in SHOP_CAFE:
        return "cafe"
    if sh in SHOP_SERVICE:
        return "service"
    return "shop"


def process_shops(els, buildings, grid):
    walls = []  # (minx, minz, maxx, maxz, ring, height above ground)
    for b in buildings:
        if b.get("hid") or b.get("mh") or b["k"] in ("roof", "carport", "bridge") or b["h"] < 3.4:
            continue
        p = b["p"]
        ring = [(p[i] / 10, p[i + 1] / 10) for i in range(0, len(p), 2)]
        xs, zs = [q[0] for q in ring], [q[1] for q in ring]
        walls.append((min(xs), min(zs), max(xs), max(zs), ring, b["h"]))

    def nearest_wall(x, z):
        best = None
        for x0, z0, x1, z1, ring, h in walls:
            if x < x0 - FACADE_MAX or x > x1 + FACADE_MAX or z < z0 - FACADE_MAX or z > z1 + FACADE_MAX:
                continue
            for i in range(len(ring)):
                ax, az = ring[i - 1]
                bx, bz = ring[i]
                d, t = seg_dist(x, z, ax, az, bx, bz)
                L = math.hypot(bx - ax, bz - az)
                if L < 3.0:
                    continue
                if best is None or d < best[0]:
                    best = (d, ax, az, bx, bz, t, ring, h)
        return best

    raw = []
    for e in els:
        t = e.get("tags", {})
        name = t.get("name")
        if not name:
            continue
        if e["type"] == "node":
            k = shop_kind(t)
            x, z = proj(e["lat"], e["lon"])
        elif e["type"] == "way" and name in SHOP_BUILDINGS and "geometry" in e:
            name, k = SHOP_BUILDINGS[name]
            x, z = centroid(ring_from_geom(e["geometry"]))
        elif e["type"] == "way" and "building" not in t and "geometry" in e and t.get("amenity") in ("restaurant", "fast_food", "cafe", "bar"):
            k = shop_kind(t)
            x, z = centroid(ring_from_geom(e["geometry"]))
        else:
            continue
        if not k or not in_bounds(x, z):
            continue
        if any(r["n"] == name and math.hypot(r["_x"] - x, r["_z"] - z) < 15 for r in raw):
            continue
        rec = {"n": name, "k": k, "_x": x, "_z": z}
        cu = t.get("cuisine")
        if cu:
            rec["cu"] = cu.split(";")[0].replace("_", " ")
        raw.append(rec)

    placed = []  # (x, z, tangent x, tangent z) of wall signs already placed
    out = []
    for r in raw:
        x, z = r["_x"], r["_z"]
        w = nearest_wall(x, z)
        if w is None or w[0] > FACADE_MAX:
            # free-standing post with a double-sided sign
            out.append({"n": r["n"], "k": r["k"], "x": q(x), "z": q(z), "h": 0, "f": 1, **({"cu": r["cu"]} if "cu" in r else {})})
            continue
        d, ax, az, bx, bz, t, ring, h = w
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        nx, nz = tz, -tx
        mx, mz = ax + (bx - ax) * 0.5, az + (bz - az) * 0.5
        if pip((mx + nx * 0.3, mz + nz * 0.3), ring):
            nx, nz = -nx, -nz
        # slide along the wall away from signs already on it, staying inside the wall's ends
        s = t * L
        margin = min(3.0, L / 2)
        for _ in range(6):
            fx, fz = ax + tx * s, az + tz * s
            clash = [p for p in placed if math.hypot(p[0] - fx, p[1] - fz) < 6.0 and abs(p[2] * tx + p[3] * tz) > 0.9]
            if not clash:
                break
            s = s + 6.5 if s + 6.5 < L - margin else s - 13.0
        s = min(max(s, margin), L - margin)
        fx, fz = ax + tx * s, az + tz * s
        placed.append((fx, fz, tx, tz))
        # "ww": free wall on each side of the sign centre, so the client can shrink a long sign to fit
        rec = {"n": r["n"], "k": r["k"], "x": q(fx + nx * 0.12), "z": q(fz + nz * 0.12),
               "h": round(math.atan2(nx, nz), 3), "wh": round(h, 1), "ww": round(min(s, L - s), 1)}
        if "cu" in r:
            rec["cu"] = r["cu"]
        out.append(rec)
    return out


def process_lines(els):
    """Barriers and railways (visual only)."""
    out = []
    for e in els:
        t = e.get("tags", {})
        if e["type"] != "way" or "geometry" not in e:
            continue
        k = None
        if t.get("barrier") in ("wall", "retaining_wall", "hedge", "fence"):
            k = {"retaining_wall": "wall"}.get(t["barrier"], t["barrier"])
        elif t.get("railway") == "rail" and t.get("tunnel") in (None, "no"):
            k = "rail"
        if not k:
            continue
        pts = [proj(g["lat"], g["lon"]) for g in e["geometry"]]
        for rp, _ in clip_runs(pts, [0] * len(pts)):
            rec = {"k": k, "p": flat(rp)}
            hh = num(t.get("height"))
            if hh:
                rec["h"] = round(hh, 1)
            if t.get("bridge") not in (None, "no"):
                rec["br"] = 1
            out.append(rec)
    return out


# ----------------------------------------------------------------------------
def main():
    os.makedirs(OUT, exist_ok=True)
    with gzip.open(os.path.join(RAW, "campus_osm.json.gz"), "rt", encoding="utf-8") as f:
        els = json.load(f)["elements"]
    els = [e for e in els if not (e["type"] == "way" and e["id"] in COMPLETED_SITES)] + authored_elements()
    splice_nodes(els)
    name_from_areas(els)
    print("elements", len(els))
    aerial_path = os.path.join(RAW, "aerial_colours.json")
    aerial = {}
    if os.path.exists(aerial_path):
        with open(aerial_path, encoding="utf-8") as f:
            aerial = json.load(f)

    h = build_height_grid()
    roads, paths, plaza_areas, node_index = process_ways(els, Grid(h))
    print("roads", len(roads), "paths", len(paths), "bridges", sum(1 for r in roads if r["_br"]), "+", sum(1 for p in paths if p["_br"]))
    h = grade_terrain(h, roads)
    h = grade_terrain(h, roads)  # second pass tightens intersections
    base = math.floor(float(h.min()))
    h = h - base
    grid = Grid(h)
    bridge_heights(roads, grid)
    bridge_heights(paths, grid)

    buildings = process_buildings(els, grid, aerial)
    areas = process_areas(els, plaza_areas)
    trees, signals, crossings, stops, bus, props, pois = process_points(els, node_index, buildings, areas)
    lines = process_lines(els)
    shops = process_shops(els, buildings, grid)

    def strip(w):
        return {k: v for k, v in w.items() if not k.startswith("_") and k != "id"}

    data = {
        "meta": {
            "lat0": LAT0, "lon0": LON0, "mx": MX, "mz": MZ, "baseElevation": base,
            "bounds": [MINX, MINZ, MAXX, MAXZ],
            "grid": {"x0": GX0, "z0": GZ0, "nx": GNX, "nz": GNZ, "cell": CELL, "scale": 0.01},
            "source": "© OpenStreetMap contributors (ODbL); elevation: Mapzen/AWS Terrain Tiles (USGS 3DEP)",
        },
        "buildings": buildings,
        "roads": [dict(strip(r), **({"br": 1} if r["_br"] else {})) for r in roads],
        "paths": [dict(strip(p), **({"br": 1} if p["_br"] else {})) for p in paths],
        "areas": areas,
        "lines": lines,
        "trees": trees,
        "signals": signals,
        "crossings": crossings,
        "stops": stops,
        "busStops": bus,
        "props": props,
        "pois": pois,
        "shops": shops,
    }
    with open(os.path.join(OUT, "campus.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    hi = np.clip(np.round(h * 100), -32768, 32767).astype("<i2")
    hi.tofile(os.path.join(OUT, "terrain.bin"))
    print("buildings", len(buildings), "areas", len(areas), "trees", len(trees) // 2, "signals", len(signals),
          "crossings", len(crossings), "pois", len(pois), "lines", len(lines), "shops", len(shops))
    print("grid", GNX, GNZ, "height range", float(h.min()), float(h.max()), "base", base)
    print("campus.json", os.path.getsize(os.path.join(OUT, "campus.json")) // 1024, "KB")

    if "--debug-png" in sys.argv:
        debug_png(sys.argv[sys.argv.index("--debug-png") + 1], data, h)


def debug_png(path, data, h):
    from PIL import ImageDraw
    S = 2.0  # px per metre
    W, H = int((MAXX - MINX) * S), int((MAXZ - MINZ) * S)
    # hillshade background
    hh = h[::1, ::1]
    gy, gx = np.gradient(hh, CELL)
    shade = np.clip(0.75 - gx * 1.6 + gz_safe(gy) * 1.6, 0.3, 1.0)
    im = Image.fromarray((shade * 200).astype(np.uint8)).resize((int((GNX - 1) * CELL * S), int((GNZ - 1) * CELL * S)))
    im = im.crop((int((MINX - GX0) * S), int((MINZ - GZ0) * S), int((MINX - GX0) * S) + W, int((MINZ - GZ0) * S) + H)).convert("RGB")
    d = ImageDraw.Draw(im, "RGBA")

    def P(p):
        return [((p[i] / 10 - MINX) * S, (p[i + 1] / 10 - MINZ) * S) for i in range(0, len(p), 2)]

    col = {"grass": (120, 190, 110, 200), "wood": (60, 140, 70, 220), "parking": (150, 150, 160, 220), "plaza": (220, 210, 190, 220),
           "water": (80, 150, 230, 255), "pitch": (70, 200, 90, 255), "track": (200, 110, 80, 255), "dirt": (170, 140, 100, 200),
           "shrub": (90, 160, 90, 220), "sand": (230, 220, 160, 255)}
    for a in data["areas"]:
        if len(a["p"]) >= 6:
            d.polygon(P(a["p"]), fill=col.get(a["k"], (200, 200, 200, 120)))
    for r in data["roads"]:
        c = (255, 80, 80, 255) if r.get("br") else (60, 60, 70, 255)
        d.line(P(r["p"]), fill=c, width=max(1, int(r["w"] * S)))
    for p in data["paths"]:
        c = (255, 0, 255, 255) if p.get("br") else (240, 230, 200, 255)
        d.line(P(p["p"]), fill=c, width=max(1, int(p["w"] * S * 0.6)))
    for b in data["buildings"]:
        if b.get("hid"):
            continue
        v = min(255, 90 + int(b["h"] * 2))
        d.polygon(P(b["p"]), fill=(v, 120, 90, 255) if not b.get("mh") else (90, 120, v, 200), outline=(30, 30, 30, 255))
    for i in range(0, len(data["trees"]), 2):
        x, z = (data["trees"][i] / 10 - MINX) * S, (data["trees"][i + 1] / 10 - MINZ) * S
        d.ellipse((x - 3, z - 3, x + 3, z + 3), fill=(20, 110, 40, 255))
    for s in data["signals"]:
        x, z = (s["x"] / 10 - MINX) * S, (s["z"] / 10 - MINZ) * S
        d.ellipse((x - 5, z - 5, x + 5, z + 5), fill=(255, 220, 0, 255), outline=(0, 0, 0, 255))
    im.save(path)
    print("debug png", path, im.size)


def gz_safe(a):
    return a


if __name__ == "__main__":
    main()
