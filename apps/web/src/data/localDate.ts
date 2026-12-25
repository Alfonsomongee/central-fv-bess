import type { Locale } from "@vega/units";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar day of an instant in a time zone, `YYYY-MM-DD`. */
export function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" }).format(instant);
}

/** Whether the text is a day of the calendar written `YYYY-MM-DD` (2026-02-30 is not). */
export function isCalendarDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const utc = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(utc.getTime()) && utc.toISOString().startsWith(text);
}

/** A `YYYY-MM-DD` day as each language of the page writes it. */
export function formatDay(isoDate: string, locale: Locale): string {
  const [year, month, day] = isoDate.split("-");
  return locale === "es" && day !== undefined ? `${day}/${month ?? ""}/${year ?? ""}` : isoDate;
}

/** Name of the day of the week of a `YYYY-MM-DD`, with a capital («Miércoles»). */
export function weekday(isoDate: string, locale: Locale): string {
  const name = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(`${isoDate}T12:00:00Z`));
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
