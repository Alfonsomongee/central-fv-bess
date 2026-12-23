import type { DaySource } from "../data/live";
import { formatDay } from "../data/localDate";
import { useLocale, useMessages, type Messages } from "../i18n";
import type { ShownDay } from "./shownDay";

/** Left to right: yesterday, today, tomorrow and the day the tour tells (T17). */
const DAYS = ["observed", "today", "scheduled", "extreme"] as const satisfies readonly DaySource[];

const NAME: Readonly<Record<ShownDay, keyof Messages>> = {
  archived: "crDayTabArchived",
  observed: "crDayTabObserved",
  today: "crDayTabToday",
  scheduled: "crDayTabScheduled",
  extreme: "crDayTabExtreme",
};

/** Selector «Día». A day opened from the archive takes one more place while it is on screen (C3). */
export function DayTabs({
  dates,
  archivedDate,
  pressed,
  onChoose,
}: {
  /** Date of each day; `null` when it cannot be opened. */
  readonly dates: Readonly<Record<DaySource, string | null>>;
  readonly archivedDate: string | null;
  readonly pressed: ShownDay | null;
  readonly onChoose: (day: DaySource) => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const label = (day: ShownDay, date: string | null) => (
    <>
      <span className="cr-day-tab__name">{t[NAME[day]]}</span>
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
