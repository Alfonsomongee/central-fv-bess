/** The scene of a simulated day: tells the stage what instant, what shot and what selection the page wants. */
import { useEffect, useMemo, useState } from "react";
import type { PublishedAir } from "../data/dayAir";
import { useEventStore } from "../data/event";
import type { FieldLayout, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, subscribePlayhead } from "../data/store";
import { airOfDay } from "./air";
import { loadStageAssets } from "./assets";
import type { GiveUp } from "../scene/capability";
import type { Director } from "./Director";
import type { StageQuality } from "./levels";
import { eventEnergy } from "./eventEnergy";
import { StageHost, type StageCamera } from "./StageHost";
import { stageView, type BatteryPlan, type PlantRatings, type StageView } from "./view";

export interface PlantStageProps {
  readonly layout: FieldLayout;
  readonly registry: Registry;
  readonly run: RunData;
  /** Air of the day of the run, where it was published. */
  readonly air: PublishedAir | null;
  readonly quality: StageQuality;
  readonly camera: StageCamera;
  readonly selection: readonly Rect[];
  readonly isEventChapter: boolean;
  readonly battery: BatteryPlan;
  /** The part of the field that is thrown away begins at the far side, as on the cover. */
  readonly lostFromAfar?: boolean;
  /** Something of the page covers the whole scene: it is ready, and draws nothing. */
  readonly asleep?: boolean;
  readonly cutawayBlockId: string | null;
  readonly onPick: (id: string | null) => void;
  readonly onScroll: (e: WheelEvent) => boolean;
  /** The page scrolls with the wheel and the camera belongs to it. */
  readonly fixed?: boolean;
  readonly filming?: boolean;
  readonly keyboardLabel: string | null;
  readonly onFrameReady: () => void;
  readonly onFurnished: () => void;
  /** The scene cannot go on here. */
  readonly onGiveUp: (reason: GiveUp) => void;
}

/** Starts the downloads of the scene before there is a page to put it in. */
export function preloadStage(): void {
  loadStageAssets().catch(() => undefined);
}

export function plantRatings(registry: Registry): PlantRatings {
  return {
    pvMw: registryNumber(registry, "pv.ac_power_mw"),
    bessMw: registryNumber(registry, "bess.power_mw"),
    exportMw: registryNumber(registry, "poi.access_capacity_mw"),
    latitudeDeg: registryNumber(registry, "site.latitude_deg"),
    longitudeDeg: registryNumber(registry, "site.longitude_deg"),
  };
}

export function PlantStage(props: PlantStageProps) {
  const { layout, registry, run, selection, isEventChapter, cutawayBlockId, battery, lostFromAfar = false } = props;
  const [director, setDirector] = useState<Director | null>(null);
  const ratings = useMemo(() => plantRatings(registry), [registry]);
  const air = useMemo(() => airOfDay(run, props.air), [run, props.air]);

  const view = (): StageView => {
    const now = stageView(run, getPlayhead(), ratings, air, battery);
    if (lostFromAfar) return { ...now, lostFromAfar };
    const energy = isEventChapter ? eventEnergy(useEventStore.getState(), ratings, now.energy) : null;
    return energy ? { ...now, energy } : now;
  };

  useEffect(() => {
    if (!director) return undefined;
    const refresh = () => {
      director.refresh();
    };
    const stops = [subscribePlayhead(refresh), ...(isEventChapter ? [useEventStore.subscribe(refresh)] : [])];
    refresh();
    director.live();
    return () => {
      for (const stop of stops) stop();
    };
  }, [director, isEventChapter, run, ratings, air, battery, lostFromAfar]);

  useEffect(() => {
    director?.select(selection);
  }, [director, selection]);

  useEffect(() => {
    if (!director) return;
    const block = layout.bessBlocks.find((b) => b.id === cutawayBlockId) ?? null;
    director.open(block).catch(() => undefined);
  }, [director, layout, cutawayBlockId]);

  return (
    <StageHost
      layout={layout}
      registry={registry}
      quality={props.quality}
      camera={props.camera}
      view={view}
      {...(props.fixed ? { fixed: true } : {})}
      {...(props.filming ? { filming: true } : {})}
      {...(props.asleep ? { asleep: true } : {})}
      keyboardLabel={props.keyboardLabel}
      onDirector={setDirector}
      onReady={props.onFrameReady}
      onFurnished={props.onFurnished}
      onPick={props.onPick}
      onScroll={props.onScroll}
      onLost={() => {
        props.onGiveUp("lost");
      }}
      onSlow={() => {
        props.onGiveUp("slow");
      }}
    />
  );
}
