import { Canvas } from "@react-three/fiber";
import { color } from "@vega/ui-tokens";
import { useDocumentLocale, useMessages } from "./i18n";
import { TopBar } from "./TopBar";

/** Main view `/planta` (PRODUCT §5). The scene itself arrives in W2-6. */
export function PlantView() {
  const t = useMessages();
  useDocumentLocale();
  return (
    <>
      <TopBar />
      <div className="scene" role="img" aria-label={t.sceneLabel}>
        <Canvas>
          <color attach="background" args={[color.sceneBg]} />
        </Canvas>
      </div>
    </>
  );
}
