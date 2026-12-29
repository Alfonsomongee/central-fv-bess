/** What the page is and is not, its contents and the provenance of what it shows. */
import type { EventManifest } from "../data/event";
import type { RunManifest } from "../data/runManifest";
import { REPO_URL } from "../equipment/sheet";
import { usePageMessages } from "../i18n/pages";
import { AuthorSection } from "./AuthorSection";
import type { RegistryCounts } from "./howItWorks";

export function HeroHeader({
  runManifest,
  eventManifest,
  counts,
}: {
  readonly runManifest: RunManifest;
  readonly eventManifest: EventManifest | null;
  readonly counts: RegistryCounts;
}) {
  const t = usePageMessages();
  return (
    <header className="hiw-hero">
      <h1 className="hiw-title">{t.hiwTitle}</h1>
      <div className="hiw-hero__text">
        <p className="hiw-lead">{t.hiwLead}</p>
        <div role="note">
          <p className="hiw-notice__text">{t.hiwScopeNotFor}</p>
          <p className="hiw-notice__text">{t.hiwModelBoundary}</p>
        </div>
        <AuthorSection />
        <p className="hiw-doclinks">
          <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/MODEL_CARD.md`} target="_blank" rel="noreferrer">
            {t.hiwLinkModelCard}
          </a>
          <a className="hiw-link" href={`${REPO_URL}/blob/main/docs/VALIDATION.md`} target="_blank" rel="noreferrer">
            {t.hiwLinkValidation}
          </a>
        </p>
      </div>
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
        <a className="hiw-toc__link" href="#hiw-grid-services">
          {t.hiwTocGridServices}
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
            {eventManifest ? `ANDES ${eventManifest.andes_version}, ${eventManifest.gfm_model}` : "ANDES, RMS"}
          </dd>
        </div>
      </dl>
    </header>
  );
}
