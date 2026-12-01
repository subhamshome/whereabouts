"""Split the full country list into a small names file and a packed outlines file.

Usage (run with -I):
  python3 -I pack_outlines.py FULL_JSON DEST_DIR

FULL_JSON is a list of countries where each entry has an "outline" GeoJSON geometry (build_countries.py
writes one). DEST_DIR (src/data) receives:
  countries.json  every field except the outline, plus "hasOutline": true/false. Small, loaded at once.
  outlines.json   { ISO3: packed outline }, loaded when the first game starts.

An outline is packed like Google's encoded polyline: each ring becomes one string of the differences
between neighbouring points at 1e-5 degree (about 1 m) precision, written as base-32 digits. A Polygon
is a list of ring strings; a MultiPolygon is a list of those lists. src/data/outlines.js unpacks them.
"""
import json
import sys
from pathlib import Path

SCALE = 100000


def _digits(value):
    v = ~(value << 1) if value < 0 else value << 1
    out = []
    while v >= 0x20:
        out.append(chr((0x20 | (v & 0x1F)) + 63))
        v >>= 5
    out.append(chr(v + 63))
    return "".join(out)


def pack_ring(ring):
    out, px, py = [], 0, 0
    for lon, lat in ring:
        x, y = round(lon * SCALE), round(lat * SCALE)
        out.append(_digits(x - px) + _digits(y - py))
        px, py = x, y
    return "".join(out)


def pack_geometry(geometry):
    if geometry["type"] == "Polygon":
        return [pack_ring(r) for r in geometry["coordinates"]]
    if geometry["type"] == "MultiPolygon":
        return [[pack_ring(r) for r in poly] for poly in geometry["coordinates"]]
    raise ValueError(f"unsupported geometry {geometry['type']}")


def main(full_path, dest_dir):
    full = json.loads(Path(full_path).read_text())
    names, outlines = [], {}
    for c in full:
        geometry = c.get("outline")
        entry = {k: v for k, v in c.items() if k != "outline"}
        entry["hasOutline"] = bool(geometry)
        names.append(entry)
        if geometry:
            outlines[c["iso3"]] = pack_geometry(geometry)
    dest = Path(dest_dir)
    compact = {"ensure_ascii": False, "separators": (",", ":")}
    (dest / "countries.json").write_text(json.dumps(names, **compact))
    (dest / "outlines.json").write_text(json.dumps(outlines, **compact))
    for name in ("countries.json", "outlines.json"):
        print(f"{name}: {(dest / name).stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
