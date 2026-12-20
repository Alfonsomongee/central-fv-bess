#!/usr/bin/env python3
"""Master Spanish VO + minimal deterministic transitions to −14 LUFS / ≤ −1.0 dBTP.

Zero copyrighted music, zero external stock audio. Generates:
- dist/campaign/.work/master_es_48k.wav
- dist/campaign/.work/master_15s_48k.wav
- docs/campaign/data/loudness_report.json
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
AUDIO_IN = REPO_ROOT / "media" / "campaign" / "vo_es.mp3"
ALIGN_JSON = REPO_ROOT / "docs" / "campaign" / "data" / "vo_es_alignment.json"
WORK_DIR = REPO_ROOT / "dist" / "campaign" / ".work"
REPORT_JSON = REPO_ROOT / "docs" / "campaign" / "data" / "loudness_report.json"

SR = 48000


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


def decode_48k_stereo(ffmpeg: str, mp3_path: Path, wav_path: Path) -> np.ndarray:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg, "-y", "-i", str(mp3_path),
        "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(wav_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed:\n{proc.stderr}")
    with wave.open(str(wav_path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return data.reshape(-1, 2)


def write_wav_stereo(path: Path, audio: np.ndarray) -> None:
    clipped = np.clip(audio, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def add_low_transition(buf: np.ndarray, t_s: float, peak_db: float = -26.0, dur_s: float = 0.16) -> None:
    n = int(dur_s * SR)
    i0 = int(t_s * SR)
    if i0 < 0 or i0 + n > len(buf):
        return
    t = np.linspace(0.0, dur_s, n, endpoint=False)
    freqs = np.linspace(108.0, 72.0, n)
    phase = 2.0 * np.pi * np.cumsum(freqs) / SR
    env = np.hanning(n)
    amp = 10.0 ** (peak_db / 20.0)
    tone = (amp * np.sin(phase) * env).astype(np.float32)
    buf[i0 : i0 + n, 0] += tone
    buf[i0 : i0 + n, 1] += tone


def add_precision_pulse(buf: np.ndarray, t_s: float, peak_db: float = -29.0, dur_s: float = 0.035) -> None:
    n = int(dur_s * SR)
    i0 = int(t_s * SR)
    if i0 < 0 or i0 + n > len(buf):
        return
    t = np.linspace(0.0, dur_s, n, endpoint=False)
    env = np.exp(-t * 90.0) * np.hanning(n)
    amp = 10.0 ** (peak_db / 20.0)
    tone = (amp * np.sin(2.0 * np.pi * 880.0 * t) * env).astype(np.float32)
    buf[i0 : i0 + n, 0] += tone
    buf[i0 : i0 + n, 1] += tone


def measure_loudnorm(ffmpeg: str, wav_path: Path, target_i: float = -14.0, target_tp: float = -1.5, target_lra: float = 9.0) -> dict[str, object]:
    cmd = [
        ffmpeg, "-y", "-i", str(wav_path),
        "-af", f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}:print_format=json",
        "-f", "null", "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"loudnorm analyze failed:\n{proc.stderr}")
    m = re.search(r"\{\s*\"input_i\".*?\}", proc.stderr, re.DOTALL)
    if not m:
        raise RuntimeError(f"could not parse loudnorm JSON from:\n{proc.stderr[-800:]}")
    return json.loads(m.group(0))


def normalize_two_pass(ffmpeg: str, raw_wav: Path, out_wav: Path, target_i: float = -14.0, target_tp: float = -1.5, target_lra: float = 9.0) -> dict[str, object]:
    pass1 = measure_loudnorm(ffmpeg, raw_wav, target_i, target_tp, target_lra)
    af = (
        f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}"
        f":measured_I={pass1['input_i']}"
        f":measured_TP={pass1['input_tp']}"
        f":measured_LRA={pass1['input_lra']}"
        f":measured_thresh={pass1['input_thresh']}"
        f":offset={pass1['target_offset']}"
        f":linear=true:print_format=json"
    )
    cmd = [ffmpeg, "-y", "-i", str(raw_wav), "-af", af, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(out_wav)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"loudnorm pass 2 failed:\n{proc.stderr}")
    verify = measure_loudnorm(ffmpeg, out_wav, target_i, target_tp, target_lra)
    return {
        "pass1_input": pass1,
        "pass2_verified": verify,
        "integrated_lufs": float(verify["input_i"]),
        "true_peak_dbtp": float(verify["input_tp"]),
        "lra_lu": float(verify["input_lra"]),
    }


def main() -> None:
    ffmpeg = find_ffmpeg()
    align = json.loads(ALIGN_JSON.read_text(encoding="utf-8"))
    vo = decode_48k_stereo(ffmpeg, AUDIO_IN, WORK_DIR / "vo_es_48k_raw.wav")

    # 1. Main film master
    lead_n = int(round(align["lead_in_s"] * SR))
    total_n = int(round(align["total_duration_s"] * SR))
    buf = np.zeros((total_n, 2), dtype=np.float32)
    end_vo = min(total_n, lead_n + len(vo))
    buf[lead_n:end_vo] = vo[: end_vo - lead_n]

    shot_map = {sh["id"]: sh for sh in align["shots"]}
    for sid in ("B2", "B4", "B7", "B8"):
        add_low_transition(buf, shot_map[sid]["start"], peak_db=-27.0, dur_s=0.15)
    # Discrete tactile click pulses synced to primary interactions in B2, B4, B5, B6
    b2, b4, b5, b6 = shot_map["B2"], shot_map["B4"], shot_map["B5"], shot_map["B6"]
    add_precision_pulse(buf, b2["start"] + 1.4, peak_db=-31.0, dur_s=0.028)
    add_precision_pulse(buf, b4["start"] + 1.5, peak_db=-31.0, dur_s=0.028)
    add_precision_pulse(buf, b5["start"] + 1.25, peak_db=-31.0, dur_s=0.028)
    add_precision_pulse(buf, b6["start"] + 1.0, peak_db=-31.0, dur_s=0.028)

    raw_main = WORK_DIR / "pre_norm_main_48k.wav"
    master_main = WORK_DIR / "master_es_48k.wav"
    write_wav_stereo(raw_main, buf)
    main_stats = normalize_two_pass(ffmpeg, raw_main, master_main)

    # 2. 15 s cut master (3 exact aligned segments with 15 ms fade in/out)
    cut15 = align["cut15"]
    cut_n = int(round(cut15["total_duration_s"] * SR))
    buf15 = np.zeros((cut_n, 2), dtype=np.float32)
    fade_n = int(0.015 * SR)
    cursor_s = 0.20
    for idx, seg in enumerate(cut15["segments"]):
        i0 = int(round(seg["raw_start"] * SR))
        i1 = min(len(vo), int(round(seg["raw_end"] * SR)))
        chunk = vo[i0:i1].copy()
        if len(chunk) > 2 * fade_n:
            chunk[:fade_n] *= np.linspace(0.0, 1.0, fade_n)[:, None]
            chunk[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)[:, None]
        o0 = int(round(cursor_s * SR))
        o1 = min(cut_n, o0 + len(chunk))
        buf15[o0:o1] += chunk[: o1 - o0]
        if idx > 0:
            add_low_transition(buf15, max(0.0, cursor_s - 0.12), peak_db=-26.0, dur_s=0.14)
        cursor_s += (i1 - i0) / SR + float(cut15["gap_s"])

    raw_15 = WORK_DIR / "pre_norm_15s_48k.wav"
    master_15 = WORK_DIR / "master_15s_48k.wav"
    write_wav_stereo(raw_15, buf15)
    cut15_stats = normalize_two_pass(ffmpeg, raw_15, master_15)

    # Strict acceptance bounds (§6): -14 ± 1 LUFS and true peak <= -1.0 dBTP
    for name, st in (("main", main_stats), ("cut15", cut15_stats)):
        if not (-15.0 <= st["integrated_lufs"] <= -13.0):
            raise RuntimeError(f"{name} LUFS out of bounds: {st['integrated_lufs']}")
        if st["true_peak_dbtp"] > -1.0:
            raise RuntimeError(f"{name} true peak > -1.0 dBTP: {st['true_peak_dbtp']}")

    report = {
        "target_integrated_lufs": -14.0,
        "target_true_peak_max_dbtp": -1.0,
        "music": "none (zero external audio)",
        "transitions": "deterministic numpy damped sine (-26 dBFS, 0.16 s) + precision pulse (-29/-30 dBFS, 0.035 s)",
        "main": {
            "duration_s": round(total_n / SR, 3),
            "sample_rate_hz": SR,
            "integrated_lufs": main_stats["integrated_lufs"],
            "true_peak_dbtp": main_stats["true_peak_dbtp"],
            "lra_lu": main_stats["lra_lu"],
            "pass2_json": main_stats["pass2_verified"],
        },
        "cut15": {
            "duration_s": round(cut_n / SR, 3),
            "sample_rate_hz": SR,
            "integrated_lufs": cut15_stats["integrated_lufs"],
            "true_peak_dbtp": cut15_stats["true_peak_dbtp"],
            "lra_lu": cut15_stats["lra_lu"],
            "pass2_json": cut15_stats["pass2_verified"],
        },
    }
    REPORT_JSON.parent.mkdir(parents=True, exist_ok=True)
    REPORT_JSON.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"OK  main:  {main_stats['integrated_lufs']:.2f} LUFS | TP {main_stats['true_peak_dbtp']:.2f} dBTP | LRA {main_stats['lra_lu']:.2f} LU")
    print(f"OK  cut15: {cut15_stats['integrated_lufs']:.2f} LUFS | TP {cut15_stats['true_peak_dbtp']:.2f} dBTP | LRA {cut15_stats['lra_lu']:.2f} LU")
    print(f"OK  wrote {REPORT_JSON.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()
