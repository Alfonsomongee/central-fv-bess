import { Suspense, useEffect } from "react";
import { PUBLISHED_RUN_DATE, stepFromLocalTime, type RunData } from "./data/run";
import { useSceneData } from "./data/sceneData";
import { useRunStore, valueAt } from "./data/store";
import { useDocumentLocale, useMessages } from "./i18n";
import { PlantScene } from "./scene/PlantScene";
import { TopBar } from "./TopBar";

/**
 * Until the timeline arrives (W2-7), the scene opens at the chapter with the sun highest, so
 * the first view shows the trackers working.
 */
function brightestChapterStep(run: RunData): number {
  let best = 0;
  let bestEl = -Infinity;
  for (const hhmm of Object.values(run.manifest.chapters)) {
    const step = stepFromLocalTime(run, hhmm);
    if (step < 0) continue;
    const el = valueAt(run, "solar_elevation_deg", step);
    if (el > bestEl) {
      bestEl = el;
      best = step;
    }
  }
  return best;
}

/** Main view `/planta` (PRODUCT §5). */
export function PlantView() {
  const t = useMessages();
  useDocumentLocale();
  const runStatus = useRunStore((s) => s.status);
  const run = useRunStore((s) => s.run);
  const step = useRunStore((s) => s.step);
  const loadRun = useRunStore((s) => s.load);
  const setStep = useRunStore((s) => s.setStep);
  const sceneStatus = useSceneData((s) => s.status);
  const layout = useSceneData((s) => s.layout);
  const registry = useSceneData((s) => s.registry);
  const loadScene = useSceneData((s) => s.load);

  useEffect(() => {
    void loadRun(PUBLISHED_RUN_DATE);
    void loadScene();
  }, [loadRun, loadScene]);

  useEffect(() => {
    if (run && step === 0) setStep(brightestChapterStep(run));
  }, [run, step, setStep]);

  const failed = runStatus === "error" || sceneStatus === "error";
  return (
    <>
      <TopBar />
      <div className="scene" role="img" aria-label={t.sceneLabel} data-run-status={runStatus} data-scene-status={sceneStatus}>
        {run && layout && registry && (
          <Suspense fallback={null}>
            <PlantScene layout={layout} registry={registry} run={run} step={step} />
          </Suspense>
        )}
      </div>
      {failed && (
        <p className="run-error" role="alert">
          {t.runLoadError}
        </p>
      )}
    </>
  );
}
