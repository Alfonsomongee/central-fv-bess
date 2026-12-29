/**
 * `/operacion` (PRODUCT §7): the plant now, or on the day chosen in the selector, on the same run store and
 * clock as `/planta`. This file decides which day it is and what to say when it cannot be shown; `DayScreen`
 * and `DaySections` draw it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { DataCredits } from "../DataCredits";
import { loadArchiveIndex } from "../data/archive";
import { nowPosition, observedUntil, formatLocalTime, publicationTime, usableRealDay, type DaySource, type RealDayKind } from "../data/live";
import { formatDay } from "../data/localDate";
import { PUBLISHED_RUN_DATE, RunIntegrityError, type RunData, type RunSource } from "../data/run";
import { useSceneData } from "../data/sceneData";
import { loadDayAir, type PublishedAir } from "../data/dayAir";
import { useRunStore } from "../data/store";
import { RunFormatError } from "../data/runManifest";
import { useTopologyStore } from "../data/topology";
import { StatusNotice } from "../errors/StatusNotice";
import { useDocumentLocale, useLocale } from "../i18n";
import { usePageMessages, type PageMessages } from "../i18n/pages";
import { TopBar } from "../TopBar";
import { WaitingHead } from "../WaitingPage";
import { DayScreen, publicationAge } from "./DayScreen";
import { DaySections } from "./DaySections";
import { DayTabs } from "./DayTabs";
import { dayOf, resolveDay, type DayContext, type DayFallback, type DayNotice, type ShownDay } from "./shownDay";
import { useControlRoomUrl, useDayChoice } from "./useControlRoomUrl";
import { useFollowNow } from "./useFollowNow";
import { useLiveIndex } from "./useLiveIndex";

const NOTE: Readonly<Record<ShownDay, keyof PageMessages>> = {
  archived: "crDayNoteArchived",
  observed: "crDayNoteObserved",
  today: "crDayNoteToday",
  scheduled: "crDayNoteScheduled",
  extreme: "crDayNoteExtreme",
};

const NOTICE: Readonly<Record<DayNotice, keyof PageMessages>> = {
  invalid_date: "crArchiveInvalid",
  future_date: "crArchiveFuture",
  not_archived: "crArchiveMissing",
  no_manifest: "crArchiveNoManifest",
  archive_unreachable: "crArchiveUnreachable",
};

const FALLBACK: Readonly<Record<DayFallback, keyof PageMessages>> = {
  live_unreachable: "crDayLiveError",
  day_unavailable: "crDayFallback",
};

/** Files that do not fit together need the new version of the site, and not only another try. */
function reload(): void {
  window.location.reload();
}

/** The day to show, reading the archive only when a day that has no tab is asked for (ADR 0044). */
function useDayView({ choice, live, today, registryHash, topologyHash }: Omit<DayContext, "archive">) {
  const [archive, setArchive] = useState<DayContext["archive"]>({ status: "idle", index: null });
  const view = useMemo(
    () => resolveDay({ choice, live, archive, today, registryHash, topologyHash }),
    [choice, live, archive, today, registryHash, topologyHash],
  );
  const needsArchive = view.state === "waiting" && view.needsArchive;
  useEffect(() => {
    if (!needsArchive) return;
    const request = new AbortController();
    loadArchiveIndex(request.signal).then(
      (index) => {
        if (!request.signal.aborted) setArchive({ status: "ready", index });
      },
      () => {
        if (!request.signal.aborted) setArchive({ status: "error", index: null });
      },
    );
    return () => {
      request.abort();
    };
  }, [needsArchive]);
  return { view, archiveStart: archive.index?.firstDate ?? null };
}

/** Whether a newer version of the day on screen has taken its place since it was opened. */
function useRefreshed(run: RunData | null, source: RunSource | null): boolean {
  const before = useRef<{ readonly run: RunData; readonly slot: string } | null>(null);
  const [refreshed, setRefreshed] = useState(false);
  useEffect(() => {
    if (!run || !source) return;
    const previous = before.current;
    before.current = { run, slot: source.slot };
    setRefreshed((already) => previous?.slot === source.slot && (already || previous.run !== run));
  }, [run, source]);
  return refreshed;
}

/** The air of the day on screen, `null` without it and `undefined` while it comes: the day is whole all the same. */
function useDayAir(source: RunSource | null): PublishedAir | null | undefined {
  const file = source?.context;
  const [air, setAir] = useState<{ readonly url: string; readonly air: PublishedAir | null } | null>(null);
  useEffect(() => {
    if (!file) return undefined;
    let gone = false;
    loadDayAir(file).then(
      (loaded) => {
        if (!gone) setAir({ url: file.url, air: loaded });
      },
      () => {
        if (!gone) setAir({ url: file.url, air: null });
      },
    );
    return () => {
      gone = true;
    };
  }, [file]);
  if (!file) return null;
  return air?.url === file.url ? air.air : undefined;
}

