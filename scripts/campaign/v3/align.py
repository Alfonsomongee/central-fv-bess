#!/usr/bin/env python3
"""Align the v3 Spanish voiceover to its script, sentence by sentence and word by word.

Deterministic, no model weights: ffmpeg decodes the audio, a 10 ms RMS envelope gives the
pauses, dynamic programming assigns each sentence boundary to one pause (cost: deviation from a
syllable-proportional duration, minus a bonus for long pauses at paragraph ends), and words are
placed inside each sentence on a "voiced time" axis weighted by syllables, so commas and internal
pauses do not drift the words that follow.

Usage:
    python scripts/campaign/v3/align.py [--audio media/campaign/v3/vo_es.mp3] [--plot out.png]

Writes `docs/campaign/data/vo_v3_alignment.json`.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[3]
SCRIPT_MD = REPO / "docs" / "campaign" / "v3" / "LOCUCION.md"
OUT = REPO / "docs" / "campaign" / "data" / "vo_v3_alignment.json"
SR = 16000
HOP = 0.01  # s


def read_script() -> list[list[str]]:
    """Paragraphs -> sentences, read from the ```text block of LOCUCION.md."""
    md = SCRIPT_MD.read_text(encoding="utf-8")
    block = md.split("```text", 1)[1].split("```", 1)[0]
    paras = [p.strip() for p in block.strip().split("\n\n") if p.strip()]
    out = []
    for p in paras:
        sents = [s.strip() for s in re.split(r"(?<=[.])\s+", p) if s.strip()]
        out.append(sents)
    return out


VOWELS = "aeiouáéíóúü"


def syllables(word: str) -> int:
    w = re.sub(r"[^a-záéíóúüñ]", "", word.lower())
    if not w:
        return 0
    # vowel groups, splitting strong-strong hiatus (a, e, o, accented)
    groups = 0
    prev_vowel = ""
    for ch in w:
        if ch in VOWELS:
            strong = ch in "aeoáéíóú"
            if not prev_vowel:
                groups += 1
            elif strong and prev_vowel in "aeoáéíóú":
                groups += 1
            prev_vowel = ch
        else:
            prev_vowel = ""
    return max(groups, 1)


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def envelope_db(x: np.ndarray) -> np.ndarray:
    n = int(SR * HOP)
    frames = len(x) // n
    seg = x[: frames * n].reshape(frames, n)
    rms = np.sqrt(np.mean(seg**2, axis=1) + 1e-12)
    return 20 * np.log10(rms)


def find_pauses(db: np.ndarray, thr: float, min_s: float) -> list[tuple[float, float]]:
    silent = db < thr
    pauses = []
    i = 0
    while i < len(silent):
        if silent[i]:
            j = i
            while j < len(silent) and silent[j]:
                j += 1
            if (j - i) * HOP >= min_s:
                pauses.append((i * HOP, j * HOP))
            i = j
        else:
            i += 1
    return pauses


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", default=str(REPO / "media" / "campaign" / "v3" / "vo_es.mp3"))
    ap.add_argument("--plot", default=None)
    args = ap.parse_args()

    paras = read_script()
    sents = [(pi, s) for pi, p in enumerate(paras) for s in p]
    syl = [sum(syllables(w) for w in s.split()) for _, s in sents]
    para_end = [i + 1 < len(sents) and sents[i + 1][0] != sents[i][0] for i in range(len(sents))]

    x = decode(Path(args.audio))
    db = envelope_db(x)
    total = len(db) * HOP
    peak = np.percentile(db, 95)
    thr = peak - 30.0
    voiced = db >= thr
    first = int(np.argmax(voiced)) * HOP
    last = (len(voiced) - int(np.argmax(voiced[::-1]))) * HOP
    pauses = [p for p in find_pauses(db, thr, 0.12) if p[0] > first and p[1] < last]

    # DP: boundary k (between sentence k and k+1) sits in one pause; pauses strictly increasing.
    cand = pauses
    n_b = len(sents) - 1
    m = len(cand)
    voiced_cum = np.concatenate([[0], np.cumsum(voiced)]) * HOP

    def vt(a: float, b: float) -> float:
        return float(voiced_cum[int(round(b / HOP))] - voiced_cum[int(round(a / HOP))])

    rate = vt(first, last) / sum(syl)  # voiced seconds per syllable
    for _ in range(3):
        INF = 1e18
        cost = np.full((n_b + 1, m + 1), INF)
        back = np.zeros((n_b + 1, m + 1), dtype=int)

        def sent_cost(k: int, a: float, b: float) -> float:
            exp = rate * syl[k]
            d = vt(a, b)
            return (d - exp) ** 2 / max(exp, 0.3)

        def pause_bonus(k: int, p: tuple[float, float]) -> float:
            dur = p[1] - p[0]
            return -(2.5 if para_end[k] else 1.0) * dur

        # boundary 0 at pause j
        for j in range(m):
            cost[0][j] = sent_cost(0, first, cand[j][0]) + pause_bonus(0, cand[j])
        for k in range(1, n_b):
            for j in range(k, m):
                best = INF
                bi = -1
                for i in range(k - 1, j):
                    if cost[k - 1][i] >= INF:
                        continue
                    c = cost[k - 1][i] + sent_cost(k, cand[i][1], cand[j][0])
                    if c < best:
                        best, bi = c, i
                if bi >= 0:
                    cost[k][j] = best + pause_bonus(k, cand[j])
                    back[k][j] = bi
        # last sentence
        best = INF
        bj = -1
        for j in range(n_b - 1, m):
            if cost[n_b - 1][j] >= INF:
                continue
            c = cost[n_b - 1][j] + sent_cost(n_b, cand[j][1], last)
            if c < best:
                best, bj = c, j
        idx = [0] * n_b
        idx[n_b - 1] = bj
        for k in range(n_b - 1, 0, -1):
            idx[k - 1] = back[k][idx[k]]
        bounds = [cand[j] for j in idx]
        starts = [first] + [b[1] for b in bounds]
        ends = [b[0] for b in bounds] + [last]
        rate = sum(vt(a, b) for a, b in zip(starts, ends)) / sum(syl)

    out_sents = []
    out_words = []
    for k, ((pi, text), a, b) in enumerate(zip(sents, starts, ends)):
        words = text.split()
        ws = [max(syllables(w), 1) for w in words]
        total_v = vt(a, b)
        cum = np.cumsum([0] + ws) / sum(ws) * total_v
        # inverse map voiced-time -> clock time inside [a, b]
        i0, i1 = int(round(a / HOP)), int(round(b / HOP))
        vc = voiced_cum[i0 : i1 + 1] - voiced_cum[i0]
        times = np.arange(i0, i1 + 1) * HOP

        def inv(v: float) -> float:
            return float(np.interp(v, vc, times))

        wl = []
        for wi, w in enumerate(words):
            ws_t, we_t = inv(cum[wi] + 1e-3), inv(cum[wi + 1])
            wl.append({"w": w, "start": round(ws_t, 3), "end": round(we_t, 3)})
        out_words.extend({**d, "sentence": k} for d in wl)
        out_sents.append(
            {"id": k, "para": pi, "text": text, "start": round(a, 3), "end": round(b, 3), "syllables": syl[k]}
        )

    result = {
        "audio": Path(args.audio).relative_to(REPO).as_posix(),
        "duration_s": round(total, 3),
        "speech_start_s": round(first, 3),
        "speech_end_s": round(last, 3),
        "threshold_db": round(float(thr), 1),
        "voiced_s_per_syllable": round(rate, 4),
        "method": "rms-envelope pauses + DP sentence boundaries + syllable-weighted voiced-time words",
        "sentences": out_sents,
        "words": out_words,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    for s in out_sents:
        gap_after = ""
        print(f"{s['id']:2d} p{s['para']:2d} {s['start']:7.2f}-{s['end']:7.2f} {s['text'][:70]}{gap_after}")

    if args.plot:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        fig, axes = plt.subplots(6, 1, figsize=(18, 14))
        t = np.arange(len(db)) * HOP
        span = total / 6
        for r, ax in enumerate(axes):
            lo, hi = r * span, (r + 1) * span
            mk = (t >= lo) & (t < hi)
            ax.plot(t[mk], db[mk], lw=0.5, color="0.3")
            ax.axhline(thr, color="0.7", lw=0.5)
            for s in out_sents:
                if lo <= s["start"] < hi:
                    ax.axvline(s["start"], color="g", lw=1)
                    ax.text(s["start"], peak + 2, str(s["id"]), fontsize=8)
                if lo <= s["end"] < hi:
                    ax.axvline(s["end"], color="r", lw=0.8)
            ax.set_xlim(lo, hi)
        fig.tight_layout()
        fig.savefig(args.plot, dpi=80)


if __name__ == "__main__":
    main()
