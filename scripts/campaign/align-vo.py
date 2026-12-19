#!/usr/bin/env python3
"""Align Spanish voiceover (`media/campaign/vo_es.mp3`) to exact spoken sentences and words.

Strategy (plan Step 2):
1. Checks if `faster_whisper` is available in a scratch venv (`--whisper-python`) or current env.
   If present and runnable without DLL blocks, uses Whisper word timestamps.
2. Otherwise uses a deterministic, open-source pure-Python + numpy/scipy + ffmpeg acoustic
   forced aligner: decodes audio to 16 kHz mono WAV, extracts 10 ms RMS dB envelope, detects
   inter-sentence pauses, aligns the 18 exact spoken sentences of `LOCUCION_ELEVENLABS.md` via
   dynamic programming on pause durations and syllable-count proportions, and interpolates word
   timestamps weighted by Spanish syllable count.

Outputs:
- docs/campaign/data/vo_es_alignment.json
- dist/campaign/vega_lanzamiento_es.srt
- dist/campaign/vega_lanzamiento_en.srt
- dist/campaign/vega_15s_es.srt
- dist/campaign/vega_15s_en.srt
- <diagnostic-png> (optional `--plot PATH`)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
AUDIO_PATH = REPO_ROOT / "media" / "campaign" / "vo_es.mp3"
OUT_JSON = REPO_ROOT / "docs" / "campaign" / "data" / "vo_es_alignment.json"
DIST_DIR = REPO_ROOT / "dist" / "campaign"

LEAD_IN_S = 0.40
TAIL_HOLD_S = 1.60
MIN_BACKING_FRAC = 0.50

# Exact 18 spoken sentences (matching `docs/campaign/LOCUCION_ELEVENLABS.md` lines 10-30),
# paired with their shot ID and ES/EN subtitle cues (verified <= 2 lines, <= 42 chars/line).
SCRIPT_SENTENCES = [
    {
        "id": 1,
        "shot": "P1",
        "text": "Esta planta en Mérida no existe.",
        "break_after": False,
        "es": "Esta planta en Mérida no existe.",
        "en": "This plant in Mérida does not exist.",
    },
    {
        "id": 2,
        "shot": "P1",
        "text": "Sus datos, su mercado y su física, sí.",
        "break_after": True,
        "es": "Sus datos, su mercado y su física, sí.",
        "en": "Its data, market, and physics do.",
    },
    {
        "id": 3,
        "shot": "P2",
        "text": "Al mediodía sobra sol y el precio baja de cero.",
        "break_after": False,
        "es": "Al mediodía sobra sol\ny el precio baja de cero.",
        "en": "At midday, solar peaks\nand the price drops below zero.",
    },
    {
        "id": 4,
        "shot": "P2",
        "text": "La batería guarda noventa y seis megavatios.",
        "break_after": False,
        "es": "La batería guarda 96 MW.",
        "en": "The battery stores 96 MW.",
    },
    {
        "id": 5,
        "shot": "P3",
        "text": "De noche, los entrega a la red.",
        "break_after": True,
        "es": "De noche, los entrega a la red.",
        "en": "At night, it delivers to the grid.",
    },
    {
        "id": 6,
        "shot": "P4",
        "text": "En ese día extremo, con previsión perfecta, ingresa cincuenta y seis mil seiscientos cincuenta y tres euros brutos.",
        "break_after": False,
        "es": "En ese día extremo (previsión perfecta):\ningresa 56.653 € brutos.",
        "en": "On that extreme day, perfect foresight:\n€56,653 gross day-ahead revenue.",
    },
    {
        "id": 7,
        "shot": "P4",
        "text": "Sin batería, once mil novecientos dieciocho.",
        "break_after": True,
        "es": "Sin batería, 11.918 €.",
        "en": "Without a battery, €11,918.",
    },
    {
        "id": 8,
        "shot": "P5",
        "text": "Detrás entran cinco fuentes públicas: Omie, Open Meteo, Red Eléctrica,",
        "break_after": False,
        "es": "Detrás entran 5 fuentes públicas:\nOMIE, Open-Meteo, Red Eléctrica,",
        "en": "Five real public sources feed it:\nOMIE, Open-Meteo, Red Eléctrica,",
    },
    {
        "id": 9,
        "shot": "P5",
        "text": "pe uve gis y el Boletín Oficial del Estado.",
        "break_after": True,
        "es": "PVGIS y el Boletín Oficial del Estado.",
        "en": "PVGIS, and Spain's Official Gazette.",
    },
    {
        "id": 10,
        "shot": "P6",
        "text": "Un flujo programado cada hora recalcula ayer, hoy y mañana.",
        "break_after": False,
        "es": "Un flujo programado cada hora\nrecalcula ayer, hoy y mañana.",
        "en": "An hourly scheduled workflow\nrecalculates yesterday, today, tomorrow.",
    },
    {
        "id": 11,
        "shot": "P7",
        "text": "La física usa librerías abiertas con cuarenta y ocho referencias",
        "break_after": False,
        "es": "La física usa librerías abiertas\ncon 48 referencias",
        "en": "The physics runs on open libraries\nwith 48 IEEE references",
    },
    {
        "id": 12,
        "shot": "P7",
        "text": "y dinámica fasorial, erre eme ese.",
        "break_after": False,
        "es": "y dinámica fasorial, RMS (sin EMT).",
        "en": "and RMS phasor dynamics (no EMT).",
    },
    {
        "id": 13,
        "shot": "P8",
        "text": "Doscientos cincuenta y nueve parámetros clasificados; cada norma enlaza a su artículo oficial.",
        "break_after": False,
        "es": "259 parámetros clasificados;\ncada norma enlaza a su artículo oficial.",
        "en": "259 classified parameters;\neach rule links to its official article.",
    },
    {
        "id": 14,
        "shot": "P9",
        "text": "Dos clics llevan de cualquier cifra al código y a su fuente primaria.",
        "break_after": True,
        "es": "Dos clics llevan de cualquier cifra\nal código y a su fuente primaria.",
        "en": "Two clicks trace any figure\nto its code and primary source.",
    },
    {
        "id": 15,
        "shot": "P10",
        "text": "Ochocientas treinta y cuatro pruebas validan cada cambio,",
        "break_after": False,
        "es": "834 pruebas validan cada cambio,",
        "en": "834 automated tests verify each change,",
    },
    {
        "id": 16,
        "shot": "P10",
        "text": "con contrastes reales y límites visibles.",
        "break_after": True,
        "es": "con contrastes reales y límites visibles.",
        "en": "with real benchmarks and visible limits.",
    },
    {
        "id": 17,
        "shot": "P11",
        "text": "Cada cifra lleva a su fuente.",
        "break_after": False,
        "es": "Cada cifra lleva a su fuente.",
        "en": "Every figure leads to its source.",
    },
    {
        "id": 18,
        "shot": "P11",
        "text": "Vega del Guadiana: planta ficticia, código abierto.",
        "break_after": False,
        "es": "Vega del Guadiana:\nplanta ficticia, código abierto.",
        "en": "Vega del Guadiana:\nfictional plant, open source.",
    },
]

SHOT_ORDER = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10", "P11"]
BACKING_SHOTS = {"P5", "P6", "P7", "P8", "P9", "P10"}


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
    raise FileNotFoundError("ffmpeg not found on PATH or WinGet packages")


def decode_to_mono_wav(ffmpeg: str, mp3_path: Path, wav_path: Path, sr: int = 16000) -> np.ndarray:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [ffmpeg, "-y", "-i", str(mp3_path), "-ac", "1", "-ar", str(sr), "-c:a", "pcm_s16le", str(wav_path)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed:\n{proc.stderr}")
    with wave.open(str(wav_path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return samples


def es_syllables(word: str) -> float:
    w = re.sub(r"[^a-záéíóúüñ]", "", word.lower())
    if not w:
        return 1.0
    groups = re.findall(r"[aeiouáéíóúü]+", w)
    return max(1.0, float(len(groups)))


def try_whisper_words(mp3_path: Path, whisper_python: str | None) -> list[dict[str, object]] | None:
    if not whisper_python or not Path(whisper_python).is_file():
        return None
    snippet = r"""
