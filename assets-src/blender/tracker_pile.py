"""Driven pile of the tracker with its bearing cradle. Origin at ground level, on the tube axis."""

import math

from kit import Dims, Piece, p_ibeam, script_args

args = script_args()
d = Dims(args["dims"])
S = d["asset.pile_section_m"]
H = d["pv.tracker_axis_height_m"]
HEAD = 0.075  # radius of the bearing cradle around the tube


def cradle():
    """Lower half of the bearing housing, open towards the modules."""
    return [(-HEAD, 0.0)] + [(HEAD * math.cos(a), HEAD * math.sin(a)) for a in (math.pi + math.pi * k / 10 for k in range(1, 10))] + [(HEAD, 0.0)]


def build(b):
    if b.lod == 2:
        b.box("galvanised-steel", (-S / 2, 0, -S / 2), (S / 2, H, S / 2), skip="y-")
        return
    top = H - 0.11
    # Web across the tube (east-west), where the wind bends the pile.
    b.extrude("galvanised-steel", (0, 0, 0), (0, top, 0), p_ibeam(S, S, 0.0095, 0.007), u=(0, 0, 1), v=(1, 0, 0), caps=(False, True), steps=3 if b.lod == 0 else 1)
    if b.lod == 1:
        b.box("dark-metal", (-S / 2, top, -0.05), (S / 2, H, 0.05), skip="y-")
        return
    # Slotted head plates bolted to both flanges, bearing cradle and its strap.
    for s in (-1, 1):
        b.box("galvanised-steel", (s * (S / 2 - 0.016), top - 0.26, -0.045), (s * (S / 2 - 0.0095), H - 0.045, 0.045), tint=0.9)
        for y in (top - 0.21, top - 0.07):
            for z in (-0.024, 0.024):
                b.bolt("galvanised-steel", (s * (S / 2 - 0.0095), y, z), (s, 0, 0), 0.010, 0.0093)
    b.extrude("dark-metal", (0, H, -0.038), (0, H, 0.038), cradle(), u=(1, 0, 0), v=(0, 1, 0), caps=(True, True))
    b.box("galvanised-steel", (-0.066, H - 0.095, -0.05), (0.066, H - 0.072, 0.05), bevel=0.003)
    # Bonding strap from the head to the pile.
    b.tube("copper", [(S / 2 - 0.03, H - 0.10, 0.052), (S / 2 - 0.02, H - 0.20, 0.066), (S / 2 - 0.03, H - 0.33, 0.05)], 0.004, seg=4)


p = Piece("tracker-pile", reach=0.6, rays=64)
p.build(build)
p.save(args["out"])
