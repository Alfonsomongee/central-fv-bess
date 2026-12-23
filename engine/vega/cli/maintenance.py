"""Commands that look at what is published and at this machine. None of them writes."""

from __future__ import annotations

import argparse
import sys
from dataclasses import asdict
from pathlib import Path

from vega.cli.common import Subcommands, add_json_option, print_json
from vega.defaults import DEFAULT_PUBLIC_DIR


def _verify(args: argparse.Namespace) -> int:
    from vega.verify import verify_live_runs, verify_published

    report = (
        verify_live_runs(Path(args.live_dir))
        if args.live_dir
        else verify_published(Path(args.public_dir))
    )
    if args.json:
        findings = {
            key: [{"path": f.path, "message": f.message} for f in found]
            for key, found in (("problems", report.problems), ("warnings", report.warnings))
        }
        print_json({"ok": report.ok, "checked": report.checked, **findings})
        return 0 if report.ok else 1
    for warning in report.warnings:
        print(f"WARNING: {warning}")
    if not report.ok:
        print(f"{len(report.problems)} problem(s):", file=sys.stderr)
        for problem in report.problems:
            print(f"  {problem}", file=sys.stderr)
        return 1
    print(f"OK: {len(report.checked)} files")
    return 0


def _doctor(args: argparse.Namespace) -> int:
    from vega.doctor import diagnose

    checks = diagnose()
    ok = all(check.status != "failed" for check in checks)
    if args.json:
        print_json({"ok": ok, "checks": [asdict(check) for check in checks]})
    else:
        width = max(len(check.name) for check in checks)
        for check in checks:
            print(f"{check.status:<8} {check.name:<{width}}  {check.detail}")
    return 0 if ok else 1


def register(sub: Subcommands) -> None:
    verify = sub.add_parser(
        "verify",
        help="check published files: contracts, hashes, Parquets and figures that must agree",
    )
    target = verify.add_mutually_exclusive_group()
    target.add_argument(
        "--public-dir", default=str(DEFAULT_PUBLIC_DIR), help="files that the web reads"
    )
    target.add_argument("--live-dir", help="check a copy of the live-runs branch instead")
    add_json_option(verify)
    verify.set_defaults(handler=_verify)

    doctor = sub.add_parser(
        "doctor", help="what this machine can run: Python, dependencies, solver, extras and keys"
    )
    add_json_option(doctor)
    doctor.set_defaults(handler=_doctor)
