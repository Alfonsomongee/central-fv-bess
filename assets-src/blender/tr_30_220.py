"""Main power transformer 30/220 kV with its oil bund and fire walls.

Origin at the centre of the bund, at ground level. The 220 kV bushings face -Z (south, towards the
switchyard) and their terminals sit where `evacuationConductors` of the web attaches the jumpers.
The 30 kV side leaves through an enclosed cable box on +Z: no live 30 kV parts within reach.
"""

import math

import numpy as np
from kit import Atlas, Dims, Piece, fillet, lerp, p_channel, p_ibeam, script_args, unit, v3

args = script_args()
d = Dims(args["dims"])
L = d["asset.main_trafo_length_m"]
W = d["asset.main_trafo_width_m"]
H = d["asset.main_trafo_height_m"]

XE, ZE = L / 2, W / 2
WALL_T, WALL_H = 0.35, H * 0.72
KERB_T, KERB_H = 0.22, 0.5
FLOOR = 0.10
TL, TW = L * 0.54, W * 0.52  # tank length and width
TX, TZ = TL / 2, TW / 2
T0, T1 = 0.74, 0.5 + H * 0.48  # tank bottom and cover
PHASES = (-TL * 0.32, 0.0, TL * 0.32)
HV_TOP = v3((0, H - 0.10, -TW * 0.47))  # wire terminal, as in substationLayout.ts
CONS_Z, CONS_Y, CONS_R = 0.86, T1 + 1.22, 0.50
TANK = "painted-dark"


def civil(b):
    f = b.lod == 0
    cuts = {"y": [0.3, 1.0, 2.5], "z": [-2.2, -1, 0, 1, 2.2]} if f else None
    for s in (-1, 1):
        x0, x1 = s * XE, s * (XE - WALL_T)
        b.box("concrete", (x0, 0, -ZE), (x1, WALL_H, ZE), bevel=0.025 if f else 0, skip="y-", cuts=cuts)
        b.box("concrete", (-XE + WALL_T, 0, s * ZE), (XE - WALL_T, KERB_H, s * (ZE - KERB_T)), bevel=0.02 if f else 0, skip="y- x- x+", cuts={"x": [-3.5, -2, 0, 2, 3.5]} if f else None)
        if f:
            for y in (WALL_H / 3, 2 * WALL_H / 3):  # joints of the precast panels
                for z in (-ZE - 0.0006, ZE + 0.0006):
                    b.quad("concrete", (min(x0, x1), y - 0.008, z), (max(x0, x1), y - 0.008, z), (max(x0, x1), y + 0.008, z), (min(x0, x1), y + 0.008, z), (0, 0, z), tint=0.45)
                for x, n in ((x1 - s * 0.0006, -s), (x0 + s * 0.0006, s)):
                    b.quad("concrete", (x, y - 0.008, -ZE), (x, y - 0.008, ZE), (x, y + 0.008, ZE), (x, y + 0.008, -ZE), (n, 0, 0), tint=0.45)
    b.grid("concrete", (-XE + WALL_T, FLOOR, -ZE + KERB_T), (L - 2 * WALL_T, 0, 0), (0, 0, W - 2 * KERB_T), 14 if f else 2, 8 if f else 1, normal=(0, 1, 0), tint=0.55)
    if b.lod < 2:
        for x in (-TL * 0.34, TL * 0.34):  # plinths and skid beams
            b.box("concrete", (x - 0.35, FLOOR, -TZ - 0.15), (x + 0.35, 0.46, TZ + 0.15), bevel=0.02 if f else 0, skip="y-")
            b.extrude("dark-metal", (x, 0.60, -TZ - 0.1), (x, 0.60, TZ + 0.1), p_ibeam(0.24, 0.28, 0.022, 0.016) if f else [(-0.12, -0.14), (0.12, -0.14), (0.12, 0.14), (-0.12, 0.14)], v=(0, 1, 0), caps=(True, True))


