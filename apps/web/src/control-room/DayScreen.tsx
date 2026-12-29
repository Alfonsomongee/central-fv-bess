/**
 * The first screen of `/operacion`: the plant at the instant shown, its single-line diagram beside it, the
 * chart of the day and what the day was worth. One cursor and one selection move the four of them.
 */
import { formatQuantity } from "@vega/units";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import type { PublishedAir } from "../data/dayAir";
import { observedUntil, formatLocalTime } from "../data/live";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useSceneData } from "../data/sceneData";
import { useRunStore, valueAt } from "../data/store";
import type { PlantTopology } from "../data/topology";
import { equipmentRects } from "../equipment/sheet";
import { ErrorBoundary } from "../errors/ErrorBoundary";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { usePhone } from "../layout/usePhone";
import { equipmentCameraPose } from "../scene/cameras";
import { useSceneQuality } from "../scene/capability";
import { substationPlan } from "../scene/substationLayout";
import { NO_INSETS } from "../scene/viewOffset";
import { buildFilm } from "../stage/camera/film";
import { shotOf } from "../stage/camera/shots";
import { dayIncome } from "../story/MoneyBands";
import { plainReadings } from "../story/StoryValues";
import { formatResolved } from "../story/story";
import { prefersReducedMotion, useStoryStore } from "../story/storyStore";
import { Timeline } from "../story/Timeline";
import type { ShownDay } from "./shownDay";
import { SingleLineDiagram } from "./SingleLineDiagram";

const PlantStage = lazy(() => import("../stage/PlantStage").then((m) => ({ default: m.PlantStage })));

/** Share of the sun alone from which the band of the battery is too short to write on it. */
const TIGHT_SHARE = 0.7;
const nothing = (): void => undefined;
const never = (): boolean => false;

/** Whether the sun of the instant shown was seen from the satellite or is still a forecast. */
function useNature(run: RunData, day: ShownDay, step: number): string | null {
  const t = usePageMessages();
  if (day === "scheduled") return t.nowForecast;
  if (day !== "today") return null;
  const seen = observedUntil(run);
  const at = run.timeUtc[step];
  if (!seen || !at) return null;
  return at < seen ? t.nowObserved : t.nowForecast;
}

