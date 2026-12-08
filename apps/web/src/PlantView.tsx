import { Canvas } from "@react-three/fiber";
import { color } from "@vega/ui-tokens";
import { useEffect } from "react";
import { PUBLISHED_RUN_DATE } from "./data/run";
import { useRunStore } from "./data/store";
import { useDocumentLocale, useMessages } from "./i18n";
import { TopBar } from "./TopBar";

/** Main view `/planta` (PRODUCT §5). The scene itself arrives in W2-6. */
export function PlantView() {
  const t = useMessages();
  useDocumentLocale();
  const status = useRunStore((s) => s.status);
  const load = useRunStore((s) => s.load);

  useEffect(() => {
    void load(PUBLISHED_RUN_DATE);
  }, [load]);

  return (
    <>
      <TopBar />
      <div className="scene" role="img" aria-label={t.sceneLabel} data-run-status={status}>
        <Canvas>
          <color attach="background" args={[color.sceneBg]} />
        </Canvas>
      </div>
      {status === "error" && (
        <p className="run-error" role="alert">
          {t.runLoadError}
        </p>
      )}
    </>
  );
}
