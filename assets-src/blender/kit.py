"""Shared geometry kit of the Blender asset scripts (ADR 0003, layer 2).

Every piece is described once per level of detail with the builder below; the kit then welds the
vertices, bakes ambient occlusion by casting rays against the piece itself (mathutils BVH), adds a
restrained tint and dust, and writes a plain GLB that `build.ts` compresses.

Axes are those of the scene, not Blender's: +X west, +Y up, +Z north, 1 unit = 1 m. Nothing here is
random: the same input gives the same bytes.
"""

from __future__ import annotations

import json
import math
import os
import struct
import sys
import zlib
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

import detail

LODS = (0, 1, 2)
# With VEGA_CENSUS set to a level, its triangles per line of the piece script, to find where a budget goes.
CENSUS: dict[str, int] | None = {} if os.environ.get("VEGA_CENSUS") else None


# --------------------------------------------------------------------------------------------- io
def script_args() -> dict[str, str]:
    """`-- --dims d.json --out x.glb` as a dict (Blender keeps everything after `--`)."""
    rest = sys.argv[sys.argv.index("--") + 1 :]
    return {rest[i].removeprefix("--"): rest[i + 1] for i in range(0, len(rest), 2)}


class Dims:
    """Dimensions exported by `inputs.ts`; an unknown key is an error, never a default."""

    def __init__(self, path: str) -> None:
        self._d = json.loads(Path(path).read_text(encoding="utf-8"))["values"]

    def __getitem__(self, key: str) -> float:
        return float(self._d[key])


# ------------------------------------------------------------------------------------------- maths
def v3(p) -> np.ndarray:
    return np.asarray(p, dtype=np.float64)


def unit(v) -> np.ndarray:
    v = v3(v)
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-12 else v3((0, 1, 0))


def lerp(a, b, t: float) -> np.ndarray:
    return v3(a) * (1 - t) + v3(b) * t


def fillet(points, radius: float, n: int = 4) -> list[np.ndarray]:
    """Rounds the inner corners of a polyline with `n` steps, as a bent pipe or cable."""
    pts = [v3(p) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        r = min(radius, 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(c - b))
        p, q = b + unit(a - b) * r, b + unit(c - b) * r
        for k in range(n + 1):
            t = k / n
            out.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t)
    out.append(pts[-1])
    return out


def sag(a, b, drop: float, n: int = 8) -> list[np.ndarray]:
    """Hanging cable between two points (parabola, `drop` metres at mid-span)."""
    return [lerp(a, b, k / n) - v3((0, 4 * drop * (k / n) * (1 - k / n), 0)) for k in range(n + 1)]


# Profiles for `extrude`, as (u, v) points.
def p_rect(w: float, h: float) -> list[tuple[float, float]]:
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]


def p_angle(w: float, t: float) -> list[tuple[float, float]]:
    """Rolled angle: corner at the origin, legs along +u and +v."""
    return [(0, 0), (w, 0), (w, t), (t, t), (t, w), (0, w)]


def p_channel(w: float, h: float, t: float) -> list[tuple[float, float]]:
    """Channel: web on v = 0, flanges towards +v."""
    a = w / 2
    return [(-a, 0), (a, 0), (a, h), (a - t, h), (a - t, t), (-a + t, t), (-a + t, h), (-a, h)]


def p_ibeam(b: float, h: float, tf: float, tw: float) -> list[tuple[float, float]]:
    x, y, w = b / 2, h / 2, tw / 2
    return [
        (-x, -y), (x, -y), (x, -y + tf), (w, -y + tf), (w, y - tf), (x, y - tf),
        (x, y), (-x, y), (-x, y - tf), (-w, y - tf), (-w, -y + tf), (-x, -y + tf),
    ]  # fmt: skip


def p_tube(w: float, h: float, r: float) -> list[tuple[float, float]]:
    """Square hollow section seen from outside, with chamfered corners."""
    x, y = w / 2, h / 2
    return [(-x + r, -y), (x - r, -y), (x, -y + r), (x, y - r), (x - r, y), (-x + r, y), (-x, y - r), (-x, -y + r)]


def p_trapezoid(width: float, pitch: float, depth: float, flank: float = 0.22) -> list[tuple[float, float]]:
    """Open profile of trapezoidal sheet: u along the wall, v outwards from 0 to `depth`."""
    n = max(1, round(width / pitch))
    p = width / n
    f = flank * p
    crest = (p - 2 * f) / 2
    pts: list[tuple[float, float]] = [(0.0, 0.0)]
    for i in range(n):
        x = i * p
        pts += [(x + crest / 2, 0), (x + crest / 2 + f, depth), (x + 1.5 * crest + f, depth), (x + 1.5 * crest + 2 * f, 0)]
    pts.append((width, 0.0))
    return [(a - width / 2, b) for a, b in pts]


