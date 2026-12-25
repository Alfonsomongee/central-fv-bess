"""30 kV switchgear and control building: precast concrete, equipment door, services and signs.

Origin at the centre of the footprint at ground level; the entrances face -Z (south). The roof
parapet reaches the registry height and the plinth fills the registry footprint.
"""

from kit import Atlas, Dims, Piece, fillet, p_channel, script_args

args = script_args()
d = Dims(args["dims"])
L = d["asset.gis_building_length_m"]
W = d["asset.gis_building_width_m"]
H = d["asset.gis_building_height_m"]

XE, ZE = L / 2, W / 2
PLINTH = 0.45
IN = 0.14  # wall face behind the plinth face
XW, ZW = XE - IN, ZE - IN
ROOF = H - 0.55
BAYS = 6
PITCH = 2 * XW / BAYS
DOOR = (-L * 0.34, -L * 0.18, 3.60)  # roll-up door: x0, x1, head
PORTAL = (L * 0.18, L * 0.18 + 1.10, 2.55)  # personnel door


def shell(b):
    f = b.lod == 0
    cut = {"x": [-10, -7, -3.5, 0, 3.5, 7, 10], "z": [-4, 0, 4]} if f else None
    b.box("concrete", (-XE, 0, -ZE), (XE, PLINTH, ZE), bevel=0.025 if f else 0, skip="y-", cuts=cut, tint=0.8)
    b.box("concrete", (-XW, PLINTH, -ZW), (XW, H - 0.08, ZW), skip="y- y+", cuts={"x": [k * PITCH - XW for k in range(1, BAYS)], "y": [1.2, 3.0, 4.6, 5.8], "z": [-3, 0, 3]} if f else None)
    b.grid("concrete", (-XW + 0.25, ROOF, -ZW + 0.25), (2 * XW - 0.5, 0, 0), (0, 0, 2 * ZW - 0.5), 12 if f else 1, 6 if f else 1, normal=(0, 1, 0), tint=0.6)
    # Parapet: inner faces and metal coping.
    for s in (-1, 1):
        b.quad("concrete", (-XW, ROOF, s * (ZW - 0.25)), (XW, ROOF, s * (ZW - 0.25)), (XW, H - 0.08, s * (ZW - 0.25)), (-XW, H - 0.08, s * (ZW - 0.25)), (0, 0, -s))
        b.quad("concrete", (s * (XW - 0.25), ROOF, -ZW), (s * (XW - 0.25), ROOF, ZW), (s * (XW - 0.25), H - 0.08, ZW), (s * (XW - 0.25), H - 0.08, -ZW), (-s, 0, 0))
        b.box("painted-dark", (-XW - 0.04, H - 0.08, min(s * (ZW + 0.04), s * (ZW - 0.29))), (XW + 0.04, H, max(s * (ZW + 0.04), s * (ZW - 0.29))), bevel=0.008 if f else 0, tint=0.7)
        b.box("painted-dark", (min(s * (XW + 0.04), s * (XW - 0.29)), H - 0.08, -ZW + 0.29), (max(s * (XW + 0.04), s * (XW - 0.29)), H, ZW - 0.29), bevel=0, skip="z- z+", tint=0.7)
    if b.lod == 2:
        return
    # Pilasters at the frame lines, joints between wall panels.
    for s in (-1, 1):
        for k in range(BAYS + 1):
            x = min(max(-XW + k * PITCH, -XW + 0.20), XW - 0.20)
            z0, z1 = sorted((s * ZW, s * (ZW + 0.09)))
            foot = DOOR[2] + 0.40 if s < 0 and DOOR[0] - 0.3 < x < DOOR[1] else PLINTH  # the roll-up door opens a frame line
            b.box("concrete", (x - 0.20, foot, z0), (x + 0.20, H - 0.30, z1), bevel=0.015 if f else 0, skip="y- " + ("z-" if s > 0 else "z+"), tint=0.92, cuts={"y": [1.2, 3.0]} if f and foot == PLINTH else None)
    if not f:
        return
    for s in (-1, 1):
        z = s * (ZW + 0.0008)
        for y in (2.35, 4.25):
            b.quad("concrete", (-XW, y - 0.010, z), (XW, y - 0.010, z), (XW, y + 0.010, z), (-XW, y + 0.010, z), (0, 0, s), tint=0.4)
            x = s * (XW + 0.0008)
            b.quad("concrete", (x, y - 0.010, -ZW), (x, y - 0.010, ZW), (x, y + 0.010, ZW), (x, y + 0.010, -ZW), (s, 0, 0), tint=0.4)
        for zz in (-2.0, 2.0):
            x = s * (XW + 0.0008)
            b.quad("concrete", (x, PLINTH, zz - 0.010), (x, PLINTH, zz + 0.010), (x, H - 0.1, zz + 0.010), (x, H - 0.1, zz - 0.010), (s, 0, 0), tint=0.4)


