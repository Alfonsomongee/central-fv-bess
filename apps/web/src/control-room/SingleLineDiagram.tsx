/**
 * Single-line diagram generated from data/topology/plant.yaml via topology.json
 * (ARCHITECTURE §4.2, PRODUCT §7, DESIGN §2.1 & §2.2, ADR 0009).
 *
 * Uses IEC 60617 symbols, ISA-101 neutral greys for normal state, ADR 0009 voltage-level
 * colours strictly on busbars/conductors paired with explicit voltage labels, and ISA-18.2
 * colours only for active limits or alarms.
 */
import { alarm, color, mix, voltageLevel } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { PlantTopology, TopologySwitch } from "../data/topology";
import { useStrokes, type Strokes } from "../draw/useStrokes";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { buildSingleLineSnapshot, type FeederBranch, type FlowDirection, type SingleLineSnapshot } from "./singleLine";

/** Acronyms that only the diagram uses (DESIGN §7.2); the others are spelled out in the titles. */
const TERMS = [
  ["BESS", "termBess"],
  ["POI", "termPoi"],
  ["SoC", "termSoc"],
  ["Q", "termQ"],
  ["pu", "termPu"],
  ["SCR", "termScr"],
  ["OLTC", "termOltc"],
  ["GIS", "termGis"],
] as const;
/** Written only in the drawing: a phone shows a list in its place, so it does not explain them. */
const DRAWN_TERMS: readonly string[] = ["SCR", "OLTC", "GIS"];

function Breaker({ x, y, sw, labelX, labelY = y + 4, line }: { x: number; y: number; sw: TopologySwitch | null; labelX?: number; labelY?: number | undefined; line: Strokes }) {
  const closed = sw?.closed ?? true;
  const code = sw?.ansiCode ?? "52";
  const stroke = closed ? color.textPrimary : alarm.p2;
  return (
    <g>
      <rect
        className="sld__breaker"
        x={x - 5}
        y={y - 5}
        width={10}
        height={10}
        fill={closed ? color.raised : color.surface}
        stroke={stroke}
        strokeWidth={line.series}
      />
      {closed && <rect className="sld__breaker" x={x - 2.5} y={y - 2.5} width={5} height={5} fill={stroke} />}
      {labelX !== undefined && (
        <text x={labelX} y={labelY} className="sld__micro" textAnchor={labelX > x ? "start" : "end"}>
          {code}
        </text>
      )}
    </g>
  );
}

/** The part of the drawing that the panel shows. */
const VIEW = { x: 16, y: 2, width: 608, height: 424 } as const;
/** The box of the external grid, in units of the drawing: its least width and the air around its name. */
const GRID_BOX = { min: 92, air: 12 } as const;
/** Width in the drawing of the whole access capacity: the thickness of a flow is its power. */
const ACCESS_PX = 40;
/** Bends of the way from the medium-voltage busbar up to the grid. */
const TRUNK = { busX: 286, busY: 246, bendY: 206, lineX: 320, topY: 32 } as const;
/** Ends of the two busbars, on each side of the coupler. */
const COUPLER = [308, 332] as const;
const PV_XS = [56, 128, 200, 272] as const;
const BESS_XS = [368, 440, 512, 584] as const;
/** What the widest figure under a branch needs on screen, with its air, and the line that makes room for it. */
const VALUE_ROOM_PX = 60;
const VALUE_LINE_PX = 17;
/** Where the transformer comes down to busbar A, and how far it may move towards the coupler. */
const ARRIVAL_X = { rest: 286, max: 303, air: 10 } as const;
const STORING = mix(color.battery, color.surface, 0.55);

const box = (x0: number, y0: number, x1: number, y1: number): string => `M${String(x0)} ${String(y0)}H${String(x1)}V${String(y1)}H${String(x0)}z`;

/**
 * The power under the symbols, in the pigments of the plant and as thick as its megawatts. The strand of each
 * circuit climbs to its busbar and lies under it beside those that come from further away; at the end of the
 * bar the sun goes up to the grid or crosses the coupler to the battery. `scale` is the size on screen of a
 * unit of the drawing.
 */
