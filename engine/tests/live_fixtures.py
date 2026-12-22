"""Recorded provider responses shared by the real-day tests: no test reaches the network.

``fixtures/live/`` holds verbatim Open-Meteo and OMIE responses downloaded on 2026-12-10
(Europe/Madrid) for yesterday (2026-12-09), today (2026-12-10, satellite published up to 15:00
UTC) and tomorrow (2026-12-11). One satellite response serves yesterday and today: the provider
answers both with the same request window.
"""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from vega.data.live_weather import FORECAST_URL, SATELLITE_ARCHIVE_URL, LiveDataUnavailableError
from vega.data.omie import parse_marginalpdbc

FIXTURES = Path(__file__).parent / "fixtures" / "live"
TODAY = date(2026, 12, 10)
NOW = datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC)
LAT, LON = 38.92, -6.34


def load_fixture(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    return data


def fake_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == SATELLITE_ARCHIVE_URL:
        return load_fixture("satellite_2026-12-10.json")
    if url == FORECAST_URL:
        if int(params["past_days"]) > 1:
            return load_fixture("forecast_observed_2026-12-09.json")
        if int(params["forecast_days"]) == 2:
            return load_fixture("forecast_today_2026-12-10.json")
        return load_fixture("forecast_scheduled_2026-12-11.json")
    raise AssertionError(f"unexpected URL {url}")


def fake_prices(day: date) -> pd.DataFrame:
    path = FIXTURES / f"marginalpdbc_{day.strftime('%Y%m%d')}.1"
    if not path.is_file():
        raise LiveDataUnavailableError(f"no OMIE file for {day}")
    return parse_marginalpdbc(path.read_text(encoding="latin-1"))
