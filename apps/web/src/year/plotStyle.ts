/** Axis and fill style shared by the charts of the year view. */
import { color, fontFamily } from "@vega/ui-tokens";
import type uPlot from "uplot";

export function yearAreaFill(u: uPlot): CanvasGradient | string {
  const { top, height } = u.bbox;
  if (!(height > 0)) return color.trendFill;
  const g = u.ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, color.trendFill);
  g.addColorStop(1, "rgba(236, 238, 240, 0)");
  return g;
}

export const axisStyle = {
  stroke: color.textSecondary,
  grid: { stroke: color.trendGrid, width: 1 },
  ticks: { stroke: color.line, width: 1 },
  font: `11px ${fontFamily.data}`,
} as const;
