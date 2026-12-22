import { useMessages } from "../i18n";

/** Heading of an optional section whose artifact could not be read: it says so instead of vanishing. */
export function UnavailableSection({ id, title }: { readonly id: string; readonly title: string }) {
  const t = useMessages();
  return (
    <section className="hiw-section" aria-labelledby={id}>
      <h2 id={id} className="hiw-h2">
        {title}
      </h2>
      <p className="cr-degraded-note" role="status" data-testid="year-optional-error">
        {t.yearOptionalUnavailable}
      </p>
    </section>
  );
}