def tank(b):
    f = b.lod == 0
    y_fl = T1 - 0.42  # bell flange
    b.box(TANK, (-TX, T0, -TZ), (TX, y_fl, TZ), bevel=0.02 if f else 0, skip="y+", cuts={"y": [1.1, 2.2], "x": [-2, -1, 0, 1, 2], "z": [-0.8, 0.8]} if f else None)
    b.box(TANK, (-TX + 0.03, y_fl, -TZ + 0.03), (TX - 0.03, T1, TZ - 0.03), bevel=0.05 if f else 0, skip="y-", cuts={"x": [-2, -1, 0, 1, 2], "z": [-0.8, 0, 0.8]} if f else None)
    if b.lod == 2:
        return
    b.box(TANK, (-TX - 0.075, y_fl - 0.022, -TZ - 0.075), (TX + 0.075, y_fl + 0.022, TZ + 0.075), bevel=0.004 if f else 0, tint=0.95)
    b.box(TANK, (-TX - 0.06, T0 - 0.03, -TZ - 0.06), (TX + 0.06, T0 + 0.01, TZ + 0.06), bevel=0.004 if f else 0, tint=0.9)
    n = 7
    for s in (-1, 1):  # vertical stiffeners
        for k in range(n):
            x = -TX + 0.42 + k * (TL - 0.84) / (n - 1)
            if f:
                b.box(TANK, (x - 0.075, T0 + 0.05, s * TZ), (x + 0.075, y_fl - 0.03, s * (TZ + 0.075)), bevel=0.012, skip="z-" if s > 0 else "z+")
            else:
                b.box(TANK, (x - 0.075, T0 + 0.05, s * TZ), (x + 0.075, y_fl - 0.03, s * (TZ + 0.075)), skip="y- y+ " + ("z-" if s > 0 else "z+"))
    if not f:
        return
    for s in (-1, 1):
        for k in range(20):
            b.bolt("galvanised-steel", (-TX + 0.05 + k * (TL - 0.1) / 19, y_fl + 0.022, s * (TZ + 0.045)), (0, 1, 0), 0.016, 0.022)
        for k in range(11):
            b.bolt("galvanised-steel", (s * (TX + 0.045), y_fl + 0.022, -TZ + 0.05 + k * (TW - 0.1) / 10), (0, 1, 0), 0.016, 0.022)
        for x in (-TX + 0.22, TX - 0.22):  # jacking pads and lifting lugs
            b.box(TANK, (x - 0.12, T0 + 0.32, s * TZ), (x + 0.12, T0 + 0.36, s * (TZ + 0.17)), bevel=0.004)
            for q in (-0.09, 0.09):
                b.extrude(TANK, (x + q - 0.006, T0 + 0.36, s * TZ), (x + q + 0.006, T0 + 0.36, s * TZ), [(0, 0), (0.16, 0), (0, 0.24)], u=(0, 0, s), v=(0, 1, 0), caps=(True, True))
            b.cyl(TANK, (x, y_fl + 0.18, s * (TZ - 0.03)), (x, y_fl + 0.18, s * (TZ + 0.11)), 0.055, seg=12, bevel=0.01)
            b.cyl(TANK, (x, y_fl + 0.18, s * (TZ + 0.11)), (x, y_fl + 0.18, s * (TZ + 0.13)), 0.085, seg=12, bevel=0.006)
        # Oil valves at the bottom corners.
        x = s * (TX - 0.55)
        b.cyl(TANK, (x, T0 + 0.17, -TZ), (x, T0 + 0.17, -TZ - 0.16), 0.05, seg=10)
        b.cyl("galvanised-steel", (x, T0 + 0.17, -TZ - 0.10), (x, T0 + 0.17, -TZ - 0.13), 0.095, seg=12)
        b.cyl("dark-metal", (x, T0 + 0.17, -TZ - 0.13), (x, T0 + 0.17, -TZ - 0.26), 0.07, seg=10, bevel=0.012)
        b.torus("dark-metal", (x, T0 + 0.36, -TZ - 0.20), (0, 1, 0), 0.075, 0.010, 12, 5)
        b.cyl("galvanised-steel", (x, T0 + 0.22, -TZ - 0.20), (x, T0 + 0.37, -TZ - 0.20), 0.011, seg=6)
        # Earthing of the tank to the grid.
        x = s * (TX - 0.16)
        b.box("copper", (x - 0.02, FLOOR, -TZ - 0.082), (x + 0.02, T0 + 0.12, -TZ - 0.076))
        b.bolt("copper", (x, T0 + 0.08, -TZ - 0.082), (0, 0, -1), 0.014, 0.016)
    for x, z in ((-2.45, 0.05), (2.45, 0.35)):  # inspection hatches and relief valves on the cover
        b.cyl(TANK, (x, T1, z), (x, T1 + 0.05, z), 0.24, seg=20, caps=(False, True), bevel=0.01)
        for k in range(8):
            a = 2 * math.pi * k / 8
            b.bolt("galvanised-steel", (x + 0.205 * math.cos(a), T1 + 0.05, z + 0.205 * math.sin(a)), (0, 1, 0), 0.013, 0.014)
    for x in (-1.0, 1.0):
        b.cyl(TANK, (x, T1, -0.15), (x, T1 + 0.10, -0.15), 0.12, seg=14, caps=(False, True))
        b.cyl("dark-metal", (x, T1 + 0.10, -0.15), (x, T1 + 0.20, -0.15), 0.15, seg=14, bevel=0.02)


