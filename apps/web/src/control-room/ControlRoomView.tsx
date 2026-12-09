/**
 * Control room screen `/sala-de-control` (PRODUCT §7, DESIGN §2.1 & §4).
 * Single-screen ISA-101 layout synchronized with the same run and timeline clock as `/planta`:
 * - Single-line diagram generated from `data/topology/plant.yaml`
 * - 4 synchronized uPlot day trends
 * - Chronological ISA-18.2 event list
 */
import { formatNumber, formatQuantity } from "@vega/units";
import { useEffect, useMemo, useRef } from "react";
import { registryNumber } from "../data/registry";
import { PUBLISHED_RUN_DATE, type RunData } from "../data/run";
import { useSceneData } from "../data/sceneData";
import { useRunStore, valueAt } from "../data/store";
import { useTopologyStore } from "../data/topology";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";
import { useStoryStore } from "../story/storyStore";
import { Timeline } from "../story/Timeline";
import { parseStoryQuery, queryTimeFromStep, stepFromQueryTime } from "../story/urlState";
import { TopBar } from "../TopBar";
import { deriveRunEvents } from "./events";
import { EventList } from "./EventList";
import { SingleLineDiagram } from "./SingleLineDiagram";
import { TrendCharts } from "./TrendCharts";

const URL_WRITE_DELAY_MS = 250;

function useControlRoomUrl(run: RunData | null): void {
  const applied = useRef(false);

  useEffect(() => {
    if (!run || applied.current) return;
    applied.current = true;
    const q = parseStoryQuery(window.location.search);
    if (q.t !== null) {
      const s = stepFromQueryTime(run, q.t);
      if (s >= 0) useStoryStore.getState().scrubTo(run, s);
    }
  }, [run]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      const t = queryTimeFromStep(run, useRunStore.getState().step);
      const url = `${window.location.pathname}?t=${t}`;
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

  const sceneStatus = useSceneData((s) => s.status);
  const registry = useSceneData((s) => s.registry);
  const loadScene = useSceneData((s) => s.load);

  const topoStatus = useTopologyStore((s) => s.status);
  const topology = useTopologyStore((s) => s.topology);
  const loadTopology = useTopologyStore((s) => s.load);

  const chapter = useStoryStore((s) => s.chapter);

  useEffect(() => {
    void loadRun(PUBLISHED_RUN_DATE);
    void loadScene();
    void loadTopology();
  }, [loadRun, loadScene, loadTopology]);

  useControlRoomUrl(run);

  const hashMismatch = Boolean(
    run &&
      ((registry && run.manifest.registry_hash !== registry.registryHash) ||
        (topology && (run.manifest.topology_hash !== topology.topologyHash || run.manifest.registry_hash !== topology.registryHash))),
  );
  const failed = runStatus === "error" || sceneStatus === "error" || topoStatus === "error" || hashMismatch;
  const ready = !hashMismatch && run && registry && topology;

  const events = useMemo(() => (ready ? deriveRunEvents(run, registry) : []), [ready, run, registry]);

  const handleSelectStep = (idx: number) => {
    if (!run) return;
    useStoryStore.getState().scrubTo(run, idx);
  };

  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 1) =>
    formatQuantity(v, unit, { digits, locale });

  const formatRunDate = (isoDate: string): string => {
    const parts = isoDate.split("-");
    if (locale === "es" && parts.length === 3) {
      return `${parts[2] ?? ""}/${parts[1] ?? ""}/${parts[0] ?? ""}`;
    }
    return isoDate;
  };

  return (
    <div className="cr-page" data-cr-status={ready ? "ready" : failed ? "error" : "loading"}>
      <TopBar />
      {failed && (
        <p className="run-error" role="alert">
          {t.runLoadError}
        </p>
      )}
      {ready && (
        <>
          <section className="cr-strip" aria-label={t.crSummaryLabel}>
            <dl className="cr-strip__kpis">
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.valuePoi}</dt>
                <dd className="cr-kpi__value">
                  {formatNumber(valueAt(run, "p_poi_mw", step), { digits: 1, locale })} /{" "}
                  {q(registryNumber(registry, "poi.access_capacity_mw"), "MW", 0)}
                </dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.crReactivePoi}</dt>
                <dd className="cr-kpi__value">{q(valueAt(run, "q_poi_mvar", step), "Mvar", 1)}</dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.crVoltagePoi}</dt>
                <dd className="cr-kpi__value">{q(valueAt(run, "v_poi_pu", step), "pu", 3)}</dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.valuePv}</dt>
                <dd className="cr-kpi__value">{q(valueAt(run, "p_pv_mw", step), "MW", 1)}</dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.valueBess}</dt>
                <dd className="cr-kpi__value">
                  {q(valueAt(run, "p_bess_mw", step), "MW", 1)} · {q(valueAt(run, "soc_pct", step), "%", 0)}
                </dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.crLossesAux}</dt>
                <dd className="cr-kpi__value">
                  {q(valueAt(run, "p_losses_mw", step) + valueAt(run, "p_aux_mw", step), "MW", 1)}
                </dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.valuePrice}</dt>
                <dd className="cr-kpi__value">{q(valueAt(run, "price_es_eur_per_mwh", step), "€/MWh", 2)}</dd>
              </div>
              <div className="cr-kpi">
                <dt className="cr-kpi__label">{t.valueTime}</dt>
                <dd className="cr-kpi__value">
                  {formatRunDate(run.manifest.date)} · {run.localTime[step]}
                </dd>
              </div>
            </dl>
            <span className="cr-strip__model">{t.crModelNote}</span>
          </section>

          <main className="cr-main">
            <div className="cr-col cr-col--left">
              <SingleLineDiagram topology={topology} registry={registry} run={run} step={step} />
              <EventList events={events} step={step} onSelectStep={handleSelectStep} />
            </div>
            <div className="cr-col cr-col--right">
              <TrendCharts run={run} registry={registry} step={step} onSelectStep={handleSelectStep} />
            </div>
          </main>

          <footer className="cr-footer">
            <Timeline run={run} step={step} chapter={chapter} showChapters={false} />
          </footer>
        </>
      )}
    </div>
  );
}
