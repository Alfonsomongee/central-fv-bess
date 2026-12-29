/** The year of the engine against PVGIS (VALIDATION.md §2.1) and the spread between real years. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import type { BenchmarkKey, PvgisBenchmark, PvgisInterannual } from "../data/validation";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";

export function PvgisComparison({ benchmark }: { readonly benchmark: PvgisBenchmark }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number): string => formatQuantity(v, unit, { digits, locale });
  const benchmarkLabel: Record<BenchmarkKey, string> = {
    poa_irradiance: t.hiwPvgisRowPoa,
    yield_without_thermal: t.hiwPvgisRowNoThermal,
    yield_full: t.hiwPvgisRowFull,
  };
  const signedPct = (v: number): string => `${v > 0 ? "+" : ""}${formatQuantity(v, "%", { digits: 2, locale })}`;
  return (
    <>
      <h3 className="hiw-h3" id="hiw-pvgis">
        {t.hiwPvgisHeading}, {benchmark.reference}
      </h3>
      <p className="hiw-p">{t.hiwPvgisIntro}</p>
      <ScrollBox className="hiw-table-wrap" label={t.hiwPvgisHeading}>
        <table className="hiw-table">
          <thead>
            <tr>
              <th scope="col">{t.hiwPvgisColQuantity}</th>
              <th scope="col">{t.hiwPvgisColEngine}</th>
              <th scope="col">{benchmark.reference}</th>
              <th scope="col">{t.hiwPvgisColDiff}</th>
              <th scope="col">
                {t.hiwPvgisColResult} (±{formatQuantity(benchmark.tolerancePct, "%", { digits: 0, locale })})
              </th>
            </tr>
          </thead>
          <tbody>
            {benchmark.rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{benchmarkLabel[row.key]}</th>
                <td className="hiw-mono">{q(row.engine, row.unit, 1)}</td>
                <td className="hiw-mono">{q(row.pvgis, row.unit, 1)}</td>
                <td className="hiw-mono">{signedPct(row.diffPct)}</td>
                <td>{row.withinTolerance ? t.hiwPvgisPass : t.hiwPvgisFail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      <p className="hiw-attribution">{t.hiwPvgisAttribution}</p>
    </>
  );
}

export function PvgisYears({ interannual }: { readonly interannual: PvgisInterannual }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number): string => formatQuantity(v, unit, { digits, locale });
  return (
    <>
      <h3 className="hiw-h3" id="hiw-pvgis-years">
        {t.hiwYearsHeading}
      </h3>
      <p className="hiw-p">
        {t.hiwYearsIntro
          .replace("{first}", String(interannual.years[0]?.year ?? ""))
          .replace("{last}", String(interannual.years[interannual.years.length - 1]?.year ?? ""))}
      </p>
      <dl className="hiw-meta">
        <div className="hiw-meta__item">
          <dt>{t.hiwYearsP50}</dt>
          <dd className="hiw-mono">{q(interannual.yieldP50, "kWh/kWp", 0)}</dd>
        </div>
        <div className="hiw-meta__item">
          <dt>{t.hiwYearsP90}</dt>
          <dd className="hiw-mono">{q(interannual.yieldP90, "kWh/kWp", 0)}</dd>
        </div>
        <div className="hiw-meta__item">
          <dt>{t.hiwYearsCv}</dt>
          <dd className="hiw-mono">{q(interannual.yieldCvPct, "%", 1)}</dd>
        </div>
        <div className="hiw-meta__item">
          <dt>{t.hiwYearsHorizon}</dt>
          <dd className="hiw-mono">{q(interannual.horizonLossPct, "%", 2)}</dd>
        </div>
      </dl>
      <p className="hiw-p">
        {t.hiwYearsReference
          .replace("{ghi}", q(interannual.referenceGhi, "kWh/m²", 0))
          .replace("{below}", formatNumber(interannual.referenceYearsBelow, { digits: 0, locale }))
          .replace("{count}", formatNumber(interannual.years.length, { digits: 0, locale }))
          .replace("{min}", q(interannual.ghiMin, "kWh/m²", 0))
          .replace("{max}", q(interannual.ghiMax, "kWh/m²", 0))}
      </p>
      <details className="year-more">
        <summary>{t.hiwYearsTable}</summary>
        <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.hiwYearsTable}>
          <table className="hiw-table">
            <thead>
              <tr>
                <th scope="col">{t.hiwYearsColYear}</th>
                <th scope="col" className="num-col">
                  {t.hiwYearsColGhi}
                </th>
                <th scope="col" className="num-col">
                  {t.hiwYearsColYield}
                </th>
              </tr>
            </thead>
            <tbody>
              {interannual.years.map((y) => (
                <tr key={y.year}>
                  <th scope="row">{y.year}</th>
                  <td className="hiw-mono num-col">{q(y.ghiKwhPerM2, "kWh/m²", 0)}</td>
                  <td className="hiw-mono num-col">{q(y.yieldKwhPerKwp, "kWh/kWp", 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </details>
      <p className="hiw-attribution">{t.hiwPvgisAttribution}</p>
    </>
  );
}
