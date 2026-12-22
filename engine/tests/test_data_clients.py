"""OMIE and Open-Meteo clients use the common HTTP policy (A8): scripted answers, no waiting."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest
import requests

from vega.data import http
from vega.data.omie import fetch_omie_day
from vega.data.weather import fetch_open_meteo_hourly

FIXTURES = Path(__file__).parent / "fixtures" / "live"
OMIE_TEXT = (FIXTURES / "marginalpdbc_20261209.1").read_bytes()


def _response(status: int, body: bytes = b"") -> requests.Response:
    resp = requests.Response()
    resp.status_code = status
    resp._content = body
    return resp


@pytest.fixture
def scripted(monkeypatch: pytest.MonkeyPatch) -> list[Any]:
    """Queue of answers for ``requests.request``; waits are recorded, not slept."""
    script: list[Any] = []

    def send(method: str, url: str, **kwargs: Any) -> requests.Response:
        item = script.pop(0)
        if isinstance(item, Exception):
            raise item
        assert kwargs["headers"]["User-Agent"] == http.user_agent()
        assert isinstance(item, requests.Response)
        return item

    monkeypatch.setattr(requests, "request", send)
    monkeypatch.setattr(http.time, "sleep", lambda _s: None)
    return script


def test_omie_survives_a_transient_failure(scripted: list[Any], tmp_path: Path) -> None:
    scripted += [_response(503), requests.ReadTimeout("slow"), _response(200, OMIE_TEXT)]
    prices = fetch_omie_day(date(2026, 12, 9), cache_dir=tmp_path)
    assert len(prices) == 96
    assert scripted == []


def test_omie_does_not_cache_a_page_that_is_not_the_file(
    scripted: list[Any], tmp_path: Path
) -> None:
    scripted += [_response(200, b"<html>not yet</html>")]
    with pytest.raises(ValueError, match="MARGINALPDBC"):
        fetch_omie_day(date(2026, 12, 9), cache_dir=tmp_path)
    assert list((tmp_path / "omie").iterdir()) == []


def test_the_weather_archive_survives_a_rate_limit(scripted: list[Any], tmp_path: Path) -> None:
    payload = {
        "utc_offset_seconds": 0,
        "elevation": 210.0,
        "hourly": {
            "time": ["2026-12-09T01:00"],
            "shortwave_radiation": [0],
            "direct_normal_irradiance": [0],
            "diffuse_radiation": [0],
            "temperature_2m": [8.0],
            "wind_speed_10m": [1.0],
        },
    }
    scripted += [_response(429), _response(200, json.dumps(payload).encode())]
    df, elevation_m = fetch_open_meteo_hourly(
        latitude_deg=38.92,
        longitude_deg=-6.34,
        start_date=date(2026, 12, 9),
        end_date=date(2026, 12, 9),
        cache_dir=tmp_path,
    )
    assert len(df) == 1
    assert elevation_m == 210.0
