/**
 * Four synchronized day trends rendered with uPlot (PRODUCT §7, ADR 0008):
 * 1. P at POI vs access limit
 * 2. PV output vs AC available vs DC available
 * 3. BESS power and SoC
 * 4. OMIE day-ahead price
 * 5. Real days only (ADR 0016): peninsular demand from Red Eléctrica, real vs forecast
 *
 * Strictly ISA-101 neutral greys for all normal-state series and static reference lines;
 * ISA-18.2 alarm amber appears on the POI limit line only while `poi_limit_active` is binding.
 */
import { alarm, color, fontFamily } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { formatRedataTimestamp, plantShareAt, type GridDemand } from "../data/redata";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { valueAt } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { HourlyValues } from "./HourlyValues";
import { buildTrendsData } from "./trends";

const CHART_HEIGHT = 156;

interface SingleChartProps {
  readonly title: string;
  readonly readout: string;
  readonly legend: readonly {
    readonly label: string;
    readonly color: string;
    readonly dashed?: boolean;
    /** Short-dot pattern, kept apart from `dashed` so a dotted series never reads as a limit line. */
    readonly dotted?: boolean;
    readonly fill?: boolean;
  }[];
  readonly data: uPlot.AlignedData;
  readonly series: readonly uPlot.Series[];
  readonly axes: readonly uPlot.Axis[];
  readonly scales: uPlot.Scales;
  readonly step: number;
  readonly zeroLineAxis?: string;
  readonly rightPadding?: number;
  readonly bands?: readonly uPlot.Band[];
  readonly wide?: boolean;
  readonly footnote?: string;
  readonly onSelectStep: (step: number) => void;
}

function verticalAreaFill(u: uPlot): CanvasGradient | string {
  const { top, height } = u.bbox;
  if (!(height > 0)) return color.trendFill;
  const g = u.ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, color.trendFill);
  g.addColorStop(1, "rgba(236, 238, 240, 0)");
  return g;
}

