"""pvlib physical PV model (1P backtracking tracker, Perez + infinite_sheds, Faiman, PVWatts).

All physical constants come from ``data/registry/`` (CLAUDE.md rule 1).
Timestamps are UTC interval starts; solar geometry is evaluated at interval midpoints.

References:
    [pvlib-0.16.1] pvlib 0.16.1: tracking.singleaxis, irradiance.get_total_irradiance,
    [pvlib-0.16.1] bifacial.infinite_sheds.get_irradiance, iam.martin_ruiz, temperature.faiman,
    [pvlib-0.16.1] pvsystem.pvwatts_dc, pvarray.huld, location.Location.get_clearsky
    [lorenzo2011] seguimiento con backtracking
    [anderson2020] backtracking con pendiente
    [perez1990] transposición de Perez
    [mikofski2019] modelo bifacial infinite_sheds
    [ineichen2002] cielo despejado de Ineichen-Perez
    [martin2001] pérdidas angulares (IAM)
    [faiman2008] temperatura de módulo
    [dobos2014] potencia DC PVWatts
    [huld2011] pérdida por baja irradiancia (PVGIS)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
import pvlib

from vega.pv.layout import PVLayout, compute_pv_layout
from vega.registry.check import Registry

#: Low-irradiance models accepted by ``pv.low_irradiance_model_code`` (ADR 0018).
LOW_IRRADIANCE_MODELS = ("none", "huld_csi")
_STC_IRRADIANCE_W_PER_M2 = 1000.0  # literal-ok: STC definition (IEC 61215)
_STC_TEMP_C = 25.0  # literal-ok: STC definition (IEC 61215)


def low_irradiance_scaled(poa_w_per_m2: np.ndarray, model: str) -> np.ndarray:
    """Effective irradiance after the low-irradiance relative efficiency of ``model``.

    ``huld_csi``: ``G · η_rel(G, 25 °C)`` with ``η_rel`` from ``pvlib.pvarray.huld`` (PVGIS 5
    coefficients for crystalline silicon). ``η_rel(1000 W/m²) = 1`` by construction, and at
    very low irradiance, where Huld's logarithmic terms turn it negative, it is clipped at 0.
    """
    if model == "none":
        return poa_w_per_m2
    if model != "huld_csi":
        raise ValueError(f"unknown pv.low_irradiance_model_code {model!r}")
    g = np.clip(poa_w_per_m2, 0.0, None)
    safe = np.where(g > 0.0, g, _STC_IRRADIANCE_W_PER_M2)
    p_rel = np.asarray(
        pvlib.pvarray.huld(safe, _STC_TEMP_C, 1.0, cell_type="csi", k_version="pvgis5"), dtype=float
    )
    eta = np.clip(p_rel / (safe / _STC_IRRADIANCE_W_PER_M2), 0.0, None)
    return np.where(g > 0.0, g * eta, 0.0)


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


@dataclass(frozen=True)
class PVSimulationSummary:
    """Aggregated energy and loss breakdown over the simulated horizon."""

    energy_available_mwh: float
    energy_ac_mwh: float
    energy_clipped_mwh: float
    specific_yield_kwh_per_kwp: float
    clipping_loss_pct: float
    bifacial_gain_pct: float
    dc_system_derate_ratio: float
    peak_ac_mw: float
    peak_available_mw: float
    peak_cell_temp_c: float


@dataclass(frozen=True)
class PVSimulationResult:
    """Full 15-minute PV simulation output plus layout and summary."""

    layout: PVLayout
    timeseries: pd.DataFrame
    summary: PVSimulationSummary


def disaggregate_hourly_weather_to_15min(
    weather_hourly: pd.DataFrame,
    *,
    latitude_deg: float,
    longitude_deg: float,
    elevation_m: float,
) -> pd.DataFrame:
    """Disaggregate hourly UTC weather to 15-min UTC intervals while conserving hourly irradiance.

    Uses Ineichen clear-sky irradiance at 15-min midpoints as shape weights inside each hour,
    normalized so the mean of the 4 quarters equals the measured hourly value exactly.
    Temperature and wind speed are linearly interpolated across hourly midpoints.
    """
    if weather_hourly.empty:
        raise ValueError("weather_hourly is empty")
    idx = pd.DatetimeIndex(weather_hourly.index)
    if idx.tz is None:
        raise ValueError("weather_hourly index must be timezone-aware UTC")
    idx_utc = idx.tz_convert("UTC")
    weather = weather_hourly.copy()
    weather.index = idx_utc
    weather = weather.sort_index()

    if len(weather) >= 2:
        step_s = float(np.median(np.diff(weather.index.asi8)) / 1e9)
        if abs(step_s - 900.0) <= 1.0:
            return weather
        if abs(step_s - 3600.0) > 1.0:
            raise ValueError(f"Unsupported weather timestep: {step_s:.1f} s (expected 900 or 3600)")

    t_start = weather.index[0]
    t_end = weather.index[-1] + pd.Timedelta(hours=1)
    q_index = pd.date_range(t_start, t_end, freq="15min", inclusive="left", tz="UTC")
    q_midpoints = q_index + pd.Timedelta(minutes=7, seconds=30)

    loc = pvlib.location.Location(latitude_deg, longitude_deg, tz="UTC", altitude=elevation_m)
    cs_q = loc.get_clearsky(q_midpoints, model="ineichen")

    out = pd.DataFrame(index=pd.DatetimeIndex(q_index, name="timestamp_utc"))
    col_map = (
        ("ghi_w_per_m2", "ghi"),
        ("dni_w_per_m2", "dni"),
        ("dhi_w_per_m2", "dhi"),
    )
    n_hours = len(weather)
    for meas_col, cs_col in col_map:
        hourly_vals = weather[meas_col].to_numpy(dtype=float)
        weights = cs_q[cs_col].to_numpy(dtype=float).reshape(n_hours, 4)
        w_sum = weights.sum(axis=1, keepdims=True)
        # Normalize weights so each hour's 4-quarter mean matches hourly_vals exactly.
        quarters_per_h = 4.0  # literal-ok: quarters per hour
        norm_weights = np.where(
            w_sum > 0.0, (weights * quarters_per_h) / np.where(w_sum > 0.0, w_sum, 1.0), 1.0
        )
        q_vals = (hourly_vals[:, None] * norm_weights).reshape(-1)
        out[meas_col] = np.clip(q_vals, 0.0, None)

    # Smooth linear interpolation of air temperature and wind speed between hourly midpoints.
    h_mid_ns = (weather.index + pd.Timedelta(minutes=30)).asi8.astype(float)
    q_mid_ns = q_midpoints.asi8.astype(float)
    for col in ("temp_air_c", "wind_speed_m_per_s"):
        vals = weather[col].to_numpy(dtype=float)
        out[col] = np.interp(q_mid_ns, h_mid_ns, vals)

    return out


def simulate_pv(
    weather: pd.DataFrame,
    reg: Registry,
    *,
    elevation_m: float | None = None,
    isolated_tracker: bool = False,
) -> PVSimulationResult:
    """Run the pvlib physical PV simulation at 15-minute UTC resolution.

    ``isolated_tracker=True`` is a benchmark configuration only (VALIDATION §2.1, ADR 0007): one
    tracker with no neighbouring rows, i.e. no backtracking, Perez transposition on the plane
    instead of ``infinite_sheds`` and no rear irradiance. It reproduces PVGIS's tracking model
    so the rest of the chain can be compared; the plant itself is always simulated with rows.
    """
    layout = compute_pv_layout(reg)
    lat = _num(reg, "site.latitude_deg")
    lon = _num(reg, "site.longitude_deg")
    elev = elevation_m
    if elev is None:
        elev = float(weather["elevation_m"].iloc[0]) if "elevation_m" in weather.columns else 0.0

    w15 = disaggregate_hourly_weather_to_15min(
        weather,
        latitude_deg=lat,
        longitude_deg=lon,
        elevation_m=elev,
    )
    dt_h = 0.25  # literal-ok: 15-min step (h)
    midpoints = w15.index + pd.Timedelta(minutes=7, seconds=30)

    loc = pvlib.location.Location(lat, lon, tz="UTC", altitude=elev)
    solar_pos = loc.get_solarposition(midpoints)
    # Clear-sky GHI (Ineichen, pvlib's default Linke turbidity climatology) at the same midpoints:
    # not used by the model; published so the scene can show the cloudiness of real days.
    ghi_clear = loc.get_clearsky(midpoints, model="ineichen", solar_position=solar_pos)["ghi"]

    gcr = _num(reg, "pv.tracker_gcr_ratio")
    max_tilt = _num(reg, "pv.tracker_max_tilt_deg")
    axis_height_m = _num(reg, "pv.tracker_axis_height_m")
    albedo = _num(reg, "pv.albedo_ratio")
    bifaciality_eff = _num(reg, "pv.bifaciality_effective_ratio")
    iam_a_r = _num(reg, "pv.iam_martin_ruiz_ar_ratio")
    u0 = _num(reg, "pv.faiman_u0_w_per_m2_k")
    u1 = _num(reg, "pv.faiman_u1_w_per_m2_k_per_ms")
    gamma_pdc_per_c = _num(reg, "pv.module_temp_coeff_pdc_pct_per_k") / 100.0
    inv_eff = _num(reg, "pv.inverter_efficiency_pct") / 100.0
    p_ac_limit_mw = _num(reg, "pv.ac_power_mw")

    dc_derate = (
        (1.0 - _num(reg, "pv.dc_soiling_loss_pct") / 100.0)
        * (1.0 - _num(reg, "pv.dc_mismatch_loss_pct") / 100.0)
        * (1.0 - _num(reg, "pv.dc_wiring_loss_pct") / 100.0)
        * (1.0 - _num(reg, "pv.dc_availability_loss_pct") / 100.0)
    )

    tracked = pvlib.tracking.singleaxis(
        apparent_zenith=solar_pos["apparent_zenith"],
        solar_azimuth=solar_pos["azimuth"],
        axis_tilt=0.0,
        axis_azimuth=180.0,
        max_angle=max_tilt,
        backtrack=not isolated_tracker,
        gcr=gcr,
    )
    tracker_theta = tracked["tracker_theta"].fillna(0.0).to_numpy(dtype=float)
    surface_tilt = tracked["surface_tilt"].fillna(0.0)
    surface_azimuth = tracked["surface_azimuth"].fillna(180.0)

    # Align weather series onto midpoint index for pvlib calls.
    ghi_s = pd.Series(w15["ghi_w_per_m2"].to_numpy(dtype=float), index=midpoints)
    dni_s = pd.Series(w15["dni_w_per_m2"].to_numpy(dtype=float), index=midpoints)
    dhi_s = pd.Series(w15["dhi_w_per_m2"].to_numpy(dtype=float), index=midpoints)
    temp_air_s = pd.Series(w15["temp_air_c"].to_numpy(dtype=float), index=midpoints)
    wind_s = pd.Series(w15["wind_speed_m_per_s"].to_numpy(dtype=float), index=midpoints)
    dni_extra = pvlib.irradiance.get_extra_radiation(midpoints)

    # shade_factor=0.0 because pv.bifaciality_effective_ratio (0.68) already applies the
    # ADR 0001/0005 -15% field discount over nominal bifaciality (0.80).
    bifacial_irrad = pvlib.bifacial.infinite_sheds.get_irradiance(
        surface_tilt=surface_tilt,
        surface_azimuth=surface_azimuth,
        solar_zenith=solar_pos["apparent_zenith"],
        solar_azimuth=solar_pos["azimuth"],
        gcr=gcr,
        height=axis_height_m,
        pitch=layout.row_pitch_m,
        ghi=ghi_s,
        dhi=dhi_s,
        dni=dni_s,
        albedo=albedo,
        model="perez",
        dni_extra=dni_extra,
        bifaciality=bifaciality_eff,
        shade_factor=0.0,
    )
    daylight_mask = (solar_pos["apparent_elevation"].to_numpy(dtype=float) > 0.0) & (
        ghi_s.to_numpy(dtype=float) > 0.0
    )
    poa_front = np.where(
        daylight_mask,
        np.clip(bifacial_irrad["poa_front"].fillna(0.0).to_numpy(dtype=float), 0.0, None),
        0.0,
    )
    poa_rear = np.where(
        daylight_mask,
        np.clip(bifacial_irrad["poa_back"].fillna(0.0).to_numpy(dtype=float), 0.0, None),
        0.0,
    )
    if isolated_tracker:
        isolated = pvlib.irradiance.get_total_irradiance(
            surface_tilt=surface_tilt,
            surface_azimuth=surface_azimuth,
            solar_zenith=solar_pos["apparent_zenith"],
            solar_azimuth=solar_pos["azimuth"],
            dni=dni_s,
            ghi=ghi_s,
            dhi=dhi_s,
            dni_extra=dni_extra,
            albedo=albedo,
            model="perez",
        )
        poa_front = np.where(
            daylight_mask,
            np.clip(isolated["poa_global"].fillna(0.0).to_numpy(dtype=float), 0.0, None),
            0.0,
        )
        poa_rear = np.zeros_like(poa_front)
        front_parts = (
            isolated["poa_direct"],
            isolated["poa_sky_diffuse"],
            isolated["poa_ground_diffuse"],
        )
    else:
        front_parts = (
            bifacial_irrad["poa_front_direct"],
            bifacial_irrad["poa_front_sky_diffuse"],
            bifacial_irrad["poa_front_ground_diffuse"],
        )

    # Front-glass incidence angle modifier (Martin & Ruiz via pvlib; ADR 0007, review I6):
    # beam weighted by IAM(AOI), sky and ground diffuse by their hemispherical averages.
    aoi_deg = pvlib.irradiance.aoi(
        surface_tilt, surface_azimuth, solar_pos["apparent_zenith"], solar_pos["azimuth"]
    )
    iam_beam = np.nan_to_num(np.asarray(pvlib.iam.martin_ruiz(aoi_deg, a_r=iam_a_r), dtype=float))
    iam_diffuse = pvlib.iam.martin_ruiz_diffuse(surface_tilt, a_r=iam_a_r)
    iam_sky, iam_ground = iam_diffuse["sky"], iam_diffuse["ground"]
    beam, sky, ground = (
        np.clip(np.nan_to_num(part.to_numpy(dtype=float)), 0.0, None) for part in front_parts
    )
    poa_front_iam = np.where(
        daylight_mask,
        beam * iam_beam
        + sky * np.nan_to_num(np.asarray(iam_sky, dtype=float))
        + ground * np.nan_to_num(np.asarray(iam_ground, dtype=float)),
        0.0,
    )
    poa_eff = poa_front_iam + bifaciality_eff * poa_rear

    temp_cell = pvlib.temperature.faiman(
        poa_global=poa_eff,
        temp_air=temp_air_s.to_numpy(dtype=float),
        wind_speed=wind_s.to_numpy(dtype=float),
        u0=u0,
        u1=u1,
    )
    # Low-irradiance behaviour (ADR 0018): PVWatts is linear in irradiance. With
    # ``huld_csi`` the effective irradiance is scaled by the relative efficiency of PVGIS's
    # c-Si Huld model at the 25 °C reference temperature, so only its irradiance terms apply
    # (the temperature effect stays in PVWatts with the registry coefficient).
    low_irr_model = str(reg.parameters["pv.low_irradiance_model_code"].value)
    poa_dc = low_irradiance_scaled(np.asarray(poa_eff, dtype=float), low_irr_model)
    p_dc_raw_mw = pvlib.pvsystem.pvwatts_dc(
        effective_irradiance=poa_dc,
        temp_cell=temp_cell,
        pdc0=layout.installed_dc_mwp,
        gamma_pdc=gamma_pdc_per_c,
    )
    p_dc_mw = np.clip(np.asarray(p_dc_raw_mw, dtype=float) * dc_derate, 0.0, None)
    p_pv_available_mw = p_dc_mw * inv_eff
    p_pv_ac_mw = np.minimum(p_pv_available_mw, p_ac_limit_mw)
    p_pv_clipped_mw = np.maximum(p_pv_available_mw - p_ac_limit_mw, 0.0)

    ts = pd.DataFrame(
        {
            "ghi_w_per_m2": w15["ghi_w_per_m2"].to_numpy(dtype=float),
            "ghi_clear_w_per_m2": np.clip(ghi_clear.to_numpy(dtype=float), 0.0, None),
            "dni_w_per_m2": w15["dni_w_per_m2"].to_numpy(dtype=float),
            "dhi_w_per_m2": w15["dhi_w_per_m2"].to_numpy(dtype=float),
            "temp_air_c": w15["temp_air_c"].to_numpy(dtype=float),
            "wind_speed_m_per_s": w15["wind_speed_m_per_s"].to_numpy(dtype=float),
            "solar_elevation_deg": solar_pos["apparent_elevation"].to_numpy(dtype=float),
            "solar_azimuth_deg": solar_pos["azimuth"].to_numpy(dtype=float),
            "tracker_angle_deg": np.where(daylight_mask, tracker_theta, 0.0),
            "poa_front_w_per_m2": poa_front,
            "poa_rear_w_per_m2": poa_rear,
            "poa_effective_w_per_m2": poa_eff,
            "temp_cell_c": np.asarray(temp_cell, dtype=float),
            "p_pv_dc_mw": p_dc_mw,
            "p_pv_available_mw": p_pv_available_mw,
            "p_pv_ac_mw": p_pv_ac_mw,
            "p_pv_clipped_mw": p_pv_clipped_mw,
        },
        index=pd.DatetimeIndex(w15.index, name="timestamp_utc"),
    )

    e_avail = float(p_pv_available_mw.sum() * dt_h)
    e_ac = float(p_pv_ac_mw.sum() * dt_h)
    e_clip = float(p_pv_clipped_mw.sum() * dt_h)
    front_sum = float(poa_front.sum())
    rear_eff_sum = float((bifaciality_eff * poa_rear).sum())
    bifacial_gain_pct = (rear_eff_sum / front_sum * 100.0) if front_sum > 0.0 else 0.0
    clipping_loss_pct = (e_clip / e_avail * 100.0) if e_avail > 0.0 else 0.0
    specific_yield = (e_ac * 1000.0) / (layout.installed_dc_mwp * 1000.0)

    summary = PVSimulationSummary(
        energy_available_mwh=e_avail,
        energy_ac_mwh=e_ac,
        energy_clipped_mwh=e_clip,
        specific_yield_kwh_per_kwp=specific_yield,
        clipping_loss_pct=clipping_loss_pct,
        bifacial_gain_pct=bifacial_gain_pct,
        dc_system_derate_ratio=dc_derate,
        peak_ac_mw=float(p_pv_ac_mw.max()),
        peak_available_mw=float(p_pv_available_mw.max()),
        peak_cell_temp_c=float(np.max(temp_cell)),
    )
    return PVSimulationResult(layout=layout, timeseries=ts, summary=summary)
