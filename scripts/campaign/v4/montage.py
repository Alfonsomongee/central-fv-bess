#!/usr/bin/env python3
"""Campaign v4: joins the shots of capture.mjs in the order of guion.json.

It applies their zooms and a short dissolve between them.

Usage, from engine: python ../scripts/campaign/v4/montage.py [--voz=<audio>]
Output: dist/campaign/v4/vega_web_4x5.mp4
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "dist" / "campaign" / "v4"
SIZE = (1080, 1350)
FPS = 30
DISSOLVE = 8


def picture(folder: Path, frame: int, zoom: list[float]) -> Image.Image:
    """The picture through its zoom, which moves by fractions of a pixel so as not to shake."""
    with Image.open(folder / f"{frame:05d}.jpg") as image:
        scale, cx, cy = zoom
        w, h = image.width / scale, image.height / scale
        x, y = (image.width - w) * cx, (image.height - h) * cy
        return image.convert("RGB").resize(SIZE, Image.Resampling.LANCZOS, box=(x, y, x + w, y + h))


def main() -> None:
    lines = json.loads((Path(__file__).parent / "guion.json").read_text(encoding="utf-8"))
    voice = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--voz=")), None)
    seconds = sum(line["s"] for line in lines)
    raw = f"-f rawvideo -pix_fmt rgb24 -s {SIZE[0]}x{SIZE[1]} -r {FPS} -i -"
    command = ["ffmpeg", "-v", "error", "-y", *raw.split()]
    if voice:
        sound = "-af loudnorm=I=-14:TP=-1.5 -c:a aac -b:a 192k -ar 48000"
        command += ["-i", voice, *sound.split()]
    colour = "-colorspace bt709 -color_primaries bt709 -color_trc bt709"
    picture_format = "-vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"
    codec = "-c:v libx264 -profile:v high -preset medium -crf 17 -movflags +faststart"
    command += [*picture_format.split(), *codec.split(), *colour.split()]
    command += [str(OUT / "vega_web_4x5.mp4")]
    ffmpeg = subprocess.Popen(command, stdin=subprocess.PIPE)
    assert ffmpeg.stdin is not None
    before: tuple[Path, int, list[list[float]]] | None = None
    for line in lines:
        folder = OUT / "tomas" / line["id"]
        zooms = json.loads((folder / "zoom.json").read_text(encoding="utf-8"))
        frames = round(line["s"] * FPS)
        for frame in range(frames):
            image = picture(folder, frame, zooms[frame])
            if before and frame < DISSOLVE:
                last, length, old = before
                gone = picture(last, length + frame, old[length + frame])
                image = Image.blend(gone, image, (frame + 1) / (DISSOLVE + 1))
            ffmpeg.stdin.write(image.tobytes())
        before = (folder, frames, zooms)
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    print(f"{seconds:.1f} s")


if __name__ == "__main__":
    main()
