import { color } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale, type Unit } from "@vega/units";
import { useMemo } from "react";
import uPlot from "uplot";
import { CursorPlot, type XRange } from "./CursorPlot";
import { dayLabel } from "./format";
import { axisStyle, yearAreaFill } from "./plotStyle";

const CHART_HEIGHT = 190;
/** Seconds in the shortest month, the tick step below which the x axis names the day. */
const MONTH_S = 28 * 86400;

export interface Line {
  readonly label: string;
  readonly values: Float64Array;
  readonly stroke: string;
  readonly dash?: number[];
}

export function YearChart({
  title,
  unit,
  digits,
  xs,
  lines,
  band,
  threshold,
  locale,
  hint,
  zoom,
  onZoom,
}: {
  title: string;
  unit: Unit;
  digits: number;
  xs: number[];
  lines: readonly Line[];
  band?: readonly [number, number];
  threshold?: { readonly value: number; readonly label: string };
  locale: Locale;
  hint: string;
  zoom: XRange | null;
  onZoom: (range: XRange | null) => void;
}) {
  const data = useMemo<uPlot.AlignedData>(() => [xs, ...lines.map((l) => Array.from(l.values))], [xs, lines]);
  const options = useMemo(() => {
    const thresholdPlugin: uPlot.Plugin = {
      hooks: {
        draw: [
          (u) => {
            if (!threshold) return;
            const y = u.valToPos(threshold.value, "y", true);
            const ctx = u.ctx;
            ctx.save();
            ctx.strokeStyle = color.textPrimary;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(u.bbox.left, y);
            ctx.lineTo(u.bbox.left + u.bbox.width, y);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    };
    return {
      legend: { show: false },
      padding: [8, 12, 0, 0],
      tzDate: (ts: number) => uPlot.tzDate(new Date(ts * 1000), "UTC"),
      scales: { x: { time: true } },
      axes: [
        {
          ...axisStyle,
          // Months over the whole year; day and month once a zoom brings the ticks closer than a month.
          values: (_u: uPlot, vals: number[]) => {
            const step = vals.length > 1 ? Math.abs((vals[1] ?? 0) - (vals[0] ?? 0)) : Infinity;
            const fmt = new Intl.DateTimeFormat(
              locale,
              step < MONTH_S ? { day: "numeric", month: "short", timeZone: "UTC" } : { month: "short", timeZone: "UTC" },
            );
            return vals.map((v) => fmt.format(new Date(v * 1000)));
          },
        },
        {
          ...axisStyle,
          size: 56,
          values: (_u: uPlot, vals: number[]) => vals.map((v) => formatNumber(v, { digits: 0, locale })),
        },
      ],
      series: [
        {},
        ...lines.map((l, idx) => ({
          stroke: l.stroke,
          width: idx === lines.length - 1 || lines.length === 1 ? 1.4 : 1.1,
          ...(!band && (l.stroke === color.textPrimary || lines.length === 1) ? { fill: yearAreaFill } : {}),
          ...(l.dash ? { dash: l.dash } : {}),
          points: { show: false },
        })),
      ],
      ...(band ? { bands: [{ series: [band[1] + 1, band[0] + 1] as [number, number], fill: color.trendShade }] } : {}),
      plugins: [thresholdPlugin],
    } satisfies Omit<uPlot.Options, "width" | "height" | "cursor" | "select">;
  }, [lines, band, threshold, locale]);

  const readout = (i: number) => {
    const x = xs[i];
    const parts: string[] = x === undefined ? [] : [dayLabel(x, locale)];
    const val = (line: Line | undefined) => line?.values[i];
    lines.forEach((l, li) => {
      if (band && li === band[0]) return;
      if (band && li === band[1]) {
        const lo = val(lines[band[0]]);
        const hi = val(l);
        if (lo !== undefined && hi !== undefined) {
          parts.push(`${l.label} ${formatNumber(lo, { digits, locale })} – ${formatQuantity(hi, unit, { digits, locale })}`);
        }
        return;
      }
      const v = val(l);
      if (v !== undefined) parts.push(`${l.label} ${formatQuantity(v, unit, { digits, locale })}`);
    });
    return parts.join(" · ");
  };

  return (
    <figure className="year-chart">
      <figcaption className="year-chart__title">
        {title} <span className="year-chart__unit">({unit})</span>
      </figcaption>
      <ul className="year-chart__legend">
        {lines
          .filter((_, i) => !band || i !== band[0])
          .map((l) => (
            <li key={l.label}>
              <span
                className="year-chart__swatch"
                style={{ borderTopColor: l.stroke, borderTopStyle: l.dash ? "dashed" : "solid" }}
              />
              {l.label}
            </li>
          ))}
        {threshold && (
          <li>
            <span className="year-chart__swatch" style={{ borderTopColor: color.textPrimary, borderTopStyle: "dashed" }} />
            {threshold.label} · {formatQuantity(threshold.value, unit, { digits, locale })}
          </li>
        )}
      </ul>
      <CursorPlot
        data={data}
        options={options}
        height={CHART_HEIGHT}
        label={title}
        hint={hint}
        readout={readout}
        syncKey="vega-year-days"
        zoomable
        zoom={zoom}
        onZoom={onZoom}
      />
    </figure>
  );
}
