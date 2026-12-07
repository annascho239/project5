#!/usr/bin/env python3
"""Derive data/figure-stars.json from the vendored d3-celestial data.

For every constellation, list each star its lines connect, with the brightness and names the XHIP catalog
(stars.6.json) and starnames.json give it. The Learn page draws its star chart from this, so a tapped
star can say what it is. Each row is [ra, dec, magnitude, name, bayer, flamsteed, hip], with the same
ra/dec numbers as constellations.lines.json so the page can join rows to line points exactly. A line point
with no catalog star gets magnitude null and hip null (the same few points tools/make-star-facts.py
reports as unmatched).

Run from the project root:  python3 tools/make-figure-stars.py
"""
import json, math, os

DATA = os.path.join("vendor", "d3-celestial", "data")
OUT = os.path.join("data", "figure-stars.json")
MATCH_TOLERANCE_DEGREES = 0.02  # same rule as make-star-facts.py


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as handle:
        return json.load(handle)


def clean(text):
    return " ".join((text or "").split())  # catalog names use typographic spaces


def main():
    stars = load("stars.6.json")["features"]
    names = load("starnames.json")
    lines = load("constellations.lines.json")["features"]

    by_coordinate = {tuple(s["geometry"]["coordinates"]): s for s in stars}

    def find(lon, lat):
        if (lon, lat) in by_coordinate:
            return by_coordinate[(lon, lat)]
        best, best_distance = None, MATCH_TOLERANCE_DEGREES
        for star in stars:
            s_lon, s_lat = star["geometry"]["coordinates"]
            distance = math.hypot((s_lon - lon) * math.cos(math.radians(lat)), s_lat - lat)
            if distance < best_distance:
                best, best_distance = star, distance
        return best

    result = {}
    for feature in sorted(lines, key=lambda f: f["id"]):
        points = sorted({tuple(p) for line in feature["geometry"]["coordinates"] for p in line})
        rows = []
        for lon, lat in points:
            star = find(lon, lat)
            if star is None:
                rows.append([lon, lat, None, "", "", "", None])
                continue
            info = names.get(str(star["id"]), {})
            rows.append([lon, lat, star["properties"]["mag"], clean(info.get("name")),
                         clean(info.get("bayer")), clean(info.get("flam")), star["id"]])
        result[feature["id"]] = rows

    document = {
        "about": "Derived by tools/make-figure-stars.py from stars.6.json (XHIP, Anderson and Francis 2012), "
                 "starnames.json, and constellations.lines.json in vendor/d3-celestial/data. "
                 "Rows: [ra, dec, magnitude, name, bayer, flamsteed, hip].",
        "constellations": result,
    }
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump(document, handle, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        handle.write("\n")
    total = sum(len(rows) for rows in result.values())
    unmatched = sum(1 for rows in result.values() for row in rows if row[6] is None)
    print(f"wrote {OUT}: {len(result)} constellations, {total} stars, {unmatched} unmatched, {os.path.getsize(OUT)} bytes")


if __name__ == "__main__":
    main()
