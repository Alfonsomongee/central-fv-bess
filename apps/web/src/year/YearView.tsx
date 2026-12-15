/**
 * Cumulative daily operating ledger, 12 real months at energy level (ADR 0020) and 10-year LFP
 * degradation projection (ADR 0023) at `/historico` (`/un-ano`, `/en/historico`, `/en/un-ano`).
 */
import { color, fontFamily } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale, type Unit } from "@vega/units";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import {
  downloadTextFile,
  ledgerToCsv,
  ledgerToJson,
  loadDailyLedger,
  yearMonthsToCsv,
  type DailyLedgerRow,
  type LedgerLoadResult,
} from "../data/ledger";
import { useSceneData } from "../data/sceneData";
import { loadYear, monthlyTotals, type YearColumn, type YearData, type YearDegradationPoint } from "../data/year";
import { REPO_URL } from "../equipment/sheet";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";
import { TopBar } from "../TopBar";
import { dayKindLabel } from "./dayKind";

const CHART_HEIGHT = 190;
const ADR_YEAR_HREF = `${REPO_URL}/blob/main/docs/adr/0020-un-ano-real.md`;
const ADR_DEG_HREF = `${REPO_URL}/blob/main/docs/adr/0023-degradacion-bess-lfp-10-anos.md`;
const ADR_LEDGER_HREF = `${REPO_URL}/blob/main/docs/adr/0025-historico-diario-supabase-y-ledger.md`;

interface Line {
  readonly label: string;
  readonly values: Float64Array;
  readonly stroke: string;
  readonly dash?: number[];
}

/** Seconds at local noon of each `YYYY-MM-DD`, so a day never lands on the previous one. */
function dayX(dates: readonly string[]): number[] {
  return dates.map((d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), 12) / 1000);
}

function monthLabel(month: string, locale: Locale): string {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));
  return new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
}

function longDate(iso: string, locale: Locale): string {
  const date = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), 12));
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

function yearAreaFill(u: uPlot): CanvasGradient | string {
  const { top, height } = u.bbox;
  if (!(height > 0)) return color.trendFill;
  const g = u.ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, color.trendFill);
  g.addColorStop(1, "rgba(236, 238, 240, 0)");
  return g;
}

interface MonthRow {
  readonly month: string;
  readonly withBess: number;
  readonly without: number;
}

/**
 * Grouped bars, one pair per month: revenue with the battery (light) and without it (dim). Plain SVG so
 * the chart reads the same on a phone; the month-by-month table stays below as the exact source.
 */
