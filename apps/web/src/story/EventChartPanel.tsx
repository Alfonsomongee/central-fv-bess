import { color, strokeWidth } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useEffect, useMemo, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { axisFont, crispAxes, labelRoom, redrawWithFont } from "../charts/plotStyle";
import { useEventStore, type EventControlMode, type EventData } from "../data/event";
import { crispStroke } from "../draw/pixels";
import { useLocale, useMessages } from "../i18n";
import { useSmallStage } from "../layout/usePhone";

const SIDE_LEFT = 3 as unknown as uPlot.Axis.Side;

/** Height of the plot: with the ruler under the scene, the two magnitudes of the event have one chart each. */
const PLOT_H = 168;

function EventMiniPlot({
  title,
  unit,
  digits,
  tArr,
  gfmArr,
  gflArr,
  tripSec,
  cursorIdx,
  activeMode,
  gfmLabel,
  gflLabel,
  illustrativeTitle,
  locale,
  onSelectIdx,
}: {
  title: string;
  unit: "Hz" | "MW";
  digits: number;
  tArr: number[];
  gfmArr: number[];
  gflArr: number[];
  tripSec: number;
  cursorIdx: number;
  activeMode: EventControlMode;
  gfmLabel: string;
  gflLabel: string;
  illustrativeTitle: string;
  locale: Locale;
  onSelectIdx: (idx: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const cursorRef = useRef(cursorIdx);
  cursorRef.current = cursorIdx;

  const data = useMemo<uPlot.AlignedData>(() => [tArr, gfmArr, gflArr], [tArr, gfmArr, gflArr]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const width = Math.max(240, Math.floor(host.clientWidth));
    const height = PLOT_H;

    const opts: uPlot.Options = {
      width,
      height,
      padding: [4, 16, 0, 2],
      legend: { show: false },
      cursor: {
        drag: { x: false, y: false },
        points: { show: false },
        sync: { key: "vega-event-rms" },
      },
      scales: {
        x: { time: false },
        y: { auto: true },
      },
      axes: [
        {
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: strokeWidth.grid },
          ticks: { stroke: color.line, width: strokeWidth.grid, size: 3 },
          font: axisFont,
          size: 24,
          splits: (_u, _axisIdx, scaleMin, scaleMax) => {
            const span = scaleMax - scaleMin;
            const step = span / 4;
            return [scaleMin, scaleMin + step, scaleMin + step * 2, scaleMin + step * 3, scaleMax];
          },
          values: (_u, vals) => vals.map((v) => formatQuantity(v, "s", { digits: 0, locale })),
        },
        {
          side: SIDE_LEFT,
          stroke: color.textSecondary,
          grid: { stroke: color.trendGrid, width: strokeWidth.grid },
          ticks: { stroke: color.line, width: strokeWidth.grid, size: 3 },
          font: axisFont,
          size: labelRoom(50),
          label: unit,
          labelSize: 14,
          labelFont: axisFont,
          values: (_u, vals) => vals.map((v) => formatNumber(v, { digits: unit === "Hz" ? 2 : 0, locale })),
        },
      ],
      series: [
        {},
        {
          label: gfmLabel,
          stroke: activeMode === "gfm" ? color.textPrimary : color.textSecondary,
          width: activeMode === "gfm" ? strokeWidth.main : strokeWidth.series,
          ...(activeMode === "gfm" ? {} : { dash: [4, 3] }),
          points: { show: false },
        },
        {
          label: gflLabel,
          stroke: activeMode === "gfl" ? color.textPrimary : color.textSecondary,
          width: activeMode === "gfl" ? strokeWidth.main : strokeWidth.series,
          ...(activeMode === "gfl" ? {} : { dash: [4, 3] }),
          points: { show: false },
        },
      ],
      plugins: [crispAxes],
      hooks: {
        draw: [
          (u) => {
            const { ctx } = u;
            const dpr = uPlot.pxRatio;
            const { top, height: plotH } = u.bbox;
            ctx.save();
            const xTrip = u.valToPos(tripSec, "x", true);
            ctx.strokeStyle = color.textSecondary;
            const trip = crispStroke(ctx, strokeWidth.grid, dpr, [3, 3])(xTrip);
            ctx.beginPath();
            ctx.moveTo(trip, top);
            ctx.lineTo(trip, top + plotH);
            ctx.stroke();

            const curIdx = cursorRef.current;
            const tCur = tArr[curIdx] ?? 0;
            ctx.strokeStyle = color.textSecondary;
            const xCur = crispStroke(ctx, strokeWidth.grid, dpr)(u.valToPos(tCur, "x", true));
            ctx.beginPath();
            ctx.moveTo(xCur, top);
            ctx.lineTo(xCur, top + plotH);
            ctx.stroke();

            // Crisp 3 px intersection dot on the active control-mode series.
            const activeSeriesIdx = activeMode === "gfm" ? 1 : 2;
            const activeVal = u.data[activeSeriesIdx]?.[curIdx];
            if (typeof activeVal === "number" && Number.isFinite(activeVal)) {
              const yCur = u.valToPos(activeVal, "y", true);
              if (Number.isFinite(yCur) && yCur >= top - 4 && yCur <= top + plotH + 4) {
                ctx.beginPath();
                ctx.arc(xCur, yCur, 3 * dpr, 0, Math.PI * 2);
                ctx.fillStyle = color.textPrimary;
                ctx.fill();
                ctx.lineWidth = strokeWidth.series * dpr;
                ctx.strokeStyle = color.surface;
                ctx.stroke();
              }
            }
            ctx.restore();
          },
        ],
      },
    };

    const plot = new uPlot(opts, data, host);
    plotRef.current = plot;
    redrawWithFont(plot);

    const onClick = (e: MouseEvent) => {
      const rect = plot.over.getBoundingClientRect();
      const idx = plot.posToIdx(e.clientX - rect.left);
      if (idx >= 0 && idx < tArr.length) onSelectIdx(idx);
    };
    plot.over.addEventListener("click", onClick);
    plot.over.style.cursor = "crosshair";

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      plot.setSize({ width: w, height });
    });
    ro.observe(host);

    return () => {
      plot.over.removeEventListener("click", onClick);
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [activeMode, data, gflLabel, gfmLabel, locale, onSelectIdx, tArr, tripSec, unit]);

  useEffect(() => {
    plotRef.current?.redraw(false);
  }, [cursorIdx]);

  const gfmVal = gfmArr[cursorIdx] ?? 0;
  const gflVal = gflArr[cursorIdx] ?? 0;
  const gfmText = formatQuantity(gfmVal, unit, { digits, locale });
  const gflText = formatQuantity(gflVal, unit, { digits, locale });

  return (
    <div className="event-plot">
      <div className="event-plot__head">
        <span className="event-plot__title">{title}</span>
        <span className="event-plot__vals">
          <span className="event-plot__gfm" title={illustrativeTitle}>
            GFM {gfmText}
          </span>{" "}
          <span className="event-plot__gfl" title={illustrativeTitle}>
            / GFL {gflText}
          </span>
        </span>
      </div>
      <div
        className="event-plot__canvas"
        ref={hostRef}
        role="img"
        aria-label={`${title}: ${gfmLabel} ${gfmText}, ${gflLabel} ${gflText}`}
      />
    </div>
  );
}

