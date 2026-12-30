/** The cover (PRODUCT §4, ADR 0049): the visitor is the battery. It holds the sun of midday and lets it go when it wants. */
import { formatNumber, formatQuantity } from "@vega/units";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useLocation } from "wouter";
import { savesData } from "../data/connection";
import { routeMeta, useLocale, useMessages } from "../i18n";
import { formatRunDate } from "../story/runDate";
import { prefersReducedMotion } from "../story/storyStore";
import { CoverFace, CoverLinks } from "./CoverFace";
import { RELEASE_QUERY, useCoverStore } from "./coverStore";
import { FrameReel } from "./frames";
import { advance, interrupt, isRunning, lift, press, tap, type Hold } from "./gesture";
import { bessMwAt, clockOf, outcomeOf, planOf, priceAt, socAt, type HoldDay } from "./holdPlans";
import { PriceChart, type ChartHand } from "./PriceChart";
import { useCoverFormat } from "./useCoverFormat";
import { buttonOf, sentenceOf } from "./words";

/** A longer gap between two frames counts as this: a stall delays the day instead of skipping it. */
const LONGEST_FRAME_MS = 50;
/** Seconds that the battery takes to light up or go out in the picture. */
const FADE_S = 0.18;
const HOLD_KEYS = [" ", "Enter"];
/** A click this soon after a pointer is the one that the pointer makes. */
const CLICK_AFTER_MS = 500;

const write = (el: HTMLElement | null, text: string): void => {
  if (el && el.textContent !== text) el.textContent = text;
};

/** Which of the two states of the battery the picture shows now. */
function batteryAt(day: HoldDay, hold: Hold): { readonly storing: boolean; readonly selling: boolean } {
  const at = Math.min(hold.at, day.end - 1);
  if (hold.release !== null) return { storing: false, selling: hold.at >= hold.release && bessMwAt(day, planOf(day, hold.release), at) > 0 };
  return { storing: hold.phase !== "idle" && bessMwAt(day, planOf(day, day.end), at) < 0, selling: false };
}

