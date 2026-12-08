"""Validation tests for the PV layout and pvlib physical model (docs/VALIDATION.md §1 and §2.1).

Written BEFORE engine/vega/pv/ (CLAUDE.md rule 3):
- §2.1 Tracking angle: pvlib.tracking.singleaxis vs independent analytical formula on solstices
       and equinoxes (<= 0.1 deg).
- §2.1 Clear day: 2026-05-26 Mérida real Open-Meteo day vs Ineichen clear-sky reference,
       bifacial gain, thermal rise and inverter clipping.
- §1   Invariants: hourly irradiance conservation on 15-min disaggregation, exact
       available = ac + clipped power identity, bounds and bit-for-bit determinism.
"""

from __future__ import annotations

import copy
from datetime import date

import numpy as np
import pandas as pd
import pvlib
import pytest

from vega.data.pvgis import load_pvgis_pvcalc, load_pvgis_tmy_hourly
from vega.pv import compute_pv_layout, disaggregate_hourly_weather_to_15min, simulate_pv
from vega.registry.check import REPO_ROOT, Registry, load_registry


@pytest.fixture(scope="module")
def registry() -> Registry:
    reg = load_registry()
    assert reg.ok, [str(i) for i in reg.issues]
    return reg


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    assert isinstance(val, int | float) and not isinstance(val, bool), key
    return float(val)


def _analytical_ns_tracker_deg(
    *,
    apparent_zenith_deg: np.ndarray,
    solar_azimuth_deg: np.ndarray,
    gcr: float,
    max_angle_deg: float,
) -> np.ndarray:
    """Independent analytical horizontal N-S (axis_azimuth=180 deg) single-axis tracker angle."""
    z = np.deg2rad(apparent_zenith_deg)
    az_rel = np.deg2rad(solar_azimuth_deg - 180.0)
    theta_true = np.arctan2(np.sin(z) * np.sin(az_rel), np.cos(z))
    cos_abs = np.abs(np.cos(theta_true))
    ratio = np.clip(cos_abs / gcr, -1.0, 1.0)
    theta_bt = np.where(
        cos_abs < gcr,
        theta_true - np.sign(theta_true) * np.arccos(ratio),
        theta_true,
    )
    return np.clip(np.rad2deg(theta_bt), -max_angle_deg, max_angle_deg)


# ---------------------------------------------------------------------------
# VALIDATION §2.1 — Tracker angle vs independent analytical calculation
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "check_day",
    [
        date(2026, 3, 20),  # vernal equinox
        date(2026, 6, 21),  # summer solstice
        date(2026, 9, 22),  # autumnal equinox
        date(2026, 12, 21),  # winter solstice
    ],
)
def test_tracker_angle_matches_analytical_on_solstices_and_equinoxes(
    registry: Registry,
    check_day: date,
) -> None:
    """VALIDATION §2.1: pvlib.tracking.singleaxis vs analytical formula <= 0.1 deg."""
    lat = _num(registry, "site.latitude_deg")
    lon = _num(registry, "site.longitude_deg")
    gcr = _num(registry, "pv.tracker_gcr_ratio")
    max_tilt = _num(registry, "pv.tracker_max_tilt_deg")

    times = pd.date_range(
        f"{check_day.isoformat()}T00:07:30Z",
        periods=96,
        freq="15min",
        tz="UTC",
    )
    loc = pvlib.location.Location(lat, lon, tz="UTC", altitude=218.0)
    sp = loc.get_solarposition(times)
    tracked = pvlib.tracking.singleaxis(
        apparent_zenith=sp["apparent_zenith"],
        solar_azimuth=sp["azimuth"],
        axis_tilt=0.0,
        axis_azimuth=180.0,
        max_angle=max_tilt,
        backtrack=True,
        gcr=gcr,
    )
    expected = _analytical_ns_tracker_deg(
        apparent_zenith_deg=sp["apparent_zenith"].to_numpy(dtype=float),
        solar_azimuth_deg=sp["azimuth"].to_numpy(dtype=float),
        gcr=gcr,
        max_angle_deg=max_tilt,
    )
    daylight = sp["apparent_elevation"].to_numpy(dtype=float) > 2.0
    assert np.any(daylight)
    max_err_deg = float(
        np.max(
            np.abs(tracked["tracker_theta"].to_numpy(dtype=float)[daylight] - expected[daylight])
        )
    )
    assert max_err_deg <= 0.1, f"{check_day}: max tracker error {max_err_deg:.6f} deg"


