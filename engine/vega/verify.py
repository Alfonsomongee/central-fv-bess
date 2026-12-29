"""Check published files without writing: contracts, hashes, Parquets and figures that must agree.

``verify_published`` looks at ``apps/web/public`` and ``verify_live_runs`` at a copy of the
``live-runs`` branch. A problem is something a reader would get wrong: an absent file, one made
with other parameters, or two files that say different things. Another engine version is only a
warning: a release does not change the figures by itself.
"""

from __future__ import annotations

import csv
import json
from collections import Counter
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd
from pydantic import BaseModel, ValidationError

from vega import __version__
from vega.artifacts import sha256_file
from vega.contracts import (
    DailyLedger,
    DayContext,
    DipManifest,
    EventManifest,
    ForecastSkill,
    ForecastSnapshot,
    HistoryIndex,
    HoldPlans,
    LiveIndex,
    MonthManifests,
    RunManifest,
    RunQuarter,
    VoltageControl,
    YearRaster,
    YearRun,
    parse,
)
from vega.defaults import (
    DEFAULT_ADR_DIR,
    DEFAULT_DIP_PARAMETERS_DIR,
    DEFAULT_LAUNCH_DAY,
    DEFAULT_PUBLIC_DIR,
    DEFAULT_REGISTRY_DIR,
    DEFAULT_VOLTAGE_PARAMETERS_DIR,
)
from vega.registry.check import Registry, load_registry
from vega.sim.capture import CapturePricesArtifact
from vega.sim.history import (
    CONTEXT_DIR,
    FORECASTS_DIR,
    INDEX_JSON,
    MONTHS_DIR,
    iter_history_days,
    iter_history_manifests,
)
from vega.sim.hold_plans import hold_plans_path, hold_problems
from vega.sim.ledger import LEDGER_CSV, LEDGER_JSON
from vega.sim.sensitivity import SensitivityArtifact
from vega.sim.year_raster import RASTER_BIN, RASTER_JSON, raster_problems, table_sha256

Doc = dict[str, Any]

# Two files that sum or round the same quarters differently (VALIDATION §2.7).
_TOL_EUR = 0.05  # literal-ok: VALIDATION §2.7 tolerance
_MAX_CONTRACT_ERRORS = 3


@dataclass(frozen=True)
class Finding:
    path: str
    message: str

    def __str__(self) -> str:
        return f"{self.path}: {self.message}"


@dataclass
class Report:
    checked: list[str] = field(default_factory=list)
    problems: list[Finding] = field(default_factory=list)
    warnings: list[Finding] = field(default_factory=list)
    other_engines: Counter[str] = field(default_factory=Counter)

    @property
    def ok(self) -> bool:
        return not self.problems

    def problem(self, path: str, message: str) -> None:
        self.problems.append(Finding(path, message))

    def warn(self, path: str, message: str) -> None:
        self.warnings.append(Finding(path, message))

    def finished(self) -> Report:
        """Say once, and not file by file, that there are results of another engine version."""
        for version, count in sorted(self.other_engines.items()):
            files = f"{count} file{'s' if count > 1 else ''}"
            self.warn(files, f"made with engine {version}; the current one is {__version__}")
        return self

    def equal(self, path: str, what: str, value: float, other: float, tolerance: float) -> None:
        """Report ``value`` of ``path`` if it is not the ``other``, computed from another place."""
        if not abs(value - other) <= tolerance * (1 + 1e-9):
            self.problem(path, f"{what} is {value:.12g} and should be {other:.12g}")


def _last_decimal(decimals: int) -> float:
    """Two figures rounded apart to ``decimals`` can differ in the last one."""
    return float(1 / 10**decimals)


