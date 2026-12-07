"""Deterministic PV field layout derived strictly from data/registry/ (ADR 0001 + ADR 0005)."""

from __future__ import annotations

from dataclasses import dataclass

from vega.registry.check import Registry


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


@dataclass(frozen=True)
class PVLayout:
    """Derived integer counts and nameplate ratings of the PV field."""

    target_dc_mwp: float
    installed_dc_mwp: float
    dc_ac_ratio_actual: float
    module_power_wp: float
    modules_per_string: int
    strings_per_tracker: int
    string_power_kwp: float
    module_count: int
    string_count: int
    tracker_count: int
    inverter_count: int
    inverters_per_station: int
    mv_station_count: int
    mv_feeder_count: int
    mv_stations_per_feeder: int
    total_inverter_ac_mw: float
    total_inverter_apparent_mva: float
    row_pitch_m: float
    tracker_length_m: float


def compute_pv_layout(reg: Registry) -> PVLayout:
    """Derive modules, strings, 1P trackers, string inverters and MV stations from the registry."""
    target_dc_mwp = _num(reg, "pv.dc_power_mwp")
    target_ac_mw = _num(reg, "pv.ac_power_mw")
    module_wp = _num(reg, "pv.module_power_wp")
    module_length_m = _num(reg, "pv.module_length_m")
    module_width_m = _num(reg, "pv.module_width_m")
    modules_per_string = round(_num(reg, "pv.modules_per_string_count"))
    gcr = _num(reg, "pv.tracker_gcr_ratio")

    inv_ac_kw = _num(reg, "pv.inverter_ac_power_kw")
    inv_s_kva = _num(reg, "pv.inverter_apparent_power_kva")
    station_mva = _num(reg, "pv.mv_station_rating_mva")
    mv_feeder_count = round(_num(reg, "pv.mv_feeder_count"))

    inverter_count = round((target_ac_mw * 1000.0) / inv_ac_kw)
    inverters_per_station = round((station_mva * 1000.0) / inv_s_kva)
    if inverter_count % inverters_per_station != 0:
        raise ValueError(
            f"inverter_count={inverter_count} is not divisible by "
            f"inverters_per_station={inverters_per_station}"
        )
    mv_station_count = inverter_count // inverters_per_station
    if mv_station_count % mv_feeder_count != 0:
        raise ValueError(
            f"mv_station_count={mv_station_count} is not divisible by "
            f"mv_feeder_count={mv_feeder_count}"
        )
    mv_stations_per_feeder = mv_station_count // mv_feeder_count

    # Standard 1P tracker row carries 2 strings in series layout (56 modules, ~73 m).
    strings_per_tracker = 2
    string_power_kwp = (modules_per_string * module_wp) / 1000.0
    tracker_power_kwp = strings_per_tracker * string_power_kwp
    trackers_per_station = round((target_dc_mwp * 1000.0) / (mv_station_count * tracker_power_kwp))
    tracker_count = trackers_per_station * mv_station_count
    string_count = tracker_count * strings_per_tracker
    module_count = string_count * modules_per_string

    installed_dc_mwp = (module_count * module_wp) / 1e6
    total_inverter_ac_mw = (inverter_count * inv_ac_kw) / 1000.0
    total_inverter_apparent_mva = (inverter_count * inv_s_kva) / 1000.0
    dc_ac_ratio_actual = installed_dc_mwp / total_inverter_ac_mw

    # In 1P portrait configuration, module length is the collector chord across the E-W row pitch.
    row_pitch_m = module_length_m / gcr
    tracker_length_m = modules_per_string * strings_per_tracker * module_width_m

    return PVLayout(
        target_dc_mwp=target_dc_mwp,
        installed_dc_mwp=installed_dc_mwp,
        dc_ac_ratio_actual=dc_ac_ratio_actual,
        module_power_wp=module_wp,
        modules_per_string=modules_per_string,
        strings_per_tracker=strings_per_tracker,
        string_power_kwp=string_power_kwp,
        module_count=module_count,
        string_count=string_count,
        tracker_count=tracker_count,
        inverter_count=inverter_count,
        inverters_per_station=inverters_per_station,
        mv_station_count=mv_station_count,
        mv_feeder_count=mv_feeder_count,
        mv_stations_per_feeder=mv_stations_per_feeder,
        total_inverter_ac_mw=total_inverter_ac_mw,
        total_inverter_apparent_mva=total_inverter_apparent_mva,
        row_pitch_m=row_pitch_m,
        tracker_length_m=tracker_length_m,
    )
