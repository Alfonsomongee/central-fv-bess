"""Inverter and transformation station of a PV block: housing with inverters and RMU, 30 kV transformer.

Origin at the centre of the plinth at ground level; doors and air intakes face -Z (south).
"""

from kit import Atlas, Dims, Piece, script_args

args = script_args()
d = Dims(args["dims"])
L = d["asset.mv_station_length_m"]
W = d["asset.mv_station_width_m"]
H = d["asset.mv_station_height_m"]

XE, ZE = L / 2, W / 2
Y0 = 0.28
HX0, HX1 = -L * 0.48, L * 0.14  # housing
TX0, TX1 = L * 0.20, L * 0.495  # transformer bay
ZF, ZB = -ZE + 0.25, ZE - 0.14  # the lamp stays over the plinth
TOP = H - 0.09


def housing(b):
    f = b.lod == 0
    b.box("painted-steel", (HX0, Y0 + 0.10, ZF), (HX1, TOP, ZB), bevel=0.014 if f else 0, skip="y-", cuts={"y": [0.7, 1.7], "x": [-2, -1, 0], "z": [-0.5, 0.5]} if f else None)
    b.box("painted-dark", (HX0 + 0.02, Y0, ZF + 0.02), (HX1 - 0.02, Y0 + 0.10, ZB - 0.02), skip="y- y+", tint=0.6)
    b.box("painted-steel", (HX0 - 0.06, TOP, ZF - 0.07), (HX1 + 0.06, H, ZB + 0.07), bevel=0.016 if f else 0, tint=0.88)
    if b.lod == 2:
        b.quad("dark-metal", (HX0 + 0.15, 0.6, ZF - 0.005), (HX0 + 2.0, 0.6, ZF - 0.005), (HX0 + 2.0, 1.1, ZF - 0.005), (HX0 + 0.15, 1.1, ZF - 0.005), (0, 0, -1))
        return
    y0, y1 = Y0 + 0.16, TOP - 0.10
    # Two inverter sections with air intakes, then the medium-voltage section.
    w = 1.06
    for s in range(2):
        xs = HX0 + 0.09 + s * (w + 0.04)
        for k in (0, 1):
            b.door(xs + k * w / 2, xs + (k + 1) * w / 2, y0, y1, ZF - 0.002, hinge="x+" if k else "x-", vents=((y0 + 0.10, y0 + 0.62, 9), (y1 - 0.44, y1 - 0.14, 6)) if f else ((y0 + 0.10, y0 + 0.62, 9),))
    xm = HX0 + 0.09 + 2 * (w + 0.04)
    b.door(xm, HX1 - 0.09, y0, y1, ZF - 0.002, hinge="x-", vents=((y0 + 0.10, y0 + 0.36, 5),))
    zf = ZF - 0.002 - 0.024 - 0.0116
    b.label(p.atlas, "name", (xm + HX1) / 2 - 0.27, (xm + HX1) / 2 + 0.21, 2.30, 2.45, zf)
    b.label(p.atlas, "hv", (xm + HX1) / 2 - 0.17, (xm + HX1) / 2 + 0.11, 1.90, 2.18, zf)
    if f:
        for s in range(2):
            x = HX0 + 0.09 + s * (w + 0.04)
            b.box("dark-metal", (x + 0.13, 1.74, zf - 0.006), (x + 0.40, 1.92, zf + 0.004), bevel=0.004)
            b.box("window-glass", (x + 0.15, 1.76, zf - 0.0075), (x + 0.38, 1.90, zf - 0.006), skip="z+")
            for k, m in enumerate(("pilot-green", "pilot-amber")):
                b.dome(m, (x + 0.17 + k * 0.08, 1.68, zf), (0, 0, -1), 0.014, 8, 2)
            b.label(p.atlas, "hv", x + 0.67, x + 0.85, 1.70, 1.88, zf)
    # Air outlet hoods on the back wall, and the back doors of the MV section.
    with b.at(rot_y=180):
        for s in range(2):
            x = -(HX0 + 0.09 + s * (w + 0.04)) - w
            b.louvre(x + 0.06, x + w - 0.06, 0.62, 1.42, -ZB - 0.002, 12 if f else 4, 0.05, "painted-steel", "painted-steel", 0.04)
            b.louvre(x + 0.06, x + w - 0.06, 1.72, 2.62, -ZB - 0.002, 13 if f else 4, 0.05, "painted-steel", "painted-steel", 0.04)
        b.door(-HX1 + 0.09, -xm, y0, y1, -ZB - 0.002)
    with b.at(rot_y=90):  # end wall
        b.louvre(-0.6, 0.6, 2.05, 2.62, HX0 - 0.002, 8 if f else 3, 0.04, "painted-steel", "painted-steel", 0.04)
    if f:
        # Lifting lugs and the earthing strap.
        for x in (HX0 + 0.12, HX1 - 0.12):
            for z, s in ((ZF, -1), (ZB, 1)):
                b.box("dark-metal", (x - 0.05, TOP - 0.16, min(z, z + s * 0.03)), (x + 0.05, TOP - 0.04, max(z, z + s * 0.03)), bevel=0.006)
        b.box("copper", (HX0 + 0.05, Y0, ZF - 0.004), (HX0 + 0.08, Y0 + 0.2, ZF), skip="z+")


