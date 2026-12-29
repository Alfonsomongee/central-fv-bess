import { useMessages } from "../i18n";

/** One part of a page that could not be read: what is missing and a button to ask for it again. */
export function RetryNote({
  message,
  onRetry,
  className = "hiw-p",
  tabIndex,
}: {
  readonly message: string;
  readonly onRetry: () => void;
  readonly className?: string;
  /** `-1` leaves the button out of the tab order without hiding it. */
  readonly tabIndex?: number | undefined;
}) {
  const t = useMessages();
  return (
    <p className={className} role="alert">
      {message}{" "}
      <button type="button" className="year-btn" tabIndex={tabIndex} onClick={onRetry}>
        {t.errorActionReload}
      </button>
    </p>
  );
}