function Flows({ snap, scale, busWidth }: { readonly snap: SingleLineSnapshot; readonly scale: number; readonly busWidth: number }) {
  const px = (mw: number) => (Math.max(0, mw) / snap.poiAccessMw) * ACCESS_PX;
  const { busX, busY, bendY, lineX, topY } = TRUNK;
  const store = px(-snap.pBessMw);
  const deliver = px(snap.pBessMw);
  const direct = Math.max(0, px(snap.pPvMw) - store);
  const pvStrand = px(snap.pPvMw) / PV_XS.length;
  const bessStrand = (store + deliver) / BESS_XS.length;
  // The sun is on the left all the way up and the battery on the right.
  const left = -(direct + deliver) / 2;
  const seam = left + direct;
  const right = -left;
  // A band that would stick out under its busbar by less than a pixel reads as dirt: it stays under it.
  const bar = busWidth / 2 / scale;
  const under = (depth: number) => ((depth - bar) * scale >= 1 ? depth : Math.min(depth, bar));
  const climb = (from: number, to: number) =>
    [box(busX + from, bendY + from, busX + to, busY + under(to - from)), box(busX + from, bendY + from, lineX + to, bendY + to), box(lineX + from, topY, lineX + to, bendY + to)].join("");
  const [endA, startB] = COUPLER;
  const middle = (endA + startB) / 2;
  const bessEnd = deliver > 0 ? busX + seam : startB;
  return (
    <g className="sld__flows" aria-hidden="true">
      <g fill={color.sun}>
        {pvStrand > 0 && PV_XS.map((x, i) => <path key={x} d={box(x - pvStrand / 2, busY, x + pvStrand / 2, 340) + box(x - pvStrand / 2, busY, store > 0 ? endA : busX + seam, busY + under((i + 1) * pvStrand))} />)}
        {direct > 0 && <path d={climb(left, seam)} />}
        {store > 0 && <path d={`M${String(endA)} ${String(busY + direct)}L${String(middle)} ${String(busY + direct / 2)}v${String(store)}L${String(endA)} ${String(busY + direct + store)}z`} />}
      </g>
      <g fill={store > 0 ? STORING : color.battery}>
        {bessStrand > 0 && BESS_XS.map((x, i) => <path key={x} d={box(x - bessStrand / 2, busY, x + bessStrand / 2, 342) + box(bessEnd, busY, x + bessStrand / 2, busY + under((BESS_XS.length - i) * bessStrand))} />)}
        {deliver > 0 && <path d={climb(seam, right)} />}
        {store > 0 && <path d={`M${String(middle)} ${String(busY + direct / 2)}L${String(startB)} ${String(busY)}v${String(store)}L${String(middle)} ${String(busY + direct / 2 + store)}z`} />}
      </g>
    </g>
  );
}

interface PartProps {
  /** Equipment that the camera is on, with the one it belongs to. */
  readonly chosen: readonly string[];
  readonly onChoose: (id: string) => void;
  /** The one under the pointer or the focus, so that the scene can point at it too. */
  readonly onPoint: (id: string | null) => void;
}

/** One piece of the diagram: choosing it takes the camera to the machine. */
function Part({
  id,
  label,
  area,
  chosen,
  onChoose,
  onPoint,
  children,
}: PartProps & {
  readonly id: string;
  readonly label: string;
  /** Where it can be pressed: x, y, width and height, whatever is drawn inside. */
  readonly area: readonly [number, number, number, number];
  readonly children: ReactNode;
}) {
  const [x, y, w, h] = area;
  return (
    <g
      className="sld__interactive"
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={chosen.includes(id)}
      onClick={() => {
        onChoose(id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onChoose(id);
        }
      }}
      onPointerEnter={() => {
        onPoint(id);
      }}
      onPointerLeave={() => {
        onPoint(null);
      }}
      onFocus={() => {
        onPoint(id);
      }}
      onBlur={() => {
        onPoint(null);
      }}
    >
      <path className="sld__area" d={`M${String(x)} ${String(y)}h${String(w)}v${String(h)}h${String(-w)}z`} />
      {children}
    </g>
  );
}

function poly(pts: readonly (readonly [number, number])[]): string {
  return pts.map(([px, py]) => `${String(px)},${String(py)}`).join(" ");
}

function FlowArrow({ x, y, dir, stroke }: { x: number; y: number; dir: FlowDirection; stroke: string }) {
  if (dir === "zero") {
    return <circle cx={x} cy={y} r={2.4} fill={color.controlRoomNormal} />;
  }
  const pts =
    dir === "up"
      ? poly([
          [x, y - 5],
          [x - 4.2, y + 3.5],
          [x + 4.2, y + 3.5],
        ])
      : poly([
          [x, y + 5],
          [x - 4.2, y - 3.5],
          [x + 4.2, y - 3.5],
        ]);
  return <polygon points={pts} fill={stroke} />;
}

