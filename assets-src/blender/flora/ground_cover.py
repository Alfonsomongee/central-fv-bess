"""Grass tufts and field stones (Blender, headless, deterministic).

  blender -b --factory-startup -P ground_cover.py -- --out <ground_cover.glb>

grass_dry_a..c and grass_green_a..b: real blades with vertex colour, no texture; stone_a..d: rounded
quartzite and slate blocks, sunk a third. Two levels each.
"""

import math
import sys
from pathlib import Path

import bmesh
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from common import Part, build, export, noise3, reset, script_args, unit

STRAW, STRAW_FOOT = np.array([0.47, 0.35, 0.165]), np.array([0.20, 0.145, 0.075])
GREEN, GREEN_FOOT = np.array([0.135, 0.185, 0.050]), np.array([0.075, 0.085, 0.030])

# seed, blades, height, spread of the foot, opening, width, heads (part of the blades with a spike)
TUFTS = {
    "grass_dry_a": (3, 120, 0.42, 0.13, 0.75, 0.0030, 0.22, True),
    "grass_dry_b": (5, 90, 0.62, 0.10, 0.50, 0.0027, 0.45, True),
    "grass_dry_c": (8, 130, 0.24, 0.19, 1.10, 0.0034, 0.06, True),
    "grass_green_a": (13, 130, 0.19, 0.16, 1.00, 0.0038, 0.0, False),
    "grass_green_b": (21, 100, 0.32, 0.12, 0.75, 0.0042, 0.0, False),
}


def tuft(name: str, level: int) -> None:
    seed, blades, height, foot, opening, width, heads, dry = TUFTS[name]
    rng = np.random.default_rng(seed)
    part = Part("grass")
    tip_col, foot_col = (STRAW, STRAW_FOOT) if dry else (GREEN, GREEN_FOOT)
    keep = 1.0 if level == 0 else 0.22
    for i in range(blades):
        a = rng.uniform(0, 2 * math.pi)
        rad = foot * math.sqrt(rng.random())
        base = np.array([math.cos(a) * rad, math.sin(a) * rad, -0.01])
        lean_dir = unit(
            np.array([math.cos(a), math.sin(a), 0]) + rng.normal(size=3) * [0.9, 0.9, 0]
        )
        h = height * rng.uniform(0.35, 1.12) * (1 - 0.3 * rad / foot)
        lean = opening * rng.uniform(0.05, 1.1) * h
        droop = rng.uniform(0.0, 0.35) * h * (0.6 if dry else 1.0)
        w = width * rng.uniform(0.7, 1.3) * (1 if level == 0 else 3.2)
        spike = rng.random() < heads
        broken = dry and rng.random() < 0.12
        tone = rng.uniform(0.72, 1.2) * np.array(
            [1, rng.uniform(0.93, 1.05), rng.uniform(0.8, 1.1)]
        )
        shift = rng.uniform(-1.2, 1.2)
        if i >= blades * keep:
            continue
        turn = np.array([-lean_dir[1], lean_dir[0], 0]) + lean_dir * shift * 0.6
        side = unit(turn)
        t = np.array([0, 0.4, 0.75, 1.0]) if level == 0 else np.array([0, 0.55, 1.0])
        line = base + lean_dir[None] * (lean * t**1.7)[:, None]
        line[:, 2] += h * t - droop * t**3
        if broken:
            line[-1] += lean_dir * h * 0.18 - [0, 0, h * 0.30]
        prof = np.interp(t, [0, 0.4, 0.75, 1], [0.8, 1.0, 0.7, 0.0])
        if spike:
            prof = np.interp(t, [0, 0.4, 0.75, 1], [0.45, 0.4, 1.5, 0.0])
        p, n, c, wa, tris = [], [], [], [], []
        for k, tk in enumerate(t):
            up = unit(
                np.array([0, 0, 1.0])
                + lean_dir * 0.45 * (1 - tk)
                + unit(line[k] - [0, 0, -0.2]) * 0.4
            )
            col = (foot_col + (tip_col - foot_col) * min(1, tk * 1.6)) * tone
            if spike and tk > 0.6:
                col = col * [1.12, 1.02, 0.85]
            points = (
                [line[k] - side * w * prof[k], line[k] + side * w * prof[k]]
                if k < len(t) - 1
                else [line[k]]
            )
            p += points
            n += [up] * len(points)
            c += [col] * len(points)
            wa += [[tk**1.5, 0.42 + 0.58 * min(1, tk * 1.4)]] * len(points)
        for k in range(len(t) - 2):
            tris += [(2 * k, 2 * k + 1, 2 * k + 3), (2 * k, 2 * k + 3, 2 * k + 2)]
        e = 2 * (len(t) - 2)
        tris.append((e, e + 1, e + 2))
        part.add(np.array(p), np.array(n), np.zeros((1, 2)), np.array(c), np.array(wa), tris)
    build(f"{name}_LOD{level}", [part], {"grass"})


