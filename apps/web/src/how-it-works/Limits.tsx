import { useMessages } from "../i18n";

/** What a calculation does not cover, always in sight next to its figures. */
export function Limits({ items }: { readonly items: readonly string[] }) {
  const t = useMessages();
  return (
    <div className="grid-services__limits">
      <h4 className="grid-services__h4">{t.gsLimitsHeading}</h4>
      <ul className="hiw-list">
        {items.map((item) => (
          <li key={item} className="hiw-list__item">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
