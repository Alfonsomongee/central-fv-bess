"""20 ft liquid-cooled battery enclosure with its PCS in the middle bay.

Origin at the centre of the base, +X along the container. The doors face -Z (south), one leaf per
rack of `bess-cutaway`; thermal unit on +X, cable entry and fire panel on -X, corrugated wall on +Z.
"""

from kit import Atlas, Dims, Piece, p_trapezoid, script_args

args = script_args()
d = Dims(args["dims"])
L = d["bess.container_length_m"]
W = d["bess.container_width_m"]
H = d["bess.container_height_m"]
XE, ZE = L / 2, W / 2
POST = 0.14
BASE = 0.17
TOP = 0.13
LEAF = L * 0.1  # one leaf per rack: racks sit at multiples of L / 10


def inset(b):
    """Walls and doors sit behind the frame, so hinges and handles stay inside the envelope."""
    return 0.045 if b.lod < 2 else 0.03


def frame(b):
    bev = 0.008 if b.lod == 0 else 0
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.box("dark-metal", (sx * XE, 0.118, sz * ZE), (sx * (XE - POST), H - 0.118, sz * (ZE - POST)), bevel=bev, skip="y- y+", cuts={"y": [0.35, 1.0, 2.4]} if b.lod == 0 else None)
            for y0, y1 in ((0, 0.118), (H - 0.118, H)):  # ISO corner castings
                b.box("dark-metal", (sx * XE, y0, sz * ZE), (sx * (XE - 0.178), y1, sz * (ZE - 0.162)), bevel=bev, tint=0.82, skip="" if y0 else "y-")
                if b.lod == 0:
                    y = (y0 + y1) / 2
                    b.box("rubber", (sx * (XE - 0.055), y - 0.026, sz * (ZE - 0.004)), (sx * (XE - 0.123), y + 0.026, sz * (ZE + 0.0006)), tint=0.5)
                    b.box("rubber", (sx * (XE - 0.004), y - 0.026, sz * (ZE - 0.05)), (sx * (XE + 0.0006), y + 0.026, sz * (ZE - 0.11)), tint=0.5)
    for sz in (-1, 1):
        b.box("dark-metal", (-XE + POST, 0.012, sz * (ZE - 0.004)), (XE - POST, BASE, sz * (ZE - 0.12)), bevel=bev, skip="x- x+ y-", cuts={"x": [-2, -1, 0, 1, 2]} if b.lod == 0 else None)
        b.box("dark-metal", (-XE + POST, H - TOP, sz * (ZE - 0.004)), (XE - POST, H - 0.006, sz * (ZE - 0.10)), bevel=bev, skip="x- x+")
        if b.lod == 0:
            for x in (-1.03, 1.03):  # fork pockets
                b.quad("rubber", (x - 0.18, 0.03, sz * (ZE - 0.0032)), (x + 0.18, 0.03, sz * (ZE - 0.0032)), (x + 0.18, 0.145, sz * (ZE - 0.0032)), (x - 0.18, 0.145, sz * (ZE - 0.0032)), (0, 0, sz), tint=0.4)
    for sx in (-1, 1):
        b.box("dark-metal", (sx * (XE - 0.004), 0.012, -ZE + POST), (sx * (XE - 0.12), BASE, ZE - POST), bevel=bev, skip="z- z+ y-")
        b.box("dark-metal", (sx * (XE - 0.004), H - TOP, -ZE + POST), (sx * (XE - 0.10), H - 0.006, ZE - POST), bevel=bev, skip="z- z+")


def roof(b):
    y = H - 0.03
    if b.lod == 2:
        y = H
    b.grid("painted-steel", (-XE + 0.1, y, -ZE + 0.1), (L - 0.2, 0, 0), (0, 0, W - 0.2), 8 if b.lod == 0 else 1, 3 if b.lod == 0 else 1, normal=(0, 1, 0), tint=0.93)
    # Deflagration vent panels, hinged, bolted to a frame.
    for x in (-1.92, -0.64, 0.64, 1.92):
        if b.lod == 2:
            continue
        b.box("painted-steel" if b.lod == 0 else "galvanised-steel", (x - 0.46, y, -0.62), (x + 0.46, y + 0.022, 0.62), bevel=0.006 if b.lod == 0 else 0, skip="y-")
        if b.lod == 0:
            b.box("galvanised-steel", (x - 0.40, y + 0.022, -0.56), (x + 0.40, y + 0.026, 0.56), skip="y-", tint=0.95)
            for k in range(5):
                for sz in (-1, 1):
                    b.bolt("galvanised-steel", (x - 0.36 + 0.18 * k, y + 0.022, sz * 0.59), (0, 1, 0), 0.009, 0.006)


