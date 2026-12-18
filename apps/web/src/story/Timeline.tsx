import { formatNumber, formatQuantity } from "@vega/units";
import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { EVENT_PLAYBACK_SPEED, useEventStore, type EventData } from "../data/event";
import type { RunData } from "../data/run";
import { getPlayhead, subscribePlayhead, useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { usePhone } from "../layout/usePhone";
import { playbackMinutes } from "./playback";
import { plainReadings } from "./StoryValues";
import { BALANCE_CHAPTER, CHAPTERS, chapterStep, chapterTexts, EVENT_CHAPTER, previousChapterId } from "./story";
import { useStoryStore } from "./storyStore";
import {
  areaPath,
  bandPath,
  fractionOf,
  hourTicks,
  linePath,
  nearestIndex,
  nonPositiveIntervals,
  powerLaneScale,
  profileSummary,
  seriesMax,
  seriesRange,
  stepLinePath,
  ticksClearOfNeedle,
  topLinePath,
} from "./timelineProfile";

const PROFILE_H = 100;
/** Height of each lane in the viewBox units of its SVG (the CSS sets the pixels). */
const LANE_VB = 100;
/** Fraction of the axis around the needle that keeps no hour label of its own (the needle prints its hour). */
const NEEDLE_LABEL_GAP = 0.07;
const NEEDLE_LABEL_GAP_MOBILE = 0.14;
const NEEDLE_EDGE_THRESHOLD = 0.06;
const TICK_EVERY_HOURS = 6;
const EVENT_TICK_PARTS = 4;

const pct = (f: number): string => `${String(f * 100)}%`;

function needleEdge(fraction: number): "start" | "end" | undefined {
  if (fraction < NEEDLE_EDGE_THRESHOLD) return "start";
  if (fraction > 1 - NEEDLE_EDGE_THRESHOLD) return "end";
  return undefined;
}

/** Day profile: PV available and generated, the <= 0 price band and the stepped OMIE price. */
const DayProfile = memo(function DayProfile({ run, patternId }: { run: RunData; patternId: string }) {
  const geometry = useMemo(() => {
    const avail = run.numeric.p_pv_ac_available_mw;
    const pv = run.numeric.p_pv_mw;
    const price = run.numeric.price_es_eur_per_mwh;
    const pMax = seriesMax(avail) || 1;
    const range = seriesRange(price);
    const priceMin = Math.min(0, range.min);
    const priceMax = Math.max(range.max, priceMin + 1);
    const zeroY = PROFILE_H - ((0 - priceMin) / (priceMax - priceMin)) * PROFILE_H;
    return {
      avail: areaPath(avail, pMax, PROFILE_H),
      pv: areaPath(pv, pMax, PROFILE_H),
      price: stepLinePath(price, priceMin, priceMax, PROFILE_H),
      bands: nonPositiveIntervals(price),
      zeroY,
      showZero: range.min < 0 && range.max > 0,
    };
  }, [run]);
  const last = Math.max(1, run.steps - 1);
  return (
    <>
      <svg className="ruler__svg" viewBox={`0 0 ${String(last)} ${String(PROFILE_H)}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="ruler__area ruler__area--available" d={geometry.avail} />
        <path className="ruler__area ruler__area--pv" d={geometry.pv} />
      </svg>
      <svg className="ruler__svg" aria-hidden="true">
        <defs>
          <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" className="ruler__hatch" />
          </pattern>
        </defs>
        {geometry.bands.map((b) => (
          <rect
            key={b.start}
            x={pct(b.start / last)}
            y={0}
            width={pct((Math.min(b.end + 1, last) - b.start) / last)}
            height="100%"
            fill={`url(#${patternId})`}
          />
        ))}
      </svg>
      <svg className="ruler__svg" viewBox={`0 0 ${String(last)} ${String(PROFILE_H)}`} preserveAspectRatio="none" aria-hidden="true">
        {geometry.showZero && <line className="ruler__zero" x1={0} x2={last} y1={geometry.zeroY} y2={geometry.zeroY} />}
        <path className="ruler__price" d={geometry.price} />
      </svg>
    </>
  );
});

