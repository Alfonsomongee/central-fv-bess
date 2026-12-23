"""Meteorological station: slender mast with anemometer and vane, radiometers, shield, rain gauge, logger.

Origin at the centre of the slab at ground level. Radiometers are on the south side (-Z), clear of
the shadow of the mast.
"""

import math

from kit import Atlas, Dims, Piece, fillet, script_args, v3

args = script_args()
d = Dims(args["dims"])
BASE = d["asset.meteo_base_m"]
H = d["asset.meteo_mast_height_m"]

E = BASE / 2
SLAB = 0.18
BAR = H - 0.75  # wind sensors on a crossbar below the lightning rod
R0, R1 = 0.080, 0.036


def radius(y):
    return R0 + (R1 - R0) * (y - SLAB) / (BAR + 0.15 - SLAB)


def mast(b):
    f = b.lod == 0
    b.box("concrete", (-E, 0, -E), (E, SLAB, E), bevel=0.025 if f else 0, skip="y-", cuts={"x": [-0.4, 0.4], "z": [-0.4, 0.4]} if f else None)
    seg = 16 if f else 6 if b.lod == 1 else 3
    b.cyl("galvanised-steel", (0, SLAB, 0), (0, BAR + 0.15, 0), R0, R1, seg=seg, caps=(False, f))
    b.cyl("galvanised-steel", (0, BAR + 0.15, 0), (0, H, 0), 0.010, 0.003, seg=6 if f else 3, caps=(False, False))
    if b.lod == 2:
        return
    b.box("galvanised-steel", (-0.17, SLAB, -0.17), (0.17, SLAB + 0.018, 0.17), bevel=0.003 if f else 0, skip="y-")
    if f:
        for k in range(4):
            with b.at(rot_y=90 * k):
                b.bolt("galvanised-steel", (0.135, SLAB + 0.018, 0.135), (0, 1, 0), 0.014, 0.035)
                pts = [(R0 * 0.98, SLAB + 0.018, 0), (0.165, SLAB + 0.018, 0), (R0 * 0.98, SLAB + 0.20, 0)]
                b.add("galvanised-steel", pts, [(0, 0, 1)] * 3, [(0, 1, 2)])
                b.add("galvanised-steel", pts, [(0, 0, -1)] * 3, [(0, 1, 2)])
        b.tube("copper", fillet([(0.075, 1.2, 0.04), (0.085, SLAB + 0.03, 0.04), (0.5, SLAB + 0.012, 0.5), (E - 0.01, SLAB + 0.012, 0.5)], 0.06, 2), 0.006, 5)
        for y in (3.9, 6.6):  # section joints
            b.cyl("galvanised-steel", (0, y - 0.05, 0), (0, y + 0.05, 0), radius(y) + 0.008, seg=16, bevel=0.004)
        # Signal cables strapped to the mast.
        for k, top in enumerate((BAR - 0.05, 3.1, 2.1)):
            a = math.radians(40 + 14 * k)
            pts = [v3(((radius(y) + 0.006) * math.cos(a), y, (radius(y) + 0.006) * math.sin(a))) for y in (1.45, top)]
            b.tube("rubber", pts, 0.005, 4)
        for y in (1.9, 2.9, 4.4, 5.6, 7.2, 8.4):
            b.cyl("dark-metal", (0, y - 0.006, 0), (0, y + 0.006, 0), radius(y) + 0.013, seg=12, caps=(False, False))


