/* Generated from registry.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * normative: set by a regulation. market: observed in real projects or products. design: a decision of this project. illustrative: no source; plausible value only.
 */
export type Kind = "normative" | "market" | "design" | "illustrative";

/**
 * One file of data/registry/: a mapping from parameter key to parameter. Keys are dotted, lower snake case, and end with a unit suffix (e.g. bess.container_power_mw).
 */
export interface RegistryFile {
  [k: string]: Parameter;
}
export interface Parameter {
  /**
   * The value in `unit`.
   */
  value: number | string | boolean;
  /**
   * Unit of `value`, consistent with the key suffix. Use "1" for dimensionless counts and ratios.
   */
  unit: string;
  kind: Kind;
  /**
   * Human-readable origin of the value. For illustrative values, say that there is no source.
   */
  source: string;
  /**
   * Public URL of the source, if any.
   */
  source_url?: string | null;
  /**
   * Ids of data/bibliography/references.yaml that support the value (ADR 0033).
   */
  cites?: string[];
  /**
   * Where in the cited work the value is: article, section, table, figure, page or line (ADR 0033).
   */
  locator?: string | null;
  /**
   * Why this value was chosen. Required for illustrative values: why there is no source and, if known, the plausible range.
   */
  rationale?: string | null;
  /**
   * Typical [min, max] for the class of product or practice, in `unit`.
   *
   * @minItems 2
   * @maxItems 2
   */
  typical_range?: [number, number] | null;
  /**
   * ADR where the value was decided, e.g. ADR-0002. Being decided does not make a value verified.
   */
  decided_in?: string | null;
  /**
   * True only if the value (or the range of its product class) was checked against an external source.
   */
  verified: boolean;
  verified_on?: string | null;
  verified_by?: string | null;
  /**
   * Key of the same parameter in data/legacy/, if it existed in the v0.
   */
  legacy_key?: string | null;
}