import json, sys
from faster_whisper import WhisperModel
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(sys.argv[1], language="es", word_timestamps=True, vad_filter=True)
words = []
for seg in segments:
    for w in (seg.words or []):
        words.append({"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)})
print(json.dumps({"words": words, "duration": round(info.duration, 3)}, ensure_ascii=False))
"""
    try:
        proc = subprocess.run(
            [whisper_python, "-c", snippet, str(mp3_path)],
            capture_output=True,
            text=True,
            timeout=180,
        )
        if proc.returncode != 0:
            print(f"WARN whisper failed (falling back to acoustic forced aligner): {proc.stderr[-300:]}")
            return None
        data = json.loads(proc.stdout.strip().splitlines()[-1])
        if len(data.get("words", [])) >= 100:
            return data["words"]
    except Exception as exc:
        print(f"WARN whisper exception (falling back to acoustic forced aligner): {exc}")
    return None


def acoustic_envelope(samples: np.ndarray, sr: int = 16000, hop_ms: float = 10.0) -> tuple[np.ndarray, float]:
    hop = int(sr * hop_ms / 1000.0)
    win = int(sr * 0.025)
    n_frames = max(1, (len(samples) - win) // hop + 1)
    rms = np.empty(n_frames, dtype=np.float32)
    for i in range(n_frames):
        seg = samples[i * hop : i * hop + win]
        rms[i] = float(np.sqrt(np.mean(seg * seg) + 1e-12))
    db = 20.0 * np.log10(np.maximum(rms, 1e-6))
    return db, hop_ms / 1000.0


def find_speech_islands(db: np.ndarray, hop_s: float, min_pause_s: float = 0.14, min_island_s: float = 0.15) -> list[tuple[float, float]]:
    floor_db = float(np.percentile(db, 10))
    peak_db = float(np.percentile(db, 95))
    thresh = max(floor_db + 10.0, peak_db - 28.0)
    voiced = db > thresh
    # Close very short unvoiced gaps inside syllables/consonants
    min_pause_frames = max(1, int(round(min_pause_s / hop_s)))
    min_island_frames = max(1, int(round(min_island_s / hop_s)))

    # First detect raw islands
    islands: list[list[int]] = []
    in_seg = False
    start = 0
    for i, v in enumerate(voiced):
        if v and not in_seg:
            in_seg = True
            start = i
        elif not v and in_seg:
            in_seg = False
            islands.append([start, i])
    if in_seg:
        islands.append([start, len(voiced)])

    # Merge close islands
    merged: list[list[int]] = []
    for s, e in islands:
        if merged and (s - merged[-1][1]) < min_pause_frames:
            merged[-1][1] = e
        else:
            merged.append([s, e])

    # Drop tiny noise blips
    kept = [(s * hop_s, e * hop_s) for s, e in merged if (e - s) >= min_island_frames]
    return kept


def dp_group_islands(
    islands: list[tuple[float, float]],
    sentences: list[dict[str, object]],
) -> list[tuple[float, float]]:
    """Map N acoustic islands (N >= M) onto M ordered sentences via dynamic programming."""
    n = len(islands)
    m = len(sentences)
    if n < m:
        raise RuntimeError(f"Expected >= {m} speech islands, detected only {n}")

    # Expected relative duration per sentence based on syllable count + small punctuation bias
    syls = np.array([
        sum(es_syllables(w) for w in str(s["text"]).split()) + 0.6 * str(s["text"]).count(",")
        for s in sentences
    ], dtype=np.float64)
    total_speech = sum(e - s for s, e in islands)
    expected_dur = syls / syls.sum() * total_speech

    # Expected boundary pause preference (break_after gets strong bonus for wider gap)
    def boundary_bonus(island_idx: int, sent_idx: int) -> float:
        if island_idx >= n - 1:
            return 0.0
        gap = islands[island_idx + 1][0] - islands[island_idx][1]
        is_break = bool(sentences[sent_idx]["break_after"])
        if is_break:
            # Prefer larger gaps for SSML <break> boundaries
            return -2.5 * min(gap, 1.2)
        return -0.6 * min(gap, 0.7)

    # Prefix sums of speech duration inside islands
    pref = np.zeros(n + 1, dtype=np.float64)
    for i, (s, e) in enumerate(islands):
        pref[i + 1] = pref[i] + (e - s)

    INF = 1e18
    dp = np.full((m + 1, n + 1), INF, dtype=np.float64)
    parent = np.full((m + 1, n + 1), -1, dtype=np.int32)
    dp[0, 0] = 0.0

    for j in range(1, m + 1):
        exp_d = expected_dur[j - 1]
        for i in range(j, n - (m - j) + 1):
            for k in range(j - 1, i):
                if dp[j - 1, k] >= INF:
                    continue
                seg_speech = pref[i] - pref[k]
                # Penalize internal gaps that are too huge (> 0.65 s inside one sentence)
                internal_penalty = 0.0
                for g in range(k, i - 1):
                    gap = islands[g + 1][0] - islands[g][1]
                    if gap > 0.60:
                        internal_penalty += 3.5 * (gap - 0.60)
                    elif gap > 0.35:
                        internal_penalty += 0.6 * (gap - 0.35)
                dur_cost = ((seg_speech - exp_d) / max(0.7, exp_d * 0.40)) ** 2
                b_cost = boundary_bonus(i - 1, j - 1) if j < m else 0.0
                cost = dp[j - 1, k] + dur_cost + internal_penalty + b_cost
                if cost < dp[j, i]:
                    dp[j, i] = cost
                    parent[j, i] = k

    # Backtrack
    groups: list[tuple[int, int]] = []
    cur = n
    for j in range(m, 0, -1):
        prev = int(parent[j, cur])
        groups.append((prev, cur))
        cur = prev
    groups.reverse()
    return [(islands[a][0], islands[b - 1][1]) for a, b in groups]


def words_weighted(text: str, t_start: float, t_end: float) -> list[dict[str, object]]:
    tokens = text.split()
    weights = np.array([es_syllables(tok) for tok in tokens], dtype=np.float64)
    cum = np.concatenate([[0.0], np.cumsum(weights) / weights.sum()])
    span = max(0.05, t_end - t_start)
    out = []
    for i, tok in enumerate(tokens):
        out.append({
            "word": tok,
            "start": round(t_start + span * float(cum[i]), 3),
            "end": round(t_start + span * float(cum[i + 1]), 3),
        })
    return out


def align_whisper_to_sentences(whisper_words: list[dict[str, object]]) -> list[tuple[float, float, list[dict[str, object]]]]:
    """Map Whisper word list onto the 18 script sentences by normalized word count proportions."""
    total_script_words = sum(len(s["text"].split()) for s in SCRIPT_SENTENCES)
    n_w = len(whisper_words)
    # Match sequentially using token overlap with a small sliding window
    norm = lambda s: re.sub(r"[^a-z0-9áéíóúüñ]", "", s.lower())
    idx = 0
    results: list[tuple[float, float, list[dict[str, object]]]] = []
    for si, sent in enumerate(SCRIPT_SENTENCES):
        s_words = sent["text"].split()
        expected_n = max(1, int(round(len(s_words) * n_w / total_script_words)))
        start_idx = idx
        if si == len(SCRIPT_SENTENCES) - 1:
            end_idx = n_w
        else:
            target = min(n_w - (len(SCRIPT_SENTENCES) - 1 - si), start_idx + expected_n)
            # Search ±3 words around target for a match to the last word of this sentence
            last_norm = norm(s_words[-1])
            next_norm = norm(SCRIPT_SENTENCES[si + 1]["text"].split()[0])
            best = target
            best_score = -1
            for cand in range(max(start_idx + 1, target - 4), min(n_w - 1, target + 5)):
                score = 0
                if norm(str(whisper_words[cand - 1]["word"])) == last_norm:
                    score += 3
                if norm(str(whisper_words[cand]["word"])) == next_norm:
                    score += 3
                gap = float(whisper_words[cand]["start"]) - float(whisper_words[cand - 1]["end"])
                if gap > 0.25:
                    score += 2
                if score > best_score:
                    best_score = score
                    best = cand
            end_idx = best
        chunk = whisper_words[start_idx:end_idx]
        t0 = float(chunk[0]["start"])
        t1 = float(chunk[-1]["end"])
        mapped_words = words_weighted(sent["text"], t0, t1)
        results.append((t0, t1, mapped_words))
        idx = end_idx
    return results


def srt_ts(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    ms = int(round((sec - int(sec)) * 1000))
    if ms >= 1000:
        ms -= 1000
        s += 1
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(path: Path, cues: list[dict[str, object]], key: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    blocks = []
    for i, cue in enumerate(cues, start=1):
        txt = str(cue[key])
        for line in txt.split("\n"):
            if len(line) > 42:
                raise ValueError(f"SRT line > 42 chars ({len(line)}): {line!r}")
        if len(txt.split("\n")) > 2:
            raise ValueError(f"SRT cue > 2 lines: {txt!r}")
        blocks.append(f"{i}\n{srt_ts(float(cue['start']))} --> {srt_ts(float(cue['end']))}\n{txt}\n")
    path.write_text("\n".join(blocks), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--whisper-python", default=None)
    parser.add_argument("--plot", default=None)
    args = parser.parse_args()

    ffmpeg = find_ffmpeg()
    tmp_wav = DIST_DIR / ".work" / "vo_es_16k.wav"
    samples = decode_to_mono_wav(ffmpeg, AUDIO_PATH, tmp_wav, sr=16000)
    raw_duration_s = round(len(samples) / 16000.0, 3)

    whisper_words = try_whisper_words(AUDIO_PATH, args.whisper_python)
    if whisper_words is not None:
        method = "faster-whisper-small"
        grouped = align_whisper_to_sentences(whisper_words)
    else:
        method = "scipy-acoustic-vad-dp-forced-aligner"
        db, hop_s = acoustic_envelope(samples, sr=16000, hop_ms=10.0)
        islands = find_speech_islands(db, hop_s, min_pause_s=0.14, min_island_s=0.15)
        bounds = dp_group_islands(islands, SCRIPT_SENTENCES)
        grouped = [
            (s0, s1, words_weighted(str(sent["text"]), s0, s1))
            for (s0, s1), sent in zip(bounds, SCRIPT_SENTENCES)
        ]

    # Build timeline with LEAD_IN_S and TAIL_HOLD_S
    total_duration_s = round(LEAD_IN_S + raw_duration_s + TAIL_HOLD_S, 3)
    sentences_out = []
    all_words = []
    for sent, (s0, s1, wlist) in zip(SCRIPT_SENTENCES, grouped):
        t0 = round(LEAD_IN_S + s0, 3)
        t1 = round(LEAD_IN_S + s1, 3)
        shifted_words = [
            {"word": w["word"], "start": round(LEAD_IN_S + float(w["start"]), 3), "end": round(LEAD_IN_S + float(w["end"]), 3)}
            for w in wlist
        ]
        all_words.extend(shifted_words)
        sentences_out.append({
            "id": sent["id"],
            "shot": sent["shot"],
            "text": sent["text"],
            "start": t0,
            "end": t1,
            "raw_start": round(s0, 3),
            "raw_end": round(s1, 3),
            "es": sent["es"],
            "en": sent["en"],
            "words": shifted_words,
        })

    # Compute shot boundaries at midpoints of silent pauses between shots
    shots_raw: dict[str, dict[str, float]] = {}
    for sid in SHOT_ORDER:
        members = [x for x in sentences_out if x["shot"] == sid]
        shots_raw[sid] = {"first_start": members[0]["start"], "last_end": members[-1]["end"]}

    shots_out = []
    for i, sid in enumerate(SHOT_ORDER):
        if i == 0:
            t_start = 0.0
        else:
            prev_end = shots_raw[SHOT_ORDER[i - 1]]["last_end"]
            cur_start = shots_raw[sid]["first_start"]
            t_start = round((prev_end + cur_start) / 2.0, 3)
        if i == len(SHOT_ORDER) - 1:
            t_end = total_duration_s
        else:
            cur_end = shots_raw[sid]["last_end"]
            next_start = shots_raw[SHOT_ORDER[i + 1]]["first_start"]
            t_end = round((cur_end + next_start) / 2.0, 3)
        shots_out.append({
            "id": sid,
            "start": t_start,
            "end": t_end,
            "duration": round(t_end - t_start, 3),
            "is_backing": sid in BACKING_SHOTS,
        })

    backing_s = round(sum(sh["duration"] for sh in shots_out if sh["is_backing"]), 3)
    backing_pct = round(100.0 * backing_s / total_duration_s, 1)

    # Subtitle cues with slight clean reading margins inside each sentence gap
    cues_out = []
    for i, s in enumerate(sentences_out):
        c_start = max(0.0, round(s["start"] - 0.08, 3))
        if i < len(sentences_out) - 1:
            next_s = sentences_out[i + 1]["start"]
            c_end = round(min(s["end"] + 0.25, next_s - 0.06), 3)
        else:
            c_end = round(min(total_duration_s - 0.30, s["end"] + 0.65), 3)
        if c_end <= c_start:
            c_end = round(s["end"], 3)
        cues_out.append({
            "id": s["id"],
            "shot": s["shot"],
            "start": c_start,
            "end": c_end,
            "es": s["es"],
            "en": s["en"],
        })

    # Key figure onset checks (must appear >= 0.12 s BEFORE spoken word)
    figure_keywords = [
        ("96 MW", "noventa"),
        ("56.653 €", "cincuenta"),
        ("11.918 €", "once"),
        ("5 fuentes", "cinco"),
        ("48 referencias", "cuarenta"),
        ("259 parámetros", "Doscientos"),
        ("834 pruebas", "Ochocientas"),
    ]
    figure_cues = {}
    shot_map = {sh["id"]: sh for sh in shots_out}
    for label, kw in figure_keywords:
        match = next((w for w in all_words if w["word"].lower().startswith(kw.lower())), None)
        if match:
            sent_match = next(s for s in sentences_out if any(w["start"] == match["start"] for w in s["words"]))
            sh = shot_map[sent_match["shot"]]
            # Entry cue is 0.15 s before spoken onset (clamped inside shot)
            entry_s = round(max(sh["start"], match["start"] - 0.15), 3)
            figure_cues[label] = {
                "shot": sent_match["shot"],
                "word": match["word"],
                "word_start_s": match["start"],
                "entry_s": entry_s,
                "lead_s": round(match["start"] - entry_s, 3),
            }

    # 15 s cut splice definitions (exact raw VO slices with comfortable breathing pads)
    s1_raw_start = max(0.0, sentences_out[0]["raw_start"] - 0.12)
    s2_raw_end = min(raw_duration_s, sentences_out[1]["raw_end"] + 0.18)
    s14_raw_start = max(0.0, sentences_out[13]["raw_start"] - 0.10)
    s14_raw_end = min(raw_duration_s, sentences_out[13]["raw_end"] + 0.18)
    s18_raw_start = max(0.0, sentences_out[17]["raw_start"] - 0.10)
    s18_raw_end = min(raw_duration_s, sentences_out[17]["raw_end"] + 0.25)

    # Assemble 15s timeline starting with 0.25 s lead-in and ending with hold to ~15.0 s
    seg1_dur = round(s2_raw_end - s1_raw_start, 3)
    seg2_dur = round(s14_raw_end - s14_raw_start, 3)
    seg3_dur = round(s18_raw_end - s18_raw_start, 3)
    t_gap = 0.25
    cut15_total = round(max(15.0, 0.25 + seg1_dur + t_gap + seg2_dur + t_gap + seg3_dur + 1.0), 3)
    # Trim trailing hold slightly if needed to stay right around 15.0 s
    cut15_hold = round(cut15_total - (0.25 + seg1_dur + t_gap + seg2_dur + t_gap + seg3_dur), 3)

    cut15_segs = [
        {
            "id": "15-1",
            "label": "Hook 3D + Balance",
            "raw_start": round(s1_raw_start, 3),
            "raw_end": round(s2_raw_end, 3),
            "out_start": 0.0,
            "out_end": round(0.25 + seg1_dur + t_gap / 2, 3),
            "es": "Esta planta en Mérida no existe.\nSus datos, su mercado y su física, sí.",
            "en": "This plant in Mérida does not exist.\nIts data, market, and physics do.",
        },
        {
            "id": "15-2",
            "label": "Traza 2 clics (RESPALDO)",
            "raw_start": round(s14_raw_start, 3),
            "raw_end": round(s14_raw_end, 3),
            "out_start": round(0.25 + seg1_dur + t_gap / 2, 3),
            "out_end": round(0.25 + seg1_dur + t_gap + seg2_dur + t_gap / 2, 3),
            "es": "Dos clics llevan de cualquier cifra\nal código y a su fuente primaria.",
            "en": "Two clicks trace any figure\nto its code and primary source.",
        },
        {
            "id": "15-3",
            "label": "Cierre + aviso",
            "raw_start": round(s18_raw_start, 3),
            "raw_end": round(s18_raw_end, 3),
            "out_start": round(0.25 + seg1_dur + t_gap + seg2_dur + t_gap / 2, 3),
            "out_end": cut15_total,
            "es": "Vega del Guadiana:\nplanta ficticia, código abierto.",
            "en": "Vega del Guadiana:\nfictional plant, open source.",
        },
    ]

    cut15_cues = [
        {
            "id": 1,
            "start": 0.20,
            "end": round(0.25 + seg1_dur + 0.05, 3),
            "es": cut15_segs[0]["es"],
            "en": cut15_segs[0]["en"],
        },
        {
            "id": 2,
            "start": round(0.25 + seg1_dur + t_gap - 0.05, 3),
            "end": round(0.25 + seg1_dur + t_gap + seg2_dur + 0.08, 3),
            "es": cut15_segs[1]["es"],
            "en": cut15_segs[1]["en"],
        },
        {
            "id": 3,
            "start": round(0.25 + seg1_dur + t_gap + seg2_dur + t_gap - 0.05, 3),
            "end": round(cut15_total - 0.25, 3),
            "es": cut15_segs[2]["es"],
            "en": cut15_segs[2]["en"],
        },
    ]

    result = {
        "method": method,
        "source_audio": "media/campaign/vo_es.mp3",
        "raw_duration_s": raw_duration_s,
        "lead_in_s": LEAD_IN_S,
        "tail_hold_s": TAIL_HOLD_S,
        "total_duration_s": total_duration_s,
        "backing_duration_s": backing_s,
        "backing_pct": backing_pct,
        "backing_ok": backing_pct >= MIN_BACKING_FRAC * 100.0,
        "disclaimer_duration_s": round(
            next(sh["duration"] for sh in shots_out if sh["id"] == "P1")
            + next(sh["duration"] for sh in shots_out if sh["id"] == "P11"),
            3,
        ),
        "shots": shots_out,
        "sentences": sentences_out,
        "cues": cues_out,
        "figure_cues": figure_cues,
        "cut15": {
            "total_duration_s": cut15_total,
            "hold_s": cut15_hold,
            "gap_s": t_gap,
            "segments": cut15_segs,
            "cues": cut15_cues,
        },
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Write SRTs
    write_srt(DIST_DIR / "vega_lanzamiento_es.srt", cues_out, "es")
    write_srt(DIST_DIR / "vega_lanzamiento_en.srt", cues_out, "en")
    write_srt(DIST_DIR / "vega_15s_es.srt", cut15_cues, "es")
    write_srt(DIST_DIR / "vega_15s_en.srt", cut15_cues, "en")

    # Diagnostic waveform plot
    if args.plot:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        t_axis = np.arange(len(samples)) / 16000.0 + LEAD_IN_S
        step = 32
        fig, ax = plt.subplots(figsize=(16, 4.5), dpi=120)
        fig.patch.set_facecolor("#15191C")
        ax.set_facecolor("#1E2328")
        ax.plot(t_axis[::step], samples[::step], color="#BCC3CA", lw=0.5, alpha=0.85)
        for sh in shots_out:
            col = "#88C888" if sh["is_backing"] else "#889098"
            ax.axvline(sh["start"], color=col, ls="--", lw=1.0, alpha=0.9)
            ax.axvspan(sh["start"], sh["end"], color=col, alpha=0.06 if sh["is_backing"] else 0.0)
            ax.text((sh["start"] + sh["end"]) / 2, 0.88, sh["id"], color=col, ha="center", va="top", fontsize=9, fontweight="bold")
        for lbl, fc in figure_cues.items():
            ax.plot(fc["word_start_s"], 0.0, "o", color="#88C888", ms=5)
            ax.text(fc["word_start_s"], -0.82, lbl, color="#ECEEF0", ha="center", va="bottom", fontsize=6.5, rotation=35)
        ax.set_xlim(0, total_duration_s)
        ax.set_ylim(-1.0, 1.0)
        ax.set_title(f"VO Alignment ({method}) — total {total_duration_s:.2f}s | backing P5–P10: {backing_s:.2f}s ({backing_pct:.1f}%)", color="#ECEEF0", fontsize=11)
        ax.tick_params(colors="#BCC3CA")
        for spine in ax.spines.values():
            spine.set_color("#2A3036")
        plot_path = Path(args.plot)
        plot_path.parent.mkdir(parents=True, exist_ok=True)
        fig.tight_layout()
        fig.savefig(plot_path, facecolor=fig.get_facecolor())
        plt.close(fig)

    print(f"OK  method={method} | raw={raw_duration_s:.2f}s | total={total_duration_s:.2f}s | backing={backing_s:.2f}s ({backing_pct:.1f}%)")
    for sh in shots_out:
        tag = " [BACKING]" if sh["is_backing"] else ""
        print(f"    {sh['id']:3s}  {sh['start']:6.2f} -> {sh['end']:6.2f}  ({sh['duration']:5.2f}s){tag}")
    print(f"    15s cut: total={cut15_total:.2f}s (hold={cut15_hold:.2f}s)")
    print(f"    disclaimer={result['disclaimer_duration_s']:.2f}s")
    print(f"    wrote {OUT_JSON.relative_to(REPO_ROOT)} + 4 SRTs in dist/campaign/")
    if not result["backing_ok"]:
        print(f"WARN backing fraction {backing_pct:.1f}% < 50.0%!")


if __name__ == "__main__":
    main()