/**
 * The tour's chart, in two lanes (ADR 0032, DESIGN §2.4): the price, with its zero and the hours at
 * or below it hatched, and the power, with the sun that was available (dotted), the sun that reaches
 * the grid (grey) and the battery in the accent colour: up when it stores, down when it delivers.
 * Each lane is one image for a screen reader, with a summary generated from the run.
 */
const DayLanes = memo(function DayLanes({ run, patternId }: { run: RunData; patternId: string }) {
  const t = useMessages();
  const locale = useLocale();
  const geometry = useMemo(() => {
    const avail = run.numeric.p_pv_ac_available_mw;
    const pv = run.numeric.p_pv_mw;
    const bess = run.numeric.p_bess_mw;
    const price = run.numeric.price_es_eur_per_mwh;
    const range = seriesRange(price);
    const priceMin = Math.min(0, range.min);
    const priceMax = Math.max(range.max, priceMin + 1);
    const toGrid = Array.from(pv, (v, i) => Math.max(0, v + Math.min(0, bess[i] ?? 0)));
    const stored = Array.from(bess, (v) => Math.max(0, -v));
    const delivered = Array.from(bess, (v) => Math.max(0, v));
    const scale = powerLaneScale(avail, bess, LANE_VB);
    const summary = profileSummary({
      localTime: run.localTime,
      timestepMin: run.manifest.timestep_min,
      price,
      pBessMw: bess,
    });
    return {
      price: stepLinePath(price, priceMin, priceMax, LANE_VB),
      bands: nonPositiveIntervals(price),
      priceZeroY: LANE_VB - ((0 - priceMin) / (priceMax - priceMin)) * LANE_VB,
      showPriceZero: range.min < 0 && range.max > 0,
      outline: topLinePath(avail, scale),
      toGrid: bandPath(toGrid, scale, "up"),
      stored: bandPath(stored, scale, "up"),
      delivered: bandPath(delivered, scale, "down"),
      powerZeroY: scale.zeroY,
      summary,
    };
  }, [run]);
  const last = Math.max(1, run.steps - 1);
  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 0) => formatQuantity(v, unit, { digits, locale });
  const sm = geometry.summary;
  const priceSummary = [
    t.timelineSummaryPrice.replace("{min}", q(sm.priceMin, "€/MWh", 2)).replace("{max}", q(sm.priceMax, "€/MWh", 2)),
    sm.nonPositiveFrom !== null && sm.nonPositiveTo !== null
      ? t.timelineSummaryNonPositive
          .replace("{hours}", formatNumber(sm.nonPositiveHours, { digits: 1, locale }))
          .replace("{from}", sm.nonPositiveFrom)
          .replace("{to}", sm.nonPositiveTo)
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const powerSummary = [
    t.timelineSummarySun,
    sm.storeFrom !== null && sm.storeTo !== null
      ? t.timelineSummaryStore.replace("{mw}", q(sm.storeMaxMw, "MW", 0)).replace("{from}", sm.storeFrom).replace("{to}", sm.storeTo)
      : "",
    sm.deliverFrom !== null && sm.deliverTo !== null
      ? t.timelineSummaryDeliver.replace("{mw}", q(sm.deliverMaxMw, "MW", 0)).replace("{from}", sm.deliverFrom).replace("{to}", sm.deliverTo)
      : sm.storeFrom === null
        ? t.timelineSummaryIdle
        : "",
  ]
    .filter(Boolean)
    .join(" ");
  const box = `0 0 ${String(last)} ${String(LANE_VB)}`;
  return (
    <>
      <div className="ruler__lane" role="img" aria-label={`${t.timelineLanePrice}. ${priceSummary}`}>
        <svg className="ruler__svg" aria-hidden="true">
          <defs>
            <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" className="ruler__hatch" />
            </pattern>
          </defs>
          {geometry.bands.map((b) => (
            <rect
              key={b.start}
              x={pct(b.start / last)}
              y={0}
              width={pct((Math.min(b.end + 1, last) - b.start) / last)}
              height="100%"
              fill={`url(#${patternId})`}
            />
          ))}
        </svg>
        <svg className="ruler__svg" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
          {geometry.showPriceZero && <line className="ruler__zero" x1={0} x2={last} y1={geometry.priceZeroY} y2={geometry.priceZeroY} />}
          <path className="ruler__price" d={geometry.price} />
        </svg>
        {geometry.showPriceZero && (
          <span className="ruler__zero-label" style={{ top: `${String(geometry.priceZeroY)}%` }} aria-hidden="true">
            0
          </span>
        )}
      </div>
      <div className="ruler__lane" role="img" aria-label={`${t.timelineLanePower}. ${powerSummary}`}>
        <svg className="ruler__svg" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
          <path className="ruler__area ruler__area--grid" d={geometry.toGrid} />
          <path className="ruler__area ruler__area--battery" d={geometry.stored} />
          <path className="ruler__area ruler__area--battery" d={geometry.delivered} />
          <line className="ruler__zero" x1={0} x2={last} y1={geometry.powerZeroY} y2={geometry.powerZeroY} />
          <path className="ruler__outline" d={geometry.outline} />
        </svg>
      </div>
    </>
  );
});

