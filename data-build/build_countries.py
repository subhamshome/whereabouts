"""Build src/data/countries.json, src/data/outlines.json and public/flags/*.svg for the geo game.

Usage (run with -I so nothing is imported from the data directory):
  python3 -I build_countries.py RAW_DIR PROJECT_DIR [GEOBOUNDARIES_DIR] [GISCO_GEOJSON]

RAW_DIR must contain:
  ne_10m_units.geojson  (Natural Earth 1:10m admin_0_map_units, public domain)
  ne_10m.geojson        (Natural Earth 1:10m admin_0_countries, public domain)
  countries.json                    (mledoze/countries, ODbL)
GEOBOUNDARIES_DIR (optional, preferred for outlines) holds all.json (the geoBoundaries
  gbOpen ADM0 catalogue) and files/<ISO3>.geojson (simplified geometry) and optionally full/<ISO3>.geojson (full resolution, preferred).
  Licences differ per country; they are written to DATA_CREDITS.md.
GISCO_GEOJSON (optional, preferred) is Eurostat's CNTR_RG_01M_2020_4326.geojson (1:1 million,
  (C) EuroGeographics, free reuse with attribution): real coastlines with islands and estuaries.
Outline source order per country: GISCO, then geoBoundaries, then Natural Earth, taking
the first that passes sanity checks (no date-line jump, similar area to Natural Earth).
FLAGS_DIR (optional, 5th argument) is the svg/ folder of hampusborgos/country-flags: Wikimedia Commons flags in
  their real proportions, public domain, named by ISO 3166-1 alpha-2 code. Without it, flags come from
  PROJECT_DIR/node_modules/flag-icons (MIT), which redraws every flag in 4:3.
"""
import json
import math
import shutil
import sys
from pathlib import Path

raw = Path(sys.argv[1])
proj = Path(sys.argv[2])
gb_dir = Path(sys.argv[3]) if len(sys.argv) > 3 else None
gisco_file = Path(sys.argv[4]) if len(sys.argv) > 4 else None
flags_arg = Path(sys.argv[5]) if len(sys.argv) > 5 else None

units = json.loads((raw / "ne_10m_units.geojson").read_text())["features"]
countries_fc = json.loads((raw / "ne_10m.geojson").read_text())["features"]
meta = json.loads((raw / "countries.json").read_text())

# Natural Earth uses -99 / own codes where ISO codes are missing.
SU_TO_ISO3 = {"KOS": "UNK", "PSX": "PSE", "SDS": "SSD", "ALD": "ALA",
              "FXX": "FRA", "NOR": "NOR", "SAH": "ESH", "NLY": "BES"}
# UK geo units (England etc.) are skipped; the UK comes from the countries file.
SKIP_SU = {"WLS", "SCT", "NIR", "ENG", "GBR"}

# Extra names people commonly type.
ALIASES = {
    "CIV": ["Ivory Coast"], "CZE": ["Czech Republic"], "MMR": ["Burma"],
    "SWZ": ["Swaziland"], "TTO": ["TNT"], "TLS": ["East Timor"], "CPV": ["Cape Verde"],
    "MKD": ["Macedonia"], "TUR": ["Turkey"], "NLD": ["Holland"],
    "GBR": ["UK", "Britain", "England"], "USA": ["America", "US", "USA"],
    "COD": ["DR Congo", "DRC", "Congo Kinshasa"], "COG": ["Congo Brazzaville"],
    "ARE": ["UAE"], "PRK": ["North Korea"], "KOR": ["South Korea"],
    "VAT": ["Vatican", "Holy See"], "PSE": ["Palestine"],
}