const TITLE: Readonly<Partial<Record<ShownDay, keyof PageMessages>>> = {
  observed: "nowTitleObserved",
  today: "nowTitleToday",
  scheduled: "nowTitleScheduled",
};

export function ControlRoomView() {
  const t = usePageMessages();
  const locale = useLocale();
  const [path] = useLocation();
  useDocumentLocale();

  const runStatus = useRunStore((s) => s.status);
  const runError = useRunStore((s) => s.error);
  const run = useRunStore((s) => s.run);
  const shown = useRunStore((s) => s.shown);
  const loadRun = useRunStore((s) => s.load);
  const registryStatus = useSceneData((s) => s.registryStatus);
  const registry = useSceneData((s) => s.registry);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);
  const loadScene = useSceneData((s) => s.load);
  const topologyStatus = useTopologyStore((s) => s.status);
  const topology = useTopologyStore((s) => s.topology);
  const loadTopology = useTopologyStore((s) => s.load);
  const registryHash = registry?.registryHash ?? null;
  const topologyHash = topology?.topologyHash ?? null;

  const [choice, choose] = useDayChoice();
  const { live, now, today } = useLiveIndex();
  const { view, archiveStart } = useDayView({ choice, live, today, registryHash, topologyHash });

  useEffect(() => {
    // The figures first; the layout and the equipment are for the scene, and the page stands without them.
    void loadRegistryOnly().then(loadScene);
    void loadTopology();
  }, [loadRegistryOnly, loadScene, loadTopology]);
  useEffect(() => {
    if (view.state === "run") void loadRun(view.source);
  }, [view, loadRun]);

  const arrived = view.state === "run" && runStatus === "ready" && shown?.slot === view.source.slot;
  // On a change of day the previous one stays, marked as busy, until the new one arrives.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (arrived) setOpened(true);
  }, [arrived]);
  const loaded = (arrived || opened) && run && shown && registry && topology ? { run, shown, registry, topology } : null;
  const dayShown = loaded ? dayOf(loaded.shown) : null;

  const shownByDefault = view.state === "run" && view.day !== "archived" && view.fallback === null ? view.day : null;
  const { nowStep, following, follow } = useFollowNow(arrived && dayShown === "today" ? run : null, now);
  useControlRoomUrl(arrived ? run : null, choice ?? (shownByDefault === "extreme" ? null : shownByDefault), following);
  const air = useDayAir(loaded?.shown ?? null);
  const refreshed = useRefreshed(arrived ? run : null, arrived ? shown : null);

  const mismatch =
    loaded !== null &&
    (loaded.run.manifest.registry_hash !== loaded.registry.registryHash ||
      loaded.run.manifest.topology_hash !== loaded.topology.topologyHash ||
      loaded.run.manifest.registry_hash !== loaded.topology.registryHash);
  const retry = () => {
    void loadRegistryOnly().then(loadScene);
    void loadTopology();
    if (view.state === "run") void loadRun(view.source);
  };
  const siteFailed =
    registryStatus === "error" || topologyStatus === "error" || (mismatch && dayShown !== "archived");
  if (siteFailed) {
    return (
      <div className="cr-page" data-cr-status="error">
        <TopBar />
        <StatusNotice inline message={mismatch ? t.registryMismatchError : t.runLoadError} onRetry={mismatch ? reload : retry} />
      </div>
    );
  }

  const dateText = choice === null ? "" : formatDay(choice, locale);
  const archivedProblem =
    view.state === "notice"
      ? view.notice
      : arrived && mismatch
        ? "other_registry"
        : null;
  const problem = (() => {
    if (view.state === "run" && runStatus === "error") {
      return (
        <StatusNotice
          inline
          message={runError instanceof RunIntegrityError ? t.runMixedError : t.runLoadError}
          onRetry={runError instanceof RunIntegrityError || runError instanceof RunFormatError ? reload : retry}
        />
      );
    }
    if (archivedProblem === null) return null;
    const message = archivedProblem === "other_registry" ? t.crArchiveOtherRegistry : t[NOTICE[archivedProblem]];
    const start =
      archivedProblem === "not_archived" && archiveStart !== null
        ? ` ${t.crArchiveStart.replace("{date}", formatDay(archiveStart, locale))}`
        : "";
    return (
      <StatusNotice
        inline
        showHome={false}
        message={message.replace("{date}", archivedProblem === "invalid_date" ? (choice ?? "") : dateText) + start}
        retryLabel={t.crArchiveSeeToday}
        onRetry={() => {
          choose(null);
        }}
      />
    );
  })();

  if (!loaded && problem === null) {
    return (
      <div className="cr-page" data-cr-status="loading">
        <TopBar />
        <main aria-label={t.nowTitleToday}>
          <WaitingHead path={path} />
          <p className="view-loading" role="status">
            {t.viewLoadingControlRoom}
          </p>
        </main>
      </div>
    );
  }

  const dateOf = (kind: RealDayKind) => usableRealDay(live.index, kind, registryHash, topologyHash)?.date ?? null;
  const dates: Readonly<Record<DaySource, string | null>> = {
    observed: dateOf("observed"),
    today: dateOf("today"),
    scheduled: dateOf("scheduled"),
    extreme: PUBLISHED_RUN_DATE,
  };
  const pressed = view.state === "run" ? view.day : null;
  const fallback = view.state === "run" && view.fallback !== null ? t[FALLBACK[view.fallback]] : null;
  const timeZone = loaded?.run.manifest.timezone_display ?? null;
  const stale =
    loaded && dayShown === "today" && nowPosition(loaded.run, now) === null
      ? t.crTodayStaleNote.replace("{date}", formatDay(loaded.run.manifest.date, locale))
      : null;
  const published = (() => {
    const at = loaded?.shown.publishedUtc;
    const time = at !== undefined && timeZone !== null ? publicationTime(at, now, timeZone, locale) : null;
    if (at === undefined || time === null) return null;
    const text = time.day === null ? t.crLivePublishedAt : t.crLivePublishedOn.replace("{date}", time.day);
    return text.replace("{published}", time.time).replace("{age}", publicationAge(at, now, locale) ?? "");
  })();
  const observedAt = loaded && dayShown === "today" ? observedUntil(loaded.run) : null;
  const observed =
    observedAt !== null && timeZone !== null
      ? t.crLiveObservedUntil.replace("{observed}", formatLocalTime(observedAt, timeZone, locale) ?? "")
      : null;
  const note = fallback ?? (dayShown === null ? null : t[NOTE[dayShown]]);

  const title = (() => {
    if (!loaded || dayShown === null) return t.nowTitleToday;
    if (dayShown === "today" && nowStep !== null && following) return t.nowTitleNow;
    const name = stale === null ? TITLE[dayShown] : undefined;
    return name === undefined ? t.nowTitleDate.replace("{date}", formatDay(loaded.run.manifest.date, locale)) : t[name];
  })();
  const status = fallback === null ? [observed, published].filter((x) => x !== null).join(" ") : "";
  const warning = fallback ?? stale;
  const head = (sceneNote: string | null) => (
    <header className="now__head">
      <h1 className="now__title">{title}</h1>
      <p className="now__status" role="status">
        {loaded && !arrived && problem === null ? t.crDayLoading : warning === null ? status : null}
        {warning !== null && arrived && <span data-testid="cr-live-degraded">{warning}</span>}
        {sceneNote !== null && <span data-testid="scene-unavailable"> {sceneNote}</span>}
      </p>
      <DayTabs
        dates={dates}
        archivedDate={pressed === "archived" ? choice : null}
        today={today}
        pressed={pressed}
        onChoose={(day) => {
          if (day === "today") follow();
          choose(day);
        }}
      />
    </header>
  );

  return (
    <div className="cr-page" data-cr-status={problem === null ? "ready" : view.state === "notice" ? "notice" : "error"}>
      <TopBar />
      <main aria-label={t.nowTitleToday} aria-busy={loaded !== null && !arrived}>
        {problem !== null && head(null)}
        {problem ??
          (loaded && dayShown && (
            <>
              <DayScreen
                run={loaded.run}
                day={dayShown}
                air={air ?? null}
                registry={loaded.registry}
                topology={loaded.topology}
                nowStep={following ? null : nowStep}
                onNow={follow}
                head={head}
              />
              <DaySections run={loaded.run} day={dayShown} air={air} registry={loaded.registry} />
              <p className="sr-only" role="status">
                {refreshed && published !== null ? t.crLiveRefreshed.replace("{published}", published) : ""}
              </p>
              <footer className="now__sources">
                <p data-testid="cr-day-note">
                  {[note, ...(fallback === null ? [observed, published, stale] : [])].filter((x) => x !== null).join(" ")} <DataCredits /> {t.crModelNote} {t.crSceneNote}
                </p>
              </footer>
            </>
          ))}
      </main>
    </div>
  );
}