class _Files:
    """Reads the files of one folder and reports the ones that cannot be used."""

    def __init__(self, root: Path, report: Report) -> None:
        self.root = root
        self.report = report

    def _exists(self, name: str) -> bool:
        if (self.root / name).is_file():
            self.report.checked.append(name)
            return True
        self.report.problem(name, "missing")
        return False

    def json(self, name: str, contract: type[BaseModel] | None = None) -> Doc | None:
        if not self._exists(name):
            return None
        text = (self.root / name).read_text(encoding="utf-8")
        try:
            doc = json.loads(text)
        except json.JSONDecodeError as exc:
            self.report.problem(name, f"not valid JSON ({exc})")
            return None
        if not isinstance(doc, dict):
            self.report.problem(name, "is not a JSON object")
            return None
        if contract is not None:
            try:
                parse(contract, text)
            except ValidationError as exc:
                self.report.problem(name, f"breaks its contract: {_first_errors(exc)}")
                return None
        return doc

    def bytes(self, name: str) -> bytes | None:
        return (self.root / name).read_bytes() if self._exists(name) else None

    def parquet(self, name: str) -> pd.DataFrame | None:
        if not self._exists(name):
            return None
        with _readable(self.report, name):
            return pd.read_parquet(self.root / name, engine="pyarrow")
        return None

    def quarters(self, name: str) -> pd.DataFrame | None:
        frame = self.parquet(name)
        if frame is not None:
            _check_columns(self.report, name, frame)
        return frame

    def digests(self, files: dict[str, Doc], folder: str = "") -> None:
        """Compare ``{path: {sha256, bytes}}`` with what is on disk."""
        for path, published in files.items():
            name = folder + path
            if not (self.root / name).is_file():
                self.report.problem(name, "missing")
            elif sha256_file(self.root / name) != published["sha256"]:
                self.report.problem(name, "sha256 is not the published one")


@contextmanager
def _readable(report: Report, name: str) -> Iterator[None]:
    """A damaged file is a finding, not a crash (pyarrow raises ``OSError`` or ``ValueError``)."""
    try:
        yield
    except (OSError, ValueError, RuntimeError) as exc:
        report.problem(name, f"unreadable ({type(exc).__name__}: {exc})")


def _first_errors(exc: ValidationError) -> str:
    errors = exc.errors(include_url=False, include_input=False)
    shown = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in errors[:_MAX_CONTRACT_ERRORS]]
    more = len(errors) - len(shown)
    return "; ".join(shown) + (f"; and {more} more" if more else "")


def _provenance(report: Report, name: str, manifest: Doc, expected: dict[str, str]) -> None:
    for key, current in expected.items():
        found = manifest.get(key)
        if found != current:
            kind = key.removesuffix("_hash").removesuffix("_sha256")
            shown = str(found)[:8] if found else "none"
            report.problem(name, f"made with {kind} {shown}; the current one is {current[:8]}")
    version = manifest.get("engine_version", __version__)
    if version != __version__:
        report.other_engines[version] += 1


def _check_columns(report: Report, name: str, quarters: pd.DataFrame) -> None:
    """The Parquet of a day has the columns of its contract."""
    found = {quarters.index.name, *quarters.columns}
    known = RunQuarter.model_fields
    missing = [name for name, column in known.items() if column.is_required() and name not in found]
    extra = sorted(str(column) for column in found - known.keys())
    if missing:
        report.problem(name, f"columns missing: {', '.join(missing)}")
    if extra:
        report.problem(name, f"columns out of the contract: {', '.join(extra)}")


def _run(report: Report, name: str, manifest: Doc, quarters: pd.DataFrame) -> None:
    """The figures of a day are the ones of its quarters."""
    if manifest["steps"] != len(quarters):
        report.problem(
            name, f"{manifest['steps']} steps in the manifest and {len(quarters)} in the Parquet"
        )
        return
    if not {"p_pv_mw", "p_bess_mw", "p_poi_mw"} <= set(quarters.columns):
        return  # Already reported by _check_columns.
    hours = manifest["timestep_min"] / 60.0
    battery = quarters["p_bess_mw"]
    sums = {
        "pv_ac_generated_mwh": quarters["p_pv_mw"].sum(),
        "poi_net_export_mwh": quarters["p_poi_mw"].sum(),
        "bess_discharged_mwh": battery.clip(lower=0.0).sum(),
        "bess_charged_mwh": -battery.clip(upper=0.0).sum(),
    }
    for kpi, total in sums.items():
        report.equal(
            name,
            f"kpis.{kpi}",
            manifest["kpis"][kpi],
            float(total) * hours,
            _last_decimal(3),
        )


