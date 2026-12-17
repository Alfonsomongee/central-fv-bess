/** The year's simulation (`runs/year.json`), read once when the tour reaches its closing. */
import { create } from "zustand";
import { loadYear, type YearData } from "./year";

interface YearState {
  status: "idle" | "loading" | "ready" | "error";
  year: YearData | null;
  error: string | null;
  load: () => Promise<void>;
}

export const useYearStore = create<YearState>()((set, get) => ({
  status: "idle",
  year: null,
  error: null,
  load: async () => {
    const { status } = get();
    if (status === "loading" || status === "ready") return;
    set({ status: "loading", error: null });
    try {
      set({ year: await loadYear(), status: "ready", error: null });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
