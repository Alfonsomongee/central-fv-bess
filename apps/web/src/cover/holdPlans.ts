/**
 * What the plant does if its battery stores from noon and sells from each quarter on (ADR 0049). The engine
 * writes one plan for each release; here one of them is chosen and read, and nothing is calculated.
 */
import type { HoldPlan, HoldPlans } from "@vega/schema/hold-plans";
import { fetchJson } from "../data/http";
import { PUBLISHED_RUN_DATE } from "../data/run";

export const holdPlansUrl = (date: string = PUBLISHED_RUN_DATE): string => `${import.meta.env.BASE_URL}runs/${date}.hold-plans.json`;

export class HoldPlansError extends Error {
  override name = "HoldPlansError";
}

export interface HoldDay {
  readonly date: string;
  /** Quarter of the day in which the battery is handed over, and the one after the last. */
  readonly start: number;
  readonly end: number;
  readonly timestepMin: number;
  readonly startSocPct: number;
  readonly reserveSocPct: number;
  /** Highest state of charge that any plan reaches. */
  readonly fullSocPct: number;
  readonly priceEur: readonly number[];
  readonly peakPriceEur: number;
  readonly withoutEur: number;
  /** Highest income of all the plans: the scale of every bar. */
  readonly bestEur: number;
  readonly plans: ReadonlyMap<number, HoldPlan>;
}

const last = (values: readonly number[]): number => values[values.length - 1] ?? Number.NaN;

export function parseHoldPlans(json: unknown): HoldDay {
  const doc = json as HoldPlans;
  // The published file may be newer than this page: its type is only what is hoped for.
  if ((doc as { schema_version?: unknown }).schema_version !== 1) throw new HoldPlansError("unknown version of the plans");
  const { run, start_step: start, plans, price_es_eur_per_mwh: priceEur, pv_only_revenue_eur: without } = doc;
  const quarters = run.steps - start;
  const series = plans.flatMap((p) => [p.p_pv_mw, p.p_bess_mw, p.p_poi_mw, p.soc_pct, p.revenue_eur]);
  if ([priceEur, without, ...series].some((s) => s.length !== quarters || !s.every(Number.isFinite))) throw new HoldPlansError("a series does not last until midnight");
  const byRelease = new Map(plans.map((p) => [p.release_step, p]));
  for (let r = start; r <= run.steps; r++) if (!byRelease.has(r)) throw new HoldPlansError(`no plan sells from ${String(r)}`);
  return {
    date: run.date,
    start,
    end: run.steps,
    timestepMin: run.timestep_min,
    startSocPct: doc.start_soc_pct,
    reserveSocPct: doc.reserve_soc_pct,
    fullSocPct: Math.max(...plans.flatMap((p) => p.soc_pct)),
    priceEur,
    peakPriceEur: Math.max(...priceEur),
    withoutEur: last(without),
    bestEur: Math.max(...plans.map((p) => last(p.revenue_eur))),
    plans: byRelease,
  };
}

export async function loadHoldDay(): Promise<HoldDay> {
  return parseHoldPlans(await fetchJson(holdPlansUrl()));
}

export function planOf(day: HoldDay, release: number): HoldPlan {
  const plan = day.plans.get(release);
  if (!plan) throw new RangeError(`no plan sells from ${String(release)}`);
  return plan;
}

/** Index in the series of the quarter in which `at` falls. */
const quarterOf = (day: HoldDay, at: number): number => Math.min(day.end - 1, Math.max(day.start, Math.floor(at + 1e-6))) - day.start;

export const priceAt = (day: HoldDay, at: number): number => day.priceEur[quarterOf(day, at)] ?? 0;

/** State of charge at any moment: the engine gives the one at the end of each quarter. */
export function socAt(day: HoldDay, plan: HoldPlan, at: number): number {
  const i = quarterOf(day, at);
  const before = i === 0 ? day.startSocPct : (plan.soc_pct[i - 1] ?? day.startSocPct);
  const after = plan.soc_pct[i] ?? before;
  return before + (after - before) * Math.min(1, Math.max(0, at - day.start - i));
}

export const bessMwAt = (day: HoldDay, plan: HoldPlan, at: number): number => plan.p_bess_mw[quarterOf(day, at)] ?? 0;

/** Quarter in which the battery stops selling. */
export function soldUntil(day: HoldDay, plan: HoldPlan): number {
  let at = plan.release_step;
  while (at < day.end && bessMwAt(day, plan, at) > 0) at += 1;
  return at;
}

export function clockOf(day: HoldDay, at: number): string {
  const minutes = Math.round(Math.min(day.end, at) * day.timestepMin);
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** Quarter written in a shared address, or null if it is not one in which the battery can let go. */
export function releaseFromClock(day: HoldDay, clock: string | null): number | null {
  const m = /^(\d\d):(\d\d)$/.exec(clock ?? "");
  if (!m) return null;
  const at = (Number(m[1]) * 60 + Number(m[2])) / day.timestepMin;
  return day.plans.has(at) ? at : null;
}

/** A price under this share of the highest one of the day is as good as nothing. */
const WORTHLESS_SHARE = 0.1;
export const isWorthless = (day: HoldDay, at: number): boolean => priceAt(day, at) < WORTHLESS_SHARE * day.peakPriceEur;

/** Share of what the battery can add that still counts as nothing, and from which the hour was a good one. */
const NOTHING_SHARE = 0.05;
const GOOD_SHARE = 0.8;
/** Points of charge over the reserve that make a leftover worth telling. */
const LEFTOVER_PCT = 10; // check-no-domain-literals: allow (chooses a sentence; it is not a value of the plant)

export type Verdict = "kept" | "wasted" | "best" | "leftover" | "good" | "early";

export interface Outcome {
  readonly verdict: Verdict;
  readonly withEur: number;
  readonly withoutEur: number;
}

/** How the day ended, for its sentence: it only compares published figures. */
export function outcomeOf(day: HoldDay, release: number): Outcome {
  const plan = planOf(day, release);
  const withEur = last(plan.revenue_eur);
  const endSocPct = last(plan.soc_pct);
  const share = (withEur - day.withoutEur) / (day.bestEur - day.withoutEur);
  const verdict: Verdict =
    release === day.end
      ? "kept"
      : endSocPct - day.reserveSocPct > LEFTOVER_PCT
        ? "leftover"
        : share <= NOTHING_SHARE
          ? "wasted"
          : withEur === day.bestEur
            ? "best"
            : share >= GOOD_SHARE
              ? "good"
              : "early";
  return { verdict, withEur, withoutEur: day.withoutEur };
}
