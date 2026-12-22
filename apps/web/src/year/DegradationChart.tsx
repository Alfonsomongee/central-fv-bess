import { color } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useMemo } from "react";
import type uPlot from "uplot";
import type { YearDegradationPoint } from "../data/year";
import { CursorPlot } from "./CursorPlot";
import { axisStyle, paddedRange, yearAreaFill } from "./plotStyle";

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
            size: 52,
            values: (_u: uPlot, vals: number[]) => vals.map((v) => formatQuantity(v, "%", { digits: 0, locale })),
          },
        ],
        series: [{}, { stroke: color.textPrimary, width: 1.6, fill: yearAreaFill, points: { show: true, size: 4 } }],
      }) satisfies Omit<uPlot.Options, "width" | "height" | "cursor" | "select">,
    [locale, points],
  );
  if (points.length === 0) return null;
  const readout = (i: number) => {
    const p = points[i];
    if (!p) return "";
    return `${labels.year} ${formatNumber(p.year, { digits: 0, locale })} · ${labels.soh} ${formatQuantity(p.soh_pct, "%", { digits: 2, locale })} · ${labels.usable} ${formatQuantity(p.usable_energy_mwh, "MWh", { digits: 1, locale })}`;
  };

  return (
    <figure className="year-chart">
      <figcaption className="year-chart__title">
        {title} <span className="year-chart__unit">(%)</span>
      </figcaption>
      <ul className="year-chart__legend">
        <li>
          <span className="year-chart__swatch" style={{ borderTopColor: color.textPrimary, borderTopStyle: "solid" }} />
          {seriesLabel}
        </li>
      </ul>
      <CursorPlot data={data} options={options} height={170} label={title} hint={hint} readout={readout} />
    </figure>
  );
}
