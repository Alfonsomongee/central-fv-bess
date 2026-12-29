/** Design of the plant, the decisions behind it and the projects of the BOE next to it. */
import { useBoeProjects } from "../data/boeProjects";
import type { Registry } from "../data/registry";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { BoeProjectsSection } from "./BoeProjectsSection";
import { ADRS, PLANT_SUMMARY_KEYS, type RegistryRow } from "./howItWorks";
import { kindLabel } from "./kindLabel";

export function DesignSection({ rows, registry }: { readonly rows: readonly RegistryRow[]; readonly registry: Registry }) {
  const t = usePageMessages();
  const locale = useLocale();
  const boeProjects = useBoeProjects((s) => s.data);
  const rowByKey = new Map(rows.map((r) => [r.key, r]));
  const summaryRows = PLANT_SUMMARY_KEYS.flatMap((key) => rowByKey.get(key) ?? []);
  return (
    <section className="hiw-section" aria-labelledby="hiw-design">
      <h2 id="hiw-design" className="hiw-h2">
        {t.hiwDesignHeading}
      </h2>
      <p className="hiw-p">{t.hiwDesignIntro}</p>
      <ScrollBox className="hiw-table-wrap" label={t.hiwDesignHeading}>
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
                <th scope="row">
                  {r.label && <span className="hiw-param-label">{r.label}</span>}
                  <span className="hiw-mono hiw-param-key">{r.key}</span>
                </th>
                <td className="hiw-mono">{r.valueText}</td>
                <td>{kindLabel(r.kind, t)}</td>
                <td>
                  <a className="hiw-link" href={r.href} target="_blank" rel="noreferrer">
                    {r.decidedIn ?? t.sheetSource}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollBox>

      <details className="year-more">
        <summary>{t.hiwAdrHeading.replace("{n}", String(ADRS.length))}</summary>
        <ul className="hiw-list">
          {ADRS.map((a) => (
            <li key={a.id} className="hiw-list__item">
              <a className="hiw-link" href={a.href} target="_blank" rel="noreferrer">
                {a.title[locale]}
              </a>
            </li>
          ))}
        </ul>
      </details>

      {boeProjects && <BoeProjectsSection data={boeProjects} registry={registry} locale={locale} t={t} />}
    </section>
  );
}
