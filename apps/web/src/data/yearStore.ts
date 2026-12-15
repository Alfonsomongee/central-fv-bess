/** The year's simulation (`runs/year.json`), read once when the tour reaches its closing. */
import { create } from "zustand";
import { loadYear, type YearData } from "./year";

interface YearState {
  status: "idle" | "loading" | "ready" | "error";
  year: YearData | null;
  load: () => Promise<void>;
}

export const useYearStore = create<YearState>()((set, get) => ({
  status: "idle",
  year: null,
  load: async () => {
    const { status } = get();
    if (status === "loading" || status === "ready") return;
    set({ status: "loading" });
    try {
      set({ year: await loadYear(), status: "ready" });
    } catch {
      set({ status: "error" });
    }
  },
}));
