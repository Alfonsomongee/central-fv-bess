import { color, fontFamily, fontSize } from "@vega/ui-tokens";
import { useLayoutEffect, useRef, useState } from "react";
import { useStrokes } from "../draw/useStrokes";
import { nextCursorIndex } from "./cursorNav";

export interface BarPair {
  readonly id: string;
  /** Short name under the pair. */
  readonly tick: string;
  /** Light bar. */
  readonly first: number;
  /** Dim bar. */
  readonly second: number;
  /** The figures of the pair, in words. */
  readonly detail: string;
}

const FIRST_WIDTH = 720;
const HEIGHT = 280;
const PAD = { top: 20, right: 8, bottom: 26, left: 8 };
/** Room that a name under the axis needs so as not to touch the next one. */
const TICK_WIDTH = 44;
const MAX_BAR_WIDTH = 36;

/**
 * Grouped bars, one pair per period, drawn at the width they have on screen so that the names under the axis
 * keep their size on a phone. A line at the height of the tallest bar, with its value, gives the scale; the
 * table next to the chart stays as the exact source. Pointing at a pair, or moving to it with the arrow
 * keys, lights it and gives its figures in the line under the chart.
 */
export function PairedBars({
  pairs,
  firstLabel,
  secondLabel,
  hint,
  label,
  format,
  fills = [color.textPrimary, color.controlRoomNormal],
}: {
  pairs: readonly BarPair[];
  firstLabel: string;
  secondLabel: string;
  hint: string;
  label: string;
  /** Writes a value with its unit, for the scale. */
  format: (value: number) => string;
  /** Colours of the two bars; ink and grey when they are not entities of the plant. */
  fills?: readonly [string, string];
}) {
  const [active, setActive] = useState<number | null>(null);
  const groups = useRef(new Map<number, SVGGElement>());
  const figureRef = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState(FIRST_WIDTH);
  const line = useStrokes();
  useLayoutEffect(() => {
    const figure = figureRef.current;
    if (!figure) return;
    const measure = () => {
      if (figure.clientWidth > 0) setWidth(figure.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(figure);
    return () => {
      observer.disconnect();
    };
  }, []);
  const max = Math.max(1, ...pairs.flatMap((p) => [p.first, p.second]));
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, pairs.length);
  const barW = Math.min(MAX_BAR_WIDTH, Math.max(2, slot * 0.34));
  const tickStep = Math.max(1, Math.ceil(TICK_WIDTH / slot));
  const barHeight = (v: number) => (Math.max(0, v) / max) * plotH;
  const baseline = PAD.top + plotH;
  const current = active === null ? null : (pairs[active] ?? null);
  return (
    <figure className="year-bars" ref={figureRef}>
      <svg width={width} height={HEIGHT} role="group" aria-label={label}>
        <line x1={PAD.left} x2={width - PAD.right} y1={baseline} y2={baseline} stroke={color.line} strokeWidth={line.grid} shapeRendering="crispEdges" />
        <line x1={PAD.left} x2={width - PAD.right} y1={PAD.top} y2={PAD.top} stroke={color.line} strokeWidth={line.grid} strokeDasharray="4 4" shapeRendering="crispEdges" />
        <text x={PAD.left} y={PAD.top - 6} fontSize={fontSize.xs} fill={color.textSecondary} fontFamily={fontFamily.sans} data-testid="bars-scale">
          {format(max)}
        </text>
        {pairs.map((pair, i) => {
          const x0 = PAD.left + i * slot + (slot - 2 * barW - 2) / 2;
          const dim = active !== null && active !== i;
          return (
            <g
              key={pair.id}
              ref={(el) => {
                if (el) groups.current.set(i, el);
                else groups.current.delete(i);
              }}
              className={dim ? "year-bars__pair year-bars__pair--dim" : "year-bars__pair"}
              tabIndex={i === (active ?? pairs.length - 1) ? 0 : -1}
              role="img"
              aria-label={pair.detail}
              onMouseEnter={() => {
                setActive(i);
              }}
              onMouseLeave={() => {
                setActive(null);
              }}
              onFocus={() => {
                setActive(i);
              }}
              onBlur={() => {
                setActive(null);
              }}
              onKeyDown={(e) => {
                const next = nextCursorIndex(i, pairs.length, e.key);
                if (next === undefined) return;
                e.preventDefault();
                groups.current.get(next)?.focus();
              }}
            >
              <rect className="year-bars__hit" x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} />
              {/* The edges of the bars on whole pixels: with fractions they get a pale column each side. */}
              <g shapeRendering="crispEdges">
                <rect x={x0} y={baseline - barHeight(pair.first)} width={barW} height={barHeight(pair.first)} fill={fills[0]} />
                <rect
                  x={x0 + barW + 2}
                  y={baseline - barHeight(pair.second)}
                  width={barW}
                  height={barHeight(pair.second)}
                  fill={fills[1]}
                />
              </g>
              {i % tickStep === 0 && (
                <text
                  x={PAD.left + i * slot + slot / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  fontSize={fontSize.xs}
                  fill={active === i ? color.textPrimary : color.textSecondary}
                  fontFamily={fontFamily.sans}
                >
                  {pair.tick}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="year-bars__legend">
        <span className="year-bars__key" style={{ "--swatch": fills[0] }}>{firstLabel}</span>
        <span className="year-bars__key" style={{ "--swatch": fills[1] }}>{secondLabel}</span>
      </figcaption>
      <p className="year-chart__readout" aria-live="polite">
        {current === null ? <span className="year-chart__hint">{hint}</span> : current.detail}
      </p>
    </figure>
  );
}
