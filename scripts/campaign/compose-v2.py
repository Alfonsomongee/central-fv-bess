#!/usr/bin/env python3
"""Subtitle-free subpixel bicubic Apple-stage compositor & FFmpeg xfade assembler (v2.1).

Reads native-aspect retina captures produced per format (`raw_4x5`, `raw_16x9`) by
`scripts/campaign/render-campaign.mjs`, composites framed UI shots inside a clean
#0A0A0C Apple-minimalist stage with anti-aliased rounded corners, a 1 px hairline border,
and a dedicated top editorial matte (zero text overlap), applies smooth `0.18 s` sub-shot
dissolves and `0.22 s` block dissolves, explicitly tags BT.709 limited range (`tv`), and
muxes mastered 48 kHz AAC audio.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

FPS = 30
XFADE_S = 0.22
SUB_XFADE_S = 0.18
BG_RGB = (10, 10, 12)


def find_ffmpeg() -> str:
    env_bin = os.environ.get("FFMPEG_BIN")
    if env_bin and Path(env_bin).is_file():
        return env_bin
    on_path = shutil.which("ffmpeg")
    if on_path:
        return on_path
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        pkg_root = Path(local_app) / "Microsoft" / "WinGet" / "Packages"
        for pattern in ("Gyan.FFmpeg*/**/bin/ffmpeg.exe", "BtbN.FFmpeg*/**/bin/ffmpeg.exe"):
            matches = sorted(pkg_root.glob(pattern))
            if matches:
                return str(matches[-1])
    raise FileNotFoundError("ffmpeg not found")


def clamp01(t: float) -> float:
    return 0.0 if t <= 0.0 else (1.0 if t >= 1.0 else t)


def ease_in_out_quart(t: float) -> float:
    k = clamp01(t)
    return 8.0 * k**4 if k < 0.5 else 1.0 - ((-2.0 * k + 2.0) ** 4) / 2.0


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def interp_keyframes(kfs: list[tuple[float, float, float, float]], frac: float) -> tuple[float, float, float]:
    if not kfs:
        return (0.5, 0.5, 1.0)
    if frac <= kfs[0][0]:
        return (kfs[0][1], kfs[0][2], kfs[0][3])
    if frac >= kfs[-1][0]:
        return (kfs[-1][1], kfs[-1][2], kfs[-1][3])
    for i in range(len(kfs) - 1):
        t0, x0, y0, z0 = kfs[i]
        t1, x1, y1, z1 = kfs[i + 1]
        if t0 <= frac <= t1:
            e = ease_in_out_quart((frac - t0) / max(1e-6, t1 - t0))
            return (lerp(x0, x1, e), lerp(y0, y1, e), lerp(z0, z1, e))
    return (kfs[-1][1], kfs[-1][2], kfs[-1][3])


def rect_center(rect: dict[str, float] | None, src_w: int, src_h: int, dpr: float = 2.0) -> tuple[float, float] | None:
    if not rect or rect.get("width", 0) <= 0 or rect.get("height", 0) <= 0:
        return None
    cx = (rect["x"] + rect["width"] / 2.0) * dpr / src_w
    cy = (rect["y"] + rect["height"] / 2.0) * dpr / src_h
    return (clamp01(cx), clamp01(cy))


def crop_box(src_w: int, src_h: int, dst_w: int, dst_h: int, cx_n: float, cy_n: float, zoom: float) -> tuple[float, float, float, float]:
    out_ar = dst_w / dst_h
    src_ar = src_w / src_h
    if out_ar < src_ar:
        base_h = float(src_h)
        base_w = base_h * out_ar
    else:
        base_w = float(src_w)
        base_h = base_w / out_ar
    z = max(1.0, zoom)
    cw = base_w / z
    ch = base_h / z
    cx = cx_n * src_w
    cy = cy_n * src_h
    x0 = max(0.0, min(src_w - cw, cx - cw / 2.0))
    y0 = max(0.0, min(src_h - ch, cy - ch / 2.0))
    return (x0, y0, cw, ch)


def stage_rect(is_portrait: bool) -> tuple[int, int, int, int, int]:
    """Return (sx, sy, sw, sh, radius) for the subtitle-free Apple-minimalist stage."""
    if is_portrait:
        # 1080x1350: 188 px top header matte, 102 px clean bottom margin (aspect 0.9434:1)
        return (40, 188, 1000, 1060, 14)
    # 1920x1080: 116 px top header matte, 55 px clean bottom margin (exact 16:9 stage)
    return (152, 116, 1616, 909, 12)


def build_stage_assets(out_w: int, out_h: int, is_portrait: bool) -> tuple[tuple[int, int, int, int], Image.Image, Image.Image]:
    """Precompute 4x supersampled rounded mask and crisp 1 px hairline border overlay."""
    sx, sy, sw, sh, radius = stage_rect(is_portrait)
    scale = 4
    mask_hi = Image.new("L", (sw * scale, sh * scale), 0)
    d_mask = ImageDraw.Draw(mask_hi)
    d_mask.rounded_rectangle(
        [0, 0, sw * scale - 1, sh * scale - 1],
        radius=radius * scale,
        fill=255,
    )
    mask = mask_hi.resize((sw, sh), Image.Resampling.LANCZOS)

    border_hi = Image.new("RGBA", (out_w * scale, out_h * scale), (0, 0, 0, 0))
    d_border = ImageDraw.Draw(border_hi)
    d_border.rounded_rectangle(
        [sx * scale, sy * scale, (sx + sw - 1) * scale, (sy + sh - 1) * scale],
        radius=radius * scale,
        outline=(255, 255, 255, 26),
        width=scale,
    )
    border = border_hi.resize((out_w, out_h), Image.Resampling.LANCZOS)
    return (sx, sy, sw, sh), mask, border


def keyframes_for_block(
    block: str,
    is_portrait: bool,
    meta: dict[str, Any],
    src_w: int,
    src_h: int,
) -> list[tuple[float, float, float, float]]:
    r = meta.get(block, {})
    if block == "B1":
        if is_portrait:
            return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.50, 0.51, 1.05)]
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.51, 0.50, 1.04)]
    if block == "B2a":
        return [(0.0, 0.50, 0.50, 1.00), (0.5, 0.49, 0.50, 1.04), (1.0, 0.51, 0.50, 1.03)]
    if block == "B2b":
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.52, 0.49, 1.07)]
    if block == "B3":
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.50, 0.50, 1.04)]
    if block in ("B4a", "B4b"):
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.50, 0.50, 1.04)]
    if block == "B5a1":
        t_c = rect_center(r.get("trafoRect"), src_w, src_h) or (0.36, 0.48)
        if is_portrait:
            return [(0.0, 0.50, 0.48, 1.00), (1.0, t_c[0], t_c[1], 1.24)]
        return [(0.0, 0.50, 0.49, 1.00), (1.0, t_c[0], t_c[1], 1.18)]
    if block == "B5a2":
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.51, 0.49, 1.05)]
    if block == "B5b":
        if is_portrait:
            return [(0.0, 0.50, 0.49, 1.00), (1.0, 0.50, 0.49, 1.03)]
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.54, 0.49, 1.06)]
    if block == "B6a":
        return [(0.0, 0.50, 0.50, 1.00), (1.0, 0.48, 0.51, 1.05)]
    if block in ("B6b", "B6c"):
        return [(0.0, 0.50, 0.49, 1.00), (1.0, 0.50, 0.50, 1.05)]
    return [(0.0, 0.50, 0.50, 1.00)]


def render_panzoom_segment(
    ffmpeg: str,
    frames_dir: Path,
    out_mp4: Path,
    out_w: int,
    out_h: int,
    n_frames: int,
    block: str,
    is_portrait: bool,
    meta: dict[str, Any],
    mode: str = "stage",
    stage_assets: tuple[tuple[int, int, int, int], Image.Image, Image.Image] | None = None,
    label_png: Path | None = None,
    label_fade_in: float = 0.25,
) -> tuple[Path, int]:
    files = sorted(frames_dir.glob("f_*.jpg"))
    if not files:
        raise RuntimeError(f"No frames in {frames_dir}")
    sample = Image.open(files[0])
    src_w, src_h = sample.size
    sample.close()

    kfs = keyframes_for_block(block, is_portrait, meta, src_w, src_h)

    overlay_rgba: Image.Image | None = None
    if label_png and label_png.is_file():
        ov = Image.open(label_png).convert("RGBA")
        if ov.size != (out_w, out_h):
            ov = ov.resize((out_w, out_h), Image.Resampling.LANCZOS)
        overlay_rgba = ov

    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "warning",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{out_w}x{out_h}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-color_range", "tv",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-crf", "16", "-preset", "medium", "-an",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    if mode == "stage":
        assert stage_assets is not None
        (sx, sy, sw, sh), mask, border = stage_assets
        base_canvas = Image.new("RGB", (out_w, out_h), BG_RGB)
        for i in range(n_frames):
            src_idx = min(i, len(files) - 1)
            frac = i / max(1, n_frames - 1)
            cx_n, cy_n, z = interp_keyframes(kfs, frac)
            x0, y0, cw, ch = crop_box(src_w, src_h, sw, sh, cx_n, cy_n, z)
            im = Image.open(files[src_idx]).convert("RGB")
            stage_im = im.transform(
                (sw, sh),
                Image.Transform.AFFINE,
                (cw / sw, 0.0, x0, 0.0, ch / sh, y0),
                resample=Image.Resampling.BICUBIC,
            )
            frame = base_canvas.copy()
            frame.paste(stage_im, (sx, sy), mask)
            frame.paste(border, (0, 0), border)
            if overlay_rgba is not None:
                alpha_scale = ease_in_out_quart(clamp01((i / FPS) / max(0.05, label_fade_in)))
                if alpha_scale >= 0.999:
                    frame.paste(overlay_rgba, (0, 0), overlay_rgba)
                elif alpha_scale > 0.01:
                    r, g, b, al = overlay_rgba.split()
                    al = al.point(lambda px: int(px * alpha_scale))
                    ov_f = Image.merge("RGBA", (r, g, b, al))
                    frame.paste(ov_f, (0, 0), ov_f)
            proc.stdin.write(frame.tobytes())
    else:
        for i in range(n_frames):
            src_idx = min(i, len(files) - 1)
            frac = i / max(1, n_frames - 1)
            cx_n, cy_n, z = interp_keyframes(kfs, frac)
            x0, y0, cw, ch = crop_box(src_w, src_h, out_w, out_h, cx_n, cy_n, z)
            im = Image.open(files[src_idx]).convert("RGB")
            frame = im.transform(
                (out_w, out_h),
                Image.Transform.AFFINE,
                (cw / out_w, 0.0, x0, 0.0, ch / out_h, y0),
                resample=Image.Resampling.BICUBIC,
            )
            if overlay_rgba is not None:
                alpha_scale = ease_in_out_quart(clamp01((i / FPS) / max(0.05, label_fade_in)))
                if alpha_scale >= 0.999:
                    frame.paste(overlay_rgba, (0, 0), overlay_rgba)
                elif alpha_scale > 0.01:
                    r, g, b, al = overlay_rgba.split()
                    al = al.point(lambda px: int(px * alpha_scale))
                    ov_f = Image.merge("RGBA", (r, g, b, al))
                    frame.paste(ov_f, (0, 0), ov_f)
            proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"FFmpeg rawvideo encode failed for {out_mp4} (code {rc})")
    return (out_mp4, n_frames)


def encode_plate_mp4(ffmpeg: str, frames_dir: Path, out_mp4: Path, out_w: int, out_h: int, n_frames: int) -> tuple[Path, int]:
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "warning",
        "-framerate", str(FPS),
        "-i", str(frames_dir / "f_%05d.jpg"),
        "-frames:v", str(n_frames),
        "-vf", f"scale={out_w}:{out_h}:flags=lanczos:in_range=full:out_range=limited,format=yuv420p",
        "-color_range", "tv",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-c:v", "libx264", "-profile:v", "high",
        "-crf", "16", "-preset", "medium", "-an",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True)
    return (out_mp4, n_frames)


def xfade_subshots(ffmpeg: str, segs: list[tuple[Path, int]], out_mp4: Path, xfade_s: float = SUB_XFADE_S) -> tuple[Path, int]:
    """Dissolve sub-shots smoothly using exact frame counts."""
    xf_frames = int(round(xfade_s * FPS))
    xf_dur = xf_frames / FPS
    inputs: list[str] = []
    for p, _ in segs:
        inputs.extend(["-i", str(p)])

    filters: list[str] = []
    prev = "[0:v]"
    cum_frames = segs[0][1]
    for i in range(1, len(segs)):
        offset = max(0.03, (cum_frames - xf_frames) / FPS)
        out_label = f"[sxf{i}]"
        filters.append(f"{prev}[{i}:v]xfade=transition=fade:duration={xf_dur:.4f}:offset={offset:.4f}{out_label}")
        prev = out_label
        cum_frames = cum_frames + segs[i][1] - xf_frames

    filters.append(f"{prev}format=yuv420p[vout]")
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "warning",
        *inputs,
        "-filter_complex", ";".join(filters),
        "-map", "[vout]",
        "-c:v", "libx264", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-color_range", "tv",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-crf", "16", "-preset", "medium", "-r", str(FPS), "-an",
        str(out_mp4),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"xfade_subshots failed for {out_mp4}:\n{proc.stderr}")
    return (out_mp4, cum_frames)


def xfade_and_mux(
    ffmpeg: str,
    segs: list[tuple[Path, int]],
    audio_wav: Path,
    out_mp4: Path,
    xfade_s: float = XFADE_S,
) -> None:
    """Join blocks with smooth cross-dissolves, explicit BT.709 tv range, and AAC 48 kHz audio."""
    xf_frames = int(round(xfade_s * FPS))
    xf_dur = xf_frames / FPS
    inputs: list[str] = []
    for p, _ in segs:
        inputs.extend(["-i", str(p)])
    inputs.extend(["-i", str(audio_wav)])
    audio_idx = len(segs)

    filters: list[str] = []
    prev = "[0:v]"
    cum_frames = segs[0][1]
    for i in range(1, len(segs)):
        offset = max(0.05, (cum_frames - xf_frames) / FPS)
        out_label = f"[xf{i}]"
        filters.append(f"{prev}[{i}:v]xfade=transition=fade:duration={xf_dur:.4f}:offset={offset:.4f}{out_label}")
        prev = out_label
        cum_frames = cum_frames + segs[i][1] - xf_frames

    filters.append(f"{prev}scale=in_range=full:out_range=limited:flags=lanczos,format=yuv420p[vout]")

    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "warning",
        *inputs,
        "-filter_complex", ";".join(filters),
        "-map", "[vout]", "-map", f"{audio_idx}:a",
        "-c:v", "libx264", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-color_range", "tv",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-crf", "18", "-preset", "slow", "-r", str(FPS),
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-shortest", "-movflags", "+faststart",
        str(out_mp4),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"xfade_and_mux failed for {out_mp4}:\n{proc.stderr}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    args = parser.parse_args()

    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    ffmpeg = find_ffmpeg()
    out_w = int(cfg["width"])
    out_h = int(cfg["height"])
    is_portrait = out_h > out_w
    work = Path(cfg["workDir"])
    meta = cfg["meta"]
    raw_dir = Path(cfg["rawDir"])
    labels: dict[str, str] = cfg.get("labels", {})
    plates_dir = Path(cfg["platesDir"])
    audio_wav = Path(cfg["audioWav"])
    out_mp4 = Path(cfg["outMp4"])
    durations = cfg["durations"]
    sub_d = cfg["subDurations"]

    print(f"Composing {cfg['label']} ({out_w}x{out_h}, subtitle-free) ...")
    seg_dir = work / f"segs_{cfg['label']}"
    seg_dir.mkdir(parents=True, exist_ok=True)
    stage_assets = build_stage_assets(out_w, out_h, is_portrait)

    xf_sub_n = int(round(SUB_XFADE_S * FPS))

    def n_for(dur_s: float) -> int:
        return max(1, int(round(dur_s * FPS)))

    def lbl(name: str) -> Path | None:
        p = labels.get(name)
        return Path(p) if p else None

    def stage_seg(block: str, out_name: str, n_frames: int, label_key: str | None, fade_in: float = 0.25) -> tuple[Path, int]:
        return render_panzoom_segment(
            ffmpeg, raw_dir / block, seg_dir / out_name, out_w, out_h, n_frames,
            block, is_portrait, meta, mode="stage", stage_assets=stage_assets,
            label_png=lbl(label_key) if label_key else None, label_fade_in=fade_in,
        )

    def full_seg(block: str, out_name: str, n_frames: int, label_key: str | None = None) -> tuple[Path, int]:
        return render_panzoom_segment(
            ffmpeg, raw_dir / block, seg_dir / out_name, out_w, out_h, n_frames,
            block, is_portrait, meta, mode="full",
            label_png=lbl(label_key) if label_key else None,
        )

    # B1 (full bleed homepage `/`)
    b1 = full_seg("B1", "seg_B1.mp4", n_for(durations["B1"]))

    # B2 = B2a (stage midday switch) + B2b (full bleed night 22:00)
    b2_total = n_for(durations["B2"])
    b2a_n = n_for(sub_d["B2aTarget"]) + xf_sub_n // 2
    b2b_n = max(1, b2_total + xf_sub_n - b2a_n)
    b2a = stage_seg("B2a", "seg_B2a.mp4", b2a_n, "B2a")
    b2b = full_seg("B2b", "seg_B2b.mp4", b2b_n, "B2b")
    b2 = xfade_subshots(ffmpeg, [b2a, b2b], seg_dir / "seg_B2.mp4")

    # B3 (stage /historico)
    b3 = stage_seg("B3", "seg_B3.mp4", n_for(durations["B3"]), "B3")

    # B4 = B4a (stage SLD + event click) + B4b (stage REData -> EMS)
    b4_total = n_for(durations["B4"])
    b4a_n = n_for(sub_d["B4aTarget"]) + xf_sub_n // 2
    b4b_n = max(1, b4_total + xf_sub_n - b4a_n)
    b4a = stage_seg("B4a", "seg_B4a.mp4", b4a_n, "B4a")
    b4b = stage_seg("B4b", "seg_B4b.mp4", b4b_n, "B4b")
    b4 = xfade_subshots(ffmpeg, [b4a, b4b], seg_dir / "seg_B4.mp4")

    # B5 = B5a1 (SLD trafo click) + B5a2 (3D sheet) + B5b (anexo RMS SCR 4,5 -> 1,6)
    b5_total = n_for(durations["B5"])
    b5a1_n = n_for(sub_d["B5a1Target"]) + xf_sub_n // 2
    b5a2_n = n_for(sub_d["B5a2Target"]) + xf_sub_n
    b5b_n = max(1, b5_total + 2 * xf_sub_n - b5a1_n - b5a2_n)
    b5a1 = stage_seg("B5a1", "seg_B5a1.mp4", b5a1_n, "B5a")
    b5a2 = stage_seg("B5a2", "seg_B5a2.mp4", b5a2_n, "B5a", fade_in=0.05)
    b5b = stage_seg("B5b", "seg_B5b.mp4", b5b_n, "B5b")
    b5 = xfade_subshots(ffmpeg, [b5a1, b5a2, b5b], seg_dir / "seg_B5.mp4")

    # B6 = B6a (SourcePanel) + B6b (259 registry BOE) + B6c (PVGIS +3,57 %)
    b6_total = n_for(durations["B6"])
    b6a_n = n_for(sub_d["B6aTarget"]) + xf_sub_n // 2
    b6b_n = n_for(sub_d["B6bTarget"]) + xf_sub_n
    b6c_n = max(1, b6_total + 2 * xf_sub_n - b6a_n - b6b_n)
    b6a = stage_seg("B6a", "seg_B6a.mp4", b6a_n, "B6a")
    b6b = stage_seg("B6b", "seg_B6b.mp4", b6b_n, "B6b")
    b6c = stage_seg("B6c", "seg_B6c.mp4", b6c_n, "B6c")
    b6 = xfade_subshots(ffmpeg, [b6a, b6b, b6c], seg_dir / "seg_B6.mp4")

    # B7 (single graphic plate) + B8 (closing lockup)
    b7 = encode_plate_mp4(ffmpeg, plates_dir / "B7", seg_dir / "seg_B7.mp4", out_w, out_h, n_for(durations["B7"]))
    b8 = encode_plate_mp4(ffmpeg, plates_dir / "B8", seg_dir / "seg_B8.mp4", out_w, out_h, n_for(durations["B8"]))

    xfade_and_mux(ffmpeg, [b1, b2, b3, b4, b5, b6, b7, b8], audio_wav, out_mp4)
    print(f"OK  {out_mp4}")

    if cfg.get("cut15"):
        c15 = cfg["cut15"]
        c1 = full_seg("B1", "cut15_1.mp4", n_for(c15["d1"]))
        c2 = stage_seg("B6b", "cut15_2.mp4", n_for(c15["d2"]), "B6b")
        c3 = encode_plate_mp4(ffmpeg, plates_dir / "B8_15s", seg_dir / "cut15_3.mp4", out_w, out_h, n_for(c15["d3"]))
        xfade_and_mux(ffmpeg, [c1, c2, c3], Path(c15["audioWav"]), Path(c15["outMp4"]))
        print(f"OK  {c15['outMp4']}")


if __name__ == "__main__":
    main()