def front(b):
    z = -ZE + inset(b)
    y0, y1 = BASE + 0.012, H - TOP - 0.012
    b.quad("dark-metal", (-XE + POST, BASE, z), (XE - POST, BASE, z), (XE - POST, H - TOP, z), (-XE + POST, H - TOP, z), (0, 0, -1), tint=0.35)
    if b.lod == 2:
        b.quad("painted-steel", (-XE + POST, BASE, z - 0.02), (XE - POST, BASE, z - 0.02), (XE - POST, H - TOP, z - 0.02), (-XE + POST, H - TOP, z - 0.02), (0, 0, -1), tint=0.95)
        for a, c in ((0.27, 0.73), (2.17, 2.63)):
            b.quad("dark-metal", (-0.24, a, z - 0.024), (0.24, a, z - 0.024), (0.24, c, z - 0.024), (-0.24, c, z - 0.024), (0, 0, -1))
        return
    for sx in (-1, 1):
        b.box("painted-steel", (sx * LEAF * 4.5, BASE, z - 0.02), (sx * (XE - POST), H - TOP, z), skip="z+ y- y+", bevel=0.004 if b.lod == 0 else 0)
    for k in range(-4, 5):
        x0, x1 = (k - 0.5) * LEAF, (k + 0.5) * LEAF
        pcs = k == 0
        vents = ((y0 + 0.09, y0 + 0.56, 12), (y1 - 0.56, y1 - 0.09, 12)) if pcs else ()
        with b.tone(1 - 0.02 * ((k * 3) % 4)):
            b.door(x0, x1, y0, y1, z, hinge="x+" if k % 2 == 0 else "x-", vents=vents)
    if b.lod < 2:
        # Rain gutter over the doors.
        b.box("painted-steel", (-XE + POST, H - TOP - 0.012, -ZE + 0.004), (XE - POST, H - TOP + 0.01, z), bevel=0.004 if b.lod == 0 else 0, skip="z+")
        f = z - 0.024 - 0.0115
        b.label(p.atlas, "hv", LEAF - 0.10, LEAF + 0.10, 1.78, 1.98, f)
        b.label(p.atlas, "name", 3 * LEAF - 0.2, 3 * LEAF + 0.2, 1.80, 1.96, f)
        b.label(p.atlas, "hv", -3 * LEAF - 0.10, -3 * LEAF + 0.10, 1.78, 1.98, f)
        b.label(p.atlas, "pcs", -0.12, 0.12, 1.88, 1.976, f)
    if b.lod == 0:
        # Status window and pilot lights of the PCS.
        f = z - 0.035
        b.box("dark-metal", (-0.12, 1.62, f - 0.006), (0.12, 1.84, f), bevel=0.004, skip="z+")
        b.quad("window-glass", (-0.10, 1.70, f - 0.0065), (0.10, 1.70, f - 0.0065), (0.10, 1.82, f - 0.0065), (-0.10, 1.82, f - 0.0065), (0, 0, -1))
        for x, m in ((-0.05, "pilot-green"), (0.05, "pilot-amber")):
            b.dome(m, (x, 1.66, f - 0.006), (0, 0, -1), 0.012, seg=8, rings=2)
    b.lamp_head(0, H - TOP - 0.075, -ZE + 0.035, 0.26, 0.05, 0.035)


def back(b):
    z = -ZE + inset(b)
    with b.at(rot_y=180):
        if b.lod == 2:
            b.quad("painted-steel", (-XE + POST, BASE, z), (XE - POST, BASE, z), (XE - POST, H - TOP, z), (-XE + POST, H - TOP, z), (0, 0, -1), tint=0.95)
            return
        b.extrude("painted-steel", (0, BASE, z + 0.004), (0, H - TOP, z + 0.004), p_trapezoid(L - 2 * POST, 0.278, 0.036), u=(1, 0, 0), v=(0, 0, -1), closed=False, sharp=20, steps=4 if b.lod == 0 else 1, tint=0.97)
        b.box("painted-steel", (-0.21, 1.79, -ZE + 0.004), (0.21, 1.97, -ZE + 0.012), skip="z+", tint=0.9)
        b.label(p.atlas, "name", -0.2, 0.2, 1.80, 1.96, -ZE + 0.0032)


