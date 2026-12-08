import { create } from "zustand";
import { loadLayout, type FieldLayout } from "./layout";
import { loadRegistry, type Registry } from "./registry";

type Status = "idle" | "loading" | "ready" | "error";

interface SceneDataState {
  status: Status;
  layout: FieldLayout | null;
  registry: Registry | null;
  error: string | null;
  load: () => Promise<void>;
}

/** Layout and registry for the scene; both must come from the same registry_hash. */
export const useSceneData = create<SceneDataState>()((set, get) => ({
  status: "idle",
  layout: null,
  registry: null,
  error: null,
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: null });
    try {
      const [layout, registry] = await Promise.all([loadLayout(), loadRegistry()]);
      if (layout.registryHash !== registry.registryHash) {
        throw new Error("layout.json and registry.json come from different registries");
      }
      set({ status: "ready", layout, registry });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
