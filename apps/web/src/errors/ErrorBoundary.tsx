import { Component, type ErrorInfo, type ReactNode } from "react";
import { localeFromPath, messages } from "../i18n";

export type ErrorBoundaryScope = "root" | "view" | "scene";

export interface ErrorBoundaryProps {
  readonly scope: ErrorBoundaryScope;
  readonly resetKey?: string | number | undefined;
  readonly fallback?: ((error: Error, reset: () => void) => ReactNode) | undefined;
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly error: Error | null;
}

/**
 * Self-contained React ErrorBoundary (no external dependencies). Preserves the fictional-plant
 * notice and recovery actions whenever root, a lazy route, or the 3D scene throws.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Failure is surfaced directly by the fallback UI without writing noisy stack traces to console.
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error !== null && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);

    const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
    const locale = localeFromPath(pathname);
    const t = messages[locale];
    const homeHref = locale === "en" ? "/en" : "/";
    const body = this.props.scope === "root" ? t.errorBoundaryRootBody : t.errorBoundaryViewBody;

    return (
      <div className="hiw-page error-page" data-testid="error-boundary" data-error-scope={this.props.scope}>
        <header className="topbar">
          <div className="topbar__brand">
            <a className="topbar__name" href={homeHref}>
              <span className="topbar__name-long">{t.plantName}</span>
            </a>
            <span className="topbar__disclaimer">{t.fictionalPlant}</span>
          </div>
        </header>
        <main className="hiw-main error-main" role="alert">
          <h1 className="hiw-title">{t.errorBoundaryTitle}</h1>
          <p className="hiw-lead">{body}</p>
          <div className="run-error__actions">
            <button
              type="button"
              className="run-error__btn"
              onClick={() => {
                window.location.reload();
              }}
            >
              {t.errorActionReload}
            </button>
            <a className="run-error__btn" href={homeHref}>
              {t.errorActionHome}
            </a>
          </div>
        </main>
      </div>
    );
  }
}
