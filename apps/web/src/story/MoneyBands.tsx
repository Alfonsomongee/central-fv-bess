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
 * The money of the day as two bands painted on the wall, to the same scale and from the same zero: indigo for
 * the plant with its battery, ochre for the sun alone. The lengths are the comparison.
 */
export function MoneyBands({ run, registry }: { run: RunData; registry: Registry }) {
  const t = useMessages();
  const locale = useLocale();
  const income = dayIncome(run, registry);
  return (
    <dl className="bands" style={{ "--short": `${income.shortPct.toFixed(2)}%` }}>
      <div className="bands__row bands__row--with">
        <dt className="bands__label">{t.compareWithBess}</dt>
        <dd className="bands__value">{formatResolved(income.withBattery, locale)}</dd>
      </div>
      <div className="bands__row bands__row--without">
        <dt className="bands__label">{t.compareWithoutBess}</dt>
        <dd className="bands__value">{formatResolved(income.without, locale)}</dd>
      </div>
    </dl>
  );
}
