/** The price of the day under the plant: what has gone by in ink, what the battery sells in its colour. */
import { formatQuantity, type Locale } from "@vega/units";
import { useImperativeHandle, useMemo, useRef, type Ref } from "react";
import type { Messages } from "../i18n";
import type { Hold } from "./gesture";
import { clockOf, planOf, priceAt, soldUntil, type HoldDay } from "./holdPlans";

/** Quarters between two hours written under the chart. */
const HOUR_MARKS = 12;

export interface ChartHand {
  /** Moves the hand of the chart, without going through React: it is called at each frame. */
  readonly move: (hold: Hold) => void;
}

export function PriceChart({ day, tries, closed, t, locale, ref }: { readonly day: HoldDay; readonly tries: readonly number[]; readonly closed: boolean; readonly t: Messages; readonly locale: Locale; readonly ref: Ref<ChartHand> }) {
  const lived = useRef<SVGRectElement>(null);
  const sold = useRef<SVGRectElement>(null);
  const now = useRef<HTMLSpanElement>(null);
  const span = day.end - day.start;
  const { line, area, zero, y } = useMemo(() => {
    const low = Math.min(0, ...day.priceEur);
    const heightOf = (price: number): number => 100 * (1 - (price - low) / (day.peakPriceEur - low));
    const steps = day.priceEur.map((p, i) => `L${String(i)} ${heightOf(p).toFixed(2)}H${String(i + 1)}`).join("");
    const ground = heightOf(0);
    return { line: `M${steps.slice(1)}`, area: `M0 ${ground.toFixed(2)}${steps}V${ground.toFixed(2)}Z`, zero: ground, y: heightOf };
  }, [day]);

  useImperativeHandle(ref, () => {
    const place = (el: HTMLElement, at: number): void => {
      el.style.left = `${((100 * (at - day.start)) / span).toFixed(2)}%`;
      el.style.top = `${y(priceAt(day, at)).toFixed(2)}%`;
    };
    return {
      move: ({ phase, at, release }) => {
        lived.current?.setAttribute("width", String(Math.max(0, at - day.start)));
        const from = release ?? day.end;
        const to = release === null ? from : Math.max(from, Math.min(at, soldUntil(day, planOf(day, release))));
        sold.current?.setAttribute("x", String(from - day.start));
        sold.current?.setAttribute("width", String(to - from));
        if (!now.current) return;
        now.current.hidden = phase === "idle" || phase === "closed";
        place(now.current, at);
      },
    };
  }, [day, span, y]);

  const peak = day.start + day.priceEur.indexOf(day.peakPriceEur);
  const price = (value: number): string => formatQuantity(value, "€/MWh", { digits: 0, locale });
  const label = t.coverChartLabel
    .replace("{start}", clockOf(day, day.start))
    .replace("{end}", clockOf(day, day.end))
    .replace("{first}", price(Math.round(day.priceEur[0] ?? 0) + 0))
    .replace("{max}", price(day.peakPriceEur))
    .replace("{time}", clockOf(day, peak));
  const marks = Array.from({ length: Math.floor(span / HOUR_MARKS) + 1 }, (_, i) => i * HOUR_MARKS);
  const left = (quarters: number): string => `${((100 * quarters) / span).toFixed(2)}%`;
  return (
    <>
      <div className="cover__plot" role="img" aria-label={label}>
        <svg viewBox={`0 0 ${String(span)} 100`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id="cover-lived">
              <rect ref={lived} x="0" y="-10" width="0" height="120" />
            </clipPath>
            <clipPath id="cover-sold">
              <rect ref={sold} x={span} y="-10" width="0" height="120" />
            </clipPath>
          </defs>
          <path className="cover__sold" d={area} clipPath="url(#cover-sold)" />
          <path className="cover__ground" d={`M0 ${zero.toFixed(2)}H${String(span)}`} />
          <path className="cover__ahead" d={line} />
          <path className="cover__lived" d={line} clipPath="url(#cover-lived)" />
        </svg>
        {tries.filter((q) => q < day.end).map((q) => (
          <span key={q} className="cover__try" style={{ left: left(q - day.start), top: `${y(priceAt(day, q)).toFixed(2)}%` }} />
        ))}
        <span ref={now} className="cover__now" hidden />
        {/* When the day has closed the money is what is read, and the peak is one figure too many. */}
        <span className="cover__caption">{closed ? t.coverChartName : t.coverChartPeak.replace("{max}", price(day.peakPriceEur))}</span>
      </div>
      <div className="cover__hours" aria-hidden="true">
        {marks.map((q) => (
          <span key={q} style={{ left: left(q) }}>
            {clockOf(day, day.start + q)}
          </span>
        ))}
      </div>
    </>
  );
}
