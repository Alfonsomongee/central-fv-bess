/* Generated from run-manifest.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Metadata, provenance, checks and KPIs of one simulated day (`<name>.manifest.json`, next to its Parquet).
 */
export interface RunManifest {
  run_id: string;
  /**
   * Local day (Europe/Madrid).
   */
  date: string;
  /**
   * Rows of the Parquet: 96, or 92 and 100 when the clock changes.
   */
  steps: number;
  timestep_min: number;
  timezone_storage: "UTC";
  timezone_display: string;
  /**
   * Only in real days (ADR 0014 and 0015).
   */
  real_day_kind?: "observed" | "today" | "scheduled";
  /**
   * Only in `today`: end of the observed irradiance (a whole hour, or a quarter since ADR 0047).
   */
  observed_until_utc?: string | null;
  fictional_plant_disclaimer: string;
  engine_version: string;
  registry_hash: string;
  topology_hash: string;
  /**
   * Hash of the registry parameters that shape the PV production. Real days only; absent in files published before 2026-12-22.
   */
  pv_model_hash?: string;
  /**
   * Registry keys without a source that enter this run.
   */
  illustrative_parameters: string[];
  sources: {
    weather: Source;
    market: Source;
  };
  /**
   * Stated limits of the run, in words or as a number.
   */
  assumptions: {
    [k: string]: string | number;
  };
  counterfactual_pv_only: {
    label: string;
    definition: string;
    columns: string[];
    kpi_keys: string[];
  };
  pv_forecast?: PvForecastProvenance;
  ems: EmsComparison;
  /**
   * Derived counts and ratings of the PV field.
   */
  layout: {
    [k: string]: number;
  };
  validation_checks: {
    max_power_balance_error_pu: number;
    max_p_poi_mw: number;
    min_soc_pct: number;
    max_soc_pct: number;
    final_soc_pct: number;
    all_power_flows_converged: boolean;
  };
  kpis: RunKpis;
  /**
   * Local time of each step of the tour.
   */
  chapters: {
    [k: string]: string;
  };
}
/**
 * Where one input of the run comes from.
 */
export interface Source {
  provider: string;
  license: string;
  /**
   * Path in the repository; only for the published day.
   */
  file?: string;
  url?: string;
  satellite_url?: string;
  satellite_model?: string;
  forecast_url?: string;
  forecast_variables?: string;
  retrieved_utc?: string;
  observed_until_utc?: string;
  /**
   * Step of the satellite radiation, resampled to quarters of an hour with the same energy (ADR 0047). Absent in days made before it: hourly.
   */
  satellite_resolution_min?: 10 | 15 | 60;
  /**
   * Why the hourly radiation was used instead of the native one.
   */
  satellite_resolution_fallback?:
    "request_failed" | "invalid_payload" | "unsupported_step" | "incomplete" | "implausible";
}
/**
 * Which PV forecast the predictive controller used. Absent in files published before 2026-12-22.
 */
export interface PvForecastProvenance {
  /**
   * `d_minus_1`: published the day before. `same_day`: issued on the day itself.
   */
  origin: "d_minus_1" | "same_day" | null;
  /**
   * Issue the predictive controller planned with; null if the file did not record it.
   */
  issued_utc: string | null;
  /**
   * First issue archived for that day.
   */
  first_issued_utc: string | null;
  /**
   * Why there is no D-1 forecast, when there is none.
   */
  missing_reason: "no_snapshot" | "pv_model_changed" | "incomplete_snapshot" | null;
}
/**
 * Shadow comparison of dispatch strategies (ADR 0024).
 */
export interface EmsComparison {
  scope: string;
  /**
   * Available AC PV energy of the day, before curtailment.
   */
  pv_actual_mwh: number;
  /**
   * Forecast of the same quantity, or null.
   */
  pv_forecast_mwh: number | null;
  /**
   * Counterfactual without battery at the EMS boundary.
   */
  pv_only_revenue_eur: number;
  /**
   * Gross revenue of the optimum minus that of the predictive controller.
   */
  forecast_error_cost_eur: number | null;
  /**
   * The same difference after each one pays its cycling. Absent in files published before 2026-12-22.
   */
  forecast_error_net_eur?: number | null;
  strategies: {
    fixed_rules: EmsStrategy;
    /**
     * Null without a D-1 forecast.
     */
    predictive_mpc: EmsStrategy | null;
    perfect_foresight: EmsStrategy;
  };
}
/**
 * Result of one dispatch strategy over the day.
 */
