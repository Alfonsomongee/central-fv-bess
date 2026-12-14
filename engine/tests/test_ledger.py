"""Tests for daily ledger, D-1 forecast archive and Supabase sync (ADR 0025)."""

from __future__ import annotations

import csv
import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any
from unittest.mock import Mock

import numpy as np
import pandas as pd

from vega.data.live_weather import FORECAST_URL, SATELLITE_ARCHIVE_URL, local_day_bounds_utc
from vega.data.omie import parse_marginalpdbc
from vega.registry.check import load_registry
from vega.sim.launch_day import LaunchDayOutput
from vega.sim.ledger import (
    LEDGER_COLUMNS,
    build_ledger_row,
    load_forecast_snapshot,
    save_forecast_snapshot,
    update_daily_ledger,
    upsert_ledger_supabase,
)
from vega.sim.real_day import run_real_days

FIXTURES = Path(__file__).parent / "fixtures" / "live"


def _fake_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == SATELLITE_ARCHIVE_URL:
        name = "satellite_2026-12-10.json"
    elif url == FORECAST_URL and int(params["past_days"]) > 1:
        name = "forecast_observed_2026-12-09.json"
    elif url == FORECAST_URL and int(params["forecast_days"]) == 2:
        name = "forecast_today_2026-12-10.json"
    else:
        name = "forecast_scheduled_2026-12-11.json"
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))  # type: ignore[no-any-return]


def _fake_prices(day: date) -> pd.DataFrame:
    raw = (FIXTURES / f"marginalpdbc_{day.strftime('%Y%m%d')}.1").read_text(encoding="latin-1")
    return parse_marginalpdbc(raw)


def _fast_simulate_day_stub(
    *,
    date_iso: str,
    prices_df: pd.DataFrame,
    sources: dict[str, Any],
    run_id: str | None = None,
    pv_forecast_ac_mw: np.ndarray | None = None,
    manifest_overrides: dict[str, Any] | None = None,
    **_kwargs: Any,
) -> LaunchDayOutput:
    """Fast deterministic stub avoiding 3 full pandapower loops during ledger tests."""
    reg = load_registry()
    t0, t1 = local_day_bounds_utc(date.fromisoformat(date_iso))
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left", name="timestamp_utc")
    n = len(idx)
    prices = prices_df.reindex(idx)["price_es_eur_per_mwh"].to_numpy(dtype=float)
    df = pd.DataFrame(
        {
            "p_pv_ac_available_mw": np.full(n, 20.0),
            "bess_temp_cell_c": np.full(n, 28.5),
            "price_es_eur_per_mwh": prices,
            "p_poi_mw": np.full(n, 18.0),
        },
        index=idx,
    )
    has_fc = pv_forecast_ac_mw is not None
    manifest: dict[str, Any] = {
        "run_id": run_id or f"vega-{date_iso}",
        "date": date_iso,
        "engine_version": "0.1.0",
        "registry_hash": reg.registry_hash,
        "topology_hash": "test-topo",
        "sources": sources,
        "kpis": {
            "pv_ac_generated_mwh": 480.0,
            "poi_net_export_mwh": 432.0,
            "bess_charged_mwh": 80.0,
            "bess_discharged_mwh": 70.4,
            "bess_equivalent_cycles": 0.2037,
            "plant_aux_mwh": 8.0,
            "price_min_eur_per_mwh": float(np.min(prices)),
            "price_max_eur_per_mwh": float(np.max(prices)),
            "pv_only_revenue_eur": 12000.0,
            "hybrid_revenue_eur": 15000.0,
            "bess_cycle_cost_eur": 704.0,
        },
        "ems": {
            "pv_forecast_mwh": float(np.sum(pv_forecast_ac_mw) * 0.25) if has_fc else None,
            "forecast_error_cost_eur": 250.0 if has_fc else None,
            # No grid losses, unlike kpis["pv_only_revenue_eur"]: same boundary as the strategies.
            "pv_only_revenue_eur": 12500.0,
            "strategies": {
                "fixed_rules": {"revenue_eur": 13500.0},
                "predictive_mpc": {"revenue_eur": 14750.0} if has_fc else None,
                "perfect_foresight": {"revenue_eur": 15000.0},
            },
        },
    }
    if manifest_overrides:
        manifest.update(manifest_overrides)
    return LaunchDayOutput(date_iso=date_iso, timeseries=df, manifest=manifest)