export function HoldCover({ live, onFilm }: { readonly live: boolean; /** Null where there is no scene to film. */ readonly onFilm: (() => void) | null }) {
  const t = useMessages();
  const locale = useLocale();
  const [location, navigate] = useLocation();
  const format = useCoverFormat();
  const day = useCoverStore((s) => s.day);
  const failed = useCoverStore((s) => s.failed);
  const phase = useCoverStore((s) => s.hold?.phase ?? null);
  const release = useCoverStore((s) => s.hold?.release ?? null);
  const tries = useCoverStore((s) => s.hold?.tries);
  const sentence = useCoverStore((s) => (s.day && s.hold ? sentenceOf(s.day, s.hold) : "coverIdle"));
  const does = useCoverStore((s) => (s.day && s.hold ? buttonOf(s.day, s.hold) : "coverHold"));
  const { load, play } = useCoverStore.getState();

  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef<HTMLParagraphElement>(null);
  const price = useRef<HTMLElement>(null);
  const charge = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const chart = useRef<ChartHand>(null);
  const reel = useRef<FrameReel | null>(null);
  const fade = useRef({ hold: 0, sell: 0 });
  const frame = useRef(0);

  useEffect(() => {
    void load();
  }, [load]);

  /** Writes what changes at every frame straight on the page. */
  const paint = useCallback(() => {
    const { day: d, hold } = useCoverStore.getState();
    if (!d || !hold) return;
    write(clock.current, clockOf(d, hold.at));
    // Rounded first: a hair under zero is zero, not minus zero.
    write(price.current, formatNumber(Math.round(priceAt(d, hold.at)) + 0, { digits: 0, locale }));
    const soc = socAt(d, planOf(d, hold.release ?? d.end), hold.at);
    write(charge.current, formatQuantity(soc, "%", { digits: 0, locale }));
    button.current?.style.setProperty("--charge", (soc / 100).toFixed(4));
    chart.current?.move(hold);
    const ctx = hold.phase === "idle" ? null : canvas.current?.getContext("2d");
    if (ctx && reel.current?.draw(ctx, { at: hold.at, ...fade.current })) ctx.canvas.dataset["drawn"] = "true";
  }, [locale]);

  const wake = useCallback(() => {
    if (frame.current !== 0) return;
    let last = 0;
    const calm = prefersReducedMotion();
    const next = (now: number): void => {
      frame.current = 0;
      const seconds = last === 0 ? 0 : Math.min(now - last, LONGEST_FRAME_MS) / 1000;
      last = now;
      play((h, d) => advance(h, d, seconds, calm));
      const { day: d, hold } = useCoverStore.getState();
      if (!d || !hold) return;
      const { storing, selling } = batteryAt(d, hold);
      const towards = (from: number, on: boolean): number => {
        const to = on ? 1 : 0;
        const step = calm ? 1 : seconds / FADE_S;
        return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
      };
      fade.current = { hold: towards(fade.current.hold, storing), sell: towards(fade.current.sell, selling) };
      paint();
      const settled = fade.current.hold === (storing ? 1 : 0) && fade.current.sell === (selling ? 1 : 0);
      if (isRunning(hold) || !settled) frame.current = requestAnimationFrame(next);
    };
    frame.current = requestAnimationFrame(next);
  }, [paint, play]);

  // What the visitor finds: the day at rest, or closed if it comes back or the address says so.
  useLayoutEffect(() => {
    paint();
    wake();
  }, [day, phase, paint, wake]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      play(interrupt);
    },
    [play],
  );

  // The pictures, once what can be read is there.
  const hasDay = day !== null;
  useEffect(() => {
    if (!hasDay) return undefined;
    const pictures = new FrameReel(prefersReducedMotion(), paint);
    reel.current = pictures;
    void pictures.load(format, savesData() ? 1 : undefined);
    return () => {
      pictures.close();
      reel.current = null;
    };
  }, [hasDay, format, paint]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return undefined;
    const size = new ResizeObserver(() => {
      const scale = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(el.clientWidth * scale);
      el.height = Math.round(el.clientHeight * scale);
      paint();
    });
    size.observe(el);
    return () => {
      size.disconnect();
    };
  }, [paint]);

  // The system may take the finger or the page away: the day waits, and nothing is sold.
  useEffect(() => {
    const stop = (): void => {
      play(interrupt);
    };
    const onHidden = (): void => {
      if (document.hidden) stop();
    };
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [play]);

  // The address keeps the hour, so that a shared link opens the same day.
  useEffect(() => {
    if (!day) return;
    const query = new URLSearchParams(window.location.search);
    if (phase === "closed" && release !== null) query.set(RELEASE_QUERY, clockOf(day, release));
    else if (phase === "storing") query.delete(RELEASE_QUERY);
    else return;
    const search = query.toString().replaceAll("%3A", ":");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${search === "" ? "" : `?${search}`}`);
  }, [day, phase, release, location]);

  /** The finger that holds the button. Another one on it changes nothing. */
  const finger = useRef<number | null>(null);
  /** When a pointer last touched the button: it already did what the click that follows would do. */
  const touchedAt = useRef(Number.NEGATIVE_INFINITY);
  const act = (change: typeof press): void => {
    play((h, d) => change(h, d, performance.now()));
    wake();
  };
  const onPointerDown = (e: PointerEvent<HTMLButtonElement>): void => {
    touchedAt.current = performance.now();
    if (e.button !== 0 || (finger.current !== null && !e.isPrimary)) return;
    finger.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The finger may have gone already.
    }
    act(press);
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!HOLD_KEYS.includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) act(press);
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (!HOLD_KEYS.includes(e.key)) return;
    e.preventDefault();
    act(lift);
  };

  const ending = day && phase === "closed" && release !== null ? outcomeOf(day, release) : null;
  const money = (value: number): string => formatQuantity(value, "€", { digits: 0, locale });
  const fill = (text: string): string => (day && release !== null ? text.replace("{time}", clockOf(day, release)) : text);
  const basis = useMemo(() => (day ? t.coverBasis.replace("{date}", formatRunDate(day.date, locale)).replace("{start}", clockOf(day, day.start)) : ""), [day, t, locale]);
  const bar = (value: number, name: string, className: string) =>
    day && (
      <p className={`cover__bar ${className}`} style={{ "--share": (value / day.bestEur).toFixed(4) }}>
        <strong className="cover__amount">{money(value)}</strong> {name}
      </p>
    );

  return (
    <CoverFace
      t={t}
      live={live}
      description={routeMeta(location).description}
      sky={
        <>
          <canvas ref={canvas} className="cover__canvas" aria-hidden="true" data-idle={phase === "idle" || phase === null || undefined} />
          {day && <p className="cover__clock" ref={clock} />}
          {day && (
            <p className="cover__price" hidden={phase === "closed"}>
              <strong ref={price} /> €/MWh
            </p>
          )}
        </>
      }
      said={
        <>
          <p className="cover__sentence" data-ending={ending ? true : undefined}>
            {failed ? t.coverPlansError : fill(t[sentence])}
          </p>
          {ending && (
            <>
              {bar(ending.withoutEur, t.coverWithout, "cover__bar--without")}
              {bar(ending.withEur, t.coverWithYours, "cover__bar--with")}
              <p className="cover__basis">{basis}</p>
            </>
          )}
        </>
      }
      chart={day && tries && <PriceChart ref={chart} day={day} tries={tries} closed={phase === "closed"} t={t} locale={locale} />}
      button={
        failed ? (
          <button type="button" className="cover__hold" onClick={() => void load()}>
            <span className="cover__does">{t.errorActionReload}</span>
          </button>
        ) : (
          <button
            ref={button}
            type="button"
            className="cover__hold"
            disabled={!day}
            data-phase={phase ?? undefined}
            onPointerDown={onPointerDown}
            onPointerUp={(e) => {
              touchedAt.current = performance.now();
              if (e.pointerId !== finger.current) return;
              finger.current = null;
              act(lift);
            }}
            onPointerCancel={() => {
              finger.current = null;
              play(interrupt);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
            }}
            onKeyDown={onKeyDown}
            onKeyUp={onKeyUp}
            onBlur={() => {
              play(interrupt);
            }}
            onClick={() => {
              // Only a screen reader or a switch clicks without a pointer: one tap to begin, another to sell.
              if (performance.now() - touchedAt.current > CLICK_AFTER_MS) act(tap);
            }}
          >
            <span className="cover__does">{t[does]}</span>
            {day && (
              <span className="cover__battery">
                {t.coverBattery} <span className="cover__charge" ref={charge} />
              </span>
            )}
          </button>
        )
      }
      links={<CoverLinks t={t} locale={locale} go={navigate} onFilm={onFilm} />}
    />
  );
}