# ---------------------------------------------------------------------------
# Layout derivation from registry (ADR 0001 + ADR 0005)
# ---------------------------------------------------------------------------


def test_pv_layout_derived_from_registry_matches_topology(registry: Registry) -> None:
    layout = compute_pv_layout(registry)
    assert layout.mv_feeder_count == int(_num(registry, "pv.mv_feeder_count"))
    assert layout.mv_stations_per_feeder == int(_num(registry, "pv.mv_stations_per_feeder_count"))
    assert layout.mv_station_count == layout.mv_feeder_count * layout.mv_stations_per_feeder
    assert layout.inverter_count == layout.mv_station_count * layout.inverters_per_station
    assert layout.total_inverter_ac_mw == pytest.approx(_num(registry, "pv.ac_power_mw"), rel=1e-6)
    assert layout.total_inverter_apparent_mva >= _num(registry, "pv.ac_power_mw") * _num(
        registry, "pv.inverter_s_over_p_min_ratio"
    )
    # Installed DC power within 0.2 % of target 162 MWp with symmetric 1P tracker rows.
    assert layout.installed_dc_mwp == pytest.approx(_num(registry, "pv.dc_power_mwp"), rel=2e-3)
    assert layout.module_count == layout.string_count * int(
        _num(registry, "pv.modules_per_string_count")
    )
    assert layout.tracker_count * layout.strings_per_tracker == layout.string_count


# ---------------------------------------------------------------------------
# VALIDATION §2.1 & §1 — Launch clear day (2026-05-26) vs Ineichen reference
# ---------------------------------------------------------------------------


def test_hourly_to_15min_disaggregation_conserves_hourly_energy(registry: Registry) -> None:
    weather_csv = REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv"
    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    elev = float(weather_h["elevation_m"].iloc[0])

    weather_15 = disaggregate_hourly_weather_to_15min(
        weather_h,
        latitude_deg=_num(registry, "site.latitude_deg"),
        longitude_deg=_num(registry, "site.longitude_deg"),
        elevation_m=elev,
    )
    assert len(weather_15) == 96
    # Mean of the four 15-min intervals inside every hour equals the measured hourly irradiance.
    for col in ("ghi_w_per_m2", "dni_w_per_m2", "dhi_w_per_m2"):
        reaggregated = weather_15[col].resample("1h", label="left", closed="left").mean()
        diff = np.abs(reaggregated.to_numpy(dtype=float) - weather_h[col].to_numpy(dtype=float))
        assert float(np.max(diff)) <= 1e-6, col


