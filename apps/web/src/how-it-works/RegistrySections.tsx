/** Every parameter with its source: first the illustrative ones, then all of them with search and filter. */
import { useState } from "react";
import type { Registry } from "../data/registry";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import {
  adrHref,
  filterRegistryRows,
  sanitizeRegistryQuery,
  type KindFilter,
  type RegistryCounts,
  type RegistryRow,
} from "./howItWorks";
import { kindLabel } from "./kindLabel";

export function IllustrativeSection({ rows, counts }: { readonly rows: readonly RegistryRow[]; readonly counts: RegistryCounts }) {
  const t = usePageMessages();
  const illustrativeRows = rows.filter((r) => r.kind === "illustrative");
  return (
    <section className="hiw-section" aria-labelledby="hiw-illustrative">
      <h2 id="hiw-illustrative" className="hiw-h2">
        {t.hiwIllustrativeHeading} ({counts.illustrative})
      </h2>
      <p className="hiw-p">{t.hiwIllustrativeIntro}</p>
      <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.hiwIllustrativeHeading}>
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
                <th scope="row" className="hiw-mono">{r.key}</th>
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
      </ScrollBox>
    </section>
  );
}

/** Any figure of the site is verified here in two clicks or less. */
export function RegistrySection({
  rows,
  counts,
  registry,
}: {
  readonly rows: readonly RegistryRow[];
  readonly counts: RegistryCounts;
  readonly registry: Registry;
}) {
  const t = usePageMessages();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  // `?q=` comes from the «Fuente» panel of a chapter: open the registry already filtered.
  const [query, setQuery] = useState(() =>
    sanitizeRegistryQuery(new URLSearchParams(window.location.search).get("q")),
  );
  const filteredRows = filterRegistryRows(rows, kindFilter, query);
  return (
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
              {k === "all" ? `${t.hiwKindAll} (${String(counts.total)})` : `${kindLabel(k, t)} (${String(counts[k])})`}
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

      <ScrollBox className="hiw-table-wrap hiw-table-wrap--scroll" label={t.hiwRegistryHeading}>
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
                  <th scope="row" className="hiw-mono">{r.key}</th>
                  <td className={r.kind === "illustrative" ? "hiw-mono figure--illustrative" : "hiw-mono"}>{r.valueText}</td>
                  <td>{kindLabel(r.kind, t)}</td>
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
      </ScrollBox>
    </section>
  );
}
