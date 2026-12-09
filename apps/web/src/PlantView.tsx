import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useEventStore } from "./data/event";
import { PUBLISHED_RUN_DATE } from "./data/run";
import { useSceneData } from "./data/sceneData";
import { useRunStore } from "./data/store";
import { EquipmentDirectory } from "./equipment/EquipmentDirectory";
import { EquipmentSheet } from "./equipment/EquipmentSheet";
import { equipmentRects } from "./equipment/sheet";
import { useDocumentLocale, useMessages } from "./i18n";
import { cameraPose } from "./scene/cameras";
import { PlantScene } from "./scene/PlantScene";
import { IntroOverlay } from "./story/IntroOverlay";
import { chapterSpec, DEFAULT_CHAPTER, EVENT_CHAPTER } from "./story/story";
import { StoryPanel } from "./story/StoryPanel";
import { StoryValues } from "./story/StoryValues";
import { prefersReducedMotion, useStoryStore } from "./story/storyStore";
import { Timeline } from "./story/Timeline";
import { useStoryUrl } from "./story/useStoryUrl";
import { TopBar } from "./TopBar";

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
  const step = useRunStore((s) => s.step);
  const loadRun = useRunStore((s) => s.load);
  const sceneStatus = useSceneData((s) => s.status);
  const layout = useSceneData((s) => s.layout);
  const registry = useSceneData((s) => s.registry);
  const loadScene = useSceneData((s) => s.load);
  const catalogue = useSceneData((s) => s.equipment);
  const selectedId = useStoryStore((s) => s.equipment);
  const setEquipment = useStoryStore((s) => s.setEquipment);
  const chapter = useStoryStore((s) => s.chapter);
  const enteredChapter = useStoryStore((s) => s.enteredChapter);
  const chapterEntry = useStoryStore((s) => s.chapterEntry);
  const entryAnimated = useStoryStore((s) => s.entryAnimated);
  const event = useEventStore((s) => s.event);
  const loadEvent = useEventStore((s) => s.load);

  useEffect(() => {
    void loadRun(PUBLISHED_RUN_DATE);
    void loadScene();
  }, [loadRun, loadScene]);

  useEffect(() => {
    if (!intro && chapter === EVENT_CHAPTER) void loadEvent();
  }, [intro, chapter, loadEvent]);

  const urlReady = useStoryUrl(intro ? null : run);
  const [frameReady, setFrameReady] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const handleFrameReady = useCallback(() => {
    setFrameReady(true);
  }, []);
  useEffect(() => {
    setFrameReady(false);
    setDirectoryOpen(false);
  }, [intro]);

  // A shared link may name equipment that does not exist (any more): open the plant without it.
  const selected = selectedId !== null ? (catalogue?.byId.get(selectedId) ?? null) : null;
  useEffect(() => {
    if (catalogue && selectedId !== null && !catalogue.byId.has(selectedId)) setEquipment(null);
  }, [catalogue, selectedId, setEquipment]);
  const selection = useMemo(
    () => (selected && catalogue && layout ? equipmentRects(selected.id, catalogue, layout) : []),
    [selected, catalogue, layout],
  );

  // Esc closes what is open (PRODUCT §3.4); ← → move between chapters (PRODUCT §5), except
  // while a control that uses them has focus.
  useEffect(() => {
    if (intro || !run) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        if (directoryOpen) {
          setDirectoryOpen(false);
          return;
        }
        const { equipment, setEquipment: select } = useStoryStore.getState();
        if (equipment !== null) select(null);
        return;
      }
      if (isTyping(e.target)) return;
      const { chapter: c, goToChapter } = useStoryStore.getState();
      if (e.key === "ArrowRight") goToChapter(run, c + 1);
      else if (e.key === "ArrowLeft") goToChapter(run, Math.max(DEFAULT_CHAPTER, c - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [intro, run, directoryOpen]);

  const registryMismatch = Boolean(run && registry && run.manifest.registry_hash !== registry.registryHash);
  const failed = runStatus === "error" || sceneStatus === "error" || registryMismatch;
  const ready = !registryMismatch && run && layout && registry;
  const sidePanelOpen = selected !== null || directoryOpen;
  return (
    <>
      <TopBar />
      {ready && !intro && urlReady && catalogue && (
        <button
          type="button"
          className="skip-directory"
          onClick={() => {
            setDirectoryOpen(true);
          }}
        >
          {t.dirSkipLink} ({catalogue.byId.size})
        </button>
      )}
      <div
        className="scene"
        role="img"
        aria-label={t.sceneLabel}
        data-run-status={runStatus}
        data-scene-status={sceneStatus}
        data-frame-ready={frameReady ? "true" : "false"}
      >
        {ready && (intro || urlReady) && (
          <Suspense fallback={null}>
            <PlantScene
              layout={layout}
              registry={registry}
              run={run}
              step={step}
              camera={{
                pose: cameraPose(intro ? "overview" : chapterSpec(enteredChapter).camera, layout),
                entry: intro ? 0 : chapterEntry,
                fly: !intro && entryAnimated,
                autoRotate: intro && !prefersReducedMotion(),
              }}
              selection={intro ? [] : selection}
              onPick={(id) => {
                if (!intro) {
                  setDirectoryOpen(false);
                  setEquipment(id);
                }
              }}
              readyKey={intro ? "intro" : "plant"}
              onFrameReady={handleFrameReady}
            />
          </Suspense>
        )}
      </div>
      {ready && intro && <IntroOverlay run={run} registry={registry} />}
      {ready && !intro && urlReady && (
        <>
          <StoryPanel chapter={chapter} run={run} registry={registry} event={event} dimmed={sidePanelOpen} />
          {directoryOpen && catalogue ? (
            <EquipmentDirectory
              catalogue={catalogue}
              selectedId={selectedId}
              onSelect={(id) => {
                setDirectoryOpen(false);
                setEquipment(id);
              }}
              onClose={() => {
                setDirectoryOpen(false);
              }}
            />
          ) : selected ? (
            <EquipmentSheet
              equipment={selected}
              registry={registry}
              run={run}
              step={step}
              onClose={() => {
                setEquipment(null);
              }}
              onOpenDirectory={
                catalogue
                  ? () => {
                      setDirectoryOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            chapter === EVENT_CHAPTER &&
            event && (
              <Suspense fallback={null}>
                <EventChartPanel event={event} />
              </Suspense>
            )
          )}
          <div className="hud">
            <StoryValues run={run} registry={registry} step={step} />
            <Timeline run={run} step={step} chapter={chapter} />
          </div>
        </>
      )}
      {failed && (
        <p className="run-error" role="alert">
          {t.runLoadError}
        </p>
      )}
    </>
  );
}