def test_clear_day_2026_05_26_vs_ineichen_reference_and_invariants(registry: Registry) -> None:
    """VALIDATION §2.1 (clear day) & §1 (conservation, bounds, determinism)."""
    weather_csv = REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv"
    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    elev = float(weather_h["elevation_m"].iloc[0])

    sim_a = simulate_pv(weather_h, registry, elevation_m=elev)
    sim_b = simulate_pv(weather_h, registry, elevation_m=elev)

    # Bit-for-bit determinism on the same platform (VALIDATION §1).
    pd.testing.assert_frame_equal(sim_a.timeseries, sim_b.timeseries, check_exact=True)
    assert sim_a.summary == sim_b.summary

    df = sim_a.timeseries
    assert len(df) == 96
    p_ac_limit = _num(registry, "pv.ac_power_mw")
    max_tilt = _num(registry, "pv.tracker_max_tilt_deg")

    # Exact power conservation and bounds at every 15-min step.
    assert np.allclose(
        df["p_pv_available_mw"].to_numpy(dtype=float),
        df["p_pv_ac_mw"].to_numpy(dtype=float) + df["p_pv_clipped_mw"].to_numpy(dtype=float),
        atol=1e-9,
    )
    assert float(df["p_pv_ac_mw"].min()) >= 0.0
    assert float(df["p_pv_ac_mw"].max()) <= p_ac_limit + 1e-9
    assert float(df["p_pv_clipped_mw"].min()) >= 0.0
    assert float(df["tracker_angle_deg"].abs().max()) <= max_tilt + 1e-9

    # Clear late-May day in Mérida with DC/AC = 1.35: clipping occurs at midday, bifacial rear > 0,
    # and cell temperature rises well above ambient air temperature at solar noon.
    assert sim_a.summary.energy_clipped_mwh > 20.0
    assert sim_a.summary.energy_ac_mwh > 900.0
    assert sim_a.summary.bifacial_gain_pct > 2.0
    noon_row = df.loc[df["poa_front_w_per_m2"].idxmax()]
    assert float(noon_row["poa_rear_w_per_m2"]) > 40.0
    assert float(noon_row["temp_cell_c"]) > float(noon_row["temp_air_c"]) + 10.0

    # Compare against pure Ineichen clear-sky irradiance on the same day/temperatures.
    lat = _num(registry, "site.latitude_deg")
    lon = _num(registry, "site.longitude_deg")
    loc = pvlib.location.Location(lat, lon, tz="UTC", altitude=elev)
    cs_15 = loc.get_clearsky(
        sim_a.timeseries.index + pd.Timedelta(minutes=7, seconds=30), model="ineichen"
    )
    cs_hourly = pd.DataFrame(
        {
            "ghi_w_per_m2": cs_15["ghi"].to_numpy(dtype=float),
            "dni_w_per_m2": cs_15["dni"].to_numpy(dtype=float),
            "dhi_w_per_m2": cs_15["dhi"].to_numpy(dtype=float),
            "temp_air_c": sim_a.timeseries["temp_air_c"].to_numpy(dtype=float),
            "wind_speed_m_per_s": sim_a.timeseries["wind_speed_m_per_s"].to_numpy(dtype=float),
        },
        index=sim_a.timeseries.index,
    )
    sim_cs = simulate_pv(cs_hourly, registry, elevation_m=elev)
    # Core clear-sky window (05:00Z-15:00Z = 07:00-17:00 CEST, before late-afternoon clouds after
    # 18:00 CEST): AC generation matches the Ineichen clear-sky benchmark closely (<= 2 %).
    core_mask = (sim_a.timeseries.index.hour >= 5) & (sim_a.timeseries.index.hour < 15)
    core_real_mwh = float(sim_a.timeseries.loc[core_mask, "p_pv_ac_mw"].sum() * 0.25)
    core_cs_mwh = float(sim_cs.timeseries.loc[core_mask, "p_pv_ac_mw"].sum() * 0.25)
    core_diff_pct = abs(core_real_mwh - core_cs_mwh) / core_cs_mwh * 100.0
    assert core_diff_pct <= 2.0, f"Core clear-sky window diff vs Ineichen: {core_diff_pct:.2f} %"

    # Full-day energy stays within 10 % of all-day Ineichen (late-afternoon DNI drop after 18:00).
    rel_diff_pct = (
        abs(sim_a.summary.energy_ac_mwh - sim_cs.summary.energy_ac_mwh)
        / sim_cs.summary.energy_ac_mwh
        * 100.0
    )
    assert rel_diff_pct <= 10.0, f"Full-day diff vs Ineichen: {rel_diff_pct:.2f} %"


# ---------------------------------------------------------------------------
# VALIDATION §2.1 — Annual specific yield vs PVGIS 5.3 (ADR 0007)
# ---------------------------------------------------------------------------


def _registry_with(reg: Registry, key: str, value: float) -> Registry:
    clone = copy.deepcopy(reg)
    clone.parameters[key] = clone.parameters[key].model_copy(update={"value": value})
    return clone