# Countries with more than one real capital (administrative / legislative / judicial /
# constitutional / de facto). These replace the source's list: ALL are accepted and
# ALL are shown on the answer screen. The first one is used for hints and as the
# multiple-choice option, so it is the best-known one.
MULTI_CAPITALS = {
    "BOL": ["Sucre", "La Paz"],
    "ZAF": ["Pretoria", "Cape Town", "Bloemfontein"],
    "NLD": ["Amsterdam", "The Hague"],
    "BEN": ["Porto-Novo", "Cotonou"],
    "CIV": ["Yamoussoukro", "Abidjan"],
    "SWZ": ["Mbabane", "Lobamba"],
    "LKA": ["Colombo", "Sri Jayawardenepura Kotte"],
    "MYS": ["Kuala Lumpur", "Putrajaya"],
    "TZA": ["Dodoma", "Dar es Salaam"],
    "CHL": ["Santiago", "Valparaíso"],
    "MNE": ["Podgorica", "Cetinje"],
    "BDI": ["Gitega", "Bujumbura"],
    "YEM": ["Sana'a", "Aden"],
    "PSE": ["Ramallah", "East Jerusalem"],
    "GNQ": ["Malabo", "Ciudad de la Paz"],
}

# Extra capitals accepted as correct (but not shown) (common spellings, de facto / second capitals).
CAPITAL_ALIASES = {
    "UKR": ["Kiev"], "MMR": ["Nay Pyi Taw", "Naypyitaw"], "USA": ["Washington", "Washington DC"],
    "YEM": ["Sanaa"], "MNG": ["Ulaanbaatar"], "TCD": ["Ndjamena"], "CHE": ["Berne"],
    "KWT": ["Kuwait"], "GTM": ["Guatemala"], "MEX": ["Mexico"], "PAN": ["Panama"],
    "GNQ": ["Malabo"], "LKA": ["Sri Jayawardenepura Kotte", "Kotte"], "SWZ": ["Mbabane"],
    "BOL": ["La Paz"], "BEN": ["Cotonou"], "CIV": ["Abidjan"], "NLD": ["The Hague"],
    "IND": ["Delhi"], "VAT": ["Vatican"], "HKG": ["Victoria", "Hong Kong"],
    "ESH": ["Laayoune"], "PSE": ["East Jerusalem", "Jerusalem"], "TZA": ["Dar es Salaam"],
    "GUM": ["Agana"]
}

# Places whose status is contested or only partly recognised. Everything else that
# is not independent is a territory (dependency, overseas region, special region).
DISPUTED = {"TWN", "PSE", "UNK", "ESH"}

def category(iso3, independent):
    if iso3 in DISPUTED:
        return "disputed"
    return "country" if independent else "territory"

def span(points):
    """Largest extent in degrees, measuring longitude the short way round: a country
    on the date line (Fiji, New Zealand, Russia) is NOT 360 degrees wide."""
    xs = [pt[0] for pt in points]
    wrapped = [x + 360 if x < 0 else x for x in xs]
    width = min(max(xs) - min(xs), max(wrapped) - min(wrapped))
    return max(width, max(pt[1] for pt in points) - min(pt[1] for pt in points))

def decimals_for(size_deg):
    """Coordinate precision from country size: about a quarter of a pixel when the
    country fills a ~500 px frame. A big country needs ~3 decimals; Vatican City
    (under 1 km) needs 7."""
    return max(3, math.ceil(-math.log10(max(size_deg, 1e-6) / 2000)))

# Narrow countries that GISCO draws badly even though they are not tiny (Gambia comes out as a box with blobs).
PREFER_GB = {"GMB"}
# Eurostat GISCO leaves Jammu and Kashmir out of India altogether (it shows it as disputed, up to 33.2 N).
# Natural Earth draws India as administered, including Jammu, Kashmir and Ladakh (up to 35.5 N).
USE_NATURAL_EARTH = {"IND"}
TINY_DEG = 1.0           # places narrower than this prefer the more detailed geoBoundaries outline
MIN_PART_SHARE = 0.0005  # drop islets smaller than this share of the country...
MIN_PART_AREA = 1e-5     # ...and smaller than this (sq. degrees), so atolls survive

def ring_area(ring):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:]))) / 2

def signed_area(ring):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])) / 2

def orient(ring, clockwise):
    """d3-geo wants exterior rings clockwise and holes counter-clockwise; a ring
    wound the wrong way is read as 'everything except this island'."""
    return ring if (signed_area(ring) < 0) == clockwise else ring[::-1]

def clean_ring(ring, decimals):
    pts = [[round(x, decimals), round(y, decimals)] for x, y in ring]
    out = [pts[0]]
    for p in pts[1:]:
        if p != out[-1]:
            out.append(p)
    return out if len(out) >= 4 else None  # closed ring needs 4 points

