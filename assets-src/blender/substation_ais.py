"""220 kV outdoor switchyard: one line-transformer bay between two lattice portals.

Origin at the centre of the yard at ground level; the line arrives from -Z (south) and the
transformer is on +Z (north). Current path of each phase, south to north: portal dropper, surge
arrester, capacitor voltage transformer, line disconnector with earthing blade, current
transformer, live-tank circuit breaker, transformer-side disconnector, voltage transformer, surge
arrester, dropper to the north portal. Nothing bridges the breaker and no metal joins two phases.
Wires attach where `evacuationConductors` of the web says (PHASES, WIRE_Y, +-WIRE_Z).
"""

import math

from kit import Atlas, Dims, Piece, fillet, lerp, sag, script_args, v3

args = script_args()
d = Dims(args["dims"])
W = d["asset.ais_yard_width_m"]
D = d["asset.ais_yard_depth_m"]
H = d["asset.ais_gantry_height_m"]

COL = 0.65  # half footprint of a portal column, as in substationLayout.ts
PHASES = (-W * 0.24, 0.0, W * 0.24)
WIRE_Y = H * 0.68 - 1.4
WIRE_Z = D / 2 - COL
BEAM0, BEAM1 = WIRE_Y + 2.62, WIRE_Y + 3.82
COLUMNS = (-W / 2 + COL, -W * 0.12, W * 0.12, W / 2 - COL)  # no column under a phase
BASE = 2.45  # bottom of the insulation: live parts stay out of reach
BUS = 5.12  # level of the terminals
Z_SA1, Z_CVT, Z_DS1, Z_CT, Z_CB, Z_DS2, Z_VT, Z_SA2 = -10.3, -8.5, -5.5, -1.7, 1.2, 5.0, 8.2, 10.2
DS_HALF = 1.35
CB_TOP = 6.95


# ----------------------------------------------------------------------------------------- portals
def width(y):
    return COL - 0.03 - 0.21 * min(1.0, (y - 0.45) / (BEAM1 - 0.45)) if y <= BEAM1 else 0.41 - 0.35 * (y - BEAM1) / (H - 0.15 - BEAM1)


def column(b):
    f = b.lod == 0
    b.box("concrete", (-COL, 0, -COL), (COL, 0.40, COL), bevel=0.03 if f else 0, skip="y-", cuts={"y": [0.15]} if f else None)
    lv = [0.40, 2.05, 3.6, 5.1, 6.5, 7.8, 9.05, 10.2, 11.35, BEAM1, 13.7, H - 0.15]
    if b.lod == 1:
        lv = [0.40, 3.2, 5.9, 8.5, 11.0, BEAM1, H - 0.15]
    if b.lod == 2:
        lv = [0.40, BEAM1]
    for k in range(4):
        with b.at(rot_y=90 * k):
            for y0, y1, w in ((0.40, BEAM1, 0.12), (BEAM1, H - 0.15, 0.08))[: 1 if b.lod == 2 else 2]:
                b.leg((width(y0), y0, width(y0)), (width(y1), y1, width(y1)), w)
            for i, (y0, y1) in enumerate(zip(lv, lv[1:])):
                a, c = width(y0), width(y1)
                s = 1 if i % 2 else -1
                b.angle((s * a, y0, a), (-s * c, y1, c), 0.065, (0, 0, 1), far=y0 > 5)
                if f and y1 < H - 1 and i % 2:
                    b.angle((-c, y1, c), (c, y1, c), 0.055, (0, 0, 1), 0.01, far=y0 > 5)
            if f:
                b.box("galvanised-steel", (COL - 0.20, 0.40, COL - 0.20), (COL - 0.005, 0.422, COL - 0.005), bevel=0.003, skip="y-")
                for q, r in ((0.045, 0.045), (0.16, 0.16)):
                    b.bolt("galvanised-steel", (COL - q, 0.422, COL - r), (0, 1, 0), 0.016, 0.03)
    b.cyl("galvanised-steel", (0, H - 0.75 if b.lod < 2 else BEAM1, 0), (0, H, 0), 0.03 if b.lod < 2 else 0.25, 0.012, seg=6 if f else 3, caps=(False, f))
    if f:
        b.tube("copper", [(COL - 0.02, 1.3, COL - 0.30), (COL + -0.004, 0.45, COL - 0.30), (COL - 0.004, 0, COL - 0.30)], 0.009, 5)