# ----------------------------------------------------------------------------------------- builder
class Builder:
    """Collects the triangles of one level of detail, grouped by material name."""

    def __init__(self, lod: int) -> None:
        self.lod = lod
        self.mats: dict[str, list[tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]]] = {}
        self.stack = [np.eye(4)]
        self.shade = 1.0

    # -- placement
    @contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, rot_y=0.0, rot_x=0.0, rot_z=0.0, scale=(1, 1, 1)):
        """Places what is drawn inside: scale (mirroring allowed), rotations (degrees), offset."""
        m = np.eye(4)
        m[0, 0], m[1, 1], m[2, 2] = scale
        for ang, (i, j) in ((rot_x, (1, 2)), (rot_y, (2, 0)), (rot_z, (0, 1))):
            if ang:
                c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
                r = np.eye(4)
                r[i, i] = r[j, j] = c
                r[i, j], r[j, i] = -s, s
                m = r @ m
        m[:3, 3] = (x, y, z)
        self.stack.append(self.stack[-1] @ m)
        try:
            yield
        finally:
            self.stack.pop()

    @contextmanager
    def tone(self, k: float):
        """Multiplies the tint of what is drawn inside: small batch-to-batch differences."""
        old, self.shade = self.shade, self.shade * k
        try:
            yield
        finally:
            self.shade = old

    def add(self, mat: str, pos, nor, idx, uv=None, tint=1.0) -> None:
        if len(idx) == 0:
            return
        if mat not in detail.MATERIALS:
            raise KeyError(f"material {mat!r} is not in the contract")
        m = self.stack[-1]
        p = np.asarray(pos, dtype=np.float64) @ m[:3, :3].T + m[:3, 3]
        n = np.asarray(nor, dtype=np.float64) @ m[:3, :3].T
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        i = np.asarray(idx, dtype=np.int64).reshape(-1, 3)
        cr = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]])
        keep = np.linalg.norm(cr, axis=1) > 1e-10
        i, cr = i[keep], cr[keep]
        flip = np.einsum("ij,ij->i", cr, n[i].sum(axis=1)) < 0
        i[flip] = i[flip][:, ::-1]
        t = np.broadcast_to(np.asarray(tint, dtype=np.float64) * self.shade, (len(p),)).copy()
        u = np.zeros((len(p), 2)) if uv is None else np.asarray(uv, dtype=np.float64)
        self.mats.setdefault(mat, []).append((p, n, u, t, i))
        if CENSUS is not None and self.lod == int(os.environ["VEGA_CENSUS"]):
            fr = sys._getframe(1)
            while fr.f_code.co_filename == __file__ and fr.f_back:
                fr = fr.f_back
            who = f"{fr.f_code.co_name}:{fr.f_lineno}"
            CENSUS[who] = CENSUS.get(who, 0) + len(i)

    # -- primitives
    def box(self, mat, lo, hi, bevel=0.0, skip="", cuts=None, tint=1.0) -> None:
        """Box with rounded-looking edges: the chamfer shares the normals of the flat faces.

        `skip` lists hidden faces ("y- x+"), `cuts` adds subdivisions ({"y": [0.3, 1.0]}, absolute)
        where the baked shading needs them.
        """
        lo, hi = np.minimum(v3(lo), v3(hi)), np.maximum(v3(lo), v3(hi))
        sk = set(skip.split())
        b = min(bevel, 0.45 * float((hi - lo).min()))
        ax = []
        for k, name in enumerate("xyz"):
            a = lo[k] + (0 if f"{name}-" in sk else b)
            z = hi[k] - (0 if f"{name}+" in sk else b)
            mid = sorted(c for c in (cuts or {}).get(name, []) if a + 1e-4 < c < z - 1e-4)
            ax.append(np.array([a, *mid, z]))
        pos: list = []
        nor: list = []
        idx: list = []
        faces = [(k, s) for k in range(3) for s in (-1, 1) if f"{'xyz'[k]}{'-' if s < 0 else '+'}" not in sk]

        def plane(k, s):
            return lo[k] if s < 0 else hi[k]

        def end(k, s):
            return ax[k][0] if s < 0 else ax[k][-1]

        for k, s in faces:
            i, j = [q for q in range(3) if q != k]
            base = len(pos)
            for a in ax[i]:
                for c in ax[j]:
                    p = [0.0] * 3
                    p[k], p[i], p[j] = plane(k, s), a, c
                    pos.append(p)
                    nor.append([s if q == k else 0 for q in range(3)])
            nj = len(ax[j])
            for a in range(len(ax[i]) - 1):
                for c in range(nj - 1):
                    o = base + a * nj + c
                    idx += [(o, o + 1, o + nj + 1), (o, o + nj + 1, o + nj)]
        if b > 0:
            for a in range(len(faces)):
                for c in range(a + 1, len(faces)):
                    (k, s), (l, t) = faces[a], faces[c]
                    if k == l:
                        continue
                    m = 3 - k - l
                    base = len(pos)
                    for e in ax[m]:
                        p, q = [0.0] * 3, [0.0] * 3
                        p[k], p[l], p[m] = plane(k, s), end(l, t), e
                        q[k], q[l], q[m] = end(k, s), plane(l, t), e
                        pos += [p, q]
                        nor += [[s if w == k else 0 for w in range(3)], [t if w == l else 0 for w in range(3)]]
                    for e in range(len(ax[m]) - 1):
                        o = base + 2 * e
                        idx += [(o, o + 1, o + 3), (o, o + 3, o + 2)]
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        tri = [(0, sx), (1, sy), (2, sz)]
                        if any(f not in faces for f in tri):
                            continue
                        base = len(pos)
                        for k, s in tri:
                            p = [end(0, sx), end(1, sy), end(2, sz)]
                            p[k] = plane(k, s)
                            pos.append(p)
                            nor.append([s if w == k else 0 for w in range(3)])
                        idx.append((base, base + 1, base + 2))
        self.add(mat, pos, nor, idx, tint=tint)

    def quad(self, mat, a, b, c, d, normal=None, uv=None, tint=1.0, both=False) -> None:
        p = [v3(a), v3(b), v3(c), v3(d)]
        n = unit(np.cross(p[1] - p[0], p[3] - p[0])) if normal is None else unit(normal)
        self.add(mat, p, [n] * 4, [(0, 1, 2), (0, 2, 3)], uv, tint)
        if both:
            self.add(mat, p, [-n] * 4, [(0, 1, 2), (0, 2, 3)], uv, tint)

    def lathe(self, mat, base, axis, prof, seg, sharp=35.0, tint=1.0, phase=0.0) -> None:
        """Surface of revolution of `prof` = [(radius, height), ...] around `axis` from `base`."""
        w = unit(axis)
        ref = v3((0, 1, 0)) if abs(w[1]) < 0.9 else v3((1, 0, 0))
        t1 = unit(np.cross(ref, w))
        t2 = np.cross(w, t1)
        ang = (np.arange(seg) + phase) * 2 * math.pi / seg
        ring = np.outer(np.cos(ang), t1) + np.outer(np.sin(ang), t2)
        pr = [(float(r), float(h)) for r, h in prof]
        seg_n = []
        for (r0, h0), (r1, h1) in zip(pr, pr[1:]):
            ln = math.hypot(r1 - r0, h1 - h0) or 1.0
            seg_n.append(((h1 - h0) / ln, -(r1 - r0) / ln))
        cos_s = math.cos(math.radians(sharp))

        def joint(i, k):  # normal of segment i at its end k (0 start, 1 end)
            j = i + (1 if k else -1)
            n = seg_n[i]
            if 0 <= j < len(seg_n) and n[0] * seg_n[j][0] + n[1] * seg_n[j][1] > cos_s:
                n = (n[0] + seg_n[j][0], n[1] + seg_n[j][1])
            ln = math.hypot(*n)
            return n[0] / ln, n[1] / ln

        o = v3(base)
        pos, nor, idx = [], [], []
        for i in range(len(seg_n)):
            off = len(pos) * seg
            for k in (0, 1):
                r, h = pr[i + k]
                nr, nh = joint(i, k)
                pos.append(o + w * h + ring * r)
                nor.append(ring * nr + w * nh)
            for s in range(seg):
                t = (s + 1) % seg
                idx += [(off + s, off + t, off + seg + t), (off + s, off + seg + t, off + seg + s)]
        self.add(mat, np.concatenate(pos), np.concatenate(nor), idx, tint=tint)

    def cyl(self, mat, p0, p1, r0, r1=None, seg=12, caps=(True, True), bevel=0.0, tint=1.0) -> None:
        r1 = r0 if r1 is None else r1
        d = v3(p1) - v3(p0)
        ln = float(np.linalg.norm(d))
        b = min(bevel, 0.4 * ln, 0.5 * max(min(r0, r1), 1e-6))
        prof = []
        if caps[0]:
            prof += [(0, 0), (r0 - b, 0)]
        prof += [(r0, b if caps[0] else 0), (r1, ln - (b if caps[1] else 0))]
        if caps[1]:
            prof += [(r1 - b, ln), (0, ln)]
        clean = [prof[0]] + [q for p, q in zip(prof, prof[1:]) if math.dist(p, q) > 1e-7]
        self.lathe(mat, p0, d, clean, seg, tint=tint, sharp=50.0 if b > 0 else 35.0)

    def extrude(self, mat, p0, p1, prof, u=None, v=(0, 1, 0), closed=True, caps=(False, False), sharp=35.0, both=False, tint=1.0, steps=1) -> None:  # noqa: E501
        """Sweeps a (u, v) profile from `p0` to `p1`; `u`/`v` are the profile axes in space."""
        a, e = v3(p0), v3(p1)
        d = unit(e - a)
        if u is None:
            vv = v3(v) - d * float(np.dot(v3(v), d))
            if np.linalg.norm(vv) < 1e-6:
                vv = v3((1, 0, 0)) - d * d[0]
            vv = unit(vv)
            uu = np.cross(vv, d)
        else:
            uu, vv = unit(u), unit(v)
        pts = [v3((x, y, 0)) for x, y in prof]
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1])) if closed else 1.0
        n = len(pts)
        edges = [(i, (i + 1) % n) for i in range(n if closed else n - 1)]
        en = []
        for i, j in edges:
            g = pts[j] - pts[i]
            m = unit((g[1], -g[0], 0)) * (1 if area > 0 else -1)
            en.append(m if closed else -m)
        cos_s = math.cos(math.radians(sharp))
        ts = np.linspace(0, 1, steps + 1)
        pos, nor, idx = [], [], []
        for k, (i, j) in enumerate(edges):
            na = nb = en[k]
            if closed or k > 0:
                o = en[k - 1]
                if float(np.dot(o, en[k])) > cos_s:
                    na = unit(o + en[k])
            if closed or k < len(edges) - 1:
                o = en[(k + 1) % len(edges)]
                if float(np.dot(o, en[k])) > cos_s:
                    nb = unit(o + en[k])
            base = len(pos)
            for t in ts:
                c = a * (1 - t) + e * t
                pos += [c + uu * pts[i][0] + vv * pts[i][1], c + uu * pts[j][0] + vv * pts[j][1]]
                nor += [uu * na[0] + vv * na[1], uu * nb[0] + vv * nb[1]]
            for s in range(steps):
                b = base + 2 * s
                idx += [(b, b + 1, b + 3), (b, b + 3, b + 2)]
        self.add(mat, pos, nor, idx, tint=tint)
        if both:
            self.add(mat, pos, [-x for x in nor], idx, tint=tint)
        if closed and any(caps):
            tris = tessellate_polygon([[Vector((float(p[0]), float(p[1]), 0)) for p in pts]])
            for on, c, s in ((caps[0], a, -1), (caps[1], e, 1)):
                if on:
                    self.add(mat, [c + uu * p[0] + vv * p[1] for p in pts], [d * s] * n, tris, tint=tint)

    def tube(self, mat, pts, r, seg=6, caps=False, tint=1.0) -> None:
        """Pipe or cable of constant radius along a polyline, with smooth joints."""
        p = [v3(q) for q in pts]
        p = [p[0]] + [b for a, b in zip(p, p[1:]) if np.linalg.norm(b - a) > 1e-6]
        dirs = [unit(b - a) for a, b in zip(p, p[1:])]
        tang = [dirs[0]] + [unit(a + b) for a, b in zip(dirs, dirs[1:])] + [dirs[-1]]
        ref = v3((0, 1, 0)) if abs(tang[0][1]) < 0.9 else v3((1, 0, 0))
        t1 = unit(np.cross(ref, tang[0]))
        ang = (np.arange(seg) + 0.5) * 2 * math.pi / seg
        pos, nor, idx = [], [], []
        for k, (c, t) in enumerate(zip(p, tang)):
            t1 = unit(t1 - t * float(np.dot(t1, t)))
            t2 = np.cross(t, t1)
            ring = np.outer(np.cos(ang), t1) + np.outer(np.sin(ang), t2)
            pos.append(c + ring * r)
            nor.append(ring)
            if k:
                o = (k - 1) * seg
                for s in range(seg):
                    q = (s + 1) % seg
                    idx += [(o + s, o + q, o + seg + q), (o + s, o + seg + q, o + seg + s)]
        self.add(mat, np.concatenate(pos), np.concatenate(nor), idx, tint=tint)
        if caps:
            self.cyl(mat, p[0], p[0] - dirs[0] * 0.002, r, seg=seg, caps=(False, True))
            self.cyl(mat, p[-1], p[-1] + dirs[-1] * 0.002, r, seg=seg, caps=(False, True))

    def torus(self, mat, centre, axis, radius, r, seg=16, sides=6, tint=1.0) -> None:
        prof = [
            (radius + r * math.cos(a), r * math.sin(a))
            for a in (2 * math.pi * k / sides for k in range(sides + 1))
        ]
        self.lathe(mat, centre, axis, prof, seg, sharp=100.0, tint=tint)

    def dome(self, mat, centre, axis, r, seg=12, rings=4, tint=1.0) -> None:
        prof = [(r * math.cos(a), r * math.sin(a)) for a in (math.pi / 2 * k / rings for k in range(rings + 1))]
        self.lathe(mat, centre, axis, prof, seg, sharp=100.0, tint=tint)

    def bolt(self, mat, p, axis, r=0.012, h=0.01) -> None:
        self.cyl(mat, p, v3(p) + unit(axis) * h, r, seg=6, caps=(False, True))

    def grid(self, mat, origin, du, dv, nu=1, nv=1, tint=1.0, normal=None) -> None:
        """Flat rectangle split in nu x nv cells, for smooth baked shading on large surfaces."""
        o, a, b = v3(origin), v3(du), v3(dv)
        n = unit(np.cross(a, b)) if normal is None else unit(normal)
        pos = [o + a * i / nu + b * j / nv for i in range(nu + 1) for j in range(nv + 1)]
        w = nv + 1
        idx = []
        for i in range(nu):
            for j in range(nv):
                q = i * w + j
                idx += [(q, q + 1, q + w + 1), (q, q + w + 1, q + w)]
        self.add(mat, pos, [n] * len(pos), idx, tint=tint)

    # -- assemblies used by several pieces
    def small_transformer(self, x0, x1, z0, z1, y0, y1, fin=0.14, faces="x- z- z+") -> None:
        """Hermetic oil transformer with corrugated walls; fins stand proud of the tank on `faces`.

        30 kV goes out through separable elbow connectors (see `elbow`), so nothing live is exposed.
        """
        f = self.lod == 0
        a0, a1 = x0 + (fin if "x-" in faces else 0), x1 - (fin if "x+" in faces else 0)
        c0, c1 = z0 + (fin if "z-" in faces else 0), z1 - (fin if "z+" in faces else 0)
        if self.lod == 2:
            self.box("painted-dark", (x0, y0, z0), (x1, y1, z1), skip="y-", tint=0.85)
            return
        self.box("painted-dark", (a0, y0, c0), (a1, y1 - 0.06, c1), bevel=0.01 if f else 0, tint=0.8)
        self.box("painted-dark", (a0 - 0.03, y1 - 0.06, c0 - 0.03), (a1 + 0.03, y1, c1 + 0.03), bevel=0.005 if f else 0)
        for x in (a0 + 0.12, a1 - 0.12):
            self.box("dark-metal", (x - 0.05, y0 - 0.09, c0 + 0.02), (x + 0.05, y0, c1 - 0.02), skip="y- y+")
        ya, yb = y0 + 0.08, y1 - 0.14
        for face in faces.split():
            lo, hi = (a0, a1) if face[0] == "z" else (c0, c1)
            n = max(2, round((hi - lo - 0.10) / (0.058 if f else 0.19)))
            for k in range(n):
                m = lo + 0.05 + (hi - lo - 0.10) * (k + 0.5) / n
                t = 0.007 if f else 0.035
                if face[0] == "z":
                    q = (z0, c0) if face == "z-" else (c1, z1)
                    self.box("painted-dark", (m - t, ya, q[0]), (m + t, yb, q[1]), skip="z+" if face == "z-" else "z-")
                else:
                    q = (x0, a0) if face == "x-" else (a1, x1)
                    self.box("painted-dark", (q[0], ya, m - t), (q[1], yb, m + t), skip="x+" if face == "x-" else "x-")

    def elbow(self, x, y, z, path, r=0.024) -> None:
        """Separable 30 kV elbow connector on a bushing well at (x, y, z), its cable following `path`."""
        f = self.lod == 0
        if self.lod == 2:
            return
        self.cyl("dark-metal", (x, y, z), (x, y + 0.05, z), 0.055, seg=10 if f else 5, caps=(False, False))
        self.cyl("rubber", (x, y + 0.05, z), (x, y + 0.26, z), 0.042, seg=10 if f else 5, bevel=0.012 if f else 0)
        p0 = v3((x, y + 0.19, z))
        d = unit(v3(path[0]) - p0)
        self.cyl("rubber", p0, p0 + d * 0.15, 0.038, 0.030, seg=10 if f else 5)
        self.tube("rubber", fillet([p0 + d * 0.12, *path], 0.09, 3 if f else 1), r, 7 if f else 4)

    def angle(self, p0, p1, w, n, off=0.0, mat="galvanised-steel", far=False) -> None:
        """Lattice member on a face of normal `n`: rolled angle, one leg flat, the other inwards.

        Coarser levels use a closed prism, then a two-sided strip, of the same apparent width.
        `far` asks for the prism also up close, for members well above eye level.
        """
        p0, p1, n = v3(p0), v3(p1), unit(n)
        dr = unit(p1 - p0)
        u = unit(np.cross(n, dr))
        p0, p1 = p0 - n * off, p1 - n * off
        if self.lod == 0 and not far:
            self.extrude(mat, p0, p1, [(a - w / 2, c) for a, c in p_angle(w, max(0.008, w * 0.11))], u=u, v=-n)
        elif self.lod < 2:
            self.extrude(mat, p0, p1, [(-w / 2, 0), (w / 2, 0), (-w / 2, w * 0.8)], u=u, v=-n)
        else:
            a = u * w * 0.7
            self.quad(mat, p0 - a, p0 + a, p1 + a, p1 - a, n, both=True)

    def leg(self, p0, p1, w, mat="galvanised-steel") -> None:
        """Corner leg of a lattice column on its +X +Z corner, the angle opening inwards."""
        prof = p_angle(w, w * 0.11) if self.lod == 0 else [(0, 0), (w, 0), (0, w)]
        self.extrude(mat, p0, p1, prof, u=(-1, 0, 0), v=(0, 0, -1))

    def insulator(self, p0, p1, core, shed, sheds, seg, mat="porcelain", alternate=True) -> None:
        """Shedded insulator: alternating long and short sheds, sloped on top, undercut below."""
        d = v3(p1) - v3(p0)
        ln = float(np.linalg.norm(d))
        if self.lod == 2 or sheds == 0:
            self.cyl(mat, p0, p1, (core + shed) / 2, seg=max(4, seg), caps=(False, False))
            return
        prof = [(core, 0.0)]
        pitch = ln / sheds
        for k in range(sheds):
            r = shed if (k % 2 == 0 or not alternate) else core + (shed - core) * 0.62
            h = (k + 0.5) * pitch
            prof += [(r, h - pitch * 0.12), (core, h + pitch * 0.42)]
        prof.append((core, ln))
        self.lathe(mat, p0, d, prof, seg, sharp=20.0)

    def louvre(self, x0, x1, y0, y1, z, n, depth=0.03, mat="dark-metal", frame="painted-steel", fr=0.03) -> None:
        """Weather louvre on a wall facing -Z at `z`: frame, dark recess and sloped blades."""
        if self.lod == 2:
            self.quad(mat, (x0, y0, z - 0.004), (x1, y0, z - 0.004), (x1, y1, z - 0.004), (x0, y1, z - 0.004), (0, 0, -1))
            return
        for a, b, c, d in ((x0, x1, y0, y0 + fr), (x0, x1, y1 - fr, y1), (x0, x0 + fr, y0 + fr, y1 - fr), (x1 - fr, x1, y0 + fr, y1 - fr)):
            self.box(frame, (a, c, z - depth), (b, d, z), skip="z+")
        self.quad(mat, (x0 + fr, y0 + fr, z - 0.002), (x1 - fr, y0 + fr, z - 0.002), (x1 - fr, y1 - fr, z - 0.002), (x0 + fr, y1 - fr, z - 0.002), (0, 0, -1), tint=0.45)
        if self.lod == 1:
            n = max(3, n // 3)
        h = (y1 - y0 - 2 * fr) / n
        for k in range(n):
            y = y0 + fr + k * h
            self.quad(mat, (x0 + fr, y, z - depth), (x1 - fr, y, z - depth), (x1 - fr, y + h * 1.05, z - 0.004), (x0 + fr, y + h * 1.05, z - 0.004), (0, 0.6, -0.8))

    def door(self, x0, x1, y0, y1, z, hinge="x+", mat="painted-steel", vents=(), field=True, handle=True, hinges=3, t=0.024) -> None:
        """Sheet-steel door leaf on a wall facing -Z; its outer face is `t` proud of `z`.

        The dark gap around it comes from what is behind. `vents` lists louvre bands as (y0, y1, n).
        """
        g = 0.008
        if self.lod == 2:
            self.quad(mat, (x0 + g, y0, z - t), (x1 - g, y0, z - t), (x1 - g, y1, z - t), (x0 + g, y1, z - t), (0, 0, -1))
            for a, c, _ in vents:
                self.quad("dark-metal", (x0 + 0.06, a, z - t - 0.004), (x1 - 0.06, a, z - t - 0.004), (x1 - 0.06, c, z - t - 0.004), (x0 + 0.06, c, z - t - 0.004), (0, 0, -1))
            return
        if self.lod == 1:
            self.box(mat, (x0 + g * 1.5, y0 + g, z - t), (x1 - g * 1.5, y1 - g, z), skip="z+")
            for a, c, n in vents:
                self.louvre(x0 + 0.07, x1 - 0.07, a, c, z - t, 6, depth=0.012, frame=mat, fr=0.012)
            return
        self.box(mat, (x0 + g, y0 + g, z - t), (x1 - g, y1 - g, z), bevel=0.005, skip="z+", cuts={"y": [y0 + 0.12, y0 + 0.45, y1 - 0.2]})
        m = 0.055
        top = min([a for a, _, _ in vents if a > (y0 + y1) / 2] or [y1])
        low = max([c for _, c, _ in vents if c < (y0 + y1) / 2] or [y0])
        if field and x1 - x0 > 0.3:
            self.box(mat, (x0 + m, low + m, z - t - 0.011), (x1 - m, top - m, z - t), bevel=0.0105, skip="z+")
        for a, c, n in vents:
            self.louvre(x0 + 0.07, x1 - 0.07, a, c, z - t, n, depth=0.016, frame=mat, fr=0.014)
        hx, sx = (x1, -1) if hinge == "x+" else (x0, 1)
        for k in range(hinges):
            y = y0 + 0.16 + (y1 - y0 - 0.32) * k / max(1, hinges - 1)
            self.cyl("galvanised-steel", (hx, y - 0.05, z - t - 0.004), (hx, y + 0.05, z - t - 0.004), 0.009, seg=6)
        if handle:
            ox = (x0 if hinge == "x+" else x1) - sx * 0.052
            yc = y0 + min(1.05, (y1 - y0) * 0.5)
            w = z - t - (0.011 if field else 0)
            self.box("dark-metal", (ox - 0.018, yc - 0.10, w - 0.008), (ox + 0.018, yc + 0.10, w), bevel=0.004, skip="z+")
            self.box("galvanised-steel", (ox - 0.011, yc - 0.085, w - 0.022), (ox + 0.011, yc + 0.045, w - 0.012), bevel=0.004)

    def earth_strap(self, x, z, y=0.32, away=(0, 0, -1)) -> None:
        """Copper earthing conductor from a stud on the frame down into the ground."""
        if self.lod:
            return
        o = v3(away)
        p = v3((x, y, z))
        self.cyl("copper", p, p + o * 0.018, 0.011, seg=6)
        self.tube("copper", fillet([p + o * 0.010, p + o * 0.010 - v3((0, y * 0.6, 0)), p + o * 0.010 - v3((0, y, 0))], 0.05, 2), 0.0055, seg=5)

    def fan(self, mat_frame, mat_blade, c, axis, r, seg=20, blades=5) -> None:
        """Axial fan seen from its guard side: ring, hub, blades and concentric guard wires."""
        w = unit(axis)
        o = v3(c)
        if self.lod == 2:
            self.cyl(mat_blade, o, o + w * 0.01, r, seg=8, caps=(False, True))
            return
        self.lathe(mat_frame, o, w, [(r * 1.08, 0), (r * 1.08, 0.05), (r, 0.05), (r * 0.97, 0.0)], seg)
        self.lathe(mat_blade, o, w, [(r * 0.97, 0.004), (0, 0.004)], seg, tint=0.35)
        self.lathe(mat_blade, o, w, [(r * 0.24, 0.004), (r * 0.24, 0.035), (0, 0.04)], 10)
        if self.lod == 1:
            return
        ref = v3((0, 1, 0)) if abs(w[1]) < 0.9 else v3((1, 0, 0))
        t1 = unit(np.cross(ref, w))
        t2 = np.cross(w, t1)
        for k in range(blades):
            a0 = 2 * math.pi * k / blades
            a1 = a0 + 2 * math.pi / blades * 0.72
            e = [t1 * math.cos(a) + t2 * math.sin(a) for a in (a0, a1)]
            self.quad(mat_blade, o + e[0] * r * 0.22 + w * 0.01, o + e[0] * r * 0.94 + w * 0.012, o + e[1] * r * 0.94 + w * 0.034, o + e[1] * r * 0.22 + w * 0.03, w, tint=0.8)
        for q in (0.42, 0.62, 0.82) if seg > 20 else (0.5, 0.78):
            self.torus(mat_frame, o + w * 0.055, w, r * q, 0.004 if seg > 20 else 0.005, seg=seg, sides=3)
        for k in range(4):
            a = math.pi * k / 4
            e = t1 * math.cos(a) + t2 * math.sin(a)
            self.extrude(mat_frame, o - e * r * 1.02 + w * 0.055, o + e * r * 1.02 + w * 0.055, p_rect(0.008, 0.008), v=w)

    def lamp_head(self, x, y, z, w=0.3, d=0.14, h=0.07) -> None:
        """LED floodlight facing down, body above and emissive lens below."""
        if self.lod < 2:
            self.box("dark-metal", (x - w / 2, y, z - d / 2), (x + w / 2, y + h, z + d / 2), bevel=0.012 if self.lod == 0 else 0)
        self.quad("lamp", (x - w * 0.42, y - 0.003, z - d * 0.38), (x + w * 0.42, y - 0.003, z - d * 0.38), (x + w * 0.42, y - 0.003, z + d * 0.38), (x - w * 0.42, y - 0.003, z + d * 0.38), (0, -1, 0))

    def label(self, atlas: Atlas, key: str, x0, x1, y0, y1, z, back=None) -> None:
        """Sign on a wall facing -Z; +X is on the left for a viewer who looks north."""
        if self.lod == 2:
            return
        a, b, c, d = atlas.rects[key]
        self.quad("label", (x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), (0, 0, -1), uv=[(a, d), (c, d), (c, b), (a, b)])


# ------------------------------------------------------------------------------------------ labels
class Atlas:
    """Small sign atlas drawn from Blender's built-in font: one RGB PNG per piece."""

    def __init__(self, width: int, height: int) -> None:
        self.w, self.h = width, height
        self.img = np.full((height, width, 3), 235, dtype=np.uint8)
        self.rects: dict[str, tuple[float, float, float, float]] = {}
        self._x = self._y = self._row = 0

    def _slot(self, key: str, w: int, h: int) -> np.ndarray:
        if self._x + w > self.w:
            self._x, self._y, self._row = 0, self._y + self._row, 0
        if self._y + h > self.h:
            raise ValueError(f"label atlas is full at {key}")
        x, y = self._x, self._y
        self._x += w
        self._row = max(self._row, h)
        self.rects[key] = ((x + 0.5) / self.w, (y + 0.5) / self.h, (x + w - 0.5) / self.w, (y + h - 0.5) / self.h)
        return self.img[y : y + h, x : x + w]

    @staticmethod
    def _fill(dst: np.ndarray, tris: np.ndarray, color) -> None:
        """Rasterises 2D triangles (pixels, y down) with 4 x 4 supersampling."""
        h, w = dst.shape[:2]
        s = 4
        mask = np.zeros((h * s, w * s), dtype=bool)
        for t in tris * s:
            x0, y0 = np.maximum(np.floor(t.min(axis=0)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(t.max(axis=0)).astype(int) + 1, (w * s, h * s))
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            e = [
                (t[(k + 1) % 3][0] - t[k][0]) * (gy - t[k][1]) - (t[(k + 1) % 3][1] - t[k][1]) * (gx - t[k][0])
                for k in range(3)
            ]
            inside = ((e[0] >= 0) & (e[1] >= 0) & (e[2] >= 0)) | ((e[0] <= 0) & (e[1] <= 0) & (e[2] <= 0))
            mask[y0:y1, x0:x1] |= inside
        cov = mask.reshape(h, s, w, s).mean(axis=(1, 3))[..., None]
        dst[:] = np.round(dst * (1 - cov) + np.array(color) * cov).astype(np.uint8)

    @staticmethod
    def _text(text: str) -> tuple[np.ndarray, float, float]:
        import bpy

        cu = bpy.data.curves.new("label", "FONT")
        cu.body = text
        cu.resolution_u = 4
        ob = bpy.data.objects.new("label", cu)
        me = ob.to_mesh()
        me.calc_loop_triangles()
        co = np.array([v.co[:2] for v in me.vertices])
        tris = np.array([[co[i] for i in t.vertices] for t in me.loop_triangles])
        ob.to_mesh_clear()
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        lo, hi = tris.min(axis=(0, 1)), tris.max(axis=(0, 1))
        return tris - lo, float(hi[0] - lo[0]), float(hi[1] - lo[1])

    def board(self, key: str, lines, w: int, h: int, bg=(238, 238, 234), fg=(28, 30, 32), border=True) -> None:
        """Rectangular plate with one text per line, as large as fits."""
        dst = self._slot(key, w, h)
        dst[:] = bg
        if border:
            b = max(1, h // 40)
            m = b * 2
            for sl in (np.s_[m : m + b, m:-m], np.s_[-m - b : -m, m:-m], np.s_[m:-m, m : m + b], np.s_[m:-m, -m - b : -m]):
                dst[sl] = fg
        room = h * 0.72 / len(lines)
        parts = [self._text(t) for t in lines]
        scale = min(min(w * 0.82 / p[1] for p in parts), min(room * 0.72 / p[2] for p in parts))
        for k, (tris, tw, th) in enumerate(parts):
            cy = h * 0.14 + room * (k + 0.5)
            q = np.stack([tris[..., 0] * scale + (w - tw * scale) / 2, cy + th * scale / 2 - tris[..., 1] * scale], axis=-1)
            self._fill(dst, q, fg)

    def voltage(self, key: str, size: int) -> None:
        """Electric-shock warning triangle (ISO 7010 W012 shape) on a white plate."""
        dst = self._slot(key, size, size)
        dst[:] = (238, 238, 234)
        s = size
        tri = lambda m: np.array([[[s * 0.5, s * (0.06 + 1.6 * m)], [s * (0.03 + 1.45 * m), s * (0.9 - m * 0.8)], [s * (0.97 - 1.45 * m), s * (0.9 - m * 0.8)]]])  # noqa: E731
        self._fill(dst, tri(0.0), (24, 24, 24))
        self._fill(dst, tri(0.05), (232, 184, 22))
        bolt = np.array([(0.55, 0.30), (0.41, 0.56), (0.50, 0.56), (0.44, 0.72), (0.40, 0.70), (0.44, 0.82), (0.54, 0.74), (0.495, 0.735), (0.60, 0.50), (0.51, 0.50), (0.62, 0.30)]) * s
        t = tessellate_polygon([[Vector((float(x), float(y), 0)) for x, y in bolt]])
        self._fill(dst, np.array([[bolt[i] for i in f] for f in t]), (24, 24, 24))

    def png(self) -> bytes:
        def chunk(kind: bytes, data: bytes) -> bytes:
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

        used = self.img
        raw = b"".join(b"\x00" + used[y].tobytes() for y in range(self.h))
        head = struct.pack(">IIBBBBB", self.w, self.h, 8, 2, 0, 0, 0)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


# ------------------------------------------------------------------------------------------ baking
def _hemisphere(n: int) -> np.ndarray:
    """Cosine-weighted directions around +Z (Hammersley set, always the same)."""
    out = []
    for i in range(n):
        u = (i + 0.5) / n
        b, f, k = 0.0, 0.5, i
        while k:
            b += f * (k & 1)
            k >>= 1
            f *= 0.5
        r, a = math.sqrt(u), 2 * math.pi * b
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))
    return np.array(out)


def occlusion(pos, nor, tree: BVHTree, rays: int, reach: float, ground: bool) -> np.ndarray:
    """Openness at each point: 1 open, lower when geometry within `reach` metres covers it."""
    dirs = _hemisphere(rays)
    res = np.empty(len(pos))
    cast = tree.ray_cast
    for i in range(len(pos)):
        n = nor[i]
        t = unit(np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0)))
        b = np.cross(n, t)
        d = dirs[:, :1] * t + dirs[:, 1:2] * b + dirs[:, 2:] * n
        o = pos[i] + n * 0.003
        ov = Vector(o)
        occ = 0.0
        for v in d:
            hit = cast(ov, Vector(v), reach)[3]
            far = reach if hit is None else hit
            w = 1.0
            if ground and v[1] < -1e-6:
                g = max(o[1], 0.0) / -v[1]
                if g < far:  # the ground sends light back, so it hides only part of the sky
                    far, w = g, 0.55
            if far < reach:
                occ += w * (1 - far / reach) ** 0.75
        res[i] = max(0.0, 1 - occ / rays)
    return res


