/** Dates of the year view: chart positions and labels in the reader's language. */
import type { Locale } from "@vega/units";

/** Seconds at local noon of each `YYYY-MM-DD`, so a day never lands on the previous one. */
export function dayX(dates: readonly string[]): number[] {
  return dates.map((d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), 12) / 1000);
}

export function monthLabel(month: string, locale: Locale): string {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));
  return new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
}

export function longDate(iso: string, locale: Locale): string {
  const date = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), 12));
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

/** Date of a chart point (seconds at local noon), as «12 mar 2026». */
export function dayLabel(seconds: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(seconds * 1000),
  );
}

/** Day of a crowded axis, as «21 dic». */
export function shortDay(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
}
