#!/usr/bin/env python3
"""Real relief around Mérida (45 km) as two compact uint16 grids, plus its skyline.

Source: IGN/SCNE digital terrain model of 25 m through the CNIG WCS, CC BY 4.0 scne.es.

  python scripts/place/build_terrain.py --src <folder with the GeoTIFF tiles> [--fetch]

The plant is fictional: every node closer than FLAT_R_M is replaced by a level plane and the relief
comes back between FLAT_R_M and BLEND_R_M, so no real plot can be recognised in the file.
Format and axes: docs/place/README.md; reader: apps/web/src/stage/ground/terrain.ts.
"""

from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, maximum_filter, uniform_filter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps" / "web" / "public" / "place"

LAT0, LON0 = 38.92, -6.34  # data/registry/site.yaml: municipality level, not a plot
HALF_M = 45_000.0
OUTER_N = 385  # 234.375 m
INNER_HALF_M = 15_000.0
INNER_N = 257  # 117.1875 m
FLAT_R_M, BLEND_R_M = 1_500.0, 4_000.0
EYE_M = 10.0  # observer of the skyline, above the plane of the plant
R_EARTH_M = 6_371_000.0
REFRACTION_K = 0.13  # usual coefficient of terrestrial refraction in surveying
SCALE_OUTER, SCALE_INNER = 0.5, 0.25

WCS = (
    "https://servicios.idee.es/wcs-inspire/mdt?service=WCS&request=GetCoverage&version=2.0.1"
    "&format=image/tiff&coverageId=Elevacion4258_{res}&subset=lat({a},{b})&subset=long({c},{d})"
)
TILE_LAT, TILE_LON, TILES = (38.44, 0.24), (-6.94, 0.30), 4
WIDE = (37.75, 40.10, -7.85, -4.80)

A, F = 6378137.0, 1 / 298.257222101  # GRS80


def fetch(src: Path) -> None:
    (src / "t25").mkdir(parents=True, exist_ok=True)
    jobs = [("200", WIDE, src / "t200wide.tif")]
    for i in range(TILES):
        for j in range(TILES):
            a, c = TILE_LAT[0] + i * TILE_LAT[1], TILE_LON[0] + j * TILE_LON[1]
            box = tuple(round(v, 4) for v in (a, a + TILE_LAT[1], c, c + TILE_LON[1]))
            jobs.append(("25", box, src / "t25" / f"r{i}c{j}.tif"))
    for res, (a, b, c, d), path in jobs:
        if not path.exists():
            with urllib.request.urlopen(WCS.format(res=res, a=a, b=b, c=c, d=d), timeout=120) as r:
                path.write_bytes(r.read())


class Dem:
    """Raster in geographic coordinates; `at` is bilinear between pixel centres."""

    def __init__(self, z: np.ndarray, lon0: float, lat0: float, dlon: float, dlat: float) -> None:
        self.z, self.lon0, self.lat0, self.dlon, self.dlat = z, lon0, lat0, dlon, dlat

    def at(self, lat: np.ndarray, lon: np.ndarray, z: np.ndarray | None = None) -> np.ndarray:
        row = (self.lat0 - lat) / self.dlat - 0.5
        col = (lon - self.lon0) / self.dlon - 0.5
        return map_coordinates(self.z if z is None else z, [row, col], order=1, mode="nearest")


def read_tif(path: Path) -> Dem:
    im = Image.open(path)
    z = np.asarray(im).astype(np.float32)
    sx, sy = im.tag_v2[33550][:2]
    tie = im.tag_v2[33922]
    return Dem(z, tie[3], tie[4], sx, sy)


def read_mosaic(src: Path) -> Dem:
    rows = []
    for i in reversed(range(TILES)):
        rows.append(np.hstack([read_tif(src / "t25" / f"r{i}c{j}.tif").z for j in range(TILES)]))
    z = np.vstack(rows)
    lon0, lat0 = TILE_LON[0], TILE_LAT[0] + TILES * TILE_LAT[1]
    return Dem(z, lon0, lat0, TILES * TILE_LON[1] / z.shape[1], TILES * TILE_LAT[1] / z.shape[0])


