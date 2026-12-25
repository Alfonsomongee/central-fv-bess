"""What accompanies a real day without being part of its simulation (ADR 0047).

``<kind>.context.json`` has the air of the day and the prices of the intraday auctions. It is a file
of its own and not more columns of the Parquet: it has another step and another provenance, the
simulation does not read it, and a source that fails leaves the files of the run as they are.

Nothing here can stop a publication. A section without data says ``available: false`` and why.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd
import requests

from vega.artifacts import write_json
from vega.contracts import DayContext
from vega.data.air import (
    AIR_QUALITY_SIGNALS,
    AIR_QUALITY_URL,
    WEATHER_SIGNALS,
    AirSignal,
    IncompleteAnswerError,
    fetch_air,
)
from vega.data.http import RetryPolicy, get_text
from vega.data.live_weather import FORECAST_URL, Fetcher, RealDayKind
from vega.data.omie_intraday import AUCTIONS, intraday_url, parse_marginalpibc
from vega.registry.check import Registry
from vega.sim.history import CONTEXT_DIR, read_json_object
from vega.sim.public_reason import public_reason

CONTEXT_SCHEMA_VERSION = 1
SECTIONS = ("weather", "air_quality", "intraday")
Reason = Literal["not_published_yet", "incomplete", "failed"]
TextFetcher = Callable[[str], str]

SCOPE = (
    "Accompanies the run and does not take part in it: the simulation reads neither the air nor "
    "the intraday prices, and no figure of the plant comes from this file."
)
INTRADAY_NOTE = (
    "Price of each auction and its difference with the day-ahead price. The plant does not take "
    "part in the auctions: this is not income of the plant."
)
_OPEN_METEO = {
    "license": "CC BY 4.0 (https://open-meteo.com/en/licence)",
}
_OMIE_POLICY = RetryPolicy(timeout_s=20.0)  # literal-ok: HTTP timeout (s)


def fetch_omie_text(url: str) -> str:
    return get_text(url, encoding="latin-1", policy=_OMIE_POLICY)


def _missing(exc: Exception) -> dict[str, Any]:
    reason: Reason = "failed"
    if isinstance(exc, IncompleteAnswerError):
        reason = "incomplete"
    elif (
        isinstance(exc, requests.HTTPError)
        and exc.response is not None
        and exc.response.status_code == requests.codes.not_found
    ):
        reason = "not_published_yet"
    return {"available": False, "reason": reason, "detail": public_reason(exc)}


def _stamps(index: pd.DatetimeIndex) -> list[str]:
    return [t.strftime("%Y-%m-%dT%H:%M:%SZ") for t in index]


def _air_section(
    url: str,
    signals: tuple[AirSignal, ...],
    source: dict[str, str],
    day: date,
    kind: RealDayKind,
    *,
    latitude_deg: float,
    longitude_deg: float,
    retrieved_utc: str,
    fetch: Fetcher,
) -> dict[str, Any]:
    try:
        frame = fetch_air(
            url,
            signals,
            day,
            latitude_deg=latitude_deg,
            longitude_deg=longitude_deg,
            fetch=fetch,
        )
    except Exception as exc:  # It accompanies the day: it never stops it.
        return _missing(exc)
    times = pd.DatetimeIndex(frame.index)
    ahead = times[times > pd.Timestamp(retrieved_utc)]
    return {
        "available": True,
        "source": source | {"url": url, "retrieved_utc": retrieved_utc},
        "forecast_from_utc": _stamps(ahead[:1])[0] if len(ahead) else None,
        "timestamps_utc": _stamps(times),
        "signals": {
            s.key: {
                "unit": s.unit,
                # Past hours are model output of short range; the ones to come, a forecast.
                "nature": "forecast" if kind == "scheduled" else "model",
                "valid_time": s.valid_time,
                "values": [float(v) for v in frame[s.key]],
            }
            for s in signals
        },
    }


def _intraday_section(
    day: date,
    kind: RealDayKind,
    day_ahead: pd.Series,
    *,
    retrieved_utc: str,
    fetch_text: TextFetcher,
) -> dict[str, Any]:
    if kind != "observed":
        return {
            "available": False,
            "reason": "not_published_yet",
            "detail": "OMIE publishes the files of a day in the early hours of the next one",
        }
    auctions: list[dict[str, Any]] = []
    for auction in AUCTIONS:
        entry: dict[str, Any] = {"auction": auction, "url": intraday_url(day, auction)}
        try:
            price = parse_marginalpibc(fetch_text(entry["url"]), day, auction)
        except Exception as exc:  # One auction can be cancelled; the others stand.
            auctions.append(entry | _missing(exc))
            continue
        # Both prices have two decimals: rounding only removes the noise of the subtraction.
        difference = (price - day_ahead.reindex(price.index)).round(2)
        auctions.append(
            entry
            | {
                "available": True,
                "price_es_eur_per_mwh": _with_nulls(price),
                "minus_day_ahead_eur_per_mwh": _with_nulls(difference),
            }
        )
    failed = [a for a in auctions if not a["available"]]
    if len(failed) == len(auctions):
        return {k: failed[0][k] for k in ("available", "reason", "detail")}
    return {
        "available": True,
        "source": {
            "provider": "OMIE (OMI-Polo Español, S.A.), marginalpibc Spain 15-min",
            "license": "Public data, free use with attribution (https://www.omie.es/es/aviso-legal)",
            "attribution": "Fuente: OMIE (https://www.omie.es/)",
            "url": "https://www.omie.es/es/file-access-list",
            "retrieved_utc": retrieved_utc,
        },
        "note": INTRADAY_NOTE,
        "timestamps_utc": _stamps(pd.DatetimeIndex(day_ahead.index)),
        "auctions": auctions,
    }


def _with_nulls(series: pd.Series) -> list[float | None]:
    # ``+ 0.0`` turns a rounded -0.0 into 0.0.
    return [None if np.isnan(v) else float(v) + 0.0 for v in series]


def build_day_context(
    kind: RealDayKind,
    day: date,
    *,
    day_ahead: pd.Series,
    latitude_deg: float,
    longitude_deg: float,
    retrieved_utc: str,
    fetch: Fetcher,
    fetch_text: TextFetcher = fetch_omie_text,
) -> dict[str, Any]:
    """The context of one day. It never raises: what is missing says so.

    References:
        [open-meteo] Forecast API y Air Quality API
    """
    year = retrieved_utc[:4]
    weather_source = _OPEN_METEO | {
        "provider": "Open-Meteo Forecast API",
        "attribution": "Weather data by Open-Meteo.com (https://open-meteo.com/)",
    }
    air_source = _OPEN_METEO | {
        "provider": "Open-Meteo Air Quality API (CAMS, Copernicus)",
        "attribution": (
            "Air quality data by Open-Meteo.com (https://open-meteo.com/). Contains modified "
            f"Copernicus Atmosphere Monitoring Service information {year}. Neither the European "
            "Commission nor ECMWF is responsible for any use that may be made of the information "
            "it contains."
        ),
    }

    def air(url: str, signals: tuple[AirSignal, ...], source: dict[str, str]) -> dict[str, Any]:
        return _air_section(
            url,
            signals,
            source,
            day,
            kind,
            latitude_deg=latitude_deg,
            longitude_deg=longitude_deg,
            retrieved_utc=retrieved_utc,
            fetch=fetch,
        )

    return {
        "schema_version": CONTEXT_SCHEMA_VERSION,
        "date_local": day.isoformat(),
        "day_kind": kind,
        "timezone_display": "Europe/Madrid",
        "scope": SCOPE,
        "weather": air(FORECAST_URL, WEATHER_SIGNALS, weather_source),
        "air_quality": air(AIR_QUALITY_URL, AIR_QUALITY_SIGNALS, air_source),
        "intraday": _intraday_section(
            day, kind, day_ahead, retrieved_utc=retrieved_utc, fetch_text=fetch_text
        ),
    }


def add_context(
    kind: RealDayKind,
    day: date,
    *,
    day_ahead: pd.Series,
    reg: Registry,
    retrieved_utc: str,
    fetch: Fetcher,
    fetch_text: TextFetcher,
    out_dir: Path | None = None,
    history_dir: Path | None = None,
) -> list[str]:
    """Write the context of a day that is already published; returns what is missing.

    In ``out_dir`` as ``<kind>.context.json`` and, for a closed day, in the history. If it cannot
    be written there is no file, rather than the one of another day.
    """
    target = None if out_dir is None else out_dir / context_name(kind)
    try:
        context = build_day_context(
            kind,
            day,
            day_ahead=day_ahead,
            latitude_deg=reg.number("site.latitude_deg"),
            longitude_deg=reg.number("site.longitude_deg"),
            retrieved_utc=retrieved_utc,
            fetch=fetch,
            fetch_text=fetch_text,
        )
        if history_dir is not None and kind == "observed":
            context = archive_context(history_dir, context)
        if target is not None:
            write_context(target, context)
        return missing_sections(context)
    except (OSError, RuntimeError, ValueError) as exc:
        if target is not None:
            target.unlink(missing_ok=True)
        return [f"{kind} {day.isoformat()} without context: {public_reason(exc)}"]


def context_name(kind: RealDayKind) -> str:
    return f"{kind}.context.json"


def missing_sections(context: dict[str, Any]) -> list[str]:
    """One line per section that failed. Prices that are not published yet are not a failure."""
    lines: list[str] = []
    for name in SECTIONS:
        section = context[name]
        parts = [section, *section.get("auctions", [])]
        lines += [
            f"{context['day_kind']} {context['date_local']} without {name}: {part['detail']}"
            for part in parts
            if not part["available"]
            and not (context["day_kind"] != "observed" and part["reason"] == "not_published_yet")
        ]
    return lines


def write_context(path: Path, context: dict[str, Any]) -> Path:
    return write_json(path, context, indent=None, contract=DayContext)


def archive_context(history_dir: Path, context: dict[str, Any]) -> dict[str, Any]:
    """Archive the context of a closed day and return what was archived.

    What arrived in an earlier run is not lost because its source fails in this one: neither a
    section nor one of the intraday auctions.
    """
    path = history_dir / CONTEXT_DIR / f"{context['date_local']}.json"
    earlier = read_json_object(path)
    if earlier is not None:
        kept = {
            name: earlier[name]
            for name in SECTIONS
            if not context[name]["available"] and earlier.get(name, {}).get("available")
        }
        context = context | kept
        if "intraday" not in kept:
            context["intraday"] = _keep_auctions(earlier.get("intraday", {}), context["intraday"])
    write_context(path, context)
    return context


def _keep_auctions(earlier: dict[str, Any], section: dict[str, Any]) -> dict[str, Any]:
    if not section["available"] or not earlier.get("available"):
        return section
    had = {a["auction"]: a for a in earlier["auctions"] if a["available"]}
    auctions = [a if a["available"] else had.get(a["auction"], a) for a in section["auctions"]]
    return section | {"auctions": auctions}
