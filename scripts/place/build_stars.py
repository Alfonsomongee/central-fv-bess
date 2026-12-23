#!/usr/bin/env python3
"""Naked-eye star catalogue for the night sky, from Wikidata (CC0).

  python -I scripts/place/build_stars.py --csv <query result> [--fetch] [--accessed 2026-12-23]

Every item with a Bright Star Catalogue code, its V and B magnitudes and its ICRS position. The
preferred-rank V wins; else the median. Record of 6 bytes, little-endian, brightest first:
uint16 RA (360/65536 deg), int16 Dec (90/32767 deg), uint8 V (0.03 mag from -1.5),
uint8 B-V (0.012 mag from -0.4; 255 = unknown).
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import statistics
import struct
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "apps" / "web" / "public" / "place"
V_BAND, B_BAND, HR = "Q4892529", "Q6746395", "Q499138"
G_BAND, J_BAND, K_BAND = "Q66659648", "Q15991308", "Q2520419"
MAG_LIMIT = 5.0
# Novae, clusters and galaxies that carry an HR number (HR 92 is the supernova of 1572).
NON_STELLAR = {92, 95, 182, 1057, 1841, 2472, 2496, 3515, 3671, 6309, 6515, 7189, 7539, 8296}
# Variables whose item gives the magnitude at maximum: T CrB in outburst, R Hor, chi Cyg, R Cas.
AT_MAXIMUM = {5958, 868, 7564, 9066}
QUERY = f"""SELECT ?s ?code ?ra ?dec ?v ?f ?rank WHERE {{
 ?s p:P528 ?st . ?st ps:P528 ?code ; pq:P972 wd:{HR} .
 ?s p:P1215 ?m . ?m ps:P1215 ?v ; wikibase:rank ?rank . FILTER(?v < 8.0)
 OPTIONAL {{ ?m pq:P1227 ?f }}
 OPTIONAL {{ ?s wdt:P6257 ?ra ; wdt:P6258 ?dec . }}
 FILTER(!BOUND(?f) || ?f IN (wd:{V_BAND}, wd:{B_BAND}, wd:{G_BAND}, wd:{J_BAND}, wd:{K_BAND})) }}"""


def pick(rows: list[dict[str, str]]) -> float | None:
    if not rows:
        return None
    top = [r for r in rows if r["rank"].endswith("PreferredRank")] or rows
    return statistics.median(float(r["v"]) for r in top)


def estimate_v(g: float | None, j: float | None, k: float | None) -> float | None:
    """V for the few double stars whose item has no V: rough colour terms, about 0.1 mag."""
    if k is None:
        return None
    if g is not None and -0.5 < g - k < 5:
        return g + 0.06 + 0.13 * (g - k)
    if j is not None and 0 <= j - k < 1.2:
        return j + 2.2 * (j - k)
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", type=Path, required=True)
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--accessed", default=dt.date.today().isoformat())
    a = ap.parse_args()
    if a.fetch:
        url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": QUERY})
        head = {"Accept": "text/csv", "User-Agent": "star-catalogue-build/1.0"}
        with urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=120) as r:
            a.csv.write_bytes(r.read())

    items: dict[str, list[dict[str, str]]] = {}
    with a.csv.open(encoding="utf8") as f:
        for row in csv.DictReader(f):
            code = row["code"].split()
            if len(code) != 2 or code[0] != "HR" or not code[1].isdigit() or not row["ra"]:
                continue
            # Equal RA and Dec is an entry error of the source (seen in HR 2002).
            if int(code[1]) not in NON_STELLAR | AT_MAXIMUM and row["ra"] != row["dec"]:
                items.setdefault(row["code"], []).append(row)
    stars = []
    unknown = estimated = 0
    for code, rows in items.items():
        v = pick([r for r in rows if r["f"].endswith(V_BAND)])
        b = pick([r for r in rows if r["f"].endswith(B_BAND)])
        if v is None:
            v = pick([r for r in rows if not r["f"]])
        g, j, k = (pick([r for r in rows if r["f"].endswith(x)]) for x in (G_BAND, J_BAND, K_BAND))
        guess = v is None
        if guess:
            v = estimate_v(g, j, k)
        if v is None or v > MAG_LIMIT:
            continue
        estimated += guess
        ci = None if b is None else b - v
        if ci is not None and not -0.4 <= ci <= 2.6:
            ci = None
        unknown += ci is None
        stars.append((v, float(rows[0]["ra"]), float(rows[0]["dec"]), ci, code))
    stars.sort()
    body = b"".join(
        struct.pack(
            "<HhBB",
            round(ra / 360 * 65536) % 65536,
            round(dec / 90 * 32767),
            round((v + 1.5) / 0.03),
            255 if ci is None else min(254, round((ci + 0.4) / 0.012)),
        )
        for v, ra, dec, ci, _ in stars
    )
    (OUT / "stars.bin").write_bytes(body)
    meta = {
        "format": "vega-place-stars/1",
        "file": "stars.bin",
        "count": len(stars),
        "record_bytes": 6,
        "fields": [
            {"name": "ra_deg", "type": "uint16le", "scale": 360 / 65536, "offset": 0},
            {"name": "dec_deg", "type": "int16le", "scale": 90 / 32767, "offset": 0},
            {"name": "v_mag", "type": "uint8", "scale": 0.03, "offset": -1.5},
            {"name": "b_v_mag", "type": "uint8", "scale": 0.012, "offset": -0.4, "unknown": 255},
        ],
        "frame": "ICRS (J2000.0); sorted from brightest to faintest",
        "magnitude_limit": MAG_LIMIT,
        "colour_unknown": unknown,
        "v_estimated_from_other_bands": estimated,
        "source": {
            "name": "Wikidata, items with a Bright Star Catalogue code (P528/P972 = Q499138)",
            "url": "https://query.wikidata.org/",
            "accessed": a.accessed,
            "licence": "CC0 1.0",
            "licence_url": "https://www.wikidata.org/wiki/Wikidata:Licensing",
            "credit": "Stars: Wikidata (CC0)",
        },
    }
    (OUT / "stars.json").write_text(json.dumps(meta, indent=1) + "\n", "utf8")
    print(
        f"{len(stars)} stars, {unknown} without colour, {estimated} V estimated, {len(body)} bytes"
    )


if __name__ == "__main__":
    main()