def beam(b):
    """Lattice beam along X, square section, between the outer columns."""
    f = b.lod == 0
    x0, x1 = COLUMNS[0] + 0.40, COLUMNS[-1] - 0.40
    n = 24 if f else 11 if b.lod == 1 else 5
    h = 0.42
    faces = [((y, z), (y2, z2), nn) for y, z, y2, z2, nn in (
        (BEAM0, -h, BEAM1, -h, (0, 0, -1)), (BEAM1, h, BEAM0, h, (0, 0, 1)),
        (BEAM0, h, BEAM0, -h, (0, -1, 0)), (BEAM1, -h, BEAM1, h, (0, 1, 0)))]  # fmt: skip
    for (ya, za), (yb, zb), nn in faces:
        b.angle((x0, ya, za), (x1, ya, za), 0.10, nn)
        if b.lod == 2 and nn[1]:
            continue
        for k in range(n):
            xa, xb = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
            p, q = ((ya, za), (yb, zb)) if k % 2 else ((yb, zb), (ya, za))
            b.angle((xa, *p), (xb, *q), 0.05, nn, 0.012 if f else 0, far=True)


def wire_string(b, x):
    """Insulator string from the beam to the wire attachment, with its rings and clamp."""
    f = b.lod == 0
    y0, y1 = BEAM0 - 0.14, WIRE_Y + 0.16
    if b.lod == 2:
        b.cyl("porcelain", (x, BEAM0, 0), (x, WIRE_Y, 0), 0.09, seg=3, caps=(False, False))
        return
    b.box("galvanised-steel", (x - 0.012, y0 - 0.03, -0.03), (x + 0.012, BEAM0 + 0.02, 0.03))
    b.box("galvanised-steel", (x - 0.06, BEAM0 - 0.01, -0.42), (x + 0.06, BEAM0 + 0.012, 0.42))
    n = 13 if f else 6
    b.insulator((x, y0, 0), (x, y1, 0), 0.035, 0.127, n, 10 if f else 5, alternate=False)
    b.box("dark-metal", (x - 0.035, WIRE_Y - 0.05, -0.12), (x + 0.035, y1, 0.12), bevel=0.012 if f else 0)
    if f:
        b.torus("galvanised-steel", (x, y1 + 0.10, 0), (0, 1, 0), 0.20, 0.013, 18, 5)


# --------------------------------------------------------------------------------------- apparatus
def pedestal(b, z, top=BASE, r=0.115, wide=0.36, plate=0.30):
    """Tubular support on its foundation, with base plate, gussets, bolts and earthing."""
    f = b.lod == 0
    if b.lod == 2:
        b.cyl("galvanised-steel", (0, 0, z), (0, top, z), r * 1.2, seg=3, caps=(False, False))
        return
    b.box("concrete", (-wide - 0.1, 0, z - wide - 0.1), (wide + 0.1, 0.30, z + wide + 0.1), bevel=0.025 if f else 0, skip="y-", cuts={"y": [0.12]} if f else None)
    b.cyl("galvanised-steel", (0, 0.30, z), (0, top - 0.03, z), r, seg=12 if f else 5, caps=(False, False))
    b.box("galvanised-steel", (-plate, top - 0.03, z - plate), (plate, top, z + plate), bevel=0.004 if f else 0)
    if not f:
        return
    b.box("galvanised-steel", (-0.24, 0.30, z - 0.24), (0.24, 0.325, z + 0.24), bevel=0.003, skip="y-")
    for sx, sz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        for y0, s, w in ((0.325, 1, 0.12), (top - 0.03, -1, 0.15)):
            p = [(sx * r * 0.95, y0, z + sz * r * 0.95), (sx * (r + w), y0, z + sz * (r + w)), (sx * r * 0.95, y0 + s * 0.20, z + sz * r * 0.95)]
            n = (sz, 0, sx)
            b.add("galvanised-steel", p, [n] * 3, [(0, 1, 2)], tint=0.9)
            b.add("galvanised-steel", p, [(-n[0], 0, -n[2])] * 3, [(0, 1, 2)], tint=0.9)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.bolt("galvanised-steel", (sx * 0.19, 0.325, z + sz * 0.19), (0, 1, 0), 0.016, 0.035)
    b.tube("copper", fillet([(r + 0.004, 1.0, z + 0.02), (r + 0.012, 0.36, z + 0.02), (wide + 0.108, 0.33, z + 0.02), (wide + 0.108, 0, z + 0.02)], 0.05, 1), 0.008, 4)