/**
 * Chapter 6 right-hand RMS event panel (PRODUCT §6, ADR 0011):
 * Compares BESS grid-forming (REGF2) vs grid-following (REGCP1) under the same
 * illustrative loss-of-generation contingency in ANDES. Strictly phasor RMS, never EMT.
 */
export function EventChartPanel({
  event,
  scrNormal,
  scrWeak,
  hiddenMobile = false,
}: {
  event: EventData;
  scrNormal: number;
  scrWeak: number;
  hiddenMobile?: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
  // On a phone the charts have a tab of their own: nothing in it is left folded.
  const smallStage = useSmallStage();
  const { manifest, numeric } = event;
  const { kpis } = manifest;

  const mode = useEventStore((s) => s.mode);
  const cursorIdx = useEventStore((s) => s.cursorIdx);
  const setCursorIdx = useEventStore((s) => s.setCursorIdx);
  const pauseEvent = useEventStore((s) => s.pauseEvent);
  const grid = useEventStore((s) => s.grid);
  const setGrid = useEventStore((s) => s.setGrid);
  const loading = useEventStore((s) => s.status === "loading");
  const scrText = (v: number) => formatNumber(v, { digits: 1, locale });

  useEffect(
    () => () => {
      pauseEvent();
    },
    [pauseEvent],
  );

  const tArr = useMemo(() => Array.from(numeric.t_s), [numeric.t_s]);
  const pGfm = useMemo(() => Array.from(numeric.p_bess_gfm_mw), [numeric.p_bess_gfm_mw]);
  const pGfl = useMemo(() => Array.from(numeric.p_bess_gfl_mw), [numeric.p_bess_gfl_mw]);

  return (
    <aside
      className={hiddenMobile ? "event-panel event-panel--hidden" : "event-panel"}
      aria-labelledby="event-panel-title"
    >
      <header className="event-panel__header">
        <h2 id="event-panel-title" className="event-panel__title">
          {t.eventPanelTitle}
        </h2>
        <p className="event-panel__scope">
          ANDES {manifest.andes_version}, {manifest.gfm_model} {t.eventVs} {manifest.gfl_model} ({t.eventNoEmtBadge})
        </p>
        <p className="event-panel__note">
          <strong className="event-panel__note-mark">{t.eventIllustrativeMark}</strong> {t.eventIllustrativeNote}
        </p>
      </header>

      <div className="event-panel__controls">
        <div className="event-panel__control-row">
          <span className="event-panel__control-label">{t.eventGridHeading}</span>
          <div className="event-panel__modes" role="group" aria-label={t.eventGridSwitchLabel} aria-busy={loading}>
            <button
              type="button"
              className={grid === "normal" ? "event-mode-btn event-mode-btn--active" : "event-mode-btn"}
              aria-pressed={grid === "normal"}
              onClick={() => {
                setGrid("normal");
              }}
            >
              {t.eventGridNormal.replace("{scr}", scrText(scrNormal))}
            </button>
            <button
              type="button"
              className={grid === "weak" ? "event-mode-btn event-mode-btn--active" : "event-mode-btn"}
              aria-pressed={grid === "weak"}
              onClick={() => {
                setGrid("weak");
              }}
            >
              {t.eventGridWeak.replace("{scr}", scrText(scrWeak))}
            </button>
          </div>
        </div>
      </div>

      <dl className="event-kpis" aria-label={t.eventKpisLabel}>
        <div className="event-kpi">
          <dt>{t.eventKpiNadir}</dt>
          <dd>
            {formatQuantity(kpis.f_nadir_gfm_hz, "Hz", { digits: 2, locale })}{" "}
            <span className="event-kpi__sub">
              ({t.eventVs} {formatQuantity(kpis.f_nadir_gfl_hz, "Hz", { digits: 2, locale })})
            </span>
          </dd>
        </div>
        <div className="event-kpi">
          <dt>{t.eventKpiBessPeak}</dt>
          <dd>
            {formatQuantity(kpis.p_bess_gfm_peak_mw, "MW", { digits: 1, locale })}{" "}
            <span className="event-kpi__sub">
              ({t.eventVs} {formatQuantity(kpis.p_bess_gfl_peak_mw, "MW", { digits: 1, locale })})
            </span>
          </dd>
        </div>
      </dl>

      <details className="event-engineers" open={smallStage}>
        <summary>{t.eventEngineersSummary}</summary>
        <dl className="event-kpis event-kpis--engineers">
          <div className="event-kpi">
            <dt>{t.eventKpiRocof}</dt>
            <dd>
              {formatQuantity(kpis.rocof_gfm_hz_per_s, "Hz/s", { digits: 2, locale })}{" "}
              <span className="event-kpi__sub">
                ({t.eventVs} {formatQuantity(kpis.rocof_gfl_hz_per_s, "Hz/s", { digits: 2, locale })})
              </span>
            </dd>
          </div>
          <div className="event-kpi">
            <dt>{t.eventKpiVoltage}</dt>
            <dd>
              {formatQuantity(kpis.v_poi_gfm_min_pu, "pu", { digits: 3, locale })}{" "}
              <span className="event-kpi__sub">
                ({t.eventVs} {formatQuantity(kpis.v_poi_gfl_min_pu, "pu", { digits: 3, locale })})
              </span>
            </dd>
          </div>
        </dl>
        <EventMiniPlot
          title={t.eventPlotBess}
          unit="MW"
          digits={1}
          tArr={tArr}
          gfmArr={pGfm}
          gflArr={pGfl}
          tripSec={manifest.contingency_time_s}
          cursorIdx={cursorIdx}
          activeMode={mode}
          gfmLabel={t.eventGfmLabel}
          gflLabel={t.eventGflLabel}
          illustrativeTitle={t.illustrative}
          locale={locale}
          onSelectIdx={setCursorIdx}
        />
      </details>
    </aside>
  );
}
