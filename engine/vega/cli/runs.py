"""Simulations of the plant: days, live data and RMS events."""

from __future__ import annotations

import argparse
import sys
from datetime import UTC, date, datetime
from pathlib import Path

from vega.cli.common import Subcommands, add_registry_options
from vega.defaults import (
    DEFAULT_CACHE_DIR,
    DEFAULT_LAUNCH_DAY,
    DEFAULT_RUNS_DIR,
    DEFAULT_TOPOLOGY_PATH,
)

# ``run real-days`` and ``run backfill``: the cumulative history could not be read, so nothing was
# written.
EXIT_HISTORY_CORRUPT = 3


def _run_launch_day(args: argparse.Namespace) -> int:
    from vega.registry.check import load_registry
    from vega.sim import run_launch_day, write_launch_day_artifacts
    from vega.sim.hold_plans import write_hold_plans

    output = run_launch_day(
        launch_day=date.fromisoformat(args.date),
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
        topology_path=Path(args.topology),
    )
    pq_path, mf_path = write_launch_day_artifacts(output, out_dir=Path(args.out_dir))
    plans_path = write_hold_plans(
        Path(args.out_dir),
        output.date_iso,
        load_registry(Path(args.registry_dir), Path(args.adr_dir)),
    )
    kpis = output.manifest["kpis"]
    print(
        f"OK: {output.manifest['run_id']} ({output.manifest['steps']} steps) -> "
        f"{pq_path} ({pq_path.stat().st_size} bytes), {mf_path} and {plans_path}"
    )
    print(
        f"PV AC: {kpis['pv_ac_generated_mwh']:.1f} MWh | "
        f"BESS shifted: {kpis['bess_discharged_mwh']:.1f} MWh "
        f"(spread {kpis['bess_captured_spread_eur_per_mwh']:.2f} €/MWh) | "
        f"Revenue: {kpis['hybrid_revenue_eur']:.2f} € "
        f"(+{kpis['bess_added_revenue_eur']:.2f} € vs PV-only)"
    )
    return 0


def _run_real_days(args: argparse.Namespace) -> int:
    from vega.sim.history import HistoryCorruptError
    from vega.sim.live_publication import run_real_days

    try:
        report = run_real_days(
            out_dir=Path(args.out_dir),
            cache_dir=Path(args.cache_dir),
            history_dir=Path(args.history_dir) if args.history_dir else None,
            sync_supabase=bool(args.sync_supabase),
        )
    except HistoryCorruptError as exc:
        print(f"ABORTED, nothing written: {exc}", file=sys.stderr)
        return EXIT_HISTORY_CORRUPT
    published = 0
    for res in report.days:
        if res.output is None:
            print(f"SKIP {res.kind} {res.date_iso}: {res.error_type}: {res.error}")
            continue
        published += 1
        k = res.output.manifest["kpis"]
        print(
            f"OK {res.kind} {res.output.date_iso}: PV AC {k['pv_ac_generated_mwh']:.1f} MWh | "
            f"BESS discharged {k['bess_discharged_mwh']:.1f} MWh | "
            f"price {k['price_min_eur_per_mwh']:.2f}..{k['price_max_eur_per_mwh']:.2f} €/MWh"
        )
    for day in report.filled:
        print(f"FILLED {day}")
    for warning in report.warnings:
        print(f"WARNING: {warning}")
    print(report.sync)
    print(f"index: {Path(args.out_dir) / 'index.json'}")
    # Nothing to publish is a failure the workflow should surface; one missing day is not.
    return 0 if published > 0 else 1


def _run_backfill(args: argparse.Namespace) -> int:
    from vega.sim.backfill import backfill_days, find_gaps, refresh_archive
    from vega.sim.history import HistoryCorruptError
    from vega.sim.real_day import madrid_today, stamp_utc

    today = madrid_today()
    if args.start > args.end:
        args.usage_error("--from is after --to")
    if args.end >= today:
        args.usage_error(f"only closed days can be filled: --to must be before {today}")
    history_dir = Path(args.history_dir)
    try:
        gaps = find_gaps(history_dir, start=args.start, end=args.end)
        for gap in gaps:
            redone = (
                f" (closed with registry {gap.closed_registry_hash[:8]}: its figures will change)"
                if gap.closed_registry_hash
                else ""
            )
            print(f"{gap.day}: {', '.join(gap.missing)}{redone}")
        if not gaps:
            print("nothing to fill")
        if args.dry_run or not gaps:
            return 0
        now = datetime.now(UTC)
        outcome = backfill_days(
            days=[gap.day for gap in gaps],
            history_dir=history_dir,
            cache_dir=Path(args.cache_dir),
            now_utc=now,
        )
        warnings = refresh_archive(history_dir, today=today, updated_utc=stamp_utc(now))
    except HistoryCorruptError as exc:
        print(f"ABORTED: {exc}", file=sys.stderr)
        return EXIT_HISTORY_CORRUPT
    for day, reason in outcome.items():
        print(f"FILLED {day}" if reason is None else f"FAILED {day}: {reason}")
    for warning in warnings:
        print(f"WARNING: {warning}")
    return 1 if any(outcome.values()) else 0


