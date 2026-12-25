"""Rotating part of the 1P single-axis tracker, bifacial glass-glass modules in portrait.

Origin on the torque tube axis at mid length; +Z along the tube. The web rotates it around Z and
instances it thousands of times, so LOD1 and LOD2 carry the cost. Everything stays inside the
registry envelope: nothing hangs below the tube. The static drive is `tracker-drive`.
"""

from kit import Dims, Piece, p_tube, script_args

args = script_args()
d = Dims(args["dims"])
LEN = d["layout.tracker_length_m"]
W = d["pv.module_length_m"]  # across the tube
PITCH = d["pv.module_width_m"]  # along the tube
TUBE = d["asset.torque_tube_side_m"]
THICK = d["asset.module_thickness_m"]
N = round(LEN / PITCH)

GAP = 0.012  # between neighbouring modules
LIP = 0.011  # visible frame lip around the glass
FLANGE = 0.030  # return flange of the frame at the back
RAIL_HALF = 0.70  # half length of the rail that carries two neighbouring modules
Y0, Y1 = TUBE / 2, TUBE / 2 + THICK


def uv(x, z):
    """Metric UVs: u from the +X... edge across the module, v along the tube; seams at n x width."""
    return (x + W / 2, LEN / 2 - z)


def ring(b, mat, y, outer, inner, up, tint=1.0):
    """Flat mitred frame between two rectangles (x half, z0, z1)."""
    (xo, a0, a1), (xi, c0, c1) = outer, inner
    o = [(-xo, y, a0), (xo, y, a0), (xo, y, a1), (-xo, y, a1)]
    i = [(-xi, y, c0), (xi, y, c0), (xi, y, c1), (-xi, y, c1)]
    for k in range(4):
        q = (k + 1) % 4
        b.quad(mat, o[k], o[q], i[q], i[k], (0, up, 0), tint=tint)


def glazing(b, mat, y, xh, z0, z1, up, tint=1.0):
    c = [(-xh, z0), (xh, z0), (xh, z1), (-xh, z1)]
    b.quad(mat, *[(x, y, z) for x, z in c], normal=(0, up, 0), uv=[uv(x, z) for x, z in c], tint=tint)


def module(b, k):
    z0 = -LEN / 2 + k * PITCH + GAP / 2
    z1 = z0 + PITCH - GAP
    zc = (z0 + z1) / 2
    xh = W / 2
    tone = 1 - 0.035 * ((k * 7) % 5) / 4  # modules of one row never match exactly
    ch = 0.0025
    glazing(b, "module-glass", Y1 - 0.0015, xh - LIP, z0 + LIP, z1 - LIP, 1, tone)
    glazing(b, "module-back", Y1 - 0.0075, xh - 0.002, z0 + 0.002, z1 - 0.002, -1, tone)
    ring(b, "module-frame", Y1, (xh - ch, z0 + ch, z1 - ch), (xh - LIP, z0 + LIP, z1 - LIP), 1)
    ring(b, "module-frame", Y0, (xh, z0, z1), (xh - FLANGE, z0 + FLANGE, z1 - FLANGE), -1)
    # Outer walls and the small chamfer that catches the light.
    c = [(-xh, z0), (xh, z0), (xh, z1), (-xh, z1)]
    t = [(-xh + ch, z0 + ch), (xh - ch, z0 + ch), (xh - ch, z1 - ch), (-xh + ch, z1 - ch)]
    for i, n in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
        j = (i + 1) % 4
        inner = i == 0 and k > 0  # wall hidden in the gap behind the previous module
        if not inner:
            b.quad("module-frame", (c[i][0], Y0, c[i][1]), (c[j][0], Y0, c[j][1]), (c[j][0], Y1 - ch, c[j][1]), (c[i][0], Y1 - ch, c[i][1]), n)
        b.quad("module-frame", (c[i][0], Y1 - ch, c[i][1]), (c[j][0], Y1 - ch, c[j][1]), (t[j][0], Y1, t[j][1]), (t[i][0], Y1, t[i][1]), (n[0], 1, n[2]))
    # Factory lead hanging between this module and the next one (thin ribbon, seen from below).
    if k < N - 1:
        x, y = 0.105, Y1 - 0.026
        a, m, e = zc + 0.45, zc + PITCH / 2, zc + PITCH - 0.45
        for q0, q1, ya, yb in ((a, m, y, y - 0.038), (m, e, y - 0.038, y)):
            b.quad("rubber", (x - 0.004, ya, q0), (x + 0.004, ya, q0), (x + 0.004, yb, q1), (x - 0.004, yb, q1), (0, -1, 0))
    # Split junction boxes of a half-cell bifacial module, on its centre line, beside the tube.
    for dz in (-0.42, 0.0, 0.42):
        b.box("rubber", (0.075, Y1 - 0.024, zc + dz - 0.032), (0.128, Y1 - 0.0075, zc + dz + 0.032), skip="y+ x-")