def window(b, x0, x1, y0, y1, z, mull=2):
    """Fixed window on a wall facing -Z: frame standing proud, sill and glass."""
    f = b.lod == 0
    b.quad("window-glass", (x0, y0, z - 0.012), (x1, y0, z - 0.012), (x1, y1, z - 0.012), (x0, y1, z - 0.012), (0, 0, -1))
    t = 0.055
    for a, c, e, g in ((x0 - t, x1 + t, y1, y1 + t), (x0 - t, x1 + t, y0 - t, y0), (x0 - t, x0, y0, y1), (x1, x1 + t, y0, y1)):
        b.box("painted-dark", (a, e, z - 0.055), (c, g, z), bevel=0.005 if f else 0, skip="z+", tint=0.7)
    if f:
        for k in range(1, mull):
            x = x0 + (x1 - x0) * k / mull
            b.box("painted-dark", (x - 0.025, y0, z - 0.045), (x + 0.025, y1, z - 0.012), skip="z+ y- y+", tint=0.7)
        b.box("concrete", (x0 - 0.10, y0 - 0.13, z - 0.11), (x1 + 0.10, y0 - t, z), bevel=0.010, skip="z+")


def south(b):
    f = b.lod == 0
    z = -ZW
    x0, x1, head = DOOR
    if b.lod == 2:
        b.quad("painted-dark", (x0, PLINTH, z - 0.01), (x1, PLINTH, z - 0.01), (x1, head, z - 0.01), (x0, head, z - 0.01), (0, 0, -1), tint=0.8)
        b.quad("painted-dark", (PORTAL[0], PLINTH, z - 0.01), (PORTAL[1], PLINTH, z - 0.01), (PORTAL[1], PORTAL[2], z - 0.01), (PORTAL[0], PORTAL[2], z - 0.01), (0, 0, -1), tint=0.8)
        for a, c in WINDOWS:
            b.quad("window-glass", (a, 2.6, z - 0.01), (c, 2.6, z - 0.01), (c, 3.7, z - 0.01), (a, 3.7, z - 0.01), (0, 0, -1))
        return
    # Roll-up door for switchgear panels: slats, guides, box.
    n = 26 if f else 6
    h = (head - PLINTH) / n
    for k in range(n):
        y = PLINTH + k * h
        b.quad("painted-dark", (x0, y, z - 0.055), (x1, y, z - 0.055), (x1, y + h * 0.88, z - 0.028), (x0, y + h * 0.88, z - 0.028), (0, 0.18, -1), tint=0.95)
        b.quad("painted-dark", (x0, y + h * 0.88, z - 0.028), (x1, y + h * 0.88, z - 0.028), (x1, y + h, z - 0.055), (x0, y + h, z - 0.055), (0, -0.8, -0.6), tint=0.6)
    for x in (x0 - 0.11, x1):
        b.box("galvanised-steel", (x, PLINTH, z - 0.09), (x + 0.11, head, z), bevel=0.006 if f else 0, skip="z+ y-")
    b.box("painted-dark", (x0 - 0.14, head, z - IN + 0.005), (x1 + 0.14, head + 0.40, z), bevel=0.015 if f else 0, skip="z+", tint=0.9)
    # Ramp and steps end at the footprint: the plinth face is the edge of the piece.
    a, c, top = PORTAL
    b.box("painted-dark", (a - 0.07, PLINTH, z - 0.05), (c + 0.07, top + 0.07, z), bevel=0.006 if f else 0, skip="z+ y-", tint=0.55)
    b.door(a, c, PLINTH + 0.02, top, z - 0.052, mat="painted-dark", field=False)
    if f:
        b.box("window-glass", (a + 0.62, 1.75, z - 0.082), (c - 0.18, 2.25, z - 0.076), skip="z+")
        b.cyl("dark-metal", (a + 0.12, 1.42, z - 0.125), (c - 0.12, 1.42, z - 0.125), 0.016, seg=8)  # panic bar side plate
    b.box("painted-dark", (a - 0.30, top + 0.24, -ZE), (c + 0.30, top + 0.31, z), bevel=0.008 if f else 0, skip="z+", tint=0.7)
    for q0, q1 in WINDOWS:
        window(b, q0, q1, 2.6, 3.7, z)
    # Louvres of the switchgear room, with the panel joints free.
    for x in LOUVRES:
        b.louvre(x - 0.65, x + 0.65, 0.95, 1.75, z, 11 if f else 4, 0.05, "dark-metal", "galvanised-steel", 0.05)
        b.louvre(x - 0.65, x + 0.65, 4.60, 5.20, z, 8 if f else 3, 0.05, "dark-metal", "galvanised-steel", 0.05)
    b.box("painted-steel", (SIGN[0], 4.52, z - 0.03), (SIGN[1], 5.24, z), bevel=0.004 if f else 0, skip="z+")
    b.label(p.atlas, "name", SIGN[0] + 0.04, SIGN[1] - 0.04, 4.56, 5.20, z - 0.0306)
    b.label(p.atlas, "hv", a + 0.16, a + 0.44, 1.78, 2.06, z - 0.0766)
    b.label(p.atlas, "hv", x0 - 0.62, x0 - 0.24, 1.85, 2.23, z - 0.0006)
    if f:
        with b.at(x=x1 + 0.85, y=1.75, z=z):
            b.box("painted-steel", (-0.11, -0.16, -0.09), (0.11, 0.16, 0), bevel=0.01, skip="z+", tint=0.9)
            b.dome("pilot-green", (-0.04, 0.05, -0.09), (0, 0, -1), 0.018, 10, 3)
            b.dome("pilot-amber", (0.04, 0.05, -0.09), (0, 0, -1), 0.018, 10, 3)


