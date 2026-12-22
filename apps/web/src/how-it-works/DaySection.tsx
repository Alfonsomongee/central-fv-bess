/** Results of the published day, with the biases it declares. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { runCycles } from "../data/cycles";
import type { Registry } from "../data/registry";
import type { RunManifest } from "../data/runManifest";
import { useLocale, useMessages } from "../i18n";

export function DaySection({ runManifest, registry }: { readonly runManifest: RunManifest; readonly registry: Registry }) {
  const t = useMessages();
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
      <div className="hiw-table-wrap">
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
              <td>{t.hiwKpiExport}</td>
              <td className="hiw-mono">{q(runManifest.kpis.poi_net_export_mwh, "MWh", 1)}</td>
              <td>{t.hiwKpiExportNote}</td>
            </tr>
            <tr>
              <td>{t.hiwKpiBessShifted}</td>
              <td className="hiw-mono">{q(runManifest.kpis.bess_discharged_mwh, "MWh", 1)}</td>
              <td>
                {t.hiwKpiCycles}: {cycles === null ? "—" : formatNumber(cycles, { digits: 2, locale })}
              </td>
            </tr>
            <tr>
              <td>{t.hiwKpiSpread}</td>
              <td className="hiw-mono">{q(runManifest.kpis.bess_captured_spread_eur_per_mwh, "€/MWh", 2)}</td>
              <td>
                {q(runManifest.kpis.bess_avg_charge_price_eur_per_mwh, "€/MWh", 2)} →{" "}
                {q(runManifest.kpis.bess_avg_discharge_price_eur_per_mwh, "€/MWh", 2)}
              </td>
            </tr>
            <tr>
              <td>{t.hiwKpiHybridRev}</td>
              <td className="hiw-mono">{q(runManifest.kpis.hybrid_revenue_eur, "€", 0)}</td>
              <td>{t.hiwKpiUpperBoundNote}</td>
            </tr>
            <tr>
              <td>{t.hiwKpiPvOnlyRev}</td>
              <td className="hiw-mono">{q(runManifest.kpis.pv_only_revenue_eur, "€", 0)}</td>
              <td>{t.hiwKpiCounterfactualNote}</td>
            </tr>
            <tr>
              <td>{t.hiwKpiAvoidedCurt}</td>
              <td className="hiw-mono">{q(runManifest.kpis.curtailment_avoided_by_bess_mwh, "MWh", 1)}</td>
              <td>{t.hiwKpiCounterfactualNote}</td>
            </tr>
          </tbody>
        </table>
      </div>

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
