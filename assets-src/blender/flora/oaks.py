"""Four holm oaks of a dehesa (Quercus ilex subsp. ballota), three levels each, plus impostors.

  blender -b --factory-startup -P oaks.py -- --out <oaks.glb> --atlas <folder of leaf_atlas.py>
      [--impostors <folder> --bark <bark_color.png of fetch_textures.py>] [--only a]

Broad crowns pruned from below: short thick trunk, four or five limbs that open at the fork, crown
of separate masses with sky between them, flat underside at the browse line. The skeleton grows by
space colonisation towards the leaves, so every leaf card hangs from a branch.
"""

import math
import sys
from dataclasses import dataclass
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from common import (
    Part,
    build,
    dilate,
    export,
    flat_material,
    noise3,
    render_flat,
    reset,
    save_png,
    save_raw,
    script_args,
    unit,
)

BARK_TILE_M = 2.15  # side of the bark texture (Poly Haven, bark_willow_02)
BARK_TINT = np.array([0.80, 0.78, 0.75])


@dataclass(frozen=True)
class Oak:
    seed: int
    height: float
    radius: float
    fork: float
    girth: float
    browse: float
    limbs: int
    lean: float


OAKS = {
    "oak_a": Oak(11, 7.4, 4.9, 1.75, 0.36, 2.0, 5, 0.10),
    "oak_b": Oak(29, 6.2, 3.9, 1.45, 0.29, 1.8, 4, 0.22),
    "oak_c": Oak(47, 8.7, 5.5, 2.05, 0.44, 2.2, 5, 0.06),
    "oak_d": Oak(83, 6.6, 4.5, 1.55, 0.33, 1.9, 3, 0.30),
}


