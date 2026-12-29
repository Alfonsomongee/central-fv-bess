/**
 * The plant over time at `/historico` (`/un-ano`, `/en/historico`, `/en/un-ano`): 12 real months at energy
 * level (ADR 0020), 10-year LFP degradation (ADR 0023) and the ledger of the real days (ADR 0025). Each tab
 * loads and fails by itself.
 */
import { formatNumber } from "@vega/units";
import { useEffect, useRef, type ReactNode } from "react";
import { useSearch } from "wouter";
import { loadCapture } from "../data/capture";
import { loadDailyLedger } from "../data/ledger";
import { useSceneData } from "../data/sceneData";
import { loadSensitivity } from "../data/sensitivity";
import { useRemote } from "../data/useRemote";
import type { YearData } from "../data/year";
import { loadYearRaster } from "../data/yearRaster";
import { useYearStore } from "../data/yearStore";
import { StatusNotice } from "../errors/StatusNotice";
import { useDocumentLocale, useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { TopBar } from "../TopBar";
import { AnnualPanel } from "./AnnualPanel";
import { DegradationPanel } from "./DegradationPanel";
import { HISTORY_TABS, HistoryTabPanel, HistoryTabs, type HistoryTab } from "./HistoryTabs";
import { LedgerPanel } from "./LedgerPanel";
import { YearLandscape } from "./YearLandscape";
import { YearSources } from "./YearSources";

function tabInSearch(search: string): HistoryTab | undefined {
  const asked = new URLSearchParams(search).get("tab");
  return HISTORY_TABS.find((tab) => tab === asked);
}

/** Leaves `?tab=` as the only parameter of the address, or none when no tab was asked for. */
function writeTab(tab: HistoryTab | undefined): void {
  const query = tab ? `?tab=${tab}` : "";
  if (window.location.search === query) return;
  window.history.replaceState(null, "", `${window.location.pathname}${query}${window.location.hash}`);
}

export function YearView() {
  const t = usePageMessages();
  const locale = useLocale();
  useDocumentLocale();
  const askedTab = tabInSearch(useSearch());
  const activeTab = askedTab ?? "anual";
  useEffect(() => {
    writeTab(askedTab);
  }, [askedTab]);

  const registry = useSceneData((s) => s.registry);
  const registryStatus = useSceneData((s) => s.registryStatus);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);
  const layout = useSceneData((s) => s.layout);
  const sceneStatus = useSceneData((s) => s.status);
  const loadScene = useSceneData((s) => s.load);
  const year = useYearStore((s) => s.year);
  const yearStatus = useYearStore((s) => s.status);
  const loadYear = useYearStore((s) => s.load);
  const ledger = useRemote(loadDailyLedger);
  const sizing = useRemote(loadSensitivity);
  const capture = useRemote(loadCapture);
  const quarters = useRemote(loadYearRaster);
  useEffect(() => {
    void loadScene();
    void loadYear();
  }, [loadScene, loadYear]);
  // A link to one of the tabs goes to it, past the year.
  const tabs = useRef<HTMLElement>(null);
  const arrivedAt = useRef(askedTab);
  useEffect(() => {
    if (arrivedAt.current) tabs.current?.scrollIntoView();
  }, []);

  const mismatch = year !== null && registry !== null && year.registryHash !== registry.registryHash;
  const failed = yearStatus === "error" || registryStatus === "error" || mismatch;
  const ready = !failed && year !== null && registry !== null;

  // The optional studies are shown only when they come from the registry and the period of the year they explain.
  const matching = <T extends { readonly registryHash: string; readonly periodStart: string }>(study: T): T | null =>
    study.registryHash === year?.registryHash && study.periodStart === year.periodStart ? study : null;
  const size = sizing.status === "ready" ? matching(sizing.data) : null;
  const cap = capture.status === "ready" ? matching(capture.data) : null;
  const raster = quarters.status === "ready" && year !== null ? matching(quarters.data) : null;
  const rasterFailed = quarters.status === "error" || (quarters.status === "ready" && year !== null && raster === null);

  const withYear = (panel: (year: YearData) => ReactNode) => () => {
    if (failed) {
      return (
        <StatusNotice
          inline
          message={mismatch ? t.registryMismatchError : t.yearLoadError}
          onRetry={() => {
            if (mismatch) window.location.reload();
            else {
              void loadRegistryOnly();
              void loadYear();
            }
          }}
        />
      );
    }
    if (!ready) {
      return (
        <p className="view-loading" role="status">
          {t.viewLoadingYear}
        </p>
      );
    }
    return (
      <>
        {panel(year)}
        <YearSources year={year} />
      </>
    );
  };

  return (
    <div className="hiw-page" data-year-status={ready ? "ready" : failed ? "error" : "loading"}>
      <TopBar />
      <main aria-label={t.navHistory}>
        <YearLandscape year={ready ? year : null} raster={failed ? null : raster} layout={layout} registry={registry} rasterFailed={rasterFailed || failed} layoutFailed={sceneStatus === "error" && !layout} />
        <div className="hiw-main hiw-main--year">
        <header className="hiw-hero hiw-hero--tabs" ref={tabs}>
          <p className="hiw-lead">{t.yearLead}</p>
          <details className="year-how">
            <summary>{t.yearHowTitle}</summary>
            <p className="hiw-notice__text">{t.yearScopeNote}</p>
          </details>
          <HistoryTabs
            active={activeTab}
            labels={{
              anual: t.historyTabAnnual,
              degradacion: t.historyTabDegradation,
              diario:
                ledger.status === "ready" && ledger.data.rows.length > 0
                  ? t.historyTabDailyCount.replace("{count}", formatNumber(ledger.data.rows.length, { digits: 0, locale }))
                  : t.historyTabDaily,
            }}
            onSelect={writeTab}
          />
        </header>
        <HistoryTabPanel tab="anual" active={activeTab}>
          {withYear((data) => (
            <AnnualPanel
              year={data}
              raster={raster}
              cap={cap}
              onRetryCapture={capture.status === "error" ? capture.retry : undefined}
              size={size}
              onRetrySizing={sizing.status === "error" ? sizing.retry : undefined}
            />
          ))}
        </HistoryTabPanel>
        <HistoryTabPanel tab="degradacion" active={activeTab}>
          {withYear((data) => (
            <DegradationPanel year={data} size={size} />
          ))}
        </HistoryTabPanel>
        <HistoryTabPanel tab="diario" active={activeTab}>
          {() => <LedgerPanel ledger={ledger} registry={registry} onRetry={ledger.retry} />}
        </HistoryTabPanel>
        </div>
      </main>
    </div>
  );
}