def post(b, z, y0, y1, core=0.075, shed=0.135, sheds=13, x=0.0):
    f = b.lod == 0
    if b.lod == 2:
        b.cyl("porcelain", (x, y0, z), (x, y1, z), (core + shed) / 2, seg=3, caps=(False, False))
        return
    s = 10 if f else 5
    b.insulator((x, y0 + 0.07, z), (x, y1 - 0.06, z), core, shed, sheds if f else 5, s)
    for a, c in ((y0, y0 + 0.08), (y1 - 0.07, y1)):
        b.cyl("dark-metal", (x, a, z), (x, c, z), core + 0.035, seg=s, caps=(False, c == y1))


def terminal(b, y, z, x=0.0):
    if b.lod == 0:
        b.box("galvanised-steel", (x - 0.05, y - 0.012, z - 0.09), (x + 0.05, y + 0.012, z + 0.09), bevel=0.003)
        for q in (-0.05, 0.05):
            b.bolt("galvanised-steel", (x, y + 0.012, z + q), (0, 1, 0), 0.012, 0.014)


def ring(b, y, z, r, tube=0.02):
    if b.lod == 0:
        b.torus("galvanised-steel", (0, y, z), (0, 1, 0), r, tube, 18, 5)
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.4
            b.tube("galvanised-steel", [(0.05 * math.cos(a), y + 0.17, z + 0.05 * math.sin(a)), (r * math.cos(a), y, z + r * math.sin(a))], 0.007, 4)
    elif b.lod == 1:
        b.torus("galvanised-steel", (0, y, z), (0, 1, 0), r, tube * 1.2, 8, 3)


def arrester(b, z):
    pedestal(b, z)
    for x, zz in ((-0.18, -0.18), (0.18, -0.18), (0.0, 0.2)):  # insulated base: it feeds a surge counter
        if b.lod == 0:
            b.cyl("porcelain", (x, BASE, z + zz), (x, BASE + 0.09, z + zz), 0.035, seg=8)
    y0 = BASE + 0.09
    if b.lod < 2:
        b.cyl("dark-metal", (0, y0, z), (0, y0 + 0.03, z), 0.27, seg=16 if b.lod == 0 else 6)
    post(b, z, y0 + 0.03, BUS, 0.09, 0.15, 13)
    ring(b, BUS - 0.42, z, 0.36, 0.024)
    if b.lod == 0:
        b.box("painted-steel", (-0.075, 1.45, z - 0.225), (0.075, 1.65, z - 0.115), bevel=0.008, tint=0.9)
        b.cyl("window-glass", (0, 1.58, z - 0.225), (0, 1.58, z - 0.229), 0.045, seg=12, caps=(False, True))
        b.tube("copper", fillet([(0.24, y0 + 0.015, z - 0.10), (0.24, BASE - 0.2, z - 0.17), (0.0, 1.9, z - 0.17), (0, 1.65, z - 0.17)], 0.06, 2), 0.008, 4)


def voltage_transformer(b, z, capacitive):
    f = b.lod == 0
    pedestal(b, z)
    if b.lod == 2:
        b.box("painted-dark", (-0.28, BASE, z - 0.28), (0.28, BASE + 0.5, z + 0.28), skip="y-")
    elif capacitive:
        b.box("painted-dark", (-0.27, BASE, z - 0.27), (0.27, BASE + 0.44, z + 0.27), bevel=0.02 if f else 0, skip="y-")
    else:
        b.lathe("painted-dark", (0, BASE, z), (0, 1, 0), [(0.30, 0), (0.30, 0.42), (0.17, 0.52), (0.13, 0.52)], 18 if f else 6)
    post(b, z, BASE + (0.44 if capacitive else 0.52), BUS - (0.0 if capacitive else 0.20), 0.085, 0.145, 13)
    if f:
        b.box("dark-metal", (-0.12, BASE + 0.08, z - 0.36), (0.12, BASE + 0.32, z - 0.27), bevel=0.008)
        b.tube("rubber", fillet([(0, BASE + 0.08, z - 0.31), (0, 1.9, z - 0.16), (0, 0.30, z - 0.16)], 0.1, 2), 0.014, 5)
        if not capacitive:
            b.lathe("painted-dark", (0, BUS - 0.20, z), (0, 1, 0), [(0.13, 0), (0.17, 0.03), (0.17, 0.16), (0.10, 0.20), (0, 0.20)], 16)