TOLERANCE = 0.0004  # simplification tolerance as a share of the country's size (~0.3 px)

def rdp(pts, tol):
    """Douglas-Peucker, iterative (rings can have 100k points)."""
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        norm = (dx * dx + dy * dy) ** 0.5
        far, far_d = -1, tol
        for i in range(a + 1, b):
            x, y = pts[i]
            d = (abs(dy * (x - x1) - dx * (y - y1)) / norm) if norm else ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
            if d > far_d:
                far, far_d = i, d
        if far != -1:
            keep[far] = True
            stack += [(a, far), (far, b)]
    return [p for p, k in zip(pts, keep) if k]

def drop_spikes(ring, ratio=0.02):
    """Remove zero-width spikes (the outline runs out to a point and straight back),
    which show up as hairlines in detailed sources. A vertex goes when its two
    neighbours are much closer to each other than to it."""
    pts = ring[:-1]
    changed = True
    while changed and len(pts) > 3:
        changed = False
        out = []
        n = len(pts)
        for i, b in enumerate(pts):
            a, c = pts[i - 1], pts[(i + 1) % n]
            ab = math.hypot(b[0] - a[0], b[1] - a[1])
            bc = math.hypot(c[0] - b[0], c[1] - b[1])
            ac = math.hypot(c[0] - a[0], c[1] - a[1])
            if min(ab, bc) > 0 and ac < ratio * max(ab, bc) and len(pts) - len(out) > 3 and out:
                changed = True
                continue
            out.append(b)
        pts = out
    return pts + [pts[0]]

def simplify_ring(ring, tol):
    """Simplify, but keep the original if the result is degenerate: thin atolls can
    fold over themselves, which d3 then reads as 'the whole globe'."""
    ring = drop_spikes(ring) if len(ring) > 8 else ring
    out = rdp(ring, tol)
    before, after = signed_area(ring), signed_area(out)
    if len(out) < 4 or before * after <= 0 or abs(after - before) > 0.2 * abs(before):
        return ring
    return out

def simplify_geometry(geom):
    """Round, drop repeated points, drop negligible islets. Keeps the largest part."""
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    raw = [pt for poly in polys for pt in poly[0]]
    size = span(raw)
    dec = decimals_for(size)
    parts = []
    for poly in polys:
        outer = clean_ring(poly[0], dec)
        if outer is None:
            continue
        outer = orient(outer, clockwise=True)
        holes = [orient(r, clockwise=False) for r in (clean_ring(h, dec) for h in poly[1:]) if r]
        parts.append((ring_area(outer), [outer, *holes]))
    size = span([pt for _, p in parts for pt in p[0]])
    tol = TOLERANCE * size
    # Drop holes (ponds, reservoirs) too small to see: under ~5 px at game scale.
    min_hole = (0.008 * size) ** 2
    parts = [(a, [simplify_ring(p[0], tol)] + [simplify_ring(h, tol) for h in p[1:] if ring_area(h) >= min_hole])
             for a, p in parts]
    total = sum(a for a, _ in parts)
    biggest = max(parts, key=lambda x: x[0])
    keep = [p for a, p in parts
            if p is biggest[1] or a >= max(total * MIN_PART_SHARE, MIN_PART_AREA)]
    if len(keep) == 1:
        return {"type": "Polygon", "coordinates": keep[0]}
    return {"type": "MultiPolygon", "coordinates": keep}

outlines = {}
for f in units:
    p = f["properties"]
    su = p["SU_A3"]
    if su in SKIP_SU:
        continue
    iso3 = p["ISO_A3"] if p["ISO_A3"] != "-99" else SU_TO_ISO3.get(su)
    if iso3:
        outlines[iso3] = f["geometry"]
# Whole-country outlines: always for the UK, and as a fallback wherever the
# map-units file only has sub-units (Belgium, Serbia, Georgia, ...).
for f in countries_fc:
    p = f["properties"]
    iso3 = p["ISO_A3"] if p["ISO_A3"] != "-99" else p["ISO_A3_EH"]
    if iso3 == "-99":
        iso3 = SU_TO_ISO3.get(p["ADM0_A3"])
    if iso3 == "GBR" or (iso3 and iso3 not in outlines):
        outlines[iso3] = f["geometry"]

