/**
 * Formatting of physical and market quantities for the UI.
 * Values always come from the registry or a run; this module only formats them.
 */

export const UNITS = [
  "MW",
  "MWh",
  "MWp",
  "Mvar",
  "MVA",
  "kV",
  "pu",
  "Hz",
  "°C",
  "%",
  "€/MWh",
] as const;

export type Unit = (typeof UNITS)[number];

export type Locale = "es" | "en";

export interface FormatOptions {
  /** Number of decimal places. */
  readonly digits: number;
  readonly locale: Locale;
}

const NBSP = " ";

/** Formats a value with its unit, e.g. `formatQuantity(-31.2, "MW", …)` → "−31,2 MW" in Spanish. */
export function formatQuantity(value: number, unit: Unit, options: FormatOptions): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatQuantity: non-finite value ${String(value)}`);
  }
  const number = new Intl.NumberFormat(options.locale, {
    minimumFractionDigits: options.digits,
    maximumFractionDigits: options.digits,
    useGrouping: true,
    signDisplay: "auto",
  })
    .format(value)
    // Typographic minus sign instead of hyphen-minus.
    .replace("-", "−");
  return `${number}${NBSP}${unit}`;
}
