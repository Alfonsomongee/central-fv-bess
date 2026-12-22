"""Command-line entry point: ``uv run --directory engine python -m vega ...``.

Subcommands are added task by task (``registry check``, ``run``, ``select-day``...).
"""

import argparse
import json
import sys
from collections.abc import Sequence
from datetime import date
from pathlib import Path

from vega import __version__
from vega.assets import DEFAULT_EQUIPMENT_PATH, load_equipment
from vega.assets.export import DEFAULT_EQUIPMENT_JSON_PATH, equipment_to_json
from vega.data import (
    DEFAULT_END_DATE,
    DEFAULT_START_DATE,
    format_candidates_table,
    run_day_selection,
)
from vega.data.day_selection import DEFAULT_CACHE_DIR
from vega.grid import build_plant_network, run_power_flow
from vega.layout import DEFAULT_LAYOUT_JSON_PATH, compute_field_layout, layout_to_json
from vega.pv.benchmark import (
    DEFAULT_VALIDATION_JSON_PATH,
    benchmark_to_json,
    run_pvgis_benchmark,
)
from vega.registry.check import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, REPO_ROOT, load_registry
from vega.registry.export import DEFAULT_REGISTRY_JSON_PATH, registry_to_json
from vega.registry.generated import Kind
from vega.sim import (
    DEFAULT_LAUNCH_DAY,
    DEFAULT_RUNS_DIR,
    run_launch_day,
    write_launch_day_artifacts,
)
from vega.sim.erni import DEFAULT_ERNI_CSV
from vega.sim.history import HistoryCorruptError
from vega.sim.real_day import run_real_days
from vega.topology import (
    DEFAULT_TOPOLOGY_JSON_PATH,
    DEFAULT_TOPOLOGY_PATH,
    load_topology,
    topology_to_json,
)

# ``run real-days``: the cumulative history could not be read, so nothing was written.
EXIT_HISTORY_CORRUPT = 3


def _registry_check(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.dir), Path(args.adr_dir))
    for name, keys in reg.files.items():
        print(f"{name}: {len(keys)} parameters")
    if args.illustrative:
        illustrative = reg.keys_of_kind(Kind.illustrative)
        print(f"\nIllustrative parameters ({len(illustrative)}):")
        for key in illustrative:
            print(f"  {key}")
    if reg.issues:
        print(f"\n{len(reg.issues)} problem(s):", file=sys.stderr)
        for issue in reg.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    verified = sum(p.verified for p in reg.parameters.values())
    print(
        f"\nOK: {len(reg.parameters)} parameters, {verified} verified, "
        f"{len(reg.keys_of_kind(Kind.illustrative))} illustrative"
    )
    print(f"registry_hash: {reg.registry_hash}")
    return 0


def _registry_export(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if not reg.ok:
        for issue in reg.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = registry_to_json(reg)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"OK: {len(doc['parameters'])} parameters -> {out}")
    print(f"registry_hash: {doc['registry_hash']}")
    return 0


def _bibliography_export(args: argparse.Namespace) -> int:
    from vega.bibliography.check import load_bibliography
    from vega.bibliography.export import bibliography_to_json

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    bib = load_bibliography()
    if not reg.ok or not bib.ok:
        for issue in [*reg.issues, *bib.issues]:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = bibliography_to_json(bib, reg)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"OK: {len(doc['references'])} references -> {out}")
    return 0


def _references_export(args: argparse.Namespace) -> int:
    from vega.references.boe import export_boe_projects, load_boe_projects

    projects = load_boe_projects(Path(args.data))
    if not projects.ok:
        for issue in projects.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = export_boe_projects(projects)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"OK: {doc['verified']} of {doc['candidates']} BOE projects verified -> {out}")
    return 0


def _trace_export(args: argparse.Namespace) -> int:
    from vega.trace import export_trace

    try:
        out = export_trace(Path(args.out))
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(f"OK: trace -> {out}")
    return 0


def _assets_export(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    topo_res = load_topology(Path(args.topology), registry=reg)
    if not reg.ok or topo_res.topology is None:
        print("registry or topology is invalid; run vega registry check", file=sys.stderr)
        return 1
    res = load_equipment(reg, topo_res.topology, Path(args.file))
    if res.issues or res.catalogue is None:
        for issue in res.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = equipment_to_json(res.catalogue, res.equipment_hash, reg.registry_hash)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"OK: {len(doc['equipment'])} equipment -> {out}")
    print(f"equipment_hash: {doc['equipment_hash']}")
    return 0


