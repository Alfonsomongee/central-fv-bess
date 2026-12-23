"""Curtailment by technical restrictions, ERNI scenario (ADR 0029, VALIDATION §2.8).

Every monthly figure here is made up: no test depends on what Red Electrica publishes.
"""

from __future__ import annotations

import hashlib
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from shared_runs import SharedRuns

from vega.cli import main
from vega.defaults import DEFAULT_MARKET_CSV, DEFAULT_WEATHER_CSV
from vega.market import ArbitrageConfig, optimize_arbitrage
from vega.pv import simulate_pv
from vega.registry.check import load_registry
from vega.sim.annual import DAY_COLUMNS, simulate_year_detailed
from vega.sim.erni import (
    calibrate_export_limit,
    load_erni_series,
    pv_only_export_mw,
    run_erni,
    write_erni_artifact,
)
from vega.sim.erni_post import monthly_figure, post_data, write_erni_post

pytestmark = pytest.mark.heavy

_HEADER = "month,status,pdbf_re_gwh,erni_gwh,erni_pct,rank,source_url,document_date"
_YEAR = ["2025-12"] + [f"2026-{m:02d}" for m in range(1, 12)]
# Short window across a month boundary, sunny enough for the limit to bind.
_START, _END = date(2026, 5, 29), date(2026, 6, 3)
_KPIS = (
    "pv_only_lost_mwh",
    "rescued_mwh",
    "rescued_eur",
    "recharged_from_curtailment_mwh",
    "extra_cycles",
)


@pytest.fixture(autouse=True)
def _year_once(monkeypatch: pytest.MonkeyPatch, shared_runs: SharedRuns) -> None:
    """The scenarios of these tests share the base days and often the limited ones too."""
    monkeypatch.setattr(
        "vega.sim.erni.simulate_year_detailed", shared_runs.once(simulate_year_detailed)
    )


def _row(month: str, pct: float | str | None) -> str:
    if pct == "pending":
        return f"{month},pending,,,,,,"
    if pct is None:
        return f"{month},not_published,,,,,https://example.invalid/{month},2026-01-15"
    assert isinstance(pct, float | int)
    pdbf = 100.0
    return (
        f"{month},published,{pdbf:.2f},{pdbf * pct / 100.0:.2f},{pct:.2f},7,"
        f"https://example.invalid/{month},2026-01-15"
    )


def _csv(tmp_path: Path, pct_by_month: dict[str, float | str | None]) -> Path:
    path = tmp_path / "erni_test.csv"
    rows = [_row(m, p) for m, p in pct_by_month.items()]
    path.write_text("\n".join([_HEADER, *rows]) + "\n", encoding="utf-8")
    return path


def _inputs() -> tuple[pd.DataFrame, pd.DataFrame]:
    weather = pd.read_csv(DEFAULT_WEATHER_CSV, index_col="interval_start_utc", parse_dates=True)
    prices = pd.read_csv(DEFAULT_MARKET_CSV, index_col="timestamp_utc", parse_dates=True)
    return weather, prices


# --- Data file ---


