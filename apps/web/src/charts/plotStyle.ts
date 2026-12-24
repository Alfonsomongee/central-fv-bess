/** Axis and fill style shared by the charts of the year view. */
import { color, fontFamily } from "@vega/ui-tokens";

export const axisStyle = {
  stroke: color.textSecondary,
  grid: { stroke: color.trendGrid, width: 1 },
  ticks: { stroke: color.line, width: 1 },
  font: `11px ${fontFamily.data}`,
} as const;

/** Whole-number axis around the data, with a tenth of its span free at each end. */
export function paddedRange(values: readonly number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) / 10 || 1;
  return [Math.floor(min - pad), Math.ceil(max + pad)];
}