/** Event profile (Chapter 6): system frequency with grid-forming and grid-following BESS. */
function EventProfile({ event }: { event: EventData }) {
  const geometry = useMemo(() => {
    const { f_gfm_hz: gfm, f_gfl_hz: gfl, t_s: t } = event.numeric;
    const a = seriesRange(gfm);
    const b = seriesRange(gfl);
    const min = Math.min(a.min, b.min);
    const max = Math.max(a.max, b.max);
    return {
      gfm: linePath(gfm, min, max, PROFILE_H),
      gfl: linePath(gfl, min, max, PROFILE_H),
      trip: nearestIndex(t, event.manifest.contingency_time_s),
    };
  }, [event]);
  const last = Math.max(1, event.steps - 1);
  return (
    <svg className="ruler__svg" viewBox={`0 0 ${String(last)} ${String(PROFILE_H)}`} preserveAspectRatio="none" aria-hidden="true">
      <line className="ruler__trip" x1={geometry.trip} x2={geometry.trip} y1={0} y2={PROFILE_H} />
      <path className="ruler__freq ruler__freq--gfl" d={geometry.gfl} />
      <path className="ruler__freq ruler__freq--gfm" d={geometry.gfm} />
    </svg>
  );
}

/**
 * Persistent chronological ruler (`data-control="timeline"`): Play/Pause on the left (standard
 * media pattern), PV + price ruler with inline micro-legend in the center, and step 6 Event toggle
 * on the right. Chapter previous/next progression lives directly inside `StoryPanel`.
 */