def _layout_export(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if not reg.ok:
        for issue in reg.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    field = compute_field_layout(reg)
    doc = layout_to_json(field, reg)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    fence = field.fence
    print(
        f"OK: {len(field.pv_blocks)} PV blocks, {len(field.bess_blocks)} BESS blocks, "
        f"fence {fence.x_max_m - fence.x_min_m:.1f} x {fence.z_max_m - fence.z_min_m:.1f} m"
        f" -> {out}"
    )
    print(f"PV feeder routes (km): {doc['feeder_route_km']['pv']}")
    print(f"BESS feeder routes (km): {doc['feeder_route_km']['bess']}")
    print(f"layout_hash: {doc['layout_hash']}")
    return 0


def _dataset_export(args: argparse.Namespace) -> int:
    from vega.dataset import DATASET_FILES, export_dataset

    out = export_dataset(Path(args.out_dir))
    print(f"OK: {out} ({len(DATASET_FILES)} files, datapackage.json, SHA256SUMS)")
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

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if not reg.ok:
        for issue in reg.issues:
            print(f"  {issue}", file=sys.stderr)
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


def _validation_export(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if not reg.ok:
        for issue in reg.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = benchmark_to_json(run_pvgis_benchmark(reg), reg)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for row in doc["rows"]:
        print(
            f"{row['key']}: engine {row['engine']} vs PVGIS {row['pvgis']}"
            f" ({row['diff_pct']:+.2f} %)"
        )
    print(f"OK -> {out}")
    return 0


def _assets_check(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    topo_res = load_topology(Path(args.topology), registry=reg)
    if topo_res.topology is None:
        print("topology is invalid; run vega topology check", file=sys.stderr)
        return 1
    res = load_equipment(reg, topo_res.topology, Path(args.file))
    if res.issues or res.catalogue is None:
        print(f"{len(res.issues)} problem(s):", file=sys.stderr)
        for issue in res.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1
    print(f"OK: {res.catalogue.plant_id} — equipment: {len(res.catalogue.equipment)}")
    print(f"equipment_hash: {res.equipment_hash}")
    return 0


def _topology_check(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    res = load_topology(Path(args.file), registry=reg)
    if res.issues or res.topology is None:
        print(f"{len(res.issues)} problem(s):", file=sys.stderr)
        for issue in res.issues:
            print(f"  {issue}", file=sys.stderr)
        return 1

    topo = res.topology
    plant = build_plant_network(topo, reg, grid_strength="normal")
    pf = run_power_flow(plant)
    if not pf.converged:
        print("No-load power flow did not converge.", file=sys.stderr)
        return 1

    print(
        f"OK: {topo.plant_id} — buses: {len(topo.buses)}, lines: {len(topo.lines)}, "
        f"transformers: {len(topo.transformers)}, switches: {len(topo.switches)}, "
        f"injections: {len(topo.injections)}"
    )
    print(f"no-load POI: P = {pf.p_poi_mw:.4f} MW, V = {pf.v_poi_pu:.4f} pu")
    print(f"topology_hash: {res.topology_hash}")
    return 0


def _topology_export(args: argparse.Namespace) -> int:
    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if not reg.ok:
        for reg_issue in reg.issues:
            print(f"  {reg_issue}", file=sys.stderr)
        return 1
    res = load_topology(Path(args.file), registry=reg)
    if res.issues or res.topology is None:
        for topo_issue in res.issues:
            print(f"  {topo_issue}", file=sys.stderr)
        return 1
    doc = topology_to_json(res.topology, reg, res.topology_hash)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"OK: {len(doc['buses'])} buses, {len(doc['switches'])} switches -> {out}")
    print(f"topology_hash: {doc['topology_hash']}")
    return 0


def _select_day(args: argparse.Namespace) -> int:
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


def _run_launch_day(args: argparse.Namespace) -> int:
    output = run_launch_day(
        launch_day=date.fromisoformat(args.date),
        registry_dir=Path(args.registry_dir),
        adr_dir=Path(args.adr_dir),
        topology_path=Path(args.topology),
    )
    pq_path, mf_path = write_launch_day_artifacts(output, out_dir=Path(args.out_dir))
    kpis = output.manifest["kpis"]
    print(
        f"OK: {output.manifest['run_id']} ({output.manifest['steps']} steps) -> "
        f"{pq_path} ({pq_path.stat().st_size} bytes), {mf_path}"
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
    for warning in report.warnings:
        print(f"WARNING: {warning}")
    print(report.sync)
    print(f"index: {Path(args.out_dir) / 'index.json'}")
    # Nothing to publish is a failure the workflow should surface; one missing day is not.
    return 0 if published > 0 else 1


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


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="vega", description=__doc__)
    parser.add_argument("--version", action="version", version=f"vega {__version__}")
    sub = parser.add_subparsers(dest="command")

    registry = sub.add_parser("registry", help="parameter registry (data/registry/)")
    registry_sub = registry.add_subparsers(dest="registry_command", required=True)
    check = registry_sub.add_parser("check", help="validate schema, units, kinds and sources")
    check.add_argument("--dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory")
    check.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    check.add_argument(
        "--illustrative", action="store_true", help="list parameters with kind illustrative"
    )
    check.set_defaults(handler=_registry_check)

    reg_export = registry_sub.add_parser(
        "export", help="write the registry as JSON (apps/web/public/registry/registry.json)"
    )
    reg_export.add_argument("--out", default=str(DEFAULT_REGISTRY_JSON_PATH), help="output JSON")
    reg_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    reg_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    reg_export.set_defaults(handler=_registry_export)

    bibliography = sub.add_parser("bibliography", help="works cited (data/bibliography/)")
    bibliography_sub = bibliography.add_subparsers(dest="bibliography_command", required=True)
    bib_export = bibliography_sub.add_parser(
        "export", help="write apps/web/public/bibliography/bibliography.json"
    )
    bib_export.add_argument(
        "--out",
        default=str(REPO_ROOT / "apps" / "web" / "public" / "bibliography" / "bibliography.json"),
        help="output JSON",
    )
    bib_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    bib_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    bib_export.set_defaults(handler=_bibliography_export)

    references = sub.add_parser("references", help="real projects from official notices (ADR 0036)")
    references_sub = references.add_subparsers(dest="references_command", required=True)
    ref_export = references_sub.add_parser(
        "export", help="write apps/web/public/references/boe_projects.json (verified rows only)"
    )
    ref_export.add_argument(
        "--data",
        default=str(REPO_ROOT / "data" / "references" / "boe_projects.yaml"),
        help="BOE projects YAML",
    )
    ref_export.add_argument(
        "--out",
        default=str(REPO_ROOT / "apps" / "web" / "public" / "references" / "boe_projects.json"),
        help="output JSON",
    )
    ref_export.set_defaults(handler=_references_export)

    trace = sub.add_parser("trace", help="trace of published figures to code and sources")
    trace_sub = trace.add_subparsers(dest="trace_command", required=True)
    trace_export = trace_sub.add_parser(
        "export", help="write apps/web/public/runs/trace.json pinned to HEAD"
    )
    trace_export.add_argument(
        "--out",
        default=str(REPO_ROOT / "apps" / "web" / "public" / "runs" / "trace.json"),
        help="output JSON",
    )
    trace_export.set_defaults(handler=_trace_export)

    topology = sub.add_parser("topology", help="electrical topology (data/topology/plant.yaml)")
    topology_sub = topology.add_subparsers(dest="topology_command", required=True)
    topo_check = topology_sub.add_parser(
        "check", help="validate topology schema, registry refs and no-load pandapower build"
    )
    topo_check.add_argument("--file", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML file")
    topo_check.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    topo_check.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    topo_check.set_defaults(handler=_topology_check)
    topo_export = topology_sub.add_parser(
        "export", help="write apps/web/public/topology/topology.json for the control room SLD"
    )
    topo_export.add_argument("--file", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML")
    topo_export.add_argument("--out", default=str(DEFAULT_TOPOLOGY_JSON_PATH), help="output JSON")
    topo_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    topo_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    topo_export.set_defaults(handler=_topology_export)

    assets = sub.add_parser("assets", help="selectable equipment (data/assets/equipment.yaml)")
    assets_sub = assets.add_subparsers(dest="assets_command", required=True)
    assets_check = assets_sub.add_parser(
        "check", help="validate equipment schema, registry and topology refs"
    )
    assets_check.add_argument("--file", default=str(DEFAULT_EQUIPMENT_PATH), help="equipment YAML")
    assets_check.add_argument(
        "--topology", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML file"
    )
    assets_check.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    assets_check.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    assets_check.set_defaults(handler=_assets_check)
    assets_export = assets_sub.add_parser(
        "export", help="write apps/web/public/equipment/equipment.json for the equipment sheet"
    )
    assets_export.add_argument("--file", default=str(DEFAULT_EQUIPMENT_PATH), help="equipment YAML")
    assets_export.add_argument(
        "--out", default=str(DEFAULT_EQUIPMENT_JSON_PATH), help="output JSON"
    )
    assets_export.add_argument(
        "--topology", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML file"
    )
    assets_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    assets_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    assets_export.set_defaults(handler=_assets_export)

    layout = sub.add_parser("layout", help="field layout in scene coordinates (ADR 0010)")
    layout_sub = layout.add_subparsers(dest="layout_command", required=True)
    layout_export = layout_sub.add_parser("export", help="write apps/web/public/layout/layout.json")
    layout_export.add_argument("--out", default=str(DEFAULT_LAYOUT_JSON_PATH), help="output JSON")
    layout_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    layout_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    layout_export.set_defaults(handler=_layout_export)

    validation = sub.add_parser("validation", help="validation benchmarks (docs/VALIDATION.md)")
    validation_sub = validation.add_subparsers(dest="validation_command", required=True)
    val_export = validation_sub.add_parser(
        "export", help="write apps/web/public/validation/pvgis.json (annual PVGIS benchmark)"
    )
    val_export.add_argument("--out", default=str(DEFAULT_VALIDATION_JSON_PATH), help="output JSON")
    val_export.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    val_export.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    val_export.set_defaults(handler=_validation_export)
    from vega.sim.annual import DEFAULT_WEATHER_CSV as YEAR_WEATHER_CSV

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
        default=str(
            REPO_ROOT / "apps" / "web" / "public" / "validation" / "pvgis_interannual.json"
        ),
        help="output JSON",
    )
    val_inter.add_argument(
        "--weather-csv",
        default=str(YEAR_WEATHER_CSV),
        help="reference-year weather CSV (Open-Meteo)",
    )
    val_inter.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    val_inter.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    val_inter.set_defaults(handler=_validation_interannual)

    dataset = sub.add_parser("dataset", help="citable dataset package for Zenodo (A7)")
    dataset_sub = dataset.add_subparsers(dest="dataset_command", required=True)
    ds_export = dataset_sub.add_parser(
        "export", help="copy the redistributable published files + datapackage.json + SHA256SUMS"
    )
    ds_export.add_argument("--out-dir", required=True, help="output directory (not committed)")
    ds_export.set_defaults(handler=_dataset_export)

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
    select_day.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    select_day.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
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

    erni = sub.add_parser(
        "erni",
        help="ERNI curtailment scenario of the real year and write runs/year_erni.json (ADR 0029)",
    )
    erni.add_argument("--csv", default=str(DEFAULT_ERNI_CSV), help="monthly ERNI series")
    erni.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    erni.add_argument("--post-dir", help="also write the figure and post-data.json here")
    erni.set_defaults(handler=_erni)

    volt = sub.add_parser(
        "volt", help="voltage control on the real year, runs/voltage_control.json (ADR 0031)"
    )
    volt.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    volt.add_argument("--post-dir", help="also write the figure and post-data.json here")
    volt.set_defaults(handler=_volt)

    from vega.sim.annual import DEFAULT_MARKET_CSV, DEFAULT_WEATHER_CSV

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
    capture.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    capture.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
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
    sensitivity.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    sensitivity.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    sensitivity.set_defaults(handler=_sensitivity)

    run_cmd = sub.add_parser("run", help="run plant simulations and export static artifacts")
    run_sub = run_cmd.add_subparsers(dest="run_command", required=True)
    launch = run_sub.add_parser(
        "launch-day", help="simulate launch day (2026-05-26) and write Parquet + manifest"
    )
    launch.add_argument("--date", default=DEFAULT_LAUNCH_DAY.isoformat(), help="date YYYY-MM-DD")
    launch.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    launch.add_argument("--topology", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML")
    launch.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    launch.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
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

    event = run_sub.add_parser(
        "event",
        help="simulate RMS GFM vs GFL contingency in ANDES and write Parquet + manifest (ADR 0011)",
    )
    event.add_argument("--out-dir", default=str(DEFAULT_RUNS_DIR), help="output runs directory")
    event.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    event.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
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
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = getattr(args, "handler", None)
    if handler is None:
        return 0
    result: int = handler(args)
    return result
