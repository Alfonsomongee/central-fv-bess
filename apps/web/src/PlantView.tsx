import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { whenIdle } from "./data/idle";
import type { Rect } from "./data/layout";
import { registryNumber } from "./data/registry";
import { savesData } from "./data/connection";
import { PUBLISHED_RUN_DATE, publishedRunSource, stepFromLocalTime } from "./data/run";
import { useRunStore } from "./data/store";
import { ErrorBoundary } from "./errors/ErrorBoundary";
import { StatusNotice } from "./errors/StatusNotice";
import { equipmentRects } from "./equipment/sheet";
import { localeFromPath, useDocumentLocale, useMessages } from "./i18n";
import { layout as uiLayout } from "@vega/ui-tokens";
import { useLiveHeightVar } from "./layout/useLiveHeightVar";
import { useAspect } from "./layout/useAspect";
import { useSmallStage } from "./layout/usePhone";
import { cutawayCameraPose, equipmentCameraPose } from "./scene/cameras";
import { cutawayLabelsSourced } from "./scene/cutawayLabels";
import { substationPlan } from "./scene/substationLayout";
import { NO_INSETS } from "./scene/viewOffset";
import { isCleanRenderMode, useSceneQuality } from "./scene/capability";
import { VideoFallback } from "./scene/VideoFallback";
import { FilmScreen } from "./cinema/FilmScreen";
import { useFilmStore } from "./cinema/filmStore";
import { useReel } from "./cinema/useReel";
import { CoverPicture } from "./cover/CoverFace";
import { RELEASE_QUERY, useCoverStore } from "./cover/coverStore";
import { pictureAspect } from "./cover/frameList";
import { HoldCover } from "./cover/HoldCover";
import { planOf, releaseFromClock } from "./cover/holdPlans";
import { useCoverFormat } from "./cover/useCoverFormat";
import { EventStartLine } from "./story/EventStartLine";
import { Plinth } from "./story/Plinth";
import { EVENT_CHAPTER } from "./story/story";
import { buildFilm } from "./stage/camera/film";
import { focalLikePicture } from "./stage/camera/lens";
import { shotOf } from "./stage/camera/shots";
import type { BatteryPlan } from "./stage/view";
import { stepStory } from "./story/StoryReel";
import { counterfactualActive, useStoryStore } from "./story/storyStore";
import { Timeline } from "./story/Timeline";
import { useStoryUrl } from "./story/useStoryUrl";
import { parseStoryQuery } from "./story/urlState";
import { wheelStepper } from "./story/wheel";
import { TopBar } from "./TopBar";
import { usePlantData } from "./usePlantData";
import { usePlantKeyboard } from "./usePlantKeyboard";
import { WaitingHead } from "./WaitingPage";

const EMPTY_SELECTION: readonly Rect[] = [];
/** Rest after a day of the cover before its scene in three dimensions is asked for. */
const SCENE_REST_MS = 2500;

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

