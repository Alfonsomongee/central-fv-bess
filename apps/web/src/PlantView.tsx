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
import { useLiveHeightVar } from "./layout/useLiveHeightVar";
import { usePhone } from "./layout/usePhone";
import { cameraPose, cutawayCameraPose, equipmentCameraPose, subjectAnchor } from "./scene/cameras";
import { cutawayLabelsSourced } from "./scene/cutawayLabels";
import { useFreeAreaInsets } from "./scene/useFreeAreaInsets";
import { NO_INSETS } from "./scene/viewOffset";
import { isCleanRenderMode, useSceneQuality } from "./scene/capability";
import { VideoFallback } from "./scene/VideoFallback";
import { IntroOverlay } from "./story/IntroOverlay";
import { EventStartLine } from "./story/EventStartLine";
import {
  BALANCE_CHAPTER,
  chapterSpec,
  CLOSE_CHAPTER,
  EVENT_CHAPTER,
  nextChapterId,
  previousChapterId,
  type SubjectKey,
} from "./story/story";
import { StoryPanel } from "./story/StoryPanel";
import { isReelChapter, StoryReel } from "./story/StoryReel";
import { StoryValues } from "./story/StoryValues";
import { prefersReducedMotion, useStoryStore } from "./story/storyStore";
import { Timeline } from "./story/Timeline";
import { useStoryUrl } from "./story/useStoryUrl";
import { parseStoryQuery } from "./story/urlState";
import { TopBar } from "./TopBar";

/** Horizontal travel (px) that counts as a swipe between steps. */
const SWIPE_MIN_PX = 56;
const EMPTY_SELECTION: readonly Rect[] = [];

const SUBJECT_KEYS = {
  trackers: "subjectTrackers",
  battery: "subjectBattery",
  substation: "subjectSubstation",
} as const satisfies Record<SubjectKey, "subjectTrackers" | "subjectBattery" | "subjectSubstation">;

