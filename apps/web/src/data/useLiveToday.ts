import { useEffect, useState } from "react";
import { loadLiveIndex, usableRealDay, type LiveIndex, type LiveRunEntry } from "./live";
import { useSceneData } from "./sceneData";
import { useTopologyStore } from "./topology";

export type LiveTodayState =
  | { readonly status: "pending" }
  | { readonly status: "off" }
  | { readonly status: "live"; readonly entry: LiveRunEntry; readonly generatedUtc: string };

/** One index request per page load: the run behind it changes once an hour at most. */
let indexPromise: Promise<LiveIndex> | null = null;

/**
 * Whether the intro can show today's run (ADR 0015): the live index lists it and it was computed
 * with the registry and topology this build has loaded. Anything else (no network, an old index,
 * another registry) is `off`, and the intro shows the published extreme day instead.
 */
export function useLiveToday(enabled: boolean): LiveTodayState {
  const registry = useSceneData((s) => s.registry);
  const sceneStatus = useSceneData((s) => s.status);
  const topology = useTopologyStore((s) => s.topology);
  const topoStatus = useTopologyStore((s) => s.status);
  const loadTopology = useTopologyStore((s) => s.load);
  const [index, setIndex] = useState<LiveIndex | null | "error">(null);

  useEffect(() => {
    if (!enabled) return;
    void loadTopology();
    let alive = true;
    indexPromise ??= loadLiveIndex();
    indexPromise.then(
      (idx) => {
        if (alive) setIndex(idx);
      },
      () => {
        indexPromise = null;
        if (alive) setIndex("error");
      },
    );
    return () => {
      alive = false;
    };
  }, [enabled, loadTopology]);

  if (!enabled || index === "error" || sceneStatus === "error" || topoStatus === "error") return { status: "off" };
  if (index === null || registry === null || topology === null) return { status: "pending" };
  const entry = usableRealDay(index, "today", registry.registryHash, topology.topologyHash);
  return entry ? { status: "live", entry, generatedUtc: index.generatedUtc } : { status: "off" };
}