def other_walls(b):
    f = b.lod == 0
    if b.lod == 2:
        return
    # North: cable entry hoods, louvres, downpipes.
    with b.at(rot_y=180):
        for k in range(BAYS):
            x = -XW + (k + 0.5) * PITCH
            if k in (1, 4):
                b.door(x - 0.55, x + 0.55, PLINTH + 0.02, 2.55, -ZW - 0.002, mat="painted-dark", field=False, vents=((0.75, 1.25, 7),))
                b.label(p.atlas, "hv", x - 0.14, x + 0.14, 1.80, 2.08, -ZW - 0.0268)
            else:
                b.louvre(x - 0.75, x + 0.75, 4.55, 5.25, -ZW, 9 if f else 3, 0.05, "dark-metal", "galvanised-steel", 0.05)
                b.box("galvanised-steel", (x - 0.8, PLINTH, -ZE + 0.02), (x + 0.8, 1.15, -ZW), bevel=0.008 if f else 0, skip="z+ y-")
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (XW - 0.62), sz * (ZW + 0.06)
            if f:
                b.box("galvanised-steel", (x - 0.14, 5.55, sz * ZW - 0.10), (x + 0.14, 5.80, sz * ZW + 0.10), bevel=0.01)
            b.cyl("galvanised-steel", (x, 5.56, z), (x, 0.62, z), 0.05, seg=10 if f else 4, caps=(False, False))
            if f:
                b.cyl("galvanised-steel", (x, 0.66, z), (x, 0.55, z), 0.058, seg=10)
                for y in (1.6, 3.4, 5.0):
                    b.box("galvanised-steel", (x - 0.065, y - 0.02, min(sz * ZW, z + sz * 0.055)), (x + 0.065, y + 0.02, max(sz * ZW, z + sz * 0.055)))
    # West wall: split air-conditioning units on brackets, refrigerant lines.
    with b.at(rot_y=-90):
        for x in (-3.0, 1.4):
            z1 = -XW
            b.box("painted-steel", (x - 0.48, 0.80, z1 - 0.115), (x + 0.48, 1.72, z1 - 0.02), bevel=0.02 if f else 0, tint=0.9)
            if f:
                for q in range(9):
                    b.torus("dark-metal", (x - 0.10, 1.26, z1 - 0.117), (0, 0, 1), 0.05 + q * 0.037, 0.004, 14, 3)
                b.tube("rubber", fillet([(x + 0.52, 1.1, z1 - 0.05), (x + 0.62, 1.1, z1 - 0.05), (x + 0.62, 3.2, z1 - 0.05), (x + 0.62, 3.2, z1 + 0.02)], 0.06, 2), 0.022, 6)
        b.louvre(3.2, 4.6, 3.2, 4.0, -XW, 9 if f else 3, 0.05, "dark-metal", "galvanised-steel", 0.05)
    with b.at(rot_y=90):  # east wall: windows of the control room
        for x in (-3.4, -0.4, 2.6):
            window(b, x - 0.75, x + 0.75, 2.6, 3.7, -XW)


