/**
 * A uPlot chart that can be read point by point: a vertical cursor follows the pointer or the arrow keys and
 * a line above the plot gives the values at that point. Charts that share a `syncKey` move their cursors
 * together; with `zoomable`, a drag across the plot narrows the x range for every chart that shares `zoom`.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { strokeWidth } from "@vega/ui-tokens";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { coversAll, nextCursorIndex } from "./cursorNav";
import { crispAxes, redrawWithFont } from "./plotStyle";

export type XRange = readonly [number, number];

/** Off-plot position that hides the cursor (uPlot's own convention). */
const HIDDEN = -10;

export function CursorPlot({
  data,
  options,
  height,
  label,
  hint,
  readout,
  syncKey,
  zoomable = false,
  zoom = null,
  onZoom,
}: {
  data: uPlot.AlignedData;
  /** Memoised by the caller: a new object rebuilds the chart. */
  options: Omit<uPlot.Options, "width" | "height" | "cursor" | "select">;
  height: number;
  label: string;
  hint: string;
  readout: (idx: number) => string;
  syncKey?: string;
  zoomable?: boolean;
  zoom?: XRange | null;
  onZoom?: (range: XRange | null) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onZoomRef = useRef(onZoom);
  onZoomRef.current = onZoom;
  const xs = data[0] as readonly number[];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const interaction: uPlot.Plugin = {
      hooks: {
        setCursor: [
          (u) => {
            const i = u.cursor.idx;
            setIdx(typeof i === "number" && (u.cursor.left ?? HIDDEN) >= 0 ? i : null);
          },
        ],
        setScale: [
          (u, key) => {
            if (key !== "x" || !zoomable) return;
            const min = u.scales.x?.min;
            const max = u.scales.x?.max;
            if (min === undefined || max === undefined) return;
            onZoomRef.current?.(coversAll(min, max, xs) ? null : [min, max]);
          },
        ],
      },
    };
    const plot = new uPlot(
      {
        ...options,
        width: Math.max(260, Math.floor(host.clientWidth)),
        height,
        cursor: {
          x: true,
          y: false,
          points: { size: 7, width: strokeWidth.series },
          drag: zoomable ? { x: true, y: false, setScale: true } : { x: false, y: false, setScale: false },
          ...(syncKey ? { sync: { key: syncKey } } : {}),
        },
        select: { show: zoomable, left: 0, top: 0, width: 0, height: 0 },
        plugins: [...(options.plugins ?? []), crispAxes, interaction],
      },
      data,
      host,
    );
    plotRef.current = plot;
    redrawWithFont(plot);
    const initial = zoomRef.current;
    if (initial) plot.setScale("x", { min: initial[0], max: initial[1] });
    const ro = new ResizeObserver(() => {
      plot.setSize({ width: Math.max(260, Math.floor(host.clientWidth)), height });
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [data, options, height, syncKey, zoomable, xs]);

  // A zoom made in a sibling chart (or the reset button) reaches this one here.
  useEffect(() => {
    const plot = plotRef.current;
    const first = xs[0];
    const last = xs[xs.length - 1];
    if (!plot || !zoomable || first === undefined || last === undefined) return;
    const [min, max] = zoom ?? [first, last];
    const curMin = plot.scales.x?.min;
    const curMax = plot.scales.x?.max;
    if (curMin !== undefined && curMax !== undefined && Math.abs(curMin - min) < 1e-6 && Math.abs(curMax - max) < 1e-6) return;
    plot.setScale("x", { min, max });
  }, [zoom, zoomable, xs]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const plot = plotRef.current;
    if (!plot) return;
    const plots = syncKey ? uPlot.sync(syncKey).plots : [plot];
    if (e.key === "Escape") {
      for (const p of plots) p.setCursor({ left: HIDDEN, top: HIDDEN });
      return;
    }
    let next = nextCursorIndex(plot.cursor.idx ?? null, xs.length, e.key);
    if (next === undefined) return;
    e.preventDefault();
    // Stay inside the visible (possibly zoomed) range.
    const [lo, hi] = plot.series[0]?.idxs ?? [0, xs.length - 1];
    next = Math.min(hi, Math.max(lo, next));
    const x = xs[next];
    if (x === undefined) return;
    // uPlot only shares pointer moves with the synced charts, so a key move is sent to each of them here.
    for (const p of plots) p.setCursor({ left: p.valToPos(x, "x"), top: p.bbox.height / uPlot.pxRatio / 2 });
  };

  return (
    <>
      <p className="year-chart__readout" aria-live="polite">
        {idx === null ? <span className="year-chart__hint">{hint}</span> : readout(idx)}
      </p>
      <div
        className="year-chart__plot"
        ref={hostRef}
        role="group"
        tabIndex={0}
        aria-label={`${label}. ${hint}`}
        onKeyDown={onKeyDown}
      />
    </>
  );
}
