"""220 kV single-circuit lattice tower, suspension type, with rolled angles and bolted gussets.

Origin at ground level on the tower axis; the line runs along Z. The three conductor clamps sit
exactly where `evacuationConductors` of the web hangs the wires: both lower arms and the upper arm
on +X (west). There is no fourth arm: the line has one circuit.
"""

import math

from kit import Atlas, Dims, Piece, lerp, script_args, unit, v3

args = script_args()
d = Dims(args["dims"])
BASE = d["asset.ohl_tower_base_m"]
ARM = d["asset.ohl_tower_arm_span_m"]
H = d["asset.ohl_tower_height_m"]

PIER = 0.80
Y_FOOT = 0.42
Y_LOW, Y_UP, ARM_H = H * 0.66, H * 0.82, 1.15
Y_PEAK = Y_UP + ARM_H
W_FOOT = BASE / 2 - PIER / 2
W_WAIST, W_HEAD = 0.80, 0.62
STRING = 2.35  # arm to conductor, as the web places the wires
LOWER = [Y_FOOT, 4.9, 8.7, 11.9, 14.6, 16.9, 18.55, Y_LOW]
UPPER = [Y_LOW, Y_LOW + ARM_H, (Y_LOW + ARM_H + Y_UP) / 2, Y_UP, Y_PEAK]
PEAK = [Y_PEAK, Y_PEAK + 1.5, Y_PEAK + 2.8, H - 0.12]


def half(y):
    """Half width of the body at height y."""
    if y <= Y_LOW:
        return W_FOOT + (W_WAIST - W_FOOT) * (y - Y_FOOT) / (Y_LOW - Y_FOOT)
    if y <= Y_PEAK:
        return W_WAIST + (W_HEAD - W_WAIST) * (y - Y_LOW) / (Y_PEAK - Y_LOW)
    return W_HEAD + (0.055 - W_HEAD) * (y - Y_PEAK) / (H - 0.12 - Y_PEAK)


def member(b, p0, p1, w, n, off=0.0):
    b.angle(p0, p1, w, n, off, far=min(p0[1], p1[1]) > 11)


def bolts(b, c, n, along, k, gap=0.07, r=0.013):
    if b.lod == 0 and c[1] < 9:  # M20 heads are below a pixel further up, from any camera on the ground
        for i in range(k):
            b.bolt("galvanised-steel", v3(c) + unit(along) * gap * (i - (k - 1) / 2), n, r, 0.012)


def gusset(b, c, n, w, h):
    """Plate on a face (normal along ±Z in the local frame), centred at c."""
    c = v3(c)
    b.box("galvanised-steel", c + v3((-w / 2, -h / 2, 0)), c + v3((w / 2, h / 2, 0.010 * (1 if n[2] > 0 else -1))), skip="z-" if n[2] > 0 else "z+", tint=0.92)


def body(b):
    lod = b.lod
    levels = LOWER[:-1] + UPPER[:-1] + PEAK
    if lod == 2:
        levels = [LOWER[0], LOWER[3], Y_LOW, Y_PEAK, PEAK[-1]]
    n = (0, 0, 1)
    for f in range(4):
        with b.at(rot_y=90 * f):
            # Leg on the +X +Z corner of this face, corner of the angle outwards.
            for y0, y1 in zip(levels, levels[1:]):
                w = 0.16 if y0 < 11 else 0.13 if y0 < Y_LOW else 0.10 if y0 < Y_PEAK else 0.07
                p0, p1 = (half(y0), y0, half(y0)), (half(y1), y1, half(y1))
                b.leg(p0, p1, w)
            for i, (y0, y1) in enumerate(zip(levels, levels[1:])):
                a, c = half(y0), half(y1)
                low = y0 < Y_LOW - 0.1
                peak = y0 >= Y_PEAK - 0.01
                w = 0.09 if y0 < 8 else 0.075 if low else 0.06
                slope = unit((0, (a - c) / (y1 - y0), 1))  # outward normal of the leaning face
                if peak and lod == 2:
                    continue
                if peak:  # single lacing in the narrow peak
                    s = 1 if (i + f) % 2 else -1
                    member(b, (s * a, y0, a), (-s * c, y1, c), 0.045, slope, 0.012)
                    member(b, (-c, y1, c), (c, y1, c), 0.045, slope, 0.012)
                    continue
                member(b, (-a, y0, a), (c, y1, c), w, slope, 0.0)
                if lod == 2:
                    continue
                member(b, (a, y0, a), (-c, y1, c), w, slope, 0.018 if lod == 0 else 0.0)
                if i > 0 and (y1 >= Y_LOW - 0.1 or i % 2 == 0):
                    member(b, (-a, y0, a), (a, y0, a), w, slope, 0.012)
                if y0 < 11 and lod == 0:
                    # Redundant members that hold the long legs and diagonals at mid length.
                    t = a / (a + c)
                    ym, xm = y0 + (y1 - y0) * t, 0.0
                    for s in (-1, 1):
                        q0 = lerp((s * a, y0, a), (xm, ym, half(ym)), 0.5)
                        q1 = lerp((s * c, y1, c), (xm, ym, half(ym)), 0.5)
                        l0, l1 = lerp((s * a, y0, a), (s * c, y1, c), 0.32), lerp((s * a, y0, a), (s * c, y1, c), 0.70)
                        member(b, q0, l0, 0.05, slope, 0.026)
                        member(b, q1, l1, 0.05, slope, 0.026)
                if lod == 0:
                    ym = y0 + (y1 - y0) * a / (a + c)
                    bolts(b, (0, ym, half(ym) + 0.001), slope, (1, 1, 0), 1)
                    for s in (-1, 1):
                        if i > 0:
                            g = 0.20 if low else 0.16
                            gusset(b, (s * (a - g * 0.42), y0, a + 0.001), (0, 0, 1), g, g * 1.5)
                            bolts(b, (s * (a - g * 0.25), y0, a + 0.011), slope, (0, 1, 0), 3, gap=g * 0.42)
                            bolts(b, (s * (a - g * 0.66), y0, a + 0.011), slope, (0, 1, 0), 2, gap=g * 0.5)
    if lod < 2:
        # Horizontal diaphragms at the arm levels.
        for y in (Y_LOW, Y_LOW + ARM_H, Y_UP, Y_PEAK):
            a = half(y)
            member(b, (-a, y, -a), (a, y, a), 0.05, (0, 1, 0))
            if lod == 0:
                member(b, (a, y, -a), (-a, y, a), 0.05, (0, 1, 0), 0.02)
    b.box("galvanised-steel", (-0.09, H - 0.24, -0.09), (0.09, H, 0.09), bevel=0.01 if lod == 0 else 0, skip="y-")


