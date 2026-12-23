"""Holm oak foliage atlas, modelled leaf by leaf and baked: 2 x 2 cells of 512 px.

  blender -b --factory-startup -P leaf_atlas.py -- --out <folder>

Top row: twigs of 0.62 m; bottom row: clumps of 1.35 m for the far levels. Writes oak_leaf_color.png
(sRGB + alpha), oak_leaf_normal.png and the .rgba files read by scripts/place/encode_textures.mjs.
"""

import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from common import (
    Part,
    build,
    dilate,
    flat_material,
    render_flat,
    reset,
    save_png,
    save_raw,
    script_args,
    unit,
)

CELL = 512
UPPER = np.array([0.140, 0.150, 0.062])
UNDER = np.array([0.225, 0.225, 0.155])
YOUNG = np.array([0.225, 0.225, 0.090])
TWIG = np.array([0.150, 0.125, 0.095])


def frame(axis: np.ndarray, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    side = unit(np.cross(axis, unit(rng.normal(size=3))))
    return side, np.cross(side, axis)


def leaf(
    part: Part, base: np.ndarray, axis: np.ndarray, face: np.ndarray, size: float, rng
) -> None:
    side = unit(np.cross(axis, face))
    up = np.cross(side, axis)
    half = size * rng.uniform(0.24, 0.32)
    fold, curl = rng.uniform(0.1, 0.45), rng.uniform(-0.25, 0.35)
    t = np.array([0, 0.18, 0.42, 0.68, 0.88, 1.0])
    w = np.array([0.05, 0.72, 1.0, 0.86, 0.45, 0.0]) * half
    pts, tris = [], []
    for ti, wi in zip(t, w, strict=True):
        mid = base + axis * ti * size + up * curl * size * (ti - ti * ti) * 1.2
        pts += [mid - side * wi + up * wi * fold, mid, mid + side * wi + up * wi * fold]
    for i in range(len(t) - 1):
        a = i * 3
        for b in (a, a + 1):
            tris += [(b, b + 1, b + 4), (b, b + 4, b + 3)]
    p = np.array(pts)
    # Both faces are drawn from the one seen by the camera (+z).
    n = np.stack([up - side * fold, up, up + side * fold] * len(t))
    under = up[2] < 0
    base_col = UNDER if under else (YOUNG if rng.random() < 0.07 else UPPER)
    c = base_col * rng.uniform(0.72, 1.3) * rng.uniform(0.95, 1.05, 3)
    c = np.tile(c, (len(p), 1))
    c[1::3] *= 1.18
    part.add(p, n, np.zeros((1, 2)), c, np.array([[0, 1.0]]), tris)


def stem(part: Part, line: np.ndarray, r0: float, r1: float) -> None:
    d = unit(np.gradient(line, axis=0))
    side = unit(np.cross(d, [0, 0, 1.0]))
    r = np.linspace(r0, r1, len(line))[:, None]
    p = np.stack([line - side * r, line + np.array([0, 0, r0]), line + side * r], 1).reshape(-1, 3)
    n = np.tile([[-0.7, 0, 0.7], [0, 0, 1], [0.7, 0, 0.7]], (len(line), 1))
    tris = []
    for i in range(len(line) - 1):
        for b in (i * 3, i * 3 + 1):
            tris += [(b, b + 1, b + 4), (b, b + 4, b + 3)]
    part.add(p, n, np.zeros((1, 2)), TWIG[None] * 0.8, np.array([[0, 1.0]]), tris)


def shoot(parts, start, axis, length, rng, depth, leaf_size) -> None:
    steps = max(4, int(length / 0.02))
    line = [start]
    d = unit(axis)
    for _ in range(steps):
        d = unit(d + rng.normal(size=3) * [0.13, 0.13, 0.1] + [0, 0.012, 0])
        line.append(line[-1] + d * length / steps)
    line = np.array(line)
    stem(parts, line, 0.0022 + 0.0016 * depth, 0.0012)
    for i in range(1, len(line)):
        d = unit(line[i] - line[i - 1])
        frac = i / len(line)
        if depth and frac > 0.12 and rng.random() < 0.42 * (1.25 - frac * 0.6):
            side, _ = frame(d, rng)
            out = unit(d * rng.uniform(0.5, 0.95) + side * rng.uniform(0.6, 1.0))
            shoot(
                parts,
                line[i],
                out,
                length * rng.uniform(0.3, 0.5) * (1.15 - frac * 0.5),
                rng,
                depth - 1,
                leaf_size,
            )
        if frac > (0.35 if depth else 0.05):
            for _ in range(2 if rng.random() < 0.75 else 1):
                side, _up = frame(d, rng)
                ax = unit(d * rng.uniform(0.35, 1.0) + side)
                facing = unit(unit(rng.normal(size=3)) * 0.8 + [0, 0.25, 0.95])
                if rng.random() < 0.09:
                    facing = -facing
                leaf(parts, line[i], ax, facing, leaf_size * rng.uniform(0.7, 1.2), rng)


def cell(index: int) -> tuple[Part, float]:
    """Shoots that fan out from one side of the cell, then fitted to it with a margin."""
    rng = np.random.default_rng(100 + index)
    part = Part("leaf")
    clump = index >= 2
    size = 1.35 if clump else 0.62
    count = 15 if clump else 10
    for k in range(count):
        spread = 2 * k / (count - 1) - 1 + rng.normal() * 0.08
        ang = spread * (1.5 if clump else 0.95)
        reach = size * rng.uniform(0.46, 0.66) * (1 - (0.22 if clump else 0.38) * abs(spread))
        start = np.array(
            [spread * size * 0.08, rng.uniform(-0.05, 0.2) * size, rng.uniform(-0.06, 0.06)]
        )
        shoot(part, start, np.array([math.sin(ang), math.cos(ang), 0.0]), reach, rng, 2, 0.05)
    pts = np.concatenate(part.data["p"])
    lo, hi = np.percentile(pts, 0.05, axis=0), np.percentile(pts, 99.95, axis=0)
    mid, scale = (lo + hi) / 2, 0.95 * size / (hi - lo)[:2].max()
    stretch = np.clip(0.95 * size / ((hi - lo)[:2] * scale), 1, 1.12)
    part.data["p"] = [
        (p - mid) * [scale * stretch[0], scale * stretch[1], scale] for p in part.data["p"]
    ]
    print(f"cell {index}: scaled by {scale:.2f}")
    return part, size


def main() -> None:
    out = Path(script_args()["out"])
    out.mkdir(parents=True, exist_ok=True)
    color = np.zeros((CELL * 2, CELL * 2, 4))
    normal = np.zeros((CELL * 2, CELL * 2, 4))
    for index in range(4):
        sc = reset()
        part, size = cell(index)
        ob = build("cell", [part], {"leaf"})
        # Depth shading: the leaves behind get less light.
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        sc.collection.objects.link(cam)
        cam.data.type, cam.data.ortho_scale = "ORTHO", size
        cam.location = (0, 0, 5)
        sc.camera = cam
        z = np.empty(len(ob.data.vertices) * 3, np.float32)
        ob.data.vertices.foreach_get("co", z)
        z = z.reshape(-1, 3)[:, 2]
        shade = 0.55 + 0.45 * np.clip(
            (z - np.percentile(z, 10)) / (np.percentile(z, 85) - np.percentile(z, 10)), 0, 1
        )
        col = np.empty(len(z) * 4, np.float32)
        ob.data.color_attributes["Color"].data.foreach_get("color", col)
        col = col.reshape(-1, 4)
        col[:, :3] *= shade[:, None]
        ob.data.color_attributes["Color"].data.foreach_set("color", col.ravel())
        lit = list(ob.data.materials)
        flat_material(ob, "albedo")
        rgba = render_flat(str(out / "tmp_c.png"), CELL, CELL, raw=False)
        for i, m in enumerate(lit):
            ob.data.materials[i] = m
        flat_material(ob, "normal")
        nrm = render_flat(str(out / "tmp_n.png"), CELL, CELL, raw=True)
        y, x = (index // 2) * CELL, (index % 2) * CELL
        color[y : y + CELL, x : x + CELL] = dilate(rgba)
        nrm = dilate(nrm)
        normal[y : y + CELL, x : x + CELL] = nrm
        print(f"cell {index}: coverage {float((rgba[..., 3] > 0.5).mean()):.2f}")
    v = unit(normal[..., :3] * 2 - 1)
    v[..., 2] = np.maximum(v[..., 2], 0.15)
    normal[..., :3] = unit(v) * 0.5 + 0.5
    save_png(str(out / "oak_leaf_color.png"), color)
    save_raw(str(out / "oak_leaf_color.rgba"), color)
    show = normal.copy()
    show[..., 3] = 1
    save_png(str(out / "oak_leaf_normal.png"), show)
    save_raw(str(out / "oak_leaf_normal.rgba"), normal[..., [0, 0, 0, 1]])


main()
