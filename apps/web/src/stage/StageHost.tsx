/** The canvas of the visit in a page. What the page wants to see comes in; who wants to steer gets the director. */
import { useEffect, useRef, useState } from "react";
import type { FieldLayout } from "../data/layout";
import type { Registry } from "../data/registry";
import { useMessages } from "../i18n";
import { sceneGivenUp } from "../scene/capability";
import type { FreeAreaInsets } from "../scene/viewOffset";
import { prefersReducedMotion } from "../story/storyStore";
import type { Shot } from "./camera/Rig";
import { dismissDirector, theDirector, type Director, type DirectorEvents } from "./Director";
import type { StageQuality } from "./levels";
import { LIFE } from "./look";
import type { StageView } from "./view";

export interface StageCamera {
  readonly shot: Shot;
  /** Changes every time the page asks for the shot again. */
  readonly entry: string;
  readonly fly: boolean;
  /** Seconds of the flight, where the film sets them. */
  readonly flightS?: number;
  /** On the cover and in «Hoy» the scene stays alive for longer, and there is a button to stop it. */
  readonly living: boolean;
  readonly insets: FreeAreaInsets;
}

export interface StageHostProps extends DirectorEvents {
  readonly layout: FieldLayout;
  readonly registry: Registry;
  readonly quality: StageQuality;
  readonly camera: StageCamera;
  /** The picture of this moment; asked for again after each `director.refresh()`. */
  readonly view: () => StageView;
  /** Name of the scene for the keyboard; null where the arrows do not move it. */
  readonly keyboardLabel: string | null;
  /** The film has its own button to stop. */
  readonly filming?: boolean;
  /** Covered by the page: ready, and still. */
  readonly asleep?: boolean;
  readonly onDirector: (director: Director | null) => void;
}

/** Times that the graphics device has gone away in this visit: the first one the scene starts again. */
let losses = 0;

const wantsWebGL = (): boolean => new URLSearchParams(window.location.search).get("gpu") === "webgl";

export function StageHost(props: StageHostProps) {
  const { layout, registry, quality, camera, keyboardLabel, onDirector } = props;
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [director, setDirector] = useState<Director | null>(null);
  /** Changes to ask for another director after a loss. */
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<unknown>(null);
  const [still, setStill] = useState(false);
  const t = useMessages();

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
              latest.current.onReady();
            },
            onFurnished: () => {
              latest.current.onFurnished();
            },
            onPick: (id) => {
              latest.current.onPick(id);
            },
            onLost: () => {
              losses += 1;
              if (losses === 1) setAttempt((n) => n + 1);
              else latest.current.onLost();
            },
            onSlow: () => {
              latest.current.onSlow();
            },
            onScroll: (e) => latest.current.onScroll(e),
            ...(latest.current.onHover ? { onHover: (p) => latest.current.onHover?.(p) } : {}),
            ...(latest.current.fixed ? { fixed: true } : {}),
          },
          () => latest.current.view(),
        );
        d.rig.setInsets(latest.current.camera.insets);
        d.show(latest.current.camera.shot, false);
        await d.start();
        if (left()) return;
        setStill(d.still);
        setDirector(d);
      })
      .catch((e: unknown) => {
        if (!left()) setFailure(e);
      });
    return () => {
      gone = true;
      setDirector(null);
      mine?.detach();
      if (sceneGivenUp()) dismissDirector();
    };
  }, [layout, registry, quality, attempt]);

  useEffect(() => {
    onDirector(director);
  }, [director, onDirector]);

  useEffect(() => {
    if (!director) return;
    director.rig.setInsets(camera.insets);
    director.live();
  }, [director, camera.insets]);

  // Only a new entry moves the camera: the shot can be recomputed with the same content.
  const shownEntry = useRef<string | null>(null);
  const entryKey = `${camera.entry}:${String(camera.living)}`;
  useEffect(() => {
    if (!director) return;
    if (shownEntry.current !== null && shownEntry.current !== entryKey) {
      const { shot, fly, flightS } = latest.current.camera;
      director.show(shot, fly, flightS);
    }
    shownEntry.current = entryKey;
    director.live(latest.current.camera.living ? LIFE.coverSeconds : LIFE.seconds);
  }, [director, entryKey]);

  const asleep = props.asleep === true;
  useEffect(() => {
    if (!director) return undefined;
    director.asleep = asleep;
    // The next page finds it awake.
    return () => {
      director.asleep = false;
    };
  }, [director, asleep]);

  // Who asks for the film wants to see it move.
  const filming = props.filming === true;
  useEffect(() => {
    if (!director || !filming) return;
    director.still = false;
    setStill(false);
  }, [director, filming]);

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
    <>
      <div className="scene__host" ref={host} />
      {director && (camera.living || still) && !filming && !prefersReducedMotion() && (
        <button
          type="button"
          className="scene__still"
          onClick={() => {
            director.still = !still;
            setStill(!still);
          }}
        >
          {still ? t.sceneMove : t.sceneStill}
        </button>
      )}
    </>
  );
}
