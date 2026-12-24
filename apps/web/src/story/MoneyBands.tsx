import { formatResolved, chapterSpec, chapterStep, BALANCE_CHAPTER, resolveValue } from "./story";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useLocale, useMessages } from "../i18n";

/** Width of each band as a percentage of the largest one; every band starts at zero. */
export function bandWidths(values: readonly number[]): number[] {
  const max = Math.max(...values, 0);
  return values.map((v) => (max > 0 ? Math.max(0, (v / max) * 100) : 0));
}

/** The day's income with and without the battery, resolved from the run. */
export function dayIncome(run: RunData, registry: Registry) {
  const { revenue, cfRevenue } = chapterSpec(BALANCE_CHAPTER).values;
  if (!revenue || !cfRevenue) throw new RangeError("the balance has no income values");
  const step = chapterStep(run, BALANCE_CHAPTER);
  const values = [resolveValue(revenue, run, registry, step), resolveValue(cfRevenue, run, registry, step)] as const;
  const [, short = 0] = bandWidths(values.map((v) => v.value));
  return { withBattery: values[0], without: values[1], shortPct: short };
}

/**
 * The money of the day as one band painted on the wall: ochre for what the sun alone would have earned, indigo
 * for what the battery adds, with its figure on it. The two totals go under the band.
 */
export function MoneyBands({ run, registry, added, label }: { run: RunData; registry: Registry; /** What the battery adds, already written. */ added: string; label: string }) {
  const t = useMessages();
  const locale = useLocale();
  const income = dayIncome(run, registry);
  return (
    <dl className="bands" style={{ "--short": `${income.shortPct.toFixed(2)}%` }}>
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