/** Main view `/planta` (PRODUCT §5), or the cover at `/` when `intro` is set (PRODUCT §4). */
export function PlantView({ intro = false }: { intro?: boolean }) {
  const t = useMessages();
  useDocumentLocale();
  const [cleanRender] = useState(() => (typeof window === "undefined" ? false : isCleanRenderMode(window.location.search)));
  // The cover plays with pictures. Its scene comes when a day is over, or when the tour has already brought it.
  const [sceneWanted, setSceneWanted] = useState(!intro || cleanRender);
  const { runStatus, run, loadRun, sceneStatus, layout, registry, catalogue, loadScene, eventStatus, event, loadEvent, year, yearStatus, loadYear } =
    usePlantData(intro, sceneWanted);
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
  const [location, navigate] = useLocation();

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
  const [frameReady, setFrameReady] = useState(false);
  const { quality, forceVideo } = useSceneQuality();
  // Start downloading the 3D bundle and parallel glTF scene assets with run/layout/registry on WebGL devices.
  useEffect(() => {
    if (quality === "video" || !sceneWanted) return;
    void loadStageModule().then((m) => {
      m.preloadStage();
    });
  }, [quality, sceneWanted]);
  const [broken, setBroken] = useState(false);
  // With the scene up, read the year ahead: the closing shows its figures without a wait. The annex does not use it.
  const annexOnly = !intro && chapter === EVENT_CHAPTER;
  useEffect(() => {
    if (!frameReady || annexOnly) return undefined;
    return whenIdle(() => void loadYear());
  }, [frameReady, annexOnly, loadYear]);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [eventMobileTab, setEventMobileTab] = useState<"story" | "charts">("story");
  const sceneMountedRef = useRef(false);
  // The side panels end where the chart of the day begins, whatever its height.
  const hudRef = useLiveHeightVar("--hud-live-h");
  const smallStage = useSmallStage();
  const handleFrameReady = useCallback(() => {
    setFrameReady(true);
  }, []);
  useEffect(() => {
    setFrameReady(false);
    setBroken(false);
    sceneMountedRef.current = false;
  }, [quality]);
  useEffect(() => {
    setDirectoryOpen(false);
  }, [intro]);
  useEffect(() => {
    if (chapter === EVENT_CHAPTER) setEventMobileTab("story");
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
  const reel = useReel({ film, run: runMatches ? run : null, intro, playable: quality !== "video" && !broken && !cleanRender, frameReady });
  const covering = intro && !reel.asked;
  const coverDay = useCoverStore((s) => s.day);
  const closed = useCoverStore((s) => s.hold?.phase === "closed");
  const release = useCoverStore((s) => s.hold?.release ?? null);
  const loadCover = useCoverStore((s) => s.load);
  const furnished = useFilmStore((s) => s.placeReady);
  const format = useCoverFormat();
  const sceneRef = useRef<HTMLDivElement>(null);
  const aspect = useAspect(sceneRef, intro && sceneWanted);
  /** The scene has taken the place of the pictures. */
  const live = covering && closed && frameReady && furnished && !broken;
  useEffect(() => {
    if (sceneWanted || quality === "video") return undefined;
    if (!intro || reel.asked) {
      setSceneWanted(true);
      return undefined;
    }
    if (!closed || savesData()) return undefined;
    const rest = setTimeout(() => {
      setSceneWanted(true);
    }, SCENE_REST_MS);
    return () => {
      clearTimeout(rest);
    };
  }, [sceneWanted, quality, intro, reel.asked, closed]);
  useEffect(() => {
    if (!intro) setSceneWanted(true);
    else if (cleanRender) void loadCover();
  }, [intro, cleanRender, loadCover]);
  // `pnpm render:video --only=cover` names in the address the hour and the release of each picture.
  const search = useSearch();
  const asked = useMemo(() => (cleanRender ? new URLSearchParams(search) : null), [cleanRender, search]);
  const shownRelease = asked && coverDay ? releaseFromClock(coverDay, asked.get(RELEASE_QUERY)) : release;
  useLayoutEffect(() => {
    if (!covering || !run) return;
    const step = asked ? stepFromLocalTime(run, asked.get("t") ?? "") : -1;
    useRunStore.getState().setStep(step >= 0 ? step : run.steps - 1);
  }, [covering, run, asked]);
  const counterfactual = useStoryStore(counterfactualActive);
  const battery = useMemo((): BatteryPlan => {
    if (reel.asked) return reel.without ? "none" : "published";
    if (!intro) return counterfactual ? "none" : "published";
    return coverDay && shownRelease !== null ? { start: coverDay.start, plan: planOf(coverDay, shownRelease) } : "none";
  }, [reel.asked, reel.without, intro, counterfactual, coverDay, shownRelease]);
  // What a panel covers on the right does not count as scene: the shot is centred on the rest.
  const covered = !intro && !smallStage && (sidePanelOpen || chapter === EVENT_CHAPTER);
  const cameraConfig = useMemo(() => {
    if (!film) return null;
    if (intro) {
      if (reel.camera) return { insets: NO_INSETS, living: true, ...reel.camera };
      if (aspect === null) return null;
      const shot = film.cover[format];
      const focalMm = focalLikePicture(shot.from.focalMm, pictureAspect(format), aspect);
      return { insets: NO_INSETS, living: live, shot: { ...shot, from: { ...shot.from, focalMm } }, entry: `cover-${format}-${aspect.toFixed(3)}`, fly: false };
    }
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
  }, [film, intro, cutawayBlock, framedEquipment, selected?.id, selection, entered, covered, chapterEntry, entryAnimated, reel.camera, format, aspect, live]);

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

  // The wheel over the scene goes on with the story, beat by beat.
  const push = useRef<((e: WheelEvent) => void) | null>(null);
  push.current ??= wheelStepper(stepStory);
  const introRef = useRef(intro);
  introRef.current = intro;
  const handleScroll = useCallback((e: WheelEvent): boolean => {
    // The cover and the film stay as they are: the wheel neither moves their camera nor leaves them.
    if (introRef.current) return true;
    // With an equipment in front the wheel comes closer to it.
    if (sidePanelOpenRef.current || useStoryStore.getState().chapter === EVENT_CHAPTER) return false;
    push.current?.(e);
    return true;
  }, []);

  const handleOpenDirectory = useCallback(() => {
    captureSidePanelOpener();
    setDirectoryOpen(true);
  }, [captureSidePanelOpener]);

  const closeDirectory = useCallback(() => {
    setDirectoryOpen(false);
  }, []);
  usePlantKeyboard(intro ? null : run, directoryOpen, closeDirectory);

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
  const told = Boolean(ready && runMatches && (intro || urlReady));
  const filming = reel.asked && !failed;
  const waiting = !cleanRender && !failed && !told && !covering && !filming;
  const onCover = covering && !cleanRender;

  return (
    <>
      {!cleanRender && !filming && <TopBar />}
      {!cleanRender && ready && runMatches && !intro && urlReady && catalogue && (
        <button
          type="button"
          className="skip-directory"
          onClick={handleOpenDirectory}
        >
          {t.dirSkipLink} ({catalogue.byId.size})
        </button>
      )}
      <main className={filming ? "stage-main stage-main--film" : onCover ? "stage-main stage-main--cover" : "stage-main"} aria-label={intro ? t.introTitle : t.plantMainLabel}>
        {!cleanRender && !waiting && !onCover && <h1 className="sr-only">{t.introTitle}</h1>}
        <div
          className="scene"
          ref={sceneRef}
          // Its controls are inside, and an image has no inside.
          role={quality === "video" ? "img" : "group"}
          aria-label={t.sceneLabel}
          // Under the pictures of the cover there is nothing to look at.
          inert={onCover && !live}
          data-run-status={runStatus}
          data-scene-status={sceneStatus}
          data-scene-quality={quality}
          data-frame-ready={frameReady ? "true" : "false"}
        >
          {filming && !frameReady && <CoverPicture />}
          {showScene && ready && !(intro && quality === "video") && (
            quality === "video" ? (
              <VideoFallback run={run} onFrameReady={handleFrameReady} />
            ) : (
              cameraConfig && (
                <ErrorBoundary
                  scope="scene"
                  resetKey={quality}
                  onCatch={() => {
                    setBroken(true);
                  }}
                  fallback={() => intro ? null : (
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
                      battery={battery}
                      lostFromAfar={covering}
                      asleep={onCover && !live && frameReady && furnished}
                      filming={filming}
                      onPick={handlePick}
                      onScroll={handleScroll}
                      keyboardLabel={intro ? null : t.sceneKeyboardLabel}
                      onFrameReady={handleFrameReady}
                      onFurnished={useFilmStore.getState().markPlaceReady}
                      onGiveUp={forceVideo}
                    />
                  </Suspense>
                </ErrorBoundary>
              )
            )
          )}
          {!cleanRender && !failed && !onCover && !filming && !frameReady && quality !== "video" && (
            <p className="scene__note" role="status" data-testid="scene-loading">
              {t.sceneLoading}
            </p>
          )}
        </div>
        {waiting && <WaitingHead path={location} />}
        {onCover && <HoldCover live={live} onFilm={reel.start} />}
        {!cleanRender && filming && <FilmScreen run={run} registry={registry} ready={frameReady} onLeave={reel.stop} />}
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
                  onClose={closeDirectory}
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
        {failed && !onCover && (
          <StatusNotice
            message={registryMismatch ? t.registryMismatchError : t.runLoadError}
            onRetry={() => {
              if (registryMismatch) window.location.reload();
              else {
                if (runStatus === "error") void loadRun(publishedRunSource());
                if (sceneStatus === "error") void loadScene();
              }
            }}
            onHome={reel.stop}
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
