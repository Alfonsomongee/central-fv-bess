import { RetryNote } from "../errors/RetryNote";
import { usePageMessages } from "../i18n/pages";

/** Heading of an optional section whose artifact could not be read: it says so instead of vanishing. */
export function UnavailableSection({
  id,
  title,
  onRetry,
}: {
  readonly id: string;
  readonly title: string;
  readonly onRetry: () => void;
}) {
  const t = usePageMessages();
  return (
    <section className="hiw-section" aria-labelledby={id}>
      <h2 id={id} className="hiw-h2">
        {title}
      </h2>
      <div data-testid="year-optional-error">
        <RetryNote className="cr-degraded-note" message={t.yearOptionalUnavailable} onRetry={onRetry} />
      </div>
    </section>
  );
}