export function Timeline({
  run,
  step,
  chapter,
  showChapters = true,
}: {
  run: RunData;
  step?: number;
  chapter: number;
  showChapters?: boolean;
}) {
  const storeStep = useRunStore((s) => s.step);
  const activeStep = step ?? storeStep;
  const t = useMessages();
  const locale = useLocale();
  const phone = usePhone();
  const needleGap = phone ? NEEDLE_LABEL_GAP_MOBILE : NEEDLE_LABEL_GAP;
  const patternId = `ruler-neg-${useId().replace(/[^\w-]/g, "")}`;
  const playing = useStoryStore((s) => s.playing);
  const { goToChapter, scrubTo, play, pause } = useStoryStore.getState();
  const event = useEventStore((s) => s.event);
  const eventStatus = useEventStore((s) => s.status);
  const eventCursor = useEventStore((s) => s.cursorIdx);
  const eventPlaying = useEventStore((s) => s.playing);
  const { setCursorIdx, playEvent, pauseEvent } = useEventStore.getState();
  const [dragging, setDragging] = useState(false);
  const needleRef = useRef<HTMLDivElement>(null);

  const isEvent = showChapters && chapter === EVENT_CHAPTER;
  // The tour draws the two-lane chart; «Hoy» keeps its single-lane profile until its own redesign.
  const lanes = showChapters && !isEvent;
  const eventReady = isEvent && eventStatus === "ready" && event !== null;
  const last = run.steps - 1;
  const texts = chapterTexts[locale];
  // One named mark per step of the day that has a moment of its own; the balance sits at the end.
  const marks = CHAPTERS.filter((c) => c.manifestKey !== null && c.id < BALANCE_CHAPTER).map((c) => ({
    id: c.id,
    step: chapterStep(run, c.id),
    title: texts[c.id]?.title ?? "",
  }));
  const ticks = useMemo(() => hourTicks(run.localTime, TICK_EVERY_HOURS), [run]);

  useEffect(() => {
    if (isEvent) return;
    const place = () => {
      const el = needleRef.current;
      if (!el) return;
      const f = fractionOf(getPlayhead(), run.steps);
      el.style.left = pct(f);
      const edge = needleEdge(f);
      if (edge) el.dataset.edge = edge;
      else delete el.dataset.edge;
    };
    place();
    return subscribePlayhead(place);
  }, [isEvent, run.steps, activeStep]);

  const eventLast = event ? event.steps - 1 : 0;
  const eventSec = event?.numeric.t_s[eventCursor] ?? 0;
  const eventTicks = useMemo(() => {
    if (!event) return [];
    const span = event.manifest.window_duration_s;
    return Array.from({ length: EVENT_TICK_PARTS + 1 }, (_, k) => {
      const sec = (span * k) / EVENT_TICK_PARTS;
      return { index: nearestIndex(event.numeric.t_s, sec), label: formatQuantity(sec, "s", { digits: 0, locale }) };
    });
  }, [event, locale]);

  const dayNeedleLabel = run.localTime[activeStep] ?? "";
  const battery = plainReadings(
    {
      pPvMw: 0,
      pAvailableMw: 0,
      pBessMw: run.numeric.p_bess_mw[activeStep] ?? 0,
      socPct: 0,
      pPoiMw: 0,
      priceEurPerMwh: run.numeric.price_es_eur_per_mwh[activeStep] ?? 0,
      counterfactual: false,
    },
    t,
    locale,
  );
  const dayValueText = t.timelineValueText
    .replace("{time}", dayNeedleLabel)
    .replace("{price}", battery.find((r) => r.id === "price")?.value ?? "")
    .replace("{state}", battery.find((r) => r.id === "battery")?.value ?? "");
  const playSpan = formatNumber(playbackMinutes(run.steps, run.manifest.timestep_min), { digits: 1, locale });
  const eventNeedleLabel = formatQuantity(eventSec, "s", { digits: 2, locale });
  const isPlaying = isEvent ? eventPlaying : playing;
  const speed = formatNumber(EVENT_PLAYBACK_SPEED, { digits: 1, locale });

  const dayFraction = fractionOf(activeStep, run.steps);
  const eventFraction = fractionOf(eventCursor, eventLast + 1);
  const initialEdge = needleEdge(isEvent ? eventFraction : dayFraction);

  return (
    <div className={isEvent ? "timeline timeline--event" : "timeline"}>
      <div className="timeline__group timeline__group--grow" data-control="timeline">
        <button
          type="button"
          className="timeline__button timeline__play"
          aria-label={isPlaying ? t.pause : t.play}
          aria-pressed={isPlaying}
          disabled={isEvent && !eventReady}
          onClick={() => {
            if (isEvent) {
              if (eventPlaying) pauseEvent();
              else playEvent();
            } else if (playing) pause();
            else play(run);
          }}
        >
          <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
          <span className="timeline__play-label">{isPlaying ? t.pause : t.play}</span>
          <span className="timeline__speed">
            {isEvent ? t.speedFactor.replace("{speed}", speed) : t.timelinePlaySpan.replace("{minutes}", playSpan)}
          </span>
        </button>

        <div className={lanes ? "ruler ruler--lanes" : showChapters ? "ruler" : "ruler ruler--plain"}>
          {showChapters && (
            <div className="ruler__head">
              <ol className="ruler__marks" aria-label={t.chapterMarks}>
                {!isEvent &&
                  marks.map((m) => (
                    <li key={m.id} className="ruler__mark-slot" style={{ left: pct(fractionOf(m.step, run.steps)) }}>
                      <button
                        type="button"
                        className="ruler__mark"
                        title={m.title}
                        aria-current={m.id === chapter ? "step" : undefined}
                        onClick={() => {
                          goToChapter(run, m.id);
                        }}
                      >
                        {m.title}
                      </button>
                    </li>
                  ))}
                {isEvent && (
                  <li className="ruler__event-caption" aria-hidden="true">
                    {t.timelineEventCaption}
                  </li>
                )}
              </ol>
            </div>
          )}

          {lanes && (
            <div className="ruler__labels" aria-hidden="true">
              <span className="ruler__label">{t.timelineLanePrice}</span>
              <span className="ruler__label">{t.timelineLanePower}</span>
            </div>
          )}

          <div className={lanes ? "ruler__track ruler__track--lanes" : "ruler__track"}>
            {isEvent ? (
              eventReady && <EventProfile event={event} />
            ) : lanes ? (
              <DayLanes run={run} patternId={patternId} />
            ) : (
              <DayProfile run={run} patternId={patternId} />
            )}
            {isEvent ? (
              <input
                className="timeline__range"
                type="range"
                min={0}
                max={eventLast}
                step={1}
                value={eventReady ? eventCursor : 0}
                disabled={!eventReady}
                aria-label={t.eventTimeScrub}
                aria-valuetext={eventNeedleLabel}
                onPointerDown={() => {
                  setDragging(true);
                }}
                onPointerUp={() => {
                  setDragging(false);
                }}
                onBlur={() => {
                  setDragging(false);
                }}
                onChange={(e) => {
                  setCursorIdx(Number(e.currentTarget.value));
                }}
              />
            ) : (
              <input
                className="timeline__range"
                type="range"
                min={0}
                max={last}
                step={1}
                value={activeStep}
                aria-label={t.timeline}
                aria-valuetext={lanes ? dayValueText : dayNeedleLabel}
                onPointerDown={() => {
                  setDragging(true);
                }}
                onPointerUp={() => {
                  setDragging(false);
                }}
                onBlur={() => {
                  setDragging(false);
                }}
                onChange={(e) => {
                  scrubTo(run, Number(e.currentTarget.value));
                }}
              />
            )}
            <div
              ref={isEvent ? undefined : needleRef}
              className={dragging ? "ruler__needle ruler__needle--dragging" : "ruler__needle"}
              data-edge={initialEdge}
              style={isEvent ? { left: pct(eventFraction) } : undefined}
              aria-hidden="true"
            >
              <span className="ruler__needle-label">{isEvent ? eventNeedleLabel : dayNeedleLabel}</span>
            </div>
          </div>

          <div className="ruler__footer" aria-hidden="true">
            <div className="ruler__ticks">
              {(isEvent ? eventTicks : lanes ? ticksClearOfNeedle(ticks, run.steps, activeStep, needleGap) : ticks).map((tick) => (
                <span
                  key={tick.index}
                  className="ruler__tick"
                  style={{ left: pct(fractionOf(tick.index, isEvent ? eventLast + 1 : run.steps)) }}
                >
                  {tick.label}
                </span>
              ))}
            </div>
            {!isEvent && !lanes && (
              <span className="ruler__legend">
                <span className="ruler__legend-item">
                  <span className="ruler__swatch ruler__swatch--pv" />
                  {t.timelineLegendPv}
                </span>
                <span className="ruler__legend-item">
                  <span className="ruler__swatch ruler__swatch--price" />
                  {t.timelineLegendPrice}
                </span>
                <span className="ruler__legend-item">
                  <span className="ruler__swatch ruler__swatch--neg" />
                  {t.timelineLegendNeg}
                </span>
              </span>
            )}
          </div>
        </div>

        {isEvent && (
          <>
            <span className="timeline__axis-break" aria-hidden="true">
              ‖
            </span>
            <button
              type="button"
              className="timeline__button timeline__event-mark"
              aria-current="step"
              aria-label={`${t.timelineAnnexShort} — ${texts[EVENT_CHAPTER]?.title ?? ""}`}
              onClick={() => {
                goToChapter(run, previousChapterId(EVENT_CHAPTER));
              }}
            >
              {t.timelineAnnexShort}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
