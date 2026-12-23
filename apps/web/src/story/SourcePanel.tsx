/**
 * «Fuente» panel of a chapter (ADR 0033, phase 2.4): the code, registry parameters and works
 * behind the chapter's figures. Opened from the link that already sits under each chapter, so it
 * adds no persistent control (PRODUCT §3). Figure → panel → primary source: two clicks.
 */
import { useEffect } from "react";
import { Link } from "wouter";
import type { Registry } from "../data/registry";
import { useSources, type BibReference, type Trace } from "../data/sources";
import { RetryNote } from "../errors/RetryNote";
import { useLocale, useMessages } from "../i18n";
import type { ChapterSpec, ValueSource } from "./story";

/** Trace ids (`kpi:`, `signal:`, `year:`, `event:`) and registry keys behind a value. */
export function sourceIds(src: ValueSource): { figures: string[]; keys: string[] } {
  switch (src.kind) {
    case "registry":
      return { figures: [], keys: [src.key] };
    case "kpi":
      return { figures: [`kpi:${src.key}`], keys: [] };
    case "kpiDiff":
      return { figures: [`kpi:${src.plus}`, `kpi:${src.minus}`], keys: [] };
    case "signal":
      return { figures: [`signal:${src.signal}`], keys: [] };
    case "yearKpi":
      return { figures: [`year:${src.key}`], keys: [] };
    case "eventKpi":
      return { figures: [`event:${src.key}`], keys: [] };
  }
}

export interface ChapterSources {
  readonly code: readonly { name: string; url: string }[];
  readonly parameters: readonly string[];
  readonly cites: readonly string[];
}

function pushUnique<T>(list: T[], seen: Set<string>, key: string, item: T): void {
  if (seen.has(key)) return;
  seen.add(key);
  list.push(item);
}

/** Union of what feeds a chapter's figures, in order of first appearance. */
export function chapterSources(spec: ChapterSpec, trace: Trace, registry: Registry): ChapterSources {
  const code: { name: string; url: string }[] = [];
  const parameters: string[] = [];
  const cites: string[] = [];
  const seenCode = new Set<string>();
  const seenParam = new Set<string>();
  const seenCite = new Set<string>();
  for (const value of Object.values(spec.values)) {
    const { figures, keys } = sourceIds(value.source);
    for (const id of figures) {
      const fig = trace.figures[id];
      if (!fig) continue;
      for (const c of fig.code) pushUnique(code, seenCode, c.url, { name: c.name, url: c.url });
      for (const p of fig.parameter_prefixes) pushUnique(parameters, seenParam, p, p);
      for (const c of fig.cites) pushUnique(cites, seenCite, c, c);
    }
    for (const key of keys) {
      pushUnique(parameters, seenParam, key, key);
      for (const c of registry.parameters[key]?.cites ?? []) pushUnique(cites, seenCite, c, c);
    }
  }
  return { code, parameters, cites };
}

export function ReferenceText({ reference, locale }: { reference: BibReference; locale: "es" | "en" }) {
  const [before, italic, after] = reference[locale];
  return (
    <>
      {before}
      {italic && <i>{italic}</i>}
      {after}
    </>
  );
}

export function SourcePanel({ spec, registry, id }: { spec: ChapterSpec; registry: Registry; id: string }) {
  const t = useMessages();
  const locale = useLocale();
  const status = useSources((s) => s.status);
  const bibliography = useSources((s) => s.bibliography);
  const trace = useSources((s) => s.trace);
  const load = useSources((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === "error") {
    return (
      <div id={id} className="sources">
        <RetryNote message={t.sourcesError} onRetry={() => void load()} />
      </div>
    );
  }
  if (!bibliography || !trace) return <p id={id} className="sources">{t.sourcesLoading}</p>;

  const prefix = locale === "en" ? "/en" : "";
  const src = chapterSources(spec, trace, registry);
  return (
    <div id={id} className="sources">
      {src.cites.length > 0 && (
        <>
          <h3 className="sources__h">{t.sourcesWorks}</h3>
          <ul className="sources__list">
            {src.cites.map((cid) => {
              const ref = bibliography.byId.get(cid);
              if (!ref) return null;
              return (
                <li key={cid}>
                  <a className="sources__link" href={ref.url} target="_blank" rel="noreferrer">
                    <ReferenceText reference={ref} locale={locale} />
                  </a>
                  {!ref.verified && <span className="sources__note"> ({t.hiwRefNotVerified})</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {src.code.length > 0 && (
        <>
          <h3 className="sources__h">{t.sourcesCode}</h3>
          <ul className="sources__list">
            {src.code.map((c) => (
              <li key={c.url}>
                <a className="sources__link hiw-mono" href={c.url} target="_blank" rel="noreferrer">
                  {c.name}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {src.parameters.length > 0 && (
        <>
          <h3 className="sources__h">{t.sourcesParameters}</h3>
          <p className="sources__params">
            {src.parameters.map((p, i) => (
              <span key={p}>
                {i > 0 && " · "}
                <Link className="sources__link hiw-mono" href={`${prefix}/como-esta-hecho?q=${encodeURIComponent(p)}#hiw-registry`}>
                  {p.endsWith(".") ? `${p}*` : p}
                </Link>
              </span>
            ))}
          </p>
        </>
      )}
      <p className="sources__note">{t.sourcesPinned.replace("{commit}", trace.commit.slice(0, 7))}</p>
    </div>
  );
}
