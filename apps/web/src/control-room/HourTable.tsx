/** A chart of the day as a table: what each of its lines is worth at every hour on the hour. */
import { formatQuantity, type Unit } from "@vega/units";
import type { RunData } from "../data/run";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";

export interface HourColumn {
  readonly label: string;
  readonly unit: Unit;
  readonly digits: number;
  readonly value: (step: number) => number | null;
}

export function HourTable({ run, title, columns }: { readonly run: RunData; readonly title: string; readonly columns: readonly HourColumn[] }) {
  const t = usePageMessages();
  const locale = useLocale();
  // Steps, not times: the day the clocks go back has two rows for the same hour.
  const hours = run.localTime.flatMap((time, step) => (time.endsWith(":00") ? [step] : []));
  return (
    <details className="cr-more">
      <summary>{title}</summary>
      <ScrollBox className="cr-hours__scroll" label={title}>
        <table className="cr-table cr-table--tight" aria-label={title}>
          <thead>
            <tr>
              <th scope="col">{t.eventsColTime}</th>
              {columns.map(({ label }) => (
                <th key={label} scope="col" className="num-col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hours.map((step) => (
              <tr key={step}>
                <th scope="row" className="cr-table__mono">
                  {run.localTime[step]}
                </th>
                {columns.map(({ label, unit, digits, value }) => {
                  const v = value(step);
                  return (
                    <td key={label} className="cr-table__mono num-col">
                      {v === null ? "—" : formatQuantity(v, unit, { digits, locale })}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
    </details>
  );
}
