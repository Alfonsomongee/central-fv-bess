/** Ledger of the real days (ADR 0025). It needs nothing from the simulated year (A17). */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { Link } from "wouter";
import { loadArchiveIndex, type ArchiveIndex } from "../data/archive";
import { usableCycles } from "../data/cycles";
import { closedMpcRevenue, downloadTextFile, ledgerToCsv, ledgerToJson, type DailyLedger, type DailyLedgerRow } from "../data/ledger";
import { formatDay } from "../data/localDate";
import type { Registry } from "../data/registry";
import { useRemote, type Remote } from "../data/useRemote";
import { DataCredits } from "../DataCredits";
import { StatusNotice } from "../errors/StatusNotice";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { ADR_LEDGER_HREF } from "./adrLinks";
import { dayKindLabel } from "./dayKind";
import { ForecastSkillSection } from "./ForecastSkillSection";

const sum = (rows: readonly DailyLedgerRow[], key: "pv_only_revenue_eur" | "revenue_rules_eur" | "revenue_perfect_eur") =>
  rows.reduce((total, row) => total + row[key], 0);

/** Cycles over the usable energy. Rows written before that was the only basis are converted (A2). */
function cyclesOf(row: DailyLedgerRow, registry: Registry | null): number | null {
  if (row.cycle_basis === "usable") return row.bess_equivalent_cycles;
  return registry && usableCycles(row.bess_discharged_mwh, registry);
}

export function LedgerPanel({
  ledger,
  registry,
  onRetry,
}: {
  readonly ledger: Remote<DailyLedger>;
  readonly registry: Registry | null;
  readonly onRetry: () => void;
}) {
  const t = usePageMessages();
  const archive = useRemote(loadArchiveIndex);
  return (
    <>
      <section className="hiw-section history-panel" aria-labelledby="ledger-title">
        <div className="year-section-head">
          <div>
            <h2 id="ledger-title" className="hiw-h2">
              {t.ledgerTitle}
            </h2>
            <p className="hiw-p">{t.ledgerLead}</p>
          </div>
          {ledger.status === "ready" && ledger.data.rows.length > 0 && <Downloads ledger={ledger.data} />}
        </div>
        {ledger.status === "loading" && (
          <p className="view-loading" role="status">
            {t.ledgerLoading}
          </p>
        )}
        {ledger.status === "error" && <StatusNotice inline message={t.ledgerError} onRetry={onRetry} />}
        {ledger.status === "ready" && (
          <LedgerDays
            ledger={ledger.data}
            registry={registry}
            archive={archive.status === "ready" ? archive.data : null}
          />
        )}
      </section>
      <ForecastSkillSection />
    </>
  );
}

function Downloads({ ledger }: { readonly ledger: DailyLedger }) {
  const t = usePageMessages();
  return (
    <div className="year-actions">
      <button
        type="button"
        className="year-btn"
        onClick={() => {
          downloadTextFile("vega-daily-ledger.csv", ledgerToCsv(ledger.rows), "text/csv;charset=utf-8");
        }}
      >
        {t.ledgerDownloadCsv}
      </button>
      <button
        type="button"
        className="year-btn"
        onClick={() => {
          downloadTextFile("vega-daily-ledger.json", ledgerToJson(ledger), "application/json;charset=utf-8");
        }}
      >
        {t.ledgerDownloadJson}
      </button>
    </div>
  );
}

function LedgerDays({
  ledger,
  registry,
  archive,
}: {
  readonly ledger: DailyLedger;
  readonly registry: Registry | null;
  readonly archive: ArchiveIndex | null;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const closed = ledger.rows.filter((r) => r.day_kind === "observed");
  const open = ledger.rows.filter((r) => r.day_kind !== "observed");
  const latestDate = ledger.rows.at(-1)?.date_local;
  const operationHref = locale === "en" ? "/en/operacion" : "/operacion";
  // The control room only opens archived days of the registry it runs with (ADR 0044).
  const canOpen = (row: DailyLedgerRow) =>
    row.registry_hash === registry?.registryHash && typeof archive?.days.get(row.date_local)?.manifest === "string";

  return (
    <>
      <p className="hiw-p history-panel__meta">
        {ledger.source === "supabase" ? t.ledgerSourceSupabase : t.ledgerSourceLiveRuns},{" "}
        <a className="hiw-link" href={ADR_LEDGER_HREF} rel="noreferrer" target="_blank">
          ADR 0025
        </a>
      </p>
      {ledger.discarded > 0 && (
        <p className="hiw-p history-panel__meta" data-testid="ledger-discarded">
          {t.ledgerDiscarded.replace("{count}", formatNumber(ledger.discarded, { digits: 0, locale }))}
        </p>
      )}
      {ledger.rows.length === 0 ? (
        <p className="hiw-p history-panel__empty">{t.ledgerEmptyNote}</p>
      ) : (
        <>
          <dl className="year-kpis">
            <div className="year-kpi">
              <dt>{t.ledgerKpiDays}</dt>
              <dd>{formatNumber(closed.length, { digits: 0, locale })}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiPvOnly}</dt>
              <dd>{q(sum(closed, "pv_only_revenue_eur"), "€", 0)}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiRules}</dt>
              <dd>{q(sum(closed, "revenue_rules_eur"), "€", 0)}</dd>
            </div>
            <div className="year-kpi">
              <dt>{t.ledgerKpiOptimum}</dt>
              <dd>{q(sum(closed, "revenue_perfect_eur"), "€", 0)}</dd>
            </div>
          </dl>
          {open.length > 0 && (
            <p className="hiw-p history-panel__meta" data-testid="ledger-open-days">
              {t.ledgerOpenDays.replace("{dates}", open.map((r) => formatDay(r.date_local, locale)).join(", "))}
            </p>
          )}
          <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.ledgerTableLabel}>
            <table className="hiw-table ledger-table">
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
                {ledger.rows.toReversed().map((r) => {
                  const date = formatDay(r.date_local, locale);
                  const cycles = cyclesOf(r, registry);
                  const mpcRevenue = closedMpcRevenue(r);
                  return (
                    <tr key={r.date_local}>
                      <th scope="row" className="hiw-mono">
                        {canOpen(r) ? (
                          <Link
                            className="hiw-link ledger__day"
                            href={`${operationHref}?day=${r.date_local}`}
                            aria-label={t.ledgerOpenDay.replace("{date}", date)}
                          >
                            {date}
                          </Link>
                        ) : (
                          date
                        )}
                      </th>
                      <td>{dayKindLabel(r.day_kind, t, { dateLocal: r.date_local, latestDate })}</td>
                      <td className="hiw-mono num-col">{q(r.pv_observed_mwh, "MWh", 1)}</td>
                      <td className="hiw-mono num-col">{q(r.price_mean_eur_per_mwh, "€/MWh", 1)}</td>
                      <td className="hiw-mono num-col" data-col="cycles">
                        {cycles === null ? "—" : formatNumber(cycles, { digits: 2, locale })}
                      </td>
                      <td className="hiw-mono num-col">{q(r.revenue_rules_eur, "€", 0)}</td>
                      <td className="hiw-mono num-col">{mpcRevenue === null ? "—" : q(mpcRevenue, "€", 0)}</td>
                      <td className="hiw-mono num-col">{q(r.revenue_perfect_eur, "€", 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollBox>
        </>
      )}
      <p className="hiw-attribution">
        <DataCredits />
      </p>
    </>
  );
}