def current_transformer(b, z):
    f = b.lod == 0
    pedestal(b, z)
    if b.lod == 2:
        post(b, z, BASE, BUS, 0.1, 0.16)
        b.cyl("painted-dark", (0, BUS - 0.35, z), (0, BUS + 0.35, z), 0.30, seg=5)
        return
    s = 18 if f else 7
    b.box("painted-dark", (-0.25, BASE, z - 0.25), (0.25, BASE + 0.26, z + 0.25), bevel=0.02 if f else 0, skip="y-")
    post(b, z, BASE + 0.26, BUS - 0.36, 0.10, 0.165, 13)
    b.lathe("painted-dark", (0, BUS - 0.38, z), (0, 1, 0), [(0.14, 0), (0.30, 0.10), (0.33, 0.16), (0.33, 0.52), (0.27, 0.64), (0.20, 0.66)], s, sharp=50)
    b.lathe("galvanised-steel", (0, BUS + 0.28, z), (0, 1, 0), [(0.20, 0), (0.20, 0.10), (0.15, 0.15), (0, 0.16)], s)
    b.cyl("galvanised-steel", (0, BUS, z - 0.50), (0, BUS, z + 0.50), 0.035, seg=8 if f else 4)
    if f:
        b.box("dark-metal", (-0.11, BASE + 0.03, z - 0.33), (0.11, BASE + 0.23, z - 0.25), bevel=0.008)
        b.tube("rubber", fillet([(0, BASE + 0.03, z - 0.29), (0, 1.9, z - 0.16), (0, 0.30, z - 0.16)], 0.1, 2), 0.014, 5)


def breaker(b, z):
    """Live-tank SF6-type pole: support column, vertical interrupter, spring drive in the cabinet."""
    f = b.lod == 0
    y_mid = 4.72
    if b.lod == 2:
        b.box("painted-steel", (-0.42, 1.0, z - 0.30), (0.42, 2.2, z + 0.30), tint=0.9)
        b.cyl("porcelain", (0, 2.2, z), (0, CB_TOP, z), 0.17, seg=4, caps=(False, True))
        return
    b.box("concrete", (-0.75, 0, z - 0.65), (0.75, 0.30, z + 0.65), bevel=0.025 if f else 0, skip="y-", cuts={"y": [0.12]} if f else None)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.box("galvanised-steel", (sx * 0.46, 0.30, z + sz * 0.36), (sx * 0.56, BASE, z + sz * 0.46), bevel=0.006 if f else 0, skip="y- y+")
            if f:
                b.box("galvanised-steel", (sx * 0.41, 0.30, z + sz * 0.31), (sx * 0.61, 0.322, z + sz * 0.51), bevel=0.003, skip="y-")
                b.bolt("galvanised-steel", (sx * 0.585, 0.322, z + sz * 0.485), (0, 1, 0), 0.016, 0.035)
    for sz in (-1, 1):
        if f:
            b.angle((-0.51, 0.40, z + sz * 0.46), (0.51, 0.98, z + sz * 0.46), 0.05, (0, 0, sz))
            b.angle((0.51, 0.40, z + sz * 0.46), (-0.51, 0.98, z + sz * 0.46), 0.05, (0, 0, sz), 0.012)
    b.box("galvanised-steel", (-0.60, BASE - 0.06, z - 0.50), (0.60, BASE, z + 0.50), bevel=0.006 if f else 0)
    b.box("painted-steel", (-0.40, 1.02, z - 0.34), (0.40, 2.32, z + 0.30), bevel=0.014 if f else 0, tint=0.9)
    if f:
        b.box("painted-steel", (-0.44, 2.32, z - 0.40), (0.44, 2.355, z + 0.34), bevel=0.008, tint=0.85)
        b.door(-0.36, 0.36, 1.06, 2.28, z - 0.342, t=0.018, vents=((1.13, 1.29, 4),))
        b.box("window-glass", (0.12, 1.86, z - 0.3745), (0.26, 1.96, z - 0.3712), skip="z+")
        for k, m in enumerate(("pilot-green", "pilot-amber")):
            b.dome(m, (-0.10 - 0.07 * k, 1.91, z - 0.371), (0, 0, -1), 0.014, 8, 2)
        b.label(p.atlas, "hv", -0.10, 0.10, 1.60, 1.80, z - 0.3717)
        b.tube("copper", [(0.565, 0.9, z), (0.575, 0.33, z + 0.36), (0.77, 0.32, z + 0.38), (0.77, 0, z + 0.38)], 0.009, 4)
        b.tube("rubber", fillet([(-0.2, 1.02, z), (-0.2, 0.30, z)], 0.05), 0.030, 6)
    s = 16 if f else 7
    b.cyl("dark-metal", (0, BASE, z), (0, BASE + 0.16, z), 0.21, seg=s, caps=(False, True), bevel=0.015 if f else 0)
    b.insulator((0, BASE + 0.16, z), (0, y_mid - 0.10, z), 0.105, 0.175, 15 if f else 6, 12 if f else 6)
    b.lathe("dark-metal", (0, y_mid - 0.12, z), (0, 1, 0), [(0.13, 0), (0.20, 0.03), (0.20, 0.27), (0.15, 0.30)], s)
    b.insulator((0, y_mid + 0.18, z), (0, CB_TOP - 0.16, z), 0.135, 0.205, 14 if f else 5, 12 if f else 6)
    b.lathe("dark-metal", (0, CB_TOP - 0.17, z), (0, 1, 0), [(0.17, 0), (0.22, 0.03), (0.22, 0.11), (0.12, 0.17), (0, 0.17)], s)
    b.box("galvanised-steel", (-0.06, y_mid - 0.012, z - 0.36), (0.06, y_mid + 0.012, z - 0.18), bevel=0.003 if f else 0)
    b.box("galvanised-steel", (-0.06, CB_TOP - 0.10, z + 0.20), (0.06, CB_TOP - 0.076, z + 0.40), bevel=0.003 if f else 0)


