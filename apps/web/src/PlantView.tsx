import { Suspense, useEffect } from "react";
import { PUBLISHED_RUN_DATE } from "./data/run";
import { useSceneData } from "./data/sceneData";
import { useRunStore } from "./data/store";
import { useDocumentLocale, useMessages } from "./i18n";
import { cameraPose } from "./scene/cameras";
import { PlantScene } from "./scene/PlantScene";
import { IntroOverlay } from "./story/IntroOverlay";
import { chapterSpec } from "./story/story";
import { StoryPanel } from "./story/StoryPanel";
import { StoryValues } from "./story/StoryValues";
import { prefersReducedMotion, useStoryStore } from "./story/storyStore";
import { Timeline } from "./story/Timeline";
import { useStoryUrl } from "./story/useStoryUrl";
import { TopBar } from "./TopBar";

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
  const chapter = useStoryStore((s) => s.chapter);
  const enteredChapter = useStoryStore((s) => s.enteredChapter);
  const chapterEntry = useStoryStore((s) => s.chapterEntry);
  const entryAnimated = useStoryStore((s) => s.entryAnimated);

  useEffect(() => {
    void loadRun(PUBLISHED_RUN_DATE);
    void loadScene();
  }, [loadRun, loadScene]);

  useStoryUrl(intro ? null : run);

  // ← → move between chapters (PRODUCT §5), except while a control that uses them has focus.
  useEffect(() => {
    if (intro || !run) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      const { chapter: c, goToChapter } = useStoryStore.getState();
      if (e.key === "ArrowRight") goToChapter(run, c + 1);
      else if (e.key === "ArrowLeft") goToChapter(run, c - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [intro, run]);

  const failed = runStatus === "error" || sceneStatus === "error";
  const ready = run && layout && registry;
  return (
    <>
      <TopBar />
      <div className="scene" role="img" aria-label={t.sceneLabel} data-run-status={runStatus} data-scene-status={sceneStatus}>
        {ready && (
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
            />
          </Suspense>
        )}
      </div>
      {ready && intro && <IntroOverlay run={run} registry={registry} />}
      {ready && !intro && (
        <>
          <StoryPanel chapter={chapter} run={run} registry={registry} />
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