def polys_of(geom):
    return [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]

def planar_area(geom):
    return sum(ring_area(p[0]) for p in polys_of(geom))

def crosses_dateline(geom):
    return any(abs(b[0] - a[0]) > 180 for p in polys_of(geom) for r in p for a, b in zip(r, r[1:]))

def flat2d(poly):
    return [[[pt[0], pt[1]] for pt in ring] for ring in poly]

# geoBoundaries: far more detailed coastlines than Natural Earth 1:10m.
gb, credits, gb_fallbacks = {}, [], []
if gb_dir:
    for x in json.loads((gb_dir / "all.json").read_text()):
        # Prefer the full-resolution file where we have one (the "simplified" ones use a
        # fixed tolerance that ruins small countries like Fiji), else the simplified one.
        f = gb_dir / "full" / f'{x["boundaryISO"]}.geojson'
        if not f.exists():
            f = gb_dir / "files" / f'{x["boundaryISO"]}.geojson'
        if not f.exists():
            continue
        polys = [flat2d(p) for ft in json.loads(f.read_text())["features"] for p in polys_of(ft["geometry"])]
        iso3 = "UNK" if x["boundaryISO"] == "XKX" else x["boundaryISO"]
        gb[iso3] = ({"type": "MultiPolygon", "coordinates": polys}, x)

gisco = {}
if gisco_file:
    for ft in json.loads(gisco_file.read_text())["features"]:
        geom_g = ft["geometry"]
        polys = [flat2d(p) for p in polys_of(geom_g)]
        gisco[ft["properties"]["ISO3_CODE"]] = {"type": "MultiPolygon", "coordinates": polys}

out, no_outline = [], []
flags_dir = proj / "public" / "flags"
flags_dir.mkdir(parents=True, exist_ok=True)
flag_src = flags_arg or proj / "node_modules" / "flag-icons" / "flags" / "4x3"
flags_from_wikimedia = flags_arg is not None

for c in sorted(meta, key=lambda x: x["name"]["common"]):
    iso3, iso2 = c["cca3"], c["cca2"]
    geom = outlines.get(iso3)
    source = "Natural Earth"
    ne_geom = geom
    candidates = []
    if iso3 in gisco:
        candidates.append(("Eurostat GISCO", gisco[iso3], None))
    if iso3 in gb:
        candidates.append(("geoBoundaries", gb[iso3][0], gb[iso3][1]))
    # GISCO is a 1:1 million product: a few dozen points for a place under a degree wide, so
    # Gibraltar, Nauru or Singapore come out as blobs. For those, geoBoundaries is far more
    # detailed, and GISCO (not Natural Earth, which is cruder still) is the area check.
    if iso3 in USE_NATURAL_EARTH:
        candidates = []
    # Hand-prepared OpenStreetMap outlines (data-build/osm/<ISO3>.geojson) beat every other source:
    # they exist for places where all the bulk datasets are a few dozen points (Bouvet Island,
    # Sint Maarten, Saint Martin).
    osm_file = Path(__file__).parent / "osm" / f"{iso3}.geojson"
    if osm_file.exists():
        osm_geom = json.loads(osm_file.read_text())["geometry"]
        osm_geom = {"type": "MultiPolygon", "coordinates": [flat2d(p) for p in polys_of(osm_geom)]}
        candidates = [("OpenStreetMap", osm_geom, None)]
        credits.append((c["name"]["common"], "Open Data Commons Open Database License 1.0",
                        "OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"))
    tiny = not osm_file.exists() and iso3 in gisco and iso3 in gb and (iso3 in PREFER_GB or span([pt for p in polys_of(gisco[iso3]) for pt in p[0]]) < TINY_DEG)
    if tiny:
        candidates.reverse()
    for name, cand, info in candidates:
        why = None
        if crosses_dateline(cand):
            why = "crosses the date line"
        elif name == "OpenStreetMap":
            why = None  # prepared by hand, so no area check against the cruder datasets
        elif tiny and name == "geoBoundaries":
            ratio = planar_area(cand) / max(planar_area(gisco[iso3]), 1e-12)
            if not 0.75 < ratio < 1.5:  # a bit stricter: the US Virgin Islands file lacks St Thomas and St John
                why = f"area differs from GISCO (x{ratio:.2f})"
        elif ne_geom is not None:
            ratio = planar_area(cand) / max(planar_area(ne_geom), 1e-12)
            if not 0.6 < ratio < 1.7:
                why = f"area differs from Natural Earth (x{ratio:.2f})"
        if why is None:
            geom, source = cand, name
            if info:
                credits.append((c["name"]["common"], info["boundaryLicense"], info["boundarySource"], info["licenseSource"] or info["boundarySourceURL"]))
            break
        gb_fallbacks.append((c["name"]["common"], f"{name}: {why}"))
    if geom is None:
        no_outline.append(c["name"]["common"])
    else:
        geom = simplify_geometry(geom)
    names = {c["name"]["official"], *ALIASES.get(iso3, []),
             *[a for a in c.get("altSpellings", []) if len(a) > 2]}
    names.discard(c["name"]["common"])
    capitals = MULTI_CAPITALS.get(iso3, c.get("capital", []))
    flag_file = f"{iso2.lower()}.svg"
    has_flag = (flag_src / flag_file).exists()
    if has_flag:
        shutil.copy(flag_src / flag_file, flags_dir / flag_file)
    out.append({
        "iso3": iso3, "iso2": iso2, "name": c["name"]["common"],
        "altNames": sorted(names), "capitals": capitals,
        "altCapitals": [a for a in CAPITAL_ALIASES.get(iso3, []) if a not in capitals],
        "region": c.get("region", ""), "subregion": c.get("subregion", ""),
        "independent": bool(c.get("independent")),
        "category": category(iso3, bool(c.get("independent"))),
        "flag": f"flags/{flag_file}" if has_flag else None,
        "outlineSource": source if geom else None,
        "outline": geom,
    })

