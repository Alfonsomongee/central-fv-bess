import { useEffect, useState } from "react";
import { loadGridDemand, type GridDemand } from "../data/redata";
import type { RunData } from "../data/run";

/** REE publishes the real demand every 5 minutes; today's chart re-reads it this often. */
const GRID_REFRESH_MS = 5 * 60 * 1000;

export type GridState =
  | { readonly status: "off" | "loading" | "error"; readonly demand: null }
  | { readonly status: "ready"; readonly demand: GridDemand };

/**
 * Reads the demand of the day of `run`. After calling the returned function nothing is reported:
 * an answer that arrives late belongs to a day that is no longer on screen (A15).
 */
export function readGridDemand(run: RunData, onState: (state: GridState) => void): () => void {
  const request = new AbortController();
  const report = (state: GridState) => {
    if (!request.signal.aborted) onState(state);
  };
  loadGridDemand(run, request.signal).then(
    (demand) => {
      report({ status: "ready", demand });
    },
    () => {
      report({ status: "error", demand: null });
    },
  );
  return () => {
    request.abort();
  };
}

/**
 * Peninsular demand of a real day, read by the browser straight from REData (ADR 0016). `run` is
 * null for the tour's day, which keeps its four trends: it is a 2026 spring day and the chart
 * would add nothing.
 */
export function useGridDemand(run: RunData | null, live: boolean): GridState {
  const [state, setState] = useState<GridState>({ status: "off", demand: null });
  useEffect(() => {
    if (!run) {
      setState({ status: "off", demand: null });
      return;
    }
    // A new version of the same day, or a reading that fails, keeps the last good series on screen.
    const keepOr = (next: GridState) => {
      setState((shown) => (next.status !== "ready" && shown.demand?.date === run.manifest.date ? shown : next));
    };
    keepOr({ status: "loading", demand: null });
    let stop = readGridDemand(run, keepOr);
    const timer = setInterval(() => {
      if (!live || document.visibilityState !== "visible") return;
      stop();
      stop = readGridDemand(run, keepOr);
    }, GRID_REFRESH_MS);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [run, live]);
  return state;
}