function Instant({ run, day, step, nowStep, onNow }: { readonly run: RunData; readonly day: ShownDay; readonly step: number; readonly nowStep: number | null; readonly onNow: () => void }) {
  const t = usePageMessages();
  const locale = useLocale();
  const nature = useNature(run, day, step);
  const readings = plainReadings(
    {
      pPvMw: valueAt(run, "p_pv_mw", step),
      pAvailableMw: valueAt(run, "p_pv_ac_available_mw", step),
      pBessMw: valueAt(run, "p_bess_mw", step),
      socPct: valueAt(run, "soc_pct", step),
      pPoiMw: valueAt(run, "p_poi_mw", step),
      priceEurPerMwh: valueAt(run, "price_es_eur_per_mwh", step),
      counterfactual: false,
    },
    t,
    locale,
  );
  return (
    <div className="now__strip">
      <p className="now__clock">
        <span className="now__time">{run.localTime[step]}</span>
        {nature !== null && <span className="now__nature">{nature}</span>}
        {nowStep !== null && (
          <button type="button" className="now__back" onClick={onNow}>
            {t.nowBack}
          </button>
        )}
      </p>
      <dl className="now__readings" aria-label={t.valuesLabel}>
        {readings.map((r) => (
          <div key={r.id} data-reading={r.id}>
            <dt>{r.label}</dt>
            <dd>
              {r.value}
              {(r.socPct !== undefined || r.context !== undefined) && (
                <span className="now__context">{r.socPct !== undefined ? formatQuantity(r.socPct, "%", { digits: 0, locale }) : r.context}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** What the day was worth with the sun alone and what the battery adds to it, or takes from it. */
function DayIncome({ run, day, registry }: { readonly run: RunData; readonly day: ShownDay; readonly registry: Registry }) {
  const t = usePageMessages();
  const locale = useLocale();
  const { withBattery, without } = dayIncome(run, registry);
  const added = { ...withBattery, value: withBattery.value - without.value };
  const gains = added.value > 0;
  const phone = usePhone();
  const observed = day === "today" ? observedUntil(run) : null;
  const forecastFrom = observed && formatLocalTime(observed, run.manifest.timezone_display, locale);
  const alone = gains ? (Math.max(0, without.value) / withBattery.value) * 100 : 100;
  return (
    <>
      {/* Beside a long band the short one has no room for its figure: both go to the wall under them. */}
      <dl className={phone || alone / 100 > TIGHT_SHARE ? "income income--tight" : "income"} style={{ "--alone": `${alone.toFixed(2)}%` }}>
        <div className="income__alone">
          <dt>{t.nowIncomeAlone}</dt>
          <dd>{formatResolved(without, locale)}</dd>
        </div>
        <div className={gains ? "income__added" : "income__added income__added--none"}>
          <dt>{gains ? t.nowIncomeAdded : t.nowIncomeTaken}</dt>
          <dd>{formatResolved(gains ? added : { ...added, value: -added.value }, locale)}</dd>
        </div>
      </dl>
      <p className="income__basis">
        {t.nowIncomeBasis} {forecastFrom !== null && t.nowIncomeForecast.replace("{time}", forecastFrom)}
        {day === "scheduled" && t.nowIncomeAllForecast}
      </p>
    </>
  );
}

export function DayScreen({
  run,
  day,
  air,
  registry,
  topology,
  nowStep,
  onNow,
  head,
}: {
  readonly run: RunData;
  readonly day: ShownDay;
  readonly air: PublishedAir | null;
  readonly registry: Registry;
  readonly topology: PlantTopology;
  /** Step of the clock on the wall, where the page could go back to it. */
  readonly nowStep: number | null;
  readonly onNow: () => void;
  /** The top of the page, with what the reader has to know about the scene, if anything. */
  readonly head: (sceneNote: string | null) => ReactNode;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const step = useRunStore((s) => s.step);
  const chapter = useStoryStore((s) => s.chapter);
  const layout = useSceneData((s) => s.layout);
  const sceneStatus = useSceneData((s) => s.status);
  const [failed, setFailed] = useState(false);
  const catalogue = useSceneData((s) => s.equipment);
  const [ready, setReady] = useState(false);
  const { quality, forceVideo } = useSceneQuality();
  /** Equipment that the camera has gone to, and the one under the pointer or the focus. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [visits, setVisits] = useState(0);

  const film = useMemo(
    () => (layout ? buildFilm(layout, substationPlan(layout, registry), registryNumber(registry, "pv.tracker_axis_height_m")) : null),
    [layout, registry],
  );
  const rectsOf = useCallback(
    (id: string | null) => (id !== null && layout && catalogue ? equipmentRects(id, catalogue, layout, registry) : []),
    [layout, catalogue, registry],
  );
  const selection = useMemo(() => rectsOf(pointed ?? chosen), [rectsOf, pointed, chosen]);
  const camera = useMemo(() => {
    if (!film) return null;
    const pose = equipmentCameraPose(rectsOf(chosen));
    const wide = prefersReducedMotion() && film.now.to ? { from: film.now.to } : film.now;
    return { shot: pose ? shotOf(pose) : wide, entry: `now-${String(visits)}`, fly: visits > 0, living: true, insets: NO_INSETS };
  }, [film, rectsOf, chosen, visits]);
  const go = useCallback((id: string | null) => {
    setChosen(id);
    setPointed(null);
    setVisits((n) => n + 1);
  }, []);
  // In the plant a tap finds a block; the diagram speaks of the circuit that the block hangs from.
  const pick = useCallback(
    (id: string | null) => {
      if (id !== null) go(id);
    },
    [go],
  );
  useEffect(() => {
    if (chosen === null) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") go(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [chosen, go]);

  const fail = useCallback(() => {
    setFailed(true);
  }, []);
  const equipment = chosen === null ? null : (catalogue?.byId.get(chosen) ?? null);
  const time = run.localTime[step] ?? "";
  const sheetPath = `${locale === "en" ? "/en" : ""}/planta?t=${encodeURIComponent(time)}&eq=${encodeURIComponent(chosen ?? "")}`;
  const broken = failed || (sceneStatus === "error" && !layout);
  const withScene = quality !== "video" && !broken;

  return (
    <section className={withScene ? "now" : "now now--flat"} aria-label={t.nowScreenLabel}>
      {head(quality === "video" && !broken ? t.sceneNotDrawn : null)}
      <div className="now__plant">
        {withScene && (
          <div className="scene now__scene" role="group" aria-label={t.sceneLabel} data-frame-ready={ready ? "true" : "false"} data-scene-quality={quality}>
            {layout && camera && (
              <ErrorBoundary scope="scene" resetKey={quality} onCatch={fail} fallback={() => null}>
                <Suspense fallback={null}>
                  <PlantStage
                    layout={layout}
                    registry={registry}
                    run={run}
                    air={air}
                    quality={quality}
                    camera={camera}
                    selection={selection}
                    isEventChapter={false}
                    cutawayBlockId={null}
                    withoutBattery={false}
                    fixed
                    onPick={pick}
                    onScroll={never}
                    keyboardLabel={null}
                    onFrameReady={() => {
                      setReady(true);
                    }}
                    onFurnished={nothing}
                    onGiveUp={forceVideo}
                  />
                </Suspense>
              </ErrorBoundary>
            )}
            {!ready && (
              <p className="scene__note" role="status" data-testid="scene-loading">
                {t.sceneLoading}
              </p>
            )}
          </div>
        )}
        {broken && (
          <p className="now__flat-note" role="status" data-testid="scene-failed">
            {t.sceneFailed}
          </p>
        )}
        {equipment && (
          <p className="now__equipment" role="status">
            <span>
              {equipment.name[locale]}, {equipment.id}
            </span>
            <a
              className="hiw-link"
              href={sheetPath}
              onClick={(e) => {
                e.preventDefault();
                navigate(sheetPath);
              }}
            >
              {t.nowSheet}
            </a>
            <button
              type="button"
              className="now__back"
              onClick={() => {
                go(null);
              }}
            >
              {t.nowWhole}
            </button>
          </p>
        )}
        <SingleLineDiagram
          topology={topology}
          registry={registry}
          run={run}
          step={step}
          chosen={equipment ? [equipment.id, equipment.parent ?? ""] : []}
          onChoose={(id) => {
            go(id === chosen ? null : id);
          }}
          onPoint={setPointed}
        />
      </div>
      <Instant run={run} day={day} step={step} nowStep={nowStep} onNow={onNow} />
      <div className="now__chart">
        <Timeline run={run} step={step} chapter={chapter} showChapters={false} />
      </div>
      <DayIncome run={run} day={day} registry={registry} />
    </section>
  );
}

/** Time in the plant and age of a publication: «a las 17:43, hace 26 min». */
export function publicationAge(isoUtc: string, now: Date, locale: "es" | "en"): string | null {
  const minutes = Math.max(0, Math.round((now.getTime() - Date.parse(isoUtc)) / 60_000));
  if (!Number.isFinite(minutes)) return null;
  const words = new Intl.RelativeTimeFormat(locale === "es" ? "es-ES" : "en-GB", { style: "short" });
  if (minutes < 60) return words.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 48 ? words.format(-hours, "hour") : words.format(-Math.round(hours / 24), "day");
}