def bake_ao(pos, nor, tris, tree: BVHTree, rays: int, reach: float, ground: bool) -> np.ndarray:
    """Ambient occlusion per vertex, fitted by least squares to samples spread over the triangles.

    Sampling only at the vertices darkens a whole wall when its corners are tucked behind a post;
    the fit makes the interpolated value match what the surface really receives.
    """
    key = np.round(np.concatenate([pos * 1024, nor * 40], axis=1)).astype(np.int64)
    uniq, node = np.unique(key, axis=0, return_inverse=True)
    node = node.reshape(-1)
    n = len(uniq)
    cr = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
    area = np.linalg.norm(cr, axis=1) / 2
    count = np.clip(np.ceil(area / (reach / 9) ** 2), 1, 48).astype(int)
    tri = np.repeat(np.arange(len(tris)), count)
    k = np.concatenate([np.arange(c) for c in count])
    a, b = (k * 0.7548776662466927 + 1 / 3) % 1, (k * 0.5698402909980532 + 1 / 3) % 1
    over = a + b > 1
    a[over], b[over] = 1 - a[over], 1 - b[over]
    w = np.stack([1 - a - b, a, b], axis=1)
    vi = tris[tri]
    sp = np.einsum("ij,ijk->ik", w, pos[vi])
    sn = np.einsum("ij,ijk->ik", w, nor[vi])
    sn /= np.maximum(np.linalg.norm(sn, axis=1, keepdims=True), 1e-9)
    val = occlusion(sp, sn, tree, rays, reach, ground)
    # Points covered by another part are never seen: they must not darken what is around it.
    wt = ((area / count)[tri] + 1e-7) * np.where(val < 0.12, 0.002, 1.0)
    ni = node[vi]

    def scatter(x):  # A^T x
        return np.bincount(ni.reshape(-1), (w * x[:, None]).reshape(-1), n)

    mass = scatter(wt) + 1e-12
    start = scatter(wt * val) / mass
    lam = 0.08

    def apply(x):
        return scatter(wt * (w * x[ni]).sum(axis=1)) + lam * mass * x

    # Conjugate gradient with diagonal scaling.
    x = start.copy()
    r = scatter(wt * val) + lam * mass * start - apply(x)
    z = r / mass
    q = z.copy()
    rz = float(r @ z)
    for _ in range(60):
        if rz < 1e-14:
            break
        aq = apply(q)
        al = rz / float(q @ aq)
        x += al * q
        r -= al * aq
        z = r / mass
        new = float(r @ z)
        q = z + q * (new / rz)
        rz = new
    return np.clip(x, 0, 1)[node]