def transformer(b):
    f = b.lod == 0
    y0, y1 = Y0 + 0.12, 2.0
    b.small_transformer(TX0 + 0.10, TX1 - 0.08, -0.98, 0.98, y0, y1, faces="x+ z- z+")
    if b.lod == 2:
        b.box("galvanised-steel", (TX0, H - 0.75, ZF), (TX1, H - 0.72, ZB), skip="y-")
        return
    x = (TX0 + TX1) / 2 - 0.05
    for k in range(3):
        z = 0.72 - k * 0.20
        b.elbow(x - 0.15, y1, z, [(x - 0.5, y1 + 0.19 + 0.02 * k, z), (HX1 - 0.02, y1 + 0.19 + 0.02 * k, z)])
    for z0 in (-0.70, -0.16):  # enclosed bus ducts, one per inverter winding
        b.box("painted-steel", (HX1 - 0.01, y1 + 0.02, z0), (x + 0.30, y1 + 0.26, z0 + 0.36), bevel=0.01 if f else 0, skip="x-", tint=0.88)
    b.cyl("dark-metal", (TX1 - 0.40, y1, 0.86), (TX1 - 0.40, y1 + 0.16, 0.86), 0.05, seg=12 if f else 5, bevel=0.01 if f else 0)
    # Fence with vertical bars around the bay, and a light sun roof.
    t = 0.02
    yb, yt = Y0, 2.42
    runs = [((TX0 - 0.20, ZF), (TX1, ZF)), ((TX1, ZF), (TX1, ZB)), ((TX1, ZB), (TX0 - 0.20, ZB))]
    for (xa, za), (xb, zb) in runs:
        along_x = za == zb
        for y in (yb + 0.08, 1.30, 2.02):
            if along_x:
                b.box("galvanised-steel", (min(xa, xb), y - t, za - t), (max(xa, xb), y + t, za + t), skip="x- x+")
            else:
                b.box("galvanised-steel", (xa - t, y - t, min(za, zb)), (xa + t, y + t, max(za, zb)), skip="z- z+")
        if f:
            ln = abs(xb - xa) + abs(zb - za)
            n = round(ln / 0.075)
            for k in range(1, n):
                q = k / n
                xx, zz = xa + (xb - xa) * q, za + (zb - za) * q
                b.box("galvanised-steel", (xx - 0.004, yb + 0.08, zz - 0.004), (xx + 0.004, 2.02, zz + 0.004), skip="y- y+")
    for xx in (TX0 - 0.20, TX1):
        for zz in (ZF, ZB):
            b.box("galvanised-steel", (xx - 0.025, yb, zz - 0.025), (xx + 0.025, yt, zz + 0.025), skip="y-", bevel=0.004 if f else 0)
    b.box("galvanised-steel", (TX0 - 0.24, yt, ZF - 0.06), (TX1 + 0.025, yt + 0.03, ZB + 0.06), bevel=0.004 if f else 0)
    b.box("galvanised-steel", (TX0 + 0.42, 1.62, ZF - 0.030), (TX0 + 0.78, 1.98, ZF - 0.022))
    b.label(p.atlas, "hv", TX0 + 0.44, TX0 + 0.76, 1.64, 1.96, ZF - 0.0306)
    if f:
        b.box("dark-metal", (TX0 + 0.86, 1.22, ZF - 0.05), (TX0 + 0.98, 1.38, ZF - 0.02), bevel=0.006)


def build(b):
    f = b.lod == 0
    b.box("concrete", (-XE, 0, -ZE), (XE, Y0, ZE), bevel=0.025 if f else 0, skip="y-", cuts={"x": [-2, -1, 0, 1, 2], "z": [-0.7, 0, 0.7]} if f else None)
    housing(b)
    transformer(b)
    b.lamp_head(HX1 - 0.40, TOP - 0.10, ZF - 0.16, 0.32, 0.16, 0.05)


p = Piece("mv-station", reach=0.9, rays=64)
p.atlas = Atlas(192, 64)
p.atlas.voltage("hv", 64)
p.atlas.board("name", ["CT 30 kV"], 128, 40)
p.build(build)
p.lamp(HX1 - 0.40, TOP - 0.11, ZF - 0.16)
for s in range(2):
    for k in range(2):
        p.pilot(HX0 + 0.09 + s * 1.10 + 0.17 + k * 0.08, 1.68, ZF - 0.05)
p.save(args["out"])
