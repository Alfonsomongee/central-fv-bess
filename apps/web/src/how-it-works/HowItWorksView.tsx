/**
 * Methodology, validation, sources, limits and searchable parameter registry
 * (`/como-esta-hecho` and `/en/como-esta-hecho`, PRODUCT §4, §8 & §12).
 *
 * Single reading column, semantic tables (DESIGN §8), zero hardcoded physical figures:
 * every value is read from `registry.json` or the published run manifest.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useBoeProjects } from "../data/boeProjects";
import { loadEventManifest, PUBLISHED_EVENT_ID, useEventStore, type EventManifest } from "../data/event";
import { loadRunManifest, PUBLISHED_RUN_DATE } from "../data/run";
import type { RunManifest } from "../data/runManifest";
import { useSceneData } from "../data/sceneData";
import { useSources } from "../data/sources";
import { useRunStore } from "../data/store";
import { StatusNotice } from "../errors/StatusNotice";
import { useDocumentLocale, useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { TopBar } from "../TopBar";
import { WaitingHead } from "../WaitingPage";
import { BibliographySection } from "./BibliographySection";
import { DaySection } from "./DaySection";
import { DesignSection } from "./DesignSection";
import { HeroHeader } from "./HeroHeader";
import { buildRegistryRows, countRegistry, sanitizeRegistryQuery } from "./howItWorks";
import { GridServicesSection } from "./GridServicesSection";
import { IllustrativeSection, RegistrySection } from "./RegistrySections";
import { SourcesSection } from "./SourcesSection";
import { ValidationSection } from "./ValidationSection";

export function HowItWorksView() {
  const t = usePageMessages();
  const locale = useLocale();
  const [path] = useLocation();
  useDocumentLocale();

  const [runManifest, setRunManifest] = useState<RunManifest | null>(() => {
    const existing = useRunStore.getState().run;
    return existing?.manifest.date === PUBLISHED_RUN_DATE ? existing.manifest : null;
  });
  const [runStatus, setRunStatus] = useState<"idle" | "loading" | "ready" | "error">(() =>
    useRunStore.getState().run?.manifest.date === PUBLISHED_RUN_DATE ? "ready" : "idle",
  );

  const sceneStatus = useSceneData((s) => s.registryStatus);
  const registry = useSceneData((s) => s.registry);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);

  const [eventManifest, setEventManifest] = useState<EventManifest | null>(() => {
    const existing = useEventStore.getState().event;
    return existing?.manifest.event_id === PUBLISHED_EVENT_ID ? existing.manifest : null;
  });
  const [eventStatus, setEventStatus] = useState<"idle" | "loading" | "ready" | "error">(() =>
    useEventStore.getState().event?.manifest.event_id === PUBLISHED_EVENT_ID ? "ready" : "idle",
  );

  const fetchRunManifest = useCallback((signal?: AbortSignal) => {
    setRunStatus("loading");
    void loadRunManifest(PUBLISHED_RUN_DATE, undefined, signal).then(
      (mf) => {
        if (signal?.aborted) return;
        setRunManifest(mf);
        setRunStatus("ready");
      },
      () => {
        if (!signal?.aborted) setRunStatus("error");
      },
    );
  }, []);

  const fetchEventManifest = useCallback((signal?: AbortSignal) => {
    setEventStatus("loading");
    void loadEventManifest(PUBLISHED_EVENT_ID, signal).then(
      (mf) => {
        if (signal?.aborted) return;
        setEventManifest(mf);
        setEventStatus("ready");
      },
      () => {
        if (!signal?.aborted) setEventStatus("error");
      },
    );
  }, []);

  useEffect(() => {
    if (window.location.search === "") return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("q");
    const sanitized = sanitizeRegistryQuery(raw);
    const expectedSearch = sanitized !== "" ? `?q=${encodeURIComponent(sanitized)}` : "";
    if (window.location.search !== expectedSearch) {
      window.history.replaceState(null, "", `${window.location.pathname}${expectedSearch}${window.location.hash}`);
    }
  }, []);
  const bibliography = useSources((s) => s.bibliography);
  const loadSources = useSources((s) => s.load);
  const loadBoeProjects = useBoeProjects((s) => s.load);

  useEffect(() => {
    const ctrl = new AbortController();
    // What the tour has already read is not asked for again.
    if (useRunStore.getState().run?.manifest.date !== PUBLISHED_RUN_DATE) fetchRunManifest(ctrl.signal);
    if (useEventStore.getState().event?.manifest.event_id !== PUBLISHED_EVENT_ID) fetchEventManifest(ctrl.signal);
    void loadRegistryOnly();
    void loadSources();
    void loadBoeProjects();
    return () => {
      ctrl.abort();
    };
  }, [fetchRunManifest, fetchEventManifest, loadRegistryOnly, loadSources, loadBoeProjects]);

  const hashMismatch = Boolean(
    registry &&
      ((runManifest && runManifest.registry_hash !== registry.registryHash) ||
        (eventManifest && eventManifest.registry_hash !== registry.registryHash)),
  );
  const failed = runStatus === "error" || sceneStatus === "error" || eventStatus === "error" || hashMismatch;
  const ready = !hashMismatch && runManifest && registry;

  // Deep links from the chapters (`#hiw-day`, `#hiw-validation`): scroll once the content exists.
  useEffect(() => {
    if (!ready) return;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [ready]);

  // The bibliography loads after the page: scroll again to its anchors once it is in.
  useEffect(() => {
    if (!ready || !bibliography) return;
    const id = window.location.hash.slice(1);
    if (id.startsWith("ref-") || id === "hiw-bibliography") document.getElementById(id)?.scrollIntoView();
  }, [ready, bibliography]);

  const words = useMemo(() => ({ yes: t.yes, no: t.no }), [t.yes, t.no]);
  const rows = useMemo(
    () => (ready ? buildRegistryRows(registry, runManifest, locale, words, eventManifest ?? null) : []),
    [ready, registry, runManifest, eventManifest, locale, words],
  );
  const counts = useMemo(() => countRegistry(rows), [rows]);

  return (
    <div className="hiw-page" data-hiw-status={ready ? "ready" : failed ? "error" : "loading"}>
      <TopBar />
      {failed && (
        <StatusNotice
          inline
          message={hashMismatch ? t.registryMismatchError : t.runLoadError}
          onRetry={() => {
            if (hashMismatch) window.location.reload();
            else {
              if (runStatus === "error") fetchRunManifest();
              if (sceneStatus === "error") void loadRegistryOnly();
              if (eventStatus === "error") fetchEventManifest();
            }
          }}
        />
      )}
      {!ready && !failed && (
        <main className="hiw-main" aria-label={t.hiwTitle}>
          <WaitingHead path={path} />
          <p className="view-loading" role="status">
            {t.viewLoadingHowItWorks}
          </p>
        </main>
      )}
      {ready && (
        <main className="hiw-main" aria-label={t.hiwTitle}>
          <HeroHeader runManifest={runManifest} eventManifest={eventManifest} counts={counts} />
          <DesignSection rows={rows} registry={registry} />
          <DaySection runManifest={runManifest} registry={registry} />
          <ValidationSection runManifest={runManifest} registry={registry} />
          <GridServicesSection registryHash={registry.registryHash} />
          <IllustrativeSection rows={rows} counts={counts} />
          <RegistrySection rows={rows} counts={counts} registry={registry} />
          <BibliographySection />
          <SourcesSection rows={rows} runManifest={runManifest} />
        </main>
      )}
    </div>
  );
}
