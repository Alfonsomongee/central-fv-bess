/** The first screen of `/historico`: the year on the field, the same year as a tapestry and what it was worth. */
import { formatQuantity, type Unit } from "@vega/units";
import { lazy, Suspense, useState } from "react";
import type { FieldLayout } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { YearData } from "../data/year";
import type { YearRasterData } from "../data/yearRaster";
import { ErrorBoundary } from "../errors/ErrorBoundary";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { usePhone } from "../layout/usePhone";
import { useSceneQuality } from "../scene/capability";
import { longDate } from "./format";
import { Tapestry } from "./Tapestry";
import { readCell, type CellReading, type YearCell } from "./yearCells";
import { DESTINATION_COLOUR, type Destination } from "./yearPaint";

const YearStage = lazy(() => import("../stage/YearStage").then((m) => ({ default: m.YearStage })));

const DESTINATIONS: readonly Destination[] = ["grid", "store", "deliver", "lost", "rest"];
const READING_ID = "year-reading";

function Reading({ chosen, reading, onField }: { readonly chosen: boolean; readonly reading: CellReading | null; readonly onField: boolean }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  if (!chosen) return <>{onField ? t.yearTapestryHint : t.yearTapestryHintFlat}</>;
  if (!reading) return <>{t.yearReadMissing}</>;
  const what = { grid: t.yearReadGrid, store: t.yearReadStore, deliver: t.yearReadDeliver, lost: t.yearReadLost, rest: t.yearReadRest }[reading.destination];
  return (
    <>
      <span className="landscape__when">
        {longDate(reading.date, locale)}, {reading.time}
      </span>
      <span className="landscape__what">{what.replace("{mw}", q(reading.mw, "MW", 0))}</span>
      <span>
        {t.yearReadPrice} <span className="figure">{q(reading.price, "€/MWh", 1)}</span>
      </span>
      <span>
        {t.yearReadSoc} <span className="figure">{q(reading.soc, "%", 0)}</span>
      </span>
    </>
  );
}

/** The income of the year as one band: what the sun alone would have earned, and what the battery adds to it. */
function Income({ year }: { readonly year: YearData | null }) {
  const t = usePageMessages();
  const locale = useLocale();
  if (!year) return <div className="income" aria-hidden="true" />;
  const euros = (v: number) => formatQuantity(v, "€", { digits: 0, locale });
  const { revenue_eur: total, pv_only_revenue_eur: alone, bess_added_revenue_eur: added } = year.kpis;
  return (
    <dl className="income" style={{ "--alone": `${((alone / total) * 100).toFixed(2)}%` }}>
      <div className="income__alone">
        <dt>{t.yearBandPvOnly}</dt>
        <dd>{euros(alone)}</dd>
      </div>
      <div className="income__added">
        <dt>{t.yearBandAdded}</dt>
        <dd>{euros(added)}</dd>
      </div>
    </dl>
  );
}

export function YearLandscape({
  year,
  raster,
  layout,
  registry,
  rasterFailed,
  layoutFailed,
}: {
  /** Null while they load. */
  readonly year: YearData | null;
  readonly raster: YearRasterData | null;
  readonly layout: FieldLayout | null;
  readonly registry: Registry | null;
  /** The quarters could not be read: the money of the year is told without them. */
  readonly rasterFailed: boolean;
  /** The plan of the plant could not be read: the tapestry tells the year without the field. */
  readonly layoutFailed: boolean;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const [cell, setCell] = useState<YearCell | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const { quality, forceVideo } = useSceneQuality();
  const phone = usePhone();
  const ratedMw = registry && registryNumber(registry, "poi.access_capacity_mw");
  const legend: Readonly<Record<Destination, string>> = { grid: t.yearDestGrid, store: t.yearDestStore, deliver: t.yearDestDeliver, lost: t.yearDestLost, rest: t.yearDestRest };
  // A phone is as wide as the year has days: the tapestry says it all there, and the field would add megabytes.
  const withScene = !phone && quality !== "video" && !rasterFailed && !layoutFailed && !failed;
  const reading = cell && raster && ratedMw !== null ? readCell(raster, cell, ratedMw) : null;

  return (
    <section className={withScene ? "landscape" : "landscape landscape--flat"} aria-labelledby="year-title">
      <h1 id="year-title" className="landscape__title">
        {t.yearQuestion}
      </h1>
      {withScene && (
        <div className="scene landscape__scene" role="img" aria-label={t.yearFieldLabel} data-frame-ready={ready ? "true" : "false"}>
          {layout && raster && registry && (
            <ErrorBoundary
              scope="scene"
              resetKey={quality}
              onCatch={() => {
                setFailed(true);
              }}
              fallback={() => null}
            >
              <Suspense fallback={null}>
                <YearStage
                  raster={raster}
                  layout={layout}
                  registry={registry}
                  quality={quality}
                  cell={cell}
                  onCell={setCell}
                  onReady={() => {
                    setReady(true);
                  }}
                  onGiveUp={forceVideo}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          <p className="landscape__note">{t.yearFieldNote}</p>
        </div>
      )}
      {!phone && (failed || layoutFailed) && !rasterFailed && (
        <p className="landscape__failed" role="status" data-testid="scene-failed">
          {t.sceneFailed}
        </p>
      )}
      {rasterFailed ? (
        <p className="landscape__failed" role="status">
          {t.yearTapestryError}
        </p>
      ) : (
        <>
          <div className="landscape__strip">
            <p className="landscape__reading" id={READING_ID} role="status">
              {raster && <Reading chosen={cell !== null} reading={reading} onField={withScene} />}
            </p>
            <ul className="landscape__legend">
              {DESTINATIONS.map((d) => (
                <li key={d} data-on={reading?.destination === d || undefined} style={{ "--swatch": DESTINATION_COLOUR[d] }}>
                  {legend[d]}
                </li>
              ))}
            </ul>
          </div>
          {raster && ratedMw !== null ? (
            <Tapestry raster={raster} ratedMw={ratedMw} cell={cell} onCell={setCell} readingId={READING_ID} />
          ) : (
            <div className="tapestry" aria-hidden="true" />
          )}
        </>
      )}
      <Income year={year} />
      <p className="landscape__basis">
        {year && (
          <>
            {t.yearBandTotal
              .replace("{total}", formatQuantity(year.kpis.revenue_eur, "€", { digits: 0, locale }))
              .replace("{start}", longDate(year.periodStart, locale))
              .replace("{end}", longDate(year.periodEnd, locale))}
            . {t.yearHeroBasis}
          </>
        )}
      </p>
    </section>
  );
}
