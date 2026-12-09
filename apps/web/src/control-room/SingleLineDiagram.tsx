/**
 * Single-line diagram generated from data/topology/plant.yaml via topology.json
 * (ARCHITECTURE §4.2, PRODUCT §7, DESIGN §2.1 & §2.2, ADR 0009).
 *
 * Uses IEC 60617 symbols, ISA-101 neutral greys for normal state, ADR 0009 voltage-level
 * colours always paired with explicit voltage labels, and ISA-18.2 colours only for active
 * limits or alarms.
 */
import { alarm, color, voltageLevel } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Locale } from "@vega/units";
import { useLocation } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { PlantTopology, TopologySwitch } from "../data/topology";
import { useLocale, useMessages } from "../i18n";
import { buildSingleLineSnapshot, type FeederBranch, type FlowDirection } from "./singleLine";

function Breaker({ x, y, sw, labelX }: { x: number; y: number; sw: TopologySwitch | null; labelX?: number }) {
  const closed = sw?.closed ?? true;
  const code = sw?.ansiCode ?? "52";
  const stroke = closed ? color.textPrimary : alarm.p2;
  return (
    <g>
      <rect
        x={x - 5}
        y={y - 5}
        width={10}
        height={10}
        fill={closed ? color.controlRoomSurface : color.controlRoomBg}
        stroke={stroke}
        strokeWidth={1.5}
      />
      {closed && <rect x={x - 2.5} y={y - 2.5} width={5} height={5} fill={stroke} />}
      {labelX !== undefined && (
        <text x={labelX} y={y + 3.5} className="sld__micro" textAnchor={labelX > x ? "start" : "end"}>
          {code}
        </text>
      )}
    </g>
  );
}

function poly(pts: readonly (readonly [number, number])[]): string {
  return pts.map(([px, py]) => `${String(px)},${String(py)}`).join(" ");
}

