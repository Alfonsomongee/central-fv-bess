#!/usr/bin/env python3
"""Campaign v4: joins the shots of capture.mjs in the order of guion.json, with a short dissolve.

The length of each line in guion.json comes from the pauses of the voice.

Usage, from engine: python ../scripts/campaign/v4/montage.py [--voz=<audio>]
Output: dist/campaign/v4/vega_web_4x5.mp4
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "dist" / "campaign" / "v4"
FPS = 30
DISSOLVE = 8 / FPS
"""The shots are recorded this much longer than their line, to dissolve into the next one."""

SCALE = "scale=1080:1350:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1"
VIDEO = "-pix_fmt yuv420p -c:v libx264 -profile:v high -preset medium -crf 17 -movflags +faststart"
COLOUR = "-colorspace bt709 -color_primaries bt709 -color_trc bt709"
LEAD = 0.5
"""The voice starts this long after the picture."""

LOUDNESS = -14.0
"""Target of the voice, in LUFS."""


def sound(voice: str) -> list[str]:
    """The voice as recorded, only louder or softer: one gain for all of it, and its peaks held."""
    both_sides = "pan=stereo|c0=c0|c1=c0"
    measure = ["ffmpeg", "-hide_banner", "-nostats", "-i", voice]
    measure += ["-af", f"{both_sides},ebur128", "-f", "null", "-"]
    text = subprocess.run(measure, check=True, capture_output=True, text=True).stderr
    gain = LOUDNESS - float(re.findall(r"I:\s+(-[\d.]+) LUFS", text)[-1])
    chain = [
        both_sides,
        f"volume={gain:.2f}dB",
        "alimiter=limit=0.84:level=false",
        f"adelay={LEAD * 1000:.0f}:all=1",
        "apad",
    ]
    return ["-af", ",".join(chain), "-ar", "48000", "-c:a", "aac", "-b:a", "192k"]


def main() -> None:
    lines = json.loads((Path(__file__).parent / "guion.json").read_text(encoding="utf-8"))
    voice = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--voz=")), None)
    command = ["ffmpeg", "-v", "error", "-y"]
    for line in lines:
        command += ["-framerate", str(FPS), "-i", str(OUT / "tomas" / line["id"] / "%05d.jpg")]
    graph = [f"[{i}:v]{SCALE}[v{i}]" for i in range(len(lines))]
    end, last = 0.0, "v0"
    for i, line in enumerate(lines[:-1], start=1):
        end += line["s"]
        graph.append(f"[{last}][v{i}]xfade=duration={DISSOLVE:.4f}:offset={end:.4f}[x{i}]")
        last = f"x{i}"
    end += lines[-1]["s"]
    if voice:
        command += ["-i", voice]
    command += ["-filter_complex", ";".join(graph), "-map", f"[{last}]"]
    if voice:
        command += ["-map", f"{len(lines)}:a", *sound(voice)]
    command += [*VIDEO.split(), *COLOUR.split(), "-t", str(end), str(OUT / "vega_web_4x5.mp4")]
    subprocess.run(command, check=True)
    print(f"{end:.1f} s")


if __name__ == "__main__":
    main()
