"""Archive of observed days in ``live-runs`` and its monthly compaction (ADR 0037, ADR 0044).

A day is its quarters and its manifest. Days of the current month stay as
``history/days/YYYY-MM-DD.parquet`` and ``.manifest.json``. Once a month is over (in
Europe/Madrid), its files are merged into ``history/months/YYYY-MM.parquet`` and
``.manifests.json`` and removed. A day simulated again after its month was compacted (the hourly
run keeps refreshing yesterday) is merged into the existing month, replacing what it had. Days
archived before 2026-12-22 have no manifest. ``history/index.json`` says where each day is.

The air and the intraday prices of a day (ADR 0047) stay in ``history/context/YYYY-MM-DD.json``:
they are small and no month merges them.
"""

from __future__ import annotations

import json
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd

from vega.artifacts import sha256_file, write_json, write_parquet
from vega.contracts import HistoryIndex, MonthManifests, RunManifest
from vega.data.live_weather import MADRID_TZ, local_day_bounds_utc

DAYS_DIR = "days"
MONTHS_DIR = "months"
FORECASTS_DIR = "forecasts"
CONTEXT_DIR = "context"
INDEX_JSON = "index.json"

_PARQUET = ".parquet"
_MANIFEST = ".manifest.json"
_MONTH_MANIFESTS = ".manifests.json"
_DAY_GLOB = "????-??-??"
_MONTH_GLOB = "????-??"


class HistoryCorruptError(RuntimeError):
    """A file of the cumulative history exists but cannot be read.

    It is never treated as «no history»: whoever finds it stops before writing, because the file
    would be replaced by one that only knows today.
    """


