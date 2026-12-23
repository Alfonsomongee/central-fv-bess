"""Files of the intraday auctions of OMIE, as downloaded on 2026-12-23 (VALIDATION §2.14)."""

from __future__ import annotations

from datetime import date

import pandas as pd
import pytest
from live_fixtures import FIXTURES

from vega.data.live_weather import local_day_bounds_utc
from vega.data.omie_intraday import intraday_url, parse_marginalpibc

DAY = date(2026, 12, 22)
AUTUMN, SPRING = date(2026, 10, 25), date(2026, 3, 29)


def _text(day: date, auction: int) -> str:
    name = f"marginalpibc_{day:%Y%m%d}{auction:02d}.1"
    return (FIXTURES / name).read_text(encoding="latin-1")


def test_the_address_has_the_day_and_the_auction() -> None:
    assert intraday_url(DAY, 3).endswith("filename=marginalpibc_2026122203.1")


@pytest.mark.parametrize(
    ("day", "auction", "quarters", "covered"),
    [
        (DAY, 1, 96, 96),
        (DAY, 2, 96, 96),
        (DAY, 3, 96, 48),
        (AUTUMN, 1, 100, 100),
        (AUTUMN, 2, 100, 100),
        (AUTUMN, 3, 100, 48),
        (SPRING, 1, 92, 92),
        (SPRING, 3, 92, 48),
    ],
)
def test_the_quarters_of_each_auction(day: date, auction: int, quarters: int, covered: int) -> None:
    price = parse_marginalpibc(_text(day, auction), day, auction)
    start, end = local_day_bounds_utc(day)
    assert (price.index[0], price.index[-1]) == (start, end - pd.Timedelta(minutes=15))
    assert (len(price), int(price.notna().sum())) == (quarters, covered)
    if auction == 3:
        first = price.first_valid_index()
        assert first is not None
        assert first.tz_convert("Europe/Madrid").strftime("%H:%M") == "12:00"


def test_the_price_is_the_one_of_spain_and_is_not_altered() -> None:
    lines = [line.split(";") for line in _text(DAY, 1).splitlines() if line.startswith("2026")]
    price = parse_marginalpibc(_text(DAY, 1), DAY, 1)
    assert price.tolist() == [float(line[5]) for line in lines]
    # The file writes numbers below one without their zero.
    text = _text(DAY, 1).replace(f";{lines[4][4]};{lines[4][5]};", ";1.00;-.81;", 1)
    assert -0.81 in parse_marginalpibc(text, DAY, 1).tolist()


def _without(text: str, period: int) -> str:
    return "\n".join(line for line in text.splitlines() if f";22;{period};" not in line)


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("<!DOCTYPE html><html></html>", "missing MARGINALPIBC"),
        (_text(SPRING, 1), "in the file of 2026-12-22"),
        (_without(_text(DAY, 1), 40), "95 periods, expected 1 to 96"),
        (_text(DAY, 3), "48 periods, expected 1 to 96"),
        (_text(DAY, 1).replace(";22;2;", ";22;1;"), "period 1 is repeated"),
    ],
)
def test_a_file_that_is_not_the_one_asked_for_is_refused(text: str, said: str) -> None:
    with pytest.raises(ValueError, match=said):
        parse_marginalpibc(text, DAY, 1)
