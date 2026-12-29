/** The year as a tapestry: days across, hours up, in the order of the field above it and with the same cursor. */
import { useEffect, useMemo, useRef, type PointerEvent } from "react";
import type { YearRasterData } from "../data/yearRaster";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { monthLabel } from "./format";
import { cellForKey, monthStarts, type YearCell } from "./yearCells";
import { paintYear } from "./yearPaint";

const HOURS = [0, 6, 12, 18, 24];
/** Where the keys start when nothing is chosen: noon of the middle of the year. */
const START_SHARE = 0.5;

const pct = (share: number): string => `${(share * 100).toFixed(3)}%`;

export function Tapestry({
  raster,
  ratedMw,
  cell,
  onCell,
  readingId,
}: {
  readonly raster: YearRasterData;
  readonly ratedMw: number;
  readonly cell: YearCell | null;
  readonly onCell: (cell: YearCell | null) => void;
  readonly readingId: string;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const canvas = useRef<HTMLCanvasElement>(null);
  const months = useMemo(() => monthStarts(raster), [raster]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const { days, quarters } = raster;
    const px = paintYear(raster, ratedMw);
    const image = new ImageData(days, quarters);
    // Midnight is at the foot, as in the field.
    for (let q = 0; q < quarters; q++) image.data.set(px.subarray(q * days * 4, (q + 1) * days * 4), (quarters - 1 - q) * days * 4);
    const small = new OffscreenCanvas(days, quarters);
    small.getContext("2d")?.putImageData(image, 0, 0);
    // A day is not a whole number of pixels wide: each pixel takes its share of the days that it holds, so that all of them measure the same.
    const weave = (): void => {
      const [w, h] = [el.clientWidth, el.clientHeight].map((v) => Math.round(v * window.devicePixelRatio)) as [number, number];
      if (w === 0 || h === 0) return;
      const [across, up] = [Math.ceil(w / days), Math.ceil(h / quarters)];
      const large = new OffscreenCanvas(days * across, quarters * up);
      const whole = large.getContext("2d");
      if (!whole) return;
      whole.imageSmoothingEnabled = false;
      whole.drawImage(small, 0, 0, large.width, large.height);
      el.width = w;
      el.height = h;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(large, 0, 0, w, h);
    };
    const watch = new ResizeObserver(weave);
    watch.observe(el);
    return () => {
      watch.disconnect();
    };
  }, [raster, ratedMw]);

  const at = (e: PointerEvent<HTMLElement>): YearCell => {
    const r = e.currentTarget.getBoundingClientRect();
    const share = (v: number, size: number): number => Math.min(0.99999, Math.max(0, v / size));
    return {
      day: Math.floor(share(e.clientX - r.left, r.width) * raster.days),
      quarter: Math.floor((1 - Math.max(0.00001, share(e.clientY - r.top, r.height))) * raster.quarters),
    };
  };

  return (
    <div className="tapestry">
      <div className="tapestry__hours" aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h} data-edge={h === 0 ? "foot" : h === 24 ? "top" : undefined} style={{ bottom: pct(h / 24) }}>
            {`${String(h)} h`}
          </span>
        ))}
      </div>
      <div
        className="tapestry__cloth"
        role="application"
        tabIndex={0}
        aria-label={`${t.yearTapestryLabel} ${t.yearTapestryKeys}`}
        aria-describedby={readingId}
        onPointerMove={(e) => {
          onCell(at(e));
        }}
        onPointerDown={(e) => {
          onCell(at(e));
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") onCell(null);
        }}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          const from = cell ?? { day: Math.floor(raster.days * START_SHARE), quarter: raster.quarters / 2 };
          const to = cellForKey(raster, from, e.key);
          if (!to) return;
          e.preventDefault();
          onCell(cell ? to : from);
        }}
      >
        <canvas className="tapestry__paint" ref={canvas} aria-hidden="true" />
        {cell && (
          <>
            <span className="tapestry__day" style={{ left: pct((cell.day + 0.5) / raster.days) }} />
            <span className="tapestry__hour" style={{ bottom: pct((cell.quarter + 0.5) / raster.quarters) }} />
          </>
        )}
      </div>
      <div className="tapestry__months" aria-hidden="true">
        {months.map(({ month, day }, i) => (
          <span key={month} style={{ left: pct(day / raster.days), width: pct(((months[i + 1]?.day ?? raster.days) - day) / raster.days) }}>
            {monthLabel(month, locale).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}
