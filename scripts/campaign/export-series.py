#!/usr/bin/env python3
"""Export clean, secret-free JSON snapshots from repository artifacts for campaign rendering.

Reads ONLY public repository files (no tokens, no emails, no personal paths):
- apps/web/public/runs/2026-05-26.parquet & .manifest.json
- apps/web/public/runs/year.json
- apps/web/public/runs/event-gfm-vs-gfl.parquet & .manifest.json
- apps/web/public/runs/trace.json
- apps/web/public/registry/registry.json
- apps/web/public/validation/pvgis.json
- data/validation/input_crosscheck.json
- data/market/omie_2026-05-26.csv
- data/weather/open_meteo_merida_2026-05-26.csv
- engine/vega/sim/launch_day.py
- engine/vega/market/arbitrage.py
- data/bibliography/references.yaml

Writes: docs/campaign/data/campaign_series.json
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_PATH = REPO_ROOT / "docs" / "campaign" / "data" / "campaign_series.json"


def read_lines_slice(path: Path, start_line: int, end_line: int) -> list[dict[str, object]]:
    lines = path.read_text(encoding="utf-8").splitlines()
    return [
        {"line": idx, "text": lines[idx - 1]}
        for idx in range(start_line, min(end_line, len(lines)) + 1)
    ]


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    # 1. Launch day 2026-05-26 (96 quarters)
    run_df = pd.read_parquet(REPO_ROOT / "apps/web/public/runs/2026-05-26.parquet")
    run_df = run_df.reset_index()
    cols = [
        "local_time",
        "price_es_eur_per_mwh",
        "p_pv_ac_available_mw",
        "p_pv_mw",
        "p_bess_mw",
        "soc_pct",
        "p_poi_mw",
        "ghi_w_per_m2",
    ]
    day_rows = []
    for _, r in run_df.iterrows():
        row: dict[str, object] = {}
        for c in cols:
            if c not in run_df.columns:
                continue
            v = r[c]
            if c == "local_time":
                row[c] = str(v)
            else:
                row[c] = round(float(v), 3)
        day_rows.append(row)

    day_manifest = json.loads(
        (REPO_ROOT / "apps/web/public/runs/2026-05-26.manifest.json").read_text(encoding="utf-8")
    )

    # 2. Full real year 2025-12-01..2026-11-30
    year_data = json.loads(
        (REPO_ROOT / "apps/web/public/runs/year.json").read_text(encoding="utf-8")
    )
    year_monthly = year_data.get("monthly", [])
    year_kpis = year_data.get("manifest", {}).get("kpis", year_data.get("kpis", {}))

    # 3. RMS dynamic event (GFM vs GFL)
    ev_df = pd.read_parquet(REPO_ROOT / "apps/web/public/runs/event-gfm-vs-gfl.parquet")
    ev_df = ev_df.reset_index()
    t_col = "t_s" if "t_s" in ev_df.columns else ev_df.columns[0]
    ev_window = ev_df[(ev_df[t_col] >= 0.0) & (ev_df[t_col] <= 12.0)].reset_index(drop=True)
    # Downsample to ~160 points preserving extrema near frequency nadir
    n_pts = min(160, len(ev_window))
    idx_uniform = np.linspace(0, len(ev_window) - 1, n_pts, dtype=int)
    idx_set = set(int(i) for i in idx_uniform)
    for col in ("f_gfm_hz", "f_gfl_hz"):
        if col in ev_window.columns:
            idx_set.add(int(ev_window[col].idxmin()))
    ev_rows = []
    for i in sorted(idx_set):
        r = ev_window.iloc[i]
        ev_rows.append(
            {
                "t_s": round(float(r[t_col]), 4),
                "f_gfm_hz": round(float(r["f_gfm_hz"]), 4) if "f_gfm_hz" in ev_window.columns else None,
                "f_gfl_hz": round(float(r["f_gfl_hz"]), 4) if "f_gfl_hz" in ev_window.columns else None,
                "p_bess_gfm_mw": round(float(r["p_bess_gfm_mw"]), 2) if "p_bess_gfm_mw" in ev_window.columns else None,
                "p_bess_gfl_mw": round(float(r["p_bess_gfl_mw"]), 2) if "p_bess_gfl_mw" in ev_window.columns else None,
            }
        )
    ev_manifest = json.loads(
        (REPO_ROOT / "apps/web/public/runs/event-gfm-vs-gfl.manifest.json").read_text(encoding="utf-8")
    )

    # 4. Trace map
    trace_raw = json.loads(
        (REPO_ROOT / "apps/web/public/runs/trace.json").read_text(encoding="utf-8")
    )
    trace_excerpt = {
        "commit": trace_raw["commit"],
        "commit_short": trace_raw["commit"][:7],
        "repo": trace_raw["repo"],
        "total_figures": len(trace_raw["figures"]),
        "hybrid_revenue_eur": trace_raw["figures"]["kpi:hybrid_revenue_eur"],
    }

    # 5. Registry summary + selected real entries
    reg_raw = json.loads(
        (REPO_ROOT / "apps/web/public/registry/registry.json").read_text(encoding="utf-8")
    )
    params = reg_raw["parameters"]
    counts_by_kind: dict[str, int] = {}
    verified_by_kind: dict[str, int] = {}
    for p in params.values():
        k = p["kind"]
        counts_by_kind[k] = counts_by_kind.get(k, 0) + 1
        if p.get("verified") is True:
            verified_by_kind[k] = verified_by_kind.get(k, 0) + 1

    featured_keys = [
        "poi.access_capacity_mw",
        "poi.voltage_kv",
        "poi.hybrid_limit_timer_s",
        "poi.reactive_q_over_p_min_ratio",
        "grid.nominal_frequency_hz",
        "bess.power_mw",
        "bess.energy_mwh",
        "market.bess_cycle_cost_eur_per_mwh",
        "references.san_servan_bess_energy_mwh",
        "bess.deg_lfp_p1_ratio",
    ]
    featured_params = []
    for key in featured_keys:
        if key not in params:
            continue
        p = params[key]
        featured_params.append(
            {
                "key": key,
                "value": p.get("value"),
                "unit": p.get("unit", ""),
                "kind": p.get("kind"),
                "verified": bool(p.get("verified", False)),
                "source": p.get("source", ""),
                "locator": p.get("locator", ""),
                "source_url": p.get("source_url", ""),
                "decided_in": p.get("decided_in", ""),
            }
        )

    # 6. Validation & crosscheck
    pvgis = json.loads(
        (REPO_ROOT / "apps/web/public/validation/pvgis.json").read_text(encoding="utf-8")
    )
    crosscheck = json.loads(
        (REPO_ROOT / "data/validation/input_crosscheck.json").read_text(encoding="utf-8")
    )

    # 7. Capture prices
    capture = json.loads(
        (REPO_ROOT / "apps/web/public/runs/capture_prices.json").read_text(encoding="utf-8")
    )

    # 8. Bibliography count
    bib_raw = yaml.safe_load(
        (REPO_ROOT / "data/bibliography/references.yaml").read_text(encoding="utf-8")
    )
    bib_entries = bib_raw.get("references", bib_raw) if isinstance(bib_raw, dict) else bib_raw
    bib_status: dict[str, int] = {}
    if isinstance(bib_entries, dict):
        items = list(bib_entries.values())
    else:
        items = list(bib_entries)
    for item in items:
        st = str(item.get("status", "ok")) if isinstance(item, dict) else "ok"
        bib_status[st] = bib_status.get(st, 0) + 1

    # 9. Raw literal file excerpts (zero secrets)
    omie_csv = REPO_ROOT / "data/market/omie_2026-05-26.csv"
    weather_csv = REPO_ROOT / "data/weather/open_meteo_merida_2026-05-26.csv"
    launch_py = REPO_ROOT / "engine/vega/sim/launch_day.py"
    arb_py = REPO_ROOT / "engine/vega/market/arbitrage.py"

    out = {
        "generated_from": "repository_public_artifacts",
        "launch_day": {
            "date": day_manifest["date"],
            "registry_hash": day_manifest["registry_hash"],
            "kpis": day_manifest["kpis"],
            "rows": day_rows,
        },
        "year": {
            "period_start": year_data.get("period_start") or year_data.get("manifest", {}).get("period_start", "2025-12-01"),
            "period_end": year_data.get("period_end") or year_data.get("manifest", {}).get("period_end", "2026-11-30"),
            "kpis": year_kpis,
            "monthly": year_monthly,
            "degradation_10y": year_data.get("degradation_10y", []),
        },
        "capture_prices": capture.get("annual", {}),
        "event_rms": {
            "kpis": ev_manifest["kpis"],
            "model": "ANDES 2.0.0 RMS (phasor, no EMT)",
            "rows": ev_rows,
        },
        "trace": trace_excerpt,
        "registry": {
            "total": len(params),
            "registry_hash": reg_raw.get("registry_hash", day_manifest["registry_hash"]),
            "counts_by_kind": counts_by_kind,
            "verified_by_kind": verified_by_kind,
            "featured": featured_params,
        },
        "bibliography": {
            "total": len(items),
            "by_status": bib_status,
        },
        "validation": {
            "pvgis": pvgis,
            "crosscheck": crosscheck,
            "ci_run_id": "50509891758",
            "ci_commit": "566c90a",
            "tests": {
                "total_passed": 834,
                "python_passed": 372,
                "python_xfailed": 2,
                "vitest_passed": 359,
                "playwright_ci_passed": 103,
                "literals_hits": 0,
                "literals_files": 179,
                "wcag_passed": 57,
                "wcag_total": 57,
                "cited_engine_files": 63,
            },
        },
        "excerpts": {
            "omie_csv": {
                "path": "data/market/omie_2026-05-26.csv",
                "header": read_lines_slice(omie_csv, 1, 1),
                "noon": read_lines_slice(omie_csv, 57, 58),
                "night": read_lines_slice(omie_csv, 89, 90),
            },
            "weather_csv": {
                "path": "data/weather/open_meteo_merida_2026-05-26.csv",
                "header": read_lines_slice(weather_csv, 1, 1),
                "noon": read_lines_slice(weather_csv, 15, 17),
            },
            "launch_day_py": {
                "path": "engine/vega/sim/launch_day.py",
                "lines": read_lines_slice(launch_py, 411, 419),
            },
            "arbitrage_py": {
                "path": "engine/vega/market/arbitrage.py",
                "lines": read_lines_slice(arb_py, 101, 108),
            },
        },
    }

    OUT_PATH.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK  {OUT_PATH.relative_to(REPO_ROOT)} ({OUT_PATH.stat().st_size / 1024:.1f} kB)")
    print(f"    day_rows={len(day_rows)}, ev_rows={len(ev_rows)}, reg_total={len(params)}, bib_total={len(items)}")
    print(f"    omie noon: {out['excerpts']['omie_csv']['noon']}")
    print(f"    omie night: {out['excerpts']['omie_csv']['night']}")
    print(f"    weather noon: {out['excerpts']['weather_csv']['noon']}")
    print(f"    launch_day L415: {[x for x in out['excerpts']['launch_day_py']['lines'] if x['line']==415]}")


if __name__ == "__main__":
    main()
