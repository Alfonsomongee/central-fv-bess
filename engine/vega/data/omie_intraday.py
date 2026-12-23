"""OMIE intraday auctions (IDA): marginal price of Spain, by quarters of an hour (ADR 0047).

``marginalpibc_YYYYMMDDSS.1`` has the delivery day and the auction (``SS`` = 01, 02 or 03). The rows
are ``YYYY;MM;DD;PERIOD;PRICE_PT;PRICE_ES;``, the same columns as the day-ahead file; the order was
checked on 2026-12-23 against the labelled page of OMIE for 2026-12-15, auction 1
(https://www.omie.es/es/market-results/daily/ida-market/intraday-price-by-session).

The first two auctions cover the whole day and the third one its second half, from 12:00 local time.
OMIE publishes the files of a delivery day in the early hours of the next one.

References:
    [omie-marginal] ficheros marginalpibc
"""

from __future__ import annotations

from datetime import date
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from vega.data.live_weather import MADRID_TZ, local_day_bounds_utc

OMIE_MARGINALPIBC_URL = (
    "https://www.omie.es/es/file-download?parents=marginalpibc&filename=marginalpibc_{ymd}{ss}.1"
)
AUCTIONS: tuple[int, ...] = (1, 2, 3)
_HEADER = "MARGINALPIBC"
_NOON = 12


def intraday_url(day: date, auction: int) -> str:
    return OMIE_MARGINALPIBC_URL.format(ymd=day.strftime("%Y%m%d"), ss=f"{auction:02d}")


def _periods_of(day: date, auction: int, tz: ZoneInfo) -> tuple[pd.DatetimeIndex, range]:
    start, end = local_day_bounds_utc(day, tz)
    quarters = pd.date_range(start, end, freq="15min", inclusive="left", name="timestamp_utc")
    last_auction = auction == AUCTIONS[-1]
    first = int(np.argmax(quarters.tz_convert(tz).hour >= _NOON)) + 1 if last_auction else 1
    return quarters, range(first, len(quarters) + 1)


def parse_marginalpibc(
    text: str, day: date, auction: int, *, tz: ZoneInfo = MADRID_TZ
) -> pd.Series:
    """Price of Spain in every quarter of local ``day``; NaN in the ones the auction leaves out.

    Raises ``ValueError`` if the file is of another day or lacks any quarter of its auction.
    """
    if not text.lstrip().startswith(_HEADER):
        raise ValueError(f"missing {_HEADER} header")
    prices: dict[int, float] = {}
    for raw in text.splitlines()[1:]:
        line = raw.strip()
        if not line or line == "*":
            continue
        year, month, dom, period, _price_pt, price_es = line.rstrip(";").split(";")
        if date(int(year), int(month), int(dom)) != day:
            raise ValueError(f"row of {year}-{month}-{dom} in the file of {day}")
        if int(period) in prices:
            raise ValueError(f"period {period} is repeated")
        prices[int(period)] = float(price_es)
    quarters, expected = _periods_of(day, auction, tz)
    if sorted(prices) != list(expected):
        raise ValueError(
            f"auction {auction} of {day}: {len(prices)} periods, expected "
            f"{expected.start} to {expected.stop - 1}"
        )
    values = [prices.get(i, float("nan")) for i in range(1, len(quarters) + 1)]
    return pd.Series(values, index=quarters, name="price_es_eur_per_mwh")
