"""Voltage control service of P.O. 7.4 / 14.4 on the real year (ADR 0031).

Rules and prices come from ``data/regulation/po74.yaml``; the network is the
pandapower model of ADR 0007. Q > 0 is injection into the grid.
"""

from __future__ import annotations

import copy
import json
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd
from pandapower.powerflow import LoadflowNotConverged
from scipy.optimize import brentq

from vega import __version__
from vega.data.live_weather import MADRID_TZ
from vega.grid.network import PlantNetwork, PowerFlowResult, build_plant_network, run_power_flow
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    Registry,
    load_registry,
)
from vega.registry.generated import Parameter
from vega.sim.annual import (
    DEFAULT_MARKET_CSV,
    DEFAULT_RUNS_DIR,
    DEFAULT_WEATHER_CSV,
    DEFAULT_YEAR_END,
    DEFAULT_YEAR_START,
    simulate_year_detailed,
)
from vega.topology.check import load_topology

Modality = Literal["tr", "fixed", "basic"]
DEFAULT_PARAMETERS_DIR = REPO_ROOT / "data" / "regulation"
_P_NODE_STEP_MW = 8  # interpolation grid of the closed loop
_CURVE_STEP_MW = 12
_Q_TOL_MVAR = 1e-4  # literal-ok: root finding tolerance
_BISECTIONS = 20
_STIFF_GRID_PU = 1e-7  # literal-ok: numerical zero of the grid impedance
_LOADING_MAX_PCT = 100.0  # literal-ok: rating, by definition
_NO_EXPORT_MW = 1e-6  # literal-ok: numerical zero of the dispatch


@dataclass(frozen=True)
class VoltageControlParams:
    parameters: dict[str, Parameter]
    sha256: str

    def num(self, key: str) -> float:
        value = self.parameters[key].value
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(f"{key!r} must be a number")
        return float(value)


def load_voltage_control_parameters(
    parameters_dir: Path = DEFAULT_PARAMETERS_DIR, adr_dir: Path = DEFAULT_ADR_DIR
) -> VoltageControlParams:
    """Load the rules with the same checks as the registry."""
    loaded = load_registry(parameters_dir, adr_dir)
    if not loaded.ok:
        raise ValueError(f"Invalid voltage control parameters: {[str(i) for i in loaded.issues]}")
    return VoltageControlParams(parameters=loaded.parameters, sha256=loaded.registry_hash)


@dataclass(frozen=True)
class VoltagePlant:
    network: PlantNetwork
    u_base_kv: float
    q_obligatory_mvar: float
    pv_s_mva: float
    bess_s_mva: float
    pv_p_max_mw: float
    bess_p_max_mw: float
    p_access_mw: float

    @property
    def installed_mw(self) -> float:
        return self.pv_p_max_mw + self.bess_p_max_mw


def _num(reg: Registry, key: str) -> float:
    value = reg.parameters[key].value
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"Registry parameter {key!r} must be a number")
    return float(value)


def load_voltage_plant(
    registry_dir: Path = DEFAULT_REGISTRY_DIR, adr_dir: Path = DEFAULT_ADR_DIR
) -> VoltagePlant:
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    topology = load_topology(registry=reg).topology
    if topology is None:
        raise ValueError("invalid topology")
    params = load_voltage_control_parameters(adr_dir=adr_dir)
    p_access = _num(reg, "poi.access_capacity_mw")
    return VoltagePlant(
        network=build_plant_network(topology, reg),
        u_base_kv=_num(reg, "poi.voltage_kv"),
        q_obligatory_mvar=params.num("po74.hybrid_q_max_ratio") * p_access,
        pv_s_mva=_num(reg, "pv.mv_feeder_count")
        * _num(reg, "pv.mv_stations_per_feeder_count")
        * _num(reg, "pv.mv_station_rating_mva"),
        bess_s_mva=_num(reg, "bess.block_count") * _num(reg, "bess.block_skid_rating_mva"),
        pv_p_max_mw=_num(reg, "pv.ac_power_mw"),
        bess_p_max_mw=_num(reg, "bess.power_mw"),
        p_access_mw=p_access,
    )


# --- settlement rules -----------------------------------------------------------------------


