/**
 * Methodology, validation, sources, limits and searchable parameter registry
 * (`/como-esta-hecho` and `/en/como-esta-hecho`, PRODUCT §4, §8 & §12).
 *
 * Single reading column, semantic tables (DESIGN §8), zero hardcoded physical figures:
 * every value is read from `registry.json` or the published run manifest.
 */
import { formatNumber, formatQuantity, THIN_NBSP } from "@vega/units";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useBoeProjects } from "../data/boeProjects";
import { runCycles } from "../data/cycles";
import { loadEventManifest, PUBLISHED_EVENT_ID, useEventStore, type EventManifest } from "../data/event";
import { loadRunManifest, PUBLISHED_RUN_DATE } from "../data/run";
import type { RunManifest } from "../data/runManifest";
import { useSceneData } from "../data/sceneData";
import { filterReferences, useSources } from "../data/sources";
import { useRunStore } from "../data/store";
import {
  loadPvgisBenchmark,
  loadPvgisInterannual,
  type BenchmarkKey,
  type PvgisBenchmark,
  type PvgisInterannual,
} from "../data/validation";
import { REPO_URL } from "../equipment/sheet";
import { StatusNotice } from "../errors/StatusNotice";
import { ReferenceText } from "../story/SourcePanel";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";
import { TopBar } from "../TopBar";
import { BoeProjectsSection } from "./BoeProjectsSection";
import {
  ADRS,
  adrHref,
  buildRegistryRows,
  countRegistry,
  filterRegistryRows,
  PLANT_SUMMARY_KEYS,
  sanitizeRegistryQuery,
  type KindFilter,
  type ParameterKind,
} from "./howItWorks";

