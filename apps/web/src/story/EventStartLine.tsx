import { formatQuantity } from "@vega/units";
import type { EventData } from "../data/event";
import { useLocale, useMessages } from "../i18n";

/**
 * Replaces the day's readings during the event step: those belong to the hour of the previous
 * chapter, while the event starts from its own battery power (manifest of the scenario shown).
 */
export function EventStartLine({ event }: { event: EventData | null }) {
  const t = useMessages();
  const locale = useLocale();
  // Its line is kept from the first frame, so the panel does not grow when the event is read.
  if (!event) return <p className="hud__event-start" aria-hidden="true">{"\u00a0"}</p>;
  const p0Mw = event.manifest.kpis.bess_initial_power_mw;
  // The verb follows the sign (p_bess_mw > 0 discharges); the figure is written without it.
  const [before = "", after = ""] = (p0Mw < 0 ? t.eventStartBessCharging : t.eventStartBess).split("{p0Bess}");
  return (
    <p className="hud__event-start">
      {before}
      {/* The event's operating point is illustrative (ADR 0011). */}
      <span className="figure figure--illustrative" title={t.illustrative}>
        {formatQuantity(Math.abs(p0Mw), "MW", { digits: 1, locale })}
      </span>
      {after}
    </p>
  );
}