def radiators(b):
    """Two banks of panel radiators per side; the panels are stacked along X on their headers."""
    f = b.lod == 0
    y0, y1 = 1.25, T1 - 0.12
    xa, xb = TX + 0.36, XE - WALL_T - 0.10
    for sx in (-1, 1):
        with b.at(scale=(sx, 1, 1)):
            for sz in (-1, 1):
                zb = sz * 0.88
                if b.lod == 2:
                    b.box(TANK, (xa, y0, zb - 0.55), (xb, y1, zb + 0.55), skip="y-", tint=0.78)
                    continue
                for row in (-0.275, 0.275):
                    z = zb + row
                    n = 21 if f else 8
                    for k in range(n):
                        x = xa + 0.05 + k * (xb - xa - 0.10) / (n - 1)
                        with b.tone(0.97 if k % 2 else 1.0):
                            if f:
                                b.extrude(TANK, (x, y0, z), (x, y1, z), [(-0.25, 0), (-0.20, -0.012), (0.20, -0.012), (0.25, 0), (0.20, 0.012), (-0.20, 0.012)], u=(0, 0, 1), v=(1, 0, 0), caps=(False, True), sharp=60)
                            else:
                                b.box(TANK, (x - 0.022, y0, z - 0.25), (x + 0.022, y1, z + 0.25))
                    for y in (y0 + 0.09, y1 - 0.09):  # headers, with a flanged valve at the tank
                        b.cyl(TANK, (xa - 0.12, y, z), (xb, y, z), 0.045, seg=8 if f else 5, caps=(False, True))
                for y in (y0 + 0.09, y1 - 0.09):
                    b.cyl(TANK, (xa - 0.12, y, zb - 0.36), (xa - 0.12, y, zb + 0.36), 0.075, seg=12 if f else 6, bevel=0.01 if f else 0)
                    b.cyl(TANK, (TX - 0.01, y, zb), (xa - 0.12, y, zb), 0.085, seg=14 if f else 6, caps=(False, False))
                    if f:
                        for x in (TX + 0.05, TX + 0.115):
                            b.cyl(TANK, (x, y, zb), (x + 0.022, y, zb), 0.14, seg=16, tint=0.92)
                        for q in range(4):
                            a = math.pi * q / 2 + 0.785
                            b.bolt("galvanised-steel", (TX + 0.137, y + 0.115 * math.sin(a), zb + 0.115 * math.cos(a)), (1, 0, 0), 0.011, 0.014)
                        b.box("dark-metal", (TX + 0.075, y + 0.14, zb - 0.01), (TX + 0.112, y + 0.26, zb + 0.01), tint=0.9)
                # Fan frame on the outer face, blowing through the bank.
                zf = sz * (0.88 + 0.56)
                with b.at(rot_y=0 if sz < 0 else 180, scale=(1, 1, 1)):
                    m = 1 if sz < 0 else -1
                    zz = -abs(zf)
                    for k in range(2):
                        cx = m * (xa + 0.40 + k * 0.80)
                        for cy in (1.78,) if b.lod else (1.78, 2.72):
                            b.box("galvanised-steel", (cx - 0.40, cy - 0.40, zz - 0.02), (cx + 0.40, cy - 0.37, zz + 0.02))
                            b.box("galvanised-steel", (cx - 0.40, cy + 0.37, zz - 0.02), (cx + 0.40, cy + 0.40, zz + 0.02))
                            b.fan("galvanised-steel", "dark-metal", (cx, cy, zz - 0.03), (0, 0, -1), 0.34, seg=12 if f else 8, blades=5)
                    for x in (xa + 0.0, xa + 0.80, xa + 1.60):
                        b.box("galvanised-steel", (m * x - 0.02, y0, zz - 0.035), (m * x + 0.02, y1 - 0.2, zz), skip="z+")


