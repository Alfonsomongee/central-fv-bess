"""Interior of the battery enclosure: the shell of `bess-container` without its doors and roof.

Same origin, envelope and frame as `bess_container.py`, which this script imports. Racks sit at
multiples of L / 10 with their fronts at z = -0.258, where the web draws the state-of-charge bars;
the coolant header runs at y = H - 0.24. Layout for explanation, not a manufacturer's design.
"""

import bess_container as box
from bess_container import BASE, H, L, TOP, XE, ZE
from kit import Atlas, Piece, fillet

RACK_W, Z0, Z1 = 0.52, -0.23, 0.69  # rack width, front and back
Y0, Y1 = 0.20, 2.52  # rack foot and head
FRONT = -0.258
TIERS = 7
RACKS = [s * k * L * 0.1 for s in (-1, 1) for k in (1, 2, 3, 4)]
PCS = 0.335  # half width: the converter fits between the racks at -L/10 and +L/10
HEADERS = ((0.754, H - 0.24, 0.055), (0.626, H - 0.34, 0.045))  # supply and return: z, y, radius


def shell(b):
    f = b.lod == 0
    if b.lod == 2:
        b.box("dark-metal", (-XE, 0, -ZE), (XE, BASE, ZE), skip="y-")
        for sz in (-1, 1):
            b.box("dark-metal", (-XE, H - TOP, sz * ZE), (XE, H, sz * (ZE - 0.1)), skip="y-")
            for sx in (-1, 1):
                b.box("dark-metal", (sx * XE, BASE, sz * ZE), (sx * (XE - box.POST), H - TOP, sz * (ZE - box.POST)), skip="y- y+")
    else:
        box.frame(b)
        b.grid("dark-metal", (-XE + 0.1, BASE - 0.004, -ZE + 0.1), (L - 0.2, 0, 0), (0, 0, 2 * ZE - 0.2), 16 if f else 1, 6 if f else 1, normal=(0, 1, 0), tint=0.8)
    box.back(b)
    # Insulated lining on the inside of the back and end walls.
    zi = ZE - 0.125
    b.grid("painted-steel", (-XE + box.POST, BASE, zi), (L - 2 * box.POST, 0, 0), (0, H - TOP - BASE, 0), 16 if f else 1, 5 if f else 1, normal=(0, 0, -1), tint=0.85)
    if b.lod == 2:
        return
    box.thermal(b)
    box.service(b)
    for s in (-1, 1):
        b.grid("painted-steel", (s * (XE - 0.075), BASE, -ZE + box.POST), (0, 0, 2 * (ZE - box.POST)), (0, H - TOP - BASE, 0), 5 if f else 1, 5 if f else 1, normal=(-s, 0, 0), tint=0.85)


def pack(b, x, y0, y1):
    """Liquid-cooled battery module: cast front with its connectors, coolant couplings and handles."""
    f = b.lod == 0
    w = 0.205
    b.box("painted-dark", (x - w, y0, FRONT), (x + w, y1, Z1 - 0.10 if f else Z0 + 0.1), bevel=0.007 if f else 0, skip="z+")
    if not f:
        return
    ym = (y0 + y1) / 2
    b.box("module-frame", (x - w + 0.02, ym - 0.055, FRONT - 0.006), (x + w - 0.11, ym + 0.055, FRONT), bevel=0.003, skip="z+", tint=0.8)
    for s, m in ((-1, "rubber"), (1, "copper")):  # power terminals under touch-proof covers
        xx = x - 0.055 + s * 0.085
        b.cyl("dark-metal", (xx, ym, FRONT - 0.006), (xx, ym, FRONT - 0.022), 0.024, seg=8, caps=(False, True))
        b.cyl(m, (xx, ym, FRONT - 0.022), (xx, ym, FRONT - 0.030), 0.013, seg=8, caps=(False, True))
    for s in (-1, 1):  # quick couplings of the cold plate
        b.cyl("galvanised-steel", (x + 0.15, ym + s * 0.055, FRONT), (x + 0.15, ym + s * 0.055, FRONT - 0.032), 0.014, seg=8, caps=(False, True))
    b.dome("pilot-green", (x + 0.115, ym, FRONT), (0, 0, -1), 0.006, 6, 1)


