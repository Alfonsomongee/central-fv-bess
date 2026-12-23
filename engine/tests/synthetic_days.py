"""Random but repeatable days of prices, sun and temperature for the dispatch tests."""

from __future__ import annotations

import numpy as np


def synthetic_day(
    rng: np.random.Generator, *, price_low: float, price_high: float, sun: float
) -> dict[str, np.ndarray]:
    quarters = np.arange(96)
    price = np.repeat(rng.uniform(price_low, price_high, 24), 4)
    bell = (
        np.clip(np.sin((quarters - 28) / 40 * np.pi), 0.0, None)
        * (quarters >= 28)
        * (quarters < 68)
    )
    available = np.minimum(sun * bell * rng.uniform(0.6, 1.0, 96), 135.0)
    return {
        "prices_eur_per_mwh": price,
        "pv_actual_ac_mw": available,
        "pv_forecast_ac_mw": available * rng.uniform(0.5, 1.5, 96),
        "temp_air_c": rng.uniform(5.0, 38.0, 96),
    }