def bushing(b, x):
    """220 kV oil-air bushing: turret with current transformers, flange, sheds, head and shield."""
    f = b.lod == 0
    top = HV_TOP + v3((x, 0, 0))
    foot = v3((x, T1 - 0.05, -TW * 0.20))
    ax = unit(top - foot)
    ln = float(np.linalg.norm(top - foot))
    at = lambda s: foot + ax * s  # noqa: E731
    seg = 16 if f else 8 if b.lod == 1 else 5
    if b.lod == 2:
        b.cyl(TANK, at(0), at(0.62), 0.27, seg=seg, caps=(False, True))
        b.cyl("porcelain", at(0.62), at(ln - 0.1), 0.18, 0.13, seg=seg, caps=(False, False))
        b.cyl("galvanised-steel", at(ln - 0.1), (x, H, HV_TOP[2]), 0.12, 0.05, seg=4)
        return
    b.lathe(TANK, at(0), ax, [(0.29, 0), (0.29, 0.50), (0.36, 0.50), (0.36, 0.56), (0.21, 0.56)] if f else [(0.29, 0), (0.29, 0.56), (0.2, 0.56)], seg)
    b.lathe("dark-metal", at(0.56), ax, [(0.27, 0), (0.27, 0.05), (0.19, 0.07), (0.17, 0.16), (0.155, 0.16)] if f else [(0.25, 0), (0.17, 0.14)], seg)
    # Tapered insulator: the sheds follow the cone of the core.
    s0, s1 = 0.70, ln - 0.20
    n = 23 if f else 9
    prof = []
    for k in range(n):
        t = (k + 0.5) / n
        core = 0.150 - 0.045 * t
        shed = core + (0.082 if k % 2 == 0 else 0.052)
        h = (s1 - s0) * t
        p_ = (s1 - s0) / n
        prof += [(core, h - 0.42 * p_), (shed, h - 0.08 * p_)]
    prof.append((0.105, s1 - s0))
    b.lathe("porcelain", at(s0), ax, prof, seg, sharp=20)
    b.lathe("galvanised-steel", at(ln - 0.20), ax, [(0.10, 0), (0.135, 0.02), (0.135, 0.13), (0.06, 0.15), (0.03, 0.15), (0.03, 0.20)], seg)
    b.cyl("galvanised-steel", at(ln - 0.03), (x, H, HV_TOP[2]), 0.026, seg=8)
    if f:
        b.torus("galvanised-steel", at(ln - 0.27), ax, 0.23, 0.022, 20, 6)
        for k in range(3):
            a = 2 * math.pi * k / 3
            u = unit(np.cross(ax, (1, 0, 0)))
            w = np.cross(ax, u)
            e = u * math.cos(a) + w * math.sin(a)
            b.tube("galvanised-steel", [at(ln - 0.16) + e * 0.12, at(ln - 0.27) + e * 0.22], 0.008, 4)
        for k in range(8):
            a = 2 * math.pi * k / 8
            u = unit(np.cross(ax, (1, 0, 0)))
            w = np.cross(ax, u)
            b.bolt("galvanised-steel", at(0.56) + (u * math.cos(a) + w * math.sin(a)) * 0.325, ax, 0.014, 0.018)
        b.box("dark-metal", (x - 0.09, T1 + 0.20, -TW * 0.20 - 0.44), (x + 0.09, T1 + 0.36, -TW * 0.20 - 0.32), bevel=0.006)


