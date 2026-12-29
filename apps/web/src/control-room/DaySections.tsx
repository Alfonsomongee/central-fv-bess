import { formatNumber, formatQuantity } from "@vega/units";
import { useMemo } from "react";
import { Link } from "wouter";
import { AIR_BLOCKS, type PublishedAir } from "../data/dayAir";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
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
export function DaySections({ run, day, air, registry }: { readonly run: RunData; readonly day: ShownDay; /** Undefined while it comes. */ readonly air: PublishedAir | null | undefined; readonly registry: Registry }) {
  const t = usePageMessages();
  const locale = useLocale();
  const step = useRunStore((s) => s.step);
  const grid = useGridDemand(day === "extreme" ? null : run, day === "today");
  const events = useMemo(() => deriveRunEvents(run, registry), [run, registry]);
  const summary = useMemo(() => daySummary(run), [run]);
  // The reference day never had any: its note says where the clouds of the scene come from.
  const missing = air === undefined || day === "extreme" ? [] : AIR_BLOCKS.filter((block) => !(block === "intraday" ? air?.intraday?.auctions.length : air?.[block]));
  const lack = { weather: t.airMissingWeather, aerosol: t.airMissingAerosol, intraday: air?.auctionsToCome ? t.airAuctionsToCome : t.airMissingAuctions } as const;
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
      {run.manifest.ems && <EmsPanel ems={run.manifest.ems} />}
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
      {air?.intraday && air.intraday.auctions.length > 0 && <IntradayPanel run={run} intraday={air.intraday} />}
      {air && (air.weather ?? air.aerosol) && <AirPanel run={run} air={air} step={step} />}
      {(missing.length > 0 || day === "extreme") && (
        <section className="hiw-section" aria-labelledby="missing-title" data-testid="air-missing">
          <h2 id="missing-title" className="hiw-h2">
            {t.airMissingTitle}
          </h2>
          {day === "extreme" && <p className="hiw-p">{t.airReferenceDay}</p>}
          {missing.map((block) => (
            <p className="hiw-p" key={block}>
              {lack[block]}
            </p>
          ))}
        </section>
      )}
      <EventList events={events} step={step} onSelectStep={selectStep} />
      <p className="now__annex">
        <Link className="hiw-link touch-area" href={`${locale === "en" ? "/en" : ""}/planta?anexo=red`}>
          {t.eventAnnexFromToday}
        </Link>
      </p>
    </div>
  );
}