export interface EmsStrategy {
  /**
   * Gross OMIE day-ahead revenue at the EMS boundary (no grid losses).
   */
  revenue_eur: number;
  /**
   * Discharged energy times the cycling cost of the registry.
   */
  cycle_cost_eur: number;
  /**
   * revenue_eur minus cycle_cost_eur.
   */
  net_after_cycle_cost_eur: number;
  /**
   * AC energy taken from the PV plant.
   */
  bess_charged_mwh: number;
  /**
   * AC energy delivered by the battery.
   */
  bess_discharged_mwh: number;
  /**
   * bess_discharged_mwh over the usable energy (SoC window).
   */
  bess_equivalent_cycles: number;
  /**
   * Available PV energy that is neither exported nor stored.
   */
  pv_curtailed_mwh: number;
  /**
   * State of charge at the end of the day. Absent in files published before 2026-12-22.
   */
  final_soc_pct?: number;
  added_value?: AddedValue;
}
/**
 * Signed contributions to revenue_eur minus ems.pv_only_revenue_eur; the four in EUR add up to total_eur to the cent (ADR 0042). Absent in files published before 2026-12-22.
 */
export interface AddedValue {
  /**
   * Energy that the battery delivers, at the price of that moment.
   */
  discharge_sale_eur: number;
  /**
   * What the stored energy would have earned (or cost, if bought) when it was stored. PV at a price of zero or below would not have been sold: 0.
   */
  charge_opportunity_eur: number;
  /**
   * PV that PV alone would have lost for lack of access, at the price of that moment. At a price of zero or below it is worth 0 until it is sold.
   */
  curtailment_avoided_eur: number;
  /**
   * Consumption of the battery auxiliaries, at the price of each moment.
   */
  auxiliaries_eur: number;
  /**
   * Sum of the four. Cycling is apart, in cycle_cost_eur.
   */
  total_eur: number;
  /**
   * PV energy used that PV alone would have curtailed, at any price.
   */
  curtailment_avoided_mwh: number;
  /**
   * Energy consumed by the battery auxiliaries.
   */
  auxiliaries_mwh: number;
}
/**
 * Totals of the day.
 */
export interface RunKpis {
  /**
   * DC-limited PV energy available before inverter clipping and curtailment.
   */
  pv_available_mwh: number;
  /**
   * PV energy delivered to the plant network after clipping and curtailment.
   */
  pv_ac_generated_mwh: number;
  /**
   * Energy lost to the AC limit of the inverters.
   */
  pv_clipped_inverter_mwh: number;
  /**
   * PV energy curtailed by the dispatch (price or access limit).
   */
  pv_curtailed_market_mwh: number;
  /**
   * PV energy curtailed by the plant controller at the point of connection.
   */
  pv_curtailed_ppc_mwh: number;
  /**
   * AC energy into the battery.
   */
  bess_charged_mwh: number;
  /**
   * AC energy out of the battery.
   */
  bess_discharged_mwh: number;
  /**
   * Discharged energy over the nominal energy. Kept for old readers.
   */
  bess_equivalent_cycles: number;
  /**
   * Discharged energy over the usable energy: the definition of the engine. Absent in files published before 2026-12-22.
   */
  bess_equivalent_cycles_usable?: number;
  /**
   * Energy-weighted OMIE price while charging.
   */
  bess_avg_charge_price_eur_per_mwh: number;
  /**
   * Energy-weighted OMIE price while discharging.
   */
  bess_avg_discharge_price_eur_per_mwh: number;
  /**
   * Discharge price minus charge price.
   */
  bess_captured_spread_eur_per_mwh: number;
  /**
   * Auxiliary consumption of the plant.
   */
  plant_aux_mwh: number;
  /**
   * Losses of the internal network and transformers.
   */
  grid_losses_mwh: number;
  /**
   * Net energy at the point of connection, positive to the grid.
   */
  poi_net_export_mwh: number;
  /**
   * Gross OMIE revenue of the plant with battery at the point of connection.
   */
  hybrid_revenue_eur: number;
  /**
   * Discharged energy times the cycling cost of the registry.
   */
  bess_cycle_cost_eur: number;
  /**
   * hybrid_revenue_eur minus bess_cycle_cost_eur.
   */
  hybrid_net_after_cycle_cost_eur: number;
  /**
   * Counterfactual: gross revenue with the battery stopped.
   */
  pv_only_revenue_eur: number;
  /**
   * hybrid_revenue_eur minus pv_only_revenue_eur.
   */
  bess_added_revenue_eur: number;
  /**
   * The same difference relative to the counterfactual.
   */
  bess_added_revenue_pct: number;
  /**
   * Counterfactual: PV energy curtailed.
   */
  pv_only_curtailed_mwh: number;
  /**
   * Counterfactual: net energy at the point of connection.
   */
  pv_only_poi_net_export_mwh: number;
  /**
   * pv_only_curtailed_mwh minus pv_curtailed_market_mwh.
   */
  curtailment_avoided_by_bess_mwh: number;
  /**
   * Lowest OMIE price of the day.
   */
  price_min_eur_per_mwh: number;
  /**
   * Highest OMIE price of the day.
   */
  price_max_eur_per_mwh: number;
}