def neutral(b):
    f = b.lod == 0
    if b.lod == 2:
        return
    x, z = TX - 0.32, -0.62
    b.cyl(TANK, (x, T1 - 0.02, z), (x, T1 + 0.22, z), 0.15, seg=14 if f else 6, caps=(False, True), bevel=0.01 if f else 0)
    b.insulator((x, T1 + 0.22, z), (x, T1 + 1.12, z), 0.062, 0.115, 12 if f else 5, 12 if f else 6)
    b.cyl("galvanised-steel", (x, T1 + 1.12, z), (x, T1 + 1.24, z), 0.05, seg=10 if f else 4)
    if f:
        # Bar from the neutral to the earth grid, on stand-off insulators along the tank end.
        xb = TX + 0.115
        b.tube("copper", fillet([(x, T1 + 1.22, z), (xb, T1 + 1.22, z), (xb, FLOOR, z)], 0.10, 3), 0.014, 6)
        for y in (T1 - 0.2, 2.4, 1.2):
            b.cyl("porcelain", (TX, y, z), (xb, y, z), 0.028, seg=8, caps=(False, False))


def conservator(b):
    f = b.lod == 0
    c = v3((0, CONS_Y, CONS_Z))
    hl = 2.05
    b.lathe(TANK, c - v3((hl, 0, 0)), (1, 0, 0), [(0, 0), (CONS_R * 0.72, 0.03), (CONS_R, 0.13), (CONS_R, 2 * hl - 0.13), (CONS_R * 0.72, 2 * hl - 0.03), (0, 2 * hl)] if b.lod < 2 else [(0, 0), (CONS_R, 0.05), (CONS_R, 2 * hl - 0.05), (0, 2 * hl)], 22 if f else 12 if b.lod == 1 else 6, sharp=50)
    if b.lod == 2:
        return
    for x in (-1.35, 1.35):  # saddle frames
        for z in (CONS_Z - 0.38, CONS_Z + 0.38):
            b.box(TANK, (x - 0.05, T1 - 0.02, z - 0.05), (x + 0.05, CONS_Y - 0.30, z + 0.05), bevel=0.006 if f else 0, skip="y-")
        b.box(TANK, (x - 0.044, CONS_Y - 0.56, CONS_Z - 0.43), (x + 0.044, CONS_Y - 0.42, CONS_Z + 0.43), bevel=0.006 if f else 0)
        if f:
            b.torus(TANK, (x, CONS_Y, CONS_Z), (1, 0, 0), CONS_R + 0.004, 0.018, 22, 3)
            b.box(TANK, (x - 0.004, T1 + 0.05, CONS_Z - 0.33), (x + 0.004, T1 + 0.30, CONS_Z + 0.33))
    seg = 10 if f else 5
    # Pipe with the gas relay between its two valves.
    pipe = [(-0.62, T1 - 0.02, 0.10), (-0.62, T1 + 0.36, 0.10), (-0.62, T1 + 0.44, CONS_Z - 0.08), (-0.62, CONS_Y - CONS_R + 0.04, CONS_Z - 0.08)]
    b.tube(TANK, fillet(pipe, 0.12, 4 if f else 1), 0.045, seg)
    b.tube(TANK, fillet([(1.75, CONS_Y - CONS_R + 0.05, CONS_Z), (1.75, T1 + 0.45, CONS_Z), (1.75, T1 + 0.45, TZ + 0.20), (1.75, 1.75, TZ + 0.20)], 0.12, 4 if f else 1), 0.022, 6 if f else 4)
    b.cyl("window-glass", (1.75, 1.75, TZ + 0.20), (1.75, 1.42, TZ + 0.20), 0.075, seg=14 if f else 6)
    if f:
        for y, r in ((1.75, 0.09), (1.42, 0.09)):
            b.cyl("dark-metal", (1.75, y - 0.02, TZ + 0.20), (1.75, y + 0.02, TZ + 0.20), r, seg=14, bevel=0.006)
        p0, p1 = v3((-0.62, T1 + 0.372, 0.30)), v3((-0.62, T1 + 0.418, 0.58))
        b.box("dark-metal", lerp(p0, p1, 0.15) - v3((0.085, 0.08, 0)), lerp(p0, p1, 0.85) + v3((0.085, 0.09, 0)), bevel=0.012)
        b.box("window-glass", (-0.71, T1 + 0.36, 0.38), (-0.704, T1 + 0.44, 0.50), skip="x+")
        for t in (0.0, 1.0):
            q = lerp(p0, p1, t)
            b.cyl("galvanised-steel", q - v3((0, 0, 0.012)), q + v3((0, 0, 0.012)), 0.085, seg=12)
        # Oil level gauge on the end cover.
        b.cyl("dark-metal", (-hl + 0.02, CONS_Y - 0.12, CONS_Z), (-hl - 0.03, CONS_Y - 0.12, CONS_Z), 0.11, seg=18, bevel=0.01)
        b.cyl("label", (-hl - 0.03, CONS_Y - 0.12, CONS_Z), (-hl - 0.032, CONS_Y - 0.12, CONS_Z), 0.09, seg=18, caps=(False, False))


