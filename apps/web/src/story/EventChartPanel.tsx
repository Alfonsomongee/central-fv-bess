import { alarm, color, fontFamily, voltageLevel } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useEffect, useMemo, useRef, useState } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import type { EventData } from "../data/event";
import { useLocale, useMessages } from "../i18n";

const SIDE_LEFT = 3 as unknown as uPlot.Axis.Side;

function cursorIndexForTime(tArr: Float64Array, tSec: number): number {
  let lo = 0;
  let hi = tArr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((tArr[mid] ?? 0) < tSec) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function EventMiniPlot({
  title,
  unit,
  digits,
  tArr,
  gfmArr,
  gflArr,
  tripSec,
  cursorIdx,
  gfmLabel,
  gflLabel,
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
  gfmLabel: string;
  gflLabel: string;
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
    const height = 112;

    const opts: uPlot.Options = {
      width,
      height,
      padding: [8, 12, 0, 4],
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
          grid: { stroke: color.line, width: 1 },
          ticks: { stroke: color.line, width: 1, size: 4 },
          font: `10px ${fontFamily.mono}`,
          size: 20,
          values: (_u, vals) => vals.map((v) => `${formatNumber(v, { digits: 0, locale })} s`),
        },
        {
          side: SIDE_LEFT,
          stroke: color.textSecondary,
          grid: { stroke: color.line, width: 1 },
          ticks: { stroke: color.line, width: 1, size: 4 },
          font: `10px ${fontFamily.mono}`,
          size: 46,
          values: (_u, vals) => vals.map((v) => formatNumber(v, { digits: unit === "Hz" ? 2 : 0, locale })),
        },
      ],
      series: [
        {},
        { label: gfmLabel, stroke: voltageLevel.mv30, width: 2, points: { show: false } },
        { label: gflLabel, stroke: color.textSecondary, width: 1.5, dash: [4, 3], points: { show: false } },
      ],
      hooks: {
        draw: [
          (u) => {
            const { ctx } = u;
            const { top, height: plotH } = u.bbox;
            ctx.save();
            // Trip instant marker
            const xTrip = u.valToPos(tripSec, "x", true);
            ctx.strokeStyle = alarm.p3;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(xTrip, top);
            ctx.lineTo(xTrip, top + plotH);
            ctx.stroke();

            // Active playback/scrubber cursor
            const tCur = tArr[cursorRef.current] ?? 0;
            const xCur = u.valToPos(tCur, "x", true);
            ctx.setLineDash([]);
            ctx.strokeStyle = color.textPrimary;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(xCur, top);
            ctx.lineTo(xCur, top + plotH);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    };

    const plot = new uPlot(opts, data, host);
    plotRef.current = plot;

    const onClick = (e: MouseEvent) => {
      const rect = plot.over.getBoundingClientRect();
      const idx = plot.posToIdx(e.clientX - rect.left);
      if (idx >= 0 && idx < tArr.length) onSelectIdx(idx);
    };
    plot.over.addEventListener("click", onClick);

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
  }, [data, gflLabel, gfmLabel, locale, onSelectIdx, tArr, tripSec, unit]);

  useEffect(() => {
    plotRef.current?.redraw(false);
  }, [cursorIdx]);

  const gfmVal = gfmArr[cursorIdx] ?? 0;
  const gflVal = gflArr[cursorIdx] ?? 0;

  return (
    <div className="event-plot">
      <div className="event-plot__head">
        <span className="event-plot__title">{title}</span>
        <span className="event-plot__vals">
          <span className="event-plot__gfm">{formatQuantity(gfmVal, unit, { digits, locale })}</span>
          {" · "}
          <span className="event-plot__gfl">{formatQuantity(gflVal, unit, { digits, locale })}</span>
        </span>
      </div>
      <div className="event-plot__canvas" ref={hostRef} />
    </div>
  );
}

/**
 * Chapter 6 right-hand RMS event panel (PRODUCT §6, ADR 0011):
 * Compares BESS grid-forming (REGF2) vs grid-following (REGCP1) under the same
 * illustrative loss-of-generation contingency in ANDES. Strictly phasor RMS, never EMT.
 */
export function EventChartPanel({ event }: { event: EventData }) {
  const t = useMessages();
  const locale = useLocale();
  const { manifest, numeric, steps } = event;
  const { kpis } = manifest;

  // Deterministic initial cursor at the GFM frequency nadir so snapshots & first paint tell the story.
  const initialIdx = useMemo(
    () => cursorIndexForTime(numeric.t_s, kpis.t_nadir_gfm_s),
    [numeric.t_s, kpis.t_nadir_gfm_s],
  );
  const [cursorIdx, setCursorIdx] = useState(initialIdx);
  const [playing, setPlaying] = useState(false);

  const tArr = useMemo(() => Array.from(numeric.t_s), [numeric.t_s]);
  const fGfm = useMemo(() => Array.from(numeric.f_gfm_hz), [numeric.f_gfm_hz]);
  const fGfl = useMemo(() => Array.from(numeric.f_gfl_hz), [numeric.f_gfl_hz]);
  const pGfm = useMemo(() => Array.from(numeric.p_bess_gfm_mw), [numeric.p_bess_gfm_mw]);
  const pGfl = useMemo(() => Array.from(numeric.p_bess_gfl_mw), [numeric.p_bess_gfl_mw]);

  // Real-time 1x slow-motion playback across the 12-second dynamic window.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let posSec = numeric.t_s[cursorIdx] ?? 0;
    if (posSec >= manifest.window_duration_s - 0.05) posSec = 0;

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - last) / 1000);
      last = now;
      posSec = Math.min(manifest.window_duration_s, posSec + dtSec);
      const nextIdx = cursorIndexForTime(numeric.t_s, posSec);
      setCursorIdx(nextIdx);
      if (posSec >= manifest.window_duration_s) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [playing, manifest.window_duration_s, numeric.t_s]);

  const curSec = numeric.t_s[cursorIdx] ?? 0;

  return (
    <aside className="event-panel" aria-labelledby="event-panel-title">
      <header className="event-panel__header">
        <div>
          <h2 id="event-panel-title" className="event-panel__title">
            {t.eventPanelTitle}
          </h2>
          <p className="event-panel__scope">
            ANDES {manifest.andes_version} · {manifest.gfm_model} vs {manifest.gfl_model} · {t.eventNoEmtBadge}
          </p>
        </div>
      </header>

      <div className="event-panel__legend">
        <span className="event-panel__leg-item">
          <span className="event-panel__swatch event-panel__swatch--gfm" />
          {t.eventGfmLabel} ({manifest.gfm_model})
        </span>
        <span className="event-panel__leg-item">
          <span className="event-panel__swatch event-panel__swatch--gfl" />
          {t.eventGflLabel} ({manifest.gfl_model})
        </span>
      </div>

      <dl className="event-kpis" aria-label={t.eventKpisLabel}>
        <div className="event-kpi">
          <dt>{t.eventKpiNadir}</dt>
          <dd className="figure--illustrative" title={t.illustrative}>
            {formatQuantity(kpis.f_nadir_gfm_hz, "Hz", { digits: 2, locale })}
            <span className="event-kpi__sub">
              {" "}
              (+{formatQuantity(kpis.f_nadir_improvement_mhz, "mHz", { digits: 0, locale })})
            </span>
          </dd>
        </div>
        <div className="event-kpi">
          <dt>{t.eventKpiRocof}</dt>
          <dd className="figure--illustrative" title={t.illustrative}>
            {formatQuantity(kpis.rocof_gfm_hz_per_s, "Hz/s", { digits: 2, locale })}
            <span className="event-kpi__sub">
              {" "}
              vs {formatNumber(kpis.rocof_gfl_hz_per_s, { digits: 2, locale })}
            </span>
          </dd>
        </div>
        <div className="event-kpi">
          <dt>{t.eventKpiBessPeak}</dt>
          <dd className="figure--illustrative" title={t.illustrative}>
            {formatQuantity(kpis.p_bess_gfm_peak_mw, "MW", { digits: 1, locale })}
            <span className="event-kpi__sub">
              {" "}
              vs {formatNumber(kpis.p_bess_gfl_peak_mw, { digits: 1, locale })}
            </span>
          </dd>
        </div>
      </dl>

      <EventMiniPlot
        title={t.eventPlotFreq}
        unit="Hz"
        digits={3}
        tArr={tArr}
        gfmArr={fGfm}
        gflArr={fGfl}
        tripSec={manifest.contingency_time_s}
        cursorIdx={cursorIdx}
        gfmLabel={t.eventGfmLabel}
        gflLabel={t.eventGflLabel}
        locale={locale}
        onSelectIdx={(idx) => {
          setPlaying(false);
          setCursorIdx(idx);
        }}
      />

      <EventMiniPlot
        title={t.eventPlotBess}
        unit="MW"
        digits={1}
        tArr={tArr}
        gfmArr={pGfm}
        gflArr={pGfl}
        tripSec={manifest.contingency_time_s}
        cursorIdx={cursorIdx}
        gfmLabel={t.eventGfmLabel}
        gflLabel={t.eventGflLabel}
        locale={locale}
        onSelectIdx={(idx) => {
          setPlaying(false);
          setCursorIdx(idx);
        }}
      />

      <div className="event-controls">
        <button
          type="button"
          className="event-controls__btn"
          aria-pressed={playing}
          onClick={() => {
            setPlaying((p) => !p);
          }}
        >
          {playing ? t.pause : t.eventPlay}
        </button>
        <input
          type="range"
          className="event-controls__range"
          min={0}
          max={steps - 1}
          step={1}
          value={cursorIdx}
          aria-label={t.eventTimeScrub}
          aria-valuetext={formatQuantity(curSec, "s", { digits: 2, locale })}
          onChange={(e) => {
            setPlaying(false);
            setCursorIdx(Number(e.currentTarget.value));
          }}
        />
        <span className="event-controls__time">{formatQuantity(curSec, "s", { digits: 2, locale })}</span>
      </div>
    </aside>
  );
}
