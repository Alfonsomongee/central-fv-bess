/** Added revenue by battery size (ADR 0039). */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { cellAt, type SensitivityData } from "../data/sensitivity";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { ADR_SIZING_HREF } from "./adrLinks";

export function SizingSection({ size }: { readonly size: SensitivityData }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const sizeRef = size.cells.find((c) => c.isReference);
  if (!sizeRef) return null;
  return (
    <section className="hiw-section" aria-labelledby="year-sizing" data-sizing-section>
      <h2 id="year-sizing" className="hiw-h2">
        {t.sizingTitle}
      </h2>
      <p className="hiw-p">
        {t.sizingLead
          .replace("{power}", q(sizeRef.pBessMw, "MW", 0))
          .replace("{energy}", q(sizeRef.eNomMwh, "MWh", 0))}
      </p>
      <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.sizingTitle}>
        <table className="hiw-table sizing-table">
          <caption>{t.sizingCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{t.sizingColPower}</th>
              {size.durationsH.map((d) => (
                <th key={d} scope="col" className="num-col">
                  {q(d, "h", 0)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {size.powersMw.map((p) => (
              <tr key={p}>
                <th scope="row">{q(p, "MW", 0)}</th>
                {size.durationsH.map((d) => {
                  const c = cellAt(size, p, d);
                  return (
                    <td
                      key={d}
                      className={c?.isReference ? "hiw-mono num-col sizing-table__ref" : "hiw-mono num-col"}
                      {...(c?.isReference ? { "aria-label": `${q(c.addedRevenueEur, "€", 0)}, ${t.sizingRefMark}` } : {})}
                    >
                      {c ? q(c.addedRevenueEur, "€", 0) : "—"}
                      {c?.isReference && <span className="sizing-table__mark">, {t.sizingRefMark}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      <p className="year-hero__basis">
        {t.sizingBasis}{" "}
        <a className="hiw-link" href={ADR_SIZING_HREF} target="_blank" rel="noreferrer">
          {t.sizingAdrLink}
        </a>
      </p>
      <details className="year-more">
        <summary>{t.sizingMoreTitle}</summary>
        <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.sizingMoreTitle}>
          <table className="hiw-table">
            <thead>
              <tr>
                <th scope="col">{t.sizingColPower}</th>
                <th scope="col" className="num-col">
                  {t.sizingColEnergy}
                </th>
                <th scope="col" className="num-col">
                  {t.sizingColAdded}
                </th>
                <th scope="col" className="num-col">
                  {t.sizingColPerMwh}
                </th>
                <th scope="col" className="num-col">
                  {t.sizingColCycles}
                </th>
                <th scope="col" className="num-col">
                  {t.sizingColSoh}
                </th>
              </tr>
            </thead>
            <tbody>
              {size.cells.map((c) => (
                <tr key={`${String(c.pBessMw)}-${String(c.durationH)}`}>
                  <th scope="row">{q(c.pBessMw, "MW", 0)}</th>
                  <td className="hiw-mono num-col">{q(c.eNomMwh, "MWh", 0)}</td>
                  <td className="hiw-mono num-col">{q(c.addedRevenueEur, "€", 0)}</td>
                  <td className="hiw-mono num-col">{q(c.addedRevenuePerMwhEurYr, "€", 0)}</td>
                  <td className="hiw-mono num-col">{formatNumber(c.equivalentCycles, { digits: 0, locale })}</td>
                  <td className="hiw-mono num-col">{c.sohYear10Pct === null ? "—" : q(c.sohYear10Pct, "%", 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </details>
    </section>
  );
}
