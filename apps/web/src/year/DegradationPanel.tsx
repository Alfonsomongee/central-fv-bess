/** 10-year LFP degradation projection (ADR 0023) and what the cycling cost changes in it. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import type { SensitivityData } from "../data/sensitivity";
import type { YearData } from "../data/year";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { ADR_DEG_HREF } from "./adrLinks";
import { DegradationChart } from "./DegradationChart";

export function DegradationPanel({ year, size }: { readonly year: YearData; readonly size: SensitivityData | null }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const k = year.kpis;
  return (
    <>
      {year.degradation10y.length > 0 && (
        <section className="hiw-section" aria-labelledby="deg-10y">
          <h2 id="deg-10y" className="hiw-h2">
            {t.degTitle}
          </h2>
          <p className="hiw-p">
            {t.degLead}{" "}
            <a className="hiw-link" href={ADR_DEG_HREF} rel="noreferrer" target="_blank">
              ADR 0023
            </a>
          </p>
          <dl className="year-kpis year-kpis--3">
            <div className="year-kpi">
              <dt>{t.degKpiSoh10}</dt>
              <dd>
                {q(k.soh_year_10_pct, "%", 2)}
                <span className="year-kpi__sub">
                  {q(k.usable_energy_year_10_mwh, "MWh", 1)}, {formatNumber(k.cumulative_efc_year_10, { digits: 0, locale })} EFC
                </span>
              </dd>
            </div>
            <div className="year-kpi">
              <dt>{t.degKpiCal10}</dt>
              <dd>{q(year.degradation10y[year.degradation10y.length - 1]?.calendar_loss_pct ?? 0, "%", 2)}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.degKpiCyc10}</dt>
              <dd>{q(year.degradation10y[year.degradation10y.length - 1]?.cycling_loss_pct ?? 0, "%", 2)}</dd>
            </div>
          </dl>
          <DegradationChart
            title={t.degChartTitle}
            seriesLabel={t.degSeriesSoh}
            points={year.degradation10y}
            locale={locale}
            hint={t.degChartHint}
            labels={{ year: t.degColYear, soh: t.degColSoh, usable: t.degColUsable }}
          />
          <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.degChartTitle}>
            <table className="hiw-table deg-table">
              <thead>
                <tr>
                  <th scope="col">{t.degColYear}</th>
                  <th scope="col" className="num-col">
                    {t.degColSoh}
                  </th>
                  <th scope="col" className="num-col">
                    {t.degColCal}
                  </th>
                  <th scope="col" className="num-col">
                    {t.degColCyc}
                  </th>
                  <th scope="col" className="num-col">
                    {t.degColUsable}
                  </th>
                  <th scope="col" className="num-col">
                    {t.degColEfc}
                  </th>
                  <th scope="col" className="num-col">
                    {t.degColAddedRev}
                  </th>
                </tr>
              </thead>
              <tbody>
                {year.degradation10y.map((pt) => (
                  <tr key={pt.year}>
                    <th scope="row" className="hiw-mono">
                      {formatNumber(pt.year, { digits: 0, locale })}
                    </th>
                    <td className="hiw-mono num-col">{q(pt.soh_pct, "%", 2)}</td>
                    <td className="hiw-mono num-col">{q(pt.calendar_loss_pct, "%", 2)}</td>
                    <td className="hiw-mono num-col">{q(pt.cycling_loss_pct, "%", 2)}</td>
                    <td className="hiw-mono num-col">{q(pt.usable_energy_mwh, "MWh", 1)}</td>
                    <td className="hiw-mono num-col">{formatNumber(pt.cumulative_efc, { digits: 1, locale })}</td>
                    <td className="hiw-mono num-col">{q(pt.projected_added_revenue_eur, "€", 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
        </section>
      )}

      {size && size.cycleCostSweep.length > 0 && (
        <section className="hiw-section" aria-labelledby="deg-cycle-cost" data-cycle-cost-section>
          <h2 id="deg-cycle-cost" className="hiw-h2">
            {t.cycleTitle}
          </h2>
          <p className="hiw-p">{t.cycleLead}</p>
          <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.cycleTitle}>
            <table className="hiw-table">
              <thead>
                <tr>
                  <th scope="col">{t.cycleColCost}</th>
                  <th scope="col" className="num-col">
                    {t.cycleColCycles}
                  </th>
                  <th scope="col" className="num-col">
                    {t.cycleColAdded}
                  </th>
                  <th scope="col" className="num-col">
                    {t.cycleColSoh}
                  </th>
                  <th scope="col" className="num-col">
                    {t.cycleColAdded10y}
                  </th>
                </tr>
              </thead>
              <tbody>
                {size.cycleCostSweep.map((pt) => (
                  <tr key={pt.cycleCostEurPerMwh} className={pt.isReference ? "sizing-table__ref" : undefined}>
                    <th scope="row">
                      {q(pt.cycleCostEurPerMwh, "€/MWh", 0)}
                      {pt.isReference && <span className="sizing-table__mark">, {t.cycleRefMark}</span>}
                    </th>
                    <td className="hiw-mono num-col">{formatNumber(pt.equivalentCycles, { digits: 1, locale })}</td>
                    <td className="hiw-mono num-col">{q(pt.addedRevenueEur, "€", 0)}</td>
                    <td className="hiw-mono num-col">{pt.sohYear10Pct === null ? "—" : q(pt.sohYear10Pct, "%", 2)}</td>
                    <td className="hiw-mono num-col">
                      {pt.addedRevenue10yEur === null ? "—" : q(pt.addedRevenue10yEur, "€", 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
          <p className="year-hero__basis">
            {t.cycleBasis}{" "}
            <a className="hiw-link" href={ADR_DEG_HREF} target="_blank" rel="noreferrer">
              {t.cycleAdrLink}
            </a>
          </p>
        </section>
      )}
    </>
  );
}
