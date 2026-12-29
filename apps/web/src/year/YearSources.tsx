import { formatNumber } from "@vega/units";
import { Link } from "wouter";
import type { YearData } from "../data/year";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ADR_DEG_HREF, ADR_LEDGER_HREF, ADR_YEAR_HREF } from "./adrLinks";

/** Where the figures of the page come from and the way on to the other views. */
export function YearSources({ year }: { readonly year: YearData }) {
  const t = usePageMessages();
  const locale = useLocale();
  const plantHref = locale === "en" ? "/en/planta?paso=4" : "/planta?paso=4";
  const opHref = locale === "en" ? "/en/operacion" : "/operacion";
  const hiwHref = locale === "en" ? "/en/como-esta-hecho" : "/como-esta-hecho";
  return (
    <section className="hiw-section" aria-labelledby="year-sources">
      <h2 id="year-sources" className="hiw-h2">
        {t.yearSourcesTitle}
      </h2>
      <p className="hiw-p">{t.yearSourcesText}</p>
      <p className="hiw-p">
        {t.yearProvenance
          .replace("{engine}", year.engineVersion)
          .replace("{hash}", year.registryHash.slice(0, 12))
          .replace("{n}", formatNumber(year.illustrative.length, { digits: 0, locale }))}{" "}
        <a className="hiw-link" href={ADR_YEAR_HREF} rel="noreferrer" target="_blank">
          ADR 0020
        </a>
        {", "}
        <a className="hiw-link" href={ADR_DEG_HREF} rel="noreferrer" target="_blank">
          ADR 0023
        </a>
        {", "}
        <a className="hiw-link" href={ADR_LEDGER_HREF} rel="noreferrer" target="_blank">
          ADR 0025
        </a>
      </p>
      <p className="hiw-p">
        <Link className="hiw-link" href={plantHref}>
          {t.yearBackToDay}
        </Link>
        {", "}
        <Link className="hiw-link" href={opHref}>
          {t.navControlRoom}
        </Link>
        {", "}
        <Link className="hiw-link" href={hiwHref}>
          {t.navHowItWorks}
        </Link>
      </p>
    </section>
  );
}
