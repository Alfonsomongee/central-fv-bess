"""End-to-end validation of the published 2026-05-26 launch-day Parquet and manifest (T12)."""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
import pytest

from vega.defaults import DEFAULT_LAUNCH_DAY, DEFAULT_RUNS_DIR, REPO_ROOT
from vega.registry.check import load_registry
from vega.sim import run_launch_day
from vega.topology import load_topology


@pytest.mark.heavy
def test_published_launch_day_artifacts_are_fresh_and_valid() -> None:
    """Published Parquet + manifest match fresh run_launch_day() and satisfy VALIDATION §1 & §4."""
    date_iso = DEFAULT_LAUNCH_DAY.isoformat()
    parquet_path = DEFAULT_RUNS_DIR / f"{date_iso}.parquet"
    manifest_path = DEFAULT_RUNS_DIR / f"{date_iso}.manifest.json"
    assert parquet_path.is_file(), "Run `python -m vega run launch-day` to generate Parquet"
    assert manifest_path.is_file(), "Run `python -m vega run launch-day` to generate manifest"

    reg = load_registry()
    assert reg.ok
    topo = load_topology(registry=reg)
    assert topo.ok

    fresh = run_launch_day(launch_day=DEFAULT_LAUNCH_DAY)
    saved_df = pd.read_parquet(parquet_path)
    saved_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    # Reproducibility across platforms (VALIDATION §1: <= 1e-9 relative). "Relative" is taken
    # per column against the column's largest magnitude, so values that are ~0 by construction
    # (e.g. p_bess_mw at rest) are judged at the scale of the signal, not divided by ~0.
    rel_tol = 1e-9
    assert list(saved_df.columns) == list(fresh.timeseries.columns)
    assert len(saved_df) == 96
    for col in saved_df.columns:
        if pd.api.types.is_numeric_dtype(saved_df[col]) and not pd.api.types.is_bool_dtype(
            saved_df[col]
        ):
            saved = saved_df[col].to_numpy(dtype=float)
            new = fresh.timeseries[col].to_numpy(dtype=float)
            scale = max(float(np.max(np.abs(new))), float(np.finfo(float).tiny))
            rel_err = float(np.max(np.abs(saved - new))) / scale
            assert rel_err <= rel_tol, (
                f"Column {col} drifted {rel_err:.3e} (> {rel_tol:g} relative) from a fresh run; "
                "regenerate with `vega run launch-day`"
            )
        else:
            assert list(saved_df[col]) == list(fresh.timeseries[col]), col

    # Provenance fields required by docs/VALIDATION.md §4.
    assert saved_manifest["registry_hash"] == reg.registry_hash
    assert saved_manifest["topology_hash"] == topo.topology_hash
    assert saved_manifest["illustrative_parameters"] == [
        "bess.thermal_ambient_coupling_ratio",
        "bess.thermal_load_exponent_ratio",
        "bess.thermal_rise_full_load_c",
        "bess.thermal_time_constant_h",
        "grid.scr_normal_ratio",
        "grid.scr_weak_ratio",
        "grid.x_over_r_ratio",
    ]
    assert saved_manifest["kpis"] == fresh.manifest["kpis"]
    assert saved_manifest["chapters"] == fresh.manifest["chapters"]

    # VALIDATION §1 invariants directly checked on the published Parquet artifact.
    s_base = float(reg.parameters["substation.transformer_rating_mva"].value)  # type: ignore[arg-type]
    p_access = float(reg.parameters["poi.access_capacity_mw"].value)  # type: ignore[arg-type]
    soc_min = float(reg.parameters["bess.soc_min_pct"].value)  # type: ignore[arg-type]
    soc_max = float(reg.parameters["bess.soc_max_pct"].value)  # type: ignore[arg-type]
    soc_init = float(reg.parameters["market.initial_soc_pct"].value)  # type: ignore[arg-type]
    bal = (
        saved_df["p_pv_mw"]
        + saved_df["p_bess_mw"]
        - saved_df["p_losses_mw"]
        - saved_df["p_aux_mw"]
        - saved_df["p_poi_mw"]
    )
    assert float(np.max(np.abs(bal.to_numpy(dtype=float)))) / s_base <= 1e-6
    assert float(saved_df["p_poi_mw"].max()) <= p_access + 1e-6
    assert float(saved_df["soc_pct"].min()) >= soc_min - 1e-6
    assert float(saved_df["soc_pct"].max()) <= soc_max + 1e-6
    assert float(saved_df["soc_pct"].iloc[-1]) >= soc_init - 1e-6
    assert saved_manifest["chapters"]["3_midday_charge_local"] >= "11:00"
    assert saved_manifest["chapters"]["3_midday_charge_local"] < "17:00"
    assert saved_manifest["chapters"]["4_evening_discharge_local"] >= "18:00"
    assert (REPO_ROOT / saved_manifest["sources"]["weather"]["file"]).is_file()
    assert (REPO_ROOT / saved_manifest["sources"]["market"]["file"]).is_file()

    # Counterfactual PV-only series (audit 2.3): consistent with the hybrid run and its own KPIs.
    dt_h = saved_manifest["timestep_min"] / 60.0
    kpis = saved_manifest["kpis"]
    assert saved_manifest["counterfactual_pv_only"]["columns"] == [
        "pv_only_p_pv_mw",
        "pv_only_p_pv_curtailed_mw",
        "pv_only_p_poi_mw",
        "pv_only_revenue_cum_eur",
    ]
    cf_pv = saved_df["pv_only_p_pv_mw"].to_numpy(dtype=float)
    cf_curt = saved_df["pv_only_p_pv_curtailed_mw"].to_numpy(dtype=float)
    avail = saved_df["p_pv_ac_available_mw"].to_numpy(dtype=float)
    price = saved_df["price_es_eur_per_mwh"].to_numpy(dtype=float)
    assert np.allclose(cf_pv + cf_curt, avail, rtol=0.0, atol=1e-9)
    assert np.all(cf_curt[price > 0.0] <= 1e-9)
    assert np.all(cf_pv[price <= 0.0] <= 1e-9)
    assert float(saved_df["pv_only_p_poi_mw"].max()) <= p_access + 1e-6
    # KPIs are rounded to 3 decimals (MWh) and 2 decimals (EUR) in the manifest.
    assert abs(float(np.sum(cf_curt) * dt_h) - kpis["pv_only_curtailed_mwh"]) <= 1e-3
    assert (
        abs(float(saved_df["pv_only_p_poi_mw"].sum() * dt_h) - kpis["pv_only_poi_net_export_mwh"])
        <= 1e-3
    )
    assert (
        abs(float(saved_df["pv_only_revenue_cum_eur"].iloc[-1]) - kpis["pv_only_revenue_eur"])
        <= 1e-2
    )
