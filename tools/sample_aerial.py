#!/usr/bin/env python3
"""
Sample real roof colours from USGS orthoimagery (public domain NAIP, via The National Map).

  python3 tools/sample_aerial.py --cache <dir>     (downloads ~16 image blocks into <dir> once)

Reads the building footprints from public/data/campus.json and writes
data/raw/aerial_colours.json  {"<building id>": "#rrggbb", ...}, which tools/build_campus.py bakes
into campus.json as the roof colour. Re-run build_campus.py afterwards.

Per building: robust per-channel median of the pixels inside the footprint shrunk by a margin,
ignoring shadow (very dark) and tree-canopy (green) pixels. Towers are skipped: the imagery is
only ground-orthorectified, so a tall roof is displaced from its footprint.
The imagery is never committed; only the small colour table is.
"""
import json
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S, W, N, E = 33.7675, -84.4100, 33.7840, -84.3830
LAT0, LON0 = 33.7757, -84.3965
MX = 111320.0 * math.cos(math.radians(LAT0))
MZ = 110574.0
NB, PX, PZ = 4, 1400, 856  # blocks per axis; px per block (square-degree pixels, ~0.45 x 0.53 m)
URL = ("https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?"
       "bbox={w},{s},{e},{n}&bboxSR=4326&imageSR=4326&size={px},{pz}&format=jpg&f=image")
MAX_H = 45.0  # skip taller buildings (roof lean)


def load_mosaic(cache):
    os.makedirs(cache, exist_ok=True)
    out = Image.new("RGB", (NB * PX, NB * PZ))
    for i in range(NB):
        for j in range(NB):
            w, e = W + (E - W) * i / NB, W + (E - W) * (i + 1) / NB
            n, s = N - (N - S) * j / NB, N - (N - S) * (j + 1) / NB
            f = os.path.join(cache, f"b_{i}_{j}.jpg")
            if not os.path.exists(f):
                subprocess.run(["curl", "-s", "-o", f, URL.format(w=w, s=s, e=e, n=n, px=PX, pz=PZ)], check=True)
            out.paste(Image.open(f).convert("RGB"), (i * PX, j * PZ))
    return np.asarray(out).astype(np.float32)


def to_px(x, z):
    lon = LON0 + x / MX
    lat = LAT0 - z / MZ
    return (lon - W) / (E - W) * NB * PX, (N - lat) / (N - S) * NB * PZ


def inside(px, pz, ring):
    """Vectorised even-odd point-in-polygon for arrays of points."""
    res = np.zeros(px.shape, dtype=bool)
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i - 1]
        x2, z2 = ring[i]
        c = ((z1 > pz) != (z2 > pz)) & (px < (x2 - x1) * (pz - z1) / ((z2 - z1) or 1e-12) + x1)
        res ^= c
    return res


def edge_dist(px, pz, ring):
    d = np.full(px.shape, np.inf, dtype=np.float32)
    n = len(ring)
    for i in range(n):
        ax, az = ring[i - 1]
        bx, bz = ring[i]
        ex, ez = bx - ax, bz - az
        l2 = ex * ex + ez * ez or 1e-12
        t = np.clip(((px - ax) * ex + (pz - az) * ez) / l2, 0, 1)
        d = np.minimum(d, np.hypot(px - (ax + ex * t), pz - (az + ez * t)))
    return d


def white_balance(img):
    """Per-channel linear map that makes the mid/bright non-vegetation pixels (mostly pavement and
    roofs, i.e. near-neutral on average) neutral: removes the imagery's cyan haze."""
    a = img[::4, ::4].reshape(-1, 3)
    r, g, b = a.T
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    veg = (g > r * 1.04) & (g > b * 1.06) & (g - b > 10)
    means, targets = [], []
    for lo, hi in ((100, 150), (150, 200), (200, 256)):
        m = (luma >= lo) & (luma < hi) & ~veg
        mu = a[m].mean(axis=0)
        means.append(mu)
        targets.append(mu.mean())
    means, targets = np.array(means), np.array(targets)
    return [np.polyfit(means[:, c], targets, 1) for c in range(3)]