# Names go to src/data/countries.json and the packed outlines to src/data/outlines.json.
import subprocess
import tempfile
with tempfile.TemporaryDirectory() as tmp:
    full = Path(tmp) / "full.json"
    full.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("pack_outlines.py")),
                    str(full), str(proj / "src" / "data")], check=True)
print(f"{len(out)} entries")
print("no outline:", no_outline)
from collections import Counter
print("outline sources:", dict(Counter(x["outlineSource"] for x in out)))
print("kept Natural Earth despite geoBoundaries:", gb_fallbacks)

if credits:
    lines = ["# Data credits", "",
             "Generated by data-build/build_countries.py. Check these terms before publishing the game.", "",
             ("- Flags: [country-flags](https://github.com/hampusborgos/country-flags), taken from Wikimedia Commons; flags are in the public domain (other restrictions on use may apply)."
              if flags_from_wikimedia else "- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT."),
             "- Names and capitals: [mledoze/countries](https://github.com/mledoze/countries), ODbL.",
             "- Outlines marked 'Eurostat GISCO' in countries.json: (C) EuroGeographics for the administrative "
             "boundaries, via [Eurostat GISCO](https://ec.europa.eu/eurostat/web/gisco/geodata/administrative-units/countries); "
             "free reuse with acknowledgement of the source.",
             "- Outlines marked 'Natural Earth': [Natural Earth](https://www.naturalearthdata.com/), public domain.",
             "- Outlines below (marked 'geoBoundaries'): [geoBoundaries](https://www.geoboundaries.org/) gbOpen, each under the licence shown; "
             "attribution and (for ODbL / CC BY-SA) share-alike apply.", "",
             "| Country | Licence | Source | Licence source |", "|---|---|---|---|"]
    for n, lic, src, url in sorted(credits):
        lines.append(f"| {n} | {lic} | {src} | {url} |")
    (proj / "DATA_CREDITS.md").write_text("\n".join(lines) + "\n")
    print("wrote DATA_CREDITS.md,", len(credits), "geoBoundaries entries")
print("no flag:", [x["name"] for x in out if not x["flag"]])
print("no capital:", [x["name"] for x in out if not x["capitals"]])
