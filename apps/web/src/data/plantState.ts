/**
 * What a reading means in words, the same in the tour, the control room and the event list. A power
 * that prints as 0,0 MW is no power (DESIGN §3: one decimal for MW).
 */
import { printedSign } from "@vega/units";

export type BessState = "charge" | "discharge" | "idle";

/** Sign convention (CLAUDE.md rule 4): `p_bess_mw > 0` discharges. */
export function bessState(pBessMw: number): BessState {
  const sign = printedSign(pBessMw, 1);
  if (sign === 0) return "idle";
  return sign > 0 ? "discharge" : "charge";
}

export type PlantStatus = "charging" | "discharging" | "exporting" | "idle";

/** What the plant is doing: the battery comes first, as the PV of the hour may be going into it. */
export function plantStatus(pPvMw: number, pBessMw: number): PlantStatus {
  const battery = bessState(pBessMw);
  if (battery !== "idle") return battery === "charge" ? "charging" : "discharging";
  return printedSign(pPvMw, 1) > 0 ? "exporting" : "idle";
}

/** Context shown next to the PV value: the AC power available when part of it is not used. */
export function pvUnusedMw(pPvMw: number, pAvailableMw: number): number {
  const unused = pAvailableMw - pPvMw;
  return printedSign(unused, 1) > 0 ? unused : 0;
}
