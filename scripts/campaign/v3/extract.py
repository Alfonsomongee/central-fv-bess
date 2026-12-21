#!/usr/bin/env python3
"""Campaign v3 — copies the published Parquet series the PDF and post images chart into one JSON.

Reads only artifacts served by the site (apps/web/public/runs); writes dist/campaign/v3/series.json.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

REPO = Path(__file__).resolve().parents[3]
RUNS = REPO / "apps" / "web" / "public" / "runs"


def main() -> None:
    day = pd.read_parquet(RUNS / "2026-05-26.parquet")
    cols = ["local_time", "price_es_eur_per_mwh", "p_pv_ac_available_mw", "p_pv_mw", "p_bess_mw", "soc_pct",
            "p_poi_mw", "pv_only_p_poi_mw", "pv_only_p_pv_curtailed_mw", "p_pv_curtailed_market_mw"]
    out: dict[str, object] = {
        "day": {c: (day[c].tolist() if c == "local_time" else day[c].round(3).tolist()) for c in cols}
    }
    for name in ("event-gfm-vs-gfl", "event-weak-grid"):
        ev = pd.read_parquet(RUNS / f"{name}.parquet").iloc[::2]
        out[name] = {c: ev[c].round(4).tolist() for c in ev.columns}
    dest = REPO / "dist" / "campaign" / "v3" / "series.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out), encoding="utf-8")
    print("ok", dest)


if __name__ == "__main__":
    main()
