/** Day-ahead PV forecast against what the plant could produce (ADR 0043), written by `vega.sim.forecast_skill`. */
import type { ForecastDay, ForecastSkill } from "@vega/schema/forecast-skill";
import { fetchJson, HttpError } from "./http";
import { LIVE_RUNS_BASE_URL } from "./live";

export type { ForecastSkill } from "@vega/schema/forecast-skill";
export type ExclusionReason = NonNullable<ForecastDay["excluded_reason"]>;

/** A day with both figures. */
export type ComparedDay = ForecastDay & {
  readonly forecast_mwh: number;
  readonly observed_mwh: number;
  readonly error_mwh: number;
};

const SUMMARY_COUNTS = ["days_count", "excluded_count", "persistence_days_count", "net_cost_days_count"] as const;
const SUMMARY_FIGURES = ["bias_mwh", "mae_mwh", "mae_relative_pct", "skill_vs_persistence", "net_cost_eur"] as const;
const DAY_FIGURES = ["forecast_mwh", "observed_mwh", "error_mwh", "net_cost_eur"] as const;
const REASONS: ReadonlySet<unknown> = new Set<ExclusionReason>([
  "no_snapshot",
  "pv_model_changed",
  "incomplete_snapshot",
  "no_quarters",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isFigure = (v: unknown) => v === null || Number.isFinite(v);

function isDay(v: unknown): boolean {
  return (
    isRecord(v) &&
    typeof v.date_local === "string" &&
    (v.excluded_reason === null || REASONS.has(v.excluded_reason)) &&
    DAY_FIGURES.every((key) => isFigure(v[key]))
  );
}

/** Checks what the page shows of `forecast-skill.json`; throws on anything it does not understand. */
export function parseForecastSkill(json: unknown): ForecastSkill {
  if (!isRecord(json) || json.schema_version !== 1) throw new Error("forecast-skill.json: unsupported schema");
  const { summary, days, min_days_count: minDays } = json;
  if (
    !Number.isInteger(minDays) ||
    !isRecord(summary) ||
    !SUMMARY_COUNTS.every((key) => Number.isInteger(summary[key])) ||
    !SUMMARY_FIGURES.every((key) => isFigure(summary[key])) ||
    !Array.isArray(days) ||
    !days.every(isDay)
  ) {
    throw new Error("forecast-skill.json: malformed");
  }
  return json as unknown as ForecastSkill;
}

export function comparedDays(skill: ForecastSkill): ComparedDay[] {
  return skill.days.filter(
    (d): d is ComparedDay =>
      d.excluded_reason === null && d.forecast_mwh !== null && d.observed_mwh !== null && d.error_mwh !== null,
  );
}

/** Days left out, by reason. */
export function exclusions(skill: ForecastSkill): ReadonlyMap<ExclusionReason, number> {
  const counts = new Map<ExclusionReason, number>();
  for (const { excluded_reason: reason } of skill.days) {
    if (reason !== null) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return counts;
}

/** `null` while the branch does not carry the file yet: the pipeline writes it since 2026-12-22. */
export async function loadForecastSkill(signal?: AbortSignal): Promise<ForecastSkill | null> {
  try {
    return parseForecastSkill(
      await fetchJson(`${LIVE_RUNS_BASE_URL}history/forecast-skill.json`, {
        cache: "no-cache",
        signal,
        timeoutMs: 6_000,
        retries: 1,
        label: "forecast-skill.json",
      }),
    );
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}
