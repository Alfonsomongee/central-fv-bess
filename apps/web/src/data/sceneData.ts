import { create } from "zustand";
import { loadEquipment, type EquipmentCatalogue } from "./equipment";
import { loadLayout, type FieldLayout } from "./layout";
import { loadRegistry, type Registry } from "./registry";

type Status = "idle" | "loading" | "ready" | "error";

interface SceneDataState {
  status: Status;
  registryStatus: Status;
  layout: FieldLayout | null;
  registry: Registry | null;
  equipment: EquipmentCatalogue | null;
  error: string | null;
  loadRegistryOnly: () => Promise<void>;
  load: () => Promise<void>;
}

/** Layout, registry and equipment catalogue; all must come from the same registry_hash. */
export const useSceneData = create<SceneDataState>()((set, get) => ({
  status: "idle",
  registryStatus: "idle",
  layout: null,
  registry: null,
  equipment: null,
  error: null,
  loadRegistryOnly: async () => {
    const { registryStatus, registry } = get();
    if (registryStatus === "loading" || registryStatus === "ready" || registry !== null) return;
    set({ registryStatus: "loading", error: null });
    try {
      const loaded = await loadRegistry();
      set({ registry: loaded, registryStatus: "ready" });
    } catch (e) {
      set({ registryStatus: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    const existingRegistry = get().registry;
    set({
      status: "loading",
      registryStatus: existingRegistry ? "ready" : "loading",
      error: null,
    });
    try {
      // The figures of a page need the registry alone: it stays when the plan of the plant cannot be read.
      const reading = existingRegistry
        ? Promise.resolve(existingRegistry)
        : loadRegistry().then((registry) => {
            set({ registry, registryStatus: "ready" });
            return registry;
          });
      const settled = Promise.allSettled([reading]);
      const [layout, registry, equipment] = await Promise.all([loadLayout(), reading, loadEquipment()]).catch(async (e: unknown) => {
        await settled;
        throw e;
      });
      if (layout.registryHash !== registry.registryHash || equipment.registryHash !== registry.registryHash) {
        throw new Error("layout.json, equipment.json and registry.json come from different registries");
      }
      set({ status: "ready", layout, equipment });
    } catch (e) {
      set({
        status: "error",
        ...(get().registry === null ? { registryStatus: "error" as const } : {}),
        error: e instanceof Error ? e.message : String(e),
      });
    }
  },
}));
