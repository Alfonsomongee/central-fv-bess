"""Medium-voltage skid of a battery block: 30 kV transformer, ring main unit and LV cabinet.

Origin at the centre of the plinth at ground level; the cabinets open towards -Z (south).
"""

from kit import Atlas, Dims, Piece, p_channel, script_args

args = script_args()
d = Dims(args["dims"])
L = d["asset.bess_skid_length_m"]
W = d["asset.bess_skid_width_m"]
H = d["asset.bess_skid_height_m"]

XE, ZE = L / 2, W / 2
PLINTH, FRAME = 0.18, 0.32
X_CAB = 0.16  # the cabinets fill the +X part, the transformer the rest
ZF = -ZE + 0.23  # the lamp and the roof edge stay over the plinth


def build(b):
    f = b.lod == 0
    b.box("concrete", (-XE, 0, -ZE), (XE, PLINTH, ZE), bevel=0.02 if f else 0, skip="y-", cuts={"x": [-0.6, 0, 0.6], "z": [-0.6, 0, 0.6]} if f else None)
    # Galvanised base frame with forklift openings.
    for s in (-1, 1):
        if f:
            with b.at(rot_y=0 if s < 0 else 180):
                b.extrude("galvanised-steel", (-XE + 0.05, (PLINTH + FRAME) / 2, -ZE + 0.075), (XE - 0.05, (PLINTH + FRAME) / 2, -ZE + 0.075), p_channel(FRAME - PLINTH, 0.05, 0.007), u=(0, 1, 0), v=(0, 0, 1), caps=(True, True))
        elif b.lod == 1:
            z = s * (ZE - 0.075)
            b.box("galvanised-steel", (-XE + 0.05, PLINTH, z - 0.025), (XE - 0.05, FRAME, z + 0.025), skip="y-")
    if b.lod < 2:
        for x in (-XE + 0.07, X_CAB - 0.04, XE - 0.07):
            b.box("galvanised-steel", (x - 0.022, PLINTH, -ZE + 0.052), (x + 0.022, FRAME - 0.001, ZE - 0.052), skip="y-")
        b.box("galvanised-steel", (-XE + 0.05, PLINTH, -0.9), (X_CAB, PLINTH + 0.02, 0.9), skip="y-", tint=0.7)
    # Transformer.
    tx0, tx1, tz0, tz1, ty0, ty1 = -XE + 0.07, X_CAB - 0.06, -0.86, 0.86, FRAME + 0.09, 1.92
    b.small_transformer(tx0, tx1, tz0, tz1, ty0, ty1)
    xm = (tx0 + 0.14 + tx1) / 2
    for k in range(3):
        z = -0.10 - k * 0.19
        x = xm - 0.10
        b.elbow(x, ty1, z, [(x + 0.3, ty1 + 0.19 + 0.03 * k, z), (X_CAB + 0.04, ty1 + 0.19 + 0.03 * k, z)])
    if b.lod < 2:
        # Enclosed LV bus duct to the cabinet, oil level and pressure protection.
        b.box("painted-steel", (xm - 0.34, ty1, 0.16), (X_CAB + 0.01, ty1 + 0.30, 0.66), bevel=0.01 if f else 0, skip="y- x+", tint=0.88)
        b.cyl("dark-metal", (tx0 + 0.32, ty1, 0.02), (tx0 + 0.32, ty1 + 0.16, 0.02), 0.045, seg=12 if f else 5, bevel=0.01 if f else 0)
    if f:
        for x in (tx0 + 0.24, tx1 - 0.12):
            for z in (tz0 + 0.20, tz1 - 0.20):
                b.torus("dark-metal", (x, ty1 + 0.035, z), (1, 0, 0), 0.035, 0.009, 10, 4)
        b.cyl("dark-metal", (tx0 + 0.32, ty0 + 0.10, tz0 + 0.14), (tx0 + 0.32, ty0 + 0.10, tz0 - 0.03), 0.028, seg=8)
        b.box("galvanised-steel", (xm - 0.13, 1.30, tz0 - 0.012), (xm + 0.13, 1.48, tz0 - 0.004), bevel=0.002)
        b.box("copper", (tx1 - 0.06, PLINTH, tz0 + 0.10), (tx1 - 0.03, ty0 + 0.06, tz0 + 0.105))
    # Mesh guard posts around the transformer.
    if b.lod < 2:
        xs = (-XE + 0.06, X_CAB - 0.05)
        t = 0.018
        for z in (-ZE + 0.08, ZE - 0.08):
            for x in xs:
                b.box("galvanised-steel", (x - 0.024, FRAME, z - 0.024), (x + 0.024, 2.02, z + 0.024), skip="y-", bevel=0.004 if f else 0)
            for y in (0.42, 1.10, 1.98):
                b.box("galvanised-steel", (xs[0], y - t, z - t), (xs[1], y + t, z + t), skip="x- x+")
            if f:
                n = 21
                for k in range(1, n):
                    x = xs[0] + (xs[1] - xs[0]) * k / n
                    b.box("galvanised-steel", (x - 0.003, 0.42, z - 0.003), (x + 0.003, 1.98, z + 0.003), skip="y- y+")
        for y in (0.42, 1.10, 1.98):
            b.box("galvanised-steel", (xs[0] - t, y - t, -ZE + 0.08), (xs[0] + t, y + t, ZE - 0.08), skip="z- z+")
        if f:
            n = 47
            for k in range(1, n):
                z = -ZE + 0.08 + (W - 0.16) * k / n
                b.box("galvanised-steel", (xs[0] - 0.003, 0.42, z - 0.003), (xs[0] + 0.003, 1.98, z + 0.003), skip="y- y+")
            b.label(p.atlas, "hv", -0.72, -0.46, 1.42, 1.68, -ZE + 0.0560)
            b.box("galvanised-steel", (-0.74, 1.40, -ZE + 0.057), (-0.44, 1.70, -ZE + 0.063))
    # Switchgear and LV cabinet in one housing, reaching the full height.
    x0, x1, z1 = X_CAB, XE - 0.07, ZE - 0.10
    b.box("painted-dark", (x0 + 0.02, PLINTH, ZF + 0.03), (x1 - 0.02, FRAME, z1 - 0.03), skip="y- y+", tint=0.6)
    top = H - 0.07
    b.box("painted-steel", (x0, FRAME, ZF), (x1, top, z1), bevel=0.012 if f else 0, skip="y-", cuts={"y": [0.7, 1.4], "z": [-0.5, 0.5]} if f else None)
    b.box("painted-steel", (x0 - 0.06, top, ZF - 0.06), (x1 + 0.05, H, z1 + 0.06), bevel=0.014 if f else 0, tint=0.88)
    if b.lod == 2:
        return
    w = (x1 - x0) / 2
    for k in (0, 1):
        b.door(x0 + 0.02 + k * w, x0 + w - 0.02 + k * w, FRAME + 0.05, top - 0.06, ZF - 0.002, hinge="x+" if k else "x-", t=0.02, vents=((FRAME + 0.14, FRAME + 0.36, 5), (top - 0.36, top - 0.18, 4)) if f else ((FRAME + 0.14, FRAME + 0.36, 5),))
    zf = ZF - 0.0336
    b.label(p.atlas, "name", x0 + 0.10, x0 + w - 0.08, 1.93, 2.06, zf)
    b.label(p.atlas, "hv", x0 + w + 0.13, x0 + w + 0.35, 1.60, 1.82, zf)
    if f:
        for k, m in enumerate(("pilot-green", "pilot-amber")):
            b.cyl("dark-metal", (x0 + w + 0.18 + 0.12 * k, 1.96, zf + 0.004), (x0 + w + 0.18 + 0.12 * k, 1.96, zf - 0.008), 0.02, seg=10)
            b.dome(m, (x0 + w + 0.18 + 0.12 * k, 1.96, zf - 0.008), (0, 0, -1), 0.015, 8, 2)
    # Side towards +X: ventilation; back: cable box with the 30 kV ring cables.
    with b.at(rot_y=-90):
        b.louvre(-0.45, 0.45, 1.95, 2.45, -x1 - 0.002, 9 if f else 4, 0.03, "painted-steel", "painted-steel", 0.035)
    with b.at(rot_y=180):
        b.door(-x1 + 0.04, -x0 - 0.04, FRAME + 0.05, top - 0.06, -z1 - 0.002, t=0.02)
        if f:
            b.label(p.atlas, "hv", -(x0 + x1) / 2 - 0.12, -(x0 + x1) / 2 + 0.12, 1.55, 1.79, -z1 - 0.0336)
    b.lamp_head((x0 + x1) / 2, top - 0.10, ZF - 0.13, 0.30, 0.16, 0.05)
    if f:
        b.box("copper", (x1 - 0.10, PLINTH, -ZE + 0.044), (x1 - 0.07, FRAME, -ZE + 0.049))


p = Piece("bess-skid", reach=0.8, rays=64)
p.atlas = Atlas(192, 64)
p.atlas.voltage("hv", 64)
p.atlas.board("name", ["BESS 30 kV"], 128, 44)
p.build(build)
XW = (XE - 0.07 - X_CAB) / 2
p.lamp(X_CAB + XW, H - 0.18, ZF - 0.13)
p.pilot(X_CAB + XW + 0.18, 1.96, ZF - 0.05)
p.pilot(X_CAB + XW + 0.30, 1.96, ZF - 0.05)
p.save(args["out"])