# --- apps/web/public ---------------------------------------------------------------------------


def _exports(files: _Files, reg: Registry) -> str:
    """Files that are a copy of a declared source: they are written again in memory and compared.

    Returns the hash of the current topology.
    """
    from vega.assets import load_equipment
    from vega.assets.export import equipment_to_json
    from vega.bibliography.check import load_bibliography
    from vega.bibliography.export import bibliography_to_json
    from vega.layout import compute_field_layout, layout_to_json
    from vega.references.boe import export_boe_projects, load_boe_projects
    from vega.registry.export import registry_to_json
    from vega.topology import load_topology, topology_to_json

    loaded = load_topology(registry=reg)
    topology, topology_hash = loaded.topology, loaded.topology_hash
    if topology is None:
        files.report.problem("data/topology", "; ".join(map(str, loaded.issues)))
        return topology_hash
    equipment = load_equipment(reg, topology)
    catalogue = equipment.catalogue
    if catalogue is None:
        files.report.problem("data/assets", "; ".join(map(str, equipment.issues)))
        return topology_hash
    writers: dict[str, tuple[str, Callable[[], Doc]]] = {
        "registry/registry.json": ("registry", lambda: registry_to_json(reg)),
        "bibliography/bibliography.json": (
            "bibliography",
            lambda: bibliography_to_json(load_bibliography(), reg),
        ),
        "references/boe_projects.json": (
            "references",
            lambda: export_boe_projects(load_boe_projects()),
        ),
        "topology/topology.json": (
            "topology",
            lambda: topology_to_json(topology, reg, topology_hash),
        ),
        "equipment/equipment.json": (
            "assets",
            lambda: equipment_to_json(catalogue, equipment.equipment_hash, reg.registry_hash),
        ),
        "layout/layout.json": ("layout", lambda: layout_to_json(compute_field_layout(reg), reg)),
    }
    for name, (command, write) in writers.items():
        published = files.json(name)
        if published is None:
            continue
        # The engine version is compared apart: it does not change what the file says.
        _provenance(files.report, name, published, {})
        current = json.loads(json.dumps(write())) | {
            k: published[k] for k in ("engine_version",) if k in published
        }
        if published != current:
            files.report.problem(name, f"differs from what `vega {command} export` writes")
    return topology_hash


def _year(report: Report, year: Doc, capture: Doc | None, sensitivity: Doc | None) -> None:
    name = "runs/year.json"
    kpis, days = year["manifest"]["kpis"], year["days"]
    if kpis["days"] != len(year["dates"]):
        report.problem(name, f"{kpis['days']} days in the manifest and {len(year['dates'])} listed")
    for kpi, column, per_unit, decimals in (
        ("pv_ac_available_gwh", "pv_ac_available_mwh", 1000, 3),
        ("poi_export_gwh", "poi_export_mwh", 1000, 3),
        ("bess_discharged_gwh", "bess_discharged_mwh", 1000, 3),
        ("pv_curtailed_mwh", "pv_curtailed_mwh", 1, 1),
        ("revenue_eur", "revenue_eur", 1, 0),
        ("pv_only_revenue_eur", "pv_only_revenue_eur", 1, 0),
    ):
        report.equal(name, kpi, kpis[kpi], sum(days[column]) / per_unit, _last_decimal(decimals))

    revenue, pv_only = sum(days["revenue_eur"]), sum(days["pv_only_revenue_eur"])
    exported = sum(days["poi_export_mwh"])
    period = {k: year["manifest"][k] for k in ("period_start_local", "period_end_local")}
    others: list[tuple[str, Doc, float, float]] = []
    if capture is not None:
        a = capture["annual"]
        others.append(
            (
                "runs/capture_prices.json",
                capture["manifest"],
                a["bess_added_revenue_eur"],
                a["hybrid_poi_net_mwh"],
            )
        )
    if sensitivity is not None:
        reference = [c for c in sensitivity["cells"] if c["is_reference"]]
        if len(reference) != 1:
            report.problem("runs/bess_sensitivity.json", f"{len(reference)} reference cells")
        others += [
            (
                "runs/bess_sensitivity.json",
                sensitivity["manifest"],
                c["added_revenue_eur"],
                c["poi_export_gwh"] * 1e3,
            )
            for c in reference
        ]
    for other, manifest, added_eur, exported_mwh in others:
        if {k: manifest[k] for k in period} != period:
            report.problem(other, "covers another period than runs/year.json")
        report.equal(other, "added revenue", added_eur, revenue - pv_only, _TOL_EUR)
        # The sensitivity publishes GWh with three decimals: whole MWh.
        report.equal(other, "energy exported", exported_mwh, exported, _last_decimal(0))


