/* Generated from boe-projects.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Real PV + BESS hybridisation projects read from BOE-B notices (ADR 0036). Every figure carries the notice page and a literal quote; a row is published only after a person sets verified: true.
 */
export interface BoeProjects {
  [k: string]: Project;
}
export interface Project {
  notice: string;
  published_on: string;
  pdf_url: string;
  province: string;
  municipality: string;
  /**
   * Name of the storage module as the notice gives it.
   */
  bess_name: string;
  /**
   * Name of the PV plant it hybridises.
   */
  pv_name: string;
  pv_mw: Figure;
  bess_mw: Figure;
  bess_mwh: EnergyFigure;
  /**
   * Granted access capacity, only when the notice states it as a number.
   */
  access_mw: Figure | null;
  notes?: string | null;
  extracted_by: string;
  extracted_on: string;
  /**
   * A person opened the PDF and checked every figure, page and quote of this row.
   */
  verified: boolean;
  verified_by?: string | null;
  verified_on?: string | null;
}
export interface Figure {
  /**
   * Figure in the unit of the field name (MW or MWh).
   */
  value: number;
  /**
   * BOE page number printed on the notice (Pág.).
   */
  page: number;
  /**
   * Literal passage of the notice that states the figure, at most 25 words.
   */
  quote: string;
}
export interface EnergyFigure {
  value: number;
  page: number;
  quote: string;
  /**
   * What the notice says the energy is: usable, nominal at a stated duration, installed, or at beginning of life.
   */
  basis: "util" | "nominal" | "instalada" | "comienzo_de_vida";
}