STONES = {
    "stone_a": (4, (0.34, 0.26, 0.19), 7, (0.235, 0.205, 0.165)),
    "stone_b": (9, (0.21, 0.17, 0.13), 5, (0.29, 0.235, 0.17)),
    "stone_c": (15, (0.52, 0.34, 0.24), 9, (0.185, 0.170, 0.150)),
    "stone_d": (22, (0.13, 0.11, 0.07), 5, (0.25, 0.165, 0.105)),
}


def stone(name: str, level: int) -> None:
    seed, half, cuts, colour = STONES[name]
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3 if level == 0 else 2, radius=1.0)
    p = np.array([v.co for v in bm.verts])
    tris = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    # Broken faces: planes cut the ball, then weather rounds the edges.
    for _ in range(cuts):
        d = unit(rng.normal(size=3))
        far = p @ d - rng.uniform(0.38, 0.74)
        p -= d * (np.maximum(far, 0) * 0.96)[:, None]
    size = np.array(half)
    q = unit(p)
    p = (
        p
        + q
        * (
            0.10 * noise3(q * 2.1 + seed, seed)
            + 0.075 * noise3(q * 4.6, seed + 1)
            + 0.03 * noise3(q * 9, seed + 4)
        )[:, None]
    )
    p = p * size
    # Same outline in both levels: the noise depends on the direction only.
    n = np.zeros_like(p)
    face = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    n = unit(n)
    p[:, 2] += -p[:, 2].min() - 0.32 * (p[:, 2].max() - p[:, 2].min())
    lichen = np.clip(noise3(q * 3.4, seed + 3) * 1.6 - 0.35, 0, 1)[:, None] * np.clip(
        n[:, 2:3] + 0.2, 0, 1
    )
    c = np.array(colour) * (1 + 0.30 * noise3(q * 6.0, seed + 2)[:, None])
    c = c * (1 - lichen * 0.6) + np.array([0.36, 0.33, 0.17]) * lichen * 0.6
    low = np.clip(1 - p[:, 2:3] / (0.35 * size[2]), 0, 1)
    c = c * (1 - low * 0.4) + np.array([0.22, 0.14, 0.07]) * low * 0.4
    ao = np.clip(0.45 + 0.55 * np.clip(p[:, 2] / (0.5 * size[2]), 0, 1), 0, 1) * (
        0.8 + 0.2 * np.clip(n[:, 2] + 0.5, 0, 1)
    )
    uv = np.stack([np.arctan2(q[:, 1], q[:, 0]) / (2 * math.pi), p[:, 2]], 1)
    part = Part("stone")
    part.add(p, n, uv, c, np.stack([np.zeros(len(p)), ao], 1), tris)
    build(f"{name}_LOD{level}", [part], set())


def main() -> None:
    reset()
    for level in (0, 1):
        for name in TUFTS:
            tuft(name, level)
        for name in STONES:
            stone(name, level)
    export(script_args()["out"])


main()
