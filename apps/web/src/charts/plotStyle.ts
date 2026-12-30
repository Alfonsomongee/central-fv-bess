/** Axis, grid and font shared by the charts, and what keeps them sharp on a canvas. */
import { color, fontFamily, fontSize, strokeWidth } from "@vega/ui-tokens";
import uPlot from "uplot";
import { snapWidth } from "../draw/pixels";

export const axisFont = `${String(fontSize.xs)}px ${fontFamily.data}`;

export const axisStyle = {
  stroke: color.textSecondary,
  grid: { stroke: color.trendGrid, width: strokeWidth.grid },
  ticks: { stroke: color.line, width: strokeWidth.grid },
  font: axisFont,
} as const;

/** uPlot draws the grid and the ticks at their width times the density: a width on whole device pixels keeps them sharp. */
export const crispAxes: uPlot.Plugin = {
  hooks: {
    drawClear: (u) => {
      const ratio = uPlot.pxRatio;
      const width = snapWidth(strokeWidth.grid, ratio);
      for (const axis of u.axes) {
        if (axis.grid) axis.grid.width = width;
        if (axis.ticks) axis.ticks.width = width;
      }
    },
  },
};

/** What uPlot puts between the labels of a value axis and the plot: its tick (10) and its gap (5), and a pixel to spare. */
const BESIDE_LABEL_PX = 16;

/** Room for the widest label of a value axis, and never less than `least`: a fixed room cuts figures when they grow. */
export function labelRoom(least: number) {
  return (plot: uPlot, labels: readonly (string | number | null)[] | null): number => {
    if (!labels?.length) return least;
    const { ctx } = plot;
    ctx.save();
    ctx.font = axisFont;
    const widest = Math.max(...labels.map((label) => ctx.measureText(String(label ?? "")).width));
    ctx.restore();
    return Math.max(least, Math.ceil(widest + BESIDE_LABEL_PX));
  };
}

/** Text on a canvas keeps the font that was there when it was drawn: measures and draws again once that of the axes is in. */
export function redrawWithFont(plot: uPlot): void {
  void document.fonts.load(axisFont).then(() => {
    if (plot.root.isConnected) plot.redraw(false, true);
  });
}

/** Whole-number axis around the data, with a tenth of its span free at each end. */
export function paddedRange(values: readonly number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) / 10 || 1;
  return [Math.floor(min - pad), Math.ceil(max + pad)];
}