def arm(b, y, reach):
    """Cross-arm along +X: two bottom chords, two top chords meeting at the tip, laced on all faces."""
    lod = b.lod
    w0, w1 = half(y), half(y + ARM_H)
    tip = 0.07
    bot = lambda t, s: lerp((w0, y, s * w0), (reach - 0.05, y, s * tip), t)  # noqa: E731
    top = lambda t, s: lerp((w1, y + ARM_H, s * w1), (reach - 0.05, y + 0.13, s * tip), t)  # noqa: E731
    bays = 5 if lod == 0 else 3 if lod == 1 else 1
    ts = [0, 0.27, 0.51, 0.73, 0.9, 1.0] if bays == 5 else [k / bays for k in range(bays + 1)]
    for s in (-1, 1):
        n = (0, 0, s)
        member(b, bot(0, s), bot(1, s), 0.08, n)
        member(b, top(0, s), top(1, s), 0.07, n)
        if lod == 2:
            continue
        for k in range(bays):
            if k:
                member(b, bot(ts[k], s), top(ts[k], s), 0.045, n, 0.01)
            member(b, *((bot(ts[k], s), top(ts[k + 1], s)) if k % 2 else (top(ts[k], s), bot(ts[k + 1], s))), 0.045, n, 0.01)
    if lod < 2:
        for k in range(bays):
            member(b, bot(ts[k], -1 if k % 2 else 1), bot(ts[k + 1], 1 if k % 2 else -1), 0.045, (0, -1, 0), 0.01)
            if k:
                member(b, bot(ts[k], -1), bot(ts[k], 1), 0.045, (0, -1, 0), 0.01)
                if lod == 0:
                    member(b, top(ts[k], -1), top(ts[k], 1), 0.045, (0, 1, 0), 0.01)
    if lod < 2:
        b.box("galvanised-steel", (reach - 0.34, y - 0.012, -0.10), (reach, y + 0.004, 0.10), bevel=0.003 if lod == 0 else 0)
    if lod == 0:
        for s in (-1, 1):
            b.box("galvanised-steel", (reach - 0.30, y, s * tip), (reach - 0.02, y + 0.16, s * (tip + 0.010)), tint=0.92)
            for q in (0.24, 0.10):
                b.bolt("galvanised-steel", (reach - q, y + 0.06, s * (tip + 0.010)), (0, 0, s), 0.013, 0.012)