def wind(b):
    f = b.lod == 0
    if b.lod == 2:
        b.box("galvanised-steel", (-0.62, BAR - 0.02, -0.02), (0.62, BAR + 0.02, 0.02))
        return
    b.cyl("galvanised-steel", (-0.62, BAR, 0), (0.62, BAR, 0), 0.020, seg=8 if f else 4)
    if f:
        b.box("dark-metal", (-0.05, BAR - 0.04, -0.055), (0.05, BAR + 0.04, 0.055), bevel=0.006)
    for x in (-0.58, 0.58):
        b.cyl("dark-metal", (x, BAR - 0.03, 0), (x, BAR + 0.24, 0), 0.024 if f else 0.03, seg=10 if f else 4, bevel=0.004 if f else 0)
    # Cup anemometer.
    c = v3((-0.58, BAR + 0.275, 0))
    b.cyl("dark-metal", c - v3((0, 0.035, 0)), c + v3((0, 0.02, 0)), 0.018, seg=8 if f else 4)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        u, t = v3((math.cos(a), 0, math.sin(a))), v3((-math.sin(a), 0, math.cos(a)))
        q = c + u * 0.115
        if f:
            b.tube("dark-metal", [c, c + u * 0.085], 0.004, 4)
            b.lathe("dark-metal", q - t * 0.012, t, [(0.0, -0.030), (0.020, -0.024), (0.034, -0.008), (0.038, 0.014)], 10, sharp=80)
            b.lathe("dark-metal", q - t * 0.012, t, [(0.038, 0.014), (0.032, -0.006), (0.018, -0.020), (0.0, -0.026)], 10, sharp=80, tint=0.7)
        else:
            b.cyl("dark-metal", q - t * 0.03, q + t * 0.01, 0.012, 0.036, seg=4)
    # Wind vane.
    c = v3((0.58, BAR + 0.265, 0))
    b.cyl("dark-metal", c - v3((0, 0.025, 0)), c + v3((0, 0.02, 0)), 0.018, seg=8 if f else 4)
    with b.at(x=c[0], y=c[1], z=c[2], rot_y=35):
        b.cyl("dark-metal", (0, 0, -0.17), (0, 0, 0.16), 0.006, seg=6 if f else 3)
        b.cyl("dark-metal", (0, 0, -0.17), (0, 0, -0.21), 0.017, 0.004, seg=8 if f else 3)
        b.extrude("dark-metal", (-0.0015, 0, 0.09), (0.0015, 0, 0.09), [(0, 0.02), (0.05, 0.075), (0.14, 0.075), (0.14, -0.075), (0.05, -0.075), (0, -0.02)], u=(0, 0, 1), v=(0, 1, 0), caps=(True, True))


def pyranometer(b, x, y, z):
    f = b.lod == 0
    b.cyl("painted-steel", (x, y, z), (x, y + 0.055, z), 0.045, seg=14 if f else 5, bevel=0.006 if f else 0)
    b.lathe("painted-steel", (x, y + 0.058, z), (0, 1, 0), [(0.030, 0.012), (0.075, 0.0), (0.075, -0.004), (0.045, 0.002)], 18 if f else 6, sharp=30)
    b.dome("window-glass", (x, y + 0.068, z), (0, 1, 0), 0.026, 12 if f else 5, 3 if f else 1)


def radiation(b):
    """Boom to the south: horizontal pyranometer, one in the plane of the trackers, reference cell."""
    f = b.lod == 0
    y = 3.05
    if b.lod == 2:
        b.box("galvanised-steel", (-0.02, y - 0.02, -1.15), (0.02, y + 0.02, 0))
        return
    b.cyl("galvanised-steel", (0, y, 0.02), (0, y, -1.15), 0.021, seg=8 if f else 4)
    b.cyl("galvanised-steel", (-0.42, y, -1.08), (0.42, y, -1.08), 0.018, seg=8 if f else 4)
    if f:
        b.box("dark-metal", (-0.09, y - 0.05, -0.10), (0.09, y + 0.05, 0.09), bevel=0.008)
        b.tube("galvanised-steel", [(0, y - 0.62, -radius(2.4)), (0, y - 0.02, -0.62)], 0.012, 6)
        b.box("dark-metal", (-0.035, y - 0.035, -1.115), (0.035, y + 0.035, -1.045), bevel=0.005)
    for x in (-0.34, 0.0):
        b.box("galvanised-steel", (x - 0.07, y + 0.030, -1.15), (x + 0.07, y + 0.038, -1.01))
        pyranometer(b, x, y + 0.038, -1.08)
    with b.at(x=0.34, y=y + 0.06, z=-1.08, rot_z=-30):
        b.box("module-frame", (-0.09, -0.012, -0.075), (0.09, 0.008, 0.075), bevel=0.003 if f else 0)
        b.quad("module-glass", (-0.08, 0.0085, -0.065), (0.08, 0.0085, -0.065), (0.08, 0.0085, 0.065), (-0.08, 0.0085, 0.065), (0, 1, 0), uv=[(0.02, 0.02), (0.18, 0.02), (0.18, 0.15), (0.02, 0.15)])
    # Naturally ventilated shield with the air temperature and humidity probe.
    x, ys = 0.52, 2.0
    b.cyl("galvanised-steel", (0, ys - 0.02, 0), (x, ys - 0.02, 0), 0.014, seg=6 if f else 3)
    n = 8 if f else 3
    for k in range(n):
        yy = ys + k * 0.20 / n
        b.lathe("painted-steel", (x, yy, 0), (0, 1, 0), [(0.045, 0.20 / n * 0.95), (0.072, 0.004), (0.070, 0.0), (0.040, 0.004)] if f else [(0.04, 0.06), (0.072, 0.0)], 14 if f else 6, sharp=30)
    b.dome("painted-steel", (x, ys + 0.20, 0), (0, 1, 0), 0.055, 14 if f else 5, 2 if f else 1)