def cable_box(b):
    """Enclosed 30 kV termination box on the north wall, single-core cables going into the ground."""
    f = b.lod == 0
    z0, z1 = TZ, TZ + 0.62
    b.box(TANK, (-1.35, 1.55, z0), (1.35, 2.95, z1), bevel=0.012 if f else 0, skip="z-", tint=0.95)
    if b.lod == 2:
        return
    b.box(TANK, (-1.40, 2.95, z0), (1.40, 3.0, z1 + 0.05), bevel=0.006 if f else 0, skip="z-", tint=0.9)
    for ph in range(3):
        for k in range(3 if f else 1):
            x = -0.95 + ph * 0.95 + (k - 1 if f else 0) * 0.20
            z = z1 - 0.26
            b.tube("rubber", [(x, 1.56, z), (x, 1.0, z), (x, FLOOR, z)], 0.036 if f else 0.09, 8 if f else 4)
            if f:
                b.cyl("galvanised-steel", (x, 1.55, z), (x, 1.47, z), 0.055, seg=8)
    if not f:
        return
    for s in (-1, 0, 1):  # bolted covers
        b.box(TANK, (s * 0.88 - 0.40, 1.68, z1), (s * 0.88 + 0.40, 2.82, z1 + 0.014), bevel=0.005, skip="z-")
        for y in (1.73, 2.25, 2.77):
            for q in (-0.36, 0.36):
                b.bolt("galvanised-steel", (s * 0.88 + q, y, z1 + 0.014), (0, 0, 1), 0.011, 0.012)
    b.box("galvanised-steel", (-1.35, 0.80, z1 - 0.32), (1.35, 0.86, z1 - 0.20), bevel=0.005)
    for x in (-1.25, 1.25):
        b.box("galvanised-steel", (x - 0.03, FLOOR, z1 - 0.29), (x + 0.03, 1.55, z1 - 0.23), skip="y- y+")
    with b.at(rot_y=180):
        b.label(p.atlas, "hv", -0.14, 0.14, 2.32, 2.60, -z1 - 0.0146)