def disconnector(b, zc, earthing):
    """Centre-break disconnector: two rotating posts, arms closed at the middle, motor drive."""
    f = b.lod == 0
    y0 = BASE + 0.14
    for s in (-1, 1):
        z = zc + s * DS_HALF
        pedestal(b, z, plate=0.17)
        if b.lod < 2:
            b.cyl("dark-metal", (0, y0 - 0.01, z), (0, y0 + 0.06, z), 0.16, seg=14 if f else 6, bevel=0.01 if f else 0)
        post(b, z, y0 + 0.05, BUS - 0.12, 0.08, 0.14, 13)
        if b.lod == 2:
            continue
        b.box("galvanised-steel", (-0.09, BUS - 0.12, z - 0.13), (0.09, BUS - 0.03, z + 0.13), bevel=0.01 if f else 0)
        b.cyl("galvanised-steel", (0, BUS, z), (0, BUS, zc + s * 0.03), 0.040, 0.030, seg=10 if f else 4)
        if f:
            b.torus("galvanised-steel", (0, BUS, z), (0, 0, 1), 0.12, 0.012, 10, 4)
            b.box("copper", (-0.045, BUS - 0.03, zc - 0.10), (0.045, BUS + 0.035, zc + 0.10), bevel=0.01)
    if b.lod == 2:
        b.cyl("galvanised-steel", (0, BUS, zc - DS_HALF), (0, BUS, zc + DS_HALF), 0.05, seg=3, caps=(False, False))
        b.box("galvanised-steel", (-0.09, BASE, zc - DS_HALF), (0.09, BASE + 0.14, zc + DS_HALF), skip="z- z+")
        return
    for x in (-0.13, 0.05):
        b.box("galvanised-steel", (x, BASE, zc - DS_HALF - 0.25), (x + 0.08, y0, zc + DS_HALF + 0.25), bevel=0.004 if f else 0)
    if not f:
        return
    b.tube("galvanised-steel", [(0.17, y0 - 0.05, zc - DS_HALF), (0.17, y0 - 0.05, zc + DS_HALF)], 0.016, 6)
    # Drive cabinet on the northern support, with its vertical shaft.
    z = zc + DS_HALF
    b.box("painted-steel", (-0.20, 1.05, z - 0.42), (0.20, 1.62, z - 0.13), bevel=0.012, tint=0.9)
    b.box("dark-metal", (-0.10, 1.32, z - 0.426), (-0.07, 1.46, z - 0.42), bevel=0.003)
    b.cyl("galvanised-steel", (0.0, 1.62, z - 0.27), (0.0, BASE, z - 0.27), 0.020, seg=8, caps=(False, False))
    if earthing:  # open blade lying along the base, with its counterweight
        zz = zc - DS_HALF
        b.tube("galvanised-steel", [(-0.24, BASE + 0.10, zz), (-0.24, BASE + 0.16, zc + DS_HALF - 0.1)], 0.018, 6)
        b.box("dark-metal", (-0.29, BASE + 0.03, zz - 0.10), (-0.17, BASE + 0.17, zz + 0.10), bevel=0.012)


