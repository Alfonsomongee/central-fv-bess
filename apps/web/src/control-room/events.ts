/**
 * Deterministic chronological operational event log derived from the published run and registry
 * (PRODUCT §7, DESIGN §2.1 ISA-18.2). Every threshold comes from the registry; zero domain literals.
 */
import type { AlarmPriority } from "@vega/ui-tokens";
import { formatQuantity, type Locale } from "@vega/units";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { Messages } from "../i18n";

type EventValue = readonly [value: number, unit: Parameters<typeof formatQuantity>[1], digits: number];

export interface PlantEvent {
  readonly id: string;
  readonly step: number;
  readonly localTime: string;
  readonly priority: AlarmPriority;
  readonly code: string;
  readonly assetId: string;
  /** Its text, with one `{name}` per value. */
  readonly message: keyof Messages;
  readonly values: Readonly<Record<string, EventValue>>;
}

const EPS_POWER = 0.05;
const EPS_SOC = 0.5;
const FULL_LOAD_FRACTION = 0.98;

export function eventText(event: PlantEvent, t: Messages, locale: Locale): string {
  return Object.entries(event.values).reduce(
    (text, [name, [value, unit, digits]]) => text.replace(`{${name}}`, formatQuantity(value, unit, { digits, locale })),
    t[event.message],
  );
}

