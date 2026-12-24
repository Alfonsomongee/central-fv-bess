/** The year as a tapestry: days across, hours up, in the order of the field above it and with the same cursor. */
import { useEffect, useMemo, useRef, type PointerEvent } from "react";
import type { YearRasterData } from "../data/yearRaster";
import { useLocale, useMessages } from "../i18n";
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
  const t = useMessages();
  const locale = useLocale();
  const canvas = useRef<HTMLCanvasElement>(null);
  const months = useMemo(() => monthStarts(raster), [raster]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const { days, quarters } = raster;
    const px = paintYear(raster, ratedMw);
    const image = ctx.createImageData(days, quarters);
    // Midnight is at the foot, as in the field.
    for (let q = 0; q < quarters; q++) image.data.set(px.subarray(q * days * 4, (q + 1) * days * 4), (quarters - 1 - q) * days * 4);
    ctx.putImageData(image, 0, 0);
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
        <canvas className="tapestry__paint" ref={canvas} width={raster.days} height={raster.quarters} aria-hidden="true" />
        {cell && (
          <>
            <span className="tapestry__day" style={{ left: pct((cell.day + 0.5) / raster.days) }} />
            <span className="tapestry__hour" style={{ bottom: pct((cell.quarter + 0.5) / raster.quarters) }} />
          </>
        )}
        {HOURS.map((h) => (
          <span key={h} className="tapestry__tick" data-edge={h === 0 ? "foot" : h === 24 ? "top" : undefined} style={{ bottom: pct(h / 24) }} aria-hidden="true">
            {`${String(h)} h`}
          </span>
        ))}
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
