import type { ReactNode } from "react";

export type LineStyle = "solid" | "dashed" | "dotted";

export interface LegendItem {
  readonly label: string;
  readonly stroke: string;
  readonly line: LineStyle;
  /** Fill of a band: the key is then a square of it instead of a stroke. */
  readonly area?: string;
}

/** Title with its unit, legend and plot. */
export function ChartFigure({
  title,
  unit,
  legend,
  children,
}: {
  readonly title: string;
  readonly unit: string;
  readonly legend: readonly LegendItem[];
  readonly children: ReactNode;
}) {
  return (
    <figure className="year-chart">
      <figcaption className="year-chart__title">
        {title} <span className="year-chart__unit">({unit})</span>
      </figcaption>
      <ul className="year-chart__legend">
        {legend.map((item) => (
          <li key={item.label}>
            <span
              className={item.area ? "year-chart__swatch year-chart__swatch--area" : "year-chart__swatch"}
              style={item.area ? { background: item.area } : { borderTopColor: item.stroke, borderTopStyle: item.line }}
            />
            {item.label}
          </li>
        ))}
      </ul>
      {children}
    </figure>
  );
}
