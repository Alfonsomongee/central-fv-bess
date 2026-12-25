/**
 * Formatting of physical and market quantities for the UI.
 * Values always come from the registry or a run; this module only formats them.
 */

export const UNITS = [
  "MW",
  "GW",
  "MWh",
  "MWp",
  "Mvar",
  "MVA",
  "kV",
  "pu",
  "Hz",
  "mHz",
  "Hz/s",
  "°C",
  "°",
  "%",
  "€/MWh",
  "kWh/m²",
  "kWh/kWp",
  "€",
  "W/m²",
  "km",
  "h",
  "s",
  "ms",
  "m/s",
  "µg/m³",
] as const;

export type Unit = (typeof UNITS)[number];

export type Locale = "es" | "en";

export interface FormatOptions {
  /** Number of decimal places. */
  readonly digits: number;
  readonly locale: Locale;
  /** `exceptZero` writes "+" or "−" on a difference and nothing on zero. */
  readonly signDisplay?: "auto" | "exceptZero";
}

/** Thin no-break space between value and unit (DESIGN §3). */
export const THIN_NBSP = "\u202F";

/** Formats a bare number (no unit), e.g. the value before "/ 120 MW" of a limit. */
export function formatNumber(value: number, options: FormatOptions): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatNumber: non-finite value ${String(value)}`);
  }
  // Rounding −0.4 to 0 digits must not print "−0".
  const rounded = Number(value.toFixed(options.digits));
  return new Intl.NumberFormat(options.locale, {
    minimumFractionDigits: options.digits,
    maximumFractionDigits: options.digits,
    useGrouping: true,
    signDisplay: options.signDisplay ?? "auto",
  })
    .format(Object.is(rounded, -0) ? 0 : rounded)
    // Typographic minus sign instead of hyphen-minus.
    .replace("-", "−");
}

/** Sign of a value as printed with those decimals: a text must not say "charges" next to a 0,0. */
export function printedSign(value: number, digits: number): number {
  return Math.sign(Number(value.toFixed(digits)));
}

/** Formats a value with its unit, e.g. `formatQuantity(-31.2, "MW", …)` → "−31,2 MW" in Spanish. */
export function formatQuantity(value: number, unit: Unit, options: FormatOptions): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatQuantity: non-finite value ${String(value)}`);
  }
  // The degree of an angle goes next to its figure; every other unit keeps a thin space.
  return `${formatNumber(value, options)}${unit === "°" ? "" : THIN_NBSP}${unit}`;
}