def _noise(p: np.ndarray) -> np.ndarray:
    """Slow, smooth and repeatable variation in [-1, 1] over a few metres."""
    a = np.sin(p[:, 0] * 1.7 + p[:, 1] * 0.9 + 0.3) * np.sin(p[:, 2] * 1.3 - p[:, 1] * 0.7 + 1.1)
    b = np.sin(p[:, 0] * 4.1 - p[:, 2] * 3.3 + 2.0) * np.sin(p[:, 1] * 3.7 + 0.6)
    return 0.65 * a + 0.35 * b


def dirt(pos, nor, tint, mat: str, ground: float) -> np.ndarray:
    """Linear RGB multiplier: tint of the part, dust near the ground and on top faces, soft stains."""
    k = detail.MATERIALS[mat].get("dirt", 1.0)
    dust = np.zeros(len(pos))
    if ground:  # weaker on the coarse levels, whose few vertices would spread it over a whole wall
        dust += ground * np.exp(-np.maximum(pos[:, 1], 0) / 0.28)
    dust += 0.16 * np.clip(nor[:, 1], 0, 1) + 0.05 * (1 + _noise(pos))
    dust = np.clip(dust * k, 0, 0.75)[:, None]
    rgb = (1 - dust) + dust * np.array(detail.DUST)
    grime = 1 - 0.05 * k * (1 + _noise(pos * 0.6 + 5))
    return np.clip(rgb * (tint * grime)[:, None], 0, 1)