def _run_event(args: argparse.Namespace) -> int:
    # Imported here so that the rest of the CLI never loads ANDES (GPL, ADR 0028).
    try:
        from vega.dynamics import run_gfm_vs_gfl_event, write_event_artifacts
    except ImportError as error:
        if error.name != "andes":
            raise
        print("RMS events need ANDES: uv sync --directory engine --extra dynamics", file=sys.stderr)
        return 1
    output = run_gfm_vs_gfl_event(
        grid=args.grid,
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
    )
    pq_path, mf_path = write_event_artifacts(output, out_dir=Path(args.out_dir))
    kpis = output.manifest["kpis"]
    checks = output.manifest["validation_checks"]
    print(
        f"OK: {output.event_id} ({output.manifest['steps']} steps, "
        f"ANDES {output.manifest['andes_version']}) -> "
        f"{pq_path} ({pq_path.stat().st_size} bytes), {mf_path}"
    )
    print(
        f"GFM ({output.manifest['gfm_model']}): nadir {kpis['f_nadir_gfm_hz']:.4f} Hz, "
        f"RoCoF {kpis['rocof_gfm_hz_per_s']:.4f} Hz/s, "
        f"BESS +{kpis['p_bess_gfm_delta_mw']:.2f} MW | "
        f"GFL ({output.manifest['gfl_model']}): nadir {kpis['f_nadir_gfl_hz']:.4f} Hz, "
        f"step-halving diff {checks['step_halving_nadir_diff_pct']:.5f} %"
    )
    return 0


def _dip(args: argparse.Namespace) -> int:
    # Imported here so that the rest of the CLI never loads ANDES (GPL, ADR 0028).
    try:
        from vega.dynamics.dip import run_dip, write_dip_artifacts, write_dip_post
    except ImportError as error:
        if error.name != "andes":
            raise
        print("RMS events need ANDES: uv sync --directory engine --extra dynamics", file=sys.stderr)
        return 1
    outputs = [run_dip(grid="normal"), run_dip(grid="weak")]
    for output in outputs:
        write_dip_artifacts(output, out_dir=Path(args.out_dir))
        k = output.manifest["kpis"]
        print(
            f"OK: {output.event_id} | SCR {output.manifest['scr_ratio']:g} | "
            f"I max {k['i_max_pu']} pu, Iq 90 % in {k['iq_response_time_ms']} ms, "
            f"V max after clearing {k['v_poi_max_after_clear_pu']} pu"
        )
    if args.post_dir:
        write_dip_post(outputs, out_dir=Path(args.post_dir))
    return 0


def register(sub: Subcommands) -> None:
    run_cmd = sub.add_parser("run", help="run plant simulations and export static artifacts")
    run_sub = run_cmd.add_subparsers(dest="run_command", required=True)
    launch = run_sub.add_parser(
        "launch-day", help="simulate launch day (2026-05-26) and write Parquet + manifest"
    )
    launch.add_argument("--date", default=DEFAULT_LAUNCH_DAY.isoformat(), help="date YYYY-MM-DD")
    launch.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    launch.add_argument("--topology", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML")
    add_registry_options(launch)
    launch.set_defaults(handler=_run_launch_day)

    real = run_sub.add_parser(
        "real-days",
        help="simulate yesterday, today and tomorrow with live data (ADR 0014, 0015, 0025)",
    )
    real.add_argument("--out-dir", required=True, help="output directory (not apps/web/public)")
    real.add_argument("--cache-dir", default=str(DEFAULT_CACHE_DIR), help="download cache")
    real.add_argument(
        "--history-dir",
        default=None,
        help="optional cumulative ledger directory (daily-ledger.json, forecasts, Parquets)",
    )
    real.add_argument(
        "--sync-supabase",
        action="store_true",
        help="upsert ledger rows to Supabase public.daily_ledger when SUPABASE_* env vars exist",
    )
    real.set_defaults(handler=_run_real_days)

    backfill = run_sub.add_parser(
        "backfill",
        help="simulate the days that the history lacks, with the data of their date (ADR 0044)",
    )
    backfill.add_argument(
        "--from", dest="start", required=True, type=date.fromisoformat, help="first day YYYY-MM-DD"
    )
    backfill.add_argument(
        "--to", dest="end", required=True, type=date.fromisoformat, help="last day, included"
    )
    backfill.add_argument(
        "--history-dir", required=True, help="cumulative history of live-runs, updated in place"
    )
    backfill.add_argument("--cache-dir", default=str(DEFAULT_CACHE_DIR), help="download cache")
    backfill.add_argument(
        "--dry-run", action="store_true", help="say what each day lacks and write nothing"
    )
    backfill.set_defaults(handler=_run_backfill, usage_error=backfill.error)

    event = run_sub.add_parser(
        "event",
        help="simulate RMS GFM vs GFL contingency in ANDES and write Parquet + manifest (ADR 0011)",
    )
    event.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    add_registry_options(event)
    event.add_argument(
        "--grid",
        choices=("normal", "weak"),
        default="normal",
        help="grid strength at the POI: grid.scr_normal_ratio or grid.scr_weak_ratio (ADR 0019)",
    )
    event.set_defaults(handler=_run_event)

    dip = sub.add_parser(
        "dip",
        help="simulate the RMS voltage dip at the POI and write Parquet + manifest (ADR 0030)",
    )
    dip.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    dip.add_argument("--post-dir", default=None, help="also write figure and post-data.json here")
    dip.set_defaults(handler=_dip)
