import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useEventStore } from "./data/event";
import { whenIdle } from "./data/idle";
import type { Rect } from "./data/layout";
import { registryNumber } from "./data/registry";
import { PUBLISHED_RUN_DATE, publishedRunSource } from "./data/run";
import { useSceneData } from "./data/sceneData";
import { useRunStore } from "./data/store";
import { useYearStore } from "./data/yearStore";
import { ErrorBoundary } from "./errors/ErrorBoundary";
import { StatusNotice } from "./errors/StatusNotice";
import { equipmentRects } from "./equipment/sheet";
import { localeFromPath, useDocumentLocale, useMessages } from "./i18n";
import { layout as uiLayout } from "@vega/ui-tokens";
import { useLiveHeightVar } from "./layout/useLiveHeightVar";
import { usePhone } from "./layout/usePhone";
import { cutawayCameraPose, equipmentCameraPose } from "./scene/cameras";
import { cutawayLabelsSourced } from "./scene/cutawayLabels";
import { substationPlan } from "./scene/substationLayout";
import { NO_INSETS } from "./scene/viewOffset";
import { isCleanRenderMode, useSceneQuality } from "./scene/capability";
import { VideoFallback } from "./scene/VideoFallback";
import { FilmScreen } from "./cinema/FilmScreen";
import { useReel } from "./cinema/useReel";
import { Cover, tourPath } from "./story/Cover";
import { EventStartLine } from "./story/EventStartLine";
import { Plinth } from "./story/Plinth";
import { BALANCE_CHAPTER, CLOSE_CHAPTER, EVENT_CHAPTER, nextChapterId, previousChapterId } from "./story/story";
import { buildFilm } from "./stage/camera/film";
import { shotOf } from "./stage/camera/shots";
import { stepStory } from "./story/StoryReel";
import { counterfactualActive, useStoryStore } from "./story/storyStore";
import { Timeline } from "./story/Timeline";
import { useStoryUrl } from "./story/useStoryUrl";
import { parseStoryQuery } from "./story/urlState";
import { wheelStepper } from "./story/wheel";
import { TopBar } from "./TopBar";

const EMPTY_SELECTION: readonly Rect[] = [];

const loadStageModule = () => import("./stage/PlantStage");
const PlantStage = lazy(() => loadStageModule().then((m) => ({ default: m.PlantStage })));
const EquipmentDirectory = lazy(() =>
  import("./equipment/EquipmentDirectory").then((m) => ({ default: m.EquipmentDirectory })),
);
const EquipmentSheet = lazy(() =>
  import("./equipment/EquipmentSheet").then((m) => ({ default: m.EquipmentSheet })),
);
const EventChartPanel = lazy(() =>
  import("./story/EventChartPanel").then((m) => ({ default: m.EventChartPanel })),
);

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

