import { formatNumber, formatQuantity } from "@vega/units";
import type { EmsComparison } from "@vega/schema/run-manifest";
import { REPO_URL } from "../equipment/sheet";
import { useLocale, useMessages } from "../i18n";

const ADR_EMS_HREF = `${REPO_URL}/blob/main/docs/adr/0024-motor-ems-reglas-mpc-optimo.md`;

interface StrategyRow {
  readonly id: string;
  readonly label: string;
  readonly revenueEur: number;
  readonly cycleCostEur: number | null;
  readonly netEur: number;
  readonly displacedMwh: number | null;
  readonly cycles: number | null;
}

/** Below this the table prints 0,0 MWh. */
const IDLE_MWH = 0.05;

/** ISA-101 shadow EMS comparison table (ADR 0024): Fixed Rules vs Predictive D-1 vs MILP Optimum. */
export function EmsPanel({ ems }: { readonly ems: EmsComparison }) {
  const t = useMessages();
  const locale = useLocale();
  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 0) =>
    formatQuantity(v, unit, { digits, locale });

  const pvOnly = ems.pv_only_revenue_eur;
  const rows: StrategyRow[] = [
    {
      id: "pv_only",
      label: t.emsStrategyPvOnly,
      revenueEur: pvOnly,
      cycleCostEur: null,
      netEur: pvOnly,
      displacedMwh: null,
      cycles: null,
    },
    {
      id: "fixed_rules",
      label: t.emsStrategyRules,
      revenueEur: ems.strategies.fixed_rules.revenue_eur,
      cycleCostEur: ems.strategies.fixed_rules.cycle_cost_eur,
      netEur: ems.strategies.fixed_rules.net_after_cycle_cost_eur,
      displacedMwh: ems.strategies.fixed_rules.bess_discharged_mwh,
      cycles: ems.strategies.fixed_rules.bess_equivalent_cycles,
    },
    ...(ems.strategies.predictive_mpc
      ? [
          {
            id: "predictive_mpc",
            label: t.emsStrategyMpc,
            revenueEur: ems.strategies.predictive_mpc.revenue_eur,
            cycleCostEur: ems.strategies.predictive_mpc.cycle_cost_eur,
            netEur: ems.strategies.predictive_mpc.net_after_cycle_cost_eur,
            displacedMwh: ems.strategies.predictive_mpc.bess_discharged_mwh,
            cycles: ems.strategies.predictive_mpc.bess_equivalent_cycles,
          },
        ]
      : []),
    {
      id: "perfect_foresight",
      label: t.emsStrategyOptimum,
      revenueEur: ems.strategies.perfect_foresight.revenue_eur,
      cycleCostEur: ems.strategies.perfect_foresight.cycle_cost_eur,
      netEur: ems.strategies.perfect_foresight.net_after_cycle_cost_eur,
      displacedMwh: ems.strategies.perfect_foresight.bess_discharged_mwh,
      cycles: ems.strategies.perfect_foresight.bess_equivalent_cycles,
    },
  ];

  const maxRev = Math.max(1, ...rows.map((r) => r.revenueEur));
  // A strategy that neither charged nor discharged still pays its auxiliaries: that is its whole gap
  // to PV only (its daily total is checked in engine/tests/test_real_day.py).
  const idle = [
    { label: t.emsStrategyRules, metrics: ems.strategies.fixed_rules },
    { label: t.emsStrategyMpc, metrics: ems.strategies.predictive_mpc },
    { label: t.emsStrategyOptimum, metrics: ems.strategies.perfect_foresight },
  ].filter(
    ({ metrics }) => metrics && metrics.bess_charged_mwh < IDLE_MWH && metrics.bess_discharged_mwh < IDLE_MWH,
  );

  // The leading figure is the causal strategy a plant could run: the day-ahead predictive one when the run
  // has it, the fixed rules otherwise. The theoretical optimum knows the day beforehand and is only a ceiling.
  const lead = rows.find((r) => r.id === "predictive_mpc") ?? rows.find((r) => r.id === "fixed_rules");
  const leadDelta = lead ? lead.revenueEur - pvOnly : null;
  const delta = (r: StrategyRow) =>
    r.id === "pv_only" ? "—" : formatQuantity(r.revenueEur - pvOnly, "€", { digits: 0, locale, signDisplay: "exceptZero" });

  return (
    <section className="cr-panel cr-panel--ems" aria-label={t.emsTitle}>
      <header className="cr-panel__header">
        <div>
          <h2 className="cr-panel__title">{t.emsTitle}</h2>
          <p className="cr-panel__subtitle">{t.emsSubtitle}</p>
        </div>
        <span className="cr-panel__count">
          {ems.forecast_error_cost_eur !== null ? (
            <>
              {t.emsForecastCost}: {q(ems.forecast_error_cost_eur, "€", 0)} ·{" "}
            </>
          ) : null}
          <a className="hiw-link" href={ADR_EMS_HREF} rel="noreferrer" target="_blank">
            ADR 0024
          </a>
        </span>
      </header>
      {lead && leadDelta !== null && (
        <div className="cr-ems__hero">
          <p className="cr-ems__hero-figure">
            {formatQuantity(leadDelta, "€", { digits: 0, locale, signDisplay: "exceptZero" })}
          </p>
          <p className="cr-ems__hero-label">{lead.id === "predictive_mpc" ? t.emsHeroLabelMpc : t.emsHeroLabelRules}</p>
        </div>
      )}
      <ul className="cr-ems__bars" aria-label={t.emsBarsLabel}>
        {rows.map((r) => (
          <li className="cr-ems__bar-row" data-strategy={r.id} key={r.id}>
            <span className="cr-ems__bar-label">{r.label}</span>
            <span className="cr-ems__bar-track" aria-hidden="true">
              <span className="cr-ems__bar-fill" style={{ width: `${Math.max(0, Math.min(100, (r.revenueEur / maxRev) * 100)).toFixed(1)}%` }} />
            </span>
            <span className="cr-ems__bar-value">
              {q(r.revenueEur, "€", 0)}
              <span className="cr-ems__bar-delta">{delta(r)}</span>
            </span>
          </li>
        ))}
      </ul>
      <details className="cr-ems__more">
        <summary>{t.emsTableSummary}</summary>
      <div className="cr-ems__scroll">
        <table className="cr-events__table cr-ems__table">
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
            {rows.map((r) => {
              const shiftedTxt =
                r.displacedMwh === null || r.cycles === null
                  ? "—"
                  : `${q(r.displacedMwh, "MWh", 1)} · ${formatNumber(r.cycles, { digits: 2, locale })}`;
              return (
                <tr key={r.id}>
                  <th scope="row">{r.label}</th>
                  <td className="cr-events__mono num-col">{q(r.revenueEur, "€", 0)}</td>
                  <td className="cr-events__mono num-col">{r.cycleCostEur === null ? "—" : q(r.netEur, "€", 0)}</td>
                  <td className="cr-events__mono num-col">{delta(r)}</td>
                  <td className="cr-events__mono num-col">{shiftedTxt}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {idle.length > 0 ? (
        <p className="cr-ems__note cr-ems__idle">
          {t.emsIdleNote.replace("{strategies}", idle.map((s) => s.label).join(", "))}
        </p>
      ) : null}
      <p className="cr-ems__note">{t.emsScopeNote}</p>
      </details>
    </section>
  );
}
