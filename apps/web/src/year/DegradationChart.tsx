import { color, strokeWidth } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useMemo } from "react";
import type uPlot from "uplot";
import type { YearDegradationPoint } from "../data/year";
import { ChartFigure } from "../charts/ChartFigure";
import { CursorPlot } from "../charts/CursorPlot";
import { axisStyle, labelRoom, paddedRange } from "../charts/plotStyle";

export function DegradationChart({
  title,
  seriesLabel,
  points,
  locale,
  hint,
  labels,
}: {
  title: string;
  seriesLabel: string;
  points: readonly YearDegradationPoint[];
  locale: Locale;
  hint: string;
  labels: { readonly year: string; readonly soh: string; readonly usable: string };
}) {
  const data = useMemo<uPlot.AlignedData>(() => [points.map((p) => p.year), points.map((p) => p.soh_pct)], [points]);
  const options = useMemo(
    () =>
      ({
        legend: { show: false },
        padding: [8, 12, 0, 0],
        scales: { x: { time: false }, y: { range: paddedRange(points.map((p) => p.soh_pct)) } },
        axes: [
          { ...axisStyle, values: (_u: uPlot, vals: number[]) => vals.map((v) => formatNumber(v, { digits: 0, locale })) },
          {
            ...axisStyle,
            size: labelRoom(52),
            values: (_u: uPlot, vals: number[]) => vals.map((v) => formatQuantity(v, "%", { digits: 0, locale })),
          },
        ],
        series: [{}, { stroke: color.battery, width: strokeWidth.main, fill: color.trendFill, points: { show: true, size: 4 } }],
      }) satisfies Omit<uPlot.Options, "width" | "height" | "cursor" | "select">,
    [locale, points],
  );
  if (points.length === 0) return null;
  const readout = (i: number) => {
    const p = points[i];
    if (!p) return "";
    return `${labels.year} ${formatNumber(p.year, { digits: 0, locale })}, ${labels.soh} ${formatQuantity(p.soh_pct, "%", { digits: 2, locale })}, ${labels.usable} ${formatQuantity(p.usable_energy_mwh, "MWh", { digits: 1, locale })}`;
  };

  return (
    <ChartFigure title={title} unit="%" legend={[{ label: seriesLabel, stroke: color.battery, line: "solid" }]}>
      <CursorPlot data={data} options={options} height={170} label={title} hint={hint} readout={readout} />
    </ChartFigure>
  );
}
