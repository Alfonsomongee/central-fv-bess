import { formatQuantity } from "@vega/units";
import { useLocale } from "../i18n";
import type { ResolvedValue } from "./story";

export interface BalanceRow {
  readonly label: string;
  readonly value: ResolvedValue;
}

/** Width of each bar as a percentage of the largest one; every bar starts at zero. */
export function barWidths(values: readonly number[]): number[] {
  const max = Math.max(...values, 0);
  return values.map((v) => (max > 0 ? Math.max(0, (v / max) * 100) : 0));
}

/**
 * The day's balance as two horizontal bars: income with the battery and without it
 * (counterfactual). The bars start at zero, so their lengths compare honestly.
 */
export function BalanceBars({ rows, ariaLabel }: { rows: readonly BalanceRow[]; ariaLabel: string }) {
  const locale = useLocale();
  const widths = barWidths(rows.map((r) => r.value.value));
  return (
    <div className="balance" role="img" aria-label={ariaLabel}>
      {rows.map((row, i) => (
        <div className="balance__row" key={row.label}>
          <span className="balance__label">{row.label}</span>
          <span className="balance__track" aria-hidden="true">
            <span className="balance__bar" data-with={i === 0 ? "true" : "false"} style={{ width: `${(widths[i] ?? 0).toFixed(1)}%` }} />
          </span>
          <span className="balance__value">
            {formatQuantity(row.value.value, row.value.unit, { digits: row.value.digits, locale })}
          </span>
        </div>
      ))}
    </div>
  );
}
