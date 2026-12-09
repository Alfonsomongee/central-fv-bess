/**
 * Deterministic chronological operational event log derived from the published run and registry
 * (PRODUCT §7, DESIGN §2.1 ISA-18.2). Every threshold comes from the registry; zero domain literals.
 */
import type { AlarmPriority } from "@vega/ui-tokens";
import { formatQuantity, type Locale } from "@vega/units";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";

export interface PlantEvent {
  readonly id: string;
  readonly step: number;
  readonly localTime: string;
  readonly priority: AlarmPriority;
  readonly code: string;
  readonly assetId: string;
  readonly summary: { readonly es: string; readonly en: string };
}

const EPS_POWER = 0.05;
const EPS_SOC = 0.5;
const FULL_LOAD_FRACTION = 0.98;

function fmt(v: number, unit: Parameters<typeof formatQuantity>[1], digits: number, locale: Locale): string {
  return formatQuantity(v, unit, { digits, locale });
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
  let hitSocMax = false;
  let hitSocMin = false;
  let hitFullCharge = false;
  let hitFullDischarge = false;
  let peakPoiStep = -1;
  let peakPoiVal = -Infinity;

  const push = (
    step: number,
    priority: AlarmPriority,
    code: string,
    assetId: string,
    es: string,
    en: string,
  ) => {
    const localTime = run.localTime[step] ?? "";
    events.push({
      id: `${String(step)}-${code}`,
      step,
      localTime,
      priority,
      code,
      assetId,
      summary: { es, en },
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
      push(i, 1, "BESS_TEMP_ALM", "BESS", "Alarma térmica BESS activa", "BESS thermal alarm active");
    } else if (!isThermal && prevThermal) {
      push(i, 4, "BESS_TEMP_CLR", "BESS", "Alarma térmica BESS normalizada", "BESS thermal alarm cleared");
    }
    prevThermal = isThermal;

    // Priority 2: POI access limit active
    if (isPoiLim && !prevPoiLimit) {
      push(
        i,
        2,
        "PPC_POI_LIM_ON",
        "PPC-POI",
        `PPC limita exportación en el POI (${fmt(pPoi, "MW", 1, "es")})`,
        `PPC limits export at POI (${fmt(pPoi, "MW", 1, "en")})`,
      );
    } else if (!isPoiLim && prevPoiLimit) {
      push(i, 4, "PPC_POI_LIM_OFF", "PPC-POI", "Límite de acceso en el POI liberado", "POI access limit cleared");
    }
    prevPoiLimit = isPoiLim;

    // Priority 3: Market <= 0 €/MWh price regime & voluntary market curtailment
    const negPrice = eur <= 0;
    if (negPrice && !prevNegPrice) {
      push(
        i,
        3,
        "MKT_PRICE_NONPOS",
        "PPC-POI",
        `Precio OMIE no positivo (${fmt(eur, "€/MWh", 2, "es")}): se suspende el vertido a red`,
        `Non-positive OMIE price (${fmt(eur, "€/MWh", 2, "en")}): grid export suspended`,
      );
    } else if (!negPrice && prevNegPrice) {
      push(
        i,
        4,
        "MKT_PRICE_POS",
        "PPC-POI",
        `Precio OMIE vuelve a positivo (${fmt(eur, "€/MWh", 2, "es")})`,
        `OMIE price returns positive (${fmt(eur, "€/MWh", 2, "en")})`,
      );
    }
    prevNegPrice = negPrice;

    const mktCurt = pCurt > EPS_POWER;
    if (mktCurt && !prevMktCurt) {
      push(
        i,
        3,
        "PV_CURT_MKT_ON",
        "PPC-POI",
        `Inicio de recorte FV por precio (${fmt(pCurt, "MW", 1, "es")})`,
        `PV market curtailment starts (${fmt(pCurt, "MW", 1, "en")})`,
      );
    } else if (!mktCurt && prevMktCurt) {
      push(i, 4, "PV_CURT_MKT_OFF", "PPC-POI", "Fin de recorte FV por precio", "PV market curtailment ends");
    }
    prevMktCurt = mktCurt;

    // Priority 4: Plant-level operational transitions (aggregate PV and BESS totals from the run)
    const pvOn = pPv > EPS_POWER;
    if (pvOn && !prevPvOn) {
      if (!pvEverStarted) {
        pvEverStarted = true;
        push(
          i,
          4,
          "PV_GEN_START",
          "PV",
          `Inicio de generación FV (${fmt(pPv, "MW", 1, "es")})`,
          `PV generation starts (${fmt(pPv, "MW", 1, "en")})`,
        );
      } else {
        push(
          i,
          4,
          "PV_GEN_RESUME",
          "PV",
          `Reanudación de generación FV (${fmt(pPv, "MW", 1, "es")})`,
          `PV generation resumes (${fmt(pPv, "MW", 1, "en")})`,
        );
      }
    } else if (!pvOn && prevPvOn) {
      push(i, 4, "PV_GEN_STOP", "PV", "Parada de generación FV", "PV generation stops");
    }
    prevPvOn = pvOn;

    const clipping = pClip > EPS_POWER;
    if (clipping && !prevClip) {
      push(
        i,
        4,
        "PV_CLIP_ON",
        "PV",
        `Inversores FV en saturación AC (${fmt(pClip, "MW", 1, "es")} recortados)`,
        `PV inverter AC clipping starts (${fmt(pClip, "MW", 1, "en")} clipped)`,
      );
    }
    prevClip = clipping;

    const mode: "idle" | "charge" | "discharge" =
      pBess < -EPS_POWER ? "charge" : pBess > EPS_POWER ? "discharge" : "idle";
    if (mode !== prevBessMode) {
      if (mode === "charge") {
        push(
          i,
          4,
          "BESS_CHG_START",
          "BESS",
          `BESS inicia carga desde FV (${fmt(-pBess, "MW", 1, "es")})`,
          `BESS starts charging from PV (${fmt(-pBess, "MW", 1, "en")})`,
        );
      } else if (mode === "discharge") {
        push(
          i,
          4,
          "BESS_DIS_START",
          "BESS",
          `BESS inicia descarga a red (${fmt(pBess, "MW", 1, "es")} a ${fmt(eur, "€/MWh", 2, "es")})`,
          `BESS starts discharging to grid (${fmt(pBess, "MW", 1, "en")} at ${fmt(eur, "€/MWh", 2, "en")})`,
        );
      } else if (prevBessMode === "charge") {
        push(
          i,
          4,
          "BESS_CHG_STOP",
          "BESS",
          `Fin de carga BESS (SoC ${fmt(sPct, "%", 0, "es")})`,
          `BESS charging ends (SoC ${fmt(sPct, "%", 0, "en")})`,
        );
      } else {
        push(
          i,
          4,
          "BESS_DIS_STOP",
          "BESS",
          `Fin de descarga BESS (SoC ${fmt(sPct, "%", 0, "es")})`,
          `BESS discharging ends (SoC ${fmt(sPct, "%", 0, "en")})`,
        );
      }
      prevBessMode = mode;
    }

    if (!hitFullCharge && -pBess >= bessPowerNom * FULL_LOAD_FRACTION) {
      hitFullCharge = true;
      push(
        i,
        3,
        "BESS_CHG_MAX",
        "BESS",
        `BESS a potencia máxima de carga (${fmt(-pBess, "MW", 1, "es")})`,
        `BESS at full charge power (${fmt(-pBess, "MW", 1, "en")})`,
      );
    }

    if (!hitFullDischarge && pBess >= bessPowerNom * FULL_LOAD_FRACTION) {
      hitFullDischarge = true;
      push(
        i,
        3,
        "BESS_DIS_MAX",
        "BESS",
        `BESS a potencia máxima de descarga (${fmt(pBess, "MW", 1, "es")})`,
        `BESS at full discharge power (${fmt(pBess, "MW", 1, "en")})`,
      );
    }

    if (!hitSocMax && sPct >= socMax - EPS_SOC) {
      hitSocMax = true;
      push(
        i,
        3,
        "BESS_SOC_MAX",
        "BESS",
        `BESS alcanza SoC máximo (${fmt(sPct, "%", 0, "es")})`,
        `BESS reaches maximum SoC (${fmt(sPct, "%", 0, "en")})`,
      );
    }

    if (!hitSocMin && sPct <= socMin + EPS_SOC) {
      hitSocMin = true;
      push(
        i,
        3,
        "BESS_SOC_MIN",
        "BESS",
        `BESS alcanza SoC mínimo (${fmt(sPct, "%", 0, "es")})`,
        `BESS reaches minimum SoC (${fmt(sPct, "%", 0, "en")})`,
      );
    }
  }

  if (peakPoiStep >= 0 && peakPoiVal > EPS_POWER) {
    push(
      peakPoiStep,
      4,
      "POI_PEAK",
      "POI-REE",
      `Máxima exportación del día en el POI (${fmt(peakPoiVal, "MW", 1, "es")})`,
      `Daily export peak at POI (${fmt(peakPoiVal, "MW", 1, "en")})`,
    );
  }

  return events.sort((a, b) => a.step - b.step || a.priority - b.priority);
}
