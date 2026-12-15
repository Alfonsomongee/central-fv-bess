import { useEffect, useState } from "react";
import { NO_INSETS, type FreeAreaInsets } from "./viewOffset";

/** Below this width the tour's text goes under the scene instead of beside it (global.css). */
const SIDE_BY_SIDE_MIN_PX = 768;

function sameInsets(a: FreeAreaInsets, b: FreeAreaInsets): boolean {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}

/** What the top bar, the bottom bar and the tour's text column cover of the scene, in canvas pixels. */
export function measureInsets(doc: Document, viewportWidth: number): FreeAreaInsets {
  // On a phone the scene is its own band between the bars and the text: nothing covers it.
  if (viewportWidth < SIDE_BY_SIDE_MIN_PX) return NO_INSETS;
  const height = (selector: string): number => doc.querySelector<HTMLElement>(selector)?.getBoundingClientRect().height ?? 0;
  const panel = doc.querySelector<HTMLElement>(".story:not(.story--event)");
  return {
    left: viewportWidth >= SIDE_BY_SIDE_MIN_PX ? Math.round(panel?.getBoundingClientRect().width ?? 0) : 0,
    top: Math.round(height(".topbar")),
    right: 0,
    bottom: Math.round(height(".hud")),
  };
}

/**
 * Keeps the insets of the free area up to date while `active`: after layout, on window resize and
 * whenever one of the bars or the column changes size.
 */
export function useFreeAreaInsets(active: boolean, dependency: unknown): FreeAreaInsets {
  const [insets, setInsets] = useState<FreeAreaInsets>(NO_INSETS);
  useEffect(() => {
    if (!active) {
      setInsets((prev) => (sameInsets(prev, NO_INSETS) ? prev : NO_INSETS));
      return undefined;
    }
    const update = (): void => {
      const next = measureInsets(document, window.innerWidth);
      setInsets((prev) => (sameInsets(prev, next) ? prev : next));
    };
    update();
    const observer = new ResizeObserver(update);
    for (const selector of [".topbar", ".hud", ".story"]) {
      const el = document.querySelector(selector);
      if (el) observer.observe(el);
    }
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [active, dependency]);
  return insets;
}