export function HowItWorksView() {
  const t = useMessages();
  const locale = useLocale();
  useDocumentLocale();

  const [runManifest, setRunManifest] = useState<RunManifest | null>(() => {
    const existing = useRunStore.getState().run;
    return existing?.manifest.date === PUBLISHED_RUN_DATE ? existing.manifest : null;
  });
  const [runStatus, setRunStatus] = useState<"idle" | "loading" | "ready" | "error">(() =>
    useRunStore.getState().run?.manifest.date === PUBLISHED_RUN_DATE ? "ready" : "idle",
  );

  const sceneStatus = useSceneData((s) => s.registryStatus);
  const registry = useSceneData((s) => s.registry);
  const loadRegistryOnly = useSceneData((s) => s.loadRegistryOnly);

  const [eventManifest, setEventManifest] = useState<EventManifest | null>(() => {
    const existing = useEventStore.getState().event;
    return existing?.manifest.event_id === PUBLISHED_EVENT_ID ? existing.manifest : null;
  });
  const [eventStatus, setEventStatus] = useState<"idle" | "loading" | "ready" | "error">(() =>
    useEventStore.getState().event?.manifest.event_id === PUBLISHED_EVENT_ID ? "ready" : "idle",
  );

  const fetchRunManifest = useCallback((signal?: AbortSignal) => {
    setRunStatus("loading");
    void loadRunManifest(PUBLISHED_RUN_DATE, undefined, signal).then(
      (mf) => {
        if (signal?.aborted) return;
        setRunManifest(mf);
        setRunStatus("ready");
      },
      () => {
        if (!signal?.aborted) setRunStatus("error");
      },
    );
  }, []);

  const fetchEventManifest = useCallback((signal?: AbortSignal) => {
    setEventStatus("loading");
    void loadEventManifest(PUBLISHED_EVENT_ID, signal).then(
      (mf) => {
        if (signal?.aborted) return;
        setEventManifest(mf);
        setEventStatus("ready");
      },
      () => {
        if (!signal?.aborted) setEventStatus("error");
      },
    );
  }, []);

  const [benchmark, setBenchmark] = useState<PvgisBenchmark | null>(null);
  const [interannual, setInterannual] = useState<PvgisInterannual | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  // `?q=` comes from the «Fuente» panel of a chapter: open the registry already filtered.
  const [query, setQuery] = useState(() =>
    sanitizeRegistryQuery(new URLSearchParams(window.location.search).get("q")),
  );

  useEffect(() => {
    if (typeof window === "undefined" || window.location.search === "") return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("q");
    const sanitized = sanitizeRegistryQuery(raw);
    const expectedSearch = sanitized !== "" ? `?q=${encodeURIComponent(sanitized)}` : "";
    if (window.location.search !== expectedSearch) {
      window.history.replaceState(null, "", `${window.location.pathname}${expectedSearch}${window.location.hash}`);
    }
  }, []);
  const [bibQuery, setBibQuery] = useState("");
  const sourcesStatus = useSources((s) => s.status);
  const bibliography = useSources((s) => s.bibliography);
  const loadSources = useSources((s) => s.load);
  const boeProjects = useBoeProjects((s) => s.data);
  const loadBoeProjects = useBoeProjects((s) => s.load);

  useEffect(() => {
    const ctrl = new AbortController();
    if (!runManifest) fetchRunManifest(ctrl.signal);
    void loadRegistryOnly();
    if (!eventManifest) fetchEventManifest(ctrl.signal);
    void loadSources();
    void loadBoeProjects();
    return () => {
      ctrl.abort();
    };
  }, [runManifest, eventManifest, fetchRunManifest, fetchEventManifest, loadRegistryOnly, loadSources, loadBoeProjects]);

  useEffect(() => {
    let alive = true;
    loadPvgisBenchmark()
      .then((b) => {
        if (alive) setBenchmark(b);
      })
      .catch(() => {
        // Optional section: the page stays complete without it.
      });
    loadPvgisInterannual()
      .then((d) => {
        if (alive) setInterannual(d);
      })
      .catch(() => {
        // Optional section as well.
      });
    return () => {
      alive = false;
    };
  }, []);

  const hashMismatch = Boolean(
    registry &&
      ((runManifest && runManifest.registry_hash !== registry.registryHash) ||
        (eventManifest && eventManifest.registry_hash !== registry.registryHash)),
  );
  const failed = runStatus === "error" || sceneStatus === "error" || eventStatus === "error" || hashMismatch;
  const ready = !hashMismatch && runManifest && registry;

  // Deep links from the chapters (`#hiw-day`, `#hiw-validation`): scroll once the content exists.
  useEffect(() => {
    if (!ready) return;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [ready]);

  // The bibliography loads after the page: scroll again to its anchors once it is in.
  useEffect(() => {
    if (!ready || !bibliography) return;
    const id = window.location.hash.slice(1);
    if (id.startsWith("ref-") || id === "hiw-bibliography") document.getElementById(id)?.scrollIntoView();
  }, [ready, bibliography]);

  const filteredRefs = useMemo(
    () => (bibliography ? filterReferences(bibliography.references, bibQuery, locale) : []),
    [bibliography, bibQuery, locale],
  );

  const words = useMemo(() => ({ yes: t.yes, no: t.no }), [t.yes, t.no]);
  const allRows = useMemo(
    () => (ready ? buildRegistryRows(registry, runManifest, locale, words, eventManifest ?? null) : []),
    [ready, registry, runManifest, eventManifest, locale, words],
  );
  const counts = useMemo(() => countRegistry(allRows), [allRows]);
  const rowByKey = useMemo(() => new Map(allRows.map((r) => [r.key, r])), [allRows]);

  const summaryRows = useMemo(
    () => PLANT_SUMMARY_KEYS.map((k) => rowByKey.get(k)).filter((r): r is NonNullable<typeof r> => r !== undefined),
    [rowByKey],
  );
  const illustrativeRows = useMemo(() => allRows.filter((r) => r.kind === "illustrative"), [allRows]);
  const regulationRows = useMemo(() => allRows.filter((r) => r.key.startsWith("regulation.")), [allRows]);
  const filteredRows = useMemo(() => filterRegistryRows(allRows, kindFilter, query), [allRows, kindFilter, query]);

  const benchmarkLabel: Record<BenchmarkKey, string> = {
    poa_irradiance: t.hiwPvgisRowPoa,
    yield_without_thermal: t.hiwPvgisRowNoThermal,
    yield_full: t.hiwPvgisRowFull,
  };
  const signedPct = (v: number): string => `${v > 0 ? "+" : ""}${formatQuantity(v, "%", { digits: 2, locale })}`;

  const kindLabel = (k: ParameterKind): string => {
    if (k === "normative") return t.hiwKindNormative;
    if (k === "market") return t.hiwKindMarket;
    if (k === "design") return t.hiwKindDesign;
    return t.hiwKindIllustrative;
  };

  const q = (v: number | undefined, unit: Parameters<typeof formatQuantity>[1], digits = 1): string =>
    v === undefined ? "—" : formatQuantity(v, unit, { digits, locale });

  const cycles = ready ? runCycles(runManifest.kpis, registry) : null;

  const plantHref = locale === "en" ? "/en/planta" : "/planta";
  const controlHref = locale === "en" ? "/en/operacion" : "/operacion";
  const historyHref = locale === "en" ? "/en/historico" : "/historico";

  return (
    <div className="hiw-page" data-hiw-status={ready ? "ready" : failed ? "error" : "loading"}>
      <TopBar />
      {failed && (
        <StatusNotice
          inline
          message={hashMismatch ? t.registryMismatchError : t.runLoadError}
          onRetry={() => {
            if (hashMismatch) window.location.reload();
            else {
              if (runStatus === "error") fetchRunManifest();
              if (sceneStatus === "error") void loadRegistryOnly();
              if (eventStatus === "error") fetchEventManifest();
            }
          }}
        />
      )}
      {!ready && !failed && (
        <main className="hiw-main" aria-label={t.hiwTitle}>
          <p className="view-loading" role="status">
            {t.viewLoadingHowItWorks}
          </p>
        </main>
      )}
      {ready && (
        <main className="hiw-main" aria-label={t.hiwTitle}>
          <header className="hiw-hero">
            <h1 className="hiw-title">{t.hiwTitle}</h1>
            <p className="hiw-lead">{t.hiwLead}</p>
            <div className="hiw-notice" role="note">
              <p className="hiw-notice__text">{t.hiwScopeNotFor}</p>
              <p className="hiw-notice__text">{t.hiwModelBoundary}</p>
            </div>
            <p className="hiw-doclinks">
              <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/MODEL_CARD.md`} target="_blank" rel="noreferrer">
                {t.hiwLinkModelCard}
              </a>
              <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/VALIDATION.md`} target="_blank" rel="noreferrer">
                {t.hiwLinkValidation}
              </a>
            </p>
            <nav className="hiw-toc" aria-label={t.hiwTocLabel}>
              <a className="hiw-toc__link" href="#hiw-design">
                {t.hiwTocDesign}
              </a>
              <a className="hiw-toc__link" href="#hiw-day">
                {t.hiwTocDay}
              </a>
              <a className="hiw-toc__link" href="#hiw-validation">
                {t.hiwTocValidation}
              </a>
              <a className="hiw-toc__link" href="#hiw-illustrative">
                {t.hiwTocIllustrative} ({counts.illustrative})
              </a>
              <a className="hiw-toc__link" href="#hiw-registry">
                {t.hiwTocRegistry} ({counts.total})
              </a>
              <a className="hiw-toc__link" href="#hiw-bibliography">
                {t.hiwBibliographyHeading}
              </a>
              <a className="hiw-toc__link" href="#hiw-sources">
                {t.hiwTocSources}
              </a>
            </nav>
            <dl className="hiw-meta">
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaRun}</dt>
                <dd className="hiw-mono">{runManifest.run_id}</dd>
              </div>
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaEngine}</dt>
                <dd className="hiw-mono">{runManifest.engine_version}</dd>
              </div>
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaRegistry}</dt>
                <dd className="hiw-mono">{runManifest.registry_hash.slice(0, 12)}</dd>
              </div>
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaTopology}</dt>
                <dd className="hiw-mono">{runManifest.topology_hash.slice(0, 12)}</dd>
              </div>
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaParams}</dt>
                <dd className="hiw-mono">
                  {counts.total} ({counts.verified} {t.hiwVerifiedShort}, {counts.illustrative} {t.hiwIllustrativeShort})
                </dd>
              </div>
              <div className="hiw-meta__item">
                <dt>{t.hiwMetaDynamics}</dt>
                <dd className="hiw-mono">
                  {eventManifest ? `ANDES ${eventManifest.andes_version} · ${eventManifest.gfm_model}` : "ANDES · RMS"}
                </dd>
              </div>
            </dl>
          </header>

          {/* 1. Plant design & ADRs */}
          <section className="hiw-section" aria-labelledby="hiw-design">
            <h2 id="hiw-design" className="hiw-h2">
              {t.hiwDesignHeading}
            </h2>
            <p className="hiw-p">{t.hiwDesignIntro}</p>
            <div className="hiw-table-wrap">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.hiwColKey}</th>
                    <th scope="col">{t.hiwColValue}</th>
                    <th scope="col">{t.hiwColKind}</th>
                    <th scope="col">{t.hiwColSource}</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((r) => (
                    <tr key={r.key}>
                      <td>
                        {r.label && <span className="hiw-param-label">{r.label}</span>}
                        <span className="hiw-mono hiw-param-key">{r.key}</span>
                      </td>
                      <td className="hiw-mono">{r.valueText}</td>
                      <td>{kindLabel(r.kind)}</td>
                      <td>
                        <a className="hiw-link" href={r.href} target="_blank" rel="noreferrer">
                          {r.decidedIn ?? t.sheetSource}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="hiw-h3">{t.hiwAdrHeading}</h3>
            <ul className="hiw-list">
              {ADRS.map((a) => (
                <li key={a.id} className="hiw-list__item">
                  <a className="hiw-link hiw-mono" href={a.href} target="_blank" rel="noreferrer">
                    {a.id}
                  </a>
                  <span> — {a.title[locale]}</span>
                </li>
              ))}
            </ul>

            {boeProjects && <BoeProjectsSection data={boeProjects} registry={registry} locale={locale} t={t} />}
          </section>

          {/* 2. Published day, results & declared biases */}
          <section className="hiw-section" aria-labelledby="hiw-day">
            <h2 id="hiw-day" className="hiw-h2">
              {t.hiwDayHeading} ({runManifest.date})
            </h2>
            <p className="hiw-p">{t.hiwDayIntro}</p>
            <div className="hiw-table-wrap">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.hiwColMetric}</th>
                    <th scope="col">{t.hiwColValue}</th>
                    <th scope="col">{t.hiwColNotes}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t.hiwKpiExport}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.poi_net_export_mwh, "MWh", 1)}</td>
                    <td>{t.hiwKpiExportNote}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwKpiBessShifted}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.bess_discharged_mwh, "MWh", 1)}</td>
                    <td>
                      {t.hiwKpiCycles}: {cycles === null ? "—" : formatNumber(cycles, { digits: 2, locale })}
                    </td>
                  </tr>
                  <tr>
                    <td>{t.hiwKpiSpread}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.bess_captured_spread_eur_per_mwh, "€/MWh", 2)}</td>
                    <td>
                      {q(runManifest.kpis.bess_avg_charge_price_eur_per_mwh, "€/MWh", 2)} →{" "}
                      {q(runManifest.kpis.bess_avg_discharge_price_eur_per_mwh, "€/MWh", 2)}
                    </td>
                  </tr>
                  <tr>
                    <td>{t.hiwKpiHybridRev}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.hybrid_revenue_eur, "€", 0)}</td>
                    <td>{t.hiwKpiUpperBoundNote}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwKpiPvOnlyRev}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.pv_only_revenue_eur, "€", 0)}</td>
                    <td>{t.hiwKpiCounterfactualNote}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwKpiAvoidedCurt}</td>
                    <td className="hiw-mono">{q(runManifest.kpis.curtailment_avoided_by_bess_mwh, "MWh", 1)}</td>
                    <td>{t.hiwKpiCounterfactualNote}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 className="hiw-h3">{t.hiwLimitsHeading}</h3>
            <ul className="hiw-list">
              <li className="hiw-list__item">{t.hiwLimitForesight}</li>
              <li className="hiw-list__item">{t.hiwLimitExtremeDay}</li>
              <li className="hiw-list__item">{t.hiwLimitDegradation}</li>
              <li className="hiw-list__item">{t.hiwLimitPvgisGap}</li>
              <li className="hiw-list__item">{t.hiwLimitNoEmt}</li>
              <li className="hiw-list__item">{t.hiwLimitClouds}</li>
            </ul>
          </section>

          {/* 3. Models & validation */}
          <section className="hiw-section" aria-labelledby="hiw-validation">
            <h2 id="hiw-validation" className="hiw-h2">
              {t.hiwValHeading}
            </h2>
            <p className="hiw-p">{t.hiwValIntro}</p>
            <div className="hiw-table-wrap">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.hiwColBlock}</th>
                    <th scope="col">{t.hiwColTool}</th>
                    <th scope="col">{t.hiwColStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t.valuePv}</td>
                    <td className="hiw-mono">pvlib (singleaxis, Perez, infinite_sheds, Martin-Ruiz, Faiman, PVWatts)</td>
                    <td>{t.hiwValPvStatus}</td>
                  </tr>
                  <tr>
                    <td>{t.valueBess}</td>
                    <td className="hiw-mono">vega.bess (SoC, AC-AC RTE, aux, RC thermal)</td>
                    <td>{t.hiwValBessStatus}</td>
                  </tr>
                  <tr>
                    <td>PPC + AC Grid</td>
                    <td className="hiw-mono">vega.ppc + pandapower (Newton-Raphson, Thevenin, Q/V droop, IEC 60909)</td>
                    <td>{t.hiwValGridStatus}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwBlockMarket}</td>
                    <td className="hiw-mono">HiGHS (scipy.optimize.milp)</td>
                    <td>{t.hiwValMarketStatus}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwBlockDynamics}</td>
                    <td className="hiw-mono">ANDES (WECC REGF2 / REGCP1 / GENROU — RMS)</td>
                    <td>{t.hiwValDynamicsStatus}</td>
                  </tr>
                  <tr>
                    <td>{t.hiwBlockAssets}</td>
                    <td className="hiw-mono">@gltf-transform + gltf-validator + vega.layout</td>
                    <td>{t.hiwValAssetsStatus}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="hiw-p">
              <Link className="hiw-link" href={`${plantHref}?anexo=red`}>
                {t.eventAnnexFromHow}
              </Link>
            </p>

            {runManifest.validation_checks && (
              <dl className="hiw-checks">
                <div className="hiw-meta__item">
                  <dt>{t.hiwCheckBalance}</dt>
                  <dd className="hiw-mono">
                    {`${runManifest.validation_checks.max_power_balance_error_pu
                      .toExponential(2)
                      .replace(".", locale === "es" ? "," : ".")
                      .replace("-", "−")}${THIN_NBSP}pu`}
                  </dd>
                </div>
                <div className="hiw-meta__item">
                  <dt>{t.hiwCheckMaxPoi}</dt>
                  <dd className="hiw-mono">{q(runManifest.validation_checks.max_p_poi_mw, "MW", 2)}</dd>
                </div>
                <div className="hiw-meta__item">
                  <dt>{t.hiwCheckSocRange}</dt>
                  <dd className="hiw-mono">
                    {q(runManifest.validation_checks.min_soc_pct, "%", 1)} –{" "}
                    {q(runManifest.validation_checks.max_soc_pct, "%", 1)}
                  </dd>
                </div>
                <div className="hiw-meta__item">
                  <dt>{t.hiwCheckConverged}</dt>
                  <dd className="hiw-mono">
                    {runManifest.validation_checks.all_power_flows_converged ? t.yes : t.no} ({runManifest.steps}/{runManifest.steps})
                  </dd>
                </div>
              </dl>
            )}

            {benchmark && benchmark.registryHash === registry.registryHash && (
              <>
                <h3 className="hiw-h3" id="hiw-pvgis">
                  {t.hiwPvgisHeading} · {benchmark.reference}
                </h3>
                <p className="hiw-p">{t.hiwPvgisIntro}</p>
                <div className="hiw-table-wrap">
                  <table className="hiw-table">
                    <thead>
                      <tr>
                        <th scope="col">{t.hiwPvgisColQuantity}</th>
                        <th scope="col">{t.hiwPvgisColEngine}</th>
                        <th scope="col">{benchmark.reference}</th>
                        <th scope="col">{t.hiwPvgisColDiff}</th>
                        <th scope="col">
                          {t.hiwPvgisColResult} (±{formatQuantity(benchmark.tolerancePct, "%", { digits: 0, locale })})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {benchmark.rows.map((row) => (
                        <tr key={row.key}>
                          <th scope="row">{benchmarkLabel[row.key]}</th>
                          <td className="hiw-mono">{q(row.engine, row.unit, 1)}</td>
                          <td className="hiw-mono">{q(row.pvgis, row.unit, 1)}</td>
                          <td className="hiw-mono">{signedPct(row.diffPct)}</td>
                          <td>{row.withinTolerance ? t.hiwPvgisPass : t.hiwPvgisFail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="hiw-attribution">{t.hiwPvgisAttribution}</p>
              </>
            )}

            {interannual && interannual.registryHash === registry.registryHash && (
              <>
                <h3 className="hiw-h3" id="hiw-pvgis-years">
                  {t.hiwYearsHeading}
                </h3>
                <p className="hiw-p">
                  {t.hiwYearsIntro
                    .replace("{first}", String(interannual.years[0]?.year ?? ""))
                    .replace("{last}", String(interannual.years[interannual.years.length - 1]?.year ?? ""))}
                </p>
                <dl className="hiw-meta">
                  <div className="hiw-meta__item">
                    <dt>{t.hiwYearsP50}</dt>
                    <dd className="hiw-mono">{q(interannual.yieldP50, "kWh/kWp", 0)}</dd>
                  </div>
                  <div className="hiw-meta__item">
                    <dt>{t.hiwYearsP90}</dt>
                    <dd className="hiw-mono">{q(interannual.yieldP90, "kWh/kWp", 0)}</dd>
                  </div>
                  <div className="hiw-meta__item">
                    <dt>{t.hiwYearsCv}</dt>
                    <dd className="hiw-mono">{q(interannual.yieldCvPct, "%", 1)}</dd>
                  </div>
                  <div className="hiw-meta__item">
                    <dt>{t.hiwYearsHorizon}</dt>
                    <dd className="hiw-mono">{q(interannual.horizonLossPct, "%", 2)}</dd>
                  </div>
                </dl>
                <p className="hiw-p">
                  {t.hiwYearsReference
                    .replace("{ghi}", q(interannual.referenceGhi, "kWh/m²", 0))
                    .replace("{below}", formatNumber(interannual.referenceYearsBelow, { digits: 0, locale }))
                    .replace("{count}", formatNumber(interannual.years.length, { digits: 0, locale }))
                    .replace("{min}", q(interannual.ghiMin, "kWh/m²", 0))
                    .replace("{max}", q(interannual.ghiMax, "kWh/m²", 0))}
                </p>
                <details className="year-more">
                  <summary>{t.hiwYearsTable}</summary>
                  <div className="hiw-table-wrap hiw-table-wrap--scroll">
                    <table className="hiw-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.hiwYearsColYear}</th>
                          <th scope="col" className="num-col">
                            {t.hiwYearsColGhi}
                          </th>
                          <th scope="col" className="num-col">
                            {t.hiwYearsColYield}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {interannual.years.map((y) => (
                          <tr key={y.year}>
                            <th scope="row">{y.year}</th>
                            <td className="hiw-mono num-col">{q(y.ghiKwhPerM2, "kWh/m²", 0)}</td>
                            <td className="hiw-mono num-col">{q(y.yieldKwhPerKwp, "kWh/kWp", 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
                <p className="hiw-attribution">{t.hiwPvgisAttribution}</p>
              </>
            )}
          </section>

          {/* 4. Illustrative parameters (full transparency) */}
          <section className="hiw-section" aria-labelledby="hiw-illustrative">
            <h2 id="hiw-illustrative" className="hiw-h2">
              {t.hiwIllustrativeHeading} ({counts.illustrative})
            </h2>
            <p className="hiw-p">{t.hiwIllustrativeIntro}</p>
            <div className="hiw-table-wrap hiw-table-wrap--scroll">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.hiwColKey}</th>
                    <th scope="col">{t.hiwColValue}</th>
                    <th scope="col">{t.hiwColScope}</th>
                    <th scope="col">{t.hiwColSource}</th>
                  </tr>
                </thead>
                <tbody>
                  {illustrativeRows.map((r) => (
                    <tr key={r.key}>
                      <td className="hiw-mono">{r.key}</td>
                      <td className="hiw-mono figure--illustrative">{r.valueText}</td>
                      <td>
                        {r.inPublishedRun && r.inEventRun
                          ? t.hiwScopeBothRuns
                          : r.inPublishedRun
                            ? t.hiwScopeInRun
                            : r.inEventRun || r.key.startsWith("dynamics.")
                              ? t.hiwScopeEvent
                              : t.hiwScopeSceneOnly}
                      </td>
                      <td>{r.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. Searchable full parameter registry (verify any figure in <= 2 clicks) */}
          <section className="hiw-section" aria-labelledby="hiw-registry">
            <h2 id="hiw-registry" className="hiw-h2">
              {t.hiwRegistryHeading} ({counts.total})
            </h2>
            <p className="hiw-p">{t.hiwRegistryIntro}</p>
            <div className="hiw-filter-bar">
              <div className="hiw-filter-pills" role="group" aria-label={t.hiwFilterByKind}>
                {(["all", "normative", "market", "design", "illustrative"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={kindFilter === k ? "hiw-pill hiw-pill--active" : "hiw-pill"}
                    aria-pressed={kindFilter === k}
                    onClick={() => {
                      setKindFilter(k);
                    }}
                  >
                    {k === "all" ? `${t.hiwKindAll} (${String(counts.total)})` : `${kindLabel(k)} (${String(counts[k])})`}
                  </button>
                ))}
              </div>
              <input
                type="search"
                className="hiw-search"
                value={query}
                onChange={(e) => {
                  setQuery(e.currentTarget.value);
                }}
                placeholder={t.hiwSearchPlaceholder}
                aria-label={t.hiwSearchPlaceholder}
              />
            </div>

            <div className="hiw-table-wrap hiw-table-wrap--scroll">
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.hiwColKey}</th>
                    <th scope="col">{t.hiwColValue}</th>
                    <th scope="col">{t.hiwColKind}</th>
                    <th scope="col">{t.hiwColVerified}</th>
                    <th scope="col">{t.hiwColSource}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => {
                    const adrUrl = adrHref(r.decidedIn);
                    return (
                      <tr key={r.key}>
                        <td className="hiw-mono">{r.key}</td>
                        <td className={r.kind === "illustrative" ? "hiw-mono figure--illustrative" : "hiw-mono"}>{r.valueText}</td>
                        <td>{kindLabel(r.kind)}</td>
                        <td className="hiw-mono">{r.verified ? t.yes : t.no}</td>
                        <td>
                          {r.source}{" "}
                          <a className="hiw-link" href={r.href} target="_blank" rel="noreferrer">
                            [{t.sheetSource}]
                          </a>
                          {(registry.parameters[r.key]?.cites ?? []).map((c) => (
                            <span key={c}>
                              {" "}
                              <a className="hiw-link hiw-mono" href={`#ref-${c}`}>
                                [{c}]
                              </a>
                            </span>
                          ))}
                          {adrUrl && r.decidedIn && (
                            <>
                              {" "}
                              <a className="hiw-link hiw-mono" href={adrUrl} target="_blank" rel="noreferrer">
                                [{r.decidedIn}]
                              </a>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 6. Bibliography with coverage (ADR 0033) */}
          <section className="hiw-section" aria-labelledby="hiw-bibliography">
            <h2 id="hiw-bibliography" className="hiw-h2">
              {t.hiwBibliographyHeading}
              {bibliography && ` (${String(bibliography.coverage.references)})`}
            </h2>
            <p className="hiw-p">{t.hiwBibliographyIntro}</p>
            {sourcesStatus === "error" && <p className="hiw-p">{t.sourcesError}</p>}
            {bibliography && (
              <>
                <p className="hiw-p" data-testid="hiw-coverage">
                  {t.hiwCoverage
                    .replace("{cited}", String(bibliography.coverage.sourced_cited))
                    .replace("{sourced}", String(bibliography.coverage.sourced))
                    .replace("{explained}", String(bibliography.coverage.illustrative_explained))
                    .replace("{illustrative}", String(bibliography.coverage.illustrative))
                    .replace("{verified}", String(bibliography.coverage.references_verified))
                    .replace("{references}", String(bibliography.coverage.references))}
                </p>
                <div className="hiw-filter-bar">
                  <input
                    type="search"
                    className="hiw-search"
                    value={bibQuery}
                    onChange={(e) => {
                      setBibQuery(e.currentTarget.value);
                    }}
                    placeholder={t.hiwBibliographySearch}
                    aria-label={t.hiwBibliographySearch}
                  />
                </div>
                <ol className="hiw-list hiw-bib">
                  {filteredRefs.map((ref) => (
                    <li key={ref.id} id={`ref-${ref.id}`} className="hiw-list__item">
                      <span className="hiw-mono">[{ref.id}]</span>{" "}
                      <ReferenceText reference={ref} locale={locale} />{" "}
                      <a className="hiw-link" href={ref.url} target="_blank" rel="noreferrer">
                        [{t.sheetSource}]
                      </a>
                      {ref.archive_url && (
                        <>
                          {" "}
                          <a className="hiw-link" href={ref.archive_url} target="_blank" rel="noreferrer">
                            [{t.hiwRefArchive}]
                          </a>
                        </>
                      )}
                      {ref.status === "missing" && <span> ({t.hiwRefMissing})</span>}
                      {ref.status === "secondary" && <span> ({t.hiwRefSecondary})</span>}
                      {ref.status === "ok" && !ref.verified && <span> ({t.hiwRefNotVerified})</span>}
                      {ref.cited_by.length > 0 && (
                        <span className="hiw-bib__cited">
                          {" "}
                          {t.hiwRefCitedBy}: <span className="hiw-mono">{ref.cited_by.join(", ")}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          {/* 7. Verified Spanish regulation, third-party data licenses, repo */}
          <section className="hiw-section" aria-labelledby="hiw-sources">
            <h2 id="hiw-sources" className="hiw-h2">
              {t.hiwSourcesHeading}
            </h2>
            <h3 className="hiw-h3">{t.hiwRegulationHeading}</h3>
            <ul className="hiw-list">
              {regulationRows.map((r) => (
                <li key={r.key} className="hiw-list__item">
                  <a className="hiw-link hiw-mono" href={r.href} target="_blank" rel="noreferrer">
                    {r.valueText}
                  </a>
                  <span> — {r.source}</span>
                </li>
              ))}
            </ul>

            {runManifest.sources && (
              <>
                <h3 className="hiw-h3">{t.hiwDataSourcesHeading}</h3>
                <ul className="hiw-list">
                  {Object.entries(runManifest.sources).map(([key, src]) => (
                    <li key={key} className="hiw-list__item">
                      <strong>{src.provider}</strong> — {src.license} (
                      <a className="hiw-link hiw-mono" href={`${REPO_URL}/blob/main/${src.file}`} target="_blank" rel="noreferrer">
                        {src.file}
                      </a>
                      )
                    </li>
                  ))}
                </ul>
                <p className="hiw-attribution">
                  {t.hiwC3sAttribution} {runManifest.date.slice(0, 4)}. {t.hiwC3sDisclaimer}
                </p>
              </>
            )}

            <h3 className="hiw-h3">{t.hiwRepoHeading}</h3>
            <p className="hiw-p">{t.hiwLicensesText}</p>
            <ul className="hiw-list">
              <li className="hiw-list__item">
                <a className="hiw-link" href={REPO_URL} target="_blank" rel="noreferrer">
                  {REPO_URL}
                </a>
              </li>
              <li className="hiw-list__item">
                <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/MODEL_CARD.md`} target="_blank" rel="noreferrer">
                  docs/MODEL_CARD.md
                </a>
                {" · "}
                <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/VALIDATION.md`} target="_blank" rel="noreferrer">
                  docs/VALIDATION.md
                </a>
                {" · "}
                <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/DAY_SELECTION.md`} target="_blank" rel="noreferrer">
                  docs/DAY_SELECTION.md
                </a>
                {" · "}
                <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/LICENSING.md`} target="_blank" rel="noreferrer">
                  docs/LICENSING.md
                </a>
              </li>
            </ul>

            <nav className="hiw-back-nav" aria-label={t.hiwBackNavLabel}>
              <Link className="hiw-back-link" href={plantHref}>
                ← {t.navScene}
              </Link>
              <Link className="hiw-back-link" href={historyHref}>
                {t.navHistory}
              </Link>
              <Link className="hiw-back-link" href={controlHref}>
                {t.navControlRoom} →
              </Link>
            </nav>
          </section>
        </main>
      )}
    </div>
  );
}
