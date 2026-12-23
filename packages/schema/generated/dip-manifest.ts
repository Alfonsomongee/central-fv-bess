/* Generated from dip-manifest.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Provenance, limits, checks and results of a published voltage dip run (ADR 0030, VALIDATION §2.10).
 */
export interface DipManifest {
  event_id: string;
  case: "voltage-dip";
  /**
   * What the model is and is not: phasor RMS, never EMT, no compliance claim.
   */
  model_scope: string;
  /**
   * Shown next to the figures: the plant does not exist.
   */
  fictional_plant_disclaimer: string;
  /**
   * Limits that must be read next to the result.
   *
   * @minItems 1
   */
  not_modelled: [string, ...string[]];
  /**
   * Whether the grid-forming case is part of the run.
   */
  gfm_published: boolean;
  /**
   * Why the grid-forming case is not published.
   */
  gfm_exclusion_reason: string;
  gfl_model: string;
  engine_version: string;
  andes_version: string;
  registry_hash: string;
  /**
   * File with the parameters of the test, relative to the repository.
   */
  parameters_file: string;
  /**
   * Hash of the values of that file, computed as registry_hash.
   */
  parameters_sha256: string;
  scr_key: string;
  /**
   * Short-circuit ratio of the external grid, illustrative.
   */
  scr_ratio: number;
  /**
   * Three-phase balanced fault.
   */
  fault: {
    time_s: number;
    clear_s: number;
    /**
     * Illustrative.
     */
    reactance_pu: number;
  };
  timestep_ms: number;
  export_step_ms: number;
  window_duration_s: number;
  /**
   * Rows of the Parquet.
   */
  steps: number;
  illustrative_parameters: string[];
  validation_checks: {
    converged: boolean;
    step_halving_pass: boolean;
    step_halving_iq_diff_pct: number;
    settled_inside_band: boolean;
    response_time_within_limit: boolean;
    current_within_limit: boolean;
    inside_ride_through_profile: boolean;
    active_power_recovery_within_limit: boolean;
  };
  kpis: {
    /**
     * Active power before the fault, positive towards the grid.
     */
    p_before_mw: number;
    /**
     * Highest voltage at the point of connection while the fault lasts.
     */
    v_poi_residual_pu: number;
    /**
     * Mean reactive current of the battery once settled and until the fault clears; positive when it raises the voltage.
     */
    iq_during_fault_mean_pu: number;
    /**
     * Time to reach the required share of the reactive current; null if it is not reached.
     */
    iq_response_time_ms: number | null;
    /**
     * Length of that settled window.
     */
    iq_settled_window_ms: number;
    /**
     * Lowest ratio between the injected and the required reactive current in that window.
     */
    iq_to_required_min_ratio: number;
    /**
     * Highest converter current, on its rating.
     */
    i_max_pu: number;
    /**
     * Time to recover the active power once the voltage is back; null if it is not recovered.
     */
    p_recovery_after_voltage_s: number | null;
    /**
     * Voltage at the end of the window.
     */
    v_poi_end_pu: number;
    /**
     * Highest voltage after clearing. It comes from the generic model and is not validated.
     */
    v_poi_max_after_clear_pu: number;
    /**
     * Time above the highest operating voltage after clearing.
     */
    v_poi_above_v_max_ms: number;
  };
}
