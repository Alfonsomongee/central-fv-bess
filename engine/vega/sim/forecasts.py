"""Archived D-1 PV forecasts of the live runs (ADR 0025).

``history/forecasts/YYYY-MM-DD.json`` holds the available AC power the plant was expected to have
on that day, as forecast the day before. The plan of tomorrow is recomputed several times during
the day, so the file keeps two issues: the first one of the day before, and the last one (the top
level fields), which is the one the predictive controller plans with.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import pandas as pd

from vega.artifacts import write_json
from vega.contracts import ForecastSnapshot as ForecastSnapshotFile
from vega.registry.check import Registry
from vega.sim.history import FORECASTS_DIR, HistoryCorruptError, read_json_object
from vega.sim.launch_day import LaunchDayOutput

MissingForecast = Literal["no_snapshot", "pv_model_changed", "incomplete_snapshot"]

#: Registry prefixes that shape the PV forecast (``simulate_pv``: plant, site and field layout).
PV_MODEL_PREFIXES: tuple[str, ...] = ("pv.", "site.", "layout.")


@dataclass(frozen=True)
class ForecastIssue:
    """Available AC power as forecast at one instant (``None`` in files that did not record it)."""

    issued_utc: str | None
    registry_hash: str | None
    pv_model_hash: str | None
    series: pd.Series

    def same_pv_model(self, *, registry_hash: str, pv_model_hash: str) -> bool:
        """Whether the forecast was made with this PV model.

        ``registry_hash`` also changes with parameters the PV model does not read, so it only
        decides for the files that do not carry the narrower ``pv_model_hash``.
        """
        if self.pv_model_hash is not None:
            return self.pv_model_hash == pv_model_hash
        return self.registry_hash == registry_hash


@dataclass(frozen=True)
class ForecastSnapshot:
    date_local: str
    first: ForecastIssue
    last: ForecastIssue


def pv_model_hash(reg: Registry) -> str:
    """Hash of the values and units of the parameters the PV forecast depends on."""
    items = sorted(
        (key, str(param.value), param.unit)
        for key, param in reg.parameters.items()
        if key.startswith(PV_MODEL_PREFIXES)
    )
    return hashlib.sha256(json.dumps(items).encode("utf-8")).hexdigest()


def _path(day_iso: str, history_dir: Path) -> Path:
    return history_dir / FORECASTS_DIR / f"{day_iso}.json"


def _issue(raw: dict[str, Any], index: pd.DatetimeIndex) -> ForecastIssue:
    return ForecastIssue(
        issued_utc=raw.get("issued_utc"),
        registry_hash=raw.get("registry_hash"),
        pv_model_hash=raw.get("pv_model_hash"),
        series=pd.Series(raw["p_pv_ac_available_mw"], index=index, dtype=float),
    )


def read_forecast_snapshot(day_iso: str, history_dir: Path) -> ForecastSnapshot | None:
    """The archived forecast of ``day_iso``; ``None`` only when there is no file."""
    path = _path(day_iso, history_dir)
    raw = read_json_object(path)
    if raw is None:
        return None
    try:
        index = pd.DatetimeIndex(pd.to_datetime(raw["timestamps_utc"], utc=True))
        last = _issue(raw, index)
        first = _issue(raw["first_issue"], index) if "first_issue" in raw else last
    except (KeyError, TypeError, ValueError) as exc:
        raise HistoryCorruptError(f"{path.name} is not a forecast snapshot: {exc}") from exc
    return ForecastSnapshot(date_local=day_iso, first=first, last=last)


def forecast_for_run(
    day_iso: str, history_dir: Path, *, registry_hash: str, pv_model_hash: str
) -> tuple[ForecastSnapshot | None, MissingForecast | None]:
    """The snapshot a run of ``day_iso`` can plan with, or the reason there is none."""
    snapshot = read_forecast_snapshot(day_iso, history_dir)
    if snapshot is None:
        return None, "no_snapshot"
    if not snapshot.last.same_pv_model(registry_hash=registry_hash, pv_model_hash=pv_model_hash):
        return None, "pv_model_changed"
    return snapshot, None


def save_forecast_snapshot(
    output: LaunchDayOutput, history_dir: Path, *, issued_utc: str, pv_model_hash: str
) -> Path:
    """Archive the forecast of a ``scheduled`` run as the last issue, keeping the first one."""
    times = [t.strftime("%Y-%m-%dT%H:%M:%SZ") for t in output.timeseries.index]
    issue = {
        "issued_utc": issued_utc,
        "registry_hash": output.manifest["registry_hash"],
        "pv_model_hash": pv_model_hash,
        "p_pv_ac_available_mw": [
            round(float(v), 4) for v in output.timeseries["p_pv_ac_available_mw"]
        ],
    }
    earlier = read_forecast_snapshot(output.date_iso, history_dir)
    first: dict[str, Any] = issue
    if earlier is not None:
        if len(earlier.first.series) != len(times):
            raise HistoryCorruptError(
                f"{output.date_iso}.json covers {len(earlier.first.series)} quarters, "
                f"not the {len(times)} of the day"
            )
        first = {
            "issued_utc": earlier.first.issued_utc,
            "registry_hash": earlier.first.registry_hash,
            "pv_model_hash": earlier.first.pv_model_hash,
            "p_pv_ac_available_mw": [float(v) for v in earlier.first.series],
        }
    payload = {
        "date_local": output.date_iso,
        "timestamps_utc": times,
        **issue,
        "first_issue": first,
    }
    return write_json(
        _path(output.date_iso, history_dir), payload, indent=None, contract=ForecastSnapshotFile
    )