def _raster(files: _Files, year: Doc, current: dict[str, str]) -> None:
    """The quarters of the year add up to its daily table (ADR 0047)."""
    report, name = files.report, f"runs/{RASTER_JSON}"
    header, packed = files.json(name, YearRaster), files.bytes(f"runs/{RASTER_BIN}")
    if header is None:
        return
    _provenance(report, name, header, current)
    if header["year"]["table_sha256"] != table_sha256(year):
        report.problem(name, "was made from another runs/year.json")
    if packed is not None:
        problems = list(raster_problems(header, packed, year))
        for problem in problems[:_MAX_CONTRACT_ERRORS]:
            report.problem(f"runs/{RASTER_BIN}", problem)
        if len(problems) > _MAX_CONTRACT_ERRORS:
            report.problem(f"runs/{RASTER_BIN}", f"and {len(problems) - _MAX_CONTRACT_ERRORS} more")


def _hold_plans(files: _Files, day: str, quarters: pd.DataFrame | None, reg: Registry) -> None:
    """The answers of the cover start from the published day (ADR 0049)."""
    report, name = files.report, f"runs/{hold_plans_path(Path(), day).name}"
    doc = files.json(name, HoldPlans)
    if doc is None:
        return
    _provenance(report, name, doc, {"registry_hash": reg.registry_hash})
    if quarters is None:
        return  # Already reported.
    parquet = f"runs/{day}.parquet"
    if doc["run"]["parquet_sha256"] != sha256_file(files.root / parquet):
        report.problem(name, f"was made from another {parquet}")
        return
    problems = list(hold_problems(doc, quarters, reg))
    for problem in problems[:_MAX_CONTRACT_ERRORS]:
        report.problem(name, problem)
    if len(problems) > _MAX_CONTRACT_ERRORS:
        report.problem(name, f"and {len(problems) - _MAX_CONTRACT_ERRORS} more")


def _voltage(report: Report, doc: Doc) -> None:
    name = "runs/voltage_control.json"
    for modality, months in doc["months"].items():
        total = doc["totals"][modality]
        report.equal(
            name,
            f"net_eur of {modality}",
            total["net_eur"],
            sum(m["net_eur"] for m in months),
            _TOL_EUR,
        )