function MonthlyBars({
  rows,
  locale,
  withLabel,
  withoutLabel,
  ariaTemplate,
}: {
  rows: readonly MonthRow[];
  locale: Locale;
  withLabel: string;
  withoutLabel: string;
  ariaTemplate: string;
}) {
  const width = 720;
  const height = 200;
  const pad = { top: 8, right: 8, bottom: 26, left: 8 };
  const max = Math.max(1, ...rows.flatMap((r) => [r.withBess, r.without]));
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / Math.max(1, rows.length);
  const barW = Math.max(2, slot * 0.34);
  const y = (v: number) => pad.top + plotH - (Math.max(0, v) / max) * plotH;
  const best = rows.reduce<MonthRow | null>((acc, r) => (acc === null || r.withBess - r.without > acc.withBess - acc.without ? r : acc), null);
  const aria =
    best === null
      ? ""
      : ariaTemplate
          .replace("{month}", monthLabel(best.month, locale))
          .replace("{added}", formatQuantity(best.withBess - best.without, "€", { digits: 0, locale }));
  return (
    <figure className="year-bars">
      <svg viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label={aria} preserveAspectRatio="xMidYMid meet">
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke={color.line} />
        {rows.map((r, i) => {
          const x0 = pad.left + i * slot + (slot - 2 * barW - 2) / 2;
          return (
            <g key={r.month}>
              <rect x={x0} y={y(r.withBess)} width={barW} height={pad.top + plotH - y(r.withBess)} fill={color.textPrimary} />
              <rect x={x0 + barW + 2} y={y(r.without)} width={barW} height={pad.top + plotH - y(r.without)} fill={color.controlRoomNormal} />
              <text
                x={pad.left + i * slot + slot / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill={color.textSecondary}
                fontFamily={fontFamily.sans}
              >
                {monthLabel(r.month, locale).slice(0, 3)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="year-bars__legend">
        <span className="year-bars__key year-bars__key--with">{withLabel}</span>
        <span className="year-bars__key year-bars__key--without">{withoutLabel}</span>
      </figcaption>
    </figure>
  );
}

function YearChart({
  title,
  unit,
  digits,
  xs,
  lines,
  band,
  threshold,
  locale,
}: {
  title: string;
  unit: Unit;
  digits: number;
  xs: number[];
  lines: readonly Line[];
  band?: readonly [number, number];
  threshold?: { readonly value: number; readonly label: string };
  locale: Locale;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const data: uPlot.AlignedData = [xs, ...lines.map((l) => Array.from(l.values))];
    const thresholdPlugin: uPlot.Plugin = {
      hooks: {
        draw: [
          (u) => {
            if (!threshold) return;
            const y = u.valToPos(threshold.value, "y", true);
            const ctx = u.ctx;
            ctx.save();
            ctx.strokeStyle = color.textPrimary;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(u.bbox.left, y);
            ctx.lineTo(u.bbox.left + u.bbox.width, y);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    };
    const opts: uPlot.Options = {
      width: Math.max(260, Math.floor(host.clientWidth)),
      height: CHART_HEIGHT,
      legend: { show: false },
      cursor: { show: false },
      select: { show: false, left: 0, top: 0, width: 0, height: 0 },
      padding: [8, 12, 0, 0],
      tzDate: (ts) => uPlot.tzDate(new Date(ts * 1000), "UTC"),
      scales: { x: { time: true } },
      axes: [
        {
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: 1 },
          ticks: { stroke: color.line, width: 1 },
          font: `11px ${fontFamily.data}`,
          values: (_u, vals) =>
            vals.map((v) => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(v * 1000))),
        },
        {
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: 1 },
          ticks: { stroke: color.line, width: 1 },
          font: `11px ${fontFamily.data}`,
          size: 56,
          values: (_u, vals) => vals.map((v) => formatNumber(v, { digits: 0, locale })),
        },
      ],
      series: [
        {},
        ...lines.map((l, idx) => ({
          stroke: l.stroke,
          width: idx === lines.length - 1 || lines.length === 1 ? 1.4 : 1.1,
          ...(!band && (l.stroke === color.textPrimary || lines.length === 1) ? { fill: yearAreaFill } : {}),
          ...(l.dash ? { dash: l.dash } : {}),
          points: { show: false },
        })),
      ],
      ...(band
        ? { bands: [{ series: [band[1] + 1, band[0] + 1] as [number, number], fill: color.trendShade }] }
        : {}),
      plugins: [thresholdPlugin],
    };
    const plot = new uPlot(opts, data, host);
    const ro = new ResizeObserver(() => {
      plot.setSize({ width: Math.max(260, Math.floor(host.clientWidth)), height: CHART_HEIGHT });
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      plot.destroy();
    };
  }, [xs, lines, band, threshold, locale]);

  return (
    <figure className="year-chart">
      <figcaption className="year-chart__title">
        {title} <span className="year-chart__unit">({unit})</span>
      </figcaption>
      <ul className="year-chart__legend">
        {lines
          .filter((_, i) => !band || i !== band[0])
          .map((l) => (
            <li key={l.label}>
              <span
                className="year-chart__swatch"
                style={{ borderTopColor: l.stroke, borderTopStyle: l.dash ? "dashed" : "solid" }}
              />
              {l.label}
            </li>
          ))}
        {threshold && (
          <li>
            <span className="year-chart__swatch" style={{ borderTopColor: color.textPrimary, borderTopStyle: "dashed" }} />
            {threshold.label} · {formatQuantity(threshold.value, unit, { digits, locale })}
          </li>
        )}
      </ul>
      <div className="year-chart__plot" ref={hostRef} aria-hidden="true" />
    </figure>
  );
}

function DegradationChart({
  title,
  seriesLabel,
  points,
  locale,
}: {
  title: string;
  seriesLabel: string;
  points: readonly YearDegradationPoint[];
  locale: Locale;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || points.length === 0) return;
    const xs = points.map((p) => p.year);
    const ys = points.map((p) => p.soh_pct);
    const opts: uPlot.Options = {
      width: Math.max(260, Math.floor(host.clientWidth)),
      height: 170,
      legend: { show: false },
      cursor: { show: false },
      select: { show: false, left: 0, top: 0, width: 0, height: 0 },
      padding: [8, 12, 0, 0],
      scales: { x: { time: false }, y: { range: [80, 102] } },
      axes: [
        {
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: 1 },
          ticks: { stroke: color.line, width: 1 },
          font: `11px ${fontFamily.data}`,
          values: (_u, vals) => vals.map((v) => formatNumber(v, { digits: 0, locale })),
        },
        {
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: 1 },
          ticks: { stroke: color.line, width: 1 },
          font: `11px ${fontFamily.data}`,
          size: 52,
          values: (_u, vals) => vals.map((v) => formatQuantity(v, "%", { digits: 0, locale })),
        },
      ],
      series: [{}, { stroke: color.textPrimary, width: 1.6, fill: yearAreaFill, points: { show: true, size: 4 } }],
    };
    const plot = new uPlot(opts, [xs, ys], host);
    const ro = new ResizeObserver(() => {
      plot.setSize({ width: Math.max(260, Math.floor(host.clientWidth)), height: 170 });
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      plot.destroy();
    };
  }, [points, locale]);

  return (
    <figure className="year-chart">
      <figcaption className="year-chart__title">
        {title} <span className="year-chart__unit">(%)</span>
      </figcaption>
      <ul className="year-chart__legend">
        <li>
          <span className="year-chart__swatch" style={{ borderTopColor: color.textPrimary, borderTopStyle: "solid" }} />
          {seriesLabel}
        </li>
      </ul>
      <div className="year-chart__plot" ref={hostRef} aria-hidden="true" />
    </figure>
  );
}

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

export type HistoryTab = "diario" | "anual" | "degradacion";

function explicitHistoryTab(search: string): HistoryTab | null {
  const param = new URLSearchParams(search).get("tab");
  if (param === "diario" || param === "anual" || param === "degradacion") return param;
  return null;
}

export function YearView() {
  const t = useMessages();
  const locale = useLocale();
  useDocumentLocale();
  const [path] = useLocation();
  const search = useSearch();
  const userPickedTabRef = useRef(false);
  const [activeTab, setActiveTab] = useState<HistoryTab>(() => explicitHistoryTab(search) ?? "anual");

  useEffect(() => {
    const explicit = explicitHistoryTab(search);
    if (explicit !== null) {
      userPickedTabRef.current = true;
      setActiveTab(explicit);
    } else if (path === "/un-ano" || path === "/en/un-ano") {
      setActiveTab("anual");
    }
  }, [search, path]);

  const selectTab = (tab: HistoryTab) => {
    userPickedTabRef.current = true;
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const nextUrl = `${window.location.pathname}?tab=${tab}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, "", nextUrl);
      }
    }
  };

  const registry = useSceneData((s) => s.registry);
  const sceneStatus = useSceneData((s) => s.status);
  const loadScene = useSceneData((s) => s.load);
  const [year, setYear] = useState<YearData | null>(null);
  const [ledger, setLedger] = useState<LedgerLoadResult>({ source: "empty", updatedUtc: null, rows: [] });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void loadScene();
    const ctrl = new AbortController();
    loadYear(ctrl.signal)
      .then(setYear)
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) {
          console.error(err);
          setFailed(true);
        }
      });
    void loadDailyLedger(ctrl.signal).then((res) => {
      if (!ctrl.signal.aborted) setLedger(res);
    });
    return () => {
      ctrl.abort();
    };
  }, [loadScene]);

  const mismatch = Boolean(year && registry && year.registryHash !== registry.registryHash);
  const error = failed || mismatch || sceneStatus === "error";
  const ready = !error && year !== null && registry !== null;

  const xs = useMemo(() => (year ? dayX(year.dates) : []), [year]);
  const charts = useMemo(() => {
    if (!year) return null;
    const d = year.days;
    return {
      energy: [
        { label: t.yearSeriesPv, values: d.pv_ac_available_mwh, stroke: color.controlRoomNormal },
        { label: t.yearSeriesShifted, values: d.bess_discharged_mwh, stroke: color.textPrimary },
      ],
      recharge: [{ label: t.yearSeriesRecharge, values: d.pv_recharge_possible_mwh, stroke: color.controlRoomNormal }],
      revenue: [
        { label: t.yearSeriesRevenue, values: d.revenue_eur, stroke: color.textPrimary },
        { label: t.yearSeriesPvOnly, values: d.pv_only_revenue_eur, stroke: color.controlRoomNormal, dash: [5, 4] },
      ],
      price: [
        { label: t.yearSeriesPriceMin, values: d.price_min_eur_per_mwh, stroke: color.line },
        { label: t.yearSeriesPriceMax, values: d.price_max_eur_per_mwh, stroke: color.line },
        { label: t.yearSeriesPriceMean, values: d.price_mean_eur_per_mwh, stroke: color.textPrimary },
      ],
    } satisfies Record<string, Line[]>;
  }, [year, t]);
  const priceBand = useMemo(() => [0, 1] as const, []);
  const rechargeThreshold = useMemo(
    () => (year ? { value: year.kpis.bess_usable_energy_mwh, label: t.yearSeriesUsable } : undefined),
    [year, t],
  );

  const months = useMemo(() => {
    if (!year) return [];
    const cols: YearColumn[] = ["pv_ac_available_mwh", "bess_discharged_mwh", "revenue_eur", "pv_only_revenue_eur"];
    const totals = cols.map((c) => monthlyTotals(year, c));
    return (totals[0] ?? []).map(([month], i) => ({
      month,
      values: totals.map((col) => col[i]?.[1] ?? 0),
    }));
  }, [year]);

  const ledgerTotals = useMemo(() => sumLedger(ledger.rows), [ledger.rows]);
  const ledgerSourceLabel =
    ledger.source === "supabase"
      ? t.ledgerSourceSupabase
      : ledger.source === "live-runs"
        ? t.ledgerSourceLiveRuns
        : t.ledgerSourceEmpty;

  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const k = year?.kpis;
  const plantHref = locale === "en" ? "/en/planta?paso=4" : "/planta?paso=4";
  const opHref = locale === "en" ? "/en/operacion" : "/operacion";
  const hiwHref = locale === "en" ? "/en/como-esta-hecho" : "/como-esta-hecho";

  return (
    <div className="hiw-page" data-year-status={ready ? "ready" : error ? "error" : "loading"}>
      <TopBar />
      {error && (
        <p className="run-error" role="alert">
          {t.yearLoadError}
        </p>
      )}
      {ready && k && charts && (
        <main className="hiw-main">
          <header className="hiw-hero hiw-hero--tabs">
            <h1 className="hiw-title">{t.yearQuestion}</h1>
            <p className="hiw-lead">
              {t.yearLead
                .replace("{start}", longDate(year.periodStart, locale))
                .replace("{end}", longDate(year.periodEnd, locale))}
            </p>
            <details className="year-how">
              <summary>{t.yearHowTitle}</summary>
              <p className="hiw-notice__text">{t.yearScopeNote}</p>
            </details>
            <nav className="history-tabs" role="tablist" aria-label={t.historyTabsLabel}>
              {(
                [
                  ["anual", t.historyTabAnnual],
                  ["degradacion", t.historyTabDegradation],
                  [
                    "diario",
                    ledger.rows.length > 0
                      ? t.historyTabDailyCount.replace("{count}", formatNumber(ledger.rows.length, { digits: 0, locale }))
                      : t.historyTabDaily,
                  ],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  className="history-tab"
                  data-history-tab={tabId}
                  aria-selected={activeTab === tabId}
                  onClick={() => {
                    selectTab(tabId);
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
          </header>

          {/* 1. Cumulative real-day ledger (ADR 0025) */}
          {activeTab === "diario" && (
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
                        {[...ledger.rows].reverse().slice(0, 30).map((r) => (
                          <tr key={r.date_local}>
                            <th scope="row" className="hiw-mono">
                              {r.date_local}
                            </th>
                            <td>{dayKindLabel(r.day_kind, t)}</td>
                            <td className="hiw-mono num-col">{q(r.pv_observed_mwh, "MWh", 1)}</td>
                            <td className="hiw-mono num-col">{q(r.price_mean_eur_per_mwh, "€/MWh", 1)}</td>
                            <td className="hiw-mono num-col">{formatNumber(r.bess_equivalent_cycles, { digits: 2, locale })}</td>
                            <td className="hiw-mono num-col">{q(r.revenue_rules_eur, "€", 0)}</td>
                            <td className="hiw-mono num-col">{r.revenue_mpc_eur === null ? "—" : q(r.revenue_mpc_eur, "€", 0)}</td>
                            <td className="hiw-mono num-col">{q(r.revenue_perfect_eur, "€", 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          )}

          {/* 2. Twelve months real year (ADR 0020) */}
          {activeTab === "anual" && (
            <>
              <section className="hiw-section year-hero" aria-labelledby="year-hero-figure">
                <p id="year-hero-figure" className="year-hero__figure">
                  {q(k.bess_added_revenue_eur, "€", 0)}
                </p>
                <p className="year-hero__label">{t.yearHeroLabel}</p>
                <p className="year-hero__sub">
                  {t.yearKpiAddedSub
                    .replace("{revenue}", q(k.revenue_eur, "€", 0))
                    .replace("{pvOnly}", q(k.pv_only_revenue_eur, "€", 0))}
                </p>
                <p className="year-hero__basis">{t.yearHeroBasis}</p>
              </section>

              <section className="hiw-section" aria-labelledby="year-monthly">
                <h2 id="year-monthly" className="hiw-h2">
                  {t.yearMonthlyTitle}
                </h2>
                <MonthlyBars
                  rows={months.map((m) => ({ month: m.month, withBess: m.values[2] ?? 0, without: m.values[3] ?? 0 }))}
                  locale={locale}
                  withLabel={t.yearSeriesRevenue}
                  withoutLabel={t.yearSeriesPvOnly}
                  ariaTemplate={t.yearMonthlyAria}
                />
              </section>

              <section className="hiw-section" aria-label={t.yearMoreTitle}>
                <dl className="year-kpis year-kpis--3">
                  <div className="year-kpi">
                    <dt>{t.yearKpiShifted}</dt>
                    <dd>
                      {q(k.bess_discharged_gwh * 1000, "MWh", 0)}
                      <span className="year-kpi__sub">
                        {t.yearKpiCycles.replace("{cycles}", formatNumber(k.bess_equivalent_cycles, { digits: 0, locale }))}
                      </span>
                    </dd>
                  </div>
                  <div className="year-kpi">
                    <dt>{t.yearKpiCurtailed}</dt>
                    <dd>
                      {q(k.pv_curtailed_mwh, "MWh", 0)}
                      <span className="year-kpi__sub">
                        {t.yearKpiCurtailedSub.replace("{pvOnly}", q(k.pv_only_curtailed_mwh, "MWh", 0))}
                      </span>
                    </dd>
                  </div>
                  <div className="year-kpi">
                    <dt>{t.yearKpiDegradation10y}</dt>
                    <dd>
                      {q(k.soh_year_10_pct, "%", 2)}
                      <span className="year-kpi__sub">
                        {t.yearKpiDegradation10ySub
                          .replace("{usable}", q(k.usable_energy_year_10_mwh, "MWh", 1))
                          .replace("{efc}", formatNumber(k.cumulative_efc_year_10, { digits: 0, locale }))}
                      </span>
                    </dd>
                  </div>
                </dl>
                <details className="year-more">
                  <summary>{t.yearMoreTitle}</summary>
                  <div className="hiw-table-wrap">
                    <table className="hiw-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.yearMoreFigure}</th>
                          <th scope="col" className="num-col">
                            {t.yearMoreValue}
                          </th>
                          <th scope="col">{t.yearMoreDetail}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          [t.yearKpiPv, q(k.pv_ac_available_gwh * 1000, "MWh", 0), ""],
                          [t.yearKpiExport, q(k.poi_export_gwh * 1000, "MWh", 0), ""],
                          [
                            t.yearKpiRules,
                            q(k.ems_rules_revenue_eur, "€", 0),
                            t.yearKpiRulesSub
                              .replace("{rulesAdded}", q(k.ems_rules_added_revenue_eur, "€", 0))
                              .replace("{cycleCost}", q(k.cycle_cost_eur, "€", 0)),
                          ],
                          [
                            t.yearKpiAuxThermal,
                            q(k.bess_aux_gwh * 1000, "MWh", 0),
                            t.yearKpiAuxSub
                              .replace("{temp}", q(k.bess_temp_cell_max_c, "°C", 1))
                              .replace("{carryover}", formatNumber(k.days_with_overnight_carryover, { digits: 0, locale })),
                          ],
                          [
                            t.yearKpiNoRecharge,
                            formatNumber(k.days_pv_cannot_recharge, { digits: 0, locale }),
                            t.yearKpiDaysOf.replace("{days}", formatNumber(k.days, { digits: 0, locale })),
                          ],
                          [
                            t.yearKpiNegative,
                            formatNumber(k.days_with_negative_prices, { digits: 0, locale }),
                            t.yearKpiDaysOf.replace("{days}", formatNumber(k.days, { digits: 0, locale })),
                          ],
                        ].map(([label, value, detail]) => (
                          <tr key={label}>
                            <th scope="row">{label}</th>
                            <td className="hiw-mono num-col">{value}</td>
                            <td>{detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>

          <section className="hiw-section" aria-labelledby="year-days">
            <h2 id="year-days" className="hiw-h2">
              {t.yearDaysTitle}
            </h2>
            <YearChart title={t.yearChartEnergy} unit="MWh" digits={0} xs={xs} lines={charts.energy} locale={locale} />
            <p className="hiw-p">
              {t.yearRechargeNote
                .replace("{usable}", q(k.bess_usable_energy_mwh, "MWh", 0))
                .replace("{n}", formatNumber(k.days_pv_cannot_recharge, { digits: 0, locale }))}
            </p>
            <YearChart
              title={t.yearChartRecharge}
              unit="MWh"
              digits={0}
              xs={xs}
              lines={charts.recharge}
              {...(rechargeThreshold ? { threshold: rechargeThreshold } : {})}
              locale={locale}
            />
            <YearChart title={t.yearChartRevenue} unit="€" digits={0} xs={xs} lines={charts.revenue} locale={locale} />
            <YearChart
              title={t.yearChartPrice}
              unit="€/MWh"
              digits={0}
              xs={xs}
              lines={charts.price}
              band={priceBand}
              locale={locale}
            />
          </section>

          <section className="hiw-section" aria-labelledby="year-months">
            <div className="year-section-head">
              <h2 id="year-months" className="hiw-h2">
                {t.yearMonthsTable}
              </h2>
              <div className="year-actions">
                <button
                  type="button"
                  className="year-btn"
                  onClick={() => {
                    const csv = yearMonthsToCsv(
                      months.map((m) => ({
                        month: m.month,
                        pvMwh: m.values[0] ?? 0,
                        shiftedMwh: m.values[1] ?? 0,
                        revenueEur: m.values[2] ?? 0,
                        pvOnlyRevenueEur: m.values[3] ?? 0,
                      })),
                    );
                    downloadTextFile("vega-year-monthly.csv", csv, "text/csv;charset=utf-8");
                  }}
                >
                  {t.yearDownloadMonthlyCsv}
                </button>
              </div>
            </div>
            <div className="hiw-table-wrap hiw-table-wrap--scroll">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.yearColMonth}</th>
                    <th scope="col" className="num-col">
                      {t.yearColPv}
                    </th>
                    <th scope="col" className="num-col">
                      {t.yearColShifted}
                    </th>
                    <th scope="col" className="num-col">
                      {t.yearColRevenue}
                    </th>
                    <th scope="col" className="num-col">
                      {t.yearColPvOnly}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month}>
                      <th scope="row">{monthLabel(m.month, locale)}</th>
                      <td className="hiw-mono num-col">{q(m.values[0] ?? 0, "MWh", 0)}</td>
                      <td className="hiw-mono num-col">{q(m.values[1] ?? 0, "MWh", 0)}</td>
                      <td className="hiw-mono num-col">{q(m.values[2] ?? 0, "€", 0)}</td>
                      <td className="hiw-mono num-col">{q(m.values[3] ?? 0, "€", 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
            </>
          )}

          {/* 3. 10-year LFP degradation projection (ADR 0023) */}
          {activeTab === "degradacion" && year.degradation10y.length > 0 && (
            <section className="hiw-section" aria-labelledby="deg-10y">
              <h2 id="deg-10y" className="hiw-h2">
                {t.degTitle}
              </h2>
              <p className="hiw-p">
                {t.degLead}{" "}
                <a className="hiw-link" href={ADR_DEG_HREF} rel="noreferrer" target="_blank">
                  ADR 0023
                </a>
              </p>
              <dl className="year-kpis year-kpis--3">
                <div className="year-kpi">
                  <dt>{t.degKpiSoh10}</dt>
                  <dd>
                    {q(k.soh_year_10_pct, "%", 2)}
                    <span className="year-kpi__sub">
                      {q(k.usable_energy_year_10_mwh, "MWh", 1)} · {formatNumber(k.cumulative_efc_year_10, { digits: 0, locale })} EFC
                    </span>
                  </dd>
                </div>
                <div className="year-kpi">
                  <dt>{t.degKpiCal10}</dt>
                  <dd>{q(year.degradation10y[year.degradation10y.length - 1]?.calendar_loss_pct ?? 0, "%", 2)}</dd>
                </div>
                <div className="year-kpi">
                  <dt>{t.degKpiCyc10}</dt>
                  <dd>{q(year.degradation10y[year.degradation10y.length - 1]?.cycling_loss_pct ?? 0, "%", 2)}</dd>
                </div>
              </dl>
              <DegradationChart
                title={t.degChartTitle}
                seriesLabel={t.degSeriesSoh}
                points={year.degradation10y}
                locale={locale}
              />
              <div className="hiw-table-wrap hiw-table-wrap--scroll">
                <table className="hiw-table deg-table">
                  <thead>
                    <tr>
                      <th scope="col">{t.degColYear}</th>
                      <th scope="col" className="num-col">
                        {t.degColSoh}
                      </th>
                      <th scope="col" className="num-col">
                        {t.degColCal}
                      </th>
                      <th scope="col" className="num-col">
                        {t.degColCyc}
                      </th>
                      <th scope="col" className="num-col">
                        {t.degColUsable}
                      </th>
                      <th scope="col" className="num-col">
                        {t.degColEfc}
                      </th>
                      <th scope="col" className="num-col">
                        {t.degColAddedRev}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {year.degradation10y.map((pt) => (
                      <tr key={pt.year}>
                        <th scope="row" className="hiw-mono">
                          {formatNumber(pt.year, { digits: 0, locale })}
                        </th>
                        <td className="hiw-mono num-col">{q(pt.soh_pct, "%", 2)}</td>
                        <td className="hiw-mono num-col">{q(pt.calendar_loss_pct, "%", 2)}</td>
                        <td className="hiw-mono num-col">{q(pt.cycling_loss_pct, "%", 2)}</td>
                        <td className="hiw-mono num-col">{q(pt.usable_energy_mwh, "MWh", 1)}</td>
                        <td className="hiw-mono num-col">{formatNumber(pt.cumulative_efc, { digits: 1, locale })}</td>
                        <td className="hiw-mono num-col">{q(pt.projected_added_revenue_eur, "€", 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="hiw-section" aria-labelledby="year-sources">
            <h2 id="year-sources" className="hiw-h2">
              {t.yearSourcesTitle}
            </h2>
            <p className="hiw-p">{t.yearSourcesText}</p>
            <p className="hiw-p">
              {t.yearProvenance
                .replace("{engine}", year.engineVersion)
                .replace("{hash}", year.registryHash.slice(0, 12))
                .replace("{n}", formatNumber(year.illustrative.length, { digits: 0, locale }))}{" "}
              <a className="hiw-link" href={ADR_YEAR_HREF} rel="noreferrer" target="_blank">
                ADR 0020
              </a>
              {" · "}
              <a className="hiw-link" href={ADR_DEG_HREF} rel="noreferrer" target="_blank">
                ADR 0023
              </a>
              {" · "}
              <a className="hiw-link" href={ADR_LEDGER_HREF} rel="noreferrer" target="_blank">
                ADR 0025
              </a>
            </p>
            <p className="hiw-p">
              <Link className="hiw-link" href={plantHref}>
                {t.yearBackToDay}
              </Link>{" "}
              ·{" "}
              <Link className="hiw-link" href={opHref}>
                {t.navControlRoom}
              </Link>{" "}
              ·{" "}
              <Link className="hiw-link" href={hiwHref}>
                {t.navHowItWorks}
              </Link>
            </p>
          </section>
        </main>
      )}
    </div>
  );
}
