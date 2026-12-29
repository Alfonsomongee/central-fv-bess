/** Bibliography with its coverage (ADR 0033). */
import { useState } from "react";
import { filterReferences, useSources } from "../data/sources";
import { RetryNote } from "../errors/RetryNote";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ReferenceText } from "../story/SourcePanel";

export function BibliographySection() {
  const t = usePageMessages();
  const locale = useLocale();
  const [bibQuery, setBibQuery] = useState("");
  const sourcesStatus = useSources((s) => s.status);
  const bibliography = useSources((s) => s.bibliography);
  const loadSources = useSources((s) => s.load);
  const filteredRefs = bibliography ? filterReferences(bibliography.references, bibQuery, locale) : [];
  return (
    <section className="hiw-section" aria-labelledby="hiw-bibliography">
      <h2 id="hiw-bibliography" className="hiw-h2">
        {t.hiwBibliographyHeading}
        {bibliography && ` (${String(bibliography.coverage.references)})`}
      </h2>
      <p className="hiw-p">{t.hiwBibliographyIntro}</p>
      {sourcesStatus === "loading" && (
        <p className="hiw-p" role="status">
          {t.sourcesLoading}
        </p>
      )}
      {sourcesStatus === "error" && <RetryNote message={t.bibliographyError} onRetry={() => void loadSources()} />}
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
  );
}
