/* Generated from voltage-control.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Voltage control on the published year: potential revenue under an illustrative setpoint, and P-Q curve (ADR 0031).
 */
export interface VoltageControl {
  /**
   * What the figures are: potential, under an illustrative setpoint.
   */
  label: string;
  /**
   * Shown next to the figures: the plant does not exist.
   */
  disclaimer: string;
  period_start_local: string;
  period_end_local: string;
  installed_mw: number;
  q_obligatory_mvar: number;
  u_ref_kv: number;
  /**
   * One list per modality: real-time setpoint (tr) or fixed setpoint.
   */
  months: {
    tr: Month[];
    fixed: Month[];
  };
  /**
   * Whole period, per modality.
   */
  totals: {
    tr: Settlement;
    fixed: Settlement;
  };
  /**
   * Totals if the setpoint moves.
   */
  sensitivity: SensitivityPoint[];
  /**
   * Capability at the point of connection: the two reactive limits of each active power.
   */
  pq_curve: PqPoint[];
  /**
   * Must be read next to the figures.
   *
   * @minItems 1
   */
  assumptions: [string, ...string[]];
  engine_version: string;
  registry_hash: string;
  /**
   * Hash of the values of data/regulation.
   */
  parameters_sha256: string;
  weather_file: string;
  market_file: string;
  /**
   * The run has no random part.
   */
  seed: null;
}
/**
 * Settlement of one month.
 */
export interface Month {
  month: string;
  /**
   * Reactive energy delivered under the setpoint, in absolute value.
   */
  q_mvarh: number;
  /**
   * Part of q_mvarh that is absorbed.
   */
  q_absorbed_mvarh: number;
  /**
   * Share of the required reactive energy that is delivered in the hours without export (active power <= 0).
   */
  delivered_share_nonpositive: number;
  /**
   * Paid for the reactive energy.
   */
  variable_eur: number;
  /**
   * Paid for the available band.
   */
  fixed_eur: number;
  /**
   * Penalty for not complying; 0 because compliance is assumed.
   */
  penalty_eur: number;
  /**
   * Cost of the losses against unity power factor; negative when they go down.
   */
  loss_cost_eur: number;
  /**
   * variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
   */
  net_eur: number;
}
/**
 * Settlement of the period.
 */
export interface Settlement {
  /**
   * Reactive energy delivered under the setpoint, in absolute value.
   */
  q_mvarh: number;
  /**
   * Part of q_mvarh that is absorbed.
   */
  q_absorbed_mvarh: number;
  /**
   * Paid for the reactive energy.
   */
  variable_eur: number;
  /**
   * Paid for the available band.
   */
  fixed_eur: number;
  /**
   * Penalty for not complying; 0 because compliance is assumed.
   */
  penalty_eur: number;
  /**
   * Cost of the losses against unity power factor; negative when they go down.
   */
  loss_cost_eur: number;
  /**
   * variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
   */
  net_eur: number;
}
/**
 * Period with another setpoint.
 */
export interface SensitivityPoint {
  /**
   * Added to the setpoint.
   */
  offset_pu: number;
  modality: "tr" | "fixed";
  /**
   * Reactive energy delivered under the setpoint, in absolute value.
   */
  q_mvarh: number;
  /**
   * Part of q_mvarh that is absorbed.
   */
  q_absorbed_mvarh: number;
  /**
   * Paid for the reactive energy.
   */
  variable_eur: number;
  /**
   * Paid for the available band.
   */
  fixed_eur: number;
  /**
   * Penalty for not complying; 0 because compliance is assumed.
   */
  penalty_eur: number;
  /**
   * Cost of the losses against unity power factor; negative when they go down.
   */
  loss_cost_eur: number;
  /**
   * variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
   */
  net_eur: number;
}
/**
 * One operating point on the limit.
 */
export interface PqPoint {
  p_target_mw: number;
  /**
   * At the converters.
   */
  p_conv_mw: number;
  q_conv_mvar: number;
  /**
   * At the point of connection, positive towards the grid.
   */
  p_poi_mw: number;
  /**
   * Positive when injected.
   */
  q_poi_mvar: number;
  u_poi_pu: number;
  u_bus_min_pu: number;
  u_bus_max_pu: number;
  trafo_loading_pct: number;
  /**
   * Apparent power of the main transformer over its rating.
   */
  trafo_s_ratio: number;
}
