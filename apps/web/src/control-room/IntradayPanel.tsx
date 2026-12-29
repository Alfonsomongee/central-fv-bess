/** The intraday auctions of the day: their price and how far it went from the day-ahead one (ADR 0047). */
import { color } from "@vega/ui-tokens";
import { formatQuantity } from "@vega/units";
import { useMemo } from "react";
import { LineChart, type ChartLine } from "../charts/LineChart";
import type { LineStyle } from "../charts/ChartFigure";
import type { IntradayAuction, PublishedAir } from "../data/dayAir";
import type { RunData } from "../data/run";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { HourTable } from "./HourTable";
import { PhoneFold } from "./PhoneFold";

const STYLES: readonly LineStyle[] = ["dotted", "dashed", "solid"];
const SYNC = "vega-intraday";
const HEIGHT = 190;

/** The quarter where an auction went furthest from the day-ahead price. */
export function widestGap(auctions: readonly IntradayAuction[]): { readonly auction: number; readonly step: number; readonly gap: number } | null {
  let widest: { auction: number; step: number; gap: number } | null = null;
  for (const { auction, minusDayAhead } of auctions) {
    minusDayAhead.forEach((gap, step) => {
      if (gap !== null && Math.abs(gap) > Math.abs(widest?.gap ?? 0)) widest = { auction, step, gap };
    });
  }
  return widest;
}

export function IntradayPanel({ run, intraday }: { readonly run: RunData; readonly intraday: NonNullable<PublishedAir["intraday"]> }) {
  const t = usePageMessages();
  const locale = useLocale();
  const { auctions } = intraday;
  const x = useMemo(
    () => ({
      values: Array.from({ length: run.steps }, (_, i) => (i * run.manifest.timestep_min) / 60),
      label: t.intradayHours,
      digits: 0,
      read: (hour: number) => run.localTime[Math.round((hour * 60) / run.manifest.timestep_min)] ?? "",
    }),
    [run, t],
  );
  const lines = useMemo(() => {
    const of = (field: "price" | "minusDayAhead"): ChartLine[] =>
      auctions.map((a, i) => ({
        label: t.intradayAuction.replace("{n}", String(a.auction)),
        values: a[field],
        stroke: color.textPrimary,
        line: STYLES[i % STYLES.length] ?? "solid",
      }));
    return { price: of("price"), gap: of("minusDayAhead") };
  }, [auctions, t]);
  const zero = useMemo(() => ({ label: t.intradayDayAhead, values: [0], stroke: color.textSecondary }), [t]);
  const widest = widestGap(auctions);
  return (
    <section className="hiw-section" aria-labelledby="intraday-title">
      <h2 id="intraday-title" className="hiw-h2">
        {t.intradayTitle}
      </h2>
      <p className="hiw-p">{t.intradayLead}</p>
      {widest && (
        <p className="hiw-p">
          {t.intradayWidest
            .replace("{gap}", formatQuantity(widest.gap, "€/MWh", { digits: 2, locale, signDisplay: "exceptZero" }))
            .replace("{time}", run.localTime[widest.step] ?? "")
            .replace("{n}", String(widest.auction))}
        </p>
      )}
      <PhoneFold summary={t.intradayMore}>
        <LineChart title={t.intradayGap} unit="€/MWh" digits={2} x={x} lines={lines.gap} levels={zero} height={HEIGHT} hint={t.chartHint} locale={locale} syncKey={SYNC} />
        <LineChart title={t.intradayPrice} unit="€/MWh" digits={2} x={x} lines={lines.price} height={HEIGHT} hint={t.chartHint} locale={locale} syncKey={SYNC} />
        <HourTable
          run={run}
          title={t.intradayTable}
          columns={auctions.flatMap((a) => {
            const label = t.intradayAuction.replace("{n}", String(a.auction));
            return [
              { label, unit: "€/MWh" as const, digits: 2, value: (step: number) => a.price[step] ?? null },
              { label: `${label}, ${t.intradayGapShort}`, unit: "€/MWh" as const, digits: 2, value: (step: number) => a.minusDayAhead[step] ?? null },
            ];
          })}
        />
      </PhoneFold>
      <p className="hiw-attribution">
        <a className="hiw-link" href={intraday.url} rel="noreferrer" target="_blank">
          {intraday.attribution}
        </a>
      </p>
    </section>
  );
}
