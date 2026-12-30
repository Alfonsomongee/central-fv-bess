import { Link } from "wouter";
import { useLocale, useMessages } from "../i18n";

export interface StatusNoticeProps {
  readonly message: string;
  readonly title?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
  /** Name of the main action when it is not to load again. */
  readonly retryLabel?: string | undefined;
  readonly inline?: boolean | undefined;
  readonly showHome?: boolean | undefined;
  /** What else going home needs, for a notice that is already on that page. */
  readonly onHome?: (() => void) | undefined;
}

/** Explicit error state with recovery actions (reload/retry + return home). */
export function StatusNotice({
  message,
  title,
  onRetry,
  retryLabel,
  inline = false,
  showHome = true,
  onHome,
}: StatusNoticeProps) {
  const t = useMessages();
  const locale = useLocale();
  const homeHref = locale === "en" ? "/en" : "/";

  return (
    <div className={inline ? "run-error run-error--inline" : "run-error"} role="alert">
      {title && <p className="run-error__title">{title}</p>}
      <p className="run-error__text">{message}</p>
      <div className="run-error__actions">
        <button
          type="button"
          className="run-error__btn"
          onClick={() => {
            if (onRetry) onRetry();
            else window.location.reload();
          }}
        >
          {retryLabel ?? t.errorActionReload}
        </button>
        {showHome && (
          <Link className="run-error__btn" href={homeHref} onClick={onHome}>
            {t.errorActionHome}
          </Link>
        )}
      </div>
    </div>
  );
}
