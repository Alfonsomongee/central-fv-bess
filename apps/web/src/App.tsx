import { lazy, Suspense, type ReactNode } from "react";
import { Route, Switch, useLocation } from "wouter";
import { ErrorBoundary } from "./errors/ErrorBoundary";
import { useDocumentLocale, useMessages } from "./i18n";
import { PlantView } from "./PlantView";
import { ROUTES, type BasePath } from "./siteConfig";
import { TopBar } from "./TopBar";

const ControlRoomView = lazy(() =>
  import("./control-room/ControlRoomView").then((m) => ({ default: m.ControlRoomView })),
);

const YearView = lazy(() => import("./year/YearView").then((m) => ({ default: m.YearView })));

const HowItWorksView = lazy(() =>
  import("./how-it-works/HowItWorksView").then((m) => ({ default: m.HowItWorksView })),
);

const NotFoundView = lazy(() => import("./errors/NotFoundView").then((m) => ({ default: m.NotFoundView })));

function RouteLoading() {
  const t = useMessages();
  useDocumentLocale();
  return (
    <div className="hiw-page">
      <TopBar />
      <main className="hiw-main" aria-label={t.viewLoadingRoute}>
        <p className="view-loading" role="status">
          {t.viewLoadingRoute}
        </p>
      </main>
    </div>
  );
}

interface View {
  /** Areas with the same key keep their view mounted: going from the cover to the tour does not reload the scene. */
  readonly key: string;
  readonly element: ReactNode;
}

const VIEWS: Readonly<Record<BasePath, View>> = {
  "/": { key: "plant", element: <PlantView intro /> },
  "/planta": { key: "plant", element: <PlantView /> },
  "/operacion": { key: "control-room", element: <ControlRoomView /> },
  "/historico": { key: "year", element: <YearView /> },
  "/como-esta-hecho": { key: "how-it-works", element: <HowItWorksView /> },
};

export function App() {
  const [location] = useLocation();
  const guarded = (element: ReactNode) => (
    <ErrorBoundary scope="view" resetKey={location}>
      <Suspense fallback={<RouteLoading />}>{element}</Suspense>
    </ErrorBoundary>
  );
  return (
    <Switch>
      {ROUTES.map(({ path, base }) => (
        <Route key={VIEWS[base].key} path={path}>
          {guarded(VIEWS[base].element)}
        </Route>
      ))}
      <Route>{guarded(<NotFoundView />)}</Route>
    </Switch>
  );
}
