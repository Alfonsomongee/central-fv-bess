/** Lines against a number (seconds, MW), with the reading of each point and cursors shared through `syncKey`. */
import { formatNumber, formatQuantity, type Locale, type Unit } from "@vega/units";
import { useMemo } from "react";
import { strokeWidth } from "@vega/ui-tokens";
import type uPlot from "uplot";
import { ChartFigure, type LineStyle } from "./ChartFigure";
import { CursorPlot } from "./CursorPlot";
import { axisStyle, labelRoom } from "./plotStyle";

export interface ChartLine {
  readonly label: string;
  readonly values: readonly (number | null)[];
  readonly stroke: string;
  readonly line: LineStyle;
}

/** Constant levels to compare with, drawn dashed; the legend names them and the reading of a point leaves them out. */
export interface Levels {
  readonly label: string;
  readonly values: readonly number[];
  readonly stroke: string;
}

const DASH: Readonly<Record<LineStyle, number[]>> = { solid: [], dashed: [6, 4], dotted: [2, 3] };

export interface XAxis {
  readonly values: readonly number[];
  readonly label: string;
  readonly digits: number;
  /** The x of a point, in words. */
  readonly read: (x: number) => string;
}

export function LineChart({
  title,
  unit,
  digits,
  axisDigits = 0,
  x,
  lines,
  levels,
  height,
  hint,
  locale,
  syncKey,
}: {
  /** Memoised by the caller, like `lines` and `levels`: a new object rebuilds the chart. */
  readonly x: XAxis;
  readonly lines: readonly ChartLine[];
  readonly levels?: Levels;
  readonly title: string;
  readonly unit: Unit;
  readonly digits: number;
  readonly axisDigits?: number;
  readonly height: number;
  readonly hint: string;
  readonly locale: Locale;
  readonly syncKey?: string;
}) {
  const data = useMemo<uPlot.AlignedData>(
    () => [
      [...x.values],
      ...lines.map((l) => [...l.values]),
      ...(levels?.values ?? []).map((level) => x.values.map(() => level)),
    ],
    [x, lines, levels],
  );
  const options = useMemo(
    () =>
      ({
        legend: { show: false },
        padding: [8, 12, 0, 0],
        scales: { x: { time: false } },
        axes: [
          {
            ...axisStyle,
            size: 28,
            label: x.label,
            labelFont: axisStyle.font,
            labelSize: 20,
            values: (_u: uPlot, vals: number[]) => vals.map((v) => formatNumber(v, { digits: x.digits, locale })),
          },
          {
            ...axisStyle,
            size: labelRoom(48),
            values: (_u: uPlot, vals: number[]) => vals.map((v) => formatNumber(v, { digits: axisDigits, locale })),
          },
        ],
        series: [
          {},
          ...lines.map((l) => ({
            stroke: l.stroke,
            width: strokeWidth.series,
            points: { show: false },
            dash: DASH[l.line],
          })),
          ...(levels?.values ?? []).map(() => ({
            stroke: levels?.stroke ?? "",
            width: strokeWidth.grid,
            points: { show: false },
            dash: DASH.dashed,
          })),
        ],
      }) satisfies Omit<uPlot.Options, "width" | "height" | "cursor" | "select">,
    [x, lines, levels, axisDigits, locale],
  );
  const readout = (i: number) => {
    const at = x.values[i];
    if (at === undefined) return "";
    const values = lines.flatMap((l) => {
      const v = l.values[i];
      return v === null || v === undefined ? [] : [`${l.label} ${formatQuantity(v, unit, { digits, locale })}`];
    });
    return [x.read(at), ...values].join(", ");
  };
  return (
    <ChartFigure
      title={title}
      unit={unit}
      legend={[
        ...lines,
        ...(levels ? [{ label: levels.label, stroke: levels.stroke, line: "dashed" as const }] : []),
      ]}
    >
      <CursorPlot
        data={data}
        options={options}
        height={height}
        label={title}
        hint={hint}
        readout={readout}
        {...(syncKey ? { syncKey } : {})}
      />
    </ChartFigure>
  );
}
