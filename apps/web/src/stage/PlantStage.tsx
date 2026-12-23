/** The scene in a page: tells the director what instant, what shot and what selection the page wants. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldLayout, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, subscribePlayhead } from "../data/store";
import { useEventStore } from "../data/event";
import type { FreeAreaInsets } from "../scene/viewOffset";
import { counterfactualActive, useStoryStore } from "../story/storyStore";
import { loadStageAssets } from "./assets";
import type { Shot } from "./camera/Rig";
import type { Vec3 } from "./camera/path";
import { theDirector, type Director, type StageQuality } from "./Director";
import { eventEnergy } from "./eventEnergy";
import { LIFE } from "./look";
import { airFromSunlight, stageView, type PlantRatings, type StageView } from "./view";

export interface StageCamera {
  readonly shot: Shot;
  /** Changes every time the page asks for the shot again. */
  readonly entry: number;
  readonly fly: boolean;
  /** On the cover the scene stays alive for longer. */
  readonly living: boolean;
  readonly insets: FreeAreaInsets;
  readonly subject: { readonly point: Vec3; readonly text: string } | null;
}

export interface PlantStageProps {
  readonly layout: FieldLayout;
  readonly registry: Registry;
  readonly run: RunData;
  readonly quality: StageQuality;
  readonly camera: StageCamera;
  readonly selection: readonly Rect[];
  readonly isEventChapter: boolean;
  readonly cutawayBlockId: string | null;
  readonly onPick: (id: string | null) => void;
  /** Name of the scene for the keyboard; null where the arrows do not move it. */
  readonly keyboardLabel: string | null;
  readonly onFrameReady: () => void;
  readonly onContextLost: () => void;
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

const wantsWebGL = (): boolean => new URLSearchParams(window.location.search).get("gpu") === "webgl";

export function PlantStage(props: PlantStageProps) {
  const { layout, registry, run, quality, camera, selection, isEventChapter, cutawayBlockId, keyboardLabel } = props;
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [director, setDirector] = useState<Director | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const withoutBattery = useStoryStore(counterfactualActive);
  const ratings = useMemo(() => plantRatings(registry), [registry]);
  const air = useMemo(() => airFromSunlight(run), [run]);

  const view = useRef<() => StageView>(() => stageView(run, getPlayhead(), ratings, air));
  view.current = () => {
    const now = stageView(run, getPlayhead(), ratings, air, withoutBattery);
    const energy = isEventChapter ? eventEnergy(useEventStore.getState(), ratings, now.energy) : null;
    return energy ? { ...now, energy } : now;
  };

  useEffect(() => {
    let gone = false;
    const left = (): boolean => gone;
    let mine: Director | null = null;
    theDirector({ layout, registry, quality, forceWebGL: wantsWebGL() })
      .then(async (d) => {
        if (left() || !host.current) return;
        mine = d;
        d.attach(
          host.current,
          {
            onReady: () => {
              latest.current.onFrameReady();
            },
            onPick: (id) => {
              latest.current.onPick(id);
            },
            onLost: () => {
              latest.current.onContextLost();
            },
            onFrame: (rig) => {
              const el = label.current;
              const subject = latest.current.camera.subject;
              if (!el) return;
              const at = subject ? rig.toScreen(subject.point) : null;
              el.style.visibility = at ? "visible" : "hidden";
              if (at) el.style.transform = `translate(${String(Math.round(at[0]))}px, ${String(Math.round(at[1]))}px) translate(-50%, -100%)`;
            },
          },
          () => view.current(),
        );
        d.rig.setInsets(latest.current.camera.insets);
        d.show(latest.current.camera.shot, false);
        await d.start();
        if (!left()) setDirector(d);
      })
      .catch((e: unknown) => {
        if (!left()) setFailure(e);
      });
    return () => {
      gone = true;
      setDirector(null);
      mine?.detach();
    };
  }, [layout, registry, quality]);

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
  }, [director, isEventChapter, run, ratings, air, withoutBattery]);

  useEffect(() => {
    if (!director) return;
    director.rig.setInsets(camera.insets);
    director.live();
  }, [director, camera.insets]);

  // Only a new entry moves the camera: the shot can be recomputed with the same content.
  const shownEntry = useRef<string | null>(null);
  const entryKey = `${String(camera.entry)}:${String(camera.living)}`;
  useEffect(() => {
    if (!director) return;
    if (shownEntry.current !== null && shownEntry.current !== entryKey) director.show(latest.current.camera.shot, latest.current.camera.fly);
    shownEntry.current = entryKey;
    director.live(latest.current.camera.living ? LIFE.coverSeconds : LIFE.seconds);
  }, [director, entryKey]);

  useEffect(() => {
    director?.select(selection);
  }, [director, selection]);

  useEffect(() => {
    if (!director) return;
    const block = layout.bessBlocks.find((b) => b.id === cutawayBlockId) ?? null;
    director.open(block).catch(() => undefined);
  }, [director, layout, cutawayBlockId]);

  useEffect(() => {
    if (!director || keyboardLabel === null) return undefined;
    const el = director.canvas;
    const attributes = { tabindex: "0", role: "application", "aria-label": keyboardLabel };
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    director.rig.controls.listenToKeyEvents(el);
    return () => {
      director.rig.controls.stopListenToKeyEvents();
      for (const name of Object.keys(attributes)) el.removeAttribute(name);
    };
  }, [director, keyboardLabel]);

  if (failure !== null) throw failure instanceof Error ? failure : new Error("The scene could not start");
  return (
    <div className="scene__host" ref={host}>
      {camera.subject && (
        <span className="scene-label" data-testid="subject-label" ref={label} style={{ visibility: "hidden" }}>
          {camera.subject.text}
        </span>
      )}
    </div>
  );
}
