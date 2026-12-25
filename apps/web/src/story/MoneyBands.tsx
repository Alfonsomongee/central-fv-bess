import { formatResolved, chapterSpec, chapterStep, BALANCE_CHAPTER, CLOSE_CHAPTER, resolveValue, type ResolvedValue, type ValueSpec } from "./story";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { YearData } from "../data/year";
import { useLocale, useMessages } from "../i18n";

/** Width of each band as a percentage of the largest one; every band starts at zero. */
export function bandWidths(values: readonly number[]): number[] {
  const max = Math.max(...values, 0);
  return values.map((v) => (max > 0 ? Math.max(0, (v / max) * 100) : 0));
}

export interface Income {
  readonly withBattery: ResolvedValue;
  readonly without: ResolvedValue;
  /** How long the smaller one is beside the other. */
  readonly shortPct: number;
}

function income(chapter: number, names: readonly [string, string], run: RunData, registry: Registry, year: YearData | null): Income {
  const { values } = chapterSpec(chapter);
  const step = chapterStep(run, chapter);
  const read = (spec: ValueSpec | undefined) => {
    if (!spec) throw new RangeError(`chapter ${String(chapter)} has no income values`);
    return resolveValue(spec, run, registry, step, null, year);
  };
  const withBattery = read(values[names[0]]);
  const without = read(values[names[1]]);
  const [, shortPct = 0] = bandWidths([withBattery.value, without.value]);
  return { withBattery, without, shortPct };
}

/** The day's income with and without the battery, resolved from the run. */
export const dayIncome = (run: RunData, registry: Registry): Income => income(BALANCE_CHAPTER, ["revenue", "cfRevenue"], run, registry, null);

/** The same for the year of the closing. */
export const yearIncome = (run: RunData, registry: Registry, year: YearData): Income => income(CLOSE_CHAPTER, ["yearRevenue", "yearCfRevenue"], run, registry, year);

/**
 * The money of a day, or of a year, as one band painted on the wall: ochre for what the sun alone would have earned, indigo
 * for what the battery adds, with its figure on it. The two totals go under the band.
 */
export function MoneyBands({ income, added, label }: { income: Income; /** What the battery adds, already written. */ added: string; label: string }) {
  const t = useMessages();
  const locale = useLocale();
  return (
    <dl className="bands" style={{ "--short": `${income.shortPct.toFixed(2)}%`, "--rest": (1 - income.shortPct / 100).toFixed(4), "--chars": added.length }}>
      <div className="bands__added">
        <dt>{label}</dt>
        <dd>{added}</dd>
      </div>
      <div className="bands__total">
        <dt>{t.compareWithoutBess}</dt>
        <dd>{formatResolved(income.without, locale)}</dd>
      </div>
      <div className="bands__total">
        <dt>{t.compareWithBess}</dt>
        <dd>{formatResolved(income.withBattery, locale)}</dd>
      </div>
    </dl>
  );
}
