/* Generated from event-manifest.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Metadata, provenance, validation checks and KPIs for a published RMS dynamic event run (ADR 0011, VALIDATION §2.4).
 */
export interface EventManifest {
  event_id: string;
  /**
   * Explicit boundary statement: phasor RMS, never EMT.
   */
  model_scope: string;
  fictional_plant_disclaimer: string;
  engine_version: string;
  andes_version: string;
  registry_hash: string;
  gfm_model: string;
  gfl_model: string;
  timestep_ms: number;
  export_step_ms: number;
  window_duration_s: number;
  contingency_time_s: number;
  steps: number;
  illustrative_parameters: string[];
  assumptions: {
    solver: string;
    system_equivalent: string;
    gfm_control: string;
    gfl_control: string;
    limits: string;
  };
  validation_checks: {
    gfm_converged: boolean;
    gfl_converged: boolean;
    step_halving_nadir_diff_pct: number;
    step_halving_pass: boolean;
    gfm_params_in_et_gfm_range: boolean;
  };
  kpis: {
    contingency_trip_mw: number;
    bess_initial_power_mw: number;
    nominal_frequency_hz: number;
    f_nadir_gfm_hz: number;
    f_nadir_gfl_hz: number;
    f_nadir_improvement_mhz: number;
    t_nadir_gfm_s: number;
    t_nadir_gfl_s: number;
    rocof_gfm_hz_per_s: number;
    rocof_gfl_hz_per_s: number;
    p_bess_gfm_peak_mw: number;
    p_bess_gfl_peak_mw: number;
    p_bess_gfm_delta_mw: number;
    p_bess_gfl_delta_mw: number;
    v_poi_gfm_min_pu: number;
    v_poi_gfl_min_pu: number;
  };
}