def grade(rgb, wb):
    """White-balance, then a touch more contrast and saturation against the haze."""
    rgb = np.array([wb[c][0] * rgb[c] + wb[c][1] for c in range(3)])
    m = rgb.mean()
    rgb = m + (rgb - m) * 1.18
    rgb = (rgb - 128.0) * 1.06 + 124.0
    # compress highlights: bright membrane roofs would otherwise render as flat blown-out white
    luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
    if luma > 185:
        rgb = rgb * (185 + (luma - 185) * 0.35) / luma
    return np.clip(rgb, 0, 255)


def sample(img, wb, b):
    p = b["p"]
    ring = [(p[i] / 10, p[i + 1] / 10) for i in range(0, len(p), 2)]
    xs, zs = [q[0] for q in ring], [q[1] for q in ring]
    area = abs(sum(ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1] for i in range(len(ring)))) / 2
    if area < 25:
        return None, 0, 0
    step = 0.5 if area < 4000 else 1.0
    gx, gz = np.meshgrid(np.arange(min(xs), max(xs), step), np.arange(min(zs), max(zs), step))
    gx, gz = gx.ravel(), gz.ravel()
    m = inside(gx, gz, ring)
    for h in b.get("holes", []):
        hr = [(h[i] / 10, h[i + 1] / 10) for i in range(0, len(h), 2)]
        m &= ~inside(gx, gz, hr)
    gx, gz = gx[m], gz[m]
    if len(gx) < 8:
        return None, 0, 0
    inset = min(2.0, 0.12 * math.sqrt(area))
    keep = edge_dist(gx, gz, ring) > inset
    if keep.sum() >= 8:
        gx, gz = gx[keep], gz[keep]
    u, v = to_px(gx, gz)
    u = np.clip(u.astype(int), 0, img.shape[1] - 1)
    v = np.clip(v.astype(int), 0, img.shape[0] - 1)
    px = img[v, u]
    r, g, bl = px[:, 0], px[:, 1], px[:, 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * bl
    veg = (g > r * 1.04) & (g > bl * 1.06) & (g - bl > 10)
    shadow = (luma < 72) | ((bl > r + 28) & (luma < 120))  # shade is dark and sky-blue
    ok = ~shadow & ~veg
    vegf = float(veg.mean())
    if ok.sum() < max(6, 0.3 * len(px)):
        return None, vegf, float(luma.mean())
    med = np.median(px[ok], axis=0)
    c = grade(med, wb)
    return "#%02x%02x%02x" % tuple(int(round(k)) for k in c), vegf, float(luma.mean())


def main():
    cache = sys.argv[sys.argv.index("--cache") + 1] if "--cache" in sys.argv else os.path.join(ROOT, ".aerial-cache")
    img = load_mosaic(cache)
    wb = white_balance(img)
    with open(os.path.join(ROOT, "public", "data", "campus.json"), encoding="utf-8") as f:
        data = json.load(f)
    out, suspects, skipped = {}, [], 0
    for b in data["buildings"]:
        if b.get("hid") or b["id"] < 0:  # negative ids: authored buildings newer than the imagery
            continue
        if b["h"] > MAX_H or b.get("mh", 0) > 4:
            skipped += 1
            continue
        col, vegf, _ = sample(img, wb, b)
        if col:
            out[str(b["id"])] = col
        else:
            skipped += 1
        if vegf > 0.6 and b.get("n"):
            suspects.append((round(vegf, 2), b.get("n"), b["p"][0] // 10, b["p"][1] // 10))
    with open(os.path.join(ROOT, "data", "raw", "aerial_colours.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), sort_keys=True)
    print("sampled", len(out), "skipped", skipped)
    for s in sorted(suspects, reverse=True):
        print("mostly canopy in aerial:", s)


if __name__ == "__main__":
    main()
