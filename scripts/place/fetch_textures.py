#!/usr/bin/env python3
"""Download the CC0 ground and bark textures of Poly Haven and leave them as raw RGBA.

  python scripts/place/fetch_textures.py --work <folder outside the repo>

The next step is encode_textures.mjs. Origin and authors: apps/web/public/place/textures/SOURCE.md.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = {
    "earth": "gravelly_sand",
    "dry_grass": "withered_grass",
    "gravel": "stadium_limestone_gravel_floor",
    "bark": "bark_willow_02",
}
MAPS = {"color": "Diffuse", "normal": "nor_gl"}


def get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "place-textures/1.0"})
    with urllib.request.urlopen(request, timeout=120) as reply:
        return bytes(reply.read())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", type=Path, required=True)
    work = ap.parse_args().work
    work.mkdir(parents=True, exist_ok=True)
    for name, asset in ASSETS.items():
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
        for kind, key in MAPS.items():
            entry = files[key]["1k"]["png"]
            png = work / f"{name}_{kind}.png"
            if not png.exists() or hashlib.md5(png.read_bytes()).hexdigest() != entry["md5"]:
                png.write_bytes(get(entry["url"]))
            rgba = np.asarray(Image.open(png).convert("RGB").convert("RGBA"))
            assert rgba.shape == (1024, 1024, 4)
            if kind == "normal":
                # x in RGB and y in alpha (three.js NormalGAPacking): ETC1S codes each one as a grey
                # plane and the mean error falls from 15 to 11 degrees; z is rebuilt in the shader.
                rgba = rgba[..., [0, 0, 0, 1]]
            (work / f"{name}_{kind}.rgba").write_bytes(rgba.tobytes())
            print(name, kind, asset, rgba.mean((0, 1)).round(1))


if __name__ == "__main__":
    main()