def ground_equipment(b):
    f = b.lod == 0
    # Logger cabinet on the north side of the mast.
    b.box("painted-steel", (-0.24, 0.95, 0.075), (0.24, 1.62, 0.32), bevel=0.010 if f else 0, tint=0.9)
    if b.lod == 2:
        return
    b.box("painted-steel", (-0.27, 1.62, 0.06), (0.27, 1.645, 0.36), bevel=0.006 if f else 0, tint=0.85)
    with b.at(rot_y=180):
        b.door(-0.225, 0.225, 0.975, 1.60, -0.322, t=0.016)
        b.label(p.atlas, "name", -0.19, 0.19, 1.38, 1.50, -0.3506)
        if f:
            b.dome("pilot-green", (-0.13, 1.30, -0.350), (0, 0, -1), 0.012, 8, 2)
    if f:
        for y in (1.1, 1.5):
            b.box("galvanised-steel", (-0.10, y - 0.02, -0.09), (0.10, y + 0.02, 0.08), bevel=0.004)
        for k in range(4):
            x = -0.15 + 0.1 * k
            b.cyl("dark-metal", (x, 0.95, 0.2), (x, 0.92, 0.2), 0.014, seg=8)
        b.tube("galvanised-steel", fillet([(0.15, 0.92, 0.2), (0.15, SLAB, 0.2)], 0.05), 0.016, 6)
    # Small module that feeds the logger.
    with b.at(y=2.45, z=-0.12):
        t = math.radians(40)
        w, ln = 0.27, 0.40
        up, n = v3((0, math.sin(t), math.cos(t))), v3((0, math.cos(t), -math.sin(t)))
        o = v3((0, -0.60, -0.10))
        a, c, e, g = (o + v3((sx * w, 0, 0)) + up * (sy * ln / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)))
        b.quad("module-glass", a + n * 0.012, c + n * 0.012, e + n * 0.012, g + n * 0.012, n, uv=[(0.02, 0.02), (0.56, 0.02), (0.56, 0.42), (0.02, 0.42)])
        b.quad("module-back", a - n * 0.012, c - n * 0.012, e - n * 0.012, g - n * 0.012, -n, uv=[(0, 0), (0.54, 0), (0.54, 0.4), (0, 0.4)])
        for q0, q1 in ((a, c), (c, e), (e, g), (g, a)):
            out = v3((0, 0, 0)) + (q0 + q1) / 2 - o
            b.quad("module-frame", q0 - n * 0.014, q1 - n * 0.014, q1 + n * 0.014, q0 + n * 0.014, out)
        if f:
            b.tube("galvanised-steel", [o - n * 0.012, (0, -0.68, 0.06)], 0.014, 6)
    # Tipping-bucket rain gauge on its own post, away from the mast.
    x, z = 0.82, -0.72
    b.cyl("galvanised-steel", (x, SLAB, z), (x, 1.02, z), 0.030, seg=10 if f else 4, caps=(False, False))
    b.cyl("painted-steel", (x, 1.02, z), (x, 1.36, z), 0.100, seg=20 if f else 7, caps=(True, not f), tint=0.92)
    if f:
        b.lathe("dark-metal", (x, 1.36, z), (0, 1, 0), [(0.094, 0.0), (0.010, -0.09), (0.0, -0.09)], 20, sharp=20, tint=0.7)
        b.lathe("painted-steel", (x, 1.36, z), (0, 1, 0), [(0.100, 0.0), (0.094, 0.0)], 20)
        b.box("galvanised-steel", (x - 0.09, SLAB, z - 0.09), (x + 0.09, SLAB + 0.012, z + 0.09), bevel=0.003, skip="y-")


def build(b):
    mast(b)
    wind(b)
    radiation(b)
    ground_equipment(b)


p = Piece("meteo-station", reach=0.8, rays=64)
p.atlas = Atlas(192, 60)
p.atlas.board("name", ["MET-STATION"], 190, 58)
p.build(build)
p.pilot(0.13, 1.30, 0.352)
p.save(args["out"])