def verify_published(
    public_dir: Path = DEFAULT_PUBLIC_DIR,
    *,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> Report:
    """Everything the web reads from the repository."""
    report = Report()
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        report.problem("data/registry", "; ".join(map(str, reg.issues)))
        return report
    files = _Files(public_dir, report)
    topology_hash = _exports(files, reg)
    current = {"registry_hash": reg.registry_hash}

    day = DEFAULT_LAUNCH_DAY.isoformat()
    manifest = files.json(f"runs/{day}.manifest.json", RunManifest)
    quarters = files.quarters(f"runs/{day}.parquet")
    if manifest is not None:
        name = f"runs/{day}.manifest.json"
        _provenance(report, name, manifest, current | {"topology_hash": topology_hash})
        if quarters is not None:
            _run(report, name, manifest, quarters)
    _hold_plans(files, day, quarters, reg)

    dip_hash = load_registry(DEFAULT_DIP_PARAMETERS_DIR, adr_dir).registry_hash
    for event, contract, extra in (
        ("event-gfm-vs-gfl", EventManifest, {}),
        ("event-weak-grid", EventManifest, {}),
        ("event-dip", DipManifest, {"parameters_sha256": dip_hash}),
        ("event-dip-weak-grid", DipManifest, {"parameters_sha256": dip_hash}),
    ):
        name = f"runs/{event}.manifest.json"
        doc, trace = files.json(name, contract), files.parquet(f"runs/{event}.parquet")
        if doc is None:
            continue
        _provenance(report, name, doc, current | extra)
        if trace is not None and doc["steps"] != len(trace):
            report.problem(
                name, f"{doc['steps']} steps in the manifest and {len(trace)} in the Parquet"
            )

    year = files.json("runs/year.json", YearRun)
    capture = files.json("runs/capture_prices.json", CapturePricesArtifact)
    sensitivity = files.json("runs/bess_sensitivity.json", SensitivityArtifact)
    for name, study in (
        ("runs/year.json", year),
        ("runs/capture_prices.json", capture),
        ("runs/bess_sensitivity.json", sensitivity),
    ):
        if study is not None:
            _provenance(report, name, study["manifest"], current)
    if year is not None:
        _year(report, year, capture, sensitivity)

        _raster(files, year, current)

    voltage = files.json("runs/voltage_control.json", VoltageControl)
    if voltage is not None:
        voltage_hash = load_registry(DEFAULT_VOLTAGE_PARAMETERS_DIR, adr_dir).registry_hash
        _provenance(
            report,
            "runs/voltage_control.json",
            voltage,
            current | {"parameters_sha256": voltage_hash},
        )
        _voltage(report, voltage)

    for name in ("validation/pvgis.json", "validation/pvgis_interannual.json"):
        benchmark = files.json(name)
        if benchmark is not None:
            _provenance(report, name, benchmark.get("manifest", benchmark), current)

    trace = files.json("runs/trace.json")
    for run in (trace or {}).get("runs", {}).values():
        if run["registry_hash"] not in (None, reg.registry_hash):
            report.problem(
                "runs/trace.json", f"{run['artifact']} is traced to registry {run['registry_hash']}"
            )
    return report.finished()


# --- live-runs ---------------------------------------------------------------------------------


def verify_live_runs(live_dir: Path) -> Report:
    """A copy of the ``live-runs`` branch, with its cumulative history if it has one."""
    report = Report()
    files = _Files(live_dir, report)
    index = files.json("index.json", LiveIndex)
    if index is not None:
        _live_days(files, index)
    if (live_dir / "history").is_dir():
        _history(_Files(live_dir, report))
    else:
        report.warn("history", "this publication has no history")
    return report.finished()


def _live_days(files: _Files, index: Doc) -> None:
    report = files.report
    current = load_registry().registry_hash
    kinds = {run["kind"] for run in index["runs"]}
    for kind in ("observed", "today", "scheduled"):
        if kind not in kinds:
            report.problem("index.json", f"{kind} is not in the index")
    for run in index["runs"]:
        if not run["available"]:
            if not run.get("reason"):
                report.problem("index.json", f"{run['kind']} is not available and gives no reason")
            continue
        base = run["file"]
        manifest = files.json(f"{base}.manifest.json", RunManifest)
        quarters = files.quarters(f"{base}.parquet")
        # Publications before 2026-12-22 have no digests.
        files.digests({f["path"]: f for f in (run.get("files") or {}).values()})
        if "context" in (run.get("files") or {}):
            _context(files, run["files"]["context"]["path"], run["date"], run["kind"])
        if manifest is None:
            continue
        name = f"{base}.manifest.json"
        if manifest["date"] != run["date"]:
            report.problem(name, f"is of {manifest['date']} and the index says {run['date']}")
        if manifest["registry_hash"] != current:
            report.warn(name, "made with another registry than the one of this repository")
        if quarters is not None:
            _run(report, name, manifest, quarters)


def _context(files: _Files, name: str, day: str, kind: str) -> None:
    """The context is of the day, and every series has one value per instant."""
    report = files.report
    context = files.json(name, DayContext)
    if context is None:
        return
    if (context["date_local"], context["day_kind"]) != (day, kind):
        report.problem(name, f"is {context['day_kind']} of {context['date_local']}")
    for section in ("weather", "air_quality", "intraday"):
        doc = context[section]
        if not doc["available"]:
            if not doc.get("reason"):
                report.problem(name, f"{section} is not available and gives no reason")
            continue
        steps = len(doc["timestamps_utc"])
        series = {k: s["values"] for k, s in doc.get("signals", {}).items()}
        for auction in doc.get("auctions", []):
            for key in ("price_es_eur_per_mwh", "minus_day_ahead_eur_per_mwh"):
                if auction["available"]:
                    series[f"{key} of auction {auction['auction']}"] = auction[key]
        for key, values in series.items():
            if len(values) != steps:
                report.problem(name, f"{section}: {key} has {len(values)} values of {steps}")


def _history(files: _Files) -> None:
    report, root = files.report, files.root / "history"
    ledger = files.json(f"history/{LEDGER_JSON}", DailyLedger)
    rows = [] if ledger is None else ledger["rows"]
    dates = [row["date_local"] for row in rows]
    if dates != sorted(set(dates)):
        report.problem(f"history/{LEDGER_JSON}", "its days are repeated or not in order")
    _ledger_csv(files, dates, known=ledger is not None)

    for path in sorted((root / FORECASTS_DIR).glob("*.json")):
        name = f"history/{FORECASTS_DIR}/{path.name}"
        snapshot = files.json(name, ForecastSnapshot)
        if snapshot is not None and snapshot["date_local"] != path.stem:
            report.problem(name, f"is of {snapshot['date_local']}")
    for path in sorted((root / MONTHS_DIR).glob("*.manifests.json")):
        files.json(f"history/{MONTHS_DIR}/{path.name}", MonthManifests)

    for path in sorted((root / CONTEXT_DIR).glob("*.json")):
        _context(files, f"history/{CONTEXT_DIR}/{path.name}", path.stem, "observed")

    quarters: dict[date, pd.DataFrame] = {}
    with _readable(report, "history"):
        for day, file, frame in iter_history_days(root):
            name = f"history/{file}"
            if name not in report.checked:
                report.checked.append(name)
                _check_columns(report, name, frame)
            quarters[day] = frame
        for day, file, manifest in iter_history_manifests(root):
            _archived_day(report, f"history/{file}", day, manifest, quarters.get(day))

    if (root / INDEX_JSON).is_file():
        _history_index(files, quarters)
    if (root / "forecast-skill.json").is_file():
        skill = files.json("history/forecast-skill.json", ForecastSkill)
        if skill is not None:
            scored = sum(d["excluded_reason"] is None for d in skill["days"])
            counted = skill["summary"]["days_count"]
            if counted != scored:
                report.problem(
                    "history/forecast-skill.json",
                    f"days_count is {counted} and {scored} are listed",
                )


def _ledger_csv(files: _Files, dates: list[str], *, known: bool) -> None:
    name = f"history/{LEDGER_CSV}"
    if not (files.root / name).is_file():
        files.report.problem(name, "missing")
        return
    files.report.checked.append(name)
    with (files.root / name).open(encoding="utf-8", newline="") as handle:
        listed = [row.get("date_local") for row in csv.DictReader(handle)]
    if known and listed != dates:
        files.report.problem(name, f"does not have the days of {LEDGER_JSON}")


def _archived_day(
    report: Report, name: str, day: date, manifest: Doc, quarters: pd.DataFrame | None
) -> None:
    if name not in report.checked:
        report.checked.append(name)
    try:
        parse(RunManifest, json.dumps(manifest))
    except ValidationError as exc:
        report.problem(name, f"{day} breaks its contract: {_first_errors(exc)}")
        return
    if manifest["date"] != day.isoformat():
        report.problem(name, f"the manifest of {day} is of {manifest['date']}")
    elif quarters is None:
        report.problem(name, f"{day} has a manifest and no quarters")
    else:
        _run(report, name, manifest, quarters)


def _history_index(files: _Files, quarters: dict[date, pd.DataFrame]) -> None:
    name = f"history/{INDEX_JSON}"
    index = files.json(name, HistoryIndex)
    if index is None:
        return
    files.digests(index["files"] | index.get("context_files", {}), folder="history/")
    listed = {d["date_local"] for d in index["days"]}
    archived = {day.isoformat() for day in quarters}
    for day in sorted(listed ^ archived):
        missing = "listed and not archived" if day in listed else "archived and not listed"
        files.report.problem(name, f"{day} is {missing}")