def controls(b):
    """Tap changer and its drive, control cabinet, ladder, conduits, plates and lights."""
    f = b.lod == 0
    zf = -TZ - 0.09
    if b.lod == 2:
        b.box("painted-steel", (-0.95, 0.95, zf - 0.34), (-0.05, 2.35, zf), skip="z+", tint=0.9)
        return
    # Tap changer head and drive shaft.
    b.cyl(TANK, (-0.95, T1, 0.42 - 0.35), (-0.95, T1 + 0.20, 0.42 - 0.35), 0.27, seg=20 if f else 8, caps=(False, True), bevel=0.02 if f else 0)
    b.box("dark-metal", (-1.05, T1 + 0.20, -0.02), (-0.85, T1 + 0.33, 0.18), bevel=0.01 if f else 0, skip="y-")
    if f:
        b.tube("galvanised-steel", [(-0.95, T1 + 0.26, 0.0), (-0.95, T1 + 0.26, zf - 0.06)], 0.018, 6)
        b.box("dark-metal", (-1.02, T1 + 0.19, zf - 0.13), (-0.88, T1 + 0.33, zf + 0.01), bevel=0.01)
        b.tube("galvanised-steel", [(-0.95, T1 + 0.2, zf - 0.06), (-0.95, 2.2, zf - 0.06)], 0.018, 6)
    # Drive box and control cabinet.
    for x0, x1, y0, y1, dp in ((-1.25, -0.62, 1.0, 2.2, 0.34), (0.02, 1.12, 0.88, 2.42, 0.38)):
        b.box("painted-steel", (x0, y0, zf - dp), (x1, y1, zf), bevel=0.012 if f else 0, skip="z+", tint=0.9)
        b.box("painted-steel", (x0 - 0.03, y1, zf - dp - 0.04), (x1 + 0.03, y1 + 0.035, zf), bevel=0.008 if f else 0, tint=0.85)
        leaves = 1 if x1 - x0 < 0.8 else 2
        for k in range(leaves):
            w = (x1 - x0 - 0.05) / leaves
            b.door(x0 + 0.025 + k * w, x0 + 0.025 + (k + 1) * w, y0 + 0.03, y1 - 0.03, zf - dp - 0.002, hinge="x+" if k else "x-", t=0.018, vents=((y0 + 0.08, y0 + 0.24, 4),) if f else ())
    fz = zf - 0.38 - 0.031
    b.label(p.atlas, "name", 1.55, 2.25, 1.75, 1.97, -TZ - 0.098)
    b.box("galvanised-steel", (1.53, 1.73, -TZ - 0.097), (2.27, 1.99, -TZ - 0.075), skip="z+")
    if not f:
        return
    b.label(p.atlas, "hv", 0.20, 0.40, 1.95, 2.15, fz - 0.0006)
    b.label(p.atlas, "hv", -1.02, -0.86, 1.92, 2.08, zf - 0.34 - 0.0322)
    for k, m in enumerate(("pilot-green", "pilot-green", "pilot-amber")):
        b.cyl("dark-metal", (0.72 + k * 0.08, 2.1, fz + 0.004), (0.72 + k * 0.08, 2.1, fz - 0.008), 0.022, seg=10)
        b.dome(m, (0.72 + k * 0.08, 2.1, fz - 0.008), (0, 0, -1), 0.016, 8, 2)
    # Rating plate.
    b.box("galvanised-steel", (1.62, 1.18, -TZ - 0.092), (2.10, 1.62, -TZ - 0.075), bevel=0.003, skip="z+", tint=0.85)
    # Cable tray and conduits from the cabinet to the cover.
    for k in range(3):
        x = 1.22 + k * 0.045
        b.tube("rubber" if k % 2 else "galvanised-steel", fillet([(x - 0.12 - k * 0.02, 1.0, zf - 0.1), (x, 0.92 - 0.01 * k, zf - 0.06), (x, T1 - 0.24, zf - 0.06), (x, T1 + 0.05, zf + 0.04), (x, T1 + 0.05, -0.75 + 0.05 * k)], 0.08, 2), 0.012, 4)
    b.extrude("galvanised-steel", (1.29, T1 + 0.03, -TZ + 0.02), (1.29, T1 + 0.03, 1.2), p_channel(0.20, 0.05, 0.004), u=(1, 0, 0), v=(0, 1, 0))
    for x in PHASES:
        b.tube("rubber", fillet([(x, T1 + 0.24, -TW * 0.20 - 0.44), (x, T1 + 0.03, -TW * 0.20 - 0.50), (1.29 if x > -1 else -0.6, T1 + 0.03, -TW * 0.20 - 0.50)], 0.07, 2), 0.011, 4)
    # Ladder with a locked guard plate, and a rail on the cover.
    xl = -2.05
    for q in (-0.19, 0.19):
        b.tube("galvanised-steel", fillet([(xl + q, FLOOR + 0.3, zf - 0.12), (xl + q, T1 + 1.0, zf - 0.12), (xl + q, T1 + 1.0, -TZ + 0.35), (xl + q, T1, -TZ + 0.35)], 0.14, 3), 0.018, 6)
    for k in range(13):
        y = FLOOR + 0.5 + k * 0.28
        b.cyl("galvanised-steel", (xl - 0.19, y, zf - 0.12), (xl + 0.19, y, zf - 0.12), 0.012, seg=5, caps=(False, False))
    for y in (1.3, 3.2):
        for q in (-0.19, 0.19):
            b.cyl("galvanised-steel", (xl + q, y, zf - 0.12), (xl + q, y, -TZ), 0.012, seg=5, caps=(False, False))
    # Winding and oil thermometers.
    for k in range(3):
        x = 2.45
        y = 2.72 - k * 0.24
        b.cyl("dark-metal", (x, y, -TZ), (x, y, -TZ - 0.09), 0.085, seg=16, bevel=0.008)
        b.cyl("window-glass", (x, y, -TZ - 0.09), (x, y, -TZ - 0.093), 0.068, seg=14, caps=(False, True))


def lights(b):
    for s in (-1, 1):
        x = s * (XE - WALL_T - 0.16)
        if b.lod < 2:
            b.box("galvanised-steel", (s * (XE - WALL_T), WALL_H - 0.42, -ZE + 0.18), (x, WALL_H - 0.38, -ZE + 0.24), skip="x+" if s > 0 else "x-")
        b.lamp_head(x, WALL_H - 0.50, -ZE + 0.21, 0.28, 0.20, 0.08)


def build(b):
    civil(b)
    tank(b)
    radiators(b)
    for x in PHASES:
        bushing(b, x)
    neutral(b)
    conservator(b)
    cable_box(b)
    controls(b)
    lights(b)


p = Piece("tr-30-220", reach=1.6, rays=64)
p.atlas = Atlas(320, 96)
p.atlas.voltage("hv", 96)
p.atlas.board("name", ["TR-30-220"], 224, 70)
p.build(build)
for s in (-1, 1):
    p.lamp(s * (XE - WALL_T - 0.16), WALL_H - 0.51, -ZE + 0.21)
for k in range(3):
    p.pilot(0.72 + k * 0.08, 2.1, -TZ - 0.09 - 0.44)
p.save(args["out"])
