/**
 * Control room screen `/sala-de-control` (PRODUCT §7, DESIGN §2.1 & §4).
 * Single-screen ISA-101 layout synchronized with the same run and timeline clock as `/planta`:
 * - Single-line diagram generated from `data/topology/plant.yaml`
 * - 4 synchronized uPlot day trends
 * - Chronological ISA-18.2 event list
 */
import { formatNumber, formatQuantity } from "@vega/units";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  formatLocalTime,
  hasExplicitDayParam,
  loadLiveIndex,
  nowPosition,
  observedUntil,
  parseDaySource,
  pickPreferredRealDay,
  runLocation,
  usableRealDay,
  type DaySource,
  type LiveIndex,
  type RealDayKind,
} from "../data/live";
import { loadGridDemand, type GridDemand } from "../data/redata";
import { registryNumber } from "../data/registry";
import { PUBLISHED_RUN_DATE, type RunData } from "../data/run";
import { useSceneData } from "../data/sceneData";
import { useRunStore, valueAt } from "../data/store";
import { useTopologyStore } from "../data/topology";
import { StatusNotice } from "../errors/StatusNotice";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";
import { useStoryStore } from "../story/storyStore";
import { Timeline } from "../story/Timeline";
import { parseStoryQuery, queryTimeFromStep, stepFromQueryTime } from "../story/urlState";
import { TopBar } from "../TopBar";
import { daySummary } from "./daySummary";
import { deriveRunEvents } from "./events";
import { EmsPanel } from "./EmsPanel";
import { EventList } from "./EventList";
import { SingleLineDiagram } from "./SingleLineDiagram";
import { TrendCharts } from "./TrendCharts";

const URL_WRITE_DELAY_MS = 250;
/** Left to right: yesterday, today, tomorrow and the day the tour tells (T17). */
const TAB_ORDER: readonly DaySource[] = ["observed", "today", "scheduled", "extreme"];
/** REE publishes the real demand every 5 minutes; today's chart re-reads it this often. */
const GRID_REFRESH_MS = 5 * 60 * 1000;
const CONTROL_ROOM_PATHS = new Set(["/operacion", "/en/operacion", "/sala-de-control", "/en/sala-de-control"]);
/** Preserves a user-chosen day (including `"extreme"`, which stays out of `?day=`) across ES↔EN toggles. */
let persistedDay: DaySource | null = null;

type GridState = { readonly status: "off" | "loading" | "error"; readonly demand: null } | { readonly status: "ready"; readonly demand: GridDemand };

/**
 * Peninsular demand of a real day, read by the browser straight from REData (ADR 0016). The
 * extreme day keeps its four trends: it is a 2026 spring day and the chart would add nothing.
 */
function useGridDemand(run: RunData | null, day: DaySource): GridState {
  const [state, setState] = useState<GridState>({ status: "off", demand: null });
  useEffect(() => {
    if (!run || day === "extreme") {
      setState({ status: "off", demand: null });
      return;
    }
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setInterval> | null = null;
    const read = (first: boolean) => {
      if (first) setState({ status: "loading", demand: null });
      loadGridDemand(run, ctrl.signal).then(
        (demand) => {
          setState({ status: "ready", demand });
        },
        () => {
          // A failed refresh keeps the last good series on screen.
          if (!ctrl.signal.aborted && first) setState({ status: "error", demand: null });
        },
      );
    };
    read(true);
    if (day === "today") timer = setInterval(() => {
      read(false);
    }, GRID_REFRESH_MS);
    return () => {
      ctrl.abort();
      if (timer !== null) clearInterval(timer);
    };
  }, [run, day]);
  return state;
}

