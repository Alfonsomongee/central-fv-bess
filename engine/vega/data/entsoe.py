"""ENTSO-E Transparency Platform: imbalance prices of the Spanish control area (17.1.G).

Request and response come from the official Postman documentation of the RESTful API
(``https://documenter.getpostman.com/view/7009892/2s93JtP3F6``, read 2026-12-17):

- base ``https://web-api.tp.entsoe.eu/api``; the token goes in the ``securityToken`` parameter;
- 17.1.G «Imbalance prices»: ``documentType=A85`` and ``controlArea_Domain``; ``periodStart`` and
  ``periodEnd`` as ``yyyyMMddHHmm`` (UTC); «Each request may cover a period of up to 1 year»;
- the answer is a ZIP of ``Balancing_MarketDocument`` XML files with ``TimeSeries`` / ``Period``
  (``timeInterval``, ``resolution``) / ``Point`` (``position``, ``imbalance_Price.amount``,
  ``imbalance_Price.category``).

Only prices: they are item #27 of ENTSO-E's CC BY 4.0 reuse list (docs/DATA_LICENSES.md). Day-ahead
prices are excluded from that list and are not requested here. ``10YES-REE------0`` is the EIC code
the same documentation uses for Spain.

References:
    [entsoe-tp] ENTSO-E Transparency Platform
"""

from __future__ import annotations

import io
import re
import time
import xml.etree.ElementTree as ET
import zipfile
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import pandas as pd
import requests

from vega.data.secrets import require_key

BASE_URL = "https://web-api.tp.entsoe.eu/api"
SPAIN_CONTROL_AREA = "10YES-REE------0"
IMBALANCE_PRICES = "A85"
KEY_ENV = "ENTSOE_API_KEY"
MAX_SPAN = timedelta(days=365)

Getter = Callable[[str, dict[str, str]], bytes]


class EntsoeError(RuntimeError):
    """The platform answered without a balancing document (the message never contains the token)."""


def _http_get(url: str, params: dict[str, str]) -> bytes:
    for attempt in range(4):
        try:
            resp = requests.get(url, params=params, timeout=120)
        except requests.RequestException as exc:
            # The URL carries the token: report the error type only, never the exception text.
            retryable = isinstance(exc, (requests.ConnectionError, requests.Timeout))
            if attempt == 3 or not retryable:
                raise EntsoeError(f"ENTSO-E unreachable: {type(exc).__name__}") from None
            time.sleep(2**attempt)
            continue
        if resp.status_code == 429 and attempt < 3:
            time.sleep(2 ** (attempt + 2))
            continue
        if resp.status_code >= 400:
            raise EntsoeError(f"ENTSO-E HTTP {resp.status_code}: {_reason(resp.content)}")
        return resp.content
    raise EntsoeError("ENTSO-E: retries exhausted")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _reason(raw: bytes) -> str:
    """Text of any ``text`` element in an XML answer (the error documents carry one)."""
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return ""
    return " ".join((el.text or "").strip() for el in root.iter() if _local(el.tag) == "text")


def _stamp(ts: datetime) -> str:
    return ts.astimezone(UTC).strftime("%Y%m%d%H%M")


_DURATION = re.compile(r"^PT(\d+)M$")


def resolution_minutes(text: str) -> int:
    match = _DURATION.match(text.strip())
    if not match:
        raise EntsoeError(f"unsupported resolution {text!r}")
    return int(match.group(1))


def _child(el: ET.Element, name: str) -> ET.Element | None:
    for sub in el:
        if _local(sub.tag) == name:
            return sub
    return None


def _text(el: ET.Element, name: str) -> str:
    sub = _child(el, name)
    if sub is None or sub.text is None:
        raise EntsoeError(f"missing <{name}>")
    return sub.text.strip()


def xml_documents(raw: bytes) -> list[bytes]:
    """The XML files of a ZIP answer, or the answer itself when it is plain XML."""
    if raw[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            return [zf.read(name) for name in sorted(zf.namelist()) if name.endswith(".xml")]
    return [raw]


def parse_imbalance_prices(doc: bytes) -> pd.DataFrame:
    """One ``Balancing_MarketDocument`` -> rows of ``interval_start_utc``, price and category."""
    root = ET.fromstring(doc)
    if _local(root.tag) != "Balancing_MarketDocument":
        raise EntsoeError(f"no balancing document ({_local(root.tag)}): {_reason(doc)}")
    rows: list[dict[str, object]] = []
    for series in (el for el in root if _local(el.tag) == "TimeSeries"):
        currency = _child(series, "currency_Unit.name")
        unit = _child(series, "price_Measure_Unit.name")
        for period in (el for el in series if _local(el.tag) == "Period"):
            interval = _child(period, "timeInterval")
            if interval is None:
                raise EntsoeError("missing <timeInterval>")
            start = pd.Timestamp(_text(interval, "start"))
            step = pd.Timedelta(minutes=resolution_minutes(_text(period, "resolution")))
            for point in (el for el in period if _local(el.tag) == "Point"):
                position = int(_text(point, "position"))
                category = _child(point, "imbalance_Price.category")
                rows.append(
                    {
                        "interval_start_utc": start + (position - 1) * step,
                        "resolution_min": int(step.total_seconds() // 60),
                        "price_eur_per_mwh": float(_text(point, "imbalance_Price.amount")),
                        "category": category.text.strip()
                        if category is not None and category.text
                        else "",
                        "currency": currency.text if currency is not None else "",
                        "unit": unit.text if unit is not None else "",
                    }
                )
    return pd.DataFrame(rows)


def fetch_imbalance_prices(
    start_utc: datetime,
    end_utc: datetime,
    control_area: str = SPAIN_CONTROL_AREA,
    get: Getter = _http_get,
) -> pd.DataFrame:
    """Imbalance prices of ``control_area`` in ``[start_utc, end_utc)``, one request per year."""
    token = require_key(KEY_ENV)
    frames: list[pd.DataFrame] = []
    cur = start_utc
    while cur < end_utc:
        nxt = min(end_utc, cur + MAX_SPAN)
        params = {
            "securityToken": token,
            "documentType": IMBALANCE_PRICES,
            "controlArea_Domain": control_area,
            "periodStart": _stamp(cur),
            "periodEnd": _stamp(nxt),
        }
        for doc in xml_documents(get(BASE_URL, params)):
            frames.append(parse_imbalance_prices(doc))
        cur = nxt
    if not frames:
        return pd.DataFrame()
    out = pd.concat(frames, ignore_index=True)
    return out.sort_values(["interval_start_utc", "category"]).reset_index(drop=True)
