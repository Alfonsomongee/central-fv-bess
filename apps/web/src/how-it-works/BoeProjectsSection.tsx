/**
 * Real PV + BESS hybridisation projects from BOE-B notices next to the fictitious plant (ADR 0036).
 * Two strip plots, one measure each (no shared axis), and the table they come from. Only rows a
 * person verified reach this component; with none, it says how many notices await review.
 */
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  plantMetrics,
  projectMetrics,
  type BoeProjects,
  type EnergyBasis,
  type HybridMetrics,
} from "../data/boeProjects";
import { formatDay } from "../data/localDate";
import type { Registry } from "../data/registry";
import { useStrokes } from "../draw/useStrokes";
import type { PageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { stackDots } from "./stackDots";

interface Props {
  readonly data: BoeProjects;
  readonly registry: Registry;
  readonly locale: Locale;
  readonly t: PageMessages;
}

/** Until the figure is measured. */
const FIRST_WIDTH = 720;
/** Room that a character of the label of the plant takes, to know which side of its line it fits on. */
const CHAR_PX = 7.5;
const PAD_X = 16;
/** Room above the dots for the plant label. */
const TOP = 18;
/** Vertical step between dots that fall on the same spot (stacked, not hidden). */
const STACK = 11;
/** Dots closer than this, in px, stack: a dot with its stroke. */
const DOT_ROOM = 11;

function basisLabel(basis: EnergyBasis, t: PageMessages): string {
  switch (basis) {
    case "util":
      return t.hiwBoeBasisUsable;
    case "nominal":
      return t.hiwBoeBasisNominal;
    case "instalada":
      return t.hiwBoeBasisInstalled;
    case "comienzo_de_vida":
      return t.hiwBoeBasisBol;
  }
}

interface StripPoint {
  readonly id: string;
  readonly value: number;
  readonly title: string;
}

function Strip(props: {
  readonly label: string;
  readonly max: number;
  readonly ticks: readonly number[];
  readonly digits: number;
  readonly points: readonly StripPoint[];
  readonly plant: number;
  readonly plantLabel: string;
  readonly locale: Locale;
  readonly testId: string;
  readonly strokes: CSSProperties;
}) {
  // Drawn at the width it has on screen, so that its text stays at its size on a phone and on a wide page.
  const figure = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState(FIRST_WIDTH);
  useLayoutEffect(() => {
    const el = figure.current;
    if (!el) return undefined;
    const measure = (): void => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);
  const x = (v: number) => PAD_X + (v / props.max) * (width - 2 * PAD_X);
  const fmt = (v: number) => formatNumber(v, { digits: props.digits, locale: props.locale });
  const sorted = [...props.points].sort((a, b) => a.value - b.value);
  const rows = stackDots(
    sorted.map((p) => x(p.value)),
    DOT_ROOM,
  );
  const placed = sorted.map((p, i) => ({ ...p, k: rows[i] ?? 0 }));
  const maxK = Math.max(0, ...placed.map((p) => p.k));
  const axisY = TOP + 14 + STACK * maxK;
  const height = axisY + 20;
  const px = x(props.plant);
  const label = `${props.plantLabel}: ${fmt(props.plant)}`;
  const anchor = px > width * 0.75 || px + 4 + label.length * CHAR_PX > width ? "end" : "start";
  return (
    <figure className="hiw-strip" data-testid={props.testId} ref={figure}>
      <figcaption className="hiw-strip__label">{props.label}</figcaption>
      <svg height={height} className="hiw-strip__svg" style={props.strokes} role="img" aria-label={props.label}>
        <line className="hiw-strip__axis" x1={PAD_X} x2={width - PAD_X} y1={axisY} y2={axisY} />
        {props.ticks.map((v) => (
          <g key={v}>
            <line className="hiw-strip__tick" x1={x(v)} x2={x(v)} y1={axisY} y2={axisY + 4} />
            <text className="hiw-strip__tick-text" x={x(v)} y={axisY + 16} textAnchor="middle">
              {fmt(v)}
            </text>
          </g>
        ))}
        <line className="hiw-strip__plant" x1={px} x2={px} y1={TOP - 4} y2={axisY}>
          <title>{label}</title>
        </line>
        <text className="hiw-strip__plant-text" x={anchor === "start" ? px + 4 : px - 4} y={TOP - 6} textAnchor={anchor}>
          {label}
        </text>
        {placed.map((p) => (
          <circle key={p.id} className="hiw-strip__dot" cx={x(p.value)} cy={axisY - 8 - STACK * p.k} r={4.5}>
            <title>{p.title}</title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}

function ticksFor(max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

export function BoeProjectsSection({ data, registry, locale, t }: Props) {
  const line = useStrokes();
  // The widths of the sheet on whole device pixels, for the strips and for the marks of their legend.
  const strokes = { "--stroke-grid": `${String(line.grid)}px`, "--stroke-main": `${String(line.main)}px` };
  const plant = useMemo<HybridMetrics>(() => plantMetrics(registry), [registry]);
  const rows = useMemo(() => data.projects.map((p) => ({ p, m: projectMetrics(p) })), [data]);
  const fmt = (v: number, digits: number) => formatNumber(v, { digits, locale });
  const count = t.hiwBoeCount.replace("{verified}", String(data.verified)).replace("{candidates}", String(data.candidates));

  if (rows.length === 0) {
    return (
      <>
        <h3 className="hiw-h3" id="hiw-boe">
          {t.hiwBoeHeading}
        </h3>
        <p className="hiw-p">{t.hiwBoeIntro}</p>
        <p className="hiw-p" data-testid="hiw-boe-pending">
          {t.hiwBoePending.replace("{candidates}", String(data.candidates))}
        </p>
      </>
    );
  }

  const ratioMax = Math.max(1, plant.bessOverAccess, ...rows.map((r) => r.m.bessOverAccess));
  const durationMax = Math.ceil(Math.max(plant.durationH, ...rows.map((r) => r.m.durationH)) + 1);
  const published = rows.map((r) => r.p.published_on).sort();
  const sample = t.hiwBoeSample
    .replace("{from}", formatDay(published[0] ?? "", locale))
    .replace("{to}", formatDay(published.at(-1) ?? "", locale));
  const anyProxy = rows.some((r) => r.m.accessIsPvProxy);

  return (
    <>
      <h3 className="hiw-h3" id="hiw-boe">
        {t.hiwBoeHeading}
      </h3>
      <p className="hiw-p">{t.hiwBoeIntro}</p>
      <p className="hiw-p" data-testid="hiw-boe-count">
        {count} {sample}
      </p>
      <div className="hiw-strip-legend">
        <span className="hiw-strip-legend__item">
          <svg viewBox="0 0 12 12" className="hiw-strip-legend__mark" style={strokes} aria-hidden="true">
            <circle className="hiw-strip__dot" cx={6} cy={6} r={4} />
          </svg>
          {t.hiwBoeReal}
        </span>
        <span className="hiw-strip-legend__item">
          <svg viewBox="0 0 12 12" className="hiw-strip-legend__mark" style={strokes} aria-hidden="true">
            <line className="hiw-strip__plant" x1={6} x2={6} y1={0} y2={12} />
          </svg>
          {t.hiwBoePlant}
        </span>
      </div>
      <Strip
        testId="hiw-boe-ratio"
        label={t.hiwBoeRatioAxis}
        max={ratioMax}
        ticks={ticksFor(ratioMax, 0.25)}
        digits={2}
        points={rows.map(({ p, m }) => ({ id: p.id, value: m.bessOverAccess, title: `${p.bess_name}: ${fmt(m.bessOverAccess, 2)}` }))}
        plant={plant.bessOverAccess}
        plantLabel={t.hiwBoePlant}
        locale={locale}
        strokes={strokes}
      />
      <Strip
        testId="hiw-boe-duration"
        label={t.hiwBoeDurationAxis}
        max={durationMax}
        ticks={ticksFor(durationMax, 1)}
        digits={0}
        points={rows.map(({ p, m }) => ({ id: p.id, value: m.durationH, title: `${p.bess_name}: ${formatQuantity(m.durationH, "h", { digits: 1, locale })}` }))}
        plant={plant.durationH}
        plantLabel={t.hiwBoePlant}
        locale={locale}
        strokes={strokes}
      />
      <ScrollBox className="hiw-table-wrap" label={t.hiwBoeHeading}>
        <table className="hiw-table" data-testid="hiw-boe-table">
          <thead>
            <tr>
              <th scope="col">{t.hiwBoeColProject}</th>
              <th scope="col">{t.hiwBoeColProvince}</th>
              <th scope="col" className="num-col">{t.hiwBoeColPv}</th>
              <th scope="col" className="num-col">{t.hiwBoeColBessMw}</th>
              <th scope="col" className="num-col">{t.hiwBoeColBessMwh}</th>
              <th scope="col" className="num-col">{t.hiwBoeColRatio}</th>
              <th scope="col" className="num-col">{t.hiwBoeColDuration}</th>
              <th scope="col">{t.hiwBoeColNotice}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, m }) => (
              <tr key={p.id}>
                <th scope="row">
                  {p.bess_name}
                  <span className="hiw-param-label">{p.pv_name}</span>
                </th>
                <td>{`${p.municipality} (${p.province})`}</td>
                <td className="num-col hiw-mono">{fmt(p.pv_mw.value, 2)}</td>
                <td className="num-col hiw-mono">{fmt(p.bess_mw.value, 2)}</td>
                <td className="num-col hiw-mono">
                  {fmt(p.bess_mwh.value, 1)} <span className="hiw-param-label">{basisLabel(p.bess_mwh.basis, t)}</span>
                </td>
                <td className="num-col hiw-mono">
                  {fmt(m.bessOverAccess, 2)}
                  {m.accessIsPvProxy ? "*" : ""}
                </td>
                <td className="num-col hiw-mono">{fmt(m.durationH, 1)}</td>
                <td>
                  <a className="hiw-link hiw-mono" href={p.pdf_url} target="_blank" rel="noreferrer">
                    {p.notice}
                  </a>{" "}
                  <span className="hiw-param-label">
                    {t.hiwBoePages
                      .replace("{pv}", String(p.pv_mw.page))
                      .replace("{bess}", String(p.bess_mw.page))
                      .replace("{energy}", String(p.bess_mwh.page))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
      {anyProxy && <p className="hiw-p hiw-note">{t.hiwBoeProxyNote}</p>}
      <p className="hiw-p hiw-note" data-testid="hiw-boe-reviewed">
        {t.hiwBoeReviewedBy.replace(
          "{who}",
          [...new Set(data.projects.map((p) => `${p.verified_by} (${p.verified_on})`))].join("; "),
        )}
      </p>
    </>
  );
}
