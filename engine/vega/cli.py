"""Command-line entry point: ``uv run --directory engine python -m vega ...``.

Subcommands are added task by task (``registry check``, ``run``, ``select-day``...).
"""

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from vega import __version__
from vega.grid import build_plant_network, run_power_flow
from vega.registry.check import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, load_registry
from vega.registry.generated import Kind
from vega.topology import DEFAULT_TOPOLOGY_PATH, load_topology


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
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = getattr(args, "handler", None)
    if handler is None:
        return 0
    result: int = handler(args)
    return result
