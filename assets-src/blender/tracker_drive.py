"""Static drive post of the tracker: slew gearbox, motor and controller. One per tracker, at mid length.

Same origin as the pile (ground level, on the tube axis). It stays inside the wedge that the module
plane leaves free at the registry tilt limit, so nothing collides when the tracker turns.
"""

import math

from kit import Dims, Piece, fillet, p_ibeam, script_args

args = script_args()
d = Dims(args["dims"])
S = d["asset.pile_section_m"]
H = d["pv.tracker_axis_height_m"]


def build(b):
    if b.lod == 2:
        b.box("galvanised-steel", (-S / 2, 0, -S / 2), (S / 2, H - 0.05, S / 2), skip="y- y+")
        return
    f = b.lod == 0
    top = H - 0.27
    b.extrude("galvanised-steel", (0, 0, 0), (0, top, 0), p_ibeam(S, S, 0.0095, 0.007), u=(0, 0, 1), v=(1, 0, 0), steps=3 if f else 1)
    b.box("galvanised-steel", (-0.11, top, -0.11), (0.11, top + 0.014, 0.11), bevel=0.002 if f else 0)
    # Gear housing below the tube and worm box across it.
    hub = [(0.062 * math.cos(a), 0.062 * math.sin(a)) for a in (math.pi + math.pi * k / 8 for k in range(9))]
    body = [(-0.062, 0.0), *hub[1:-1], (0.062, 0.0)] if not f else None
    if f:
        body = [(-0.066, 0.02), (-0.075, -0.05), (-0.105, -0.13), (-0.105, -0.245), (0.105, -0.245), (0.105, -0.13), (0.075, -0.05), (0.066, 0.02)]
    b.extrude("dark-metal", (0, H, -0.075), (0, H, 0.075), body, u=(1, 0, 0), v=(0, 1, 0), caps=(True, True))
    # Motor along the tube, controller box on the pile.
    b.cyl("dark-metal", (0, H - 0.17, 0.075), (0, H - 0.17, 0.33), 0.052, seg=14 if f else 6, bevel=0.008 if f else 0)
    b.box("painted-steel", (-0.10, 0.62, S / 2 + 0.012), (0.10, 0.92, S / 2 + 0.115), bevel=0.008 if f else 0)
    if not f:
        return
    for k in range(9):
        b.lathe("dark-metal", (0, H - 0.17, 0.11 + k * 0.017), (0, 0, 1), [(0.052, 0), (0.060, 0.003), (0.052, 0.007)], 14)
    for x in (-0.085, 0.085):
        for z in (-0.085, 0.085):
            b.bolt("galvanised-steel", (x, top + 0.014, z), (0, 1, 0), 0.012, 0.012)
    b.tube("rubber", fillet([(0, H - 0.21, 0.26), (0.0, H - 0.40, 0.26), (0.05, 1.0, S / 2 + 0.06), (0.05, 0.92, S / 2 + 0.06)], 0.08), 0.010, seg=5)
    b.tube("rubber", fillet([(-0.04, 0.62, S / 2 + 0.06), (-0.04, 0.0, S / 2 + 0.06)], 0.05), 0.016, seg=6)
    b.box("pilot-green", (0.045, 0.875, S / 2 + 0.115), (0.057, 0.887, S / 2 + 0.119), skip="z-")


p = Piece("tracker-drive", reach=0.8, rays=64)
p.build(build)
p.pilot(0.051, 0.881, S / 2 + 0.12)
p.save(args["out"])