def roof(b):
    f = b.lod == 0
    units = ((-7.5, 0.6), (-4.6, 0.6), (5.2, -0.8))
    for x, z in units:
        b.box("painted-steel", (x - 0.75, ROOF + 0.10, z - 0.45), (x + 0.75, H - 0.13, z + 0.45), bevel=0.02 if f else 0, tint=0.88)
        if b.lod == 2:
            continue
        for q in (-0.36, 0.36):
            b.cyl("dark-metal", (x + q, H - 0.13, z), (x + q, H - 0.10, z), 0.31, seg=20 if f else 8, caps=(False, True))
            if f:
                for r in (0.08, 0.16, 0.24, 0.30):
                    b.torus("galvanised-steel", (x + q, H - 0.09, z), (0, 1, 0), r, 0.005, 14, 3)
        for q in (-0.6, 0.6):
            b.box("galvanised-steel", (x + q - 0.05, ROOF, z - 0.5), (x + q + 0.05, ROOF + 0.10, z + 0.5), skip="y-")
    if f:
        b.extrude("galvanised-steel", (-3.8, ROOF + 0.12, 0.6), (4.4, ROOF + 0.12, 0.6), p_channel(0.20, 0.06, 0.004), u=(0, 0, 1), v=(0, 1, 0))
        for x in (-2.0, 2.2):
            b.cyl("galvanised-steel", (x, ROOF, 3.0), (x, H - 0.06, 3.0), 0.09, seg=12, caps=(False, False))
            b.cyl("galvanised-steel", (x, H - 0.12, 3.0), (x, H - 0.04, 3.0), 0.16, seg=14, bevel=0.01)


def lights(b):
    for x, y in LAMPS:
        if b.lod < 2:
            b.box("dark-metal", (x - 0.05, y + 0.02, -ZE + 0.02), (x + 0.05, y + 0.06, -ZW), skip="z+")
        b.lamp_head(x, y, -ZE + 0.075, 0.34, 0.12, 0.06)


SIGN = (1.5 * PITCH - 1.62, 1.5 * PITCH + 1.62)  # centred on its wall bay
LOUVRES = (-10.7, -2.14, 2.14)
WINDOWS = ((6.75, 7.85), (9.6, 11.8))
LAMPS = (((DOOR[0] + DOOR[1]) / 2, 4.35), ((PORTAL[0] + PORTAL[1]) / 2, 3.15), (-10.7, 4.2), (10.7, 4.35))


def build(b):
    shell(b)
    south(b)
    other_walls(b)
    roof(b)
    lights(b)


p = Piece("substation-gis", reach=1.6, rays=64)
p.atlas = Atlas(320, 64)
p.atlas.voltage("hv", 64)
p.atlas.board("name", ["GIS-30KV"], 256, 52)
p.build(build)
for x, y in LAMPS:
    p.lamp(x, y - 0.01, -ZE + 0.075)
p.pilot(DOOR[1] + 0.81, 1.80, -ZW - 0.11)
p.pilot(DOOR[1] + 0.89, 1.80, -ZW - 0.11)
p.save(args["out"])