def energy_price_eur(
    params: VoltageControlParams, modality: Modality, *, p_net_mw: float, pma: float
) -> float:
    """Price of the mandatory reactive energy, EUR/Mvarh (P.O. 7.4 §11)."""
    name = {"tr": "tr", "fixed": "fixed"}[modality]
    if p_net_mw > 0.0:
        return params.num(f"po74.price_{name}_positive_eur_per_mvarh")
    slope = params.num("po74.price_pma_factor_ratio") * params.num("po74.price_pma_uplift_ratio")
    base = params.num(f"po74.price_{name}_nonpositive_base_eur_per_mvarh")
    return slope * max(0.0, pma) + base


def penalty_eur(
    params: VoltageControlParams,
    modality: Modality,
    *,
    q_mvarh: float,
    p_net_mw: float,
    pma: float,
) -> float:
    """Payment obligation for reactive energy not delivered (P.O. 14.4 §29)."""
    basic = params.num("po74.penalty_basic_eur_per_mvarh")
    if modality == "basic" or (modality == "fixed" and p_net_mw > 0.0):
        return q_mvarh * basic
    price = energy_price_eur(params, modality, p_net_mw=p_net_mw, pma=pma)
    return q_mvarh * price * params.num("po74.penalty_factor_ratio")


def fixed_term_eur(
    params: VoltageControlParams,
    modality: Modality,
    *,
    installed_mw: float,
    days: int,
    delivered_share: float,
) -> float:
    """Availability payment of a month (P.O. 14.4 §29); zero below the minimum share."""
    if modality == "basic" or delivered_share < params.num("po74.fixed_term_min_share_ratio"):
        return 0.0
    name = "tr" if modality == "tr" else "fixed"
    return params.num(f"po74.fixed_term_{name}_eur_per_mw_day") * installed_mw * days


def q_required_mvar(
    params: VoltageControlParams,
    *,
    u_ref_kv: float,
    u_kv: float,
    u_base_kv: float,
    q_max_mvar: float,
) -> float:
    """Reactive power required in voltage mode (P.O. 7.4 §10.3)."""
    deviation = u_ref_kv - u_kv
    deadband = params.num("po74.deadband_kv")
    if abs(deviation) <= deadband:
        return 0.0
    excess = deviation - deadband if deviation > 0.0 else deviation + deadband
    return excess / u_base_kv * params.num("po74.gain_k_ratio") * q_max_mvar


def q_tolerance_mvar(
    params: VoltageControlParams,
    *,
    q_req_mvar: float,
    q_mvar: float,
    p_mw: float,
    q_max_mvar: float,
) -> float:
    """Reactive tolerance of one sample (annex 2, installations of §6.1.1, section 10.3)."""

    def band(name: str) -> float:
        value = params.num(f"po74.tolerance_{name}_ratio") * q_max_mvar
        low = params.num(f"po74.tolerance_{name}_min_mvar")
        high = params.num(f"po74.tolerance_{name}_max_mvar")
        return min(max(value, low), high)

    if q_req_mvar == 0.0:
        return band("wide")
    same_direction = q_mvar * q_req_mvar >= 0.0
    above = abs(q_mvar) > abs(q_req_mvar)
    if p_mw <= 0.0:
        if not same_direction:
            low = abs(q_req_mvar) + params.num("po74.tolerance_narrow_min_mvar")
            high = abs(q_req_mvar) + params.num("po74.tolerance_narrow_max_mvar")
            value = abs(q_req_mvar) + params.num("po74.tolerance_narrow_ratio") * q_max_mvar
            return min(max(value, low), high)
        return band("narrow") if above else abs(q_req_mvar)
    if abs(q_req_mvar) <= params.num("po74.tolerance_wide_ratio") * q_max_mvar:
        return band("wide")
    return band("wide") if same_direction and above else band("narrow")


