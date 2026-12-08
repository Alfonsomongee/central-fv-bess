import { create } from "zustand";
import { loadEquipment, type EquipmentCatalogue } from "./equipment";
import { loadLayout, type FieldLayout } from "./layout";
import { loadRegistry, type Registry } from "./registry";

type Status = "idle" | "loading" | "ready" | "error";

interface SceneDataState {
  status: Status;
  layout: FieldLayout | null;
  registry: Registry | null;
  equipment: EquipmentCatalogue | null;
  error: string | null;
  load: () => Promise<void>;
}

/** Layout, registry and equipment catalogue; all must come from the same registry_hash. */
export const useSceneData = create<SceneDataState>()((set, get) => ({
  status: "idle",
  layout: null,
  registry: null,
  equipment: null,
  error: null,
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: null });
    try {
      const [layout, registry, equipment] = await Promise.all([loadLayout(), loadRegistry(), loadEquipment()]);
      if (layout.registryHash !== registry.registryHash || equipment.registryHash !== registry.registryHash) {
        throw new Error("layout.json, equipment.json and registry.json come from different registries");
      }
      set({ status: "ready", layout, registry, equipment });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