def string(b, x, y):
    """Cap-and-pin suspension string; the clamp holds the conductor STRING metres below the arm."""
    yc = y - STRING
    top, bot = y - 0.17, yc + 0.17
    if b.lod == 2:
        b.cyl("porcelain", (x, top, 0), (x, bot, 0), 0.10, seg=3, caps=(False, False))
        return
    if b.lod == 1:
        b.insulator((x, top, 0), (x, bot, 0), 0.04, 0.13, 7, 6, alternate=False)
        b.box("dark-metal", (x - 0.04, yc - 0.05, -0.16), (x + 0.04, yc + 0.05, 0.16))
        b.box("galvanised-steel", (x - 0.02, top, -0.02), (x + 0.02, y, 0.02), skip="y+ y-")
        return
    # Shackle and links.
    b.torus("galvanised-steel", (x, y - 0.055, 0), (1, 0, 0), 0.036, 0.011, 8, 4)
    b.torus("galvanised-steel", (x, y - 0.115, 0), (0, 0, 1), 0.034, 0.011, 8, 4)
    units = 13
    pitch = (top - bot) / units
    for k in range(units):
        y1 = top - k * pitch
        # Disc: shallow bell with a rim, then the metal cap above it.
        b.lathe("porcelain", (x, y1, 0), (0, -1, 0), [(0.045, pitch * 0.44), (0.105, pitch * 0.56), (0.127, pitch * 0.72), (0.122, pitch * 0.80), (0.05, pitch * 0.70)], 10, sharp=50)
        b.lathe("dark-metal", (x, y1, 0), (0, -1, 0), [(0.012, -pitch * 0.22), (0.046, pitch * 0.06), (0.050, pitch * 0.46)], 7, sharp=60)
    # Arcing ring, yoke and suspension clamp around the conductor.
    b.tube("galvanised-steel", [(x + 0.21 * math.sin(a), bot + 0.10, 0.21 * math.cos(a)) for a in (2 * math.pi * k / 16 for k in range(17))], 0.012, 4)
    b.box("galvanised-steel", (x - 0.012, bot + 0.088, -0.21), (x + 0.012, bot + 0.112, 0.21))
    b.box("galvanised-steel", (x - 0.014, yc + 0.05, -0.03), (x + 0.014, bot + 0.05, 0.03), bevel=0.004)
    b.extrude("dark-metal", (x - 0.042, yc, 0), (x + 0.042, yc, 0), [(-0.19, -0.035), (-0.10, -0.075), (0.10, -0.075), (0.19, -0.035), (0.19, 0.01), (0.09, 0.075), (-0.09, 0.075), (-0.19, 0.01)], u=(0, 0, 1), v=(0, 1, 0), caps=(True, True))


def ground_works(b):
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = (sx * W_FOOT, sz * W_FOOT)
            b.box("concrete", (c[0] - PIER / 2, 0, c[1] - PIER / 2), (c[0] + PIER / 2, Y_FOOT - 0.02, c[1] + PIER / 2), bevel=0.03 if b.lod == 0 else 0, skip="y-", cuts={"y": [0.15]} if b.lod == 0 else None)
            if b.lod == 0:
                b.box("concrete", (c[0] - 0.22, Y_FOOT - 0.02, c[1] - 0.22), (c[0] + 0.22, Y_FOOT + 0.05, c[1] + 0.22), bevel=0.025, skip="y-", tint=0.95)
    if b.lod:
        return
    for s in (-1, 1):  # earthing tails on two opposite legs
        x, z = s * (W_FOOT - 0.06), s * (W_FOOT + 0.02)
        b.tube("copper", [(x, 1.0, z * 0.985), (x + s * 0.02, 0.45, z + s * 0.19), (x + s * 0.02, 0.36, z + s * 0.43 - s * 0.03)], 0.008, 5)
    # Step bolts on one leg, above the reach of a passer-by.
    y = 3.2
    k = 0
    while y < Y_PEAK:
        a = half(y)
        n = (1, 0, 0) if k % 2 else (0, 0, 1)
        q = v3((a, y, a - 0.05)) if k % 2 else v3((a - 0.05, y, a))
        b.cyl("galvanised-steel", q, q + v3(n) * 0.15, 0.009, seg=4, caps=(False, False))
        y += 0.42
        k += 1


def signs(b):
    if b.lod == 2:
        return
    y = 2.95
    a = half(y)
    b.box("galvanised-steel", (-a, y + 0.25, -a - 0.012), (a, y + 0.31, -a), skip="x- x+")
    b.box("galvanised-steel", (-a, y - 0.12, -a - 0.012), (a, y - 0.06, -a), skip="x- x+")
    b.box("galvanised-steel", (-0.52, y - 0.17, -a - 0.018), (0.52, y + 0.35, -a - 0.012), tint=0.95)
    b.label(p.atlas, "hv", 0.04, 0.48, y - 0.13, y + 0.31, -a - 0.0186)
    b.label(p.atlas, "name", -0.49, 0.01, y - 0.03, y + 0.21, -a - 0.0186)


def build(b):
    ground_works(b)
    body(b)
    tips = [(1, Y_LOW, ARM / 2), (-1, Y_LOW, ARM / 2), (1, Y_UP, ARM * 0.44)]
    for s, y, reach in tips:
        with b.at(scale=(s, 1, 1)):
            arm(b, y, reach)
        string(b, s * (reach - 0.18), y)
    signs(b)


p = Piece("ohl-tower-220kv", reach=1.0, rays=48)
p.atlas = Atlas(256, 96)
p.atlas.voltage("hv", 96)
p.atlas.board("name", ["OHL-220KV"], 160, 77)
p.build(build)
p.save(args["out"])
