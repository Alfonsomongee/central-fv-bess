/* Generated from year.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `year.json`: one simulated year with real weather and prices, by day (ADR 0020), and the ten-year ageing projection (ADR 0023).
 */
export interface YearRun {
  manifest: {
    year_id: string;
    period_start_local: string;
    period_end_local: string;
    engine_version: string;
    registry_hash: string;
    fictional_plant_disclaimer: string;
    model_scope: string;
    sources: {
      weather: {
        provider: string;
        file: string;
        license: string;
      };
      market: {
        provider: string;
        file: string;
        license: string;
      };
    };
    assumptions: {
      [k: string]: string;
    };
    illustrative_parameters: string[];
    /**
     * Keys of `days`, in order.
     */
    columns: string[];
    /**
     * Totals of the year.
     */
    kpis: {
      days: number;
      pv_ac_available_gwh: number;
      poi_export_gwh: number;
      pv_curtailed_mwh: number;
      pv_only_curtailed_mwh: number;
      bess_discharged_gwh: number;
      bess_equivalent_cycles: number;
      bess_aux_gwh: number;
      bess_temp_cell_max_c: number;
      bess_thermal_alarm_quarters: number;
      revenue_eur: number;
      cycle_cost_eur: number;
      ems_rules_revenue_eur: number;
      ems_rules_added_revenue_eur: number;
      pv_only_revenue_eur: number;
      bess_added_revenue_eur: number;
      days_pv_cannot_recharge: number;
      days_with_negative_prices: number;
      days_with_overnight_carryover: number;
      bess_usable_energy_mwh: number;
      soh_year_10_pct: number;
      usable_energy_year_10_mwh: number;
      cumulative_efc_year_10: number;
    };
  };
  /**
   * Local days, in order.
   */
  dates: string[];
  /**
   * One value per date.
   */
  days: {
    /**
     * Available AC PV energy.
     */
    pv_ac_available_mwh: number[];
    /**
     * PV energy curtailed with battery.
     */
    pv_curtailed_mwh: number[];
    /**
     * Energy delivered to the grid.
     */
    poi_export_mwh: number[];
    /**
     * AC energy into the battery.
     */
    bess_charged_mwh: number[];
    /**
     * AC energy out of the battery.
     */
    bess_discharged_mwh: number[];
    /**
     * Auxiliary consumption.
     */
    bess_aux_mwh: number[];
    /**
     * Highest mean cell temperature.
     */
    bess_temp_cell_max_c: number[];
    /**
     * Quarter hours with the thermal alarm active.
     */
    bess_thermal_alarm_quarters: number[];
    /**
     * State of charge at the end of the day.
     */
    soc_end_pct: number[];
    /**
     * Highest state of charge.
     */
    soc_max_pct: number[];
    /**
     * Gross OMIE revenue with battery.
     */
    revenue_eur: number[];
    /**
     * Cycling cost.
     */
    cycle_cost_eur: number[];
    /**
     * Gross revenue of the fixed rules.
     */
    ems_rules_revenue_eur: number[];
    /**
     * Counterfactual without battery.
     */
    pv_only_revenue_eur: number[];
    /**
     * Counterfactual: PV energy curtailed.
     */
    pv_only_curtailed_mwh: number[];
    /**
     * Mean OMIE price.
     */
    price_mean_eur_per_mwh: number[];
    /**
     * Lowest OMIE price.
     */
    price_min_eur_per_mwh: number[];
    /**
     * Highest OMIE price.
     */
    price_max_eur_per_mwh: number[];
    /**
     * Quarter hours with a negative price.
     */
    negative_price_quarters: number[];
    /**
     * Energy the PV could store that day within the power limit.
     */
    pv_recharge_possible_mwh: number[];
  };
  /**
   * Year 0 is the new battery.
   */
  degradation_10y: AgeingYear[];
}
/**
 * State of the battery at the end of one year.
 */
export interface AgeingYear {
  year: number;
  soh_pct: number;
  calendar_loss_pct: number;
  cycling_loss_pct: number;
  usable_energy_mwh: number;
  cumulative_efc: number;
  projected_shifted_mwh: number;
  projected_added_revenue_eur: number;
}