def settle(
    params: VoltageControlParams, hours: pd.DataFrame, modality: Modality, *, installed_mw: float
) -> pd.DataFrame:
    """Monthly settlement of hourly rows (UTC index) with ``p_net_mw``, ``q_req_mvar`` (capped at
    the mandatory capability), ``q_mvar``, ``pma`` and ``extra_losses_mw``."""
    local = pd.DatetimeIndex(hours.index).tz_convert(MADRID_TZ)
    rows: list[dict[str, Any]] = []
    for month, chunk in hours.groupby(local.strftime("%Y-%m")):
        variable = penalty = q_total = q_absorbed = 0.0
        required_np = delivered_np = 0.0
        for p_net, q_req, q, pma in zip(
            chunk["p_net_mw"], chunk["q_req_mvar"], chunk["q_mvar"], chunk["pma"], strict=True
        ):
            delivered = min(abs(q), abs(q_req)) if q * q_req > 0.0 else 0.0
            q_total += delivered
            q_absorbed += delivered if q_req < 0.0 else 0.0
            variable += delivered * energy_price_eur(params, modality, p_net_mw=p_net, pma=pma)
            tolerance = q_tolerance_mvar(
                params, q_req_mvar=q_req, q_mvar=q, p_mw=p_net, q_max_mvar=installed_mw
            )
            if q_req != 0.0 and abs(q_req - q) > tolerance:
                penalty += penalty_eur(
                    params, modality, q_mvarh=abs(q_req - q), p_net_mw=p_net, pma=pma
                )
            if p_net <= 0.0:
                required_np += abs(q_req)
                delivered_np += delivered
        days = len(set(pd.DatetimeIndex(chunk.index).tz_convert(MADRID_TZ).date))
        share = delivered_np / required_np if required_np > 0.0 else 0.0
        fixed = fixed_term_eur(
            params, modality, installed_mw=installed_mw, days=days, delivered_share=share
        )
        loss_cost = float((chunk["extra_losses_mw"] * chunk["pma"]).sum())
        rows.append(
            {
                "month": str(month),
                "q_mvarh": q_total,
                "q_absorbed_mvarh": q_absorbed,
                "delivered_share_nonpositive": share,
                "variable_eur": variable,
                "fixed_eur": fixed,
                "penalty_eur": penalty,
                "loss_cost_eur": loss_cost,
                "net_eur": variable + fixed - penalty - loss_cost,
            }
        )
    return pd.DataFrame(rows)


# --- network ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class OperatingPoint:
    p_pv_mw: float
    q_pv_mvar: float
    p_bess_mw: float
    q_bess_mvar: float
    p_poi_mw: float
    q_poi_mvar: float
    u_poi_kv: float
    p_losses_mw: float


def _headroom(s_mva: float, p_mw: float) -> float:
    return float(np.sqrt(max(0.0, s_mva**2 - p_mw**2)))


def _split(plant: VoltagePlant, p_mw: float) -> tuple[float, float, float, float]:
    """P of PV and BESS and their reactive headroom; export on PV, import on the BESS."""
    p_pv, p_bess = max(p_mw, 0.0), min(p_mw, 0.0)
    return p_pv, p_bess, _headroom(plant.pv_s_mva, p_pv), _headroom(plant.bess_s_mva, p_bess)


def _power_flow(plant: VoltagePlant, p_mw: float, q_conv_mvar: float) -> PowerFlowResult | None:
    p_pv, p_bess, cap_pv, cap_bess = _split(plant, p_mw)
    share = cap_pv / (cap_pv + cap_bess)
    try:
        result = run_power_flow(
            plant.network,
            p_pv_mw=p_pv,
            q_pv_mvar=q_conv_mvar * share,
            p_bess_mw=p_bess,
            q_bess_mvar=q_conv_mvar * (1.0 - share),
        )
    except LoadflowNotConverged:
        return None
    return result if result.converged else None


def _set_source_voltage(plant: VoltagePlant, u_src_pu: float) -> None:
    net = plant.network.net
    net.ext_grid.at[plant.network.ext_grid_idx, "vm_pu"] = u_src_pu


def _point(plant: VoltagePlant, p_mw: float, q_conv: float, pf: PowerFlowResult) -> OperatingPoint:
    p_pv, p_bess, cap_pv, cap_bess = _split(plant, p_mw)
    share = cap_pv / (cap_pv + cap_bess)
    return OperatingPoint(
        p_pv_mw=p_pv,
        q_pv_mvar=q_conv * share,
        p_bess_mw=p_bess,
        q_bess_mvar=q_conv * (1.0 - share),
        p_poi_mw=pf.p_poi_mw,
        q_poi_mvar=pf.q_poi_mvar,
        u_poi_kv=pf.v_poi_pu * plant.u_base_kv,
        p_losses_mw=pf.p_losses_mw,
    )


