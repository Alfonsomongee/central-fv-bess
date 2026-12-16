"""OMIE day-ahead electricity market prices (Spain zone, 15-minute resolution).

Downloads and parses OMIE public ``marginalpdbc_YYYYMMDD.1`` files.
Verified column layout (against OMIE labeled ``INT_PBC_EV_H_1`` on split day 2026-04-12):
``YYYY;MM;DD;PERIOD;PRICE_PT_EUR_MWH;PRICE_ES_EUR_MWH;``.
Column index 4 is Portugal and column index 5 is Spain.

References:
    [omie-marginal] ficheros marginalpdbc
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd
import requests

MADRID_TZ = ZoneInfo("Europe/Madrid")
OMIE_MARGINALPDBC_URL = (
    "https://www.omie.es/es/file-download?parents=marginalpdbc&filename=marginalpdbc_{ymd}.1"
)
_USER_AGENT = "vega-del-guadiana-sim/0.0.0 (+https://github.com/Alfonsomongee/central-fv-bess)"


def parse_marginalpdbc(text: str, *, tz: ZoneInfo = MADRID_TZ) -> pd.DataFrame:
    """Parse one OMIE ``marginalpdbc_YYYYMMDD.1`` file into a UTC-indexed 15-minute DataFrame.

    Handles Spain DST transitions (92 quarters on spring 23 h day, 96 on normal days,
    100 on autumn 25 h day) by constructing the UTC grid between consecutive local midnights.
    """
    rows: list[tuple[date, int, float, float]] = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("MARGINALPDBC") or line == "*":
            continue
        parts = [p.strip() for p in line.split(";") if p.strip() != ""]
        if len(parts) < 6 or not parts[0].isdigit():
            continue
        day = date(int(parts[0]), int(parts[1]), int(parts[2]))
        period = int(parts[3])
        price_pt = float(parts[4].replace(",", "."))
        price_es = float(parts[5].replace(",", "."))
        rows.append((day, period, price_pt, price_es))

    if not rows:
        raise ValueError("OMIE marginalpdbc file contains no price rows")

    day = rows[0][0]
    if any(r[0] != day for r in rows):
        raise ValueError(f"OMIE marginalpdbc file mixes multiple dates (first: {day})")

    rows.sort(key=lambda r: r[1])
    periods = [r[1] for r in rows]
    expected_periods = list(range(1, len(rows) + 1))
    if periods != expected_periods:
        raise ValueError(f"Non-contiguous OMIE periods on {day}: got {periods[:5]}..{periods[-3:]}")

    start_utc = datetime(day.year, day.month, day.day, 0, 0, tzinfo=tz).astimezone(UTC)
    next_day = day + timedelta(days=1)
    end_utc = datetime(next_day.year, next_day.month, next_day.day, 0, 0, tzinfo=tz).astimezone(UTC)
    timestamps = pd.date_range(start_utc, end_utc, freq="15min", inclusive="left")
    if len(timestamps) != len(rows):
        raise ValueError(
            f"OMIE {day}: expected {len(timestamps)} 15-min intervals for local day, "
            f"got {len(rows)} rows"
        )

    return pd.DataFrame(
        {
            "period_index": periods,
            "price_pt_eur_per_mwh": [r[2] for r in rows],
            "price_es_eur_per_mwh": [r[3] for r in rows],
        },
        index=pd.DatetimeIndex(timestamps, name="timestamp_utc"),
    )


def fetch_omie_day(
    day: date,
    *,
    cache_dir: Path,
    session: requests.Session | None = None,
    refresh: bool = False,
    timeout_s: float = 20.0,  # literal-ok: HTTP timeout
) -> pd.DataFrame:
    """Fetch (or read from local gitignored cache) one day of OMIE 15-min Spain prices."""
    ymd = day.strftime("%Y%m%d")
    omie_dir = cache_dir / "omie"
    omie_dir.mkdir(parents=True, exist_ok=True)
    cached = omie_dir / f"marginalpdbc_{ymd}.1"

    if cached.is_file() and not refresh:
        text = cached.read_text(encoding="latin-1")
    else:
        url = OMIE_MARGINALPDBC_URL.format(ymd=ymd)
        client = session or requests.Session()
        resp = client.get(url, headers={"User-Agent": _USER_AGENT}, timeout=timeout_s)
        resp.raise_for_status()
        text = resp.content.decode("latin-1")
        if "MARGINALPDBC" not in text:
            raise ValueError(f"Unexpected response from OMIE for {day}: missing MARGINALPDBC")
        cached.write_text(text, encoding="latin-1")

    return parse_marginalpdbc(text)


def fetch_omie_range(
    start_date: date,
    end_date: date,
    *,
    cache_dir: Path,
    refresh: bool = False,
) -> pd.DataFrame:
    """Fetch inclusive date range ``[start_date, end_date]`` of OMIE 15-min prices."""
    if end_date < start_date:
        raise ValueError(f"end_date {end_date} < start_date {start_date}")

    frames: list[pd.DataFrame] = []
    with requests.Session() as session:
        cur = start_date
        while cur <= end_date:
            frames.append(
                fetch_omie_day(cur, cache_dir=cache_dir, session=session, refresh=refresh)
            )
            cur += timedelta(days=1)

    return pd.concat(frames).sort_index()
