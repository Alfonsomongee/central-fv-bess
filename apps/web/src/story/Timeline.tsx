import { formatNumber, formatQuantity } from "@vega/units";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { EVENT_PLAYBACK_SPEED, useEventStore, type EventData } from "../data/event";
import type { RunData } from "../data/run";
import { getPlayhead, subscribePlayhead } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { PLAYBACK_SPEED } from "./playback";
import { CHAPTERS, chapterStep, chapterTexts, EVENT_CHAPTER } from "./story";
import { useStoryStore } from "./storyStore";
import {
  areaPath,
  fractionOf,
  hourTicks,
  linePath,
  nearestIndex,
  nonPositiveIntervals,
  seriesMax,
  seriesRange,
  stepLinePath,
} from "./timelineProfile";

const PROFILE_H = 100;
const TICK_EVERY_HOURS = 6;
const EVENT_TICK_PARTS = 4;

const pct = (f: number): string => `${String(f * 100)}%`;

/** Day profile: PV available and generated, the <= 0 price band and the stepped OMIE price. */
function DayProfile({ run, patternId }: { run: RunData; patternId: string }) {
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
}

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
  step: number;
  chapter: number;
  showChapters?: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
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
  const eventReady = isEvent && eventStatus === "ready" && event !== null;
  const last = run.steps - 1;
  const texts = chapterTexts[locale];
  const marks = CHAPTERS.filter((c) => c.manifestKey !== null).map((c) => ({
    id: c.id,
    step: chapterStep(run, c.id),
    title: texts[c.id]?.title ?? "",
  }));
  const ticks = useMemo(() => hourTicks(run.localTime, TICK_EVERY_HOURS), [run]);

  useEffect(() => {
    if (isEvent) return;
    const place = () => {
      const el = needleRef.current;
      if (el) el.style.left = pct(fractionOf(getPlayhead(), run.steps));
    };
    place();
    return subscribePlayhead(place);
  }, [isEvent, run.steps, step]);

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

  const dayNeedleLabel = run.localTime[step] ?? "";
  const eventNeedleLabel = formatQuantity(eventSec, "s", { digits: 2, locale });
  const isPlaying = isEvent ? eventPlaying : playing;
  const speed = isEvent
    ? formatNumber(EVENT_PLAYBACK_SPEED, { digits: 1, locale })
    : formatNumber(PLAYBACK_SPEED, { digits: 0, locale });

  return (
    <div className={isEvent ? "timeline timeline--event" : "timeline"}>
      <div className="timeline__group timeline__group--grow" data-control="timeline">
        <button
          type="button"
          className="timeline__button timeline__play"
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
          <span>{isPlaying ? t.pause : t.play}</span>
          <span className="timeline__speed">{t.speedFactor.replace("{speed}", speed)}</span>
        </button>

        <div className={showChapters ? "ruler" : "ruler ruler--plain"}>
          {showChapters && (
            <div className="ruler__head">
              <ol className="ruler__marks" aria-label={t.chapterMarks}>
                {!isEvent &&
                  marks.map((m) => (
                    <li key={m.id} className="ruler__mark-slot" style={{ left: pct(fractionOf(m.step, run.steps)) }}>
                      <button
                        type="button"
                        className="ruler__mark"
                        title={`${String(m.id)} — ${m.title}`}
                        aria-label={`${String(m.id)} — ${m.title}`}
                        aria-current={m.id === chapter ? "step" : undefined}
                        onClick={() => {
                          goToChapter(run, m.id);
                        }}
                      >
                        {m.id}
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

          <div className="ruler__track">
            {isEvent ? eventReady && <EventProfile event={event} /> : <DayProfile run={run} patternId={patternId} />}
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
                value={step}
                aria-label={t.timeline}
                aria-valuetext={dayNeedleLabel}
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
              style={isEvent ? { left: pct(fractionOf(eventCursor, eventLast + 1)) } : undefined}
              aria-hidden="true"
            >
              <span className="ruler__needle-label">{isEvent ? eventNeedleLabel : dayNeedleLabel}</span>
            </div>
          </div>

          <div className="ruler__footer" aria-hidden="true">
            <div className="ruler__ticks">
              {(isEvent ? eventTicks : ticks).map((tick) => (
                <span
                  key={tick.index}
                  className="ruler__tick"
                  style={{ left: pct(fractionOf(tick.index, isEvent ? eventLast + 1 : run.steps)) }}
                >
                  {tick.label}
                </span>
              ))}
            </div>
            {!isEvent && (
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

        {showChapters && (
          <>
            <span className="timeline__axis-break" aria-hidden="true">
              ‖
            </span>
            <button
              type="button"
              className="timeline__button timeline__event-mark"
              aria-current={isEvent ? "step" : undefined}
              aria-label={`${String(EVENT_CHAPTER)} — ${texts[EVENT_CHAPTER]?.title ?? ""}`}
              onClick={() => {
                goToChapter(run, isEvent ? EVENT_CHAPTER - 1 : EVENT_CHAPTER);
              }}
            >
              {EVENT_CHAPTER} {t.timelineEventShort}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