function TrafoSymbol({
  cx,
  cy,
  r,
  hvColor,
  lvColor,
  oltc = false,
  line,
}: {
  line: Strokes;
  cx: number;
  cy: number;
  r: number;
  hvColor: string;
  lvColor: string;
  oltc?: boolean;
}) {
  const arrowPts = poly([
    [cx + r + 5, cy - r - 1],
    [cx + r, cy - r],
    [cx + r + 3, cy - r + 4],
  ]);
  return (
    <g>
      {/* On the wall, not on the band of power that passes under it. */}
      <circle cx={cx} cy={cy + r * 0.55} r={r + 1.5} fill={color.surface} />
      <circle cx={cx} cy={cy - r * 0.55} r={r + 1.5} fill={color.surface} />
      <circle cx={cx} cy={cy - r * 0.55} r={r} fill="none" stroke={hvColor} strokeWidth={line.series} />
      <circle cx={cx} cy={cy + r * 0.55} r={r} fill="none" stroke={lvColor} strokeWidth={line.series} />
      {oltc && (
        <g stroke={color.textSecondary} strokeWidth={line.grid}>
          <line className="sld__oblique" x1={cx - r - 4} y1={cy + r} x2={cx + r + 4} y2={cy - r} />
          <polygon points={arrowPts} fill={color.textSecondary} stroke="none" />
        </g>
      )}
    </g>
  );
}

function fmtKv(kv: number, locale: Locale): string {
  const digits = Number.isInteger(kv) ? 0 : kv < 1 ? 2 : 1;
  return formatQuantity(kv, "kV", { digits, locale });
}

