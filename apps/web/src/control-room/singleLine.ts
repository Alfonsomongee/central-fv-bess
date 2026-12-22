/**
 * Pure single-line diagram model derived from topology.json, registry.json and the run at `step`
 * (ARCHITECTURE §4.2, PRODUCT §7). Zero hardcoded plant ratings or voltages.
 */
import { printedSign } from "@vega/units";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { valueAt } from "../data/store";
import type { PlantTopology, TopologyInjection, TopologyLine, TopologySwitch, TopologyTransformer } from "../data/topology";

export type FlowDirection = "up" | "down" | "zero";

export interface FeederBranch {
  readonly injection: TopologyInjection;
  readonly transformer: TopologyTransformer;
  readonly line: TopologyLine;
  readonly breaker: TopologySwitch | null;
  readonly lvVoltageKv: number;
  readonly mvVoltageKv: number;
  /** Symmetric feeder share matching pandapower's uniform dispatch across feeders. */
  readonly pMw: number;
  readonly qMvar: number;
  readonly flow: FlowDirection;
  readonly equipmentId: string;
}

export interface SingleLineSnapshot {
  readonly hvVoltageKv: number;
  readonly mvVoltageKv: number;
  readonly poiAccessMw: number;
  readonly mainTrafo: TopologyTransformer;
  readonly evacLine: TopologyLine;
  readonly cbLine: TopologySwitch | null;
  readonly cbTrafoHv: TopologySwitch | null;
  readonly cbTrafoMv: TopologySwitch | null;
  readonly cbCoupler: TopologySwitch | null;
  readonly scrNormal: number;
  readonly pPoiMw: number;
  readonly qPoiMvar: number;
  readonly vPoiPu: number;
  readonly vPoiKv: number;
  readonly vGisPu: number;
  readonly vGisKv: number;
  readonly pPvMw: number;
  readonly qPvMvar: number;
  readonly pBessMw: number;
  readonly qBessMvar: number;
  readonly socPct: number;
  readonly pAuxMw: number;
  readonly pLossesMw: number;
  readonly maxTrafoLoadingPct: number;
  readonly maxLineLoadingPct: number;
  readonly poiLimitActive: boolean;
  readonly bessThermalAlarm: boolean;
  readonly poiFlow: FlowDirection;
  readonly pvBranches: readonly FeederBranch[];
  readonly bessBranches: readonly FeederBranch[];
}

export function flowDirection(pMw: number): FlowDirection {
  const sign = printedSign(pMw, 1);
  if (sign === 0) return "zero";
  return sign > 0 ? "up" : "down";
}

function equipmentIdForFeeder(kind: "pv" | "bess", index: number): string {
  return `${kind === "pv" ? "PV" : "BESS"}-C${String(index + 1)}`;
}

export function buildSingleLineSnapshot(
  topology: PlantTopology,
  registry: Registry,
  run: RunData,
  step: number,
): SingleLineSnapshot {
  const busById = new Map(topology.buses.map((b) => [b.id, b]));
  const swByTarget = new Map<string, TopologySwitch[]>();
  for (const sw of topology.switches) {
    const arr = swByTarget.get(sw.target) ?? [];
    arr.push(sw);
    swByTarget.set(sw.target, arr);
  }

  const poiBus = busById.get(topology.poiBus);
  const mainTrafo = topology.transformers.find((t) => t.hasOltc) ?? topology.transformers[0];
  const evacLine = topology.lines.find((ln) => ln.toBus === topology.poiBus || ln.fromBus === topology.poiBus);
  if (!poiBus || !mainTrafo || !evacLine) {
    throw new Error("topology is missing POI bus, main transformer or evacuation line");
  }

  const trafoSwitches = swByTarget.get(mainTrafo.id) ?? [];
  const cbLine = (swByTarget.get(evacLine.id) ?? [])[0] ?? null;
  const cbTrafoHv = trafoSwitches.find((s) => s.bus === mainTrafo.hvBus) ?? null;
  const cbTrafoMv = trafoSwitches.find((s) => s.bus === mainTrafo.lvBus) ?? null;
  const cbCoupler = topology.switches.find((s) => s.targetKind === "bus") ?? null;

  const pPoiMw = valueAt(run, "p_poi_mw", step);
  const qPoiMvar = valueAt(run, "q_poi_mvar", step);
  const vPoiPu = valueAt(run, "v_poi_pu", step);
  const vGisPu = valueAt(run, "v_gis_30_pu", step);
  const pPvMw = valueAt(run, "p_pv_mw", step);
  const qPvMvar = valueAt(run, "q_pv_mvar", step);
  const pBessMw = valueAt(run, "p_bess_mw", step);
  const qBessMvar = valueAt(run, "q_bess_mvar", step);
  const socPct = valueAt(run, "soc_pct", step);
  const pAuxMw = valueAt(run, "p_aux_mw", step);
  const pLossesMw = valueAt(run, "p_losses_mw", step);
  const maxTrafoLoadingPct = valueAt(run, "max_trafo_loading_pct", step);
  const maxLineLoadingPct = valueAt(run, "max_line_loading_pct", step);

  const hvVoltageKv = poiBus.voltageKv;
  const mvVoltageKv = mainTrafo.vnLvKv;
  const poiAccessMw = registryNumber(registry, "poi.access_capacity_mw");

  const makeBranches = (kind: "pv" | "bess", totalP: number, totalQ: number): FeederBranch[] => {
    const injs = topology.injections.filter((inj) => inj.kind === kind);
    const n = injs.length || 1;
    return injs.map((injection, i) => {
      const tr = topology.transformers.find((t) => t.lvBus === injection.bus);
      const ln = tr ? topology.lines.find((l) => l.fromBus === tr.hvBus || l.toBus === tr.hvBus) : undefined;
      if (!tr || !ln) throw new Error(`topology missing transformer/feeder for ${injection.id}`);
      const breaker = (swByTarget.get(ln.id) ?? [])[0] ?? null;
      const pShare = totalP / n;
      const qShare = totalQ / n;
      return {
        injection,
        transformer: tr,
        line: ln,
        breaker,
        lvVoltageKv: tr.vnLvKv,
        mvVoltageKv: tr.vnHvKv,
        pMw: pShare,
        qMvar: qShare,
        flow: flowDirection(pShare),
        equipmentId: equipmentIdForFeeder(kind, i),
      };
    });
  };

  return {
    hvVoltageKv,
    mvVoltageKv,
    poiAccessMw,
    mainTrafo,
    evacLine,
    cbLine,
    cbTrafoHv,
    cbTrafoMv,
    cbCoupler,
    scrNormal: topology.externalGrid.scrNormal,
    pPoiMw,
    qPoiMvar,
    vPoiPu,
    vPoiKv: vPoiPu * hvVoltageKv,
    vGisPu,
    vGisKv: vGisPu * mvVoltageKv,
    pPvMw,
    qPvMvar,
    pBessMw,
    qBessMvar,
    socPct,
    pAuxMw,
    pLossesMw,
    maxTrafoLoadingPct,
    maxLineLoadingPct,
    poiLimitActive: run.flags.poi_limit_active[step] === true,
    bessThermalAlarm: run.flags.bess_thermal_alarm[step] === true,
    poiFlow: flowDirection(pPoiMw),
    pvBranches: makeBranches("pv", pPvMw, qPvMvar),
    bessBranches: makeBranches("bess", pBessMw, qBessMvar),
  };
}
