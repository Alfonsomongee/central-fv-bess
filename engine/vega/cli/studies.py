"""Studies over a year or a range of dates, and the external validation benchmarks."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

from vega.artifacts import write_json
from vega.cli.common import Subcommands, add_registry_options, load_valid_registry
from vega.defaults import (
    DEFAULT_CACHE_DIR,
    DEFAULT_END_DATE,
    DEFAULT_ERNI_CSV,
    DEFAULT_ERNI_DIR,
    DEFAULT_INTERANNUAL_JSON_PATH,
    DEFAULT_MARKET_CSV,
    DEFAULT_RUNS_DIR,
    DEFAULT_START_DATE,
    DEFAULT_VALIDATION_JSON_PATH,
    DEFAULT_WEATHER_CSV,
)


def _validation_export(args: argparse.Namespace) -> int:
    from vega.pv.benchmark import benchmark_to_json, run_pvgis_benchmark

    reg = load_valid_registry(args)
    if reg is None:
        return 1
    doc = benchmark_to_json(run_pvgis_benchmark(reg), reg)
    out = write_json(Path(args.out), doc, indent=1)
    for row in doc["rows"]:
        print(
            f"{row['key']}: engine {row['engine']} vs PVGIS {row['pvgis']}"
            f" ({row['diff_pct']:+.2f} %)"
        )
    print(f"OK -> {out}")
    return 0


def _validation_interannual(args: argparse.Namespace) -> int:
    from vega.data.pvgis_multiyear import (
        ANNUAL_CSV,
        REQUESTS_JSON,
        build_interannual,
        load_annual_table,
        prepare_annual_table,
        reference_year_ghi,
        write_interannual,
    )

    reg = load_valid_registry(args)
    if reg is None:
        return 1
    if args.prepare:
        print(f"written {prepare_annual_table(reg)}")
    artifact = build_interannual(
        reg,
        years=load_annual_table(ANNUAL_CSV),
        requests_meta=json.loads(REQUESTS_JSON.read_text(encoding="utf-8")),
        reference=reference_year_ghi(Path(args.weather_csv)),
    )
    out = write_interannual(artifact, Path(args.out))
    s, r = artifact.stats, artifact.reference_year
    print(
        f"OK: {out} | yield P50 {s.yield_p50_kwh_per_kwp} P90 {s.yield_p90_kwh_per_kwp} kWh/kWp, "
        f"CV {s.yield_cv_pct} %, horizon {s.horizon_loss_pct} % | reference GHI "
        f"{r.ghi_kwh_per_m2} kWh/m2 above {r.pvgis_years_below}/{s.years_count} PVGIS years"
    )
    return 0


def _select_day(args: argparse.Namespace) -> int:
    from vega.data import format_candidates_table, run_day_selection

    res = run_day_selection(
        start_date=date.fromisoformat(args.start),
        end_date=date.fromisoformat(args.end),
        cache_dir=Path(args.cache_dir),
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
        refresh=bool(args.refresh),
    )
    print(format_candidates_table(res, top_n=int(args.top)))
    print(f"\nregistry_hash: {res.registry_hash}")
    return 0 if res.qualifying else 1


def _annual(args: argparse.Namespace) -> int:
    from vega.sim.annual import prepare_annual_inputs, run_annual, write_annual_artifact

    if args.prepare:
        w_csv, m_csv = prepare_annual_inputs(cache_dir=Path(args.cache_dir))
        print(f"OK: {w_csv} and {m_csv}")
    output = run_annual()
    path = write_annual_artifact(output, out_dir=Path(args.out_dir))
    k = output.manifest["kpis"]
    print(
        f"OK: {output.manifest['period_start_local']}..{output.manifest['period_end_local']} -> "
        f"{path} | PV {k['pv_ac_available_gwh']} GWh, BESS {k['bess_discharged_gwh']} GWh "
        f"({k['bess_equivalent_cycles']} cycles), +{k['bess_added_revenue_eur']} EUR vs PV-only, "
        f"{k['days_pv_cannot_recharge']} days PV cannot recharge"
    )
    return 0


def _raster(args: argparse.Namespace) -> int:
    from vega.sim.year_raster import build_year_raster, write_year_raster

    try:
        header, packed = build_year_raster(year_json=Path(args.year_json))
    except (OSError, ValueError) as error:
        print(f"Nothing written: {error}", file=sys.stderr)
        return 1
    binary, description = write_year_raster(header, packed, out_dir=Path(args.out_dir))
    signals, days, quarters = header["binary"]["shape"]
    print(
        f"OK: {signals} signals, {days} days of {quarters} quarters -> {binary} "
        f"({len(packed) / 1000:.1f} kB) and {description}"
    )
    return 0


def _erni(args: argparse.Namespace) -> int:
    from vega.sim.erni import run_erni, write_erni_artifact

    try:
        output = run_erni(erni_csv=Path(args.csv))
    except FileNotFoundError as error:
        print(f"ERNI series not found: {error.filename}", file=sys.stderr)
        return 1
    path = write_erni_artifact(output, out_dir=Path(args.out_dir))
    if args.post_dir:
        from vega.sim.erni_post import write_erni_post

        write_erni_post(output, out_dir=Path(args.post_dir))
    if output.manifest["data_label"]:
        print(output.manifest["data_label"])
    t = output.manifest["totals"]
    bound = (
        " (lower bound: unpublished months)" if output.manifest["totals_are_lower_bound"] else ""
    )
    print(
        f"OK: {path} | PV-only lost {t['pv_only_lost_mwh']} MWh, rescued {t['rescued_mwh']} MWh, "
        f"{t['rescued_eur']} EUR, {t['extra_cycles']:+} extra cycles{bound}"
    )
    return 0


def _volt(args: argparse.Namespace) -> int:
    from vega.grid.voltage_control import run_voltage_control, write_voltage_artifact
    from vega.grid.voltage_post import write_voltage_post

    payload = run_voltage_control()
    path = write_voltage_artifact(payload, out_dir=Path(args.out_dir))
    print(f"written {path}")
    if args.post_dir:
        print(f"written {write_voltage_post(payload, out_dir=Path(args.post_dir))}")
    for name, total in payload["totals"].items():
        print(f"{name}: net {total['net_eur']:.0f} EUR, {total['q_mvarh']:.0f} Mvarh")
    return 0


def _capture(args: argparse.Namespace) -> int:
    from vega.sim.capture import run_capture_analysis, write_capture_artifact

    artifact = run_capture_analysis(
        weather_csv=Path(args.weather_csv),
        market_csv=Path(args.market_csv),
        start=date.fromisoformat(args.start) if args.start else None,
        end=date.fromisoformat(args.end) if args.end else None,
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
    )
    out_path = write_capture_artifact(artifact, out_dir=Path(args.out_dir))
    a = artifact.annual
    print(
        f"OK: {out_path} ({artifact.manifest.period_start_local}.."
        f"{artifact.manifest.period_end_local})"
    )
    print(
        f"Baseload {a.baseload_eur_per_mwh:.2f} EUR/MWh | PV deliv "
        f"{a.pv_deliverable_captured_eur_per_mwh:.2f} | PV-only "
        f"{a.pv_only_exported_captured_eur_per_mwh:.2f} | Hybrid "
        f"{a.hybrid_net_captured_eur_per_mwh:.2f} EUR/MWh "
        f"(+{a.capture_gain_vs_pv_only_eur_per_mwh:.2f} EUR/MWh vs PV-only)"
    )
    return 0


def _sensitivity(args: argparse.Namespace) -> int:
    from vega.sim.sensitivity import (
        DEFAULT_CYCLE_COST_MULTIPLIERS,
        run_bess_sensitivity,
        write_sensitivity_artifact,
    )

    powers = [float(x) for x in args.powers.split(",") if x.strip()] if args.powers else None
    durations = [float(x) for x in args.durations.split(",") if x.strip()]
    artifact = run_bess_sensitivity(
        powers_mw=powers,
        durations_h=durations,
        with_degradation=not bool(args.no_degradation),
        cycle_cost_multipliers=() if args.no_cycle_cost_sweep else DEFAULT_CYCLE_COST_MULTIPLIERS,
        weather_csv=Path(args.weather_csv),
        market_csv=Path(args.market_csv),
        start=date.fromisoformat(args.start) if args.start else None,
        end=date.fromisoformat(args.end) if args.end else None,
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
    )
    out_path = write_sensitivity_artifact(artifact, out_dir=Path(args.out_dir))
    ref = [c for c in artifact.cells if c.is_reference]
    ref_msg = (
        (
            f"ref {ref[0].p_bess_mw:g} MW / {ref[0].e_nom_mwh:g} MWh = "
            f"+{ref[0].added_revenue_eur:.0f} EUR"
        )
        if ref
        else "no reference cell in grid"
    )
    print(f"OK: {out_path} ({len(artifact.cells)} cells | {ref_msg})")
    return 0


def register(sub: Subcommands) -> None:
    validation = sub.add_parser("validation", help="validation benchmarks (docs/VALIDATION.md)")
    validation_sub = validation.add_subparsers(dest="validation_command", required=True)
    val_export = validation_sub.add_parser(
        "export", help="write apps/web/public/validation/pvgis.json (annual PVGIS benchmark)"
    )
    val_export.add_argument("--out", default=str(DEFAULT_VALIDATION_JSON_PATH), help="output JSON")
    add_registry_options(val_export)
    val_export.set_defaults(handler=_validation_export)
    val_inter = validation_sub.add_parser(
        "interannual",
        help="write validation/pvgis_interannual.json (PVGIS 2005-2023 variability, B3)",
    )
    val_inter.add_argument(
        "--prepare",
        action="store_true",
        help="download PVGIS seriescalc and rewrite data/weather/pvgis/*annual.csv",
    )
    val_inter.add_argument(
        "--out",
        default=str(DEFAULT_INTERANNUAL_JSON_PATH),
        help="output JSON",
    )
    val_inter.add_argument(
        "--weather-csv",
        default=str(DEFAULT_WEATHER_CSV),
        help="reference-year weather CSV (Open-Meteo)",
    )
    add_registry_options(val_inter)
    val_inter.set_defaults(handler=_validation_interannual)

    select_day = sub.add_parser(
        "select-day", help="rank candidate launch days using OMIE and Open-Meteo data (T7)"
    )
    select_day.add_argument(
        "--start", default=DEFAULT_START_DATE.isoformat(), help="start date YYYY-MM-DD (inclusive)"
    )
    select_day.add_argument(
        "--end", default=DEFAULT_END_DATE.isoformat(), help="end date YYYY-MM-DD (inclusive)"
    )
    select_day.add_argument(
        "--cache-dir", default=str(DEFAULT_CACHE_DIR), help="gitignored local cache directory"
    )
    add_registry_options(select_day)
    select_day.add_argument("--top", type=int, default=5, help="number of top candidates to show")
    select_day.add_argument(
        "--refresh", action="store_true", help="re-download cached OMIE and Open-Meteo files"
    )
    select_day.set_defaults(handler=_select_day)

    annual = sub.add_parser(
        "annual",
        help="simulate the published real year at energy level and write runs/year.json (ADR 0020)",
    )
    annual.add_argument(
        "--prepare",
        action="store_true",
        help="download the year's weather and OMIE prices and rewrite the committed CSV files",
    )
    annual.add_argument("--cache-dir", default=str(DEFAULT_CACHE_DIR), help="download cache")
    annual.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    annual.set_defaults(handler=_annual)

    raster = sub.add_parser(
        "raster",
        help="write the published year by quarters of an hour, runs/year-raster.* (ADR 0047)",
    )
    raster.add_argument(
        "--year-json", default=str(DEFAULT_RUNS_DIR / "year.json"), help="published year"
    )
    raster.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    raster.set_defaults(handler=_raster)

    erni = sub.add_parser(
        "erni",
        help="ERNI curtailment scenario of the real year, year_erni.json (ADR 0029)",
    )
    erni.add_argument("--csv", default=str(DEFAULT_ERNI_CSV), help="monthly ERNI series")
    erni.add_argument("--out-dir", default=str(DEFAULT_ERNI_DIR), help="output directory")
    erni.add_argument("--post-dir", help="also write the figure and post-data.json here")
    erni.set_defaults(handler=_erni)

    volt = sub.add_parser(
        "volt", help="voltage control on the real year, runs/voltage_control.json (ADR 0031)"
    )
    volt.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    volt.add_argument("--post-dir", help="also write the figure and post-data.json here")
    volt.set_defaults(handler=_volt)

    capture = sub.add_parser(
        "capture",
        help="capture price and solar cannibalization prototype (ADR 0038)",
    )
    capture.add_argument("--weather-csv", default=str(DEFAULT_WEATHER_CSV), help="weather CSV")
    capture.add_argument("--market-csv", default=str(DEFAULT_MARKET_CSV), help="OMIE market CSV")
    capture.add_argument("--start", default=None, help="optional start date YYYY-MM-DD")
    capture.add_argument("--end", default=None, help="optional end date YYYY-MM-DD")
    capture.add_argument(
        "--out-dir",
        default=str(DEFAULT_RUNS_DIR),
        help="output runs directory (published next to year.json, ADR 0038)",
    )
    add_registry_options(capture)
    capture.set_defaults(handler=_capture)

    sensitivity = sub.add_parser(
        "sensitivity",
        help="BESS power x duration sensitivity matrix prototype (ADR 0039)",
    )
    sensitivity.add_argument(
        "--powers",
        default=None,
        help="comma-separated BESS power ratings in MW (default: 0.25,0.5,0.8,1.0 x POI)",
    )
    sensitivity.add_argument(
        "--durations",
        default="1,2,4,6",
        help="comma-separated nominal durations in hours (default: 1,2,4,6)",
    )
    sensitivity.add_argument(
        "--no-degradation",
        action="store_true",
        help="skip 10-year BLAST-Lite LFP degradation projection per cell",
    )
    sensitivity.add_argument(
        "--no-cycle-cost-sweep",
        action="store_true",
        help="skip the cycling-cost sweep of the reference battery (A6)",
    )
    sensitivity.add_argument("--weather-csv", default=str(DEFAULT_WEATHER_CSV), help="weather CSV")
    sensitivity.add_argument("--market-csv", default=str(DEFAULT_MARKET_CSV), help="OMIE CSV")
    sensitivity.add_argument("--start", default=None, help="optional start date YYYY-MM-DD")
    sensitivity.add_argument("--end", default=None, help="optional end date YYYY-MM-DD")
    sensitivity.add_argument(
        "--out-dir",
        default=str(DEFAULT_RUNS_DIR),
        help="output runs directory (published next to year.json, ADR 0039)",
    )
    add_registry_options(sensitivity)
    sensitivity.set_defaults(handler=_sensitivity)
