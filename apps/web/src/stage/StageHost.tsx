/** The canvas of the visit in a page. What the page wants to see comes in; who wants to steer gets the director. */
import { useEffect, useRef, useState } from "react";
import type { FieldLayout } from "../data/layout";
import type { Registry } from "../data/registry";
import type { FreeAreaInsets } from "../scene/viewOffset";
import type { Shot } from "./camera/Rig";
import { theDirector, type Director, type DirectorEvents } from "./Director";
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
  /** On the cover the scene stays alive for longer. */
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
  readonly onDirector: (director: Director | null) => void;
}

const wantsWebGL = (): boolean => new URLSearchParams(window.location.search).get("gpu") === "webgl";

export function StageHost(props: StageHostProps) {
  const { layout, registry, quality, camera, keyboardLabel, onDirector } = props;
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [director, setDirector] = useState<Director | null>(null);
  /** Times that the graphics device has gone away: the first one the scene starts again. */
  const [losses, setLosses] = useState(0);
  const [failure, setFailure] = useState<unknown>(null);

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
              if (losses === 0) setLosses(1);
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
  }, [layout, registry, quality, losses]);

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
  return <div className="scene__host" ref={host} />;
}