def rail(b, z, first, last):
    """Hat rail under the seam of two modules, saddled on the tube, with its two module clamps."""
    s = "y+"
    w = 0.024
    b.box("galvanised-steel", (-RAIL_HALF, Y0 - 0.032, z - w), (RAIL_HALF, Y0 - 0.0005, z + w), skip=s if b.lod == 0 else s + " x- x+")
    if b.lod == 0:
        for sx in (-1, 1):  # bracket that hugs the tube on both sides
            h = TUBE / 2
            b.box("galvanised-steel", (sx * h, -h + 0.012, z - 0.034), (sx * (h + 0.007), Y0 - 0.032, z + 0.034), skip=("x- " if sx > 0 else "x+ ") + "y+ y-", tint=0.8)
        for x in (-0.40, 0.40):
            hz = 0.017
            dz = hz if first else -hz if last else 0
            y = Y1 - 0.0002
            b.quad("module-frame", (x - 0.03, y, z - hz + dz), (x + 0.03, y, z - hz + dz), (x + 0.03, y, z + hz + dz), (x - 0.03, y, z + hz + dz), (0, 1, 0), tint=0.82)


def build(b):
    if b.lod == 2:
        zz = LEN / 2
        xh = W / 2
        glazing(b, "module-glass", Y1, xh, -zz, zz, 1)
        glazing(b, "module-back", Y0, xh, -zz, zz, -1)
        b.box("module-frame", (-xh, Y0, -zz), (xh, Y1, zz), skip="y+ y-")
        b.box("galvanised-steel", (-TUBE / 2, -TUBE / 2, -zz), (TUBE / 2, TUBE / 2, zz), skip="y+ z- z+")
        return
    if b.lod == 1:
        zz = LEN / 2
        xh = W / 2
        b.box("module-frame", (-xh, Y0, -zz), (xh, Y1 - 0.002, zz), skip="y-")
        for k in range(N):
            z0 = -zz + k * PITCH
            m = GAP / 2 + LIP
            glazing(b, "module-glass", Y1, xh - LIP, z0 + m, z0 + PITCH - m, 1, 1 - 0.035 * ((k * 7) % 5) / 4)
        glazing(b, "module-back", Y0, xh, -zz, zz, -1)
        for k in range(N + 1):
            rail(b, max(-zz + 0.025, min(zz - 0.025, -zz + k * PITCH)), False, False)
        b.box("galvanised-steel", (-TUBE / 2, -TUBE / 2, -zz), (TUBE / 2, TUBE / 2, zz), skip="y+")
        return
    for k in range(N):
        module(b, k)
    for k in range(N + 1):
        rail(b, max(-LEN / 2 + 0.025, min(LEN / 2 - 0.025, -LEN / 2 + k * PITCH)), k == 0, k == N)
    b.extrude("galvanised-steel", (0, 0, -LEN / 2), (0, 0, LEN / 2), p_tube(TUBE, TUBE, 0.018), caps=(True, True), steps=2)
    # Bolted sleeves where two lengths of tube meet.
    for z in (-LEN / 3 + 0.35, -LEN / 9 + 0.35, LEN / 9 - 0.35, LEN / 3 - 0.35):
        for sx in (-1, 1):
            h = TUBE / 2
            b.box("galvanised-steel", (sx * h, -h + 0.006, z - 0.17), (sx * (h + 0.008), h - 0.006, z + 0.17), skip="x-" if sx > 0 else "x+", tint=0.86)
            for dz in (-0.12, -0.05, 0.05, 0.12):
                b.bolt("galvanised-steel", (sx * (h + 0.008), 0, z + dz), (sx, 0, 0), 0.012, 0.012)
    # DC string cable clipped along the tube, drooping slightly between clips.
    n = 40
    pts = [(-TUBE / 2 - 0.012, -0.012 - 0.016 * (k % 2), -LEN / 2 + 0.6 + (LEN - 1.2) * k / n) for k in range(n + 1)]
    b.tube("rubber", pts, 0.011, seg=3)


p = Piece("tracker-1p", reach=0.9, rays=64, ground=False)
p.build(build)
p.save(args["out"])
