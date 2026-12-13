/**
 * Chronological event and alarm list following ISA-18.2 (PRODUCT §7, DESIGN §2.1 & §8).
 * Priority colour is always paired with redundant shape + P1–P4 text code.
 */
import type { AlarmPriority } from "@vega/ui-tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useMessages } from "../i18n";
import type { PlantEvent } from "./events";

const PRIORITIES: readonly AlarmPriority[] = [1, 2, 3, 4];

const PRIORITY_SYMBOL: Record<AlarmPriority, string> = {
  1: "■",
  2: "▲",
  3: "◆",
  4: "●",
};

export function EventList({
  events,
  step,
  onSelectStep,
}: {
  events: readonly PlantEvent[];
  step: number;
  onSelectStep: (step: number) => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [shown, setShown] = useState<ReadonlySet<AlarmPriority>>(() => new Set(PRIORITIES));
  const countByPriority = useMemo(() => {
    const counts = new Map<AlarmPriority, number>();
    for (const ev of events) counts.set(ev.priority, (counts.get(ev.priority) ?? 0) + 1);
    return counts;
  }, [events]);
  const visible = useMemo(() => events.filter((ev) => shown.has(ev.priority)), [events, shown]);
  const toggle = (p: AlarmPriority) => {
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);

  // Most recent event at or before `step` gets visual focus.
  let activeIndex = -1;
  for (let i = 0; i < visible.length; i++) {
    const ev = visible[i];
    if (ev && ev.step <= step) activeIndex = i;
  }

  useEffect(() => {
    const box = scrollRef.current;
    const row = activeRowRef.current;
    if (!box || !row) return;
    const theadH = box.querySelector("thead")?.getBoundingClientRect().height ?? 26;
    box.scrollTop = Math.max(0, row.offsetTop - theadH);
  }, [activeIndex]);

  return (
    <section className="cr-panel cr-panel--events" aria-labelledby="events-title">
      <header className="cr-panel__header">
        <div>
          <h2 id="events-title" className="cr-panel__title">
            {t.eventsTitle}
          </h2>
          <p className="cr-panel__subtitle">{t.eventsSubtitle}</p>
        </div>
        <div className="cr-events__tools">
          <div className="cr-prio-filter" role="group" aria-label={t.eventsFilterLabel}>
            {PRIORITIES.filter((p) => (countByPriority.get(p) ?? 0) > 0).map((p) => (
              <button
                key={p}
                type="button"
                className="cr-prio-filter__btn"
                aria-pressed={shown.has(p)}
                onClick={() => {
                  toggle(p);
                }}
              >
                <span aria-hidden="true">{PRIORITY_SYMBOL[p]}</span>
                <span>
                  P{p} · {countByPriority.get(p)}
                </span>
              </button>
            ))}
          </div>
          <span className="cr-panel__count">
            {visible.length}/{events.length}
          </span>
        </div>
      </header>
      <div className="cr-events__scroll" ref={scrollRef}>
        <table className="cr-events__table">
          <thead>
            <tr>
              <th scope="col">{t.eventsColPriority}</th>
              <th scope="col">{t.eventsColTime}</th>
              <th scope="col">{t.eventsColAsset}</th>
              <th scope="col">{t.eventsColMessage}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((ev, idx) => {
              const isCurrent = idx === activeIndex;
              const isFuture = ev.step > step;
              return (
                <tr
                  key={ev.id}
                  ref={isCurrent ? activeRowRef : undefined}
                  className={[
                    "cr-events__row",
                    isCurrent ? "cr-events__row--current" : "",
                    isFuture ? "cr-events__row--future" : "",
                  ]
                    .join(" ")
                    .trim()}
                >
                  <td>
                    <span className={`cr-prio cr-prio--p${String(ev.priority)}`}>
                      <span aria-hidden="true">{PRIORITY_SYMBOL[ev.priority]}</span>
                      <span>P{ev.priority}</span>
                    </span>
                  </td>
                  <td className="cr-events__mono">
                    <button
                      type="button"
                      className="cr-events__jump"
                      onClick={() => {
                        onSelectStep(ev.step);
                      }}
                    >
                      {ev.localTime}
                    </button>
                  </td>
                  <td className="cr-events__mono">{ev.assetId}</td>
                  <td>{ev.summary[locale]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