# -------------------------------------------------------------------------------------------- piece
class Piece:
    """One GLB: LOD0..LOD2, lamp and pilot markers, optional sign atlas."""

    def __init__(self, name: str, *, reach=1.5, rays=64, ground=True) -> None:
        self.name, self.reach, self.rays = name, reach, rays
        self.ground = ground
        self.lods = {k: Builder(k) for k in LODS}
        self.markers: list[tuple[str, tuple[float, float, float]]] = []
        self.atlas: Atlas | None = None

    def build(self, fn, lods=LODS) -> None:
        for k in list(self.lods):
            if k not in lods:
                del self.lods[k]
        for b in self.lods.values():
            fn(b)

    def lamp(self, x, y, z) -> None:
        self._mark("lamp", x, y, z)

    def pilot(self, x, y, z) -> None:
        self._mark("pilot", x, y, z)

    def _mark(self, kind, x, y, z) -> None:
        n = sum(1 for m, _ in self.markers if m.startswith(kind + "."))
        self.markers.append((f"{kind}.{n}", (float(x), float(y), float(z))))

    def _bake(self, b: Builder):
        out = {}
        for mat, parts in b.mats.items():
            off = 0
            idx = []
            for p in parts:
                idx.append(p[4] + off)
                off += len(p[0])
            cat = [np.concatenate([p[k] for p in parts]) for k in range(4)]
            out[mat] = [*cat, np.concatenate(idx)]
        verts = np.concatenate([o[0] for o in out.values()])
        tris, off = [], 0
        for o in out.values():
            tris.append(o[4] + off)
            off += len(o[0])
        tree = BVHTree.FromPolygons(verts.tolist(), np.concatenate(tris).tolist(), all_triangles=True)
        norms = np.concatenate([o[1] for o in out.values()])
        shade = bake_ao(verts, norms, np.concatenate(tris), tree, self.rays if b.lod == 0 else 48, self.reach, self.ground)
        prims, off = {}, 0
        for mat, (pos, nor, uv, tint, idx) in out.items():
            ao = shade[off : off + len(pos)]
            off += len(pos)
            rgb = dirt(pos, nor, tint, mat, (0.55 if b.lod == 0 else 0.12) if self.ground else 0.0)
            grid = detail.POSITION_GRID
            row = np.concatenate(
                [
                    np.round(pos * grid) / grid,
                    np.round(nor * 127) / 127,
                    np.round(uv * 4096) / 4096,
                    np.round(np.concatenate([rgb, ao[:, None]], axis=1) * 255) / 255,
                ],
                axis=1,
            )
            uniq, inv = np.unique(np.round(row * 65536).astype(np.int64), axis=0, return_inverse=True)
            first = np.full(len(uniq), -1)
            inv = inv.reshape(-1)
            first[inv[::-1]] = np.arange(len(inv))[::-1]
            f = inv[idx]
            f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
            prims[mat] = (row[first], f)
        return prims

    def save(self, out: str) -> None:
        """Writes the uncompressed GLB; `build.ts` compresses it."""
        blob = bytearray()
        views, accessors, meshes, nodes, materials = [], [], [], [], []
        mat_ids: dict[str, int] = {}

        def accessor(arr: np.ndarray, ctype: int, kind: str, target: int, *, norm=False, bounds=False) -> int:
            while len(blob) % 4:
                blob.append(0)
            data = arr.tobytes()
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
            if target == 34962:
                views[-1]["byteStride"] = arr.shape[1] * arr.itemsize
            blob.extend(data)
            a = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(arr), "type": kind}
            if norm:
                a["normalized"] = True
            if bounds:
                a["min"], a["max"] = [float(x) for x in arr.min(axis=0)], [float(x) for x in arr.max(axis=0)]
            accessors.append(a)
            return len(accessors) - 1

        report = {}
        for lod, b in self.lods.items():
            prims = []
            total = 0
            for mat, (row, f) in self._bake(b).items():
                if mat not in mat_ids:
                    mat_ids[mat] = len(materials)
                    materials.append(detail.gltf_material(mat))
                attrs = {
                    "POSITION": accessor(row[:, 0:3].astype("<f4"), 5126, "VEC3", 34962, bounds=True),
                    "NORMAL": accessor(row[:, 3:6].astype("<f4"), 5126, "VEC3", 34962),
                    "COLOR_0": accessor(np.round(row[:, 8:12] * 255).astype("u1"), 5121, "VEC4", 34962, norm=True),
                }
                if mat in ("module-glass", "module-back", "label"):
                    attrs["TEXCOORD_0"] = accessor(row[:, 6:8].astype("<f4"), 5126, "VEC2", 34962)
                ctype, dt = (5123, "<u2") if len(row) < 65535 else (5125, "<u4")
                ind = accessor(f.reshape(-1, 1).astype(dt), ctype, "SCALAR", 34963)
                prims.append({"attributes": attrs, "indices": ind, "material": mat_ids[mat]})
                total += len(f)
            report[f"LOD{lod}"] = total
            meshes.append({"name": f"{self.name}.LOD{lod}", "primitives": prims})
            nodes.append({"name": f"LOD{lod}", "mesh": len(meshes) - 1})
        for name, p in self.markers:
            nodes.append({"name": name, "translation": [round(c, 4) for c in p]})
        doc = {
            "asset": {"version": "2.0", "generator": "central-fv-bess assets-src/blender (ADR 0003)"},
            "extras": {"asset": self.name},
            "scene": 0,
            "scenes": [{"name": self.name, "nodes": list(range(len(nodes)))}],
            "nodes": nodes,
            "meshes": meshes,
            "materials": materials,
            "accessors": accessors,
        }
        if self.atlas and "label" in mat_ids:
            while len(blob) % 4:
                blob.append(0)
            png = self.atlas.png()
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(png)})
            blob.extend(png)
            doc["images"] = [{"name": "labels", "mimeType": "image/png", "bufferView": len(views) - 1}]
            doc["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
            doc["textures"] = [{"sampler": 0, "source": 0}]
            materials[mat_ids["label"]]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
        while len(blob) % 4:
            blob.append(0)
        doc["bufferViews"] = views
        doc["buffers"] = [{"byteLength": len(blob)}]
        js = json.dumps(doc, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        body = struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob)
        Path(out).write_bytes(struct.pack("<4sII", b"glTF", 2, 12 + len(body)) + body)
        for who, n in sorted((CENSUS or {}).items(), key=lambda x: -x[1])[:24]:
            print(f"  {n:6d}  {who}")
        print(f"PIECE {self.name} {report} {len(body)} bytes raw")
