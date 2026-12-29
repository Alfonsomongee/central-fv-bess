import type { DaySource } from "../data/live";
import { formatDay, weekday } from "../data/localDate";
import { useLocale } from "../i18n";
import { usePageMessages, type PageMessages } from "../i18n/pages";
import type { ShownDay } from "./shownDay";

/** Left to right: yesterday, today, tomorrow and the day the tour tells (T17). */
const DAYS = ["observed", "today", "scheduled", "extreme"] as const satisfies readonly DaySource[];

const NAME: Readonly<Record<ShownDay, keyof PageMessages>> = {
  archived: "crDayTabArchived",
  observed: "crDayTabObserved",
  today: "crDayTabToday",
  scheduled: "crDayTabScheduled",
  extreme: "crDayTabExtreme",
};

/** Days between two dates `YYYY-MM-DD`. */
const daysApart = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const REAL_NAME: Readonly<Record<number, keyof PageMessages>> = { [-1]: "crDayTabObserved", 0: "crDayTabToday", 1: "crDayTabScheduled" };

/** Selector «Día». A day opened from the archive takes one more place while it is on screen (C3). */
export function DayTabs({
  dates,
  archivedDate,
  today,
  pressed,
  onChoose,
}: {
  /** Date of each day; `null` when it cannot be opened. */
  readonly dates: Readonly<Record<DaySource, string | null>>;
  readonly archivedDate: string | null;
  /** Local date of the plant now: when the last publication is old, its days go by their names. */
  readonly today: string;
  readonly pressed: ShownDay | null;
  readonly onChoose: (day: DaySource) => void;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const nameOf = (day: ShownDay, date: string | null) => {
    if (day === "archived" || day === "extreme" || date === null) return t[NAME[day]];
    const real = REAL_NAME[daysApart(today, date)];
    return real === undefined ? weekday(date, locale) : t[real];
  };
  const label = (day: ShownDay, date: string | null) => (
    <>
      <span className="cr-day-tab__name">{nameOf(day, date)}</span>
      <span className="cr-day-tab__date">{date === null ? t.crDayTabNa : formatDay(date, locale)}</span>
    </>
  );
  return (
    <div className="cr-day-tabs" role="group" aria-label={t.crDay}>
      {archivedDate !== null && (
        <button type="button" className="cr-day-tab" data-day="archived" aria-pressed={pressed === "archived"}>
          {label("archived", archivedDate)}
        </button>
      )}
      {DAYS.map((day) => (
        <button
          key={day}
          type="button"
          className="cr-day-tab"
          data-day={day}
          aria-pressed={pressed === day}
          disabled={dates[day] === null}
          onClick={() => {
            onChoose(day);
          }}
        >
          {label(day, dates[day])}
        </button>
      ))}
    </div>
  );
}