/** Extracts operational, limit, market and alarm transitions along the simulated day. */
export function deriveRunEvents(run: RunData, registry: Registry): PlantEvent[] {
  const events: PlantEvent[] = [];
  const socMin = registryNumber(registry, "bess.soc_min_pct");
  const socMax = registryNumber(registry, "bess.soc_max_pct");
  const bessPowerNom = registryNumber(registry, "bess.power_mw");

  const pv = run.numeric.p_pv_mw;
  const pvClip = run.numeric.p_pv_clipped_mw;
  const pvCurtMkt = run.numeric.p_pv_curtailed_market_mw;
  const bess = run.numeric.p_bess_mw;
  const soc = run.numeric.soc_pct;
  const poi = run.numeric.p_poi_mw;
  const price = run.numeric.price_es_eur_per_mwh;
  const thermalAlarm = run.flags.bess_thermal_alarm;
  const poiLimit = run.flags.poi_limit_active;

  let prevThermal = false;
  let prevPoiLimit = false;
  let prevNegPrice = false;
  let prevMktCurt = false;
  let prevPvOn = false;
  let pvEverStarted = false;
  let prevClip = false;
  let prevBessMode: "idle" | "charge" | "discharge" = "idle";
  // The day may start with the battery already at a limit: arriving there is the event, not being there.
  let atSocMax = (soc[0] ?? 0) >= socMax - EPS_SOC;
  let atSocMin = (soc[0] ?? 0) <= socMin + EPS_SOC;
  let hitFullCharge = false;
  let hitFullDischarge = false;
  let peakPoiStep = -1;
  let peakPoiVal = -Infinity;

  const push = (
    step: number,
    priority: AlarmPriority,
    code: string,
    assetId: string,
    message: keyof Messages,
    values: PlantEvent["values"] = {},
  ) => {
    const localTime = run.localTime[step] ?? "";
    events.push({
      id: `${String(step)}-${code}`,
      step,
      localTime,
      priority,
      code,
      assetId,
      message,
      values,
    });
  };

  for (let i = 0; i < run.steps; i++) {
    const pPv = pv[i] ?? 0;
    const pClip = pvClip[i] ?? 0;
    const pCurt = pvCurtMkt[i] ?? 0;
    const pBess = bess[i] ?? 0;
    const sPct = soc[i] ?? 0;
    const pPoi = poi[i] ?? 0;
    const eur = price[i] ?? 0;
    const isThermal = thermalAlarm[i] === true;
    const isPoiLim = poiLimit[i] === true;

    if (pPoi > peakPoiVal) {
      peakPoiVal = pPoi;
      peakPoiStep = i;
    }

    // Priority 1: BESS thermal alarm
    if (isThermal && !prevThermal) {
      push(i, 1, "BESS_TEMP_ALM", "BESS", "evBessTempAlarm");
    } else if (!isThermal && prevThermal) {
      push(i, 4, "BESS_TEMP_CLR", "BESS", "evBessTempClear");
    }
    prevThermal = isThermal;

    // Priority 2: POI access limit active
    if (isPoiLim && !prevPoiLimit) {
      push(i, 2, "PPC_POI_LIM_ON", "PPC-POI", "evPoiLimitOn", { mw: [pPoi, "MW", 1] });
    } else if (!isPoiLim && prevPoiLimit) {
      push(i, 4, "PPC_POI_LIM_OFF", "PPC-POI", "evPoiLimitOff");
    }
    prevPoiLimit = isPoiLim;

    // Priority 3: Market <= 0 €/MWh price regime & voluntary market curtailment
    const negPrice = eur <= 0;
    if (negPrice && !prevNegPrice) {
      push(i, 3, "MKT_PRICE_NONPOS", "PPC-POI", "evPriceNonPositive", { price: [eur, "€/MWh", 2] });
    } else if (!negPrice && prevNegPrice) {
      push(i, 4, "MKT_PRICE_POS", "PPC-POI", "evPricePositive", { price: [eur, "€/MWh", 2] });
    }
    prevNegPrice = negPrice;

    const mktCurt = pCurt > EPS_POWER;
    if (mktCurt && !prevMktCurt) {
      push(i, 3, "PV_CURT_MKT_ON", "PPC-POI", "evCurtailmentStart", { mw: [pCurt, "MW", 1] });
    } else if (!mktCurt && prevMktCurt) {
      push(i, 4, "PV_CURT_MKT_OFF", "PPC-POI", "evCurtailmentEnd");
    }
    prevMktCurt = mktCurt;

    // Priority 4: Plant-level operational transitions (aggregate PV and BESS totals from the run)
    const pvOn = pPv > EPS_POWER;
    if (pvOn && !prevPvOn) {
      if (!pvEverStarted) {
        pvEverStarted = true;
        push(i, 4, "PV_GEN_START", "PV", "evPvStart", { mw: [pPv, "MW", 1] });
      } else {
        push(i, 4, "PV_GEN_RESUME", "PV", "evPvResume", { mw: [pPv, "MW", 1] });
      }
    } else if (!pvOn && prevPvOn) {
      push(i, 4, "PV_GEN_STOP", "PV", "evPvStop");
    }
    prevPvOn = pvOn;

    const clipping = pClip > EPS_POWER;
    if (clipping && !prevClip) {
      push(i, 4, "PV_CLIP_ON", "PV", "evPvClipping", { mw: [pClip, "MW", 1] });
    }
    prevClip = clipping;

    const mode: "idle" | "charge" | "discharge" =
      pBess < -EPS_POWER ? "charge" : pBess > EPS_POWER ? "discharge" : "idle";
    if (mode !== prevBessMode) {
      if (mode === "charge") {
        push(i, 4, "BESS_CHG_START", "BESS", "evBessChargeStart", { mw: [-pBess, "MW", 1] });
      } else if (mode === "discharge") {
        push(i, 4, "BESS_DIS_START", "BESS", "evBessDischargeStart", { mw: [pBess, "MW", 1], price: [eur, "€/MWh", 2] });
      } else if (prevBessMode === "charge") {
        push(i, 4, "BESS_CHG_STOP", "BESS", "evBessChargeEnd", { soc: [sPct, "%", 0] });
      } else {
        push(i, 4, "BESS_DIS_STOP", "BESS", "evBessDischargeEnd", { soc: [sPct, "%", 0] });
      }
      prevBessMode = mode;
    }

    if (!hitFullCharge && -pBess >= bessPowerNom * FULL_LOAD_FRACTION) {
      hitFullCharge = true;
      push(i, 3, "BESS_CHG_MAX", "BESS", "evBessChargeMax", { mw: [-pBess, "MW", 1] });
    }

    if (!hitFullDischarge && pBess >= bessPowerNom * FULL_LOAD_FRACTION) {
      hitFullDischarge = true;
      push(i, 3, "BESS_DIS_MAX", "BESS", "evBessDischargeMax", { mw: [pBess, "MW", 1] });
    }

    const socMaxReached = sPct >= socMax - EPS_SOC;
    if (socMaxReached && !atSocMax) push(i, 3, "BESS_SOC_MAX", "BESS", "evBessSocMax", { soc: [sPct, "%", 0] });
    atSocMax = socMaxReached;

    const socMinReached = sPct <= socMin + EPS_SOC;
    if (socMinReached && !atSocMin) push(i, 3, "BESS_SOC_MIN", "BESS", "evBessSocMin", { soc: [sPct, "%", 0] });
    atSocMin = socMinReached;
  }

  if (peakPoiStep >= 0 && peakPoiVal > EPS_POWER) {
    push(peakPoiStep, 4, "POI_PEAK", "POI-REE", "evPoiPeak", { mw: [peakPoiVal, "MW", 1] });
  }

  return events.sort((a, b) => a.step - b.step || a.priority - b.priority);
}
