"""Commands about the declared plant: registry, sources, topology, equipment and layout."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from vega.artifacts import write_json
from vega.cli.common import (
    Subcommands,
    add_json_option,
    add_registry_options,
    load_valid_registry,
    report_check,
)
from vega.defaults import (
    DEFAULT_ADR_DIR,
    DEFAULT_BIBLIOGRAPHY_JSON_PATH,
    DEFAULT_BOE_PROJECTS_JSON_PATH,
    DEFAULT_BOE_PROJECTS_PATH,
    DEFAULT_EQUIPMENT_JSON_PATH,
    DEFAULT_EQUIPMENT_PATH,
    DEFAULT_LAYOUT_JSON_PATH,
    DEFAULT_REGISTRY_DIR,
    DEFAULT_REGISTRY_JSON_PATH,
    DEFAULT_TOPOLOGY_JSON_PATH,
    DEFAULT_TOPOLOGY_PATH,
    DEFAULT_TRACE_JSON_PATH,
)


def _registry_check(args: argparse.Namespace) -> int:
    from vega.registry.check import load_registry
    from vega.registry.generated import Kind

    reg = load_registry(Path(args.dir), Path(args.adr_dir))
    illustrative = reg.keys_of_kind(Kind.illustrative)
    verified = sum(p.verified for p in reg.parameters.values())
    if not args.json:
        for name, keys in reg.files.items():
            print(f"{name}: {len(keys)} parameters")
        if args.illustrative:
            print(f"\nIllustrative parameters ({len(illustrative)}):")
            for key in illustrative:
                print(f"  {key}")
        print()
    code = report_check(
        args,
        reg.issues,
        registry_hash=reg.registry_hash,
        parameters=len(reg.parameters),
        verified=verified,
        illustrative=illustrative,
    )
    if code == 0 and not args.json:
        print(
            f"OK: {len(reg.parameters)} parameters, {verified} verified, "
            f"{len(illustrative)} illustrative"
        )
        print(f"registry_hash: {reg.registry_hash}")
    return code


def _registry_export(args: argparse.Namespace) -> int:
    from vega.registry.export import registry_to_json

    reg = load_valid_registry(args)
    if reg is None:
        return 1
    doc = registry_to_json(reg)
    out = write_json(Path(args.out), doc, indent=1)
    print(f"OK: {len(doc['parameters'])} parameters -> {out}")
    print(f"registry_hash: {doc['registry_hash']}")
    return 0


def _bibliography_export(args: argparse.Namespace) -> int:
    from vega.bibliography.check import load_bibliography
    from vega.bibliography.export import bibliography_to_json
    from vega.registry.check import load_registry

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    bib = load_bibliography()
    if not reg.ok or not bib.ok:
        for issue in [*reg.issues, *bib.issues]:
            print(f"  {issue}", file=sys.stderr)
        return 1
    doc = bibliography_to_json(bib, reg)
    out = write_json(Path(args.out), doc, indent=1)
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
    out = write_json(Path(args.out), doc, indent=1)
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


def _topology_check(args: argparse.Namespace) -> int:
    from vega.grid import build_plant_network, run_power_flow
    from vega.registry.check import load_registry
    from vega.topology import load_topology

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    res = load_topology(Path(args.file), registry=reg)
    topo = res.topology
    if res.issues or topo is None:
        return report_check(args, res.issues or ["the topology could not be loaded"])

    pf = run_power_flow(build_plant_network(topo, reg, grid_strength="normal"))
    if not pf.converged:
        return report_check(args, ["No-load power flow did not converge."])

    counts = {
        "buses": len(topo.buses),
        "lines": len(topo.lines),
        "transformers": len(topo.transformers),
        "switches": len(topo.switches),
        "injections": len(topo.injections),
    }
    if not args.json:
        print(f"OK: {topo.plant_id} — " + ", ".join(f"{k}: {n}" for k, n in counts.items()))
        print(f"no-load POI: P = {pf.p_poi_mw:.4f} MW, V = {pf.v_poi_pu:.4f} pu")
        print(f"topology_hash: {res.topology_hash}")
    return report_check(args, [], topology_hash=res.topology_hash, **counts)


def _topology_export(args: argparse.Namespace) -> int:
    from vega.topology import load_topology, topology_to_json

    reg = load_valid_registry(args)
    if reg is None:
        return 1
    res = load_topology(Path(args.file), registry=reg)
    if res.issues or res.topology is None:
        for topo_issue in res.issues:
            print(f"  {topo_issue}", file=sys.stderr)
        return 1
    doc = topology_to_json(res.topology, reg, res.topology_hash)
    out = write_json(Path(args.out), doc, indent=1)
    print(f"OK: {len(doc['buses'])} buses, {len(doc['switches'])} switches -> {out}")
    print(f"topology_hash: {doc['topology_hash']}")
    return 0


def _assets_check(args: argparse.Namespace) -> int:
    from vega.assets import load_equipment
    from vega.registry.check import load_registry
    from vega.topology import load_topology

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    topo_res = load_topology(Path(args.topology), registry=reg)
    if topo_res.topology is None:
        return report_check(args, ["topology is invalid; run vega topology check"])
    res = load_equipment(reg, topo_res.topology, Path(args.file))
    if res.issues or res.catalogue is None:
        return report_check(args, res.issues or ["the equipment could not be loaded"])
    count = len(res.catalogue.equipment)
    if not args.json:
        print(f"OK: {res.catalogue.plant_id} — equipment: {count}")
        print(f"equipment_hash: {res.equipment_hash}")
    return report_check(args, [], equipment_hash=res.equipment_hash, equipment=count)


def _assets_export(args: argparse.Namespace) -> int:
    from vega.assets import load_equipment
    from vega.assets.export import equipment_to_json
    from vega.registry.check import load_registry
    from vega.topology import load_topology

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
    out = write_json(Path(args.out), doc, indent=1)
    print(f"OK: {len(doc['equipment'])} equipment -> {out}")
    print(f"equipment_hash: {doc['equipment_hash']}")
    return 0


def _layout_export(args: argparse.Namespace) -> int:
    from vega.layout import compute_field_layout, layout_to_json

    reg = load_valid_registry(args)
    if reg is None:
        return 1
    field = compute_field_layout(reg)
    doc = layout_to_json(field, reg)
    out = write_json(Path(args.out), doc, indent=1)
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


def register(sub: Subcommands) -> None:
    registry = sub.add_parser("registry", help="parameter registry (data/registry/)")
    registry_sub = registry.add_subparsers(dest="registry_command", required=True)
    check = registry_sub.add_parser("check", help="validate schema, units, kinds and sources")
    check.add_argument("--dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory")
    check.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")
    check.add_argument(
        "--illustrative", action="store_true", help="list parameters with kind illustrative"
    )
    add_json_option(check)
    check.set_defaults(handler=_registry_check)

    reg_export = registry_sub.add_parser(
        "export", help="write the registry as JSON (apps/web/public/registry/registry.json)"
    )
    reg_export.add_argument("--out", default=str(DEFAULT_REGISTRY_JSON_PATH), help="output JSON")
    add_registry_options(reg_export)
    reg_export.set_defaults(handler=_registry_export)

    bibliography = sub.add_parser("bibliography", help="works cited (data/bibliography/)")
    bibliography_sub = bibliography.add_subparsers(dest="bibliography_command", required=True)
    bib_export = bibliography_sub.add_parser(
        "export", help="write apps/web/public/bibliography/bibliography.json"
    )
    bib_export.add_argument(
        "--out",
        default=str(DEFAULT_BIBLIOGRAPHY_JSON_PATH),
        help="output JSON",
    )
    add_registry_options(bib_export)
    bib_export.set_defaults(handler=_bibliography_export)

    references = sub.add_parser("references", help="real projects from official notices (ADR 0036)")
    references_sub = references.add_subparsers(dest="references_command", required=True)
    ref_export = references_sub.add_parser(
        "export", help="write apps/web/public/references/boe_projects.json (verified rows only)"
    )
    ref_export.add_argument(
        "--data",
        default=str(DEFAULT_BOE_PROJECTS_PATH),
        help="BOE projects YAML",
    )
    ref_export.add_argument(
        "--out",
        default=str(DEFAULT_BOE_PROJECTS_JSON_PATH),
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
        default=str(DEFAULT_TRACE_JSON_PATH),
        help="output JSON",
    )
    trace_export.set_defaults(handler=_trace_export)

    topology = sub.add_parser("topology", help="electrical topology (data/topology/plant.yaml)")
    topology_sub = topology.add_subparsers(dest="topology_command", required=True)
    topo_check = topology_sub.add_parser(
        "check", help="validate topology schema, registry refs and no-load pandapower build"
    )
    topo_check.add_argument("--file", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML file")
    add_registry_options(topo_check)
    add_json_option(topo_check)
    topo_check.set_defaults(handler=_topology_check)
    topo_export = topology_sub.add_parser(
        "export", help="write apps/web/public/topology/topology.json for the control room SLD"
    )
    topo_export.add_argument("--file", default=str(DEFAULT_TOPOLOGY_PATH), help="topology YAML")
    topo_export.add_argument("--out", default=str(DEFAULT_TOPOLOGY_JSON_PATH), help="output JSON")
    add_registry_options(topo_export)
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
    add_registry_options(assets_check)
    add_json_option(assets_check)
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
    add_registry_options(assets_export)
    assets_export.set_defaults(handler=_assets_export)

    layout = sub.add_parser("layout", help="field layout in scene coordinates (ADR 0010)")
    layout_sub = layout.add_subparsers(dest="layout_command", required=True)
    layout_export = layout_sub.add_parser("export", help="write apps/web/public/layout/layout.json")
    layout_export.add_argument("--out", default=str(DEFAULT_LAYOUT_JSON_PATH), help="output JSON")
    add_registry_options(layout_export)
    layout_export.set_defaults(handler=_layout_export)

    dataset = sub.add_parser("dataset", help="citable dataset package for Zenodo (A7)")
    dataset_sub = dataset.add_subparsers(dest="dataset_command", required=True)
    ds_export = dataset_sub.add_parser(
        "export", help="copy the redistributable published files + datapackage.json + SHA256SUMS"
    )
    ds_export.add_argument("--out-dir", required=True, help="output directory (not committed)")
    ds_export.set_defaults(handler=_dataset_export)
