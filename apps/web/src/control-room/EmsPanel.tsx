/** Shadow EMS of one day (ADR 0024): fixed rules, day-ahead predictive and optimum against PV alone. */
import { formatNumber, formatQuantity, printedSign, type Unit } from "@vega/units";
import type { AddedValue, EmsComparison, EmsStrategy } from "@vega/schema/run-manifest";
import { REPO_URL } from "../equipment/sheet";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { usePhone } from "../layout/usePhone";
import { ScrollBox } from "../tables/ScrollBox";
import { PhoneFold } from "./PhoneFold";

const ADR_EMS_HREF = `${REPO_URL}/blob/main/docs/adr/0024-motor-ems-reglas-mpc-optimo.md`;
const ADR_ADDED_VALUE_HREF = `${REPO_URL}/blob/main/docs/adr/0042-de-donde-sale-el-ingreso-de-la-bateria.md`;

interface StrategyRow {
  readonly id: "fixed_rules" | "predictive_mpc" | "perfect_foresight";
  readonly label: string;
  readonly metrics: EmsStrategy;
}

const isIdle = ({ metrics }: StrategyRow) =>
  printedSign(metrics.bess_charged_mwh, 1) === 0 && printedSign(metrics.bess_discharged_mwh, 1) === 0;

export function EmsPanel({ ems }: { readonly ems: EmsComparison }) {
  const t = usePageMessages();
  const locale = useLocale();
  const phone = usePhone();
  const q = (v: number, unit: Unit, digits = 0) => formatQuantity(v, unit, { digits, locale });
  const signed = (v: number, digits = 0) => formatQuantity(v, "€", { digits, locale, signDisplay: "exceptZero" });

  const pvOnly = ems.pv_only_revenue_eur;
  const { fixed_rules: rules, predictive_mpc: mpc, perfect_foresight: optimum } = ems.strategies;
  const rulesRow: StrategyRow = { id: "fixed_rules", label: t.emsStrategyRules, metrics: rules };
  const mpcRow: StrategyRow | null = mpc && { id: "predictive_mpc", label: t.emsStrategyMpc, metrics: mpc };
  const rows: StrategyRow[] = [
    rulesRow,
    ...(mpcRow ? [mpcRow] : []),
    { id: "perfect_foresight", label: t.emsStrategyOptimum, metrics: optimum },
  ];
  // The leading figure is the causal strategy a plant could run: the day-ahead predictive one when the run
  // has it, the fixed rules otherwise. The theoretical optimum knows the day beforehand and is only a ceiling.
  const lead = mpcRow ?? rulesRow;

  const maxRev = Math.max(1, pvOnly, ...rows.map((r) => r.metrics.revenue_eur));
  // A strategy that neither charged nor discharged still pays its auxiliaries: that is its whole gap
  // to PV only (its daily total is checked in engine/tests/test_real_day.py).
  const idle = rows.filter(isIdle);

  const netCost = ems.forecast_error_net_eur ?? null;
  const forecastCost = netCost ?? ems.forecast_error_cost_eur;
  const finalSoc = (s: EmsStrategy | null) => (s?.final_soc_pct === undefined ? "—" : q(s.final_soc_pct, "%", 1));

  const scope = <p className="cr-ems__note">{t.emsScopeNote}</p>;
  const bars = (
    <ul className="cr-ems__bars" aria-label={t.emsBarsLabel}>
      {[{ id: "pv_only", label: t.emsStrategyPvOnly, revenue: pvOnly }]
        .concat(rows.map((r) => ({ id: r.id, label: r.label, revenue: r.metrics.revenue_eur })))
        .map(({ id, label, revenue }) => (
          <li className="cr-ems__bar-row" data-strategy={id} key={id} style={{ "--alone": `${((Math.min(Math.max(0, pvOnly), Math.max(1, revenue)) / Math.max(1, revenue)) * 100).toFixed(1)}%` }}>
            <span className="cr-ems__bar-label">{label}</span>
            <span className="cr-ems__bar-track" aria-hidden="true">
              <span className="cr-ems__bar-fill" style={{ width: `${Math.max(0, (revenue / maxRev) * 100).toFixed(1)}%` }} />
            </span>
            <span className="cr-ems__bar-value">
              {q(revenue, "€")}
              <span className="cr-ems__bar-delta">{id === "pv_only" ? "—" : signed(revenue - pvOnly)}</span>
            </span>
          </li>
        ))}
    </ul>
  );
  const table = (
    <details className="cr-more">
      <summary>{t.emsTableSummary}</summary>
      <ScrollBox className="cr-ems__scroll" label={t.emsBarsLabel}>
        <table className="cr-table cr-table--tight">
          <thead>
            <tr>
              <th scope="col">{t.emsColStrategy}</th>
              <th scope="col" className="num-col">
                {t.emsColGross}
              </th>
              <th scope="col" className="num-col">
                {t.emsColNet}
              </th>
              <th scope="col" className="num-col">
                {t.emsColDelta}
              </th>
              <th scope="col" className="num-col">
                {t.emsColShiftedCycles}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t.emsStrategyPvOnly}</th>
              <td className="cr-table__mono num-col">{q(pvOnly, "€")}</td>
              <td className="cr-table__mono num-col">—</td>
              <td className="cr-table__mono num-col">—</td>
              <td className="cr-table__mono num-col">—</td>
            </tr>
            {rows.map(({ id, label, metrics }) => (
              <tr key={id}>
                <th scope="row">{label}</th>
                <td className="cr-table__mono num-col">{q(metrics.revenue_eur, "€")}</td>
                <td className="cr-table__mono num-col">{q(metrics.net_after_cycle_cost_eur, "€")}</td>
                <td className="cr-table__mono num-col">{signed(metrics.revenue_eur - pvOnly)}</td>
                <td className="cr-table__mono num-col">
                  {`${q(metrics.bess_discharged_mwh, "MWh", 1)}, ${formatNumber(metrics.bess_equivalent_cycles, { digits: 2, locale })}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      <AddedValueOrigin rows={rows} lead={lead} />
      {idle.length > 0 && (
        <p className="cr-ems__note" data-idle="">
          {t.emsIdleNote.replace("{strategies}", idle.map((s) => s.label).join(", "))}
        </p>
      )}
      {forecastCost !== null && netCost === null && <p className="cr-ems__note">{t.emsForecastGrossNote}</p>}
    </details>
  );

  return (
    <section className="hiw-section" aria-labelledby="ems-title">
      <h2 id="ems-title" className="hiw-h2">
        {t.crHeading}
      </h2>
      <p className="hiw-p">
        {t.emsSubtitle}{" "}
        <a className="hiw-link touch-area" href={ADR_EMS_HREF} rel="noreferrer" target="_blank">
          ADR 0024
        </a>
      </p>
      <div className="cr-ems__hero">
        <p className="cr-ems__hero-figure">{signed(lead.metrics.revenue_eur - pvOnly)}</p>
        <p className="cr-ems__hero-label">{lead.id === "predictive_mpc" ? t.emsHeroLabelMpc : t.emsHeroLabelRules}</p>
      </div>
      {forecastCost !== null && (
        <p className="cr-ems__note" data-forecast-cost="">
          {`${t.emsForecastCost}: ${q(forecastCost, "€")} (${netCost === null ? t.emsForecastCostGross : t.emsForecastCostNet})`}
        </p>
      )}
      {forecastCost !== null && forecastCost < 0 && (
        <p className="cr-ems__note" data-testid="ems-negative-cost">
          {t.emsForecastNegative.replace("{mpc}", finalSoc(mpc)).replace("{optimum}", finalSoc(optimum))}
        </p>
      )}
      {phone ? (
        <>
          {scope}
          <PhoneFold summary={t.emsMore}>
            {bars}
            {table}
          </PhoneFold>
        </>
      ) : (
        <>
          {bars}
          {scope}
          {table}
        </>
      )}
    </section>
  );
}

/** Where the revenue that each strategy adds to PV alone comes from (ADR 0042). Older runs do not carry it. */
function AddedValueOrigin({ rows, lead }: { readonly rows: readonly StrategyRow[]; readonly lead: StrategyRow }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits = 0) => formatQuantity(v, unit, { digits, locale });
  const split = rows.flatMap(({ id, label, metrics }) => (metrics.added_value ? [{ id, label, added: metrics.added_value }] : []));
  if (split.length === 0) return null;

  const items: readonly [name: string, field: keyof AddedValue][] = [
    [t.emsOriginSale, "discharge_sale_eur"],
    [t.emsOriginCharge, "charge_opportunity_eur"],
    [t.emsOriginCurtailment, "curtailment_avoided_eur"],
    [t.emsOriginAuxiliaries, "auxiliaries_eur"],
    [t.emsOriginTotal, "total_eur"],
  ];
  const told = isIdle(lead) ? undefined : lead.metrics.added_value;
  return (
    <>
      <h3 className="cr-ems__origin-title">{t.emsOriginTitle}</h3>
      {told && (
        <p className="cr-ems__origin-text">
          {(lead.id === "predictive_mpc" ? t.emsOriginStoryMpc : t.emsOriginStoryRules)
            .replace("{sale}", q(told.discharge_sale_eur, "€"))
            .replace("{stored}", q(-told.charge_opportunity_eur, "€"))
            .replace("{auxiliaries}", q(-told.auxiliaries_eur, "€"))}
          {printedSign(told.curtailment_avoided_mwh, 1) > 0 &&
            ` ${t.emsOriginStoryCurtailment.replace("{energy}", q(told.curtailment_avoided_mwh, "MWh", 1))}`}
        </p>
      )}
      <ScrollBox className="cr-ems__scroll" label={t.emsOriginTitle}>
        <table className="cr-table cr-table--tight" data-origin="">
          <thead>
            <tr>
              <th scope="col">{t.emsOriginItem}</th>
              {split.map(({ id, label }) => (
                <th key={id} scope="col" className="num-col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map(([name, field]) => (
              <tr key={field}>
                <th scope="row">{name}</th>
                {split.map(({ id, added }) => (
                  <td key={id} className="cr-table__mono num-col">
                    {formatQuantity(added[field], "€", { digits: 2, locale, signDisplay: "exceptZero" })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      <p className="cr-ems__origin-text">
        {t.emsOriginNote}{" "}
        <a className="hiw-link" href={ADR_ADDED_VALUE_HREF} rel="noreferrer" target="_blank">
          ADR 0042
        </a>
      </p>
    </>
  );
}
