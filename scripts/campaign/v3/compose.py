#!/usr/bin/env python3
"""Campaign v3 — composes the final video from the captured frames, with no subtitles.

Reads `dist/campaign/v3/frames/<fmt>/` (frames + per-shot metadata from `capture.mjs`) and the
overlays from `overlays.mjs`; applies the directed micro-zooms (crop of the DPR-2.25/2.7 capture,
never an upscale beyond 1:1 at 1.5x), the cursor, the editorial labels, 0.2 s dissolves between
shots and the closing card; masters the voice to -14 LUFS / -1.5 dBTP and muxes H.264 + AAC.

Usage: python scripts/campaign/v3/compose.py --format 4x5|16x9 [--preview] [--from S --to S]
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[3]
V3 = REPO / "dist" / "campaign" / "v3"
FPS = 30
OUT_SIZE = {"4x5": (1080, 1350), "16x9": (1920, 1080)}
CURSOR_W = {"4x5": 26, "16x9": 28}
LABEL_TOP = {"4x5": 92, "16x9": 92}
MAX_ZOOM = 2.0
CARD_FADE = 0.45
HOLD_END = 1.6


def ease(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return 4 * x**3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def fit_rect(r: dict | None, vw: float, vh: float) -> tuple[float, float, float, float]:
    if r is None:
        return (0.0, 0.0, vw, vh)
    a = vw / vh
    x, y, w, h = r["x"], r["y"], r["w"], r["h"]
    cx, cy = x + w / 2, y + h / 2
    if w / h > a:
        h = w / a
    else:
        w = h * a
    w = max(w, vw / MAX_ZOOM)
    h = w / a
    if w > vw:
        w, h = vw, vh
    x = min(max(cx - w / 2, 0), vw - w)
    y = min(max(cy - h / 2, 0), vh - h)
    return (x, y, w, h)


def lerp(a, b, e):
    return tuple(p + (q - p) * e for p, q in zip(a, b))


class Shot:
    def __init__(self, meta: dict, fmt: str):
        self.m = meta
        self.dir = V3 / "frames" / fmt / meta["name"]
        self.vw, self.vh, self.dpr = meta["view"]["width"], meta["view"]["height"], meta["view"]["dpr"]
        self.cache: dict[int, Image.Image] = {}

    def frame(self, i: int) -> Image.Image:
        i = min(max(i, 0), self.m["frames"] - 1)
        if i not in self.cache:
            if len(self.cache) > 4:
                self.cache.clear()
            self.cache[i] = Image.open(self.dir / f"f_{i:05d}.jpg").convert("RGB")
        return self.cache[i]

    def crop_at(self, t: float) -> tuple[float, float, float, float]:
        base = fit_rect(None, self.vw, self.vh)
        cur = base
        for k in self.m["zoom"]:
            if t < k["t"]:
                break
            target = fit_rect(k["rect"], self.vw, self.vh)
            dur = k["dur"]
            if dur <= 0 or t >= k["t"] + dur:
                cur = target
            else:
                cur = lerp(base, target, ease((t - k["t"]) / dur))
            base = target if (dur <= 0 or t >= k["t"] + dur) else cur
        return cur

    def cursor_at(self, t: float) -> tuple[float, float, float] | None:
        """(x, y, alpha) in CSS px, or None."""
        prev = None
        out = None
        for k in self.m["cursor"]:
            if t < k["t"]:
                break
            p = k["p"]
            e = ease((t - k["t"]) / max(k["dur"], 1e-3))
            if p is None:
                if prev is None:
                    out = None
                else:
                    out = (prev[0], prev[1], 1 - e)
                    if e >= 1:
                        out = None
                prev = None if e >= 1 else prev
                continue
            start = prev if prev is not None else (p["x"] + 90, p["y"] + 70)
            alpha = 1.0 if prev is not None else e
            pos = lerp(start, (p["x"], p["y"]), e)
            out = (pos[0], pos[1], alpha)
            prev = (p["x"], p["y"]) if e >= 1 else pos
        return out

    def press_at(self, t: float) -> float:
        for c in self.m["clicks"]:
            d = t - c["t"]
            if 0 <= d < 0.22:
                return 1 - 0.14 * np.sin(np.pi * d / 0.22)
        return 1.0

    def render(self, t_audio: float, size: tuple[int, int], cursor_img: Image.Image, labels: dict, fmt: str) -> Image.Image:
        i = round((t_audio - self.m["t0"]) * FPS)
        src = self.frame(i)
        x, y, w, h = self.crop_at(t_audio)
        d = self.dpr
        img = src.resize(size, Image.LANCZOS, box=(x * d, y * d, (x + w) * d, (y + h) * d))
        sx = size[0] / w
        cur = self.cursor_at(t_audio)
        if cur is not None and cur[2] > 0.01:
            cw = CURSOR_W[fmt] * self.press_at(t_audio)
            ch = cw * cursor_img.height / cursor_img.width
            ci = cursor_img.resize((max(1, round(cw)), max(1, round(ch))), Image.LANCZOS)
            if cur[2] < 1:
                a = np.array(ci)
                a[..., 3] = (a[..., 3] * cur[2]).astype(np.uint8)
                ci = Image.fromarray(a)
            px, py = (cur[0] - x) * sx - cw * 0.083, (cur[1] - y) * sx - ch * 0.055
            img.paste(ci, (round(px), round(py)), ci)
        for lab in self.m["labels"]:
            if lab["t"] <= t_audio <= lab["until"] + 0.3:
                a = min(1.0, (t_audio - lab["t"]) / 0.3, (lab["until"] + 0.3 - t_audio) / 0.3)
                li = labels[lab["text"].replace("\u202f", " ")]
                if a < 1:
                    arr = np.array(li)
                    arr[..., 3] = (arr[..., 3] * max(a, 0)).astype(np.uint8)
                    li = Image.fromarray(arr)
                img.paste(li, (size[0] - 48 - li.width, LABEL_TOP[fmt]), li)
        return img


def master_audio(audio: Path, lead: float, total: float, out: Path) -> dict:
    pre = out.with_suffix(".pre.wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(audio), "-af",
         f"aresample=48000,adelay={int(lead * 1000)}:all=1,apad=whole_dur={total:.3f},"
         f"afade=t=out:st={total - 0.6:.3f}:d=0.6,pan=stereo|c0=c0|c1=c0",
         "-ar", "48000", str(pre)],
        check=True,
    )
    stats = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(pre), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    js = json.loads(stats[stats.rindex("{"): stats.rindex("}") + 1])
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(pre), "-af",
         "loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:"
         f"measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}:"
         f"measured_thresh={js['input_thresh']}:offset={js['target_offset']},aresample=48000",
         "-ar", "48000", str(out)],
        check=True,
    )
    pre.unlink()
    check = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(out), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    summ = check[check.rindex("Summary:"):]
    return {"input": js, "summary": " ".join(summ.split())}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--format", default="4x5")
    ap.add_argument("--preview", action="store_true", help="fast, lower quality")
    ap.add_argument("--from", dest="t_from", type=float, default=None)
    ap.add_argument("--to", dest="t_to", type=float, default=None)
    args = ap.parse_args()
    fmt = args.format
    size = OUT_SIZE[fmt]
    fdir = V3 / "frames" / fmt
    tl = json.loads((fdir / "_timeline.json").read_text(encoding="utf-8"))
    lead, overlap, audio_end = tl["lead"], tl["overlap"], tl["audio_end"]
    align = json.loads((REPO / "docs/campaign/data/vo_v3_alignment.json").read_text(encoding="utf-8"))
    shots = [Shot(json.loads((fdir / f"{s['name']}.json").read_text(encoding="utf-8")), fmt) for s in tl["shots"]]
    card_t0 = shots[-1].m["t1"]  # audio time where the closing card starts
    total = audio_end + lead + HOLD_END

    ov = V3 / "overlays"
    cursor_img = Image.open(ov / "cursor.png").convert("RGBA")
    lab_idx = json.loads((ov / "labels.json").read_text(encoding="utf-8"))
    labels = {k.replace("\u202f", " "): Image.open(ov / v[fmt]).convert("RGBA") for k, v in lab_idx.items()}
    card = Image.open(ov / f"card_{fmt}.png").convert("RGB").resize(size, Image.LANCZOS)
    black = Image.new("RGB", size, (10, 10, 12))

    out_dir = V3
    suffix = "_preview" if args.preview else ""
    video_tmp = out_dir / f".video_{fmt}{suffix}.mp4"
    final = out_dir / f"vega_lanzamiento_{fmt}{suffix}.mp4"
    n_total = round(total * FPS)
    j0 = round((args.t_from or 0) * FPS)
    j1 = round(args.t_to * FPS) if args.t_to else n_total
    enc = ["-c:v", "libx264", "-preset", "veryfast" if args.preview else "slow", "-crf", "22" if args.preview else "16",
           "-profile:v", "high", "-pix_fmt", "yuv420p",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv",
           "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    proc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size[0]}x{size[1]}",
         "-r", str(FPS), "-i", "-", *enc, "-r", str(FPS), str(video_tmp)],
        stdin=subprocess.PIPE,
    )
    assert proc.stdin
    for j in range(j0, j1):
        tv = j / FPS
        ta = tv - lead
        if ta >= card_t0:
            a = ease((ta - card_t0) / CARD_FADE)
            if a < 1:
                img = Image.blend(shots[-1].render(ta, size, cursor_img, labels, fmt), card, a)
            else:
                img = card
        else:
            k = 0
            while k + 1 < len(shots) and ta >= shots[k + 1].m["t0"]:
                k += 1
            img = shots[k].render(ta, size, cursor_img, labels, fmt)
            if k > 0 and ta < shots[k].m["t0"] + overlap:
                prev = shots[k - 1].render(ta, size, cursor_img, labels, fmt)
                img = Image.blend(prev, img, ease((ta - shots[k].m["t0"]) / overlap))
        if tv < 0.45:
            img = Image.blend(black, img, ease(tv / 0.45))
        proc.stdin.write(img.tobytes())
        if j % 150 == 0:
            print(f"\r{fmt} {j}/{j1}", end="", flush=True)
    proc.stdin.close()
    proc.wait()
    print()
    if args.t_from is not None or args.t_to is not None:
        print("partial render:", video_tmp)
        return

    audio = REPO / "media/campaign/v3/vo_es.mp3"
    wav = out_dir / ".work" / "master_v3_48k.wav"
    wav.parent.mkdir(parents=True, exist_ok=True)
    report = master_audio(audio, lead, total, wav)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(video_tmp), "-i", str(wav), "-map", "0:v", "-map", "1:a",
         "-c:v", "copy", "-bsf:v", "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", str(final)],
        check=True,
    )
    video_tmp.unlink()
    (out_dir / f"loudness_{fmt}.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    print("ok", final, report["summary"])
    del align


if __name__ == "__main__":
    main()
