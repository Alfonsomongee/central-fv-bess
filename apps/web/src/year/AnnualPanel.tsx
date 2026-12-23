/** Twelve real months at energy level (ADR 0020). */
import { color } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { useCallback, useMemo, useState } from "react";
import type { CaptureData } from "../data/capture";
import { downloadTextFile, yearMonthsToCsv } from "../data/ledger";
import type { SensitivityData } from "../data/sensitivity";
import { monthlyTotals, type YearColumn, type YearData } from "../data/year";
import { useLocale, useMessages } from "../i18n";
import { CaptureSection } from "./CaptureSection";
import type { XRange } from "../charts/CursorPlot";
import { dayX, longDate, monthLabel } from "./format";
import { PairedBars, type BarPair } from "../charts/PairedBars";
import { ScrollBox } from "../tables/ScrollBox";
import { SizingSection } from "./SizingSection";
import { UnavailableSection } from "./UnavailableSection";
import { YearChart, type Line } from "./YearChart";

export function AnnualPanel({
  year,
  cap,
  onRetryCapture,
  size,
  onRetrySizing,
}: {
  readonly year: YearData;
  readonly cap: CaptureData | null;
  /** Given only when the study could not be read. */
  readonly onRetryCapture: (() => void) | undefined;
  readonly size: SensitivityData | null;
  readonly onRetrySizing: (() => void) | undefined;
}) {
  const t = useMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const k = year.kpis;

  const xs = useMemo(() => dayX(year.dates), [year]);
  // One x range for the four daily charts: a drag in any of them zooms all, the button undoes it.
  const [dayZoom, setDayZoom] = useState<XRange | null>(null);
  const onDayZoom = useCallback((range: XRange | null) => {
    setDayZoom((prev) => {
      if (prev === range) return prev;
      if (prev && range && Math.abs(prev[0] - range[0]) < 1e-6 && Math.abs(prev[1] - range[1]) < 1e-6) return prev;
      return range;
    });
  }, []);
  const charts = useMemo(() => {
    const d = year.days;
    return {
      energy: [
        { label: t.yearSeriesPv, values: d.pv_ac_available_mwh, stroke: color.controlRoomNormal },
        { label: t.yearSeriesShifted, values: d.bess_discharged_mwh, stroke: color.textPrimary },
      ],
      recharge: [{ label: t.yearSeriesRecharge, values: d.pv_recharge_possible_mwh, stroke: color.controlRoomNormal }],
      revenue: [
        { label: t.yearSeriesRevenue, values: d.revenue_eur, stroke: color.textPrimary },
        { label: t.yearSeriesPvOnly, values: d.pv_only_revenue_eur, stroke: color.controlRoomNormal, dash: [5, 4] },
      ],
      price: [
        { label: t.yearSeriesPriceMin, values: d.price_min_eur_per_mwh, stroke: color.line },
        { label: t.yearSeriesPriceMax, values: d.price_max_eur_per_mwh, stroke: color.line },
        { label: t.yearSeriesPriceMean, values: d.price_mean_eur_per_mwh, stroke: color.textPrimary },
      ],
    } satisfies Record<string, Line[]>;
  }, [year, t]);
  const priceBand = useMemo(() => [0, 1] as const, []);
  const rechargeThreshold = useMemo(
    () => ({ value: year.kpis.bess_usable_energy_mwh, label: t.yearSeriesUsable }),
    [year, t],
  );

  const months = useMemo(() => {
    const cols: YearColumn[] = ["pv_ac_available_mwh", "bess_discharged_mwh", "revenue_eur", "pv_only_revenue_eur"];
    const totals = cols.map((c) => monthlyTotals(year, c));
    return (totals[0] ?? []).map(([month], i) => ({
      month,
      values: totals.map((col) => col[i]?.[1] ?? 0),
    }));
  }, [year]);

  const bars = months.map(({ month, values: [, , withBattery = 0, without = 0] }): BarPair => {
    const name = monthLabel(month, locale);
    return {
      id: month,
      tick: name.slice(0, 3),
      first: withBattery,
      second: without,
      detail: `${name}: ${t.yearSeriesRevenue} ${q(withBattery, "€", 0)} · ${t.yearSeriesPvOnly} ${q(without, "€", 0)} · ${t.yearBarsAdded} ${q(withBattery - without, "€", 0)}`,
    };
  });
  const best = bars.reduce<BarPair | null>(
    (top, bar) => (top && top.first - top.second >= bar.first - bar.second ? top : bar),
    null,
  );

  return (
    <>
      <section className="hiw-section year-hero" aria-labelledby="year-hero-figure">
        <p id="year-hero-figure" className="year-hero__figure">
          {q(k.bess_added_revenue_eur, "€", 0)}
        </p>
        <p className="year-hero__label">
          {t.yearHeroLabel
            .replace("{start}", longDate(year.periodStart, locale))
            .replace("{end}", longDate(year.periodEnd, locale))}
        </p>
        <p className="year-hero__sub">
          {t.yearKpiAddedSub
            .replace("{revenue}", q(k.revenue_eur, "€", 0))
            .replace("{pvOnly}", q(k.pv_only_revenue_eur, "€", 0))}
        </p>
        <p className="year-hero__basis">{t.yearHeroBasis}</p>
      </section>

      <section className="hiw-section" aria-labelledby="year-monthly">
        <h2 id="year-monthly" className="hiw-h2">
          {t.yearMonthlyTitle}
        </h2>
        <PairedBars
          pairs={bars}
          format={(v) => q(v, "€", 0)}
          firstLabel={t.yearSeriesRevenue}
          secondLabel={t.yearSeriesPvOnly}
          hint={t.yearBarsHint}
          label={
            best
              ? t.yearMonthlyAria.replace("{month}", monthLabel(best.id, locale)).replace("{added}", q(best.first - best.second, "€", 0))
              : t.yearMonthlyTitle
          }
        />
      </section>

      <section className="hiw-section" aria-label={t.yearMoreTitle}>
        <dl className="year-kpis year-kpis--3">
          <div className="year-kpi">
            <dt>{t.yearKpiShifted}</dt>
            <dd>
              {q(k.bess_discharged_gwh * 1000, "MWh", 0)}
              <span className="year-kpi__sub">
                {t.yearKpiCycles.replace("{cycles}", formatNumber(k.bess_equivalent_cycles, { digits: 0, locale }))}
              </span>
            </dd>
          </div>
          <div className="year-kpi">
            <dt>{t.yearKpiCurtailed}</dt>
            <dd>
              {q(k.pv_curtailed_mwh, "MWh", 0)}
              <span className="year-kpi__sub">
                {t.yearKpiCurtailedSub.replace("{pvOnly}", q(k.pv_only_curtailed_mwh, "MWh", 0))}
              </span>
            </dd>
          </div>
          <div className="year-kpi">
            <dt>{t.yearKpiDegradation10y}</dt>
            <dd>
              {q(k.soh_year_10_pct, "%", 2)}
              <span className="year-kpi__sub">
                {t.yearKpiDegradation10ySub
                  .replace("{usable}", q(k.usable_energy_year_10_mwh, "MWh", 1))
                  .replace("{efc}", formatNumber(k.cumulative_efc_year_10, { digits: 0, locale }))}
              </span>
            </dd>
          </div>
        </dl>
        <details className="year-more">
          <summary>{t.yearMoreTitle}</summary>
          <ScrollBox className="hiw-table-wrap" label={t.yearMoreTitle}>
            <table className="hiw-table">
              <thead>
                <tr>
                  <th scope="col">{t.yearMoreFigure}</th>
                  <th scope="col" className="num-col">
                    {t.yearMoreValue}
                  </th>
                  <th scope="col">{t.yearMoreDetail}</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [t.yearKpiPv, q(k.pv_ac_available_gwh * 1000, "MWh", 0), ""],
                  [t.yearKpiExport, q(k.poi_export_gwh * 1000, "MWh", 0), ""],
                  [
                    t.yearKpiRules,
                    q(k.ems_rules_revenue_eur, "€", 0),
                    t.yearKpiRulesSub
                      .replace("{rulesAdded}", q(k.ems_rules_added_revenue_eur, "€", 0))
                      .replace("{cycleCost}", q(k.cycle_cost_eur, "€", 0)),
                  ],
                  [
                    t.yearKpiAuxThermal,
                    q(k.bess_aux_gwh * 1000, "MWh", 0),
                    t.yearKpiAuxSub
                      .replace("{temp}", q(k.bess_temp_cell_max_c, "°C", 1))
                      .replace("{carryover}", formatNumber(k.days_with_overnight_carryover, { digits: 0, locale })),
                  ],
                  [
                    t.yearKpiNoRecharge,
                    formatNumber(k.days_pv_cannot_recharge, { digits: 0, locale }),
                    t.yearKpiDaysOf.replace("{days}", formatNumber(k.days, { digits: 0, locale })),
                  ],
                  [
                    t.yearKpiNegative,
                    formatNumber(k.days_with_negative_prices, { digits: 0, locale }),
                    t.yearKpiDaysOf.replace("{days}", formatNumber(k.days, { digits: 0, locale })),
                  ],
                ].map(([label, value, detail]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td className="hiw-mono num-col">{value}</td>
                    <td>{detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
        </details>
      </section>

      {!cap && onRetryCapture && (
        <UnavailableSection id="year-capture-unavailable" title={t.captureTitle} onRetry={onRetryCapture} />
      )}
      {cap && <CaptureSection cap={cap} />}

      <section className="hiw-section" aria-labelledby="year-days">
        <div className="year-section-head">
          <h2 id="year-days" className="hiw-h2">
            {t.yearDaysTitle}
          </h2>
          {dayZoom && (
            <div className="year-actions">
              <button
                type="button"
                className="year-btn"
                onClick={() => {
                  setDayZoom(null);
                }}
              >
                {t.yearChartReset}
              </button>
            </div>
          )}
        </div>
        <YearChart title={t.yearChartEnergy} unit="MWh" digits={0} xs={xs} lines={charts.energy} locale={locale}
          hint={t.yearChartHint}
          zoom={dayZoom}
          onZoom={onDayZoom} />
        <p className="hiw-p">
          {t.yearRechargeNote
            .replace("{usable}", q(k.bess_usable_energy_mwh, "MWh", 0))
            .replace("{n}", formatNumber(k.days_pv_cannot_recharge, { digits: 0, locale }))}
        </p>
        <YearChart
          title={t.yearChartRecharge}
          unit="MWh"
          digits={0}
          xs={xs}
          lines={charts.recharge}
          threshold={rechargeThreshold}
          locale={locale}
          hint={t.yearChartHint}
          zoom={dayZoom}
          onZoom={onDayZoom}
        />
        <YearChart title={t.yearChartRevenue} unit="€" digits={0} xs={xs} lines={charts.revenue} locale={locale}
          hint={t.yearChartHint}
          zoom={dayZoom}
          onZoom={onDayZoom} />
        <YearChart
          title={t.yearChartPrice}
          unit="€/MWh"
          digits={0}
          xs={xs}
          lines={charts.price}
          band={priceBand}
          locale={locale}
          hint={t.yearChartHint}
          zoom={dayZoom}
          onZoom={onDayZoom}
        />
      </section>

      {!size && onRetrySizing && (
        <UnavailableSection id="year-sizing-unavailable" title={t.sizingTitle} onRetry={onRetrySizing} />
      )}
      {size && <SizingSection size={size} />}

      <section className="hiw-section" aria-labelledby="year-months">
        <div className="year-section-head">
          <h2 id="year-months" className="hiw-h2">
            {t.yearMonthsTable}
          </h2>
          <div className="year-actions">
            <button
              type="button"
              className="year-btn"
              onClick={() => {
                const csv = yearMonthsToCsv(
                  months.map((m) => ({
                    month: m.month,
                    pvMwh: m.values[0] ?? 0,
                    shiftedMwh: m.values[1] ?? 0,
                    revenueEur: m.values[2] ?? 0,
                    pvOnlyRevenueEur: m.values[3] ?? 0,
                  })),
                );
                downloadTextFile("vega-year-monthly.csv", csv, "text/csv;charset=utf-8");
              }}
            >
              {t.yearDownloadMonthlyCsv}
            </button>
          </div>
        </div>
        <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.yearMonthsTable}>
          <table className="hiw-table">
            <thead>
              <tr>
                <th scope="col">{t.yearColMonth}</th>
                <th scope="col" className="num-col">
                  {t.yearColPv}
                </th>
                <th scope="col" className="num-col">
                  {t.yearColShifted}
                </th>
                <th scope="col" className="num-col">
                  {t.yearColRevenue}
                </th>
                <th scope="col" className="num-col">
                  {t.yearColPvOnly}
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{monthLabel(m.month, locale)}</th>
                  <td className="hiw-mono num-col">{q(m.values[0] ?? 0, "MWh", 0)}</td>
                  <td className="hiw-mono num-col">{q(m.values[1] ?? 0, "MWh", 0)}</td>
                  <td className="hiw-mono num-col">{q(m.values[2] ?? 0, "€", 0)}</td>
                  <td className="hiw-mono num-col">{q(m.values[3] ?? 0, "€", 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </section>
    </>
  );
}
