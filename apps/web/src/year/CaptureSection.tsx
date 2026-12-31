/** Captured price of the year and by month (ADR 0038). Optional: without its artifact the rest of the year still shows. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import type { CaptureData } from "../data/capture";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { ADR_CAPTURE_HREF } from "./adrLinks";
import { monthLabel } from "./format";

export function CaptureSection({ cap }: { readonly cap: CaptureData }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  return (
    <section className="hiw-section" aria-labelledby="year-capture" data-capture-section>
      <h2 id="year-capture" className="hiw-h2">
        {t.captureTitle}
      </h2>
      <p className="hiw-p">{t.captureLead}</p>
      <dl className="year-kpis year-kpis--3">
        <div className="year-kpi">
          <dt>{t.captureBaseload}</dt>
          <dd>
            {q(cap.annual.values.baseload_eur_per_mwh, "€/MWh", 2)}
            <span className="year-kpi__sub">
              {t.captureBaseloadSub
                .replace("{quarters}", formatNumber(cap.annual.values.quarters, { digits: 0, locale }))
                .replace("{negative}", formatNumber(cap.annual.values.quarters_le_zero, { digits: 0, locale }))}
            </span>
          </dd>
        </div>
        <div className="year-kpi">
          <dt>{t.capturePvOnly}</dt>
          <dd>
            {q(cap.annual.values.pv_only_exported_captured_eur_per_mwh, "€/MWh", 2)}
            <span className="year-kpi__sub">
              {t.capturePvOnlySub
                .replace(
                  "{ratio}",
                  cap.annual.pvOnlyCaptureRatioPct === null ? "—" : q(cap.annual.pvOnlyCaptureRatioPct, "%", 1),
                )
                .replace("{deliverable}", q(cap.annual.values.pv_deliverable_captured_eur_per_mwh, "€/MWh", 2))}
            </span>
          </dd>
        </div>
        <div className="year-kpi">
          <dt>{t.captureHybrid}</dt>
          <dd>
            {q(cap.annual.values.hybrid_net_captured_eur_per_mwh, "€/MWh", 2)}
            <span className="year-kpi__sub">
              {t.captureHybridSub.replace(
                "{gain}",
                q(cap.annual.values.capture_gain_vs_pv_only_eur_per_mwh, "€/MWh", 2),
              )}
            </span>
          </dd>
        </div>
      </dl>
      <p className="year-hero__basis">
        {t.captureBasis}{" "}
        <a className="hiw-link" href={ADR_CAPTURE_HREF} target="_blank" rel="noreferrer">
          {t.captureAdrLink}
        </a>
      </p>
      <details className="year-more">
        <summary>{t.captureMonthsTitle}</summary>
        <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.captureMonthsTitle}>
          <table className="hiw-table">
            <thead>
              <tr>
                <th scope="col">{t.yearColMonth}</th>
                <th scope="col" className="num-col">
                  {t.captureColBaseload}
                </th>
                <th scope="col" className="num-col">
                  {t.captureColPvOnly}
                </th>
                <th scope="col" className="num-col">
                  {t.captureColHybrid}
                </th>
                <th scope="col" className="num-col">
                  {t.captureColNonPositive}
                </th>
              </tr>
            </thead>
            <tbody>
              {cap.monthly.map((m) => (
                <tr key={m.period}>
                  <th scope="row" className="hiw-month">{monthLabel(m.period, locale)}</th>
                  <td className="hiw-mono num-col">{q(m.values.baseload_eur_per_mwh, "€/MWh", 2)}</td>
                  <td className="hiw-mono num-col">
                    {q(m.values.pv_only_exported_captured_eur_per_mwh, "€/MWh", 2)}
                  </td>
                  <td className="hiw-mono num-col">{q(m.values.hybrid_net_captured_eur_per_mwh, "€/MWh", 2)}</td>
                  <td className="hiw-mono num-col">
                    {formatNumber(m.values.quarters_le_zero, { digits: 0, locale })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </details>
    </section>
  );
}
