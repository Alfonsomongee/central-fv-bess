"""Validation-source clients (ADR 0040): parsing and request shape, offline (no keys or network)."""

from __future__ import annotations

import io
import itertools
import json
import math
import zipfile
from datetime import UTC, date, datetime
from pathlib import Path

import pytest

from vega.data import aemet, cams_radiation, entsoe
from vega.data.secrets import MissingKeyError, load_dotenv, require_key


def test_require_key_names_the_variable_not_the_value(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AEMET_API_KEY", raising=False)
    with pytest.raises(MissingKeyError, match="AEMET_API_KEY"):
        require_key("AEMET_API_KEY")


def test_load_dotenv_fills_only_missing_requested_names(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    env = tmp_path / ".env"
    env.write_text('# c\nENTSOE_API_KEY="abc"\nOTHER=x\nAEMET_API_KEY=keep\n', "utf-8")
    monkeypatch.delenv("ENTSOE_API_KEY", raising=False)
    monkeypatch.delenv("OTHER", raising=False)
    monkeypatch.setenv("AEMET_API_KEY", "already")
    load_dotenv(env, ["ENTSOE_API_KEY", "AEMET_API_KEY"])
    assert require_key("ENTSOE_API_KEY") == "abc"
    assert require_key("AEMET_API_KEY") == "already"
    import os

    assert "OTHER" not in os.environ


# --------------------------------------------------------------------------------------- AEMET
def test_aemet_two_step_flow_and_decimal_comma(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AEMET_API_KEY", "k")
    calls: list[tuple[str, dict[str, str]]] = []
    records = [
        {"fecha": "2026-05-26", "tmed": "24,3", "tmax": "31,0", "tmin": "17,6", "prec": "Ip"},
        {"fecha": "2026-05-25", "tmed": "22,1", "tmax": "29,4", "tmin": "15,0", "prec": "0,0"},
    ]
    meta = {"campos": [{"id": f} for f in ("fecha", "tmed", "tmax", "tmin", "prec")]}

    def get(url: str, headers: dict[str, str]) -> bytes:
        calls.append((url, headers))
        if url.startswith(aemet.BASE_URL + "/api/"):
            body = {
                "descripcion": "exito",
                "estado": 200,
                "datos": "https://opendata.aemet.es/opendata/sh/d",
                "metadatos": "https://opendata.aemet.es/opendata/sh/m",
            }
            return json.dumps(body).encode()
        return json.dumps(records if url.endswith("/d") else meta).encode("latin-1")

    df, got_meta = aemet.fetch_daily("4410X", date(2026, 5, 25), date(2026, 5, 26), get=get)
    assert calls[0][0].endswith(
        "/fechaini/2026-05-25T00:00:00UTC/fechafin/2026-05-26T00:00:00UTC/estacion/4410X"
    )
    assert calls[0][1]["api_key"] == "k"
    assert list(df["temp_mean_c"]) == [22.1, 24.3]
    assert math.isnan(df["precip_mm"].iloc[1])  # "Ip" is a code, not a number
    assert aemet.missing_fields(got_meta) == {"sol"}


def test_aemet_error_state_raises_without_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AEMET_API_KEY", "secret-value")

    def get(url: str, headers: dict[str, str]) -> bytes:
        return json.dumps({"descripcion": "No hay datos", "estado": 404}).encode()

    with pytest.raises(aemet.AemetError) as exc:
        aemet.fetch_daily("4410X", date(2026, 1, 1), date(2026, 1, 2), get=get)
    assert "secret-value" not in str(exc.value)


def test_aemet_chunks_cover_range_without_overlap() -> None:
    parts = aemet.chunks(date(2026, 1, 1), date(2026, 3, 15))
    assert parts[0] == (date(2026, 1, 1), date(2026, 1, 31))
    assert parts[-1][1] == date(2026, 3, 15)
    assert all(b[0] > a[1] for a, b in itertools.pairwise(parts))


def test_aemet_nearest_station_reads_dms_coordinates() -> None:
    inventory = [
        {"indicativo": "far", "latitud": "432200N", "longitud": "080000W"},
        {"indicativo": "near", "latitud": "385400N", "longitud": "062000W"},
    ]
    assert aemet.parse_coordinate("385400N") == pytest.approx(38.9)
    assert aemet.parse_coordinate("0062000W") == pytest.approx(-6.3333333)
    assert aemet.nearest_station(inventory, 38.9, -6.34)["indicativo"] == "near"


# ------------------------------------------------------------------------------------ ENTSO-E
_PRICES_XML = b"""<?xml version="1.0" encoding="UTF-8"?>
<Balancing_MarketDocument xmlns="urn:iec62325.351:tc57wg16:451-6:balancingdocument:4:4">
  <type>A85</type>
  <TimeSeries>
    <businessType>A19</businessType>
    <currency_Unit.name>EUR</currency_Unit.name>
    <price_Measure_Unit.name>MWH</price_Measure_Unit.name>
    <Period>
      <timeInterval><start>2026-05-25T22:00Z</start><end>2026-05-25T22:30Z</end></timeInterval>
      <resolution>PT15M</resolution>
      <Point><position>1</position><imbalance_Price.amount>146.16</imbalance_Price.amount>
        <imbalance_Price.category>A04</imbalance_Price.category></Point>
      <Point><position>2</position><imbalance_Price.amount>-3.5</imbalance_Price.amount>
        <imbalance_Price.category>A04</imbalance_Price.category></Point>
    </Period>
  </TimeSeries>
</Balancing_MarketDocument>"""


def _zip(*docs: bytes) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for i, doc in enumerate(docs):
            zf.writestr(f"{i:03d}-IMBALANCE_PRICES.xml", doc)
    return buf.getvalue()


def test_entsoe_request_and_zip_parsing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENTSOE_API_KEY", "tok")
    seen: list[dict[str, str]] = []

    def get(url: str, params: dict[str, str]) -> bytes:
        assert url == entsoe.BASE_URL
        seen.append(params)
        return _zip(_PRICES_XML)

    start = datetime(2026, 5, 25, 22, tzinfo=UTC)
    df = entsoe.fetch_imbalance_prices(start, datetime(2026, 5, 26, 22, tzinfo=UTC), get=get)
    assert seen[0]["documentType"] == "A85"
    assert seen[0]["controlArea_Domain"] == "10YES-REE------0"
    assert seen[0]["periodStart"] == "202605252200"
    assert seen[0]["securityToken"] == "tok"
    assert list(df["price_eur_per_mwh"]) == [146.16, -3.5]
    assert df["interval_start_utc"].iloc[1] == datetime(2026, 5, 25, 22, 15, tzinfo=UTC)
    assert set(df["category"]) == {"A04"}


def test_entsoe_splits_requests_at_one_year(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENTSOE_API_KEY", "tok")
    n = 0

    def get(url: str, params: dict[str, str]) -> bytes:
        nonlocal n
        n += 1
        return _PRICES_XML

    entsoe.fetch_imbalance_prices(
        datetime(2024, 1, 1, tzinfo=UTC), datetime(2026, 1, 2, tzinfo=UTC), get=get
    )
    assert n == 3


def test_entsoe_error_document_is_reported() -> None:
    ack = b"""<Acknowledgement_MarketDocument xmlns="urn:x"><Reason><code>999</code>
      <text>No matching data found</text></Reason></Acknowledgement_MarketDocument>"""
    with pytest.raises(entsoe.EntsoeError, match="No matching data found"):
        entsoe.parse_imbalance_prices(ack)


# --------------------------------------------------------------------------------------- CAMS
def test_cams_request_matches_the_form() -> None:
    req = cams_radiation.build_request(38.9, -6.34, date(2026, 5, 26), date(2026, 5, 27))
    assert req == {
        "sky_type": "observed_cloud",
        "location": {"longitude": -6.34, "latitude": 38.9},
        "altitude": ["-999"],
        "date": ["2026-05-26/2026-05-27"],
        "time_step": "15minute",
        "time_reference": "universal_time",
        "data_format": "csv",
    }


def test_cams_csv_converts_wh_per_step_to_mean_irradiance() -> None:
    text = (
        "# Title: CAMS radiation service\n"
        "# Observation period;TOA;Clear sky GHI;Clear sky BHI;Clear sky DHI;Clear sky BNI;"
        "GHI;BHI;DHI;BNI;Reliability\n"
        "2026-05-26T11:45:00.0/2026-05-26T12:00:00.0;340;250;200;50;230;225;180;45;210;1\n"
    )
    df = cams_radiation.parse_csv(text)
    assert df["interval_start_utc"].iloc[0].isoformat() == "2026-05-26T11:45:00+00:00"
    assert df["ghi_w_per_m2"].iloc[0] == pytest.approx(900.0)
    assert df["dni_w_per_m2"].iloc[0] == pytest.approx(840.0)


def test_cams_csv_with_other_columns_fails_loudly() -> None:
    with pytest.raises(cams_radiation.CamsError, match="missing"):
        cams_radiation.parse_csv("# a;b\n1;2\n")


def test_aemet_refuses_to_send_the_key_elsewhere(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AEMET_API_KEY", "k")
    sent: list[str] = []

    def get(url: str, headers: dict[str, str]) -> bytes:
        sent.append(url)
        body = {"estado": 200, "datos": "https://evil.example/d", "metadatos": None}
        return json.dumps(body).encode()

    with pytest.raises(aemet.AemetError, match="refusing"):
        aemet.fetch_daily("4410X", date(2026, 1, 1), date(2026, 1, 2), get=get)
    assert all(u.startswith(aemet.BASE_URL) for u in sent)


def test_entsoe_errors_never_contain_the_token(monkeypatch: pytest.MonkeyPatch) -> None:
    import requests

    token = "tok-SECRET-123"

    def boom(*args: object, **kwargs: object) -> object:
        raise requests.exceptions.InvalidURL(f"bad url ...?securityToken={token}")

    monkeypatch.setattr(entsoe.requests, "get", boom)
    with pytest.raises(entsoe.EntsoeError) as exc:
        entsoe._http_get(entsoe.BASE_URL, {"securityToken": token})
    assert token not in str(exc.value)
    assert exc.value.__cause__ is None and exc.value.__suppress_context__