def _solve_q(
    plant: VoltagePlant, p_mw: float, mismatch_of: Callable[[PowerFlowResult], float]
) -> OperatingPoint:
    """Converter Q that zeroes ``mismatch_of`` (increasing in Q) with exact AC power flow."""
    _, _, cap_pv, cap_bess = _split(plant, p_mw)
    q_cap = cap_pv + cap_bess

    def mismatch(q_conv: float) -> float:
        pf = _power_flow(plant, p_mw, q_conv)
        if pf is None:
            raise RuntimeError(f"no power flow at P={p_mw} MW, Q={q_conv:.1f} Mvar")
        return mismatch_of(pf)

    step = plant.q_obligatory_mvar / 2
    low, high = -plant.q_obligatory_mvar, plant.q_obligatory_mvar
    while mismatch(low) > 0.0 and low > -q_cap:
        low = max(low - step / 2, -q_cap)
    while mismatch(high) < 0.0 and high < q_cap:
        high = min(high + step, q_cap)
    if mismatch(low) > 0.0 or mismatch(high) < 0.0:
        raise RuntimeError(f"required Q out of converter capability at P={p_mw} MW")
    q_conv = float(brentq(mismatch, low, high, xtol=_Q_TOL_MVAR))
    pf = _power_flow(plant, p_mw, q_conv)
    assert pf is not None
    return _point(plant, p_mw, q_conv, pf)


def solve_unity_point(plant: VoltagePlant, *, p_mw: float, u_src_pu: float) -> OperatingPoint:
    """``Q_POI = 0``: what the plant does under the unpaid basic service (§6.1.1 a)."""
    _set_source_voltage(plant, u_src_pu)
    return _solve_q(plant, p_mw, lambda pf: pf.q_poi_mvar)


def solve_operating_point(
    plant: VoltagePlant, params: VoltageControlParams, *, p_mw: float, u_src_pu: float
) -> OperatingPoint:
    """Closed loop ``Q_POI = clamp(Qreq(U_POI), ±Q_mandatory)`` with exact AC power flow."""
    _set_source_voltage(plant, u_src_pu)

    def mismatch(pf: PowerFlowResult) -> float:
        required = q_required_mvar(
            params,
            u_ref_kv=params.num("po74.u_ref_kv"),
            u_kv=pf.v_poi_pu * plant.u_base_kv,
            u_base_kv=plant.u_base_kv,
            q_max_mvar=plant.q_obligatory_mvar,
        )
        limit = plant.q_obligatory_mvar
        return pf.q_poi_mvar - max(-limit, min(limit, required))

    return _solve_q(plant, p_mw, mismatch)


def _at_nominal_poi(plant: VoltagePlant) -> VoltagePlant:
    """Copy of the plant with its POI held at 1.0 pu: the grid impedance made negligible."""
    network = copy.deepcopy(plant.network)
    for column in ("rft_pu", "xft_pu", "rtf_pu", "xtf_pu"):
        network.net.impedance.at[network.thevenin_idx, column] = _STIFF_GRID_PU
    network.net.ext_grid.at[network.ext_grid_idx, "vm_pu"] = 1.0
    return replace(plant, network=network)


def _transformer_s_ratio(plant: VoltagePlant) -> float:
    """Highest apparent power over rating among all transformer windings (last power flow)."""
    net = plant.network.net
    res = net.res_trafo
    s_mva = np.maximum(np.hypot(res.p_hv_mw, res.q_hv_mvar), np.hypot(res.p_lv_mw, res.q_lv_mvar))
    return float((s_mva / (net.trafo.sn_mva * net.trafo.parallel)).max())


