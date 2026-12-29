/** Results of the published day, with the biases it declares. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { runCycles } from "../data/cycles";
import type { Registry } from "../data/registry";
import type { RunManifest } from "../data/runManifest";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";

export function DaySection({ runManifest, registry }: { readonly runManifest: RunManifest; readonly registry: Registry }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number | undefined, unit: Unit, digits = 1): string =>
    v === undefined ? "—" : formatQuantity(v, unit, { digits, locale });
  const cycles = runCycles(runManifest.kpis, registry);
  return (
    <section className="hiw-section" aria-labelledby="hiw-day">
      <h2 id="hiw-day" className="hiw-h2">
        {t.hiwDayHeading} ({runManifest.date})
      </h2>
      <p className="hiw-p">{t.hiwDayIntro}</p>
      <ScrollBox className="hiw-table-wrap" label={t.hiwDayHeading}>
        <table className="hiw-table">
          <thead>
            <tr>
              <th scope="col">{t.hiwColMetric}</th>
              <th scope="col">{t.hiwColValue}</th>
              <th scope="col">{t.hiwColNotes}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t.hiwKpiExport}</th>
              <td className="hiw-mono">{q(runManifest.kpis.poi_net_export_mwh, "MWh", 1)}</td>
              <td>{t.hiwKpiExportNote}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwKpiBessShifted}</th>
              <td className="hiw-mono">{q(runManifest.kpis.bess_discharged_mwh, "MWh", 1)}</td>
              <td>
                {t.hiwKpiCycles}: {cycles === null ? "—" : formatNumber(cycles, { digits: 2, locale })}
              </td>
            </tr>
            <tr>
              <th scope="row">{t.hiwKpiSpread}</th>
              <td className="hiw-mono">{q(runManifest.kpis.bess_captured_spread_eur_per_mwh, "€/MWh", 2)}</td>
              <td>
                {q(runManifest.kpis.bess_avg_charge_price_eur_per_mwh, "€/MWh", 2)} →{" "}
                {q(runManifest.kpis.bess_avg_discharge_price_eur_per_mwh, "€/MWh", 2)}
              </td>
            </tr>
            <tr>
              <th scope="row">{t.hiwKpiHybridRev}</th>
              <td className="hiw-mono">{q(runManifest.kpis.hybrid_revenue_eur, "€", 0)}</td>
              <td>{t.hiwKpiUpperBoundNote}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwKpiPvOnlyRev}</th>
              <td className="hiw-mono">{q(runManifest.kpis.pv_only_revenue_eur, "€", 0)}</td>
              <td>{t.hiwKpiCounterfactualNote}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwKpiAvoidedCurt}</th>
              <td className="hiw-mono">{q(runManifest.kpis.curtailment_avoided_by_bess_mwh, "MWh", 1)}</td>
              <td>{t.hiwKpiCounterfactualNote}</td>
            </tr>
          </tbody>
        </table>
      </ScrollBox>

      <h3 className="hiw-h3">{t.hiwLimitsHeading}</h3>
      <ul className="hiw-list">
        <li className="hiw-list__item">{t.hiwLimitForesight}</li>
        <li className="hiw-list__item">{t.hiwLimitExtremeDay}</li>
        <li className="hiw-list__item">{t.hiwLimitDegradation}</li>
        <li className="hiw-list__item">{t.hiwLimitPvgisGap}</li>
        <li className="hiw-list__item">{t.hiwLimitNoEmt}</li>
        <li className="hiw-list__item">{t.hiwLimitClouds}</li>
      </ul>
    </section>
  );
}