function FlowArrow({ x, y, dir, stroke }: { x: number; y: number; dir: FlowDirection; stroke: string }) {
  if (dir === "zero") {
    return <circle cx={x} cy={y} r={2.2} fill={color.controlRoomNormal} />;
  }
  const pts =
    dir === "up"
      ? poly([
          [x, y - 5],
          [x - 4, y + 3],
          [x + 4, y + 3],
        ])
      : poly([
          [x, y + 5],
          [x - 4, y - 3],
          [x + 4, y - 3],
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
}: {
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
      <circle cx={cx} cy={cy - r * 0.55} r={r} fill={color.controlRoomBg} stroke={hvColor} strokeWidth={1.6} />
      <circle cx={cx} cy={cy + r * 0.55} r={r} fill="none" stroke={lvColor} strokeWidth={1.6} />
      {oltc && (
        <g stroke={color.textSecondary} strokeWidth={1.1}>
          <line x1={cx - r - 4} y1={cy + r} x2={cx + r + 4} y2={cy - r} />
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
}: {
  topology: PlantTopology;
  registry: Registry;
  run: RunData;
  step: number;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const snap = buildSingleLineSnapshot(topology, registry, run, step);

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });

  const localTime = run.localTime[step] ?? "";
  const plantPrefix = locale === "en" ? "/en/planta" : "/planta";
  const openEquipment = (eqId: string) => {
    const query = localTime ? `?t=${encodeURIComponent(localTime)}&eq=${encodeURIComponent(eqId)}` : `?eq=${encodeURIComponent(eqId)}`;
    navigate(`${plantPrefix}${query}`);
  };

  const hvLabel = fmtKv(snap.hvVoltageKv, locale);
  const mvLabel = fmtKv(snap.mvVoltageKv, locale);
  const pvLvLabel = snap.pvBranches[0] ? fmtKv(snap.pvBranches[0].lvVoltageKv, locale) : "";
  const bessLvLabel = snap.bessBranches[0] ? fmtKv(snap.bessBranches[0].lvVoltageKv, locale) : "";

  const pvXs = [58, 128, 198, 268] as const;
  const bessXs = [372, 442, 512, 582] as const;

  const renderFeeder = (b: FeederBranch, x: number, idx: number, kind: "pv" | "bess") => {
    const arrowColor = b.flow === "down" ? voltageLevel.mv30 : color.textPrimary;
    return (
      <g
        key={b.injection.id}
        className="sld__interactive"
        role="link"
        tabIndex={0}
        aria-label={`${b.equipmentId}: ${q(b.pMw, "MW", 1)}`}
        onClick={() => {
          openEquipment(b.equipmentId);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openEquipment(b.equipmentId);
          }
        }}
      >
        <title>{`${b.injection.name[locale]} (${b.injection.rds}) — ${t.sldOpenSheet}`}</title>
        {/* MV drop from GIS busbar to feeder transformer */}
        <line x1={x} y1={242} x2={x} y2={296} stroke={voltageLevel.mv30} strokeWidth={1.6} />
        <Breaker x={x} y={260} sw={b.breaker} />
        <FlowArrow x={x} y={280} dir={b.flow} stroke={arrowColor} />
        {/* MV/LV feeder transformer */}
        <TrafoSymbol cx={x} cy={307} r={7} hvColor={voltageLevel.mv30} lvColor={voltageLevel.lvAc} />
        {/* LV drop to inverter/PCS group */}
        <line x1={x} y1={319} x2={x} y2={339} stroke={voltageLevel.lvAc} strokeWidth={1.6} />
        {kind === "pv" ? (
          <g>
            <circle cx={x} cy={352} r={13} fill={color.controlRoomSurface} stroke={color.controlRoomNormal} strokeWidth={1.5} />
            <text x={x} y={356} className="sld__sym" textAnchor="middle">
              {t.valuePv}
              {idx + 1}
            </text>
          </g>
        ) : (
          <g>
            <rect
              x={x - 16}
              y={339}
              width={32}
              height={26}
              fill={color.controlRoomSurface}
              stroke={snap.bessThermalAlarm ? alarm.p1 : color.controlRoomNormal}
              strokeWidth={1.5}
            />
            <text x={x} y={356} className="sld__sym" textAnchor="middle">
              B{idx + 1}
            </text>
          </g>
        )}
        <text x={x} y={380} className="sld__val-sm" textAnchor="middle">
          {formatNumber(b.pMw, { digits: 1, locale })}
        </text>
        <text x={x} y={392} className="sld__micro" textAnchor="middle">
          MW
        </text>
      </g>
    );
  };

  return (
    <section className="cr-panel cr-panel--sld" aria-labelledby="sld-title">
      <header className="cr-panel__header">
        <h2 id="sld-title" className="cr-panel__title">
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

      <svg className="sld__svg" viewBox="0 0 640 434" role="img" aria-label={t.sldAriaLabel}>
        {/* External Grid + POI HV bus */}
        <g
          className="sld__interactive"
          role="link"
          tabIndex={0}
          aria-label={`POI-REE: ${q(snap.pPoiMw, "MW", 1)}`}
          onClick={() => {
            openEquipment("POI-REE");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openEquipment("POI-REE");
            }
          }}
        >
          <title>{`${topology.externalGrid.name[locale]} — ${t.sldOpenSheet}`}</title>
          {/* External transmission grid symbol */}
          <rect x={286} y={10} width={68} height={22} fill={color.controlRoomSurface} stroke={voltageLevel.hv220} strokeWidth={1.4} />
          <text x={320} y={24} className="sld__label" textAnchor="middle">
            {t.sldGrid}
          </text>
          <text x={364} y={24} className="sld__micro">
            SCR {formatNumber(snap.scrNormal, { digits: 1, locale })} ({t.sldIllustrativeShort})
          </text>
          <line x1={320} y1={32} x2={320} y2={52} stroke={voltageLevel.hv220} strokeWidth={2} />
          {/* POI Busbar */}
          <line x1={230} y1={52} x2={410} y2={52} stroke={voltageLevel.hv220} strokeWidth={4} />
          <text x={222} y={56} className="sld__bus-label" textAnchor="end">
            POI · {hvLabel}
          </text>
          <text x={418} y={50} className="sld__val" fill={snap.poiLimitActive ? alarm.p2 : color.textPrimary}>
            {formatNumber(snap.pPoiMw, { digits: 1, locale })} / {q(snap.poiAccessMw, "MW", 0)}
            {snap.poiLimitActive ? " [P2]" : ""}
          </text>
          <text x={418} y={65} className="sld__subval">
            Q {q(snap.qPoiMvar, "Mvar", 1)} · {q(snap.vPoiPu, "pu", 3)}
          </text>
        </g>

        {/* Evacuation Line + Breaker -> AIS Bus */}
        <g
          className="sld__interactive"
          role="link"
          tabIndex={0}
          aria-label={`OHL-220KV (${formatNumber(snap.evacLine.lengthKm, { digits: 1, locale })} km)`}
          onClick={() => {
            openEquipment("OHL-220KV");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openEquipment("OHL-220KV");
            }
          }}
        >
          <title>{`${snap.evacLine.name[locale]} — ${t.sldOpenSheet}`}</title>
          <line x1={320} y1={52} x2={320} y2={114} stroke={voltageLevel.hv220} strokeWidth={2} />
          <FlowArrow x={320} y={72} dir={snap.poiFlow} stroke={snap.poiFlow === "down" ? alarm.p3 : color.textPrimary} />
          <Breaker x={320} y={96} sw={snap.cbLine} labelX={332} />
          <text x={306} y={78} className="sld__micro" textAnchor="end">
            {snap.evacLine.id} · {formatNumber(snap.evacLine.lengthKm, { digits: 1, locale })} km
          </text>
        </g>

        {/* AIS HV busbar */}
        <line x1={250} y1={114} x2={390} y2={114} stroke={voltageLevel.hv220} strokeWidth={3.5} />
        <text x={242} y={118} className="sld__bus-label" textAnchor="end">
          AIS · {hvLabel}
        </text>

        {/* Main Step-Up Transformer (TR-30-220) + HV/MV Breakers */}
        <g
          className="sld__interactive"
          role="link"
          tabIndex={0}
          aria-label={`TR-30-220 (${q(snap.mainTrafo.snMva, "MVA", 0)})`}
          onClick={() => {
            openEquipment("TR-30-220");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openEquipment("TR-30-220");
            }
          }}
        >
          <title>{`${snap.mainTrafo.name[locale]} — ${t.sldOpenSheet}`}</title>
          <line x1={320} y1={114} x2={320} y2={156} stroke={voltageLevel.hv220} strokeWidth={2} />
          <Breaker x={320} y={134} sw={snap.cbTrafoHv} labelX={332} />
          <TrafoSymbol cx={320} cy={173} r={14} hvColor={voltageLevel.hv220} lvColor={voltageLevel.mv30} oltc={snap.mainTrafo.hasOltc} />
          <text x={346} y={168} className="sld__label">
            {snap.mainTrafo.id} · {q(snap.mainTrafo.snMva, "MVA", 0)}
          </text>
          <text x={346} y={182} className="sld__micro">
            {snap.mainTrafo.vectorGroup}
            {snap.mainTrafo.hasOltc ? " · OLTC" : ""}
          </text>
          <line x1={320} y1={194} x2={320} y2={242} stroke={voltageLevel.mv30} strokeWidth={2} />
          <Breaker x={320} y={214} sw={snap.cbTrafoMv} labelX={332} />
        </g>

        {/* GIS MV Busbars A (PV) and B (BESS) + Coupler */}
        <g
          className="sld__interactive"
          role="link"
          tabIndex={0}
          aria-label={`GIS-30KV: ${q(snap.vGisPu, "pu", 3)}`}
          onClick={() => {
            openEquipment("GIS-30KV");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openEquipment("GIS-30KV");
            }
          }}
        >
          <title>{`GIS ${mvLabel} — ${t.sldOpenSheet}`}</title>
          <line x1={32} y1={242} x2={308} y2={242} stroke={voltageLevel.mv30} strokeWidth={3.5} />
          <line x1={332} y1={242} x2={608} y2={242} stroke={voltageLevel.mv30} strokeWidth={3.5} />
          <line x1={308} y1={242} x2={332} y2={242} stroke={voltageLevel.mv30} strokeWidth={2} />
          <Breaker x={320} y={242} sw={snap.cbCoupler} />
          <text x={32} y={234} className="sld__bus-label">
            GIS A · {mvLabel} ({t.valuePv})
          </text>
          <text x={608} y={234} className="sld__bus-label" textAnchor="end">
            GIS B · {mvLabel} ({t.valueBess}) · {q(snap.vGisPu, "pu", 3)}
          </text>
        </g>

        {/* 4 PV Feeders + 4 BESS Feeders */}
        {snap.pvBranches.map((b, i) => renderFeeder(b, pvXs[i] ?? 58, i, "pv"))}
        {snap.bessBranches.map((b, i) => renderFeeder(b, bessXs[i] ?? 372, i, "bess"))}

        {/* Branch totals strip */}
        <line x1={32} y1={404} x2={294} y2={404} stroke={color.line} strokeWidth={1} />
        <text x={32} y={420} className="sld__subval">
          {t.sldPvTotal}: {q(snap.pPvMw, "MW", 1)} · Q {q(snap.qPvMvar, "Mvar", 1)} · {pvLvLabel}
        </text>

        <line x1={346} y1={404} x2={608} y2={404} stroke={color.line} strokeWidth={1} />
        <text x={346} y={420} className="sld__subval">
          {t.sldBessTotal}: {q(snap.pBessMw, "MW", 1)} · SoC {q(snap.socPct, "%", 0)} · {bessLvLabel}
        </text>
      </svg>

      <p className="cr-panel__footnote">
        {t.sldSymmetricNote} · {t.sldMaxLoading} {q(snap.maxTrafoLoadingPct, "%", 0)} ({t.sldMaxLine}{" "}
        {q(snap.maxLineLoadingPct, "%", 0)})
      </p>
    </section>
  );
}