def test_loader_reads_published_and_unpublished_months(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": 30.0, "2026-06": None})
    series = load_erni_series(path, _START, _END)
    assert list(series.index) == ["2026-05", "2026-06"]
    assert series.loc["2026-05", "erni_pct"] == 30.0
    assert series.loc["2026-06", "status"] == "not_published"
    assert np.isnan(series.loc["2026-06", "erni_pct"])


@pytest.mark.parametrize(
    ("rows", "message"),
    [
        ([_row("2026-05", 30.0)], "2026-06"),
        ([_row("2026-05", 30.0), _row("2026-05", 30.0), _row("2026-06", 1.0)], "duplicate"),
        (["2026-05,unknown,,,,,u,2026-01-15", _row("2026-06", 1.0)], "status"),
        (["2026-05,published,100,,30,7,u,2026-01-15", _row("2026-06", 1.0)], "erni_gwh"),
        (["2026-05,not_published,,,0,,u,2026-01-15", _row("2026-06", 1.0)], "not_published"),
        (["2026-05,published,100,30,31,7,u,2026-01-15", _row("2026-06", 1.0)], "ERNI / PDBF"),
        (["2026-05,published,100,100,100,1,u,2026-01-15", _row("2026-06", 1.0)], "erni_pct"),
    ],
)
def test_loader_rejects_bad_files(tmp_path: Path, rows: list[str], message: str) -> None:
    path = tmp_path / "bad.csv"
    path.write_text("\n".join([_HEADER, *rows]) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match=message):
        load_erni_series(path, _START, _END)


def test_pending_month_is_empty_and_needs_no_source(tmp_path: Path) -> None:
    series = load_erni_series(_csv(tmp_path, {"2026-05": "pending", "2026-06": 45.0}), _START, _END)
    assert series.loc["2026-05", "status"] == "pending"
    assert np.isnan(series.loc["2026-05", "erni_pct"])


def test_loader_rejects_a_pending_month_with_a_figure(tmp_path: Path) -> None:
    path = tmp_path / "bad.csv"
    rows = ["2026-05,pending,,,3,,,", _row("2026-06", 1.0)]
    path.write_text("\n".join([_HEADER, *rows]) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="pending"):
        load_erni_series(path, _START, _END)


def test_sources_may_be_blank_only_while_a_month_is_pending(tmp_path: Path) -> None:
    """Partial data may carry figures not yet checked against the PDF; a complete series may not."""
    unsourced = "2026-06,published,100.00,45.00,45.00,7,,"
    path = tmp_path / "erni.csv"
    partial = [_row("2026-05", "pending"), unsourced]
    path.write_text("\n".join([_HEADER, *partial]) + "\n", encoding="utf-8")
    assert load_erni_series(path, _START, _END).loc["2026-06", "erni_pct"] == 45.0

    complete = [_row("2026-05", 1.0), unsourced]
    path.write_text("\n".join([_HEADER, *complete]) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="source_url"):
        load_erni_series(path, _START, _END)


# --- Calibration ---


def test_calibration_reproduces_every_month_within_0_1_pp() -> None:
    """On the real PV and price year, with made-up percentages for the twelve months."""
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    weather, prices_df = _inputs()
    pv = simulate_pv(weather, reg).timeseries["p_pv_ac_mw"]
    price = prices_df["price_es_eur_per_mwh"].reindex(pv.index)
    p_cf = pv_only_export_mw(price.to_numpy(dtype=float), pv.to_numpy(dtype=float), cfg.p_access_mw)
    month = pv.index.tz_convert("Europe/Madrid").strftime("%Y-%m")
    targets = [0.0, 0.5, 3.0, 6.86, 12.0, 20.0, 33.3, 44.65, 55.0, 70.0, 90.0, 99.0]
    for name, pct in zip(_YEAR, targets, strict=True):
        series = p_cf[month == name]
        assert series.sum() > 0.0
        limit = calibrate_export_limit(series, pct, cfg.p_access_mw)
        lost = np.clip(series - limit, 0.0, None).sum() / series.sum() * 100.0
        assert abs(lost - pct) <= 0.1, name
        assert 0.0 <= limit <= cfg.p_access_mw
    assert calibrate_export_limit(p_cf, 0.0, cfg.p_access_mw) == cfg.p_access_mw


# --- No limit: identical to the base year ---


def test_limit_at_access_capacity_changes_nothing() -> None:
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    weather, prices = _inputs()
    base = simulate_year_detailed(
        weather_h=weather, prices_df=prices, start=_START, end=_END, reg=reg
    )
    limit = pd.Series(cfg.p_access_mw, index=base.quarters.index)
    same = simulate_year_detailed(
        weather_h=weather,
        prices_df=prices,
        start=_START,
        end=_END,
        reg=reg,
        export_limit_mw=limit,
    )
    pd.testing.assert_frame_equal(same.days[list(DAY_COLUMNS)], base.days, check_exact=True)
    pd.testing.assert_frame_equal(same.quarters, base.quarters, check_exact=True)


def test_zero_erni_scenario_matches_base(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": 0.0, "2026-06": 0.0})
    out = run_erni(start=_START, end=_END, erni_csv=path)
    pd.testing.assert_frame_equal(out.days, out.base_days, check_exact=True)
    for m in out.months:
        assert m["pv_only_lost_mwh"] == 0.0
        assert m["rescued_mwh"] == 0.0
        assert m["rescued_eur"] == 0.0
        assert m["recharged_from_curtailment_mwh"] == 0.0


# --- Scenario invariants ---


def test_daily_bounds_limit_and_balance(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": 30.0, "2026-06": 45.0})
    out = run_erni(start=_START, end=_END, erni_csv=path)
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    q = out.quarters
    assert np.all(q["p_export_mw"] <= q["export_limit_mw"] + 1e-6)
    assert q["export_limit_mw"].max() < cfg.p_access_mw
    assert sum(m["pv_only_lost_mwh"] for m in out.months) > 0.0
    assert sum(m["recharged_from_curtailment_mwh"] for m in out.months) > 0.0

    e_prev = cfg.e_init_mwh
    for day, row in out.days.iterrows():
        lost = out.daily.loc[day, "pv_only_lost_mwh"]
        recharged = out.daily.loc[day, "recharged_from_curtailment_mwh"]
        assert -1e-9 <= recharged <= lost + 1e-9
        e_fin = row["soc_end_pct"] / 100.0 * cfg.e_nom_mwh
        bound = (
            (cfg.e_max_mwh - cfg.e_min_mwh)
            + row["bess_discharged_mwh"] / cfg.eta_dis
            + max(0.0, e_fin - e_prev)
        )
        assert row["bess_charged_mwh"] * cfg.eta_ch <= bound + 1e-6
        e_prev = e_fin
        expected = (
            row["pv_ac_available_mwh"]
            - row["pv_curtailed_mwh"]
            + row["bess_discharged_mwh"]
            - row["bess_charged_mwh"]
            - row["bess_aux_mwh"]
        )
        assert row["poi_export_mwh"] == pytest.approx(expected, abs=1e-6)


def test_monthly_kpis_are_differences_between_scenarios(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": 30.0, "2026-06": 45.0})
    out = run_erni(start=_START, end=_END, erni_csv=path)
    cfg = ArbitrageConfig.from_registry(load_registry())
    month = out.days.index.str[:7]
    for m in out.months:
        d = out.days[month == m["month"]]
        b = out.base_days[month == m["month"]]
        lost = out.daily.loc[d.index, "pv_only_lost_mwh"].sum()
        rescued = lost - (b["poi_export_mwh"].sum() - d["poi_export_mwh"].sum())
        eur = (b["pv_only_revenue_eur"].sum() - d["pv_only_revenue_eur"].sum()) - (
            b["revenue_eur"].sum() - d["revenue_eur"].sum()
        )
        cycles = (d["bess_discharged_mwh"].sum() - b["bess_discharged_mwh"].sum()) / (
            cfg.e_max_mwh - cfg.e_min_mwh
        )
        assert m["rescued_mwh"] == pytest.approx(rescued, abs=1e-3)
        assert m["rescued_eur"] == pytest.approx(eur, abs=1e-2)
        assert m["extra_cycles"] == pytest.approx(cycles, abs=1e-3)


def test_unpublished_month_has_no_limit_and_total_is_a_lower_bound(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": None, "2026-06": 45.0})
    out = run_erni(start=_START, end=_END, erni_csv=path)
    may, june = out.months
    assert may["status"] == "not_published"
    assert may["erni_pct"] is None
    assert may["export_limit_mw"] is None
    assert may["pv_only_lost_mwh"] == 0.0
    assert may["recharged_from_curtailment_mwh"] == 0.0
    assert june["export_limit_mw"] is not None
    assert out.manifest["totals_are_lower_bound"] is True


def test_pending_month_publishes_no_figure_and_marks_the_data_as_partial(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": "pending", "2026-06": 45.0})
    output = run_erni(start=_START, end=_END, erni_csv=path)
    may, june = output.months
    assert may["status"] == "pending"
    for key in _KPIS:
        assert may[key] is None, key
        assert output.manifest["totals"][key] == june[key], key
    assert may["export_limit_mw"] is None
    assert output.manifest["partial_data"] is True
    assert output.manifest["months_pending"] == ["2026-05"]
    assert output.manifest["totals_are_lower_bound"] is True
    assert "Datos parciales" in output.manifest["data_label"]


def test_complete_series_carries_no_partial_label(tmp_path: Path) -> None:
    output = run_erni(
        start=_START, end=_END, erni_csv=_csv(tmp_path, {"2026-05": None, "2026-06": 45.0})
    )
    assert output.manifest["partial_data"] is False
    assert output.manifest["months_pending"] == []
    assert output.manifest["data_label"] is None


# --- Post material ---


def test_post_data_repeats_the_artifact_figures_and_their_sources(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": "pending", "2026-06": 45.0})
    output = run_erni(start=_START, end=_END, erni_csv=path)
    data = post_data(output)
    may, june = data["months"]
    assert (may["curtailed_mwh"], may["rescued_mwh"]) == (None, None)
    assert june["curtailed_mwh"] == output.months[1]["pv_only_lost_mwh"]
    assert june["rescued_mwh"] == output.months[1]["rescued_mwh"]
    assert june["source_url"] == output.months[1]["source_url"]
    assert data["totals"]["curtailed_mwh"] == output.manifest["totals"]["pv_only_lost_mwh"]
    assert data["totals"]["rescued_eur"] == output.manifest["totals"]["rescued_eur"]
    assert data["data_label"] == output.manifest["data_label"]
    assert data["sources"]["erni"]["sha256"] == output.manifest["erni_data"]["sha256"]


def test_figure_is_1080_by_1350_and_says_what_is_missing(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": "pending", "2026-06": 45.0})
    output = run_erni(start=_START, end=_END, erni_csv=path)
    png, post_json = write_erni_post(output, out_dir=tmp_path / "post")
    header = png.read_bytes()[:24]
    assert header[:8] == b"\x89PNG\r\n\x1a\n"
    assert (int.from_bytes(header[16:20]), int.from_bytes(header[20:24])) == (1080, 1350)
    assert json.loads(post_json.read_text(encoding="utf-8")) == post_data(output)

    figure = monthly_figure(post_data(output))
    words = " ".join(t.get_text() for t in [*figure.texts, *figure.axes[0].texts])
    assert "Datos parciales" in words
    assert "pendiente" in words
    assert "ficticia" in words
    # One curtailed and one rescued bar, for the only month with data.
    assert len(figure.axes[0].patches) == 2


# --- Artifact ---


def test_artifact_records_the_data_file_and_leaves_the_registry_alone(tmp_path: Path) -> None:
    path = _csv(tmp_path, {"2026-05": 30.0, "2026-06": 45.0})
    out = run_erni(start=_START, end=_END, erni_csv=path)
    artifact = write_erni_artifact(out, out_dir=tmp_path / "runs")
    assert artifact.name == "year_erni.json"
    data = json.loads(artifact.read_text(encoding="utf-8"))
    manifest = data["manifest"]
    assert manifest["erni_data"]["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()
    assert manifest["registry_hash"] == load_registry().registry_hash
    assert "MERIDA 220 kV" in manifest["scenario"]
    assert "no existe" in manifest["fictional_plant_disclaimer"]
    assert manifest["sources"]["weather"]["file"].startswith("data/weather/")
    assert manifest["sources"]["market"]["file"].startswith("data/market/")
    assert [m["month"] for m in data["months"]] == ["2026-05", "2026-06"]
    assert manifest["totals"]["pv_only_lost_mwh"] == pytest.approx(
        sum(m["pv_only_lost_mwh"] for m in data["months"]), abs=1e-2
    )
    assert "ems_rules_revenue_eur" not in artifact.read_text(encoding="utf-8")


def test_cli_without_the_data_file_says_so_and_writes_nothing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    missing = tmp_path / "not_there.csv"
    assert main(["erni", "--csv", str(missing), "--out-dir", str(tmp_path / "runs")]) == 1
    assert "not_there.csv" in capsys.readouterr().err
    assert not (tmp_path / "runs").exists()


def test_cli_writes_the_artifact_and_the_post_material(tmp_path: Path) -> None:
    months: dict[str, float | str | None] = dict.fromkeys(_YEAR, "pending")
    months["2026-06"] = 45.0
    runs, post = tmp_path / "runs", tmp_path / "post"
    args = ["erni", "--csv", str(_csv(tmp_path, months))]
    assert main([*args, "--out-dir", str(runs), "--post-dir", str(post)]) == 0
    assert (runs / "year_erni.json").is_file()
    assert (post / "erni-mensual.png").is_file()
    assert (post / "post-data.json").is_file()


# --- Properties ---

_QUARTERS = 96
_prices = st.lists(st.floats(-50.0, 300.0), min_size=_QUARTERS, max_size=_QUARTERS)
_pv = st.lists(st.floats(0.0, 162.0), min_size=_QUARTERS, max_size=_QUARTERS)


@settings(max_examples=50, deadline=None)
@given(prices=_prices, pv=_pv, limits=st.tuples(st.floats(0.0, 120.0), st.floats(0.0, 120.0)))
def test_more_curtailment_never_pays_pv_only_more(
    prices: list[float], pv: list[float], limits: tuple[float, float]
) -> None:
    low, high = sorted(limits)
    price = np.array(prices)
    avail = np.array(pv)

    def revenue(limit: float) -> float:
        return float((price * pv_only_export_mw(price, avail, limit)).sum())

    assert revenue(low) <= revenue(high) + 1e-6


@settings(max_examples=10, deadline=None)
@given(prices=_prices, pv=_pv, limit=st.floats(0.0, 120.0))
def test_hybrid_market_revenue_not_below_pv_only(
    prices: list[float], pv: list[float], limit: float
) -> None:
    cfg = ArbitrageConfig.from_registry(load_registry())
    idle = {"e_init_mwh": cfg.e_min_mwh, "e_final_min_mwh": cfg.e_min_mwh}
    price = np.array(prices)
    avail = np.array(pv)
    vector = np.full(_QUARTERS, limit)
    res = optimize_arbitrage(
        prices_eur_per_mwh=price,
        pv_available_ac_mw=avail,
        cfg=ArbitrageConfig(**{**cfg.__dict__, **idle}),
        export_limit_mw=vector,
    )
    assert res.optimal
    assert np.all(res.p_pv_mw + res.p_bess_mw <= vector + 1e-6)
    pv_only = float((price * pv_only_export_mw(price, avail, vector)).sum() * cfg.dt_h)
    # Upper bound of what the MILP tie-break weights (<= 2e-3 EUR/MWh) can move.
    tie_eur = 2e-3 * _QUARTERS * cfg.dt_h * (cfg.p_access_mw + cfg.p_bess_max_mw)
    assert res.revenue_eur >= pv_only - tie_eur


def test_optimiser_without_vector_equals_access_capacity_vector() -> None:
    cfg = ArbitrageConfig.from_registry(load_registry())
    rng = np.random.default_rng(29)
    price = rng.uniform(-20.0, 200.0, _QUARTERS)
    avail = rng.uniform(0.0, 162.0, _QUARTERS)
    plain = optimize_arbitrage(prices_eur_per_mwh=price, pv_available_ac_mw=avail, cfg=cfg)
    vector = optimize_arbitrage(
        prices_eur_per_mwh=price,
        pv_available_ac_mw=avail,
        cfg=cfg,
        export_limit_mw=np.full(_QUARTERS, cfg.p_access_mw),
    )
    assert np.array_equal(plain.p_pv_mw, vector.p_pv_mw)
    assert np.array_equal(plain.p_bess_mw, vector.p_bess_mw)
    with pytest.raises(ValueError, match="export_limit_mw"):
        optimize_arbitrage(
            prices_eur_per_mwh=price,
            pv_available_ac_mw=avail,
            cfg=cfg,
            export_limit_mw=np.full(_QUARTERS - 1, cfg.p_access_mw),
        )
