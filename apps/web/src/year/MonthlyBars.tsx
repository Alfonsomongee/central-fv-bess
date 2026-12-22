import { color, fontFamily } from "@vega/ui-tokens";
import { formatQuantity, type Locale } from "@vega/units";
import { useState } from "react";
import { monthLabel } from "./format";

interface MonthRow {
  readonly month: string;
  readonly withBess: number;
  readonly without: number;
}

/**
 * Grouped bars, one pair per month: revenue with the battery (light) and without it (dim). Plain SVG so
 * the chart reads the same on a phone; the month-by-month table stays below as the exact source.
 * Hovering or focusing a month lights it and gives its figures in the line under the chart.
 */
export function MonthlyBars({
  rows,
  locale,
  withLabel,
  withoutLabel,
  addedLabel,
  hint,
  ariaTemplate,
}: {
  rows: readonly MonthRow[];
  locale: Locale;
  withLabel: string;
  withoutLabel: string;
  addedLabel: string;
  hint: string;
  ariaTemplate: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const width = 720;
  const height = 200;
  const pad = { top: 8, right: 8, bottom: 26, left: 8 };
  const max = Math.max(1, ...rows.flatMap((r) => [r.withBess, r.without]));
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / Math.max(1, rows.length);
  const barW = Math.max(2, slot * 0.34);
  const y = (v: number) => pad.top + plotH - (Math.max(0, v) / max) * plotH;
  const eur = (v: number) => formatQuantity(v, "€", { digits: 0, locale });
  const best = rows.reduce<MonthRow | null>((acc, r) => (acc === null || r.withBess - r.without > acc.withBess - acc.without ? r : acc), null);
  const aria =
    best === null
      ? ""
      : ariaTemplate
          .replace("{month}", monthLabel(best.month, locale))
          .replace("{added}", eur(best.withBess - best.without));
  const describe = (r: MonthRow) =>
    `${monthLabel(r.month, locale)}: ${withLabel} ${eur(r.withBess)} · ${withoutLabel} ${eur(r.without)} · ${addedLabel} ${eur(r.withBess - r.without)}`;
  const current = active === null ? null : (rows[active] ?? null);
  return (
    <figure className="year-bars">
      <svg viewBox={`0 0 ${String(width)} ${String(height)}`} role="group" aria-label={aria} preserveAspectRatio="xMidYMid meet">
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke={color.line} />
        {rows.map((r, i) => {
          const x0 = pad.left + i * slot + (slot - 2 * barW - 2) / 2;
          const dim = active !== null && active !== i;
          return (
            <g
              key={r.month}
              className={dim ? "year-bars__month year-bars__month--dim" : "year-bars__month"}
              tabIndex={0}
              role="img"
              aria-label={describe(r)}
              onMouseEnter={() => {
                setActive(i);
              }}
              onMouseLeave={() => {
                setActive(null);
              }}
              onFocus={() => {
                setActive(i);
              }}
              onBlur={() => {
                setActive(null);
              }}
            >
              <rect className="year-bars__hit" x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} />
              <rect x={x0} y={y(r.withBess)} width={barW} height={pad.top + plotH - y(r.withBess)} fill={color.textPrimary} />
              <rect x={x0 + barW + 2} y={y(r.without)} width={barW} height={pad.top + plotH - y(r.without)} fill={color.controlRoomNormal} />
              <text
                x={pad.left + i * slot + slot / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill={active === i ? color.textPrimary : color.textSecondary}
                fontFamily={fontFamily.sans}
              >
                {monthLabel(r.month, locale).slice(0, 3)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="year-bars__legend">
        <span className="year-bars__key year-bars__key--with">{withLabel}</span>
        <span className="year-bars__key year-bars__key--without">{withoutLabel}</span>
      </figcaption>
      <p className="year-chart__readout" aria-live="polite">
        {current === null ? <span className="year-chart__hint">{hint}</span> : describe(current)}
      </p>
    </figure>
  );
}
