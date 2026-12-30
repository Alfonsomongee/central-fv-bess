import { strokeWidth } from "@vega/ui-tokens";
import { useSyncExternalStore } from "react";
import { snapWidth, watchDensity } from "./pixels";

export type Strokes = Readonly<Record<keyof typeof strokeWidth, number>>;

/** The stroke widths of the drawings in SVG, on whole device pixels of the screen that shows them. */
export function useStrokes(): Strokes {
  const ratio = useSyncExternalStore(
    watchDensity,
    () => window.devicePixelRatio,
    // Markup made without a screen is at one device pixel per pixel.
    () => 1,
  );
  return {
    grid: snapWidth(strokeWidth.grid, ratio),
    series: snapWidth(strokeWidth.series, ratio),
    main: snapWidth(strokeWidth.main, ratio),
    bus: snapWidth(strokeWidth.bus, ratio),
  };
}