const loadPlantSceneModule = () => import("./scene/PlantScene");
const PlantScene = lazy(() => loadPlantSceneModule().then((m) => ({ default: m.PlantScene })));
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
  const enteredChapter = useStoryStore((s) => s.enteredChapter);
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
  const { quality, forceVideo } = useSceneQuality(frameReady);
  // Start downloading the 3D bundle and parallel glTF scene assets with run/layout/registry on WebGL devices.
  useEffect(() => {
    if (quality === "video") return;
    const includePiles = quality === "high";
    void loadPlantSceneModule().then((m) => {
      m.preloadSceneAssets(includePiles);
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
  const touchOrigin = useRef<{ x: number; y: number } | null>(null);
  const sceneMountedRef = useRef(false);
  // Chapter 6 stacks the event panel above the HUD on narrow screens (global.css).
  const hudRef = useLiveHeightVar("--hud-live-h");
  // Phones lay the tour out as scene, chart and then text (global.css): the readings join the text.
  const tourPhone = usePhone() && !intro && chapter !== EVENT_CHAPTER;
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

  // The tour's own framings (steps 1–5) put their subject in the middle of what the text and bars leave
  // free; the intro, the annex, a chosen piece of equipment and the cutaway keep their own framing.
  const tourFraming =
    !intro &&
    chapter !== EVENT_CHAPTER &&
    cutawayBlock === null &&
    !(framedEquipment !== null && framedEquipment === selected?.id);
  const insets = useFreeAreaInsets(tourFraming && run !== null, chapter);
  const subjectKey = chapterSpec(enteredChapter).subject ?? null;
  const autoRotate = intro && !prefersReducedMotion();
  const cameraConfig = useMemo(() => {
    if (!layout) return null;
    const subj =
      tourFraming && subjectKey !== null
        ? (() => {
            const point = subjectAnchor(chapterSpec(enteredChapter).camera, layout);
            return point ? { point, text: t[SUBJECT_KEYS[subjectKey]] } : null;
          })()
        : null;
    const pose =
      (!intro && cutawayBlock
        ? cutawayCameraPose(cutawayBlock)
        : !intro && framedEquipment !== null && framedEquipment === selected?.id
          ? equipmentCameraPose(selection)
          : null) ?? cameraPose(intro ? "overview" : chapterSpec(enteredChapter).camera, layout);
    return {
      insets: tourFraming ? insets : NO_INSETS,
      subject: subj,
      pose,
      entry: intro ? 0 : chapterEntry,
      fly: !intro && entryAnimated,
      autoRotate,
    };
  }, [
    layout,
    tourFraming,
    subjectKey,
    enteredChapter,
    t,
    intro,
    cutawayBlock,
    framedEquipment,
    selected?.id,
    selection,
    insets,
    chapterEntry,
    entryAnimated,
    autoRotate,
  ]);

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

  const handleOpenDirectory = useCallback(() => {
    captureSidePanelOpener();
    setDirectoryOpen(true);
  }, [captureSidePanelOpener]);

  const handleCloseSidePanel = useCallback(() => {
    setDirectoryOpen(false);
    setEquipment(null);
  }, [setEquipment]);

  // Esc closes what is open (PRODUCT §3.4); ← → and Re Pág / Av Pág move between chapters (PRODUCT §5,
  // ADR 0041), except while a control that uses them has focus. Inside the column the page keys scroll it.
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
      const { chapter: c, goToChapter } = useStoryStore.getState();
      const inColumn = e.target instanceof HTMLElement && e.target.closest(".story-reel") !== null;
      if (e.key === "ArrowRight" || (e.key === "PageDown" && !inColumn)) goToChapter(run, nextChapterId(c));
      else if (e.key === "ArrowLeft" || (e.key === "PageUp" && !inColumn)) goToChapter(run, previousChapterId(c));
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
  const sidePanelOpen = selected !== null || directoryOpen;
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
      document.querySelector<HTMLElement>(".story--active .story__title")?.focus({ preventScroll: true });
    }
  }, [sidePanelOpen]);
  // Once the 3D scene has mounted on `/` (intro), keep it mounted across the single-render
  // handoff to `/planta` before `urlReady` flips true so the WebGL context is never torn down.
  if (ready && (intro || urlReady)) sceneMountedRef.current = true;
  const showScene = Boolean(ready && (intro || urlReady || sceneMountedRef.current));

  // On a phone the tour's chapters scroll (ADR 0041); a horizontal swipe on the annex's text still goes
  // back to the closing, without interfering with sheets, the directory or timeline drags.
  useEffect(() => {
    if (intro || !run || sidePanelOpen) return;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      // Horizontal swipes on the text change the step; on the scene they belong to the orbit.
      if (!target?.closest(".story--event")) return;
      const touch = e.touches[0];
      if (touch) touchOrigin.current = { x: touch.clientX, y: touch.clientY };
    };
    const onTouchEnd = (e: TouchEvent) => {
      const start = touchOrigin.current;
      touchOrigin.current = null;
      if (!start) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const { chapter: c, goToChapter } = useStoryStore.getState();
      if (dx < 0) goToChapter(run, nextChapterId(c));
      else goToChapter(run, previousChapterId(c));
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [intro, run, sidePanelOpen]);

  return (
    <>
      {!cleanRender && <TopBar />}
      {!cleanRender && ready && runMatches && !intro && urlReady && catalogue && (
        <button
          type="button"
          className="skip-directory"
          onClick={handleOpenDirectory}
        >
          {t.dirSkipLink} ({catalogue.byId.size})
        </button>
      )}
      <main className="plant-main" aria-label={intro ? t.introTitle : t.plantMainLabel}>
        {!cleanRender && !(ready && runMatches && intro) && (
          <h1 className="sr-only">{t.introTitle}</h1>
        )}
        <div
          className={
            intro ? "scene" : chapter === EVENT_CHAPTER ? "scene scene--annex" : "scene scene--tour"
          }
          // Where the scene answers to the keyboard its canvas is inside, and an image has no inside.
          role={intro || quality === "video" ? "img" : "group"}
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
                    <PlantScene
                      layout={layout}
                      registry={registry}
                      run={run}
                      quality={quality}
                      camera={cameraConfig}
                      selection={intro ? EMPTY_SELECTION : selection}
                      isEventChapter={!intro && chapter === EVENT_CHAPTER}
                      cutawayBlockId={intro ? null : cutawayBlockId}
                      onPick={handlePick}
                      keyboardLabel={intro ? null : t.sceneKeyboardLabel}
                      readyKey={quality}
                      onFrameReady={handleFrameReady}
                      onContextLost={forceVideo}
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
        </div>
        {!cleanRender && ready && runMatches && intro && (
          <IntroOverlay run={run} registry={registry} />
        )}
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
            {isReelChapter(chapter) && (
              <StoryReel
                run={run}
                registry={registry}
                event={validEvent}
                year={year}
                yearStatus={yearStatus}
                directoryCount={catalogue ? catalogue.byId.size : null}
                onOpenDirectory={handleOpenDirectory}
                hidden={sidePanelOpen}
              />
            )}
            {(!isReelChapter(chapter) || sidePanelOpen) && (
              <StoryPanel
                chapter={chapter}
                run={run}
                registry={registry}
                event={validEvent}
                year={year}
                yearStatus={yearStatus}
                dimmed={sidePanelOpen}
                hiddenMobile={chapter === EVENT_CHAPTER && validEvent !== null && !sidePanelOpen && eventMobileTab !== "story"}
                directoryCount={catalogue ? catalogue.byId.size : null}
                // The balance and the closing are about the whole day: an instant's readings add nothing there.
                readings={
                  tourPhone && chapter < BALANCE_CHAPTER ? <StoryValues run={run} registry={registry} compact /> : null
                }
                onOpenDirectory={handleOpenDirectory}
                onCloseSidePanel={handleCloseSidePanel}
              />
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
            <div className={tourPhone ? "hud hud--tour" : "hud"} ref={hudRef}>
              {chapter === EVENT_CHAPTER ? (
                <EventStartLine event={validEvent} />
              ) : (
                !tourPhone && <StoryValues run={run} registry={registry} />
              )}
              <Timeline run={run} chapter={chapter} />
              {/* Phone (ADR 0041): the readings sit under the chart, outside the scrolling column, so
                  the sections below them never jump when a chapter changes. */}
              {tourPhone && <StoryValues run={run} registry={registry} compact />}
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