def destination(east: np.ndarray, north: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Azimuthal equidistant plane at the origin → latitude, longitude (Vincenty, direct)."""
    s, az = np.hypot(east, north), np.arctan2(east, north)
    b = A * (1 - F)
    u1 = math.atan((1 - F) * math.tan(math.radians(LAT0)))
    su1, cu1 = math.sin(u1), math.cos(u1)
    sa = cu1 * np.sin(az)
    c2a = 1 - sa**2
    s1 = np.arctan2(math.tan(u1), np.cos(az))
    k = c2a * (A**2 - b**2) / b**2
    ka = 1 + k / 16384 * (4096 + k * (-768 + k * (320 - 175 * k)))
    kb = k / 1024 * (256 + k * (-128 + k * (74 - 47 * k)))
    sig = s / (b * ka)
    for _ in range(8):
        cm = np.cos(2 * s1 + sig)
        ds = kb * np.sin(sig) * (cm + kb / 4 * np.cos(sig) * (2 * cm**2 - 1))
        sig = s / (b * ka) + ds
    cm = np.cos(2 * s1 + sig)
    ss, cs = np.sin(sig), np.cos(sig)
    t = su1 * ss - cu1 * cs * np.cos(az)
    lat = np.arctan2(su1 * cs + cu1 * ss * np.cos(az), (1 - F) * np.sqrt(sa**2 + t**2))
    lam = np.arctan2(ss * np.sin(az), cu1 * cs - su1 * ss * np.cos(az))
    c = F / 16 * c2a * (4 + F * (4 - 3 * c2a))
    lon = lam - (1 - c) * F * sa * (sig + c * ss * (cm + c * cs * (2 * cm**2 - 1)))
    return np.degrees(lat), LON0 + np.degrees(lon)


def drop(d: np.ndarray) -> np.ndarray:
    """How far the ground falls below the horizontal plane of the origin, refraction included."""
    return (1 - REFRACTION_K) * d**2 / (2 * R_EARTH_M)


def flatten(h: np.ndarray, d: np.ndarray) -> np.ndarray:
    t = np.clip((d - FLAT_R_M) / (BLEND_R_M - FLAT_R_M), 0, 1)
    return h * (t * t * (3 - 2 * t))


def grid_axes(n: int, half: float) -> tuple[np.ndarray, np.ndarray]:
    """Row 0 is the south edge and column 0 the west edge."""
    c = np.linspace(-half, half, n)
    return np.meshgrid(c, c)


def bilinear(g: np.ndarray, half: float, e: np.ndarray, n: np.ndarray) -> np.ndarray:
    k = (g.shape[0] - 1) / (2 * half)
    return map_coordinates(g, [(n + half) * k, (e + half) * k], order=1, mode="nearest")


def horizon(sample, d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    az = np.radians(np.arange(360))[:, None]
    y = sample(np.sin(az) * d, np.cos(az) * d, d)
    ang = np.degrees(np.arctan2(y - EYE_M, d))
    i = ang.argmax(axis=1)
    return ang[np.arange(360), i], d[i]


def encode(h: np.ndarray, scale: float) -> tuple[np.ndarray, float, float]:
    offset = math.floor(float(h.min()))
    q = np.round((h - offset) / scale)
    assert q.min() >= 0 and q.max() <= 65535
    return q.astype("<u2"), float(offset), float(np.abs(q * scale + offset - h).max())


def predict(q: np.ndarray) -> bytes:
    """Residual of the west + south - southwest predictor, zigzag, low bytes then high bytes."""
    p = np.pad(q.astype(np.int32), ((1, 0), (1, 0)))
    r = (p[1:, 1:] - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]).ravel()
    r = (r + 32768) % 65536 - 32768
    z = np.where(r >= 0, 2 * r, -2 * r - 1).astype("<u2")
    b = z.view(np.uint8).reshape(-1, 2)
    return b[:, 0].tobytes() + b[:, 1].tobytes()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", type=Path, required=True)
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--accessed", default=dt.date.today().isoformat())
    ap.add_argument("--peak-weight", type=float, default=None)
    a = ap.parse_args()
    if a.fetch:
        fetch(a.src)
    dem, wide = read_mosaic(a.src), read_tif(a.src / "t200wide.tif")

    e, n = np.meshgrid(np.arange(-3000, 3001, 25.0), np.arange(-3000, 3001, 25.0))
    disc = np.hypot(e, n) <= 3000
    level = float(np.median(dem.at(*destination(e[disc], n[disc]))))

    def fine(e: np.ndarray, n: np.ndarray, d: np.ndarray) -> np.ndarray:
        return flatten(dem.at(*destination(e, n)) - level, d) - drop(d)

    dist = np.arange(1500.0, HALF_M, 25.0)
    truth, truth_d = horizon(fine, dist)
    far = np.arange(1500.0, 120_000.0, 100.0)
    beyond, beyond_d = horizon(
        lambda e, n, d: flatten(wide.at(*destination(e, n)) - level, d) - drop(d), far
    )

    def build(weight: float) -> tuple[np.ndarray, np.ndarray]:
        """Node = local mean, raised towards the local maximum by `weight` to keep the ridges."""
        out = []
        for size, half, km in ((OUTER_N, HALF_M, 0.234375), (INNER_N, INNER_HALF_M, 0.1171875)):
            w = (round(km / 0.0251) | 1, round(km / 0.0195) | 1)
            base = uniform_filter(dem.z, w)
            z = base + weight * (uniform_filter(maximum_filter(dem.z, w), w) - base)
            ee, nn = grid_axes(size, half)
            d = np.hypot(ee, nn)
            out.append(flatten(dem.at(*destination(ee, nn), z) - level, d) - drop(d))
        outer, inner = out
        ee, nn = grid_axes(INNER_N, INNER_HALF_M)
        rim = np.maximum(np.abs(ee), np.abs(nn)) / INNER_HALF_M
        t = np.clip((rim - 0.93) / 0.07, 0, 1)
        return outer, inner * (1 - t) + bilinear(outer, HALF_M, ee, nn) * t

    def combined(outer: np.ndarray, inner: np.ndarray):
        def f(e: np.ndarray, n: np.ndarray, d: np.ndarray) -> np.ndarray:
            inside = np.maximum(np.abs(e), np.abs(n)) <= INNER_HALF_M
            return np.where(
                inside, bilinear(inner, INNER_HALF_M, e, n), bilinear(outer, HALF_M, e, n)
            )

        return f

    best = None
    for w in [a.peak_weight] if a.peak_weight is not None else np.arange(0, 0.95, 0.1):
        grids = build(float(w))
        ang, _ = horizon(combined(*grids), dist)
        rms = float(np.sqrt(np.mean((ang - truth) ** 2)))
        print(f"peak weight {w:.1f}: skyline rms {rms:.4f} deg, bias {np.mean(ang - truth):+.4f}")
        if best is None or rms < best[0]:
            best = (rms, float(w), grids)
    assert best is not None
    _, weight, (outer, inner) = best

    head, blob, decoded = [], b"", []
    for name, g, half, scale in (
        ("outer", outer, HALF_M, SCALE_OUTER),
        ("inner", inner, INNER_HALF_M, SCALE_INNER),
    ):
        q, offset, err = encode(g, scale)
        body = predict(q)
        ee, nn = grid_axes(g.shape[0], half)
        ref = fine(ee, nn, np.hypot(ee, nn))
        head.append(
            {
                "name": name,
                "size": g.shape[0],
                "half_extent_m": half,
                "spacing_m": 2 * half / (g.shape[0] - 1),
                "scale_m": scale,
                "offset_m": offset,
                "quantisation_error_max_m": round(err, 4),
                "vs_mdt25_at_nodes_rms_m": round(float(np.sqrt(np.mean((g - ref) ** 2))), 2),
                "byte_offset": len(blob),
                "byte_length": len(body),
            }
        )
        blob += body
        decoded.append(q * scale + offset)
    packed = gzip.compress(blob, 9, mtime=0)

    ang, _ = horizon(combined(*decoded), dist)
    diff = ang - truth
    over = beyond_d > HALF_M
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "terrain.bin").write_bytes(packed)
    meta = {
        "format": "vega-place-terrain/1",
        "file": "terrain.bin",
        "encoding": "gzip member; per grid: low bytes then high bytes of zigzag(uint16) residuals "
        "of h[r][c]-h[r][c-1]-h[r-1][c]+h[r-1][c-1] modulo 65536; row 0 south, column 0 west",
        "height_m": "scale_m * q + offset_m: height over the plane of the plant (scene +Y)",
        "origin": {
            "latitude_deg": LAT0,
            "longitude_deg": LON0,
            "note": "Municipality reference of data/registry/site.yaml, not a plot.",
        },
        "projection": "azimuthal equidistant at the origin, GRS80; metres east and north (true)",
        "vertical": {
            "zero_level_orthometric_m": round(level, 1),
            "zero_level_rule": "median of the MDT25 within 3 km of the origin",
            "curvature_baked": True,
            "refraction_k": REFRACTION_K,
            "earth_radius_m": R_EARTH_M,
            "undo": "elevation = height + zero_level + (1-k)*d^2/(2R), for d > blend_radius_m",
        },
        "centre": {
            "flat_radius_m": FLAT_R_M,
            "blend_radius_m": BLEND_R_M,
            "note": "Level plane, not the real ground: the plant is fictional.",
        },
        "peak_weight": weight,
        "grids": head,
        "source": {
            "product": "MDT25 (coverage Elevacion4258_25), WCS "
            "https://servicios.idee.es/wcs-inspire/mdt",
            "accessed": a.accessed,
            "licence": "CC BY 4.0",
            "licence_url": "https://creativecommons.org/licenses/by/4.0/",
            "attribution": "Obra derivada de MDT25 CC-BY 4.0 scne.es",
            "changes": "Resampled, ridges raised, centre levelled, Earth curvature subtracted.",
        },
    }
    (OUT / "terrain.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False) + "\n", "utf8")
    prof = {
        "format": "vega-place-horizon/1",
        "azimuth": "index = degrees clockwise from true north",
        "eye_height_m": EYE_M,
        "range_m": [float(dist[0]), HALF_M],
        "curvature": "included, refraction k = 0.13",
        "reference": "MDT25 at 25 m steps along each azimuth (not the published grid)",
        "attribution": "Obra derivada de MDT25 CC-BY 4.0 scne.es",
        "grid_minus_reference_deg": {
            "rms": round(float(np.sqrt(np.mean(diff**2))), 4),
            "max_abs": round(float(np.abs(diff).max()), 4),
            "mean": round(float(diff.mean()), 4),
        },
        "beyond_45_km": {
            "source": "MDT200 up to 120 km (Portugal has no data)",
            "azimuths_where_farther_relief_wins": int(over.sum()),
            "max_gain_deg": round(float((beyond - ang)[over].max()) if over.any() else 0.0, 3),
        },
        "elevation_deg": [round(float(v), 3) for v in truth],
        "distance_m": [int(v) for v in truth_d],
    }
    (OUT / "horizon.json").write_text(json.dumps(prof, ensure_ascii=False) + "\n", "utf8")
    print(json.dumps(head, indent=1))
    print("level", level, "gz bytes", len(packed), "raw", len(blob))
    print({k: prof[k] for k in ("grid_minus_reference_deg", "beyond_45_km")})
    top = np.argsort(-truth)[:1]
    print("highest skyline", top, truth[top], truth_d[top], "mean", truth.mean())


if __name__ == "__main__":
    main()