export function SingleLineDiagram({
  topology,
  registry,
  run,
  step,
  ...part
}: PartProps & {
  topology: PlantTopology;
  registry: Registry;
  run: RunData;
  step: number;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const snap = buildSingleLineSnapshot(topology, registry, run, step);
  const line = useStrokes();
  // The panel shows the drawing at whatever size it has: text and hairlines are sized back from it.
  const drawing = useRef<SVGSVGElement>(null);
  const [panel, setPanel] = useState<{ readonly width: number; readonly height: number }>({ width: VIEW.width, height: VIEW.height });
  // The box of the grid grows with its name, which is watched too: its size in the drawing follows the scale.
  const gridName = useRef<SVGTextElement>(null);
  const [gridWidth, setGridWidth] = useState<number>(GRID_BOX.min);
  // The name of busbar A grows in the drawing as this one shrinks, up to the foot of the transformer.
  const busName = useRef<SVGTextElement>(null);
  const [busNameWidth, setBusNameWidth] = useState(0);
  useLayoutEffect(() => {
    const el = drawing.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setPanel((was) => (was.width === width && was.height === height ? was : { width, height }));
      const name = gridName.current;
      if (name) setGridWidth(Math.max(GRID_BOX.min, name.getComputedTextLength() + GRID_BOX.air));
      if (busName.current) setBusNameWidth(busName.current.getComputedTextLength());
    });
    observer.observe(el);
    if (gridName.current) observer.observe(gridName.current);
    if (busName.current) observer.observe(busName.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });
  // The figures keep their size and the columns do not: where a column measures less than its figure, every other one
  // drops a line and the totals make room. Decided on the drawing without that line, so that it cannot go back and forth.
  const bare = Math.min(panel.width / VIEW.width, panel.height / VIEW.height);
  const drop = (PV_XS[1] - PV_XS[0]) * bare < VALUE_ROOM_PX ? Math.ceil(VALUE_LINE_PX / bare) : 0;
  const height = VIEW.height + drop;
  const scale = Math.min(panel.width / VIEW.width, panel.height / height);
  // Text keeps its size on screen, so on a small drawing it takes more of it: a second line drops further.
  const nextLine = (at: number, gap: number) => at + Math.max(gap, 15 / scale);
  // The same for the power at the grid connection, under the short-circuit ratio.
  const poiValueY = Math.max(50, 24 + 16 / scale);
  // Where the name of busbar A would run into the breaker, the arrival moves past its end and its number goes above.
  const arrivalX = Math.min(ARRIVAL_X.max, Math.max(ARRIVAL_X.rest, 22 + busNameWidth + ARRIVAL_X.air));
  const crowded = arrivalX > ARRIVAL_X.rest;
  const arrivalTurn = crowded ? 200 : 206;
  // The circle of a PV branch holds its name, which keeps its size on screen too; its foot stays above the figure.
  const pvRadius = Math.min(19, Math.max(16, 14 / scale));

  const hvLabel = fmtKv(snap.hvVoltageKv, locale);
  const mvLabel = fmtKv(snap.mvVoltageKv, locale);
  const pvLvLabel = snap.pvBranches[0] ? fmtKv(snap.pvBranches[0].lvVoltageKv, locale) : "";
  const bessLvLabel = snap.bessBranches[0] ? fmtKv(snap.bessBranches[0].lvVoltageKv, locale) : "";
  const feederCount = Math.max(snap.pvBranches.length, snap.bessBranches.length);

  const renderFeeder = (b: FeederBranch, x: number, idx: number, kind: "pv" | "bess") => {
    // Normal-state flow arrows use ISA-101 neutrals only (never voltage-level or alarm hues).
    const arrowColor = b.flow === "down" ? color.textSecondary : kind === "bess" ? color.surface : color.textPrimary;
    return (
      <Part key={b.injection.id} id={b.equipmentId} area={[x - 30, 258, 60, 136 + drop]} label={`${b.equipmentId}: ${q(b.pMw, "MW", 1)}`} {...part}>
        <title>{`${b.injection.name[locale]} (${b.injection.rds}): ${t.sldOpenSheet}`}</title>
        {/* MV drop from GIS busbar to feeder transformer */}
        <line x1={x} y1={246} x2={x} y2={298} stroke={color.textPrimary} strokeWidth={line.grid} />
        <Breaker line={line} x={x} y={264} sw={b.breaker} />
        <FlowArrow x={x} y={283} dir={b.flow} stroke={arrowColor} />
        {/* MV/LV feeder transformer */}
        <TrafoSymbol line={line} cx={x} cy={310} r={7.5} hvColor={voltageLevel.mv30} lvColor={voltageLevel.lvAc} />
        {/* LV drop to inverter/PCS group */}
        <line x1={x} y1={322} x2={x} y2={kind === "pv" ? 340 : 342} stroke={color.textPrimary} strokeWidth={line.grid} />
        {kind === "pv" ? (
          <g>
            <circle cx={x} cy={372 - pvRadius} r={pvRadius} fill={color.raised} stroke={color.controlRoomNormal} strokeWidth={line.series} />
            <text x={x} y={376 - pvRadius} className="sld__sym" textAnchor="middle">
              {t.valuePv}
              {idx + 1}
            </text>
          </g>
        ) : (
          <g>
            <rect
              x={x - 17}
              y={342}
              width={34}
              height={28}
              fill={color.raised}
              stroke={snap.bessThermalAlarm ? alarm.p1 : color.controlRoomNormal}
              strokeWidth={line.series}
            />
            <text x={x} y={360} className="sld__sym" textAnchor="middle">
              B{idx + 1}
            </text>
          </g>
        )}
        <text x={x} y={388 + (idx % 2 === 1 ? drop : 0)} className="sld__val-sm" textAnchor="middle">
          {q(b.pMw, "MW", 1)}
        </text>
      </Part>
    );
  };

  return (
    <section className="sld" aria-labelledby="sld-title">
      <header className="sld__head">
        <h2 id="sld-title" className="sld__title">
          {t.sldTitle}
        </h2>
        <div className="sld__legend" aria-label={t.sldVoltageLegend}>
          <span className="sld__legend-item">
            <span className="sld__swatch" style={{ background: voltageLevel.hv220 }} />
            {hvLabel}
          </span>
          <span className="sld__legend-item">
            <span className="sld__swatch" style={{ background: voltageLevel.mv30 }} />
            {mvLabel}
          </span>
          <span className="sld__legend-item">
            <span className="sld__swatch" style={{ background: voltageLevel.lvAc }} />
            {pvLvLabel} / {bessLvLabel}
          </span>
        </div>
      </header>

      <svg
        className="sld__svg"
        ref={drawing}
        style={{ "--sld-k": scale }}
        viewBox={`${String(VIEW.x)} ${String(VIEW.y)} ${String(VIEW.width)} ${String(height)}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={t.sldAriaLabel}
      >
        <Flows snap={snap} scale={scale} busWidth={line.bus} />
        {/* External Grid + POI HV bus */}
        <Part id="POI-REE" area={[150, 4, 410, 68]} label={`POI-REE: ${q(snap.pPoiMw, "MW", 1)}`} {...part}>
          <title>{`${topology.externalGrid.name[locale]}: ${t.sldOpenSheet}`}</title>
          {/* External transmission grid symbol */}
          <rect x={320 - gridWidth / 2} y={8} width={gridWidth} height={24} fill={color.raised} stroke={voltageLevel.hv220} strokeWidth={line.series} />
          <text ref={gridName} x={320} y={24} className="sld__sym" textAnchor="middle">
            {t.sldGrid}
          </text>
          <text x={320 + gridWidth / 2 + 8} y={24} className="sld__micro sld__illustrative">
            SCR {formatNumber(snap.scrNormal, { digits: 1, locale })} ({t.sldIllustrativeShort})
          </text>
          <line x1={320} y1={32} x2={320} y2={52} stroke={color.textPrimary} strokeWidth={line.grid} />
          {/* POI Busbar */}
          <line x1={230} y1={52} x2={410} y2={52} stroke={voltageLevel.hv220} strokeWidth={line.bus} />
          <text x={222} y={56} className="sld__bus-label" textAnchor="end">
            POI, {hvLabel}
          </text>
          <text x={418} y={poiValueY} className="sld__val" fill={snap.poiLimitActive ? alarm.p2 : color.textPrimary}>
            {formatNumber(snap.pPoiMw, { digits: 1, locale })} / {q(snap.poiAccessMw, "MW", 0)}
            {snap.poiLimitActive ? " [P2]" : ""}
          </text>
          <text x={418} y={nextLine(poiValueY, 17)} className="sld__subval">
            Q {q(snap.qPoiMvar, "Mvar", 1)}, {q(snap.vPoiPu, "pu", 3)}
          </text>
        </Part>

        {/* Evacuation Line + Breaker -> AIS Bus */}
        <Part id="OHL-220KV" area={[200, 72, 160, 34]} label={`OHL-220KV (${q(snap.evacLine.lengthKm, "km", 1)})`} {...part}>
          <title>{`${snap.evacLine.name[locale]}: ${t.sldOpenSheet}`}</title>
          <line x1={320} y1={52} x2={320} y2={114} stroke={color.textPrimary} strokeWidth={line.grid} />
          {/* Normal auxiliary/loss import stays ISA-101 neutral (never alarm yellow). */}
          <FlowArrow
            x={320}
            y={72}
            dir={snap.poiFlow}
            stroke={snap.poiFlow === "down" ? color.controlRoomNormal : snap.pBessMw > snap.pPvMw ? color.surface : color.textPrimary}
          />
          <Breaker line={line} x={320} y={96} sw={snap.cbLine} labelX={346} />
          <text x={294} y={78} className="sld__micro" textAnchor="end">
            {snap.evacLine.id}, {q(snap.evacLine.lengthKm, "km", 1)}
          </text>
        </Part>

        {/* AIS HV busbar */}
        <line x1={246} y1={114} x2={394} y2={114} stroke={voltageLevel.hv220} strokeWidth={line.bus} />
        <text x={238} y={118} className="sld__bus-label" textAnchor="end">
          AIS, {hvLabel}
        </text>

        {/* Main Step-Up Transformer (TR-30-220) -> BUS-GIS-30-A (per data/topology/plant.yaml) */}
        <Part id="TR-30-220" area={[270, 122, 230, 112]} label={`TR-30-220 (${q(snap.mainTrafo.snMva, "MVA", 0)})`} {...part}>
          <title>{`${snap.mainTrafo.name[locale]}: ${t.sldOpenSheet}`}</title>
          <line x1={320} y1={114} x2={320} y2={156} stroke={color.textPrimary} strokeWidth={line.grid} />
          <Breaker line={line} x={320} y={134} sw={snap.cbTrafoHv} labelX={346} />
          <TrafoSymbol line={line} cx={320} cy={173} r={14} hvColor={voltageLevel.hv220} lvColor={voltageLevel.mv30} oltc={snap.mainTrafo.hasOltc} />
          <text x={346} y={168} className="sld__label">
            {snap.mainTrafo.id}, {q(snap.mainTrafo.snMva, "MVA", 0)}
          </text>
          <text x={346} y={nextLine(168, 16)} className="sld__micro">
            {snap.mainTrafo.vectorGroup}
            {snap.mainTrafo.hasOltc ? ", OLTC" : ""}
          </text>
          {/* MV arrival into GIS busbar A (left of coupler CB-30-COUP) */}
          <polyline
            points={`320,194 320,${String(arrivalTurn)} ${String(arrivalX)},${String(arrivalTurn)} ${String(arrivalX)},246`}
            fill="none"
            stroke={color.textPrimary}
            strokeWidth={line.grid}
          />
          {/* Its number on the side of the others: on its left the name of busbar A reaches it on a small drawing. */}
          <Breaker line={line} x={arrivalX} y={222} sw={snap.cbTrafoMv} labelX={crowded ? arrivalX - 8 : arrivalX + 10} labelY={crowded ? 200 : undefined} />
        </Part>

        {/* GIS MV Busbars A (PV) and B (BESS) + Coupler */}
        <Part id="GIS-30KV" area={[22, 236, 596, 20]} label={`GIS-30KV: ${q(snap.vGisPu, "pu", 3)}`} {...part}>
          <title>{`GIS ${mvLabel}: ${t.sldOpenSheet}`}</title>
          <line x1={22} y1={246} x2={308} y2={246} stroke={voltageLevel.mv30} strokeWidth={line.bus} />
          <line x1={332} y1={246} x2={618} y2={246} stroke={voltageLevel.mv30} strokeWidth={line.bus} />
          <line x1={308} y1={246} x2={332} y2={246} stroke={color.textPrimary} strokeWidth={line.grid} />
          <Breaker line={line} x={320} y={246} sw={snap.cbCoupler} />
          <text ref={busName} x={22} y={224} className="sld__bus-label">
            GIS A, {mvLabel} ({t.valuePv}), {q(snap.vGisPu, "pu", 3)}
          </text>
          <text x={618} y={224} className="sld__bus-label" textAnchor="end">
            GIS B, {mvLabel} ({t.valueBess}), {q(snap.vGisPu, "pu", 3)}
          </text>
        </Part>

        {/* 4 PV Feeders + 4 BESS Feeders */}
        {snap.pvBranches.map((b, i) => renderFeeder(b, PV_XS[i] ?? 56, i, "pv"))}
        {snap.bessBranches.map((b, i) => renderFeeder(b, BESS_XS[i] ?? 368, i, "bess"))}

        {/* Branch totals strip */}
        <line x1={22} y1={402 + drop} x2={306} y2={402 + drop} stroke={color.line} strokeWidth={line.grid} />
        <text x={22} y={420 + drop} className="sld__subval">
          {t.sldPvTotal}: {q(snap.pPvMw, "MW", 1)}, Q {q(snap.qPvMvar, "Mvar", 1)}
        </text>

        <line x1={334} y1={402 + drop} x2={618} y2={402 + drop} stroke={color.line} strokeWidth={line.grid} />
        <text x={334} y={420 + drop} className="sld__subval">
          {t.valueBess}: {q(snap.pBessMw, "MW", 1)}, Q {q(snap.qBessMvar, "Mvar", 1)}, SoC {q(snap.socPct, "%", 0)}
          {snap.bessThermalAlarm ? " [P1]" : ""}
        </text>
      </svg>

      {/* On a phone the drawing is too small to read: the same equipment as a list with its power (T17). */}
      <ul className="sld__list">
        {[
          ...snap.pvBranches.map((b) => ({ b, kind: "pv" as const })),
          ...snap.bessBranches.map((b) => ({ b, kind: "bess" as const })),
        ].map(({ b, kind }, i) => {
          const idx = kind === "pv" ? i : i - snap.pvBranches.length;
          return (
          <li key={b.injection.id} className="sld__list-item" data-kind={kind}>
            <button
              type="button"
              className="sld__list-link"
              onClick={() => {
                part.onChoose(b.equipmentId);
              }}
            >
              {kind === "pv" ? t.valuePv : t.valueBess} {idx + 1}
            </button>
            <span className="sld__list-value">{q(b.pMw, "MW", 1)}</span>
          </li>
          );
        })}
      </ul>

      <details className="sld__more">
        <summary>{t.sldMore}</summary>
        <p className="sld__note">
          {t.sldSymmetricNote.replace("{count}", String(feederCount))} {t.sldMaxLoading}{" "}
          {q(snap.maxTrafoLoadingPct, "%", 0)}; {t.sldMaxLine} {q(snap.maxLineLoadingPct, "%", 0)}.
        </p>
      </details>
      <dl className="sld__terms">
        {TERMS.map(([term, text]) => (
          <div key={term} className={DRAWN_TERMS.includes(term) ? "sld__term--drawn" : undefined}>
            <dt>{term}</dt>
            <dd>{t[text]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
