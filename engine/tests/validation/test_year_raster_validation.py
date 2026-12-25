"""The year by quarters of an hour adds up to its daily table (VALIDATION §2.7, ADR 0047)."""

from __future__ import annotations

import copy
import gzip
import hashlib
import json
import sys
from datetime import date
from typing import Any

import numpy as np
import pandas as pd
import pytest

from vega.data.live_weather import local_day_bounds_utc
from vega.defaults import DEFAULT_RUNS_DIR
from vega.sim.year_raster import (
    NODATA,
    RASTER_BIN,
    RASTER_JSON,
    SIGNALS,
    day_gaps,
    decode,
    encode,
    pack_year,
    quantise,
    raster_problems,
    simulate_published_year,
)

SPRING, AUTUMN = "2026-03-29", "2026-10-25"
MAX_GZIP_BYTES = 250_000

# ADR 0013 §2: where the year was published the repetition is exact. On another platform the MILP
# may choose the other of two schedules worth the same, and only that may differ.
PUBLISHED_ON = "win32"
#: Weights that break the ties of a megawatt hour moved in time (``optimize_arbitrage``), in €/MWh.
TIE_EUR_PER_MWH = 1e-3 + 1e-5
#: The same energy in other quarters warms the cell a little more or less.
TIE_TEMP_C = 0.1
TIED_DAYS = 3


def _json(name: str) -> dict[str, Any]:
    doc: dict[str, Any] = json.loads((DEFAULT_RUNS_DIR / name).read_text(encoding="utf-8"))
    return doc


@pytest.fixture(scope="module")
def year() -> dict[str, Any]:
    return _json("year.json")


@pytest.fixture(scope="module")
def header() -> dict[str, Any]:
    return _json(RASTER_JSON)


@pytest.fixture(scope="module")
def packed() -> bytes:
    return (DEFAULT_RUNS_DIR / RASTER_BIN).read_bytes()


def test_every_day_adds_up_to_the_published_table(
    header: dict[str, Any], packed: bytes, year: dict[str, Any]
) -> None:
    assert list(raster_problems(header, packed, year)) == []
    assert len(packed) < MAX_GZIP_BYTES
    assert header["registry_hash"] == year["manifest"]["registry_hash"]


def test_the_annual_totals_are_the_published_ones(
    header: dict[str, Any], packed: bytes, year: dict[str, Any]
) -> None:
    values = {k: np.concatenate(v) for k, v in decode(gzip.decompress(packed), header).items()}
    assert {len(v) for v in values.values()} == {35_040}
    kpis = year["manifest"]["kpis"]
    hours = len(values["p_pv_mw"]) / 4
    bound = {s["key"]: hours * s["scale"] / 2 for s in header["signals"]}
    available = (values["p_pv_mw"] + values["p_pv_curtailed_mw"]).sum() / 4
    assert available == pytest.approx(
        kpis["pv_ac_available_gwh"] * 1000,
        abs=bound["p_pv_mw"] + bound["p_pv_curtailed_mw"] + 0.5,
    )
    discharged = values["p_bess_mw"].clip(min=0.0).sum() / 4
    assert discharged == pytest.approx(
        kpis["bess_discharged_gwh"] * 1000, abs=bound["p_bess_mw"] + 0.5
    )


def test_the_error_is_never_above_half_a_step(header: dict[str, Any]) -> None:
    for signal in header["signals"]:
        assert signal["max_error"] <= signal["scale"] / 2
    # The prices of OMIE have two decimals: they are exact.
    assert header["signals"][0]["max_error"] == 0.0


def test_the_days_whose_clock_changes(header: dict[str, Any], packed: bytes) -> None:
    spring, autumn = header["time"]["dst_days"]
    assert (spring["date_local"], spring["quarters"]) == (SPRING, 92)
    assert (autumn["date_local"], autumn["quarters"]) == (AUTUMN, 100)
    raster = np.frombuffer(gzip.decompress(packed), dtype="<i2").reshape(header["binary"]["shape"])
    empty = np.argwhere(raster[0] == NODATA).tolist()
    assert empty == [[spring["day_index"], c] for c in (8, 9, 10, 11)]
    assert spring["second_pass"] is None
    assert {len(v) for v in autumn["second_pass"].values()} == {4}