def phase(b, x, k):
    f = b.lod == 0
    with b.at(x=x):
        arrester(b, Z_SA1)
        voltage_transformer(b, Z_CVT, True)
        disconnector(b, Z_DS1, True)
        current_transformer(b, Z_CT)
        breaker(b, Z_CB)
        disconnector(b, Z_DS2, False)
        voltage_transformer(b, Z_VT, False)
        arrester(b, Z_SA2)
        for z in (Z_SA1, Z_CVT, Z_VT, Z_SA2):
            terminal(b, BUS + 0.012, z)
        # Conductors: rigid tube between neighbours, slack cable where a terminal must move.
        seg = 8 if f else 4 if b.lod == 1 else 3
        n = 8 if f else 4 if b.lod == 1 else 2
        r = 0.036 if b.lod < 2 else 0.05
        for z0, z1 in ((Z_SA1, Z_DS1 - DS_HALF), (Z_DS2 + DS_HALF, Z_SA2)):
            b.cyl("galvanised-steel", (0, BUS + 0.05 if f else BUS, z0 - 0.1), (0, BUS + 0.05 if f else BUS, z1 + 0.1), r, seg=seg, caps=(f, f))
        cable = "galvanised-steel"
        b.tube(cable, sag((0, BUS + 0.02, Z_DS1 + DS_HALF), (0, BUS, Z_CT - 0.5), 0.10, n), 0.020 if f else 0.03, 6 if f else 3)
        b.tube(cable, sag((0, BUS, Z_CT + 0.5), (0, 4.72, Z_CB - 0.34), 0.16, n), 0.020 if f else 0.03, 6 if f else 3)
        b.tube(cable, sag((0, CB_TOP - 0.09, Z_CB + 0.36), (0, BUS + 0.02, Z_DS2 - DS_HALF), 0.30, n), 0.020 if f else 0.03, 6 if f else 3)
        # Droppers from both portals.
        for z0, z1 in ((-WIRE_Z, Z_SA1), (WIRE_Z, Z_SA2)):
            pts = [lerp((0, WIRE_Y, z0), (0, BUS + 0.05, z1), t) + v3((0, 0, (z1 - z0) * -0.22 * math.sin(math.pi * t))) for t in (i / n for i in range(n + 1))]
            b.tube(cable, pts, 0.020 if f else 0.032, 6 if f else 3)
        for z in (-WIRE_Z, WIRE_Z):
            with b.at(z=z):
                wire_string(b, 0)
        if b.lod < 2:
            b.box("galvanised-steel", (-0.13, 1.80, Z_SA1 - 0.128), (0.13, 1.94, Z_SA1 - 0.118), tint=0.9)
            b.label(p.atlas, f"L{k + 1}", -0.12, 0.12, 1.81, 1.93, Z_SA1 - 0.1286)


# -------------------------------------------------------------------------------------- yard works
def trench(b, x0, x1, z0, z1, along):
    """Cable trench with separate precast covers."""
    f = b.lod == 0
    if b.lod == 2:
        b.box("concrete", (x0, 0, z0), (x1, 0.07, z1), skip="y-", tint=0.9)
        return
    n = max(1, round(((x1 - x0) if along == "x" else (z1 - z0)) / (1.0 if f else 6.0)))
    for k in range(n):
        g = 0.012
        a, c = k / n, (k + 1) / n
        with b.tone(1 - 0.05 * ((k * 5) % 4) / 3):
            if along == "x":
                b.box("concrete", (x0 + (x1 - x0) * a + g, 0, z0), (x0 + (x1 - x0) * c - g, 0.07, z1), skip="y-", tint=0.92)
            else:
                b.box("concrete", (x0, 0, z0 + (z1 - z0) * a + g), (x1, 0.07, z0 + (z1 - z0) * c - g), skip="y-", tint=0.92)


