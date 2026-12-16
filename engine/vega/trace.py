"""Trace of the published figures to code, parameters and works (ADR 0033, phase 2.4).

``vega trace export`` writes ``apps/web/public/runs/trace.json``. For every published run it
records its registry hash; for every figure the story shows it records:

- the functions that compute it, as GitHub permalinks pinned to a commit (never ``main``);
- the registry prefixes whose parameters feed it;
- the bibliography ids of the models and data behind it.

Permalinks are only honest if the code at that commit is the code that ran: the export refuses
to write while any traced file differs from the commit (``git diff HEAD``).
"""

from __future__ import annotations

import inspect
import json
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from vega.bess.model import BessModel
from vega.data.omie import parse_marginalpdbc
from vega.dynamics.event import run_gfm_vs_gfl_event
from vega.grid.network import run_power_flow
from vega.market.arbitrage import optimize_arbitrage
from vega.ppc.controller import HybridPPC
from vega.pv.model import simulate_pv
from vega.registry.check import REPO_ROOT
from vega.sim.annual import annual_kpis, simulate_days
from vega.sim.launch_day import simulate_day

REPO_URL = "https://github.com/Alfonsomongee/central-fv-bess"
RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"
DEFAULT_TRACE_JSON_PATH = RUNS_DIR / "trace.json"

#: Published artifacts the web reads, by run id (manifest or summary file under RUNS_DIR).
PUBLISHED_RUNS: dict[str, str] = {
    "launch-day": "2026-05-26.manifest.json",
    "year": "year.json",
    "event-gfm-vs-gfl": "event-gfm-vs-gfl.manifest.json",
}

_DAY_DATA = ["omie-marginal", "open-meteo", "hersbach2020"]
_DISPATCH = ["scipy-1.16", "huangfu2018"]
_PV = ["pvlib-0.16.1", "perez1990", "mikofski2019", "faiman2008", "dobos2014", "huld2011"]
_GRID = ["pandapower-3.5.6", "thurner2018"]
_DYN = ["andes-2.0.0", "cui2021", "epri-gfm-memo"]


@dataclass(frozen=True)
class FigureTrace:
    run: str
    functions: tuple[Callable[..., Any], ...]
    prefixes: tuple[str, ...]
    cites: tuple[str, ...]


def _day_kpi() -> FigureTrace:
    return FigureTrace(
        "launch-day",
        (simulate_day, optimize_arbitrage),
        ("market.", "bess.", "pv."),
        (*_DAY_DATA, *_DISPATCH),
    )


def _year_kpi() -> FigureTrace:
    return FigureTrace(
        "year",
        (annual_kpis, simulate_days, optimize_arbitrage),
        ("market.", "bess.", "pv."),
        (*_DAY_DATA, *_DISPATCH),
    )


def _event_kpi() -> FigureTrace:
    return FigureTrace(
        "event-gfm-vs-gfl", (run_gfm_vs_gfl_event,), ("dynamics.", "gfm."), tuple(_DYN)
    )


#: Figure ids follow the web's value sources: ``kpi:``, ``signal:``, ``year:`` and ``event:``.
FIGURES: dict[str, FigureTrace] = {
    **{
        f"kpi:{k}": _day_kpi()
        for k in (
            "hybrid_revenue_eur",
            "pv_only_revenue_eur",
            "bess_discharged_mwh",
            "bess_avg_charge_price_eur_per_mwh",
            "bess_avg_discharge_price_eur_per_mwh",
            "curtailment_avoided_by_bess_mwh",
        )
    },
    "signal:p_poi_mw": FigureTrace(
        "launch-day",
        (simulate_day, HybridPPC.step, run_power_flow),
        ("poi.", "grid.", "pv.", "bess."),
        (*_GRID, *_PV, "open-meteo"),
    ),
    "signal:p_pv_ac_available_mw": FigureTrace(
        "launch-day", (simulate_pv,), ("pv.", "layout."), (*_PV, "open-meteo", "hersbach2020")
    ),
    "signal:p_bess_mw": FigureTrace(
        "launch-day",
        (optimize_arbitrage, BessModel.step),
        ("bess.", "market."),
        ("omie-marginal", *_DISPATCH),
    ),
    "signal:soc_pct": FigureTrace(
        "launch-day", (BessModel.step, optimize_arbitrage), ("bess.",), tuple(_DISPATCH)
    ),
    "signal:p_pv_curtailed_market_mw": FigureTrace(
        "launch-day", (optimize_arbitrage,), ("market.", "poi."), ("omie-marginal", *_DISPATCH)
    ),
    "signal:pv_only_p_pv_curtailed_mw": FigureTrace(
        "launch-day", (optimize_arbitrage,), ("market.", "poi."), ("omie-marginal", *_DISPATCH)
    ),
    "signal:price_es_eur_per_mwh": FigureTrace(
        "launch-day", (parse_marginalpdbc,), (), ("omie-marginal",)
    ),
    **{
        f"year:{k}": _year_kpi()
        for k in ("revenue_eur", "pv_only_revenue_eur", "bess_added_revenue_eur")
    },
    **{
        f"event:{k}": _event_kpi()
        for k in ("contingency_trip_mw", "f_nadir_gfl_hz", "f_nadir_gfm_hz", "p_bess_gfm_delta_mw")
    },
}


def _git(*args: str) -> str:
    out = subprocess.run(["git", *args], cwd=REPO_ROOT, check=True, capture_output=True, text=True)
    return out.stdout.strip()


def _location(func: Callable[..., Any]) -> tuple[str, int, int, str]:
    target = inspect.unwrap(func)
    path = Path(inspect.getsourcefile(target) or "").resolve()
    lines, start = inspect.getsourcelines(target)
    rel = path.relative_to(REPO_ROOT).as_posix()
    return rel, start, start + len(lines) - 1, target.__qualname__


def traced_files() -> set[str]:
    return {_location(f)[0] for fig in FIGURES.values() for f in fig.functions}


def trace_to_json(commit: str) -> dict[str, Any]:
    runs: dict[str, Any] = {}
    for run_id, name in PUBLISHED_RUNS.items():
        doc = json.loads((RUNS_DIR / name).read_text(encoding="utf-8"))
        manifest = doc.get("manifest", doc)
        runs[run_id] = {"artifact": f"runs/{name}", "registry_hash": manifest.get("registry_hash")}
    figures: dict[str, Any] = {}
    for fig_id, fig in FIGURES.items():
        code = []
        for func in fig.functions:
            rel, start, end, name = _location(func)
            code.append(
                {
                    "name": name,
                    "path": rel,
                    "url": f"{REPO_URL}/blob/{commit}/{rel}#L{start}-L{end}",
                }
            )
        figures[fig_id] = {
            "run": fig.run,
            "code": code,
            "parameter_prefixes": list(fig.prefixes),
            "cites": list(fig.cites),
        }
    return {"commit": commit, "repo": REPO_URL, "runs": runs, "figures": figures}


def export_trace(out: Path = DEFAULT_TRACE_JSON_PATH) -> Path:
    """Write trace.json pinned to HEAD; refuse if a traced file differs from HEAD."""
    commit = _git("rev-parse", "HEAD")
    dirty = [f for f in sorted(traced_files()) if _git("status", "--porcelain", "--", f)]
    if dirty:
        raise RuntimeError(
            "traced files differ from HEAD; commit them before exporting the trace: "
            + ", ".join(dirty)
        )
    doc = trace_to_json(commit)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return out
