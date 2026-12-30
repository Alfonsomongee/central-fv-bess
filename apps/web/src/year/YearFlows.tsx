/** The tapestry in figures: what went each way in each month, and every quarter of the year to take away. */
import { formatQuantity } from "@vega/units";
import { useMemo } from "react";
import { downloadTextFile } from "../data/ledger";
import type { YearRasterData } from "../data/yearRaster";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { monthLabel } from "./format";
import { monthFlows, rasterCsv, type MonthFlow } from "./yearCells";
import { DESTINATION_COLOUR, type Destination } from "./yearPaint";

export function YearFlows({ raster }: { readonly raster: YearRasterData }) {
  const t = usePageMessages();
  const locale = useLocale();
  const months = useMemo(() => monthFlows(raster), [raster]);
  const columns: readonly { readonly key: Exclude<keyof MonthFlow, "month">; readonly way: Destination; readonly label: string }[] = [
    { key: "gridMwh", way: "grid", label: t.yearDestGrid },
    { key: "storeMwh", way: "store", label: t.yearDestStore },
    { key: "deliverMwh", way: "deliver", label: t.yearDestDeliver },
    { key: "lostMwh", way: "lost", label: t.yearDestLost },
  ];
  return (
    <section className="hiw-section" aria-labelledby="year-flows">
      <div className="year-section-head">
        <h2 id="year-flows" className="hiw-h2">
          {t.yearFlowTable}
        </h2>
        <button
          type="button"
          className="year-btn"
          onClick={() => {
            downloadTextFile("vega-year-quarters.csv", rasterCsv(raster), "text/csv;charset=utf-8");
          }}
        >
          {t.yearFlowCsv}
        </button>
      </div>
      <ScrollBox className="hiw-table-wrap" label={t.yearFlowTable}>
        <table className="hiw-table">
          <thead>
            <tr>
              <th scope="col">{t.yearColMonth}</th>
              {columns.map((c) => (
                <th key={c.key} scope="col" className="num-col">
                  <span className="year-bars__key" style={{ "--swatch": DESTINATION_COLOUR[c.way] }}>
                    {c.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row" className="hiw-month">{monthLabel(m.month, locale)}</th>
                {columns.map((c) => (
                  <td key={c.key} className="hiw-mono num-col">
                    {formatQuantity(m[c.key], "MWh", { digits: 0, locale })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>
    </section>
  );
}