function cursorPlugin(stepRef: { current: number }, zeroLineAxis?: string): uPlot.Plugin {
  return {
    hooks: {
      draw: [
        (u) => {
          const ctx = u.ctx;
          const dpr = uPlot.pxRatio;
          ctx.save();
          ctx.setLineDash([]);
          // Static zero reference hairline (ISA-101 neutral grey, never alarm yellow).
          if (zeroLineAxis) {
            const y0 = u.valToPos(0, zeroLineAxis, true);
            if (Number.isFinite(y0) && y0 >= u.bbox.top && y0 <= u.bbox.top + u.bbox.height) {
              ctx.strokeStyle = color.controlRoomNormal;
              ctx.lineWidth = 1;
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.moveTo(u.bbox.left, y0);
              ctx.lineTo(u.bbox.left + u.bbox.width, y0);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
          // Vertical cursor + crisp 3 px dot on the primary series at the active step.
          const idx = stepRef.current;
          const x = u.valToPos(idx, "x", true);
          if (Number.isFinite(x)) {
            ctx.strokeStyle = "rgba(236, 238, 240, 0.55)";
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(x, u.bbox.top);
            ctx.lineTo(x, u.bbox.top + u.bbox.height);
            ctx.stroke();

            const rawVal = u.data[1]?.[idx];
            const scaleKey = u.series[1]?.scale ?? "y";
            if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
              const y = u.valToPos(rawVal, scaleKey, true);
              if (Number.isFinite(y) && y >= u.bbox.top - 4 && y <= u.bbox.top + u.bbox.height + 4) {
                ctx.beginPath();
                ctx.arc(x, y, 3 * dpr, 0, Math.PI * 2);
                ctx.fillStyle = color.textPrimary;
                ctx.fill();
                ctx.lineWidth = 1.5 * dpr;
                ctx.strokeStyle = color.surface;
                ctx.stroke();
              }
            }
          }
          ctx.restore();
        },
      ],
    },
  };
}

function TrendPlot({
  title,
  readout,
  legend,
  data,
  series,
  axes,
  scales,
  step,
  zeroLineAxis,
  rightPadding = 22,
  bands,
  wide = false,
  footnote,
  onSelectStep,
}: SingleChartProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const stepRef = useRef(step);
  const selectRef = useRef(onSelectStep);
  stepRef.current = step;
  selectRef.current = onSelectStep;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const width = Math.max(220, Math.floor(host.clientWidth));
    const height = Math.max(64, Math.floor(host.clientHeight || CHART_HEIGHT));
    const opts: uPlot.Options = {
      width,
      height,
      legend: { show: false },
      cursor: { show: false },
      select: { show: false, left: 0, top: 0, width: 0, height: 0 },
      padding: [8, rightPadding, 0, 0],
      scales: { x: { time: false }, ...scales },
      axes: [...axes],
      series: [{}, ...series],
      ...(bands ? { bands: [...bands] } : {}),
      plugins: [cursorPlugin(stepRef, zeroLineAxis)],
    };
    const plot = new uPlot(opts, data, host);
    plotRef.current = plot;

    const onClick = (ev: MouseEvent) => {
      const rect = plot.over.getBoundingClientRect();
      const left = ev.clientX - rect.left;
      const idx = plot.posToIdx(left);
      if (Number.isFinite(idx)) selectRef.current(idx);
    };
    plot.over.addEventListener("click", onClick);
    plot.over.style.cursor = "crosshair";

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const w = Math.floor(rect?.width ?? 0);
      const h = Math.floor(rect?.height ?? 0);
      // 64 px is the smallest plot that still reads (phones, T17 height budget).
      if (w > 120 && h > 64) plot.setSize({ width: w, height: h });
    });
    ro.observe(host);

    return () => {
      plot.over.removeEventListener("click", onClick);
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [data, series, axes, scales, zeroLineAxis, rightPadding, bands]);

  useEffect(() => {
    plotRef.current?.redraw(false);
  }, [step]);

  return (
    <article className={wide ? "cr-trend cr-trend--wide" : "cr-trend"}>
      <header className="cr-trend__header">
        <div className="cr-trend__top">
          <h3 className="cr-trend__title">{title}</h3>
          <span className="cr-trend__readout">{readout}</span>
        </div>
        <div className="cr-trend__legend">
          {legend.map((item) => (
            <span className="cr-trend__legend-item" key={item.label}>
              <span
                className={
                  item.fill
                    ? "cr-trend__swatch cr-trend__swatch--fill"
                    : item.dotted
                      ? "cr-trend__swatch cr-trend__swatch--dotted"
                      : item.dashed
                        ? "cr-trend__swatch cr-trend__swatch--dashed"
                        : "cr-trend__swatch"
                }
                style={item.fill ? { background: item.color } : { borderColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </header>
      <div className="cr-trend__plot" ref={hostRef} role="img" aria-label={`${title}: ${readout}`} />
      {footnote !== undefined && <p className="cr-trend__footnote">{footnote}</p>}
    </article>
  );
}

const AXIS_FONT = `11px ${fontFamily.data}`;
const GRID_STROKE = color.trendGrid;

function xAxis(localTime: readonly string[]): uPlot.Axis {
  const last = Math.max(0, localTime.length - 1);
  // Align ticks to exact 6-hour marks (00:00, 06:00, 12:00, 18:00) plus day end (23:45).
  const marks: number[] = [];
  localTime.forEach((hhmm, idx) => {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
    if (m && m[2] === "00" && Number(m[1]) % 6 === 0) marks.push(idx);
  });
  if (marks.length === 0) marks.push(0);
  if (last > 0 && marks[marks.length - 1] !== last) marks.push(last);

  return {
    size: 24,
    stroke: color.textSecondary,
    font: AXIS_FONT,
    grid: { stroke: GRID_STROKE, width: 1 },
    ticks: { stroke: color.line, width: 1, size: 4 },
    splits: () => marks,
    values: (_u, vals) => vals.map((v) => localTime[Math.round(v)] ?? ""),
  };
}

// uPlot declares Axis.Side as a const enum (inaccessible at runtime under isolatedModules).
const SIDE_RIGHT = 1 as unknown as uPlot.Axis.Side;
const SIDE_LEFT = 3 as unknown as uPlot.Axis.Side;

function yAxis(label: string, locale: Locale, position: "left" | "right" = "left", scale = "y"): uPlot.Axis {
  return {
    scale,
    side: position === "left" ? SIDE_LEFT : SIDE_RIGHT,
    size: 48,
    stroke: color.textSecondary,
    font: AXIS_FONT,
    grid: position === "left" ? { stroke: GRID_STROKE, width: 1 } : { show: false },
    ticks: { stroke: color.line, width: 1, size: 4 },
    values: (_u, vals) => vals.map((v) => formatNumber(v, { digits: 0, locale })),
    label,
    labelSize: 12,
    labelFont: AXIS_FONT,
  };
}

export function TrendCharts({
  run,
  registry,
  step,
  grid = null,
  gridState = "off",
  onSelectStep,
  children = null,
}: {
  run: RunData;
  registry: Registry;
  step: number;
  /** Peninsular demand of the same day (real days only, ADR 0016). */
  grid?: GridDemand | null;
  gridState?: "off" | "loading" | "ready" | "error";
  onSelectStep: (step: number) => void;
  /** The day's timeline sits at the end of the block, under the curves it drives (T17). */
  children?: ReactNode;
}) {
  const t = useMessages();
  const locale = useLocale();
  const trends = useMemo(() => buildTrendsData(run, registry), [run, registry]);
  const xAx = useMemo(() => xAxis(run.localTime), [run.localTime]);
  const poiLimitActive = run.flags.poi_limit_active[step] === true;
  const limitStroke = poiLimitActive ? alarm.p2 : color.controlRoomNormal;

  const poiData = useMemo<uPlot.AlignedData>(
    () => [trends.x, trends.poiMw, trends.poiLimitMw, trends.poiPvOnlyMw],
    [trends],
  );
  const poiSeries = useMemo<uPlot.Series[]>(
    () => [
      { stroke: color.textPrimary, width: 1.8, fill: verticalAreaFill },
      { stroke: limitStroke, width: 1.2, dash: [5, 4] },
      { stroke: color.textSecondary, width: 1.2, dash: [2, 3] },
    ],
    [limitStroke],
  );
  const poiAxes = useMemo<uPlot.Axis[]>(() => [xAx, yAxis("MW", locale)], [xAx, locale]);
  const poiScales = useMemo<uPlot.Scales>(() => {
    const minPoi = Math.min(0, ...trends.poiMw);
    return { y: { range: [minPoi - trends.accessLimitMw * 0.08, trends.accessLimitMw * 1.12] } };
  }, [trends.accessLimitMw, trends.poiMw]);

  const pvData = useMemo<uPlot.AlignedData>(
    () => [trends.x, trends.pvActualMw, trends.pvAcAvailMw, trends.pvAvailMw],
    [trends],
  );
  const pvSeries = useMemo<uPlot.Series[]>(
    () => [
      { stroke: color.textPrimary, width: 1.8, fill: verticalAreaFill },
      { stroke: color.textSecondary, width: 1.3, dash: [5, 3] },
      { stroke: color.controlRoomNormal, width: 1.1, dash: [2, 3] },
    ],
    [],
  );
  // Shade between AC available (series 2) and delivered PV (series 1): energy the plant did not
  // deliver because of market curtailment or the POI limit (clipping is already outside AC available).
  const pvBands = useMemo<uPlot.Band[]>(() => [{ series: [2, 1], fill: color.trendShade }], []);
  const pvAxes = useMemo<uPlot.Axis[]>(() => [xAx, yAxis("MW", locale)], [xAx, locale]);
  const pvScales = useMemo<uPlot.Scales>(() => ({ y: { auto: true } }), []);

  const bessData = useMemo<uPlot.AlignedData>(() => [trends.x, trends.bessMw, trends.socPct], [trends]);
  const bessSeries = useMemo<uPlot.Series[]>(
    () => [
      { stroke: color.textPrimary, width: 1.8, scale: "y", fill: color.trendFill, fillTo: 0 },
      { stroke: color.textSecondary, width: 1.4, dash: [4, 3], scale: "soc" },
    ],
    [],
  );
  const bessAxes = useMemo<uPlot.Axis[]>(
    () => [xAx, yAxis("MW", locale, "left", "y"), yAxis("%", locale, "right", "soc")],
    [xAx, locale],
  );
  const bessScales = useMemo<uPlot.Scales>(
    () => ({
      y: { range: [-trends.bessPowerNomMw * 1.12, trends.bessPowerNomMw * 1.12] },
      soc: { range: [0, 100] },
    }),
    [trends.bessPowerNomMw],
  );

  const priceData = useMemo<uPlot.AlignedData>(() => [trends.x, trends.priceEurPerMwh], [trends]);
  const stepped = useMemo(() => uPlot.paths.stepped?.({ align: 1 }), []);
  const priceSeries = useMemo<uPlot.Series[]>(
    () => [{ stroke: color.textPrimary, width: 1.6, fill: color.trendFill, fillTo: 0, ...(stepped ? { paths: stepped } : {}) }],
    [stepped],
  );
  const priceAxes = useMemo<uPlot.Axis[]>(() => [xAx, yAxis("€/MWh", locale)], [xAx, locale]);
  const priceScales = useMemo<uPlot.Scales>(() => ({ y: { auto: true } }), []);

  const toGw = (v: number | null) => (v === null ? null : v / 1000);
  const gridData = useMemo<uPlot.AlignedData | null>(
    () => (grid ? [trends.x, grid.realMw.map(toGw), grid.forecastMw.map(toGw)] : null),
    [grid, trends.x],
  );
  const gridSeries = useMemo<uPlot.Series[]>(
    () => [
      { stroke: color.textPrimary, width: 1.8, fill: verticalAreaFill, spanGaps: false },
      { stroke: color.textSecondary, width: 1.2, dash: [5, 3], spanGaps: false },
    ],
    [],
  );
  const gridAxes = useMemo<uPlot.Axis[]>(() => [xAx, yAxis("GW", locale)], [xAx, locale]);
  const gridScales = useMemo<uPlot.Scales>(() => ({ y: { auto: true } }), []);

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });

  const gridReadout = (() => {
    if (!grid) return "";
    const real = grid.realMw[step] ?? null;
    const share = plantShareAt(run, grid, step);
    if (real === null) {
      const fc = grid.forecastMw[step] ?? null;
      return fc === null ? t.trendGridPending : `${t.trendGridForecast} ${q(fc / 1000, "GW", 1)} · ${t.trendGridPending}`;
    }
    return `${q(real / 1000, "GW", 1)}${share === null ? "" : ` · ${t.trendGridShare} ${q(share, "%", 2)}`}`;
  })();
  const gridFootnote = grid
    ? `${t.trendGridSource} ${formatRedataTimestamp(grid.retrievedAt, run.manifest.timezone_display, locale)} · ${t.trendGridNote}`
    : "";

  return (
    <section
      className="cr-trends-panel"
      aria-label={gridState === "off" ? t.trendsAriaLabel : t.trendsAriaLabelGrid}
    >
      <header className="cr-trends-panel__head">
        <h2 className="cr-panel__title">{t.trendsSectionTitle}</h2>
        <p className="cr-panel__subtitle">{t.trendsSectionSubtitle}</p>
      </header>
      <div className={gridState === "off" ? "cr-trends" : "cr-trends cr-trends--grid"}>
      <TrendPlot
        title={t.trendPoiTitle}
        readout={`${formatNumber(valueAt(run, "p_poi_mw", step), { digits: 1, locale })} / ${q(trends.accessLimitMw, "MW", 0)}`}
        legend={[
          { label: t.trendPoiActual, color: color.textPrimary },
          { label: t.trendPoiLimit, color: limitStroke, dashed: true },
          { label: t.trendPoiPvOnly, color: color.textSecondary, dotted: true },
        ]}
        data={poiData}
        series={poiSeries}
        axes={poiAxes}
        scales={poiScales}
        step={step}
        onSelectStep={onSelectStep}
      />

      <TrendPlot
        title={t.trendPvTitle}
        readout={`${q(valueAt(run, "p_pv_mw", step), "MW", 1)} / ${q(valueAt(run, "p_pv_ac_available_mw", step), "MW", 1)}`}
        legend={[
          { label: t.trendPvActual, color: color.textPrimary },
          { label: t.trendPvAcAvail, color: color.textSecondary, dashed: true },
          { label: t.trendPvDcAvail, color: color.controlRoomNormal, dotted: true },
          { label: t.trendPvNotDelivered, color: color.trendShade, fill: true },
        ]}
        data={pvData}
        series={pvSeries}
        bands={pvBands}
        axes={pvAxes}
        scales={pvScales}
        step={step}
        onSelectStep={onSelectStep}
      />

      <TrendPlot
        title={t.trendBessTitle}
        readout={`${q(valueAt(run, "p_bess_mw", step), "MW", 1)} · ${q(valueAt(run, "soc_pct", step), "%", 0)}`}
        legend={[
          { label: t.trendBessPower, color: color.textPrimary },
          { label: t.trendBessSoc, color: color.textSecondary, dashed: true },
        ]}
        data={bessData}
        series={bessSeries}
        axes={bessAxes}
        scales={bessScales}
        step={step}
        zeroLineAxis="y"
        rightPadding={6}
        onSelectStep={onSelectStep}
      />

      <TrendPlot
        title={t.trendPriceTitle}
        readout={q(valueAt(run, "price_es_eur_per_mwh", step), "€/MWh", 2)}
        legend={[
          { label: t.trendPriceOmie, color: color.textPrimary },
          { label: t.trendPriceZero, color: color.controlRoomNormal, dashed: true },
        ]}
        data={priceData}
        series={priceSeries}
        axes={priceAxes}
        scales={priceScales}
        step={step}
        zeroLineAxis="y"
        onSelectStep={onSelectStep}
      />

      {grid && gridData ? (
        <TrendPlot
          title={t.trendGridTitle}
          readout={gridReadout}
          legend={[
            { label: t.trendGridReal, color: color.textPrimary },
            { label: t.trendGridForecast, color: color.textSecondary, dashed: true },
          ]}
          data={gridData}
          series={gridSeries}
          axes={gridAxes}
          scales={gridScales}
          step={step}
          wide
          footnote={gridFootnote}
          onSelectStep={onSelectStep}
        />
      ) : null}
      </div>
      {/* When the demand cannot be read it is one line, not a block (T17). */}
      {gridState === "error" && !grid && (
        <p className="cr-trends__note" role="status" data-testid="cr-redata-note">
          {t.trendGridUnavailable}
        </p>
      )}
      {children}
      <HourlyValues run={run} grid={grid} />
    </section>
  );
}
