import { formatNumber, formatQuantity } from "@vega/units";
import { useMemo } from "react";
import { Link } from "wouter";
import type { PublishedAir } from "../data/dayAir";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { useStoryStore } from "../story/storyStore";
import { AirPanel } from "./AirPanel";
import { daySummary } from "./daySummary";
import { EmsPanel } from "./EmsPanel";
import { EventList } from "./EventList";
import { deriveRunEvents } from "./events";
import { IntradayPanel } from "./IntradayPanel";
import type { ShownDay } from "./shownDay";
import { TrendCharts } from "./TrendCharts";
import { useGridDemand } from "./useGridDemand";

/** What stands behind the first screen: strategies, curves, auctions, air and events of the day (PRODUCT §7). */
export function DaySections({ run, day, air, registry }: { readonly run: RunData; readonly day: ShownDay; readonly air: PublishedAir | null; readonly registry: Registry }) {
  const t = useMessages();
  const locale = useLocale();
  const step = useRunStore((s) => s.step);
  const grid = useGridDemand(day === "extreme" ? null : run, day === "today");
  const events = useMemo(() => deriveRunEvents(run, registry), [run, registry]);
  const summary = useMemo(() => daySummary(run), [run]);
  const selectStep = (idx: number) => {
    useStoryStore.getState().scrubTo(run, idx);
  };
  const figures: readonly (readonly [label: string, value: string, sub: string])[] = [
    [t.crTodayPv, formatQuantity(summary.pvMwh, "MWh", { digits: 1, locale }), t.crTodayBessSub.replace("{mwh}", formatQuantity(summary.bessDischargedMwh, "MWh", { digits: 1, locale }))],
    [t.crTodayPriceMax, formatQuantity(summary.priceMax, "€/MWh", { digits: 2, locale }), t.crTodayPriceMin.replace("{price}", formatNumber(summary.priceMin, { digits: 2, locale }))],
    [t.crTodayNonPositive, formatQuantity(summary.nonPositivePriceHours, "h", { digits: 2, locale }), t.crTodayNonPositiveSub],
  ];

  return (
    <div className="hiw-main now__sections">
      <TrendCharts run={run} registry={registry} step={step} grid={grid.demand} gridState={grid.status} onSelectStep={selectStep}>
        <dl className="year-kpis year-kpis--3">
          {figures.map(([label, value, sub]) => (
            <div className="year-kpi" key={label}>
              <dt>{label}</dt>
              <dd>
                {value}
                <span className="year-kpi__sub">{sub}</span>
              </dd>
            </div>
          ))}
        </dl>
      </TrendCharts>
      {run.manifest.ems && <EmsPanel ems={run.manifest.ems} />}
      {air?.intraday && air.intraday.auctions.length > 0 && <IntradayPanel run={run} intraday={air.intraday} />}
      {air && (air.weather ?? air.aerosol) && <AirPanel run={run} air={air} step={step} />}
      <EventList events={events} step={step} onSelectStep={selectStep} />
      <p className="now__annex">
        <Link className="hiw-link touch-area" href={`${locale === "en" ? "/en" : ""}/planta?anexo=red`}>
          {t.eventAnnexFromToday}
        </Link>
      </p>
    </div>
  );
}
