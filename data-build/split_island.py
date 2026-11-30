"""Split the island of Saint Martin / Sint Maarten into its two land areas.

OpenStreetMap's two boundaries (Sint Maarten, Saint-Martin) run out into the sea, so they
make a poor outline. The island itself (place=island) is land only, but is one piece.
This script keeps the part of the island inside each boundary: it paints both on a fine
grid (about 10 m cells), ANDs them, and traces the edge of the result.

Run: python3 -I data-build/split_island.py   (reads data-build/osm/src, writes data-build/osm/SXM.geojson, MAF.geojson)
Data: OpenStreetMap contributors, ODbL.
"""
import json
import math
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).parent / "osm"
STEP = 0.0001  # degrees, about 10 m

def rings_of(path):
    g = json.loads(path.read_text())["geometry"]
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    return [r for p in polys for r in p]

def paint(rings, x0, y0, nx, ny):
    """Even-odd fill of the rings onto an nx by ny grid. Returns a list of rows (bytearrays)."""
    cross = defaultdict(list)
    for ring in rings:
        for (ax, ay), (bx, by) in zip(ring, ring[1:]):
            if ay == by:
                continue
            lo, hi = (ay, by) if ay < by else (by, ay)
            j0 = max(0, math.ceil((lo - y0) / STEP - 0.5))
            j1 = min(ny - 1, math.ceil((hi - y0) / STEP - 0.5) - 1)
            for j in range(j0, j1 + 1):
                y = y0 + (j + 0.5) * STEP
                cross[j].append(ax + (y - ay) * (bx - ax) / (by - ay))
    rows = [bytearray(nx) for _ in range(ny)]
    for j, xs in cross.items():
        xs.sort()
        for a, b in zip(xs[0::2], xs[1::2]):
            i0 = max(0, math.ceil((a - x0) / STEP - 0.5))
            i1 = min(nx - 1, math.ceil((b - x0) / STEP - 0.5) - 1)
            for i in range(i0, i1 + 1):
                rows[j][i] = 1
    return rows

def trace(mask, nx, ny):
    """Closed loops around the filled cells, counter-clockwise for outer edges, clockwise for holes."""
    nxt = defaultdict(list)
    def on(i, j):
        return 0 <= i < nx and 0 <= j < ny and mask[j][i]
    for j in range(ny):
        for i in range(nx):
            if not mask[j][i]:
                continue
            if not on(i, j - 1): nxt[(i, j)].append((i + 1, j))
            if not on(i + 1, j): nxt[(i + 1, j)].append((i + 1, j + 1))
            if not on(i, j + 1): nxt[(i + 1, j + 1)].append((i, j + 1))
            if not on(i - 1, j): nxt[(i, j + 1)].append((i, j))
    loops = []
    while nxt:
        start = next(iter(nxt))
        loop, cur = [start], start
        while True:
            ends = nxt[cur]
            step = ends.pop()
            if not ends:
                del nxt[cur]
            cur = step
            if cur == start:
                break
            loop.append(cur)
        loops.append(loop)
    return loops

def area2(pts):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))

def rdp(pts, tol):
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy)
        far, fd = -1, tol
        for k in range(a + 1, b):
            x, y = pts[k]
            d = abs(dy * (x - x1) - dx * (y - y1)) / n if n else math.hypot(x - x1, y - y1)
            if d > fd:
                far, fd = k, d
        if far != -1:
            keep[far] = True
            stack += [(a, far), (far, b)]
    return [p for p, k in zip(pts, keep) if k]

def inside(pt, ring):
    x, y = pt
    c = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            c = not c
    return c

def to_geometry(loops, x0, y0):
    rings = []
    for loop in loops:
        pts = [(x0 + i * STEP, y0 + j * STEP) for i, j in loop]
        pts = rdp(pts + [pts[0]], STEP * 0.7)
        if len(pts) >= 4 and abs(area2(pts[:-1])) > 0:
            rings.append(pts)
    outers = [r for r in rings if area2(r[:-1]) > 0]
    holes = [r for r in rings if area2(r[:-1]) < 0]
    polys = []
    for o in outers:
        mine = [h for h in holes if inside(h[0], o)]
        polys.append([[list(p) for p in o]] + [[list(p) for p in h] for h in mine])
    polys.sort(key=lambda p: -abs(area2(p[0][:-1])))
    return {"type": "MultiPolygon", "coordinates": polys}

island = rings_of(HERE / "src" / "island_63064.geojson")
xs = [p[0] for r in island for p in r]
ys = [p[1] for r in island for p in r]
x0, y0 = min(xs) - STEP, min(ys) - STEP
nx = math.ceil((max(xs) - x0) / STEP) + 2
ny = math.ceil((max(ys) - y0) / STEP) + 2
land = paint(island, x0, y0, nx, ny)

for iso, admin in (("SXM", "sxm_admin_1231790"), ("MAF", "maf_admin_1891583")):
    area = paint(rings_of(HERE / "src" / f"{admin}.geojson"), x0, y0, nx, ny)
    mask = [bytearray(a & b for a, b in zip(lr, ar)) for lr, ar in zip(land, area)]
    geom = to_geometry(trace(mask, nx, ny), x0, y0)
    # drop specks: anything under 20 cells that is not the main body
    keep = [p for p in geom["coordinates"] if abs(area2(p[0][:-1])) > 20 * STEP * STEP or p is geom["coordinates"][0]]
    geom = {"type": "MultiPolygon", "coordinates": keep}
    out = {"type": "Feature", "properties": {"iso3": iso, "source": "OpenStreetMap contributors, ODbL"}, "geometry": geom}
    (HERE / f"{iso}.geojson").write_text(json.dumps(out, separators=(",", ":")))
    print(iso, "parts:", len(keep), "points:", sum(len(r) for p in keep for r in p))
