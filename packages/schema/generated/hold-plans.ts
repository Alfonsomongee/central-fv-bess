/* Generated from hold-plans.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `runs/<day>.hold-plans.json`: what the plant does if its battery stores from noon and sells from each quarter of an hour on (ADR 0049).
 */
export interface HoldPlans {
  schema_version: 1;
  fictional_plant_disclaimer: string;
  engine_version: string;
  registry_hash: string;
  /**
   * The published day that the plans start from: its prices, its sun and its battery until noon.
   */
  run: {
    run_id: string;
    date: string;
    parquet_sha256: string;
    steps: number;
    timestep_min: number;
  };
  /**
   * Boundary of the income: it is not the one of the figures of the run.
   */
  scope: string;
  /**
   * What the battery does before and after the release.
   */
  rule: string;
  /**
   * Quarter of the run in which the plans begin.
   */
  start_step: number;
  /**
   * State of charge when the plans begin.
   */
  start_soc_pct: number;
  /**
   * State of charge at which the battery stops selling.
   */
  reserve_soc_pct: number;
  /**
   * Day-ahead price of each quarter from the start, as in the run: the cover draws it before the run arrives.
   */
  price_es_eur_per_mwh: number[];
  /**
   * Income since the start without a battery, at the end of each quarter.
   */
  pv_only_revenue_eur: number[];
  /**
   * One for each quarter in which the battery can start to sell; the last one never does.
   *
   * @minItems 1
   */
  plans: [HoldPlan, ...HoldPlan[]];
}
export interface HoldPlan {
  /**
   * First quarter in which the battery sells.
   */
  release_step: number;
  /**
   * PV power delivered, after curtailment.
   */
  p_pv_mw: number[];
  /**
   * Battery power: positive when it discharges, negative in charge.
   */
  p_bess_mw: number[];
  /**
   * Power towards the grid.
   */
  p_poi_mw: number[];
  /**
   * State of charge at the end of each quarter.
   */
  soc_pct: number[];
  /**
   * Income since the start, at the end of each quarter.
   */
  revenue_eur: number[];
}
