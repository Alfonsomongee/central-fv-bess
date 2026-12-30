import type { Locale } from "@vega/units";

/** Run date `YYYY-MM-DD` as a long local date (calendar day, UTC to avoid shift). */
export function formatRunDate(isoDate: string, locale: Locale): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}