def pq_capability(plant: VoltagePlant, params: VoltageControlParams) -> pd.DataFrame:
    """Largest injection and absorption at the POI (1.0 pu) for each converter P."""
    u_min, u_max = params.num("po74.u_bus_min_pu"), params.num("po74.u_bus_max_pu")
    plant = _at_nominal_poi(plant)

    def plant_buses() -> pd.Series:
        net = plant.network.net
        return net.res_bus.vm_pu.drop(index=net.ext_grid.bus)  # the source is not the plant's

    def feasible(p_mw: float, q_conv: float) -> PowerFlowResult | None:
        pf = _power_flow(plant, p_mw, q_conv)
        if pf is None:
            return None
        u_bus = plant_buses()
        inside = (
            max(pf.trafo_loading_pct.values()) <= _LOADING_MAX_PCT
            and _transformer_s_ratio(plant) <= 1.0
            and u_bus.min() >= u_min
            and u_bus.max() <= u_max
        )
        return pf if inside else None

    low = -int(plant.bess_p_max_mw // _CURVE_STEP_MW) * _CURVE_STEP_MW
    rows: list[dict[str, float]] = []
    for step in range(low, int(plant.p_access_mw) + 1, _CURVE_STEP_MW):
        p_mw = float(step)
        _, _, cap_pv, cap_bess = _split(plant, p_mw)
        if feasible(p_mw, 0.0) is None:
            continue  # outside the ratings or the voltage band already without reactive power
        for sign in (1.0, -1.0):
            magnitude = cap_pv + cap_bess
            if feasible(p_mw, sign * magnitude) is None:
                good, bad = 0.0, magnitude
                for _ in range(_BISECTIONS):
                    middle = (good + bad) / 2
                    if feasible(p_mw, sign * middle) is None:
                        bad = middle
                    else:
                        good = middle
                magnitude = good
            pf = feasible(p_mw, sign * magnitude)
            assert pf is not None
            rows.append(
                {
                    "p_target_mw": p_mw,
                    "p_conv_mw": p_mw,
                    "q_conv_mvar": sign * magnitude,
                    "p_poi_mw": pf.p_poi_mw,
                    "q_poi_mvar": pf.q_poi_mvar,
                    "u_poi_pu": pf.v_poi_pu,
                    "u_bus_min_pu": float(plant_buses().min()),
                    "u_bus_max_pu": float(plant_buses().max()),
                    "trafo_loading_pct": max(pf.trafo_loading_pct.values()),
                    "trafo_s_ratio": _transformer_s_ratio(plant),
                }
            )
    return pd.DataFrame(rows)


# --- real year -------------------------------------------------------------------------------


def _source_levels(params: VoltageControlParams) -> np.ndarray:
    """Source voltage of each local hour of the day, pu."""
    night = params.num("po74.u_grid_night_pu")
    morning = params.num("po74.u_grid_morning_pu")
    day = params.num("po74.u_grid_day_pu")
    evening = params.num("po74.u_grid_evening_pu")
    levels = [night] * 7 + [morning] * 3 + [day] * 8 + [evening] * 5 + [night]
    return np.array(levels)


def hourly_reactive(
    plant: VoltagePlant,
    params: VoltageControlParams,
    dispatch: pd.DataFrame,
    *,
    offset_pu: float = 0.0,
) -> pd.DataFrame:
    """Add the closed-loop reactive power to hourly ``p_mw`` and ``pma`` (UTC index)."""
    local = pd.DatetimeIndex(dispatch.index).tz_convert(MADRID_TZ)
    u_src = _source_levels(params)[local.hour] + offset_pu
    p = dispatch["p_mw"].to_numpy(dtype=float)
    nodes = np.arange(
        np.floor(min(p.min(), 0.0) / _P_NODE_STEP_MW) * _P_NODE_STEP_MW,
        np.ceil(p.max() / _P_NODE_STEP_MW) * _P_NODE_STEP_MW + 1,
        _P_NODE_STEP_MW,
    )
    q = np.zeros(len(p))
    extra = np.zeros(len(p))
    for level in np.unique(u_src):
        points = [
            solve_operating_point(plant, params, p_mw=float(x), u_src_pu=float(level))
            for x in nodes
        ]
        base = [
            solve_unity_point(plant, p_mw=float(x), u_src_pu=float(level)).p_losses_mw
            for x in nodes
        ]
        mask = u_src == level
        q[mask] = np.interp(p[mask], nodes, [pt.q_poi_mvar for pt in points])
        extra[mask] = np.interp(
            p[mask], nodes, [pt.p_losses_mw - b for pt, b in zip(points, base, strict=True)]
        )
    out = dispatch.copy()
    out["p_net_mw"] = np.where(p > _NO_EXPORT_MW, p, 0.0)
    out["q_req_mvar"] = q
    out["q_mvar"] = q
    out["extra_losses_mw"] = extra
    return out


def year_dispatch(
    reg: Registry,
    *,
    start: date = DEFAULT_YEAR_START,
    end: date = DEFAULT_YEAR_END,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
) -> pd.DataFrame:
    """Hourly export of the published year (unchanged dispatch) and day-ahead price."""
    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    quarters = simulate_year_detailed(
        weather_h=weather_h, prices_df=prices_df, start=start, end=end, reg=reg
    ).quarters
    price = prices_df["price_es_eur_per_mwh"].reindex(quarters.index)
    frame = pd.DataFrame({"p_mw": quarters["p_export_mw"], "pma": price})
    return frame.resample("1h").mean().dropna()


def run_voltage_control(
    *, registry_dir: Path = DEFAULT_REGISTRY_DIR, adr_dir: Path = DEFAULT_ADR_DIR
) -> dict[str, Any]:
    """P-Q curve and settlement of the real year under the illustrative voltage (ADR 0031)."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    params = load_voltage_control_parameters(adr_dir=adr_dir)
    plant = load_voltage_plant(registry_dir, adr_dir)
    curve = pq_capability(plant, params)
    dispatch = year_dispatch(reg)
    shift = params.num("po74.u_grid_sensitivity_pu")
    modalities: tuple[Modality, ...] = ("tr", "fixed")
    months: dict[str, list[dict[str, Any]]] = {}
    totals: dict[str, dict[str, float]] = {}
    sensitivity: list[dict[str, Any]] = []
    for offset in (-shift, 0.0, shift):
        hours = hourly_reactive(plant, params, dispatch, offset_pu=offset)
        for modality in modalities:
            table = settle(params, hours, modality, installed_mw=plant.installed_mw)
            total = {
                key: round(float(table[key].sum()), 2)
                for key in table.columns
                if key not in ("month", "delivered_share_nonpositive")
            }
            sensitivity.append({"offset_pu": offset, "modality": modality, **total})
            if offset == 0.0:
                totals[modality] = total
                months[modality] = [
                    {k: v if isinstance(v, str) else round(float(v), 3) for k, v in row.items()}
                    for row in table.to_dict("records")
                ]
    return {
        "label": "Ingreso potencial bajo consigna de tensión ilustrativa (ADR 0031).",
        "period_start_local": DEFAULT_YEAR_START.isoformat(),
        "period_end_local": DEFAULT_YEAR_END.isoformat(),
        "q_obligatory_mvar": plant.q_obligatory_mvar,
        "installed_mw": plant.installed_mw,
        "u_ref_kv": params.num("po74.u_ref_kv"),
        "months": months,
        "totals": totals,
        "sensitivity": sensitivity,
        "pq_curve": [
            {k: round(float(v), 3) for k, v in row.items()} for row in curve.to_dict("records")
        ],
        "assumptions": [
            "La tensión de red y la consigna son ilustrativas: REE no las publica por nudo.",
            "Reglas de la resolución de 30-6-2026 aplicadas a todo el año (contrafactual).",
            "Cumplimiento perfecto: sin penalizaciones.",
            "El coste son las pérdidas frente a factor de potencia unidad, sin peajes.",
            "El despacho de potencia activa es el del año publicado y no cambia.",
        ],
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "parameters_sha256": params.sha256,
        "weather_file": DEFAULT_WEATHER_CSV.name,
        "market_file": DEFAULT_MARKET_CSV.name,
        "seed": None,
        "disclaimer": "Planta ficticia: física, mercado y meteorología reales.",
    }


def write_voltage_artifact(payload: dict[str, Any], *, out_dir: Path = DEFAULT_RUNS_DIR) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / "voltage_control.json"
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    path.write_text(text, encoding="utf-8", newline="\n")
    return path
