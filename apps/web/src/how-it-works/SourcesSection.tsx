/** Regulation, licences of the data of others, and the repository. */
import { Link } from "wouter";
import { PLACE_SOURCES } from "../data/attribution";
import type { RunManifest } from "../data/runManifest";
import { REPO_URL } from "../equipment/sheet";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import type { RegistryRow } from "./howItWorks";

const TEXTURES_FILE = "apps/web/public/place/textures/SOURCE.md";

export function SourcesSection({ rows, runManifest }: { readonly rows: readonly RegistryRow[]; readonly runManifest: RunManifest }) {
  const t = usePageMessages();
  const locale = useLocale();
  const regulationRows = rows.filter((r) => r.key.startsWith("regulation."));
  const [texturesText, texturesEnd] = t.hiwPlaceTextures.split("{file}");
  const plantHref = locale === "en" ? "/en/planta" : "/planta";
  const controlHref = locale === "en" ? "/en/operacion" : "/operacion";
  const historyHref = locale === "en" ? "/en/historico" : "/historico";
  return (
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

      <h3 className="hiw-h3">{t.hiwPlaceHeading}</h3>
      <ul className="hiw-list">
        <li className="hiw-list__item">
          <a className="hiw-link" href={PLACE_SOURCES.terrain.url} rel="noreferrer" target="_blank">
            {PLACE_SOURCES.terrain.attribution}
          </a>
          . {t.hiwPlaceTerrain}
        </li>
        <li className="hiw-list__item">
          <a className="hiw-link" href={PLACE_SOURCES.stars.url} rel="noreferrer" target="_blank">
            {PLACE_SOURCES.stars.attribution}
          </a>
          . {t.hiwPlaceStars}
        </li>
        <li className="hiw-list__item">
          <a className="hiw-link" href={PLACE_SOURCES.textures.url} rel="noreferrer" target="_blank">
            {PLACE_SOURCES.textures.attribution}
          </a>
          . {texturesText}
          <a className="hiw-link hiw-mono" href={`${REPO_URL}/blob/main/${TEXTURES_FILE}`} target="_blank" rel="noreferrer">
            {TEXTURES_FILE}
          </a>
          {texturesEnd}
        </li>
      </ul>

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
          {", "}
          <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/VALIDATION.md`} target="_blank" rel="noreferrer">
            docs/VALIDATION.md
          </a>
          {", "}
          <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/DAY_SELECTION.md`} target="_blank" rel="noreferrer">
            docs/DAY_SELECTION.md
          </a>
          {", "}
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
          {t.navControlRoom}
        </Link>
      </nav>
    </section>
  );
}
