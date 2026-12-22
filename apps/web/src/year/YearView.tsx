/**
 * Cumulative daily operating ledger, 12 real months at energy level (ADR 0020) and 10-year LFP
 * degradation projection (ADR 0023) at `/historico` (`/un-ano`, `/en/historico`, `/en/un-ano`).
 */
import { formatNumber } from "@vega/units";
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { loadCapture, type CaptureData } from "../data/capture";
import { loadDailyLedger, type LedgerLoadResult } from "../data/ledger";
import { useSceneData } from "../data/sceneData";
import { loadSensitivity, type SensitivityData } from "../data/sensitivity";
import { useYearStore } from "../data/yearStore";
import { StatusNotice } from "../errors/StatusNotice";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";
import { TopBar } from "../TopBar";
import { AnnualPanel } from "./AnnualPanel";
import { DegradationPanel } from "./DegradationPanel";
import { longDate } from "./format";
import { LedgerPanel } from "./LedgerPanel";
import { YearSources } from "./YearSources";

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
      if (typeof window !== "undefined") {
        const expected = `?tab=${explicit}`;
        if (window.location.search !== expected) {
          window.history.replaceState(null, "", `${window.location.pathname}${expected}${window.location.hash}`);
        }
      }
      return;
    }
    if (typeof window !== "undefined" && window.location.search !== "") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }
    if (path === "/un-ano" || path === "/en/un-ano") {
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
  const sceneStatus = useSceneData((s) => s.registryStatus);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);
  const year = useYearStore((s) => s.year);
  const yearStatus = useYearStore((s) => s.status);
  const loadYearStore = useYearStore((s) => s.load);
  const [ledger, setLedger] = useState<LedgerLoadResult>({ source: "empty", updatedUtc: null, rows: [] });
  const [sizing, setSizing] = useState<SensitivityData | null>(null);
  const [sizingFailed, setSizingFailed] = useState(false);
  const [capture, setCapture] = useState<CaptureData | null>(null);
  const [captureFailed, setCaptureFailed] = useState(false);

  useEffect(() => {
    void loadRegistryOnly();
    void loadYearStore();
    const ctrl = new AbortController();
    // Optional section: without its artifact the rest of the year still shows.
    loadSensitivity(ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) {
          setSizing(d);
          setSizingFailed(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setSizingFailed(true);
      });
    // The captured-price section is optional: if its artifact is missing the rest of the year still shows.
    loadCapture(ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) {
          setCapture(d);
          setCaptureFailed(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setCaptureFailed(true);
      });
    void loadDailyLedger(ctrl.signal).then((res) => {
      if (!ctrl.signal.aborted) setLedger(res);
    });
    return () => {
      ctrl.abort();
    };
  }, [loadRegistryOnly, loadYearStore]);

  const mismatch = Boolean(year && registry && year.registryHash !== registry.registryHash);
  const error = yearStatus === "error" || mismatch || sceneStatus === "error";
  const ready = !error && year !== null && registry !== null;

  // Shown only when computed with the same registry and year as the page.
  const size = sizing && year && sizing.registryHash === year.registryHash && sizing.periodStart === year.periodStart ? sizing : null;
  // Shown only when it comes from the same registry and period as the year it explains.
  const cap =
    capture && year && capture.registryHash === year.registryHash && capture.periodStart === year.periodStart
      ? capture
      : null;

  return (
    <div className="hiw-page" data-year-status={ready ? "ready" : error ? "error" : "loading"}>
      <TopBar />
      {error && (
        <StatusNotice
          inline
          message={mismatch ? t.registryMismatchError : t.yearLoadError}
          onRetry={() => {
            if (mismatch) window.location.reload();
            else {
              void loadRegistryOnly();
              void loadYearStore();
            }
          }}
        />
      )}
      {!ready && !error && (
        <main className="hiw-main" aria-label={t.navHistory}>
          <p className="view-loading" role="status">
            {t.viewLoadingYear}
          </p>
        </main>
      )}
      {ready && (
        <main className="hiw-main" aria-label={t.navHistory}>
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

          {activeTab === "diario" && <LedgerPanel ledger={ledger} />}
          {activeTab === "anual" && (
            <AnnualPanel year={year} cap={cap} captureFailed={captureFailed} size={size} sizingFailed={sizingFailed} />
          )}
          {activeTab === "degradacion" && <DegradationPanel year={year} size={size} />}
          <YearSources year={year} />
        </main>
      )}
    </div>
  );
}