def test_ledger_idempotent_merge_and_forecast_snapshot(tmp_path: Path, monkeypatch: Any) -> None:
    monkeypatch.setattr("vega.sim.real_day.simulate_day", _fast_simulate_day_stub)
    history_dir = tmp_path / "history"
    out_dir = tmp_path / "out"
    run_real_days(
        out_dir=out_dir,
        cache_dir=tmp_path / "cache",
        history_dir=history_dir,
        now_utc=datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC),
        fetch=_fake_fetch,
        prices_for=_fake_prices,
    )

    ledger_json = json.loads((history_dir / "daily-ledger.json").read_text(encoding="utf-8"))
    assert ledger_json["schema_version"] == 1
    assert ledger_json["columns"] == list(LEDGER_COLUMNS)
    dates = [r["date_local"] for r in ledger_json["rows"]]
    assert dates == ["2026-12-09", "2026-12-10"]
    assert ledger_json["rows"][0]["day_kind"] == "observed"
    assert ledger_json["rows"][1]["day_kind"] == "today"
    assert ledger_json["rows"][1]["revenue_mpc_eur"] == 14750.0
    assert (history_dir / "days" / "2026-12-09.parquet").is_file()

    # D-1 scheduled forecast was archived for 2026-12-11 and reloads cleanly.
    fc_11 = load_forecast_snapshot("2026-12-11", history_dir)
    assert fc_11 is not None and len(fc_11) == 96

    # Trying to downgrade 2026-12-09 from observed -> today does not overwrite or duplicate.
    downgrade = dict(ledger_json["rows"][0], day_kind="today", revenue_perfect_eur=999999.0)
    _, csv_path = update_daily_ledger(history_dir, [downgrade])
    after = json.loads((history_dir / "daily-ledger.json").read_text(encoding="utf-8"))
    assert len(after["rows"]) == 2
    assert after["rows"][0]["day_kind"] == "observed"
    assert after["rows"][0]["revenue_perfect_eur"] != 999999.0

    with csv_path.open("r", encoding="utf-8") as f:
        csv_rows = list(csv.DictReader(f))
    assert [r["date_local"] for r in csv_rows] == ["2026-12-09", "2026-12-10"]


def test_supabase_upsert_skips_without_secrets_and_posts_with_secrets(
    monkeypatch: Any,
) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert upsert_ledger_supabase([{"date_local": "2026-12-09"}]) is False

    mock_resp = Mock()
    mock_post = Mock(return_value=mock_resp)
    monkeypatch.setattr("vega.sim.ledger.requests.post", mock_post)

    ok = upsert_ledger_supabase(
        [{"date_local": "2026-12-09", "revenue_perfect_eur": 1234.5}],
        supabase_url="https://example.supabase.co/",
        service_role_key="secret-role-key",
    )
    assert ok is True
    mock_post.assert_called_once()
    args, kwargs = mock_post.call_args
    assert args[0] == "https://example.supabase.co/rest/v1/daily_ledger?on_conflict=date_local"
    assert kwargs["headers"]["Prefer"] == "resolution=merge-duplicates"
    assert kwargs["headers"]["apikey"] == "secret-role-key"
    mock_resp.raise_for_status.assert_called_once()
    assert callable(build_ledger_row) and callable(save_forecast_snapshot)


def test_ledger_row_compares_every_revenue_on_the_ems_boundary() -> None:
    """The no-BESS figure must be measured where the strategy figures are (ADR 0025)."""
    output = _fast_simulate_day_stub(
        date_iso="2026-12-09", prices_df=_fake_prices(date(2026, 12, 9)), sources={}
    )
    row = build_ledger_row(output, day_kind="observed")
    assert row["pv_only_revenue_eur"] == 12500.0

    # Without an EMS comparison every revenue falls back to the power-flow KPIs together.
    del output.manifest["ems"]
    fallback = build_ledger_row(output, day_kind="observed")
    assert fallback["pv_only_revenue_eur"] == 12000.0
    assert fallback["revenue_rules_eur"] == 12000.0
