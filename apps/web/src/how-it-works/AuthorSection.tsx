/** Who made the project and why, with what CITATION.cff and the README already make public. */
import { REPO_URL } from "../equipment/sheet";
import { usePageMessages } from "../i18n/pages";

const AUTHOR = "Alfonso Monge";
const DOI = "10.5281/zenodo.25417452";

export function AuthorSection() {
  const t = usePageMessages();
  return (
    <section aria-labelledby="hiw-author">
      <h2 id="hiw-author" className="hiw-h3">
        {t.hiwAuthorHeading}
      </h2>
      <p className="hiw-p">{t.hiwAuthorText.replace("{author}", AUTHOR)}</p>
      <p className="hiw-doclinks">
        <a className="hiw-link" href={REPO_URL} target="_blank" rel="noreferrer">
          {t.hiwAuthorRepo}
        </a>
        <a className="hiw-link" href={`https://doi.org/${DOI}`} target="_blank" rel="noreferrer">
          {t.hiwAuthorCite}: {DOI}
        </a>
      </p>
    </section>
  );
}