function useControlRoomUrl(run: RunData | null, day: DaySource): void {
  const applied = useRef(false);
  const dayRef = useRef(day);
  dayRef.current = day;

  useEffect(() => {
    if (!run || applied.current) return;
    applied.current = true;
    const q = parseStoryQuery(window.location.search);
    if (q.t !== null) {
      const s = stepFromQueryTime(run, q.t);
      if (s >= 0) useStoryStore.getState().scrubTo(run, s);
      return;
    }
    // Today without a shared time opens at the current quarter (ADR 0015).
    if (dayRef.current === "today") {
      const now = nowPosition(run, new Date());
      if (now !== null) useStoryStore.getState().scrubTo(run, Math.floor(now));
    }
  }, [run]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      const t = queryTimeFromStep(run, useRunStore.getState().step);
      const dayPart = dayRef.current === "extreme" ? "" : `&day=${dayRef.current}`;
      const url = `${window.location.pathname}?t=${t}${dayPart}`;
      if (url !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, "", url);
      }
    };
    const schedule = () => {
      if (!applied.current) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(write, URL_WRITE_DELAY_MS);
    };
    const unsub = useRunStore.subscribe(schedule);
    // A new run (another day) changes the link even if the step stays the same.
    schedule();
    return () => {
      unsub();
      if (timer !== null) clearTimeout(timer);
    };
  }, [run]);
}