def rack(b, x):
    f = b.lod == 0
    if b.lod == 2:
        b.box("painted-dark", (x - RACK_W / 2, Y0, FRONT), (x + RACK_W / 2, Y1, Z1), skip="y- z+")
        return
    t = 0.045
    for sx in (-1, 1):
        for z in (Z0, Z1 - t):
            a, c = sorted((x + sx * RACK_W / 2, x + sx * (RACK_W / 2 - t)))
            b.box("painted-dark", (a, Y0, z), (c, Y1, z + t), bevel=0.004 if f else 0, skip="y-", tint=0.8)
        a, c = sorted((x + sx * (RACK_W / 2 - 0.004), x + sx * (RACK_W / 2 - 0.010)))
        b.box("painted-dark", (a, Y0, Z0 + t), (c, Y1, Z1 - t), skip="y- z- z+", tint=0.75)
    b.box("painted-dark", (x - RACK_W / 2, Y0 - 0.034, Z0 + 0.01), (x + RACK_W / 2, Y0, Z1), skip="y-", tint=0.7)
    b.box("painted-dark", (x - RACK_W / 2, Y1 - 0.02, Z0), (x + RACK_W / 2, Y1, Z1), bevel=0.004 if f else 0, tint=0.85)
    th = (2.36 - 0.16) / TIERS
    for k in range(TIERS):
        y = 0.26 + k * th * 0.965
        pack(b, x, y, y + th - 0.045)
        if f:
            b.box("painted-dark", (x - RACK_W / 2 + t, y - 0.022, Z0 + 0.01), (x + RACK_W / 2 - t, y - 0.004, Z0 + 0.03), skip="x- x+", tint=0.7)
    if f:
        # Coolant manifolds on the right of the modules, one supply and one return.
        for q, r in ((0.225, 0.013), (0.245, 0.013)):
            b.cyl("galvanised-steel", (x + q, 0.25, FRONT - 0.014), (x + q, Y1 - 0.05, FRONT - 0.014), r * 0.7, seg=8)
        # Series links between modules.
        for k in range(TIERS - 1):
            y = 0.26 + k * th * 0.965 + (th - 0.045) / 2
            b.tube("rubber", fillet([(x + 0.03, y, FRONT - 0.026), (x + 0.03, y, FRONT - 0.045), (x - 0.14, y + th * 0.965, FRONT - 0.045), (x - 0.14, y + th * 0.965, FRONT - 0.026)], 0.03, 1), 0.007, 5)
    # Riser to the header.
    b.tube("galvanised-steel", [(x, 0.36, 0.754), (x, H - 0.26, 0.754)], 0.032 if b.lod else 0.024, 8 if f else 4)


