/** Cumulative ledger of the real days (ADR 0025). */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { useMemo } from "react";
import { downloadTextFile, ledgerToCsv, ledgerToJson, type DailyLedgerRow, type LedgerLoadResult } from "../data/ledger";
import { useLocale, useMessages } from "../i18n";
import { ADR_LEDGER_HREF } from "./adrLinks";
import { dayKindLabel } from "./dayKind";

function sumLedger(rows: readonly DailyLedgerRow[]) {
  let pvOnly = 0;
  let rules = 0;
  let optimum = 0;
  for (const r of rows) {
    pvOnly += r.pv_only_revenue_eur;
    rules += r.revenue_rules_eur;
    optimum += r.revenue_perfect_eur;
  }
  return { pvOnly, rules, optimum };
}

export function LedgerPanel({ ledger }: { readonly ledger: LedgerLoadResult }) {
  const t = useMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const ledgerTotals = useMemo(() => sumLedger(ledger.rows), [ledger.rows]);
  const ledgerSourceLabel =
    ledger.source === "supabase"
      ? t.ledgerSourceSupabase
      : ledger.source === "live-runs"
        ? t.ledgerSourceLiveRuns
        : t.ledgerSourceEmpty;
  return (
    <section className="hiw-section history-panel" aria-labelledby="ledger-title">
      <div className="year-section-head">
        <div>
          <h2 id="ledger-title" className="hiw-h2">
            {t.ledgerTitle}
          </h2>
          <p className="hiw-p">{t.ledgerLead}</p>
        </div>
        <div className="year-actions">
          <button
            type="button"
            className="year-btn"
            disabled={ledger.rows.length === 0}
            onClick={() => {
              downloadTextFile("vega-daily-ledger.csv", ledgerToCsv(ledger.rows), "text/csv;charset=utf-8");
            }}
          >
            {t.ledgerDownloadCsv}
          </button>
          <button
            type="button"
            className="year-btn"
            disabled={ledger.rows.length === 0}
            onClick={() => {
              downloadTextFile(
                "vega-daily-ledger.json",
                ledgerToJson(ledger),
                "application/json;charset=utf-8",
              );
            }}
          >
            {t.ledgerDownloadJson}
          </button>
        </div>
      </div>
      <p className="hiw-p history-panel__meta">
        {ledgerSourceLabel} ·{" "}
        <a className="hiw-link" href={ADR_LEDGER_HREF} rel="noreferrer" target="_blank">
          ADR 0025
        </a>
      </p>
      {ledger.rows.length === 0 ? (
        <p className="hiw-p history-panel__empty">{t.ledgerEmptyNote}</p>
      ) : (
        <>
          <dl className="year-kpis">
            <div className="year-kpi">
              <dt>{t.ledgerKpiDays}</dt>
              <dd>{formatNumber(ledger.rows.length, { digits: 0, locale })}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiPvOnly}</dt>
              <dd>{q(ledgerTotals.pvOnly, "€", 0)}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiRules}</dt>
              <dd>{q(ledgerTotals.rules, "€", 0)}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiOptimum}</dt>
              <dd>{q(ledgerTotals.optimum, "€", 0)}</dd>
            </div>
          </dl>
          <div className="hiw-table-wrap hiw-table-wrap--scroll">
            <table className="hiw-table">
              <thead>
                <tr>
                  <th scope="col">{t.ledgerColDate}</th>
                  <th scope="col">{t.ledgerColKind}</th>
                  <th scope="col" className="num-col">
                    {t.ledgerColPv}
                  </th>
                  <th scope="col" className="num-col">
                    {t.ledgerColPriceMean}
                  </th>
                  <th scope="col" className="num-col">
                    {t.ledgerColCycles}
                  </th>
                  <th scope="col" className="num-col">
                    {t.ledgerColRulesRev}
                  </th>
                  <th scope="col" className="num-col">
                    {t.ledgerColMpcRev}
                  </th>
                  <th scope="col" className="num-col">
                    {t.ledgerColOptimumRev}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const latestLedgerDate = ledger.rows[ledger.rows.length - 1]?.date_local;
                  return [...ledger.rows].reverse().slice(0, 30).map((r) => (
                    <tr key={r.date_local}>
                      <th scope="row" className="hiw-mono">
                        {r.date_local}
                      </th>
                      <td>
                        {dayKindLabel(r.day_kind, t, {
                          dateLocal: r.date_local,
                          latestDate: latestLedgerDate,
                        })}
                      </td>
                      <td className="hiw-mono num-col">{q(r.pv_observed_mwh, "MWh", 1)}</td>
                      <td className="hiw-mono num-col">{q(r.price_mean_eur_per_mwh, "€/MWh", 1)}</td>
                      <td className="hiw-mono num-col">{formatNumber(r.bess_equivalent_cycles, { digits: 2, locale })}</td>
                      <td className="hiw-mono num-col">{q(r.revenue_rules_eur, "€", 0)}</td>
                      <td className="hiw-mono num-col">{r.revenue_mpc_eur === null ? "—" : q(r.revenue_mpc_eur, "€", 0)}</td>
                      <td className="hiw-mono num-col">{q(r.revenue_perfect_eur, "€", 0)}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