def yard(b):
    f = b.lod == 0
    xt = W * 0.12
    trench(b, xt - 0.35, xt + 0.35, -9.5, 11.0, "z")
    trench(b, -10.5, xt - 0.37, -0.5, 0.1, "x")
    trench(b, xt + 0.37, 10.5, -0.5, 0.1, "x")
    # Bay marshalling kiosk beside the trench.
    x, z = xt + 1.0, 2.2
    b.box("concrete", (x - 0.55, 0, z - 0.45), (x + 0.55, 0.22, z + 0.45), bevel=0.02 if f else 0, skip="y-")
    b.box("painted-steel", (x - 0.45, 0.22, z - 0.30), (x + 0.45, 1.95, z + 0.30), bevel=0.012 if f else 0, skip="y-", tint=0.9)
    if b.lod < 2:
        b.box("painted-steel", (x - 0.49, 1.95, z - 0.36), (x + 0.49, 2.0, z + 0.36), bevel=0.012 if f else 0, tint=0.85)
        for k in (0, 1):
            b.door(x - 0.43 + 0.43 * k, x + 0.43 * k, 0.28, 1.90, z - 0.302, hinge="x+" if k else "x-", t=0.018, vents=((0.38, 0.56, 4),))
        b.label(p.atlas, "name", x - 0.36, x - 0.08, 1.55, 1.64, z - 0.3322)
        b.label(p.atlas, "hv", x + 0.10, x + 0.32, 1.45, 1.67, z - 0.3322)
    if f:
        b.dome("pilot-green", (x - 0.22, 1.74, z - 0.332), (0, 0, -1), 0.014, 8, 2)
    # Floodlights on the inner portal columns, aimed at the apparatus.
    for x in (COLUMNS[1], COLUMNS[2]):
        for s in (-1, 1):
            z = s * (WIRE_Z - 0.95)
            if b.lod < 2:
                b.box("galvanised-steel", (x - 0.03, 7.02, s * (WIRE_Z - 0.5)), (x + 0.03, 7.07, z), skip="y-" if not f else "")
            b.lamp_head(x, 6.93, z, 0.42, 0.26, 0.09)


def build(b):
    f = b.lod == 0
    for s in (-1, 1):
        with b.at(z=s * WIRE_Z):
            for x in COLUMNS:
                with b.at(x=x):
                    column(b)
            beam(b)
    for k, x in enumerate(PHASES):
        phase(b, x, k)
    yard(b)
    if f:
        for x in (COLUMNS[0], COLUMNS[-1]):  # shield wires over the bay
            b.tube("galvanised-steel", sag((x, H - 0.2, -WIRE_Z), (x, H - 0.2, WIRE_Z), 0.35, 8), 0.009, 4)
    if b.lod < 2:
        x, y, z = COLUMNS[1], 2.4, -WIRE_Z - width(2.4)
        b.box("galvanised-steel", (x - 0.56, y - 0.22, z - 0.022), (x + 0.56, y + 0.26, z - 0.012))
        b.label(p.atlas, "name", x - 0.53, x + 0.07, y - 0.08, y + 0.11, z - 0.0226)
        b.label(p.atlas, "hv", x + 0.12, x + 0.52, y - 0.18, y + 0.22, z - 0.0226)


p = Piece("substation-ais", reach=1.4, rays=48)
p.atlas = Atlas(256, 192)
p.atlas.voltage("hv", 96)
p.atlas.board("name", ["AIS-220KV"], 160, 50)
for k in range(3):
    p.atlas.board(f"L{k + 1}", [f"L{k + 1}"], 80, 40)
p.build(build)
for x in (COLUMNS[1], COLUMNS[2]):
    for s in (-1, 1):
        p.lamp(x, 6.92, s * (WIRE_Z - 0.95))
for x in PHASES:
    p.pilot(x - 0.10, 1.91, Z_CB - 0.39)
    p.pilot(x - 0.17, 1.91, Z_CB - 0.39)
p.pilot(W * 0.12 + 0.78, 1.74, 2.2 - 0.35)
p.save(args["out"])
