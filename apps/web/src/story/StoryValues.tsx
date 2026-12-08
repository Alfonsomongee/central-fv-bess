import { formatNumber, formatQuantity } from "@vega/units";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { valueAt } from "../data/store";
import { useLocale, useMessages } from "../i18n";

/**
 * The five values of the main view (PRODUCT §3.6, §5), at the current time step. Each carries its
 * context: the POI against its access limit, the battery power with its state of charge.
 */
export function StoryValues({ run, registry, step }: { run: RunData; registry: Registry; step: number }) {
  const t = useMessages();
  const locale = useLocale();
  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 0) =>
    formatQuantity(v, unit, { digits, locale });
  const limit = registryNumber(registry, "poi.access_capacity_mw");
  const rows: [string, string][] = [
    [t.valuePv, q(valueAt(run, "p_pv_mw", step), "MW", 1)],
    [t.valueBess, `${q(valueAt(run, "p_bess_mw", step), "MW", 1)} · ${q(valueAt(run, "soc_pct", step), "%", 0)}`],
    [t.valuePoi, `${formatNumber(valueAt(run, "p_poi_mw", step), { digits: 1, locale })} / ${q(limit, "MW", 0)}`],
    [t.valuePrice, formatQuantity(valueAt(run, "price_es_eur_per_mwh", step), "€/MWh", { digits: 2, locale })],
    [t.valueTime, run.localTime[step] ?? ""],
  ];
  return (
    <dl className="values" aria-label={t.valuesLabel}>
      {rows.map(([label, value]) => (
        <div className="values__item" key={label}>
          <dt className="values__label">{label}</dt>
          <dd className="values__value">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
