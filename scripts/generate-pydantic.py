"""Regenerate the pydantic models of engine/vega from packages/schema/*.schema.json.

Run via ``pnpm schema:gen`` or ``uv run --directory engine python ../scripts/generate-pydantic.py``.
"""

from __future__ import annotations

import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parents[1] / "engine"

SCHEMAS: tuple[tuple[str, str], ...] = (
    ("../packages/schema/registry.schema.json", "vega/registry/generated.py"),
    ("../packages/schema/bibliography.schema.json", "vega/bibliography/generated.py"),
    ("../packages/schema/topology.schema.json", "vega/topology/generated.py"),
    ("../packages/schema/equipment.schema.json", "vega/assets/generated.py"),
    ("../packages/schema/event-manifest.schema.json", "vega/contracts/generated/event_manifest.py"),
    ("../packages/schema/boe-projects.schema.json", "vega/references/generated.py"),
    ("../packages/schema/run-manifest.schema.json", "vega/contracts/generated/run_manifest.py"),
    ("../packages/schema/run-quarter.schema.json", "vega/contracts/generated/run_quarter.py"),
    ("../packages/schema/live-index.schema.json", "vega/contracts/generated/live_index.py"),
    ("../packages/schema/daily-ledger.schema.json", "vega/contracts/generated/daily_ledger.py"),
    (
        "../packages/schema/forecast-snapshot.schema.json",
        "vega/contracts/generated/forecast_snapshot.py",
    ),
    ("../packages/schema/forecast-skill.schema.json", "vega/contracts/generated/forecast_skill.py"),
    ("../packages/schema/history-index.schema.json", "vega/contracts/generated/history_index.py"),
    (
        "../packages/schema/month-manifests.schema.json",
        "vega/contracts/generated/month_manifests.py",
    ),
    ("../packages/schema/dip-manifest.schema.json", "vega/contracts/generated/dip_manifest.py"),
    (
        "../packages/schema/voltage-control.schema.json",
        "vega/contracts/generated/voltage_control.py",
    ),
    ("../packages/schema/year.schema.json", "vega/contracts/generated/year.py"),
    ("../packages/schema/year-raster.schema.json", "vega/contracts/generated/year_raster.py"),
    ("../packages/schema/hold-plans.schema.json", "vega/contracts/generated/hold_plans.py"),
    ("../packages/schema/day-context.schema.json", "vega/contracts/generated/day_context.py"),
)


def generate(schema_rel: str, output_rel: str) -> None:
    header = (
        f"# Generated from packages/schema/{Path(schema_rel).name} by datamodel-code-generator.\n"
        "# Do not edit: run pnpm schema:gen."
    )
    out_path = ENGINE_DIR / output_rel
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        sys.executable,
        "-m",
        "datamodel_code_generator",
        "--input",
        schema_rel,
        "--output",
        output_rel,
        "--custom-file-header",
        header,
    ]
    subprocess.run(cmd, cwd=ENGINE_DIR, check=True)
    # Normalise to LF so output matches .gitattributes across Windows and Linux.
    out_path.write_bytes(out_path.read_bytes().replace(b"\r\n", b"\n"))


def main() -> int:
    # Each schema is a separate process that spends its time importing the generator.
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda pair: generate(*pair), SCHEMAS))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