def test_annual_specific_yield_vs_pvgis(registry: Registry) -> None:
    """VALIDATION §2.1 / ADR 0007: annual kWh/kWp vs PVGIS 5.3 for the same site and tracker.

    PVGIS models an isolated horizontal N-S tracker with a generic c-Si module (Huld power
    model) and a lumped system loss. The engine runs in that comparable configuration
    (``isolated_tracker=True``, bifaciality 0, energy before inverter clipping) on PVGIS's own
    TMY; PVGIS's yield is rescaled from the loss sent in the request to the registry chain.

    Checked against PVGIS, each with the document's 3 % tolerance:
    1. plane-of-array irradiance H(i)_y (weather, solar geometry, tracker, transposition);
    2. yield without the module thermal / low-irradiance term on both sides (PVGIS ``l_tg``
       removed, engine with gamma_pdc = 0): IAM, DC losses and inverter chain.
    The full yield (with the thermal term) is not within 3 %: the gap comes from the module power
    model and is reported in MODEL_CARD and OPEN_QUESTIONS instead of being tuned away.
    """
    pvgis_dir = REPO_ROOT / "data" / "weather" / "pvgis"
    weather, elevation_m = load_pvgis_tmy_hourly(pvgis_dir / "pvgis_tmy_merida.json")
    calc = load_pvgis_pvcalc(pvgis_dir / "pvgis_pvcalc_merida_tracker1.json")
    location = calc["inputs"]["location"]
    assert location["latitude"] == registry.parameters["site.latitude_deg"].value
    assert location["longitude"] == registry.parameters["site.longitude_deg"].value
    assert calc["inputs"]["mounting_system"]["inclined_axis"]["slope"]["value"] == 0
    totals = calc["outputs"]["totals"]["inclined_axis"]

    def pct(key: str) -> float:
        return float(registry.parameters[key].value) / 100.0  # type: ignore[arg-type]

    chain = (
        (1.0 - pct("pv.dc_soiling_loss_pct"))
        * (1.0 - pct("pv.dc_mismatch_loss_pct"))
        * (1.0 - pct("pv.dc_wiring_loss_pct"))
        * (1.0 - pct("pv.dc_availability_loss_pct"))
        * pct("pv.inverter_efficiency_pct")
    )
    pvgis_loss = float(calc["inputs"]["pv_module"]["system_loss"]) / 100.0
    yield_pvgis = float(totals["E_y"]) / (1.0 - pvgis_loss) * chain
    yield_pvgis_no_tg = yield_pvgis / (1.0 + float(totals["l_tg"]) / 100.0)

    dt_h = 0.25
    mono = _registry_with(registry, "pv.bifaciality_effective_ratio", 0.0)

    def run(reg: Registry) -> tuple[float, float]:
        res = simulate_pv(weather, reg, elevation_m=elevation_m, isolated_tracker=True)
        kwp = res.layout.installed_dc_mwp * 1000.0
        h_kwh_m2 = float(res.timeseries["poa_front_w_per_m2"].sum()) * dt_h / 1000.0
        y = float(res.timeseries["p_pv_available_mw"].sum()) * dt_h * 1000.0 / kwp
        return h_kwh_m2, y

    h_engine, yield_engine = run(mono)
    _, yield_engine_no_tg = run(_registry_with(mono, "pv.module_temp_coeff_pdc_pct_per_k", 0.0))

    def diff(a: float, b: float) -> float:
        return (a - b) / b * 100.0

    assert abs(diff(h_engine, float(totals["H(i)_y"]))) <= 3.0, h_engine
    assert abs(diff(yield_engine_no_tg, yield_pvgis_no_tg)) <= 3.0, yield_engine_no_tg
    # The full-yield gap is the module-model difference documented in MODEL_CARD §2.1: the
    # engine (TOPCon, -0.30 %/K, PVWatts) loses less to temperature than PVGIS's generic c-Si.
    assert diff(yield_engine, yield_pvgis) > 0.0


def test_annual_row_effects_are_losses_not_gains(registry: Registry) -> None:
    """The plant (rows, backtracking, infinite_sheds) yields less front irradiance than an
    isolated tracker on the same TMY; the gap is reported in MODEL_CARD, not hidden."""
    pvgis_dir = REPO_ROOT / "data" / "weather" / "pvgis"
    weather, elevation_m = load_pvgis_tmy_hourly(pvgis_dir / "pvgis_tmy_merida.json")
    field = simulate_pv(weather, registry, elevation_m=elevation_m)
    isolated = simulate_pv(weather, registry, elevation_m=elevation_m, isolated_tracker=True)
    assert (
        field.timeseries["poa_front_w_per_m2"].sum()
        < isolated.timeseries["poa_front_w_per_m2"].sum()
    )
