import { formatNumber, formatQuantity } from "@vega/units";
import { useMemo } from "react";
import { Link } from "wouter";
import { formatDay } from "../data/localDate";
import { bessState, pvUnusedMw } from "../data/plantState";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore, valueAt } from "../data/store";
import type { PlantTopology } from "../data/topology";
import { useLocale, useMessages } from "../i18n";
import { useStoryStore } from "../story/storyStore";
import { Timeline } from "../story/Timeline";
import { daySummary } from "./daySummary";
import { EmsPanel } from "./EmsPanel";
import { EventList } from "./EventList";
import { deriveRunEvents } from "./events";
import type { ShownDay } from "./shownDay";
import { SingleLineDiagram } from "./SingleLineDiagram";
import { TrendCharts } from "./TrendCharts";
import { useGridDemand } from "./useGridDemand";

/** One loaded day: comparison of strategies, totals, trends, single line and events (PRODUCT §7). */
export function DayPanels({
  run,
  day,
  registry,
  topology,
  warning,
  busy,
}: {
  readonly run: RunData;
  readonly day: ShownDay;
  readonly registry: Registry;
  readonly topology: PlantTopology;
  /** Why what is on screen is not what was asked for, or is out of date. */
  readonly warning: string | null;
  /** Another day is on its way. */
  readonly busy: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
  const step = useRunStore((s) => s.step);
  const chapter = useStoryStore((s) => s.chapter);
  const grid = useGridDemand(day === "extreme" ? null : run, day === "today");
  const events = useMemo(() => deriveRunEvents(run, registry), [run, registry]);
  const summary = useMemo(() => daySummary(run), [run]);

  const handleSelectStep = (idx: number) => {
    useStoryStore.getState().scrubTo(run, idx);
  };

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });

  const pPoi = valueAt(run, "p_poi_mw", step);
  const qPoi = valueAt(run, "q_poi_mvar", step);
  const vPoi = valueAt(run, "v_poi_pu", step);
  const pPv = valueAt(run, "p_pv_mw", step);
  const pPvAvail = valueAt(run, "p_pv_ac_available_mw", step);
  const pBess = valueAt(run, "p_bess_mw", step);
  const soc = valueAt(run, "soc_pct", step);
  const pLossAux = valueAt(run, "p_losses_mw", step) + valueAt(run, "p_aux_mw", step);
  const price = valueAt(run, "price_es_eur_per_mwh", step);
  const accessMw = registryNumber(registry, "poi.access_capacity_mw");
  const unusedMw = pvUnusedMw(pPv, pPvAvail);
  const bessStateWord = { charge: t.valueBessCharging, discharge: t.valueBessDischarging, idle: t.valueBessIdle }[bessState(pBess)];

  return (
    <main className="cr-main" aria-label={t.crHeading} aria-busy={busy}>
      {warning !== null && (
        <p className="cr-degraded-note" role="status" data-testid="cr-live-degraded">
          {warning}
        </p>
      )}
      {run.manifest.ems && (
        <section className="cr-band cr-band--single cr-band--ems">
          <EmsPanel ems={run.manifest.ems} />
        </section>
      )}
      <section className="cr-today" aria-labelledby="cr-today-title">
        <h2 id="cr-today-title" className="cr-today__title">
          {day === "today" ? t.crTodayTitle : t.crDayTitle}
        </h2>
        <dl className="cr-today__values">
          <div>
            <dt>{t.crTodayPv}</dt>
            <dd>{q(summary.pvMwh, "MWh", 1)}</dd>
          </div>
          <div>
            <dt>{t.crTodayBess}</dt>
            <dd>{q(summary.bessDischargedMwh, "MWh", 1)}</dd>
          </div>
          <div>
            <dt>{t.crTodayPrice}</dt>
            <dd>
              {formatNumber(summary.priceMin, { digits: 2, locale })} / {q(summary.priceMax, "€/MWh", 2)}
            </dd>
          </div>
          <div>
            <dt>{t.crTodayNonPositive}</dt>
            <dd>{q(summary.nonPositivePriceHours, "h", 2)}</dd>
          </div>
        </dl>
      </section>
      <section className="cr-band cr-band--curves">
        <TrendCharts
          run={run}
          registry={registry}
          step={step}
          grid={grid.demand}
          gridState={grid.status}
          onSelectStep={handleSelectStep}
        >
          <div className="cr-curves__timeline">
            <Timeline run={run} step={step} chapter={chapter} showChapters={false} />
          </div>
        </TrendCharts>
      </section>
      <section className="cr-band cr-band--instant">
        <SingleLineDiagram topology={topology} registry={registry} run={run} step={step} />
        <section aria-label={t.crSummaryLabel}>
          <dl className="cr-strip__kpis">
            <div className="cr-kpi-card">
              <dt className="cr-kpi-card__label">{t.crCardPoi}</dt>
              <dd className="cr-kpi-card__value">
                {formatNumber(pPoi, { digits: 1, locale })} / {q(accessMw, "MW", 0)}
              </dd>
              <dd className="cr-kpi-card__sub">
                {t.crVoltagePoi} {q(vPoi, "pu", 3)} · {t.crReactivePoi} {q(qPoi, "Mvar", 1)}
              </dd>
            </div>
            <div className="cr-kpi-card">
              <dt className="cr-kpi-card__label">{t.crCardPv}</dt>
              <dd className="cr-kpi-card__value">{q(pPv, "MW", 1)}</dd>
              <dd className="cr-kpi-card__sub">
                {unusedMw > 0
                  ? t.valuePvUnused.replace("{mw}", q(unusedMw, "MW", 1))
                  : `${t.crCardAvailSub} ${q(pPvAvail, "MW", 1)}`}
              </dd>
            </div>
            <div className="cr-kpi-card">
              <dt className="cr-kpi-card__label">{t.crCardBess}</dt>
              <dd className="cr-kpi-card__value">{q(pBess, "MW", 1)}</dd>
              <dd className="cr-kpi-card__sub">
                {q(soc, "%", 0)} · {bessStateWord}
              </dd>
            </div>
            <div className="cr-kpi-card">
              <dt className="cr-kpi-card__label">{t.crCardPrice}</dt>
              <dd className="cr-kpi-card__value">{q(price, "€/MWh", 2)}</dd>
              <dd className="cr-kpi-card__sub">
                {t.crLossesAux} {q(pLossAux, "MW", 1)}
              </dd>
            </div>
            <div className="cr-kpi-card">
              <dt className="cr-kpi-card__label">{t.crCardTime}</dt>
              <dd className="cr-kpi-card__value">{run.localTime[step]}</dd>
              <dd className="cr-kpi-card__sub">{formatDay(run.manifest.date, locale)}</dd>
            </div>
          </dl>
        </section>
      </section>
      <section className="cr-band cr-band--single">
        <EventList events={events} step={step} onSelectStep={handleSelectStep} />
      </section>
      <p className="cr-annex-link">
        <Link className="hiw-link touch-area" href={`${locale === "en" ? "/en" : ""}/planta?anexo=red`}>
          {t.eventAnnexFromToday}
        </Link>
      </p>
    </main>
  );
}