def test_a_year_goes_and_comes_back_in_the_order_of_time() -> None:
    start, end = date(2026, 3, 28), date(2026, 10, 26)
    index = pd.date_range(
        local_day_bounds_utc(start)[0], local_day_bounds_utc(end)[1], freq="15min", inclusive="left"
    )
    rng = np.random.default_rng(47)
    quarters = pd.DataFrame(
        {s.key: rng.uniform(-300.0, 300.0, len(index)) for s in SIGNALS}, index=index
    )
    raster, dst_days, errors = encode(quarters, start, end)
    header = {
        "binary": {"shape": list(raster.shape), "nodata": NODATA},
        "time": {"dst_days": dst_days},
        "signals": [{"key": s.key, "scale": s.scale, "offset": 0.0} for s in SIGNALS],
    }
    back = decode(raster.tobytes(), header)
    for s in SIGNALS:
        error = np.abs(np.concatenate(back[s.key]) - quarters[s.key].to_numpy())
        assert error.max() <= s.scale / 2 + 1e-9
        assert error.max() == pytest.approx(errors[s.key], abs=1e-9)
    # Noon of a summer day (UTC+2) is column 48.
    noon = quarters.loc[pd.Timestamp("2026-07-01T10:00Z"), "p_bess_mw"]
    row = (date(2026, 7, 1) - start).days
    assert raster[2, row, 48] == round(float(noon) * 100)


def test_what_does_not_fit_is_refused() -> None:
    for value in (328.0, float("nan")):
        with pytest.raises(ValueError, match="does not fit"):
            quantise(np.array([0.0, value]), SIGNALS[0])


def test_a_changed_quarter_is_found(
    header: dict[str, Any], packed: bytes, year: dict[str, Any]
) -> None:
    raw = bytearray(gzip.decompress(packed))
    assert "not a gzip" in next(raster_problems(header, bytes(raw), year))
    at = 2 * (2 * 365 * 96 + 100 * 96 + 48)  # battery, day 100, noon
    raw[at : at + 2] = (9000).to_bytes(2, "little", signed=True)
    changed = gzip.compress(bytes(raw))
    assert "not the ones of the header" in next(raster_problems(header, changed, year))
    lying = copy.deepcopy(header)
    lying["binary"]["raw_sha256"] = hashlib.sha256(raw).hexdigest()
    assert any(year["dates"][100] in p for p in raster_problems(lying, changed, year))


@pytest.mark.heavy
def test_the_year_simulated_again_gives_the_published_raster(
    header: dict[str, Any], packed: bytes
) -> None:
    published, sim = simulate_published_year()
    gaps = day_gaps(published, sim)
    again, repacked = pack_year(published, sim)
    for key in ("registry_hash", "year", "time"):
        assert again[key] == header[key]
    if sys.platform == PUBLISHED_ON:
        assert gaps == []
        assert again["signals"] == header["signals"]
        assert gzip.decompress(repacked) == gzip.decompress(packed)
        return
    row = {day: i for i, day in enumerate(published["dates"])}
    for g in gaps:
        table, i = published["days"], row[g.day]
        moved = table["bess_charged_mwh"][i] + table["bess_discharged_mwh"][i]
        bound = {"revenue_eur": TIE_EUR_PER_MWH * moved, "bess_temp_cell_max_c": TIE_TEMP_C}
        assert g.gap <= bound.get(g.column, 0.0), str(g)
    here, there = decode(gzip.decompress(repacked), again), decode(gzip.decompress(packed), header)
    other = {
        day
        for s in SIGNALS
        for day, i in row.items()
        if np.abs(here[s.key][i] - there[s.key][i]).max() > s.scale * 1.5
    }
    assert len(other | {g.day for g in gaps}) <= TIED_DAYS, sorted(other)