export function ControlRoomView() {
  const t = useMessages();
  const locale = useLocale();
  useDocumentLocale();

  const runStatus = useRunStore((s) => s.status);
  const run = useRunStore((s) => s.run);
  const step = useRunStore((s) => s.step);
  const loadRun = useRunStore((s) => s.load);

  const sceneStatus = useSceneData((s) => s.registryStatus);
  const registry = useSceneData((s) => s.registry);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);

  const topoStatus = useTopologyStore((s) => s.status);
  const topology = useTopologyStore((s) => s.topology);
  const loadTopology = useTopologyStore((s) => s.load);

  const chapter = useStoryStore((s) => s.chapter);

  // Day shown (ADR 0014, 0026): if URL specifies `?day=`, honor it; otherwise wait for live index +
  // hashes before triggering `loadRun`, then prefer real days (`today` -> `observed` -> `scheduled`)
  // and notify explicitly if live-runs cannot be reached.
  const [userDay, setUserDay] = useState<DaySource | null>(() => {
    if (typeof window !== "undefined" && hasExplicitDayParam(window.location.search)) {
      const explicit = parseDaySource(window.location.search);
      persistedDay = explicit;
      return explicit;
    }
    return persistedDay;
  });
  const selectDay = (source: DaySource) => {
    persistedDay = source;
    setUserDay(source);
  };
  useEffect(
    () => () => {
      if (typeof window !== "undefined" && !CONTROL_ROOM_PATHS.has(window.location.pathname)) {
        persistedDay = null;
      }
    },
    [],
  );
  const [liveIndex, setLiveIndex] = useState<LiveIndex | null>(null);
  const [liveState, setLiveState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    void loadRegistryOnly();
    void loadTopology();
    const ctrl = new AbortController();
    loadLiveIndex(undefined, ctrl.signal).then(
      (idx) => {
        if (ctrl.signal.aborted) return;
        setLiveIndex(idx);
        setLiveState("ready");
      },
      () => {
        if (!ctrl.signal.aborted) setLiveState("error");
      },
    );
    return () => {
      ctrl.abort();
    };
  }, [loadRegistryOnly, loadTopology]);

  const registryHash = registry?.registryHash ?? null;
  const topologyHash = topology?.topologyHash ?? null;
  const usable = (kind: RealDayKind) => usableRealDay(liveIndex, kind, registryHash, topologyHash);
  const liveReadyWithHashes = liveState === "ready" && registryHash !== null && topologyHash !== null;
  const decided =
    userDay !== null
      ? userDay === "extreme" || liveState === "error" || liveReadyWithHashes
      : liveState === "error" || liveReadyWithHashes;
  const requestedDay: DaySource =
    userDay !== null
      ? userDay
      : liveReadyWithHashes
        ? (pickPreferredRealDay(liveIndex, registryHash, topologyHash) ?? "extreme")
        : "extreme";
  const entry = requestedDay === "extreme" ? null : usable(requestedDay);
  const shownDay: DaySource = requestedDay !== "extreme" && entry !== null ? requestedDay : "extreme";
  const location = runLocation(shownDay, entry);

  useEffect(() => {
    if (!decided) return;
    void loadRun(location.id, location.baseUrl);
  }, [decided, location.id, location.baseUrl, loadRun]);

  useControlRoomUrl(run, shownDay);
  const grid = useGridDemand(runStatus === "ready" ? run : null, shownDay);

  const hashMismatch = Boolean(
    run &&
      ((registry && run.manifest.registry_hash !== registry.registryHash) ||
        (topology && (run.manifest.topology_hash !== topology.topologyHash || run.manifest.registry_hash !== topology.registryHash))),
  );
  const failed = runStatus === "error" || sceneStatus === "error" || topoStatus === "error" || hashMismatch;
  const ready = !hashMismatch && run && registry && topology;

  const events = useMemo(() => (ready ? deriveRunEvents(run, registry) : []), [ready, run, registry]);
  const summary = useMemo(() => (run ? daySummary(run) : null), [run]);

  const handleSelectStep = (idx: number) => {
    if (!run) return;
    useStoryStore.getState().scrubTo(run, idx);
  };

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });

  const dayShortName = (source: DaySource): string => {
    if (source === "extreme") return t.crDayTabExtreme;
    if (source === "observed") return t.crDayTabObserved;
    if (source === "today") return t.crDayTabToday;
    return t.crDayTabScheduled;
  };
  const dayDateBadge = (source: DaySource): string => {
    if (source === "extreme") return formatRunDate(PUBLISHED_RUN_DATE);
    const e = usable(source);
    return e ? formatRunDate(e.date) : t.crDayTabNa;
  };
  const dayNote =
    shownDay === "observed"
      ? t.crDayNoteObserved
      : shownDay === "today"
        ? t.crDayNoteToday
        : shownDay === "scheduled"
          ? t.crDayNoteScheduled
          : t.crDayNoteExtreme;
  const liveErrorFallback = liveState === "error" && shownDay === "extreme" && userDay !== "extreme";
  const fellBack = (requestedDay !== "extreme" && decided && shownDay === "extreme") || liveErrorFallback;
  const isStaleToday = Boolean(ready && shownDay === "today" && nowPosition(run, new Date()) === null);
  const publishedHm =
    ready && liveIndex ? formatLocalTime(liveIndex.generatedUtc, run.manifest.timezone_display, locale) : null;
  const observedDate = ready ? observedUntil(run) : null;
  const observedHm =
    ready && observedDate ? formatLocalTime(observedDate, run.manifest.timezone_display, locale) : null;
  const liveTimeSuffix =
    shownDay === "today" && observedHm && publishedHm
      ? t.crLiveObservedAndPublished.replace("{observed}", observedHm).replace("{published}", publishedHm)
      : shownDay !== "extreme" && publishedHm
        ? t.crLivePublishedAt.replace("{published}", publishedHm)
        : null;

  function formatRunDate(isoDate: string): string {
    const parts = isoDate.split("-");
    if (locale === "es" && parts.length === 3) {
      return `${parts[2] ?? ""}/${parts[1] ?? ""}/${parts[0] ?? ""}`;
    }
    return isoDate;
  }

  const pPoi = ready ? valueAt(run, "p_poi_mw", step) : 0;
  const qPoi = ready ? valueAt(run, "q_poi_mvar", step) : 0;
  const vPoi = ready ? valueAt(run, "v_poi_pu", step) : 0;
  const pPv = ready ? valueAt(run, "p_pv_mw", step) : 0;
  const pPvAvail = ready ? valueAt(run, "p_pv_ac_available_mw", step) : 0;
  const pBess = ready ? valueAt(run, "p_bess_mw", step) : 0;
  const soc = ready ? valueAt(run, "soc_pct", step) : 0;
  const pLossAux = ready ? valueAt(run, "p_losses_mw", step) + valueAt(run, "p_aux_mw", step) : 0;
  const price = ready ? valueAt(run, "price_es_eur_per_mwh", step) : 0;
  const accessMw = registry ? registryNumber(registry, "poi.access_capacity_mw") : 0;
  const curtailedMw = Math.max(0, pPvAvail - pPv);

  const statusTone = pBess < -0.5 ? "charging" : pBess > 0.5 ? "discharging" : pPv > 0.5 ? "exporting" : "idle";
  const statusText =
    statusTone === "charging"
      ? t.crStatusCharging
      : statusTone === "discharging"
        ? t.crStatusDischarging
        : statusTone === "exporting"
          ? t.crStatusExporting
          : t.crStatusIdle;
  const bessStateWord =
    pBess < -0.5 ? t.valueBessCharging : pBess > 0.5 ? t.valueBessDischarging : t.valueBessIdle;

  return (
    <div className="cr-page" data-cr-status={ready ? "ready" : failed ? "error" : "loading"}>
      <TopBar />
      {failed && (
        <StatusNotice
          inline
          message={hashMismatch ? t.registryMismatchError : t.runLoadError}
          onRetry={() => {
            window.location.reload();
          }}
        />
      )}
      {!ready && !failed && (
        <main className="cr-main" aria-label={t.crHeading}>
          <p className="view-loading" role="status">
            {t.viewLoadingControlRoom}
          </p>
        </main>
      )}
      {ready && summary && (
        <>
          <div className="cr-strip">
            <div className="cr-strip__top">
              <div className="cr-strip__intro">
                <h1 className="cr-strip__title">{t.crHeading}</h1>
                <p className="cr-strip__subtitle">
                  {t.crSubtitle.replace("{minutes}", String(run.manifest.timestep_min))}
                </p>
              </div>
              <div className="cr-day-tabs" role="group" aria-label={t.crDay}>
                {TAB_ORDER.map((source) => {
                  const unavailable = source !== "extreme" && usable(source) === null;
                  const active = shownDay === source;
                  return (
                    <button
                      key={source}
                      type="button"
                      className="cr-day-tab"
                      data-day={source}
                      aria-pressed={active}
                      disabled={unavailable}
                      onClick={() => {
                        selectDay(source);
                      }}
                    >
                      <span className="cr-day-tab__name">{dayShortName(source)}</span>
                      <span className="cr-day-tab__date">{dayDateBadge(source)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="cr-strip__status">
                <span className="cr-status-badge" data-tone={statusTone}>
                  {statusText}
                </span>
              </div>
            </div>

          </div>

          <main className="cr-main" aria-label={t.crHeading}>
            {(liveErrorFallback || isStaleToday) && (
              <p className="cr-degraded-note" role="status" data-testid="cr-live-degraded">
                {liveErrorFallback ? t.crDayLiveError : t.crTodayStaleNote.replace("{date}", formatRunDate(run.manifest.date))}
              </p>
            )}
            {run.manifest.ems && (
              <section className="cr-band cr-band--single cr-band--ems">
                <EmsPanel ems={run.manifest.ems} />
              </section>
            )}
            <section className="cr-today" aria-labelledby="cr-today-title">
                <h2 id="cr-today-title" className="cr-today__title">
                  {shownDay === "today" ? t.crTodayTitle : t.crDayTitle}
                </h2>
                <dl className="cr-today__values">
                  <div>
                    <dt>{t.crTodayPv}</dt>
                    <dd>{q(summary.pvMwh, "MWh", 1)}</dd>
                  </div>
                  <div>
                    <dt>{t.crTodayBess}</dt>
                    <dd>{q(summary.bessDischargedMwh, "MWh", 1)}</dd>
                  </div>
                  <div>
                    <dt>{t.crTodayPrice}</dt>
                    <dd>
                      {formatNumber(summary.priceMin, { digits: 2, locale })} / {q(summary.priceMax, "€/MWh", 2)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t.crTodayNonPositive}</dt>
                    <dd>{q(summary.nonPositivePriceHours, "h", 2)}</dd>
                  </div>
                </dl>
              </section>
            <section className="cr-band cr-band--curves">
              <TrendCharts
                run={run}
                registry={registry}
                step={step}
                grid={grid.demand}
                gridState={grid.status}
                onSelectStep={handleSelectStep}
              >
                <div className="cr-curves__timeline">
                  <Timeline run={run} step={step} chapter={chapter} showChapters={false} />
                </div>
              </TrendCharts>
            </section>
            <section className="cr-band cr-band--instant">
              <SingleLineDiagram topology={topology} registry={registry} run={run} step={step} />
              <section aria-label={t.crSummaryLabel}>
                <dl className="cr-strip__kpis">
                  <div className="cr-kpi-card">
                    <dt className="cr-kpi-card__label">{t.crCardPoi}</dt>
                    <dd className="cr-kpi-card__value">
                      {formatNumber(pPoi, { digits: 1, locale })} / {q(accessMw, "MW", 0)}
                    </dd>
                    <dd className="cr-kpi-card__sub">
                      {t.crVoltagePoi} {q(vPoi, "pu", 3)} · {t.crReactivePoi} {q(qPoi, "Mvar", 1)}
                    </dd>
                  </div>
                  <div className="cr-kpi-card">
                    <dt className="cr-kpi-card__label">{t.crCardPv}</dt>
                    <dd className="cr-kpi-card__value">{q(pPv, "MW", 1)}</dd>
                    <dd className="cr-kpi-card__sub">
                      {curtailedMw > 0.1
                        ? t.valuePvUnused.replace("{mw}", q(curtailedMw, "MW", 1))
                        : `${t.crCardAvailSub} ${q(pPvAvail, "MW", 1)}`}
                    </dd>
                  </div>
                  <div className="cr-kpi-card">
                    <dt className="cr-kpi-card__label">{t.crCardBess}</dt>
                    <dd className="cr-kpi-card__value">{q(pBess, "MW", 1)}</dd>
                    <dd className="cr-kpi-card__sub">
                      {q(soc, "%", 0)} · {bessStateWord}
                    </dd>
                  </div>
                  <div className="cr-kpi-card">
                    <dt className="cr-kpi-card__label">{t.crCardPrice}</dt>
                    <dd className="cr-kpi-card__value">{q(price, "€/MWh", 2)}</dd>
                    <dd className="cr-kpi-card__sub">
                      {t.crLossesAux} {q(pLossAux, "MW", 1)}
                    </dd>
                  </div>
                  <div className="cr-kpi-card">
                    <dt className="cr-kpi-card__label">{t.crCardTime}</dt>
                    <dd className="cr-kpi-card__value">{run.localTime[step]}</dd>
                    <dd className="cr-kpi-card__sub">{formatRunDate(run.manifest.date)}</dd>
                  </div>
                </dl>
              </section>
            </section>
            <section className="cr-band cr-band--single">
              <EventList events={events} step={step} onSelectStep={handleSelectStep} />
            </section>
            <p className="cr-annex-link">
              <Link className="hiw-link" href={`${locale === "en" ? "/en" : ""}/planta?anexo=red`}>
                {t.eventAnnexFromToday}
              </Link>
            </p>
          </main>

          <footer className="cr-footer">
            <p className="cr-footer__text" data-testid="cr-day-note">
              {liveErrorFallback
                ? t.crDayLiveError
                : fellBack
                  ? t.crDayFallback
                  : `${dayNote}${liveTimeSuffix ? ` · ${liveTimeSuffix}` : ""}${
                      isStaleToday ? ` · ${t.crTodayStaleNote.replace("{date}", formatRunDate(run.manifest.date))}` : ""
                    }`}{" "}
              · {t.crModelNote}
            </p>
          </footer>
        </>
      )}
    </div>
  );
}