def pcs(b):
    f = b.lod == 0
    y1 = 2.09
    if b.lod == 2:
        b.box("painted-steel", (-PCS, Y0, -0.32), (PCS, y1, 0.56), skip="y- z+", tint=0.9)
        return
    b.box("painted-steel", (-PCS, Y0, -0.05), (PCS, y1, 0.56), bevel=0.01 if f else 0, skip="y-", tint=0.9)
    for s in (-1, 1):
        a, c = sorted((s * PCS, s * (PCS - 0.03)))
        b.box("painted-steel", (a, Y0, -0.32), (c, y1, -0.05), bevel=0.004 if f else 0, skip="y- z+", tint=0.88)
    b.box("painted-steel", (-PCS + 0.03, y1 - 0.03, -0.32), (PCS - 0.03, y1, -0.05), skip="x- x+ z+", tint=0.88)
    # Three phase modules: heat sink, switch block and laminated bus.
    for x in (-0.205, 0.0, 0.205):
        b.box("dark-metal", (x - 0.092, 1.14, -0.20), (x + 0.092, 1.66, -0.05), bevel=0.006 if f else 0, skip="z+")
        b.box("rubber", (x - 0.080, 1.34, -0.235), (x + 0.080, 1.56, -0.20), bevel=0.006 if f else 0, skip="z+", tint=0.9)
        if f:
            for k in range(7):
                xx = x - 0.078 + k * 0.026
                b.box("module-frame", (xx - 0.003, 1.15, -0.228), (xx + 0.003, 1.32, -0.20), skip="z+", tint=0.8)
        # Phase bars down to the contactor and the AC outlet.
        xb = x
        b.box("copper", (xb - 0.035, 0.42, -0.285), (xb + 0.035, 1.42, -0.275), bevel=0.002 if f else 0)
        b.box("copper", (xb - 0.035, 1.40, -0.285), (xb + 0.035, 1.42, -0.235), skip="z-")
        if f:
            for y in (0.47, 1.05):
                b.cyl("porcelain", (xb, y, -0.05), (xb, y, -0.275), 0.022, seg=8, caps=(False, False))
                b.bolt("galvanised-steel", (xb, y, -0.285), (0, 0, -1), 0.012, 0.010)
    b.box("dark-metal", (-0.28, 0.62, -0.262), (0.28, 0.90, -0.05), bevel=0.008 if f else 0, skip="z+", tint=0.85)
    b.box("painted-dark", (-0.29, 1.76, -0.24), (0.29, 2.0, -0.05), bevel=0.006 if f else 0, skip="z+")
    if f:
        for x in (-0.18, 0.18):
            b.fan("dark-metal", "dark-metal", (x, 1.88, -0.245), (0, 0, -1), 0.10, seg=16, blades=5)
        b.dome("pilot-green", (0.0, 1.93, -0.24), (0, 0, -1), 0.012, 8, 2)
        b.dome("pilot-amber", (0.0, 1.84, -0.24), (0, 0, -1), 0.012, 8, 2)
        b.label(p.atlas, "hv", -0.19, -0.04, 0.68, 0.83, -0.2626)


def services(b):
    f = b.lod == 0
    x0, x1 = -L * 0.44, L * 0.44
    for z, y, r in HEADERS:
        b.cyl("galvanised-steel", (x0, y, z), (x1, y, z), r, seg=14 if f else 6 if b.lod == 1 else 4, bevel=0.01 if f else 0)
    if b.lod == 2:
        return
    # Positive and negative collector bars on stand-offs, never joined.
    for z in (0.04, 0.24):
        y = 2.60
        b.box("copper", (-L * 0.42, y, z), (L * 0.42, y + 0.06, z + 0.012), bevel=0.002 if f else 0)
        if f:
            for x in (*RACKS, 0.0):
                b.cyl("porcelain", (x, Y1 if x else 2.09, z + 0.006), (x, y, z + 0.006), 0.018, seg=8, caps=(False, False))
            for x in (-0.18, 0.18):
                b.box("copper", (x - 0.02, 2.09, z + 0.012), (x + 0.02, y + 0.05, z + 0.022))
    for z in (-0.45, 0.20):  # fire-suppression cylinders
        x = L * 0.455
        b.lathe("painted-steel", (x, BASE, z), (0, 1, 0), [(0.10, 0), (0.12, 0.03), (0.12, 1.32), (0.09, 1.42), (0.035, 1.47), (0.035, 1.52), (0, 1.52)], 16 if f else 6, tint=0.95)
        if f:
            b.box("dark-metal", (x - 0.04, BASE + 1.50, z - 0.03), (x + 0.04, BASE + 1.58, z + 0.03), bevel=0.006)
            b.tube("galvanised-steel", fillet([(x, BASE + 1.56, z), (x, 2.60, z), (x - 0.4, 2.60, z)], 0.08, 2), 0.012, 6)
            for y in (0.55, 1.25):
                b.torus("galvanised-steel", (x, y, z), (0, 1, 0), 0.123, 0.006, 16, 4)


def build(b):
    shell(b)
    for x in RACKS:
        rack(b, x)
    pcs(b)
    services(b)


p = Piece("bess-cutaway", reach=1.0, rays=64)
p.atlas = Atlas(256, 160)
p.atlas.voltage("hv", 96)
p.atlas.board("name", ["BESS"], 160, 64)
p.atlas.board("pcs", ["PCS"], 160, 64)
box.p = p  # the shell functions draw their signs from this atlas
p.build(build)
p.pilot(0.0, 1.93, -0.255)
p.pilot(0.0, 1.84, -0.255)
p.save(box.args["out"])