def thermal(b):
    """Chiller end (+X): condenser coil behind louvres, two axial fans above."""
    x = -XE + inset(b)
    f = b.lod == 0
    half = ZE - POST
    with b.at(rot_y=-90):
        b.box("painted-steel", (-half, BASE, x), (half, H - TOP, x + 0.02), skip="z+ x- x+ y- y+")
        for s in (-1, 1):
            b.louvre(s * 0.03 if s > 0 else -half + 0.05, half - 0.05 if s > 0 else -0.03, BASE + 0.12, 1.28, x, 22, depth=0.026)
            c = (s * half / 2, 2.02, x - 0.004)
            if b.lod < 2:
                b.box("painted-steel", (c[0] - 0.49, 1.54, x - 0.010), (c[0] + 0.49, 2.52, x), bevel=0.004 if f else 0, skip="z+")
            with b.at(z=-0.007):
                b.fan("dark-metal", "dark-metal", c, (0, 0, -1), 0.40, seg=28 if f else 12, blades=7)
        if f:
            b.box("painted-steel", (-half + 0.02, 1.35, x - 0.012), (half - 0.02, 1.47, x), bevel=0.004, skip="z+")
            for k in range(6):
                b.bolt("galvanised-steel", (-half + 0.10 + k * (2 * half - 0.2) / 5, 1.41, x - 0.012), (0, 0, -1), 0.010, 0.007)


def service(b):
    """Cable end (-X): AC termination door, exhaust hood, fire panel with its beacon."""
    x = -XE + inset(b)
    f = b.lod == 0
    half = ZE - POST
    with b.at(rot_y=90):
        b.box("painted-steel", (-half, BASE, x), (half, H - TOP, x + 0.02), skip="z+ x- x+ y- y+")
        if b.lod < 2:
            b.box("dark-metal", (-half + 0.085, BASE + 0.045, x - 0.002), (0.255, 2.375, x), skip="z+", tint=0.35)
        b.door(-half + 0.09, 0.25, BASE + 0.05, 2.37, x, hinge="x-", vents=((2.0, 2.28, 8),))
        b.louvre(0.42, half - 0.10, 1.95, 2.45, x, 9, depth=0.03)
        if b.lod < 2:
            b.box("painted-steel", (0.47, 1.05, x - 0.034), (0.85, 1.60, x), bevel=0.006 if f else 0, skip="z+", tint=0.93)
            b.label(p.atlas, "hv", -0.52, -0.30, 1.62, 1.84, x - 0.0315)
        if f:
            b.quad("window-glass", (0.55, 1.34, x - 0.0345), (0.77, 1.34, x - 0.0345), (0.77, 1.50, x - 0.0345), (0.55, 1.50, x - 0.0345), (0, 0, -1))
            b.cyl("pilot-amber", (0.66, 1.70, x), (0.66, 1.70, x - 0.034), 0.035, seg=12, caps=(False, True), bevel=0.008)
            for k in range(4):  # AC cables into the ground
                b.cyl("rubber", (0.42 + k * 0.10, 0, x - 0.012), (0.42 + k * 0.10, 0.50, x - 0.012), 0.024, seg=8, caps=(False, False))
            b.box("galvanised-steel", (0.36, 0.44, x - 0.040), (0.78, 0.56, x), bevel=0.005, skip="z+")


def build(b):
    if b.lod == 2:
        b.box("dark-metal", (-XE, 0, -ZE), (XE, BASE, ZE), skip="y-")
        b.box("dark-metal", (-XE, H - TOP, -ZE), (XE, H, ZE), skip="y- y+")
        b.quad("dark-metal", (-XE, H - 0.001, -ZE), (XE, H - 0.001, -ZE), (XE, H - 0.001, ZE), (-XE, H - 0.001, ZE), (0, 1, 0))
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.box("dark-metal", (sx * XE, BASE, sz * ZE), (sx * (XE - POST), H - TOP, sz * (ZE - POST)), skip="y- y+ " + ("x-" if sx > 0 else "x+") + " " + ("z-" if sz > 0 else "z+"))
    else:
        frame(b)
        for sx in (-1, 1):
            b.earth_strap(sx * (XE - 0.30), -ZE + 0.02, 0.12)
    roof(b)
    front(b)
    back(b)
    thermal(b)
    service(b)


if __name__ == "__main__":  # `bess_cutaway.py` imports the shell
    p = Piece("bess-container", reach=1.2, rays=96)
    p.atlas = Atlas(256, 160)
    p.atlas.voltage("hv", 96)
    p.atlas.board("name", ["BESS"], 160, 64)
    p.atlas.board("pcs", ["PCS"], 160, 64)
    p.build(build)
    p.lamp(0, H - TOP - 0.08, -ZE + 0.035)
    p.pilot(-0.05, 1.66, -ZE)
    p.pilot(0.05, 1.66, -ZE)
    p.save(args["out"])
