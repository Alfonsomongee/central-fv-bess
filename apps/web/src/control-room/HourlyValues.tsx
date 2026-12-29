/** The curves of the day as a table. */
import type { GridDemand } from "../data/redata";
import type { RunData } from "../data/run";
import { usePageMessages } from "../i18n/pages";
import { HourTable, type HourColumn } from "./HourTable";

export function HourlyValues({ run, grid }: { readonly run: RunData; readonly grid: GridDemand | null }) {
  const t = usePageMessages();
  const power = (label: string, signal: "p_poi_mw" | "p_pv_mw" | "p_pv_ac_available_mw" | "p_bess_mw"): HourColumn => ({
    label,
    unit: "MW",
    digits: 1,
    value: (step) => run.numeric[signal][step] ?? null,
  });
  const demand = (label: string, series: readonly (number | null)[]): HourColumn => ({
    label,
    unit: "GW",
    digits: 1,
    value: (step) => {
      const mw = series[step] ?? null;
      return mw === null ? null : mw / 1000;
    },
  });
  const columns: readonly HourColumn[] = [
    power(t.trendPoiActual, "p_poi_mw"),
    power(t.trendPvActual, "p_pv_mw"),
    power(t.trendPvAcAvail, "p_pv_ac_available_mw"),
    power(t.trendBessPower, "p_bess_mw"),
    { label: t.trendBessSoc, unit: "%", digits: 0, value: (step) => run.numeric.soc_pct[step] ?? null },
    { label: t.trendPriceOmie, unit: "€/MWh", digits: 2, value: (step) => run.numeric.price_es_eur_per_mwh[step] ?? null },
    ...(grid ? [demand(t.trendGridReal, grid.realMw), demand(t.trendGridForecast, grid.forecastMw)] : []),
  ];
  return <HourTable run={run} title={t.hoursTitle} columns={columns} />;
}