def read_json_object(path: Path) -> dict[str, Any] | None:
    """JSON object of a history file, or ``None`` only when the file does not exist."""
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise HistoryCorruptError(f"{path.name} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise HistoryCorruptError(f"{path.name} is not a JSON object")
    return data


def write_history_day(
    history_dir: Path, day: date, *, quarters: pd.DataFrame, manifest: dict[str, Any]
) -> None:
    """Archive one observed day, replacing the one that was there."""
    days = history_dir / DAYS_DIR
    write_json(days / f"{day.isoformat()}{_MANIFEST}", manifest, contract=RunManifest)
    write_parquet(days / f"{day.isoformat()}{_PARQUET}", quarters)


def read_history_day(history_dir: Path, day: date) -> pd.DataFrame | None:
    """Archived quarters of ``day``, whether its month is still open or already compacted."""
    loose = history_dir / DAYS_DIR / f"{day.isoformat()}{_PARQUET}"
    if loose.is_file():
        return pd.read_parquet(loose, engine="pyarrow")
    month = history_dir / MONTHS_DIR / f"{day:%Y-%m}{_PARQUET}"
    if not month.is_file():
        return None
    rows = _rows_of(pd.read_parquet(month, engine="pyarrow"), day)
    return None if rows.empty else rows


def read_history_manifest(history_dir: Path, day: date) -> dict[str, Any] | None:
    """Archived manifest of ``day``, or ``None`` if the day has none."""
    loose = read_json_object(history_dir / DAYS_DIR / f"{day.isoformat()}{_MANIFEST}")
    if loose is not None:
        return loose
    manifest: dict[str, Any] | None = _month_manifests(history_dir, f"{day:%Y-%m}").get(
        day.isoformat()
    )
    return manifest


def iter_history_days(
    history_dir: Path, columns: list[str] | None = None
) -> Iterator[tuple[date, str, pd.DataFrame]]:
    """Every archived day with its file (relative to ``history_dir``) and quarters, in order.

    Each file is opened once, and only the ``columns`` asked for are read.
    """
    found: list[tuple[date, str, pd.DataFrame]] = []
    for path in sorted((history_dir / MONTHS_DIR).glob(f"{_MONTH_GLOB}{_PARQUET}")):
        frame = pd.read_parquet(path, engine="pyarrow", columns=columns)
        found += [
            (day, f"{MONTHS_DIR}/{path.name}", _rows_of(frame, day)) for day in _local_dates(frame)
        ]
    for path in sorted((history_dir / DAYS_DIR).glob(f"{_DAY_GLOB}{_PARQUET}")):
        frame = pd.read_parquet(path, engine="pyarrow", columns=columns)
        found.append((date.fromisoformat(path.stem), f"{DAYS_DIR}/{path.name}", frame))
    # A day rewritten after its month was compacted is in both places: the loose file is newer.
    latest = {day: (day, file, frame) for day, file, frame in found}
    yield from (latest[day] for day in sorted(latest))


def iter_history_manifests(history_dir: Path) -> Iterator[tuple[date, str, dict[str, Any]]]:
    """Every archived manifest with its day and its file (relative to ``history_dir``), in order."""
    latest: dict[str, tuple[str, dict[str, Any]]] = {}
    for path in sorted((history_dir / MONTHS_DIR).glob(f"{_MONTH_GLOB}{_MONTH_MANIFESTS}")):
        month = path.name.removesuffix(_MONTH_MANIFESTS)
        for day, manifest in _month_manifests(history_dir, month).items():
            latest[day] = (f"{MONTHS_DIR}/{path.name}", manifest)
    for path in sorted((history_dir / DAYS_DIR).glob(f"{_DAY_GLOB}{_MANIFEST}")):
        latest[path.name.removesuffix(_MANIFEST)] = (
            f"{DAYS_DIR}/{path.name}",
            read_json_object(path) or {},
        )
    yield from ((date.fromisoformat(day), *latest[day]) for day in sorted(latest))


def _local_dates(frame: pd.DataFrame) -> list[date]:
    return sorted(set(pd.DatetimeIndex(frame.index).tz_convert(MADRID_TZ).date))


def _rows_of(frame: pd.DataFrame, day: date) -> pd.DataFrame:
    start, end = local_day_bounds_utc(day)
    return frame[(frame.index >= start) & (frame.index < end)]


def _month_manifests(history_dir: Path, month: str) -> dict[str, dict[str, Any]]:
    path = history_dir / MONTHS_DIR / f"{month}{_MONTH_MANIFESTS}"
    doc = read_json_object(path)
    if doc is None:
        return {}
    days = doc.get("days")
    if not isinstance(days, dict):
        raise HistoryCorruptError(f"{path.name} has no days")
    return days


def compact_months(history_dir: Path, today_local: date) -> list[Path]:
    """Compact every complete month before ``today_local``'s month; return the Parquets written."""
    days_dir = history_dir / DAYS_DIR
    current = today_local.strftime("%Y-%m")
    by_month: dict[str, list[Path]] = {}
    for path in sorted(days_dir.glob(f"{_DAY_GLOB}.*")):
        month = path.name[: len(current)]
        if month < current:
            by_month.setdefault(month, []).append(path)

    written: list[Path] = []
    for month, paths in sorted(by_month.items()):
        quarters = [p for p in paths if p.name.endswith(_PARQUET)]
        # Read before anything is written: an unreadable month stops here, with its days intact.
        manifests = _month_manifests(history_dir, month) | {
            p.name.removesuffix(_MANIFEST): read_json_object(p)
            for p in paths
            if p.name.endswith(_MANIFEST)
        }
        if quarters:
            written.append(_compact_quarters(history_dir, month, quarters))
        if manifests:
            write_json(
                history_dir / MONTHS_DIR / f"{month}{_MONTH_MANIFESTS}",
                {"schema_version": 1, "month": month, "days": dict(sorted(manifests.items()))},
                indent=None,
                contract=MonthManifests,
            )
        for p in paths:
            p.unlink()
    return written


def _compact_quarters(history_dir: Path, month: str, paths: list[Path]) -> Path:
    frames = [pd.read_parquet(p, engine="pyarrow") for p in paths]
    target = history_dir / MONTHS_DIR / f"{month}{_PARQUET}"
    if target.is_file():
        frames.insert(0, pd.read_parquet(target, engine="pyarrow"))
    merged = pd.concat(frames)
    merged = merged[~merged.index.duplicated(keep="last")].sort_index()
    write_parquet(target, merged)
    check = pd.read_parquet(target, engine="pyarrow")
    if len(check) != len(merged) or list(check.columns) != list(merged.columns):
        raise RuntimeError(f"{month}: compacted file does not round-trip")
    return target


def _context_files(history_dir: Path) -> list[Path]:
    return sorted((history_dir / CONTEXT_DIR).glob(f"{_DAY_GLOB}.json"))


def write_history_index(history_dir: Path, *, updated_utc: str) -> Path:
    """Write ``history/index.json`` from the files that are there."""
    manifests = {day: file for day, file, _ in iter_history_manifests(history_dir)}
    contexts = {p.stem: f"{CONTEXT_DIR}/{p.name}" for p in _context_files(history_dir)}
    days = [
        {"date_local": day.isoformat(), "parquet": file, "manifest": manifests.get(day)}
        | ({"context": contexts[day.isoformat()]} if day.isoformat() in contexts else {})
        for day, file, _ in iter_history_days(history_dir, columns=[])
    ]
    paths = sorted({p for d in days for p in (d["parquet"], d["manifest"]) if p is not None})

    def digests(names: list[str]) -> dict[str, dict[str, str | int]]:
        return {
            name: {
                "sha256": sha256_file(history_dir / name),
                "bytes": (history_dir / name).stat().st_size,
            }
            for name in names
        }

    return write_json(
        history_dir / INDEX_JSON,
        {
            "schema_version": 1,
            "updated_utc": updated_utc,
            "files": digests(paths),
            # Apart from ``files``: the web published before ADR 0047 refuses an index that has
            # there a path it does not know.
            **({"context_files": digests(sorted(contexts.values()))} if contexts else {}),
            "days": days,
        },
        contract=HistoryIndex,
    )
