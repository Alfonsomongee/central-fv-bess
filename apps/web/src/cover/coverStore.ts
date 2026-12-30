/** The day that the visitor plays on the cover. It outlives the page: whoever comes back finds it as it was. */
import { create } from "zustand";
import { atRest, closedAt, type Hold } from "./gesture";
import { loadHoldDay, releaseFromClock, type HoldDay } from "./holdPlans";

/** `/?suelta=20:45` opens the day already sold at that time. */
export const RELEASE_QUERY = "suelta";

interface CoverState {
  readonly day: HoldDay | null;
  readonly failed: boolean;
  /** Null until the plans of the day arrive. */
  readonly hold: Hold | null;
  load: () => Promise<void>;
  /** Changes the state of the gesture; it does nothing before the plans arrive. */
  play: (change: (hold: Hold, day: HoldDay) => Hold) => void;
}

let loading: Promise<void> | null = null;

export const useCoverStore = create<CoverState>()((set, get) => ({
  day: null,
  failed: false,
  hold: null,
  load: () => {
    if (get().day) return Promise.resolve();
    set({ failed: false });
    loading ??= loadHoldDay()
      .then(
        (day) => {
          const release = releaseFromClock(day, new URLSearchParams(window.location.search).get(RELEASE_QUERY));
          const rest = atRest(day);
          set({ day, hold: release === null ? rest : closedAt(rest, day, release) });
        },
        () => {
          set({ failed: true });
        },
      )
      .finally(() => {
        loading = null;
      });
    return loading;
  },
  play: (change) => {
    const { day, hold } = get();
    if (!day || !hold) return;
    const next = change(hold, day);
    if (next !== hold) set({ hold: next });
  },
}));
