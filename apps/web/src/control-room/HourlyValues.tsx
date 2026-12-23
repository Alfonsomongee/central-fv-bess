/** The curves of the day as a table: what each one is worth at every hour on the hour. */
import { formatQuantity, type Unit } from "@vega/units";
import type { GridDemand } from "../data/redata";
import type { RunData } from "../data/run";
import { useLocale, useMessages } from "../i18n";
import { ScrollBox } from "../tables/ScrollBox";

interface Column {
  readonly label: string;
  readonly unit: Unit;
  readonly digits: number;
  readonly value: (step: number) => number | null;
}

export function HourlyValues({ run, grid }: { readonly run: RunData; readonly grid: GridDemand | null }) {
  const t = useMessages();
  const locale = useLocale();
  const power = (label: string, signal: "p_poi_mw" | "p_pv_mw" | "p_pv_ac_available_mw" | "p_bess_mw"): Column => ({
    label,
    unit: "MW",
    digits: 1,
    value: (step) => run.numeric[signal][step] ?? null,
  });
  const demand = (label: string, series: readonly (number | null)[]): Column => ({
    label,
    unit: "GW",
    digits: 1,
    value: (step) => {
      const mw = series[step] ?? null;
      return mw === null ? null : mw / 1000;
    },
  });
  const columns: readonly Column[] = [
    power(t.trendPoiActual, "p_poi_mw"),
    power(t.trendPvActual, "p_pv_mw"),
    power(t.trendPvAcAvail, "p_pv_ac_available_mw"),
    power(t.trendBessPower, "p_bess_mw"),
    { label: t.trendBessSoc, unit: "%", digits: 0, value: (step) => run.numeric.soc_pct[step] ?? null },
    { label: t.trendPriceOmie, unit: "€/MWh", digits: 2, value: (step) => run.numeric.price_es_eur_per_mwh[step] ?? null },
    ...(grid ? [demand(t.trendGridReal, grid.realMw), demand(t.trendGridForecast, grid.forecastMw)] : []),
  ];
  // Steps, not times: the day the clocks go back has two rows for the same hour.
  const hours = run.localTime.flatMap((time, step) => (time.endsWith(":00") ? [step] : []));
  return (
    <details className="cr-ems__more">
      <summary>{t.hoursTitle}</summary>
      <ScrollBox className="cr-hours__scroll" label={t.hoursTitle}>
        <table className="cr-events__table cr-ems__table" aria-label={t.hoursTitle}>
          <thead>
            <tr>
              <th scope="col">{t.eventsColTime}</th>
              {columns.map(({ label }) => (
                <th key={label} scope="col" className="num-col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hours.map((step) => (
              <tr key={step}>
                <th scope="row" className="cr-events__mono">
                  {run.localTime[step]}
                </th>
                {columns.map(({ label, unit, digits, value }) => {
                  const v = value(step);
                  return (
                    <td key={label} className="cr-events__mono num-col">
                      {v === null ? "—" : formatQuantity(v, unit, { digits, locale })}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
    </details>
  );
}
