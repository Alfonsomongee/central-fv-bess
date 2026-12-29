import { CC_BY_URL, OMIE, OPEN_METEO } from "./data/attribution";
import { usePageMessages } from "./i18n/pages";

const LINKS: Readonly<Record<string, { readonly name: string; readonly url: string }>> = {
  weather: OPEN_METEO,
  licence: { name: "CC BY 4.0", url: CC_BY_URL },
  prices: OMIE,
};

/** Credit of the weather and price data, with the links their licences ask for (ADR 0028). */
export function DataCredits() {
  const t = usePageMessages();
  return (
    <span className="data-credits">
      {t.dataCredits.split(/\{(\w+)\}/).map((part) => {
        const link = LINKS[part];
        return link ? (
          <a key={part} href={link.url} rel="noreferrer" target="_blank">
            {link.name}
          </a>
        ) : (
          part
        );
      })}
    </span>
  );
}