class Crown:
    """Union of flattened ellipsoids over the browse plane."""

    def __init__(self, o: Oak, rng: np.random.Generator) -> None:
        self.o = o
        depth = o.height - o.browse
        c, r = [], []
        start = rng.uniform(0, 2 * math.pi)
        self.tips = []
        for i in range(o.limbs):
            a = start + 2 * math.pi * (i + rng.uniform(-0.18, 0.18)) / o.limbs
            d = o.radius * rng.uniform(0.48, 0.60)
            big = o.radius * rng.uniform(0.36, 0.45)
            z = o.browse + depth * rng.uniform(0.36, 0.52)
            c.append([math.cos(a) * d, math.sin(a) * d, z])
            r.append([big, big, depth * rng.uniform(0.33, 0.42)])
            self.tips.append(np.array(c[-1]))
            for side in (-1, 1):
                b = a + side * rng.uniform(0.3, 0.55)
                e = o.radius * rng.uniform(0.66, 0.80)
                s = o.radius * rng.uniform(0.19, 0.27)
                c.append(
                    [math.cos(b) * e, math.sin(b) * e, o.browse + depth * rng.uniform(0.2, 0.42)]
                )
                r.append([s, s, s * rng.uniform(0.7, 0.95)])
        for _ in range(4):
            a, d = rng.uniform(0, 2 * math.pi), o.radius * rng.uniform(0.08, 0.34)
            s = o.radius * rng.uniform(0.27, 0.37)
            v = s * rng.uniform(0.62, 0.8)
            c.append([math.cos(a) * d, math.sin(a) * d, o.height - v * rng.uniform(1.0, 1.35)])
            r.append([s, s, v])
            self.tips.append(np.array(c[-1]) - [0, 0, v * 0.3])
        self.c, self.r = np.array(c), np.array(r)

    def inside(self, p: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Depth under the surface of the union (relative, 1 at a centre) and the lobe it is in."""
        q = np.linalg.norm((p[:, None] - self.c) / self.r, axis=2)
        q += 0.16 * noise3(p * 1.1, self.o.seed)[:, None]
        k = q.argmin(1)
        return 1 - q[np.arange(len(p)), k], k

    def sample(self, count: int, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
        got, lobe = [], []
        total = 0
        while total < count:
            k = rng.choice(len(self.c), 4000, p=(v := self.r.prod(1) ** 0.72) / v.sum())
            p = (
                self.c[k]
                + unit(rng.normal(size=(4000, 3)))
                * rng.random((4000, 1)) ** 0.33
                * self.r[k]
                * 1.15
            )
            depth, near = self.inside(p)
            floor = self.o.browse + 0.28 * noise3(p * [0.8, 0.8, 0], self.o.seed + 5)
            keep = (depth > 0) & (p[:, 2] > floor)
            # Leaves live in the light: a shell, thinner below, with a few inside.
            keep &= rng.random(4000) < np.where(depth < 0.34, 1.0, 0.16)
            keep &= noise3(p * 1.5, self.o.seed + 9) > -0.42
            got.append(p[keep])
            lobe.append(near[keep])
            total += int(keep.sum())
        return np.concatenate(got)[:count], np.concatenate(lobe)[:count]


def poisson(p: np.ndarray, count: int) -> np.ndarray:
    """Farthest-point order: any prefix covers the crown evenly, so levels nest."""
    order = [0]
    d = np.linalg.norm(p - p[0], axis=1)
    for _ in range(min(count, len(p)) - 1):
        i = int(d.argmax())
        order.append(i)
        d = np.minimum(d, np.linalg.norm(p - p[i], axis=1))
    return np.array(order)


def skeleton(o: Oak, crown: Crown, targets: np.ndarray, rng) -> tuple[np.ndarray, np.ndarray]:
    pos: list[np.ndarray] = [np.zeros(3)]
    parent = [-1]

    def path(first: int, goal: np.ndarray, start_dir: np.ndarray, wobble: float) -> int:
        cur, d = first, unit(start_dir)
        for _ in range(80):
            to = goal - pos[cur]
            dist = float(np.linalg.norm(to))
            if dist < 0.3:
                break
            d = unit(d * 1.1 + to / dist * 0.36 + rng.normal(size=3) * wobble)
            pos.append(pos[cur] + d * 0.22)
            parent.append(cur)
            cur = len(pos) - 1
        return cur

    a = rng.uniform(0, 2 * math.pi)
    lean = np.array([math.cos(a), math.sin(a), 0]) * o.lean * o.fork * 1.6
    fork = path(0, np.array([0, 0, o.fork]) + lean, np.array([0, 0, 1.0]) - lean * 0.5, 0.10)
    for i, tip in enumerate(crown.tips):
        base = max(0, fork - int(rng.integers(0, 3)))
        out = unit(tip - pos[base]) * [1, 1, 0]
        rise = rng.uniform(0.55, 1.0) if i < o.limbs else 1.6
        path(base, tip, out + np.array([0, 0, rise]), 0.19)

    p = np.array(pos)
    par = list(parent)
    alive = np.ones(len(targets), bool)
    near = np.full(len(targets), 0)
    dist = np.full(len(targets), np.inf)
    fresh = 0
    for _ in range(60):
        d = np.linalg.norm(targets[:, None] - p[None, fresh:], axis=2)
        k = d.argmin(1)
        better = d[np.arange(len(targets)), k] < dist
        dist[better], near[better] = d[np.arange(len(targets)), k][better], k[better] + fresh
        alive &= dist > 0.30
        fresh = len(p)
        if not alive.any():
            break
        pull = np.zeros((len(p), 3))
        np.add.at(pull, near[alive], unit(targets[alive] - p[near[alive]]))
        grow = np.flatnonzero(np.linalg.norm(pull, axis=1) > 0.05)
        if not len(grow):
            break
        step = unit(unit(pull[grow]) + rng.normal(size=(len(grow), 3)) * 0.22 + [0, 0, 0.05])
        p = np.concatenate([p, p[grow] + step * 0.22])
        par += list(grow)
    return p, np.array(par)


def radii(p: np.ndarray, parent: np.ndarray, girth: float) -> np.ndarray:
    load = np.zeros(len(p))
    kids = np.bincount(parent[1:], minlength=len(p))
    load[kids == 0] = 1
    for i in range(len(p) - 1, 0, -1):
        load[parent[i]] += load[i]
    # Pipe model; the exponent makes the limbs of an old pruned tree thick.
    return np.maximum(girth * (load / load[0]) ** 0.46, 0.007)


def chains(parent: np.ndarray, r: np.ndarray, least: float) -> list[list[int]]:
    kids: dict[int, list[int]] = {}
    for i in range(1, len(parent)):
        if r[i] >= least:
            kids.setdefault(int(parent[i]), []).append(i)
    out, stack = [], [(0, -1)]
    while stack:
        node, before = stack.pop()
        line = [before] if before >= 0 else []
        while True:
            line.append(node)
            nxt = sorted(kids.get(node, []), key=lambda i: -r[i])
            stack += [(k, node) for k in nxt[1:]]
            if not nxt:
                break
            node = nxt[0]
        if len(line) > 1:
            out.append(line)
    return out


def tube(
    part: Part,
    line: np.ndarray,
    r: np.ndarray,
    sides: int,
    step: int,
    wind,
    ao,
    seed: int,
    trunk: bool,
) -> None:
    keep = sorted({*range(0, len(line), step), len(line) - 1})
    smooth = line.copy()
    smooth[1:-1] = (line[:-2] + line[1:-1] * 2 + line[2:]) / 4
    c, r, w, k = smooth[keep], r[keep], wind[keep], ao[keep]
    if trunk:
        # Root flare: two more rings by the ground, the first one buried.
        c = np.concatenate([[c[0] - [0, 0, 0.15]], [c[0] + [0, 0, 0.12]], c[1:]])
        r = np.concatenate([[r[0] * 1.75], [r[0] * 1.34], r[1:]])
        w, k = np.concatenate([w[:1], w]), np.concatenate([[k[0] * 0.55], k])
    d = unit(np.gradient(c, axis=0))
    side = np.cross(d[0], [0.31, 0.95, 0.07])
    frames = []
    for i in range(len(c)):
        side = unit(side - d[i] * np.dot(side, d[i]))
        frames.append((side, np.cross(d[i], side)))
    ang = np.linspace(0, 2 * math.pi, sides + 1)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    around = max(1, round(2 * math.pi * float(r.max()) / BARK_TILE_M * 2)) / 2
    p, n, uv, ww, col = [], [], [], [], []
    for i in range(len(c)):
        u, v = frames[i]
        out = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v
        # Twisted flutes, strong at the foot of the trunk.
        amount = (0.13 + 0.12 * math.exp(-length[i] * 1.6)) if trunk else 0.05
        flute = (
            1
            + amount * np.sin(3 * ang + seed + length[i] * 1.5)
            + 0.5 * amount * np.sin(5 * ang + seed * 2 - length[i])
        )
        p.append(c[i] + out * (r[i] * flute)[:, None])
        n.append(out)
        uv.append(
            np.stack([ang / (2 * math.pi) * around, np.full(sides + 1, length[i] / BARK_TILE_M)], 1)
        )
        ww.append(np.tile([[w[i], k[i]]], (sides + 1, 1)))
        # Lichen greys the limbs; the foot takes the colour of the soil.
        soil = math.exp(-max(0.0, float(c[i][2])) * 5) if trunk else 0.0
        col.append(
            np.tile(
                BARK_TINT * (1 - soil * 0.3) * [1 + soil * 0.25, 1, 1 - soil * 0.2], (sides + 1, 1)
            )
        )
    tris = []
    m = sides + 1
    for i in range(len(c) - 1):
        for j in range(sides):
            a, b = i * m + j, i * m + j + 1
            tris += [(a, b, b + m), (a, b + m, a + m)]
    part.add(
        np.concatenate(p),
        np.concatenate(n),
        np.concatenate(uv),
        np.concatenate(col),
        np.concatenate(ww),
        tris,
    )


class Shade:
    """Sky seen through the leaves: march a density grid towards directions of the upper dome."""

    def __init__(self, leaves: np.ndarray) -> None:
        self.cell = 0.35
        self.lo = leaves.min(0) - 1.5
        shape = np.ceil((leaves.max(0) + 1.5 - self.lo) / self.cell).astype(int)
        self.grid = np.zeros(shape)
        i = ((leaves - self.lo) / self.cell).astype(int)
        np.add.at(self.grid, tuple(i.T), 1.0)
        self.grid /= np.percentile(self.grid[self.grid > 0], 80)

    def at(self, p: np.ndarray) -> np.ndarray:
        total, weight = np.zeros(len(p)), 0.0
        for i in range(40):
            z = 1 - (i + 0.5) / 40 * 1.35
            a = i * 2.399963
            s = math.sqrt(max(0, 1 - z * z))
            d = np.array([math.cos(a) * s, math.sin(a) * s, z])
            tau = np.zeros(len(p))
            for k in range(1, 14):
                q = ((p + d * k * 0.32 - self.lo) / self.cell).astype(int)
                ok = ((q >= 0) & (q < self.grid.shape)).all(1)
                tau[ok] += self.grid[tuple(q[ok].T)]
            w = 0.35 + max(0.0, z)
            total += w * np.exp(-0.42 * tau) * (1.0 if z > 0 else 0.45)
            weight += w
        return total / weight


def cards(
    part: Part, p, lobe, crown: Crown, shade: np.ndarray, size: float, row: int, seed: int, wind
) -> None:
    rng = np.random.default_rng(seed)
    o = crown.o
    middle = np.array([0, 0, o.browse + (o.height - o.browse) * 0.25])
    mass = unit((p - crown.c[lobe]) / crown.r[lobe] ** 1.5)
    dome = unit((p - middle) * [1, 1, 1.5])
    outward = unit(mass * 0.62 + dome * 0.38)
    for i in range(len(p)):
        # The card stands on its twig, half turned to the outside, with its leaves up and out.
        grow = unit(outward[i] * 0.9 + rng.normal(size=3) * 0.55 + [0, 0, 0.30])
        face = unit(rng.normal(size=3) * 0.55 + outward[i] * 1.0 + [0, 0, 0.25])
        side = unit(np.cross(grow, face))
        s = size * rng.uniform(0.78, 1.25)
        q = np.array([[-0.5, -0.42], [0.5, -0.42], [0.5, 0.58], [-0.5, 0.58]])
        q[:, 0] *= rng.choice([-1, 1])
        v = p[i] + (side[None] * q[:, :1] + grow[None] * q[:, 1:]) * s
        # A flat card lies about its light; these normals follow the mass it belongs to.
        n = unit(
            outward[i]
            + 0.55 * unit(v - crown.c[lobe[i]])
            + 0.25
            * unit(np.cross(side, grow))[None]
            * np.sign(np.dot(np.cross(side, grow), outward[i]))
        )
        column = int(rng.integers(0, 2))
        uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1.0]]) * 0.5 + [
            column * 0.5,
            0.5 if row == 0 else 0.0,
        ]
        warm = rng.uniform(-1, 1)
        tint = (
            np.array([0.80, 0.80, 0.80])
            * rng.uniform(0.86, 1.12)
            * [1 + 0.07 * warm, 1, 1 - 0.10 * warm]
        )
        w = np.stack([np.clip(wind[i] + q[:, 1] * 0.12, 0, 1), np.full(4, shade[i])], 1)
        # Front face towards the outside, so that nobody sees a normal turned to the trunk.
        front = np.dot(np.cross(v[1] - v[0], v[2] - v[0]), outward[i]) > 0
        part.add(
            v, n, uv, tint[None], w, [(0, 1, 2), (0, 2, 3)] if front else [(0, 2, 1), (0, 3, 2)]
        )


def bend(p: np.ndarray, o: Oak) -> np.ndarray:
    """0 at the foot, 1 at the outermost leaves; the trunk hardly moves."""
    up = np.clip((p[:, 2] - o.fork) / (o.height - o.fork), 0, 1)
    out = np.clip(np.linalg.norm(p[:, :2], axis=1) / o.radius, 0, 1)
    return np.clip(0.55 * up + 0.5 * out**1.5, 0, 1) ** 1.3


def make(name: str, o: Oak) -> list[bpy.types.Object]:
    rng = np.random.default_rng(o.seed)
    crown = Crown(o, rng)
    pool, lobe = crown.sample(9000, rng)
    order = poisson(pool, 2150)
    pool, lobe = pool[order], lobe[order]
    p, parent = skeleton(o, crown, pool[:1100], rng)
    r = radii(p, parent, o.girth)
    shade = Shade(pool)
    leaf_ao = np.clip(0.34 + 1.05 * shade.at(pool), 0, 1)
    wood_ao = np.clip(0.34 + 1.0 * shade.at(p), 0, 1)
    wood_wind = bend(p, o)
    out = []
    levels = (
        # least radius, sides (trunk, limb, branch, twig), ring step, budget, cards, size, row, wood
        (0.016, (11, 7, 4, 3), 3, 5950, 2120, 0.74, 0, 1720),
        (0.035, (8, 5, 3, 3), 4, 2100, 740, 1.30, 1, 640),
        (0.060, (6, 4, 3, 3), 6, 700, 250, 2.05, 1, 210),
    )
    for level, (least, sides, step, budget, count, size, row, most) in enumerate(levels):
        wood, leaves = Part("oak_bark"), Part("oak_leaf")
        lines = chains(parent, r, least)
        lines[1:] = sorted(lines[1:], key=lambda line: -r[line[1]] * len(line) ** 0.5)
        for k, line in enumerate(lines):
            if k and (len(line) < 4 or sum(len(t) for t in wood.tris) > most - 40):
                continue
            i = np.array(line)
            rr = r[i].copy()
            if k:
                rr[0] = rr[1]  # a branch leaves its parent with its own girth
            big = rr.max()
            s = (
                sides[0]
                if k == 0
                else sides[1]
                if big > 0.12
                else sides[2]
                if big > 0.05
                else sides[3]
            )
            tube(
                wood,
                p[i],
                rr,
                s,
                step if k else max(1, step - 1),
                wood_wind[i],
                wood_ao[i],
                o.seed + k,
                k == 0,
            )
        used = sum(len(t) for t in wood.tris)
        count = min(count, (budget - used) // 2)
        cards(
            leaves,
            pool[:count],
            lobe[:count],
            crown,
            leaf_ao[:count],
            size,
            row,
            o.seed * 7 + level,
            bend(pool[:count], o),
        )
        out.append(build(f"{name}_LOD{level}", [wood, leaves], {"oak_leaf"}))
        print(
            f" wood {used}, cards {count}, occlusion {np.percentile(leaf_ao, [5, 50, 95]).round(2)}"
        )
    return out


VIEWS, CELL = 8, 128
ELEVATIONS = (8.0, 42.0)


def impostors(
    trees: dict[str, bpy.types.Object], images: dict[str, str], out: Path
) -> dict[str, float]:
    """Atlas of 8 azimuths (columns) x 2 elevations x 4 trees (rows), orthographic."""
    sc = bpy.context.scene
    rows = len(trees) * len(ELEVATIONS)
    color, normal = (
        np.zeros((rows * CELL, VIEWS * CELL, 4)),
        np.zeros((rows * CELL, VIEWS * CELL, 4)),
    )
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = "ORTHO"
    sides = {}
    for ob in bpy.data.objects:
        ob.hide_render = True
    for t, (name, src) in enumerate(trees.items()):
        co = np.empty(len(src.data.vertices) * 3, np.float32)
        src.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        side = float(
            round(max(2 * np.linalg.norm(co[:, :2], axis=1).max(), co[:, 2].max()) * 1.03, 2)
        )
        sides[name] = round(side, 2)
        middle = side / 2 - 0.02 * side
        for kind, sheet in (("albedo", color), ("normal", normal)):
            copies = []
            mesh = src.data.copy()
            for v in range(VIEWS):
                ob = bpy.data.objects.new(f"v{v}", mesh)
                # Turning the tree by -a shows what a camera at +a sees (a from glTF +z to +x).
                ob.rotation_euler = (0, 0, -v * 2 * math.pi / VIEWS)
                ob.location = ((v - (VIEWS - 1) / 2) * side, 0, 0)
                sc.collection.objects.link(ob)
                copies.append(ob)
            flat_material(copies[0], kind, images)
            cam.data.ortho_scale = VIEWS * side
            for e, elevation in enumerate(ELEVATIONS):
                el = math.radians(elevation)
                cam.location = (0, -60 * math.cos(el), middle + 60 * math.sin(el))
                cam.rotation_euler = (math.pi / 2 - el, 0, 0)
                px = render_flat(
                    str(out / "tmp_i.png"), VIEWS * CELL, CELL, raw=kind == "normal", samples=32
                )
                y = (t * len(ELEVATIONS) + e) * CELL
                sheet[y : y + CELL] = np.hstack([dilate(c, 8) for c in np.hsplit(px, VIEWS)])
            for ob in copies:
                bpy.data.objects.remove(ob)
    v = unit(normal[..., :3] * 2 - 1)
    # Blender object axes → glTF: (x, z, -y).
    normal[..., :3] = np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1) * 0.5 + 0.5
    normal[..., 3] = 1
    save_png(str(out / "oak_impostor_color.png"), color)
    save_raw(str(out / "oak_impostor_color.rgba"), color)
    save_png(str(out / "oak_impostor_normal.png"), normal)
    save_raw(str(out / "oak_impostor_normal.rgba"), normal)
    return sides


def main() -> None:
    a = script_args()
    reset()
    trees = {}
    for name, oak in OAKS.items():
        if a.get("only", name[-1]) == name[-1]:
            trees[name] = make(name, oak)[0]
    export(a["out"])
    if "impostors" in a:
        out = Path(a["impostors"])
        out.mkdir(parents=True, exist_ok=True)
        images = {"oak_leaf": f"{a['atlas']}/oak_leaf_color.png", "oak_bark": a["bark"]}
        print("IMPOSTOR_SIDE_M", impostors(trees, images, out))


main()