/** Main view `/planta` (PRODUCT §5), or the intro at `/` when `intro` is set (PRODUCT §4). */
export function PlantView({ intro = false }: { intro?: boolean }) {
  const t = useMessages();
  useDocumentLocale();
  const runStatus = useRunStore((s) => s.status);
  const run = useRunStore((s) => s.run);
  const loadRun = useRunStore((s) => s.load);
  const sceneStatus = useSceneData((s) => s.status);
  const layout = useSceneData((s) => s.layout);
  const registry = useSceneData((s) => s.registry);
  const loadScene = useSceneData((s) => s.load);
  const catalogue = useSceneData((s) => s.equipment);
  const selectedId = useStoryStore((s) => s.equipment);
  const setEquipment = useStoryStore((s) => s.setEquipment);
  const cutawayBlockId = useStoryStore((s) => s.cutawayBlockId);
  const setCutawayBlockId = useStoryStore((s) => s.setCutawayBlockId);
  const chapter = useStoryStore((s) => s.chapter);
  const entered = useStoryStore((s) => s.entered);
  const chapterEntry = useStoryStore((s) => s.chapterEntry);
  const entryAnimated = useStoryStore((s) => s.entryAnimated);
  const framedEquipment = useStoryStore((s) => s.framedEquipment);
  const focusEquipment = useStoryStore((s) => s.focusEquipment);
  const eventStatus = useEventStore((s) => s.status);
  const event = useEventStore((s) => s.event);
  const loadEvent = useEventStore((s) => s.load);
  const year = useYearStore((s) => s.year);
  const yearStatus = useYearStore((s) => s.status);
  const loadYear = useYearStore((s) => s.load);
  const [, navigate] = useLocation();

  useEffect(() => {
    void loadScene();
  }, [loadScene]);

  useEffect(() => {
    void loadRun(publishedRunSource());
  }, [loadRun]);

  useEffect(() => {
    if (!intro && chapter === EVENT_CHAPTER) void loadEvent();
  }, [intro, chapter, loadEvent]);

  useEffect(() => {
    // The closing is a section of the scrolling column (ADR 0041): read the year once the balance is in view,
    // never when jumping directly to the grid annex.
    if (!intro && chapter >= BALANCE_CHAPTER && chapter <= CLOSE_CHAPTER) void loadYear();
  }, [intro, chapter, loadYear]);

  // The other areas share the time of the day: it stops when the tour is left while it plays.
  useEffect(
    () => () => {
      useStoryStore.getState().pause();
    },
    [],
  );

  // The old overview (`/planta?cap=0`) is now the intro (ADR 0032).
  useEffect(() => {
    if (intro || !parseStoryQuery(window.location.search).toIntro) return;
    navigate(localeFromPath(window.location.pathname) === "en" ? "/en" : "/", { replace: true });
  }, [intro, navigate]);

  const runMatches = run !== null && run.manifest.date === PUBLISHED_RUN_DATE;
  const urlReady = useStoryUrl(intro || !runMatches ? null : run);
  const [cleanRender] = useState(() => (typeof window === "undefined" ? false : isCleanRenderMode(window.location.search)));
  const [frameReady, setFrameReady] = useState(false);
  const { quality, forceVideo } = useSceneQuality();
  // Start downloading the 3D bundle and parallel glTF scene assets with run/layout/registry on WebGL devices.
  useEffect(() => {
    if (quality === "video") return;
    void loadStageModule().then((m) => {
      m.preloadStage();
    });
  }, [quality]);
  // With the scene up, read the year ahead: the closing shows its figures without a wait. The annex does not use it.
  const annexOnly = !intro && chapter === EVENT_CHAPTER;
  useEffect(() => {
    if (!frameReady || annexOnly) return undefined;
    return whenIdle(() => void loadYear());
  }, [frameReady, annexOnly, loadYear]);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [eventMobileTab, setEventMobileTab] = useState<"story" | "charts">("charts");
  const sceneMountedRef = useRef(false);
  // The side panels end where the chart of the day begins, whatever its height.
  const hudRef = useLiveHeightVar("--hud-live-h");
  const phone = usePhone();
  const handleFrameReady = useCallback(() => {
    setFrameReady(true);
  }, []);
  useEffect(() => {
    setFrameReady(false);
    sceneMountedRef.current = false;
  }, [quality]);
  useEffect(() => {
    setDirectoryOpen(false);
  }, [intro]);
  useEffect(() => {
    if (chapter === EVENT_CHAPTER) setEventMobileTab("charts");
  }, [chapter]);

  // A shared link may name equipment that does not exist (any more): open the plant without it.
  const selected = selectedId !== null ? (catalogue?.byId.get(selectedId) ?? null) : null;
  useEffect(() => {
    if (catalogue && selectedId !== null && !catalogue.byId.has(selectedId)) setEquipment(null);
  }, [catalogue, selectedId, setEquipment]);
  const selection = useMemo(
    () => (selected && catalogue && layout ? equipmentRects(selected.id, catalogue, layout, registry ?? undefined) : []),
    [selected, catalogue, layout, registry],
  );
  const selectedBessBlock = useMemo(
    () => (selected && layout ? layout.bessBlocks.find((b) => b.id === selected.id) ?? null : null),
    [selected, layout],
  );
  // «Ver interior 3D» is offered only when each part it shows has a sourced registry parameter (T23).
  const interiorOffered = selectedBessBlock !== null && quality !== "video" && registry !== null && cutawayLabelsSourced(registry);
  const cutawayBlock = useMemo(
    () => (cutawayBlockId && layout ? layout.bessBlocks.find((b) => b.id === cutawayBlockId) ?? null : null),
    [cutawayBlockId, layout],
  );

  const sidePanelOpen = selected !== null || directoryOpen;
  const film = useMemo(() => (layout && registry ? buildFilm(layout, substationPlan(layout, registry), registryNumber(registry, "pv.tracker_axis_height_m")) : null), [layout, registry]);
  const reel = useReel({ film, run: runMatches ? run : null, intro, playable: quality !== "video" && !cleanRender, frameReady });
  const counterfactual = useStoryStore(counterfactualActive);
  // What a panel covers on the right does not count as scene: the shot is centred on the rest.
  const covered = !intro && !phone && (sidePanelOpen || chapter === EVENT_CHAPTER);
  const cameraConfig = useMemo(() => {
    if (!film) return null;
    if (intro) return { insets: NO_INSETS, living: true, ...(reel.camera ?? { shot: film.cover, entry: `cover-${String(reel.landing)}`, fly: reel.landing > 0 }) };
    const chosen =
      cutawayBlock
        ? cutawayCameraPose(cutawayBlock)
        : framedEquipment !== null && framedEquipment === selected?.id
          ? equipmentCameraPose(selection)
          : null;
    const shot = chosen ? shotOf(chosen) : film.chapters[entered.chapter]?.[entered.beat];
    if (!shot) throw new RangeError(`the film has no shot for ${String(entered.chapter)}.${String(entered.beat)}`);
    return {
      insets: covered ? { ...NO_INSETS, right: uiLayout.sidePanelPx } : NO_INSETS,
      shot,
      entry: String(chapterEntry),
      fly: entryAnimated,
      living: false,
    };
  }, [film, intro, cutawayBlock, framedEquipment, selected?.id, selection, entered, covered, chapterEntry, entryAnimated, reel.camera, reel.landing]);

  const sidePanelOpenerRef = useRef<HTMLElement | null>(null);
  const sidePanelOpenRef = useRef(false);
  const prevSidePanelOpenRef = useRef(false);

  const captureSidePanelOpener = useCallback(() => {
    if (sidePanelOpenRef.current) return;
    const active = document.activeElement;
    sidePanelOpenerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);

  const handlePick = useCallback(
    (id: string | null) => {
      if (!intro) {
        if (id !== null) captureSidePanelOpener();
        setDirectoryOpen(false);
        setEquipment(id);
      }
    },
    [captureSidePanelOpener, intro, setEquipment],
  );

  // The wheel over the scene goes on with the story: from the cover into the tour, and then beat by beat.
  const push = useRef<((e: WheelEvent) => void) | null>(null);
  push.current ??= wheelStepper((direction) => {
    if (!introRef.current) stepStory(direction);
    else if (direction > 0) navigate(tourPath(localeFromPath(window.location.pathname)));
  });
  const introRef = useRef(intro);
  introRef.current = intro;
  const filmingRef = useRef(false);
  filmingRef.current = reel.filming;
  const handleScroll = useCallback((e: WheelEvent): boolean => {
    // The film goes at its own pace: the wheel neither moves its camera nor leaves it.
    if (filmingRef.current) return true;
    // With an equipment in front the wheel comes closer to it.
    if (sidePanelOpenRef.current || useStoryStore.getState().chapter === EVENT_CHAPTER) return false;
    push.current?.(e);
    return true;
  }, []);

  const handleOpenDirectory = useCallback(() => {
    captureSidePanelOpener();
    setDirectoryOpen(true);
  }, [captureSidePanelOpener]);

  // Esc closes what is open (PRODUCT §3.4); ← → move between beats and Re Pág / Av Pág between chapters
  // (PRODUCT §5), except while a control that uses them has focus.
  useEffect(() => {
    if (intro || !run) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        if (directoryOpen) {
          setDirectoryOpen(false);
          return;
        }
        const { cutawayBlockId: cut, setCutawayBlockId: setCut, equipment, setEquipment: select } = useStoryStore.getState();
        if (cut !== null) {
          setCut(null);
          return;
        }
        if (equipment !== null) select(null);
        return;
      }
      if (isTyping(e.target)) return;
      // The arrows move the camera while the scene has the focus.
      const onScene = e.target instanceof HTMLCanvasElement;
      const { chapter: c, goToChapter } = useStoryStore.getState();
      if (e.key === "ArrowRight" && !onScene) stepStory(1);
      else if (e.key === "ArrowLeft" && !onScene) stepStory(-1);
      else if (e.key === "PageDown") goToChapter(run, nextChapterId(c));
      else if (e.key === "PageUp") goToChapter(run, previousChapterId(c));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [intro, run, directoryOpen]);

  const registryMismatch = Boolean(run && registry && run.manifest.registry_hash !== registry.registryHash);
  const eventMismatch = Boolean(event && registry && event.manifest.registry_hash !== registry.registryHash);
  const eventFailed = !intro && chapter === EVENT_CHAPTER && (eventStatus === "error" || eventMismatch);
  const validEvent = eventMismatch ? null : event;
  const failed = runStatus === "error" || sceneStatus === "error" || registryMismatch;
  const ready = !registryMismatch && run && layout && registry;
  sidePanelOpenRef.current = sidePanelOpen;
  useEffect(() => {
    const wasOpen = prevSidePanelOpenRef.current;
    prevSidePanelOpenRef.current = sidePanelOpen;
    if (!wasOpen || sidePanelOpen) return;
    const opener = sidePanelOpenerRef.current;
    sidePanelOpenerRef.current = null;
    const active = document.activeElement;
    const lost = active === null || active === document.body;
    if (!lost) return;
    if (opener?.isConnected && !opener.closest("[inert]")) {
      opener.focus({ preventScroll: true });
    } else {
      document.querySelector<HTMLElement>(".beat[data-active] .beat__title")?.focus({ preventScroll: true });
    }
  }, [sidePanelOpen]);
  // Once the 3D scene has mounted on `/` (intro), keep it mounted across the single-render
  // handoff to `/planta` before `urlReady` flips true so the WebGL context is never torn down.
  if (ready && (intro || urlReady)) sceneMountedRef.current = true;
  const showScene = Boolean(ready && (intro || urlReady || sceneMountedRef.current));

  return (
    <>
      {!cleanRender && !reel.filming && <TopBar />}
      {!cleanRender && ready && runMatches && !intro && urlReady && catalogue && (
        <button
          type="button"
          className="skip-directory"
          onClick={handleOpenDirectory}
        >
          {t.dirSkipLink} ({catalogue.byId.size})
        </button>
      )}
      <main className={reel.filming ? "stage-main stage-main--film" : intro ? "stage-main stage-main--cover" : "stage-main"} aria-label={intro ? t.introTitle : t.plantMainLabel}>
        {!cleanRender && !(ready && runMatches && intro) && (
          <h1 className="sr-only">{t.introTitle}</h1>
        )}
        <div
          className="scene"
          // Its controls are inside, and an image has no inside.
          role={quality === "video" ? "img" : "group"}
          aria-label={t.sceneLabel}
          data-run-status={runStatus}
          data-scene-status={sceneStatus}
          data-scene-quality={quality}
          data-frame-ready={frameReady ? "true" : "false"}
        >
          {showScene && ready && (
            quality === "video" ? (
              <VideoFallback run={run} onFrameReady={handleFrameReady} />
            ) : (
              cameraConfig && (
                <ErrorBoundary
                  scope="scene"
                  resetKey={quality}
                  fallback={() => (
                    <>
                      <VideoFallback run={run} onFrameReady={handleFrameReady} />
                      <p className="scene__note scene__note--fallback" role="status" data-testid="scene-render-fallback">
                        {t.sceneRenderFallback}
                      </p>
                    </>
                  )}
                >
                  <Suspense fallback={null}>
                    <PlantStage
                      layout={layout}
                      registry={registry}
                      run={run}
                      air={null}
                      quality={quality}
                      camera={cameraConfig}
                      selection={intro ? EMPTY_SELECTION : selection}
                      isEventChapter={!intro && chapter === EVENT_CHAPTER}
                      cutawayBlockId={intro ? null : cutawayBlockId}
                      withoutBattery={reel.filming ? reel.without : !intro && counterfactual}
                      filming={reel.filming || reel.opening}
                      onPick={handlePick}
                      onScroll={handleScroll}
                      keyboardLabel={intro ? null : t.sceneKeyboardLabel}
                      onFrameReady={handleFrameReady}
                      onFurnished={reel.markPlaceReady}
                      onGiveUp={forceVideo}
                    />
                  </Suspense>
                </ErrorBoundary>
              )
            )
          )}
          {!cleanRender && !failed && !frameReady && quality !== "video" && (
            <p className="scene__note" role="status" data-testid="scene-loading">
              {t.sceneLoading}
            </p>
          )}
          {reel.opening && (
            <button type="button" className="scene__skip" onClick={reel.leave}>
              {t.openingSkip}
            </button>
          )}
        </div>
        {!cleanRender && ready && runMatches && intro && !reel.filming && (
          <Cover run={run} registry={registry} onFilm={reel.start} />
        )}
        {!cleanRender && ready && reel.filming && <FilmScreen run={run} registry={registry} />}
        {!cleanRender && ready && runMatches && !intro && urlReady && (
          <>
            {chapter === EVENT_CHAPTER && validEvent && !sidePanelOpen && (
              <div className="event-mobile-tabs" role="group" aria-label={t.eventPanelTitle}>
                <button
                  type="button"
                  className="event-mobile-tabs__btn"
                  aria-pressed={eventMobileTab === "story"}
                  onClick={() => {
                    setEventMobileTab("story");
                  }}
                >
                  {t.eventMobileTabStory}
                </button>
                <button
                  type="button"
                  className="event-mobile-tabs__btn"
                  aria-pressed={eventMobileTab === "charts"}
                  onClick={() => {
                    setEventMobileTab("charts");
                  }}
                >
                  {t.eventMobileTabCharts}
                </button>
              </div>
            )}
            {directoryOpen && catalogue ? (
              <Suspense fallback={null}>
                <EquipmentDirectory
                  catalogue={catalogue}
                  selectedId={selectedId}
                  onSelect={(id) => {
                    setDirectoryOpen(false);
                    focusEquipment(id);
                  }}
                  onClose={() => {
                    setDirectoryOpen(false);
                  }}
                />
              </Suspense>
            ) : selected ? (
              <Suspense fallback={null}>
                <EquipmentSheet
                  equipment={selected}
                  registry={registry}
                  run={run}
                  onClose={() => {
                    setEquipment(null);
                  }}
                  cutawayAvailable={interiorOffered}
                  cutawayOpen={cutawayBlockId === selected.id}
                  onToggleCutaway={
                    interiorOffered
                      ? () => {
                          setCutawayBlockId(cutawayBlockId === selected.id ? null : selected.id);
                        }
                      : undefined
                  }
                  onOpenDirectory={catalogue ? handleOpenDirectory : undefined}
                />
              </Suspense>
            ) : (
              chapter === EVENT_CHAPTER &&
              validEvent && (
                <ErrorBoundary scope="view" resetKey={chapter}>
                  <Suspense fallback={null}>
                    <EventChartPanel
                      event={validEvent}
                      scrNormal={registryNumber(registry, "grid.scr_normal_ratio")}
                      scrWeak={registryNumber(registry, "grid.scr_weak_ratio")}
                      hiddenMobile={eventMobileTab !== "charts"}
                    />
                  </Suspense>
                </ErrorBoundary>
              )
            )}
            <div className={chapter === EVENT_CHAPTER && eventMobileTab === "charts" ? "hud hud--charts" : "hud"} ref={hudRef}>
              {chapter === EVENT_CHAPTER && <EventStartLine event={validEvent} />}
              <Timeline run={run} chapter={chapter} />
              <Plinth
                run={run}
                registry={registry}
                event={validEvent}
                year={year}
                yearStatus={yearStatus}
                directoryCount={catalogue ? catalogue.byId.size : null}
                onOpenDirectory={handleOpenDirectory}
              />
            </div>
          </>
        )}
        {failed && (
          <StatusNotice
            message={registryMismatch ? t.registryMismatchError : t.runLoadError}
            onRetry={() => {
              if (registryMismatch) window.location.reload();
              else {
                if (runStatus === "error") void loadRun(publishedRunSource());
                if (sceneStatus === "error") void loadScene();
              }
            }}
          />
        )}
        {!failed && eventFailed && (
          <StatusNotice
            message={eventMismatch ? t.registryMismatchError : t.eventLoadError}
            onRetry={() => {
              if (eventMismatch) window.location.reload();
              else void loadEvent();
            }}
          />
        )}
      </main>
    </>
  );
}
