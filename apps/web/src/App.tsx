import { lazy, Suspense, type ReactNode } from "react";
import { Route, Router, Switch, useLocation } from "wouter";
import { ErrorBoundary } from "./errors/ErrorBoundary";
import { useDocumentLocale, useMessages } from "./i18n";
import { pageOf, turnPages, useFocusOnArrival, type Page } from "./pageTurn";
import { PlantView } from "./PlantView";
import { canonicalPath, ROUTES, type BasePath } from "./siteConfig";
import { TopBar } from "./TopBar";
import { WaitingPage } from "./WaitingPage";

const NotFoundView = lazy(() => import("./errors/NotFoundView").then((m) => ({ default: m.NotFoundView })));

function RouteLoading() {
  const t = useMessages();
  const [location] = useLocation();
  useDocumentLocale();
  return (
    <WaitingPage path={location} bar={<TopBar />}>
      <p className="view-loading" role="status">
        {t.viewLoadingRoute}
      </p>
    </WaitingPage>
  );
}

interface View extends Page {
  /** Areas with the same key keep their view mounted: going from the cover to the tour does not reload the scene. */
  readonly key: string;
}

/** The plant comes with the entry of the site. */
const here = (): Promise<void> => Promise.resolve();

const VIEWS: Readonly<Record<BasePath, View>> = {
  "/": { key: "plant", load: here, element: <PlantView intro /> },
  "/planta": { key: "plant", load: here, element: <PlantView /> },
  "/operacion": { key: "control-room", ...pageOf(() => import("./control-room/ControlRoomView").then((m) => m.ControlRoomView)) },
  "/historico": { key: "year", ...pageOf(() => import("./year/YearView").then((m) => m.YearView)) },
  "/como-esta-hecho": { key: "how-it-works", ...pageOf(() => import("./how-it-works/HowItWorksView").then((m) => m.HowItWorksView)) },
};

const viewAt = (path: string): View | null => {
  const route = ROUTES.find((r) => r.path === path);
  return route ? VIEWS[route.base] : null;
};
const keyAt = (path: string): string | null => viewAt(path)?.key ?? null;
const aroundNav = turnPages(keyAt, (path) => viewAt(path)?.load() ?? Promise.resolve());

export function App() {
  return (
    <Router aroundNav={aroundNav}>
      <Pages />
    </Router>
  );
}

function Pages() {
  const [location] = useLocation();
  useFocusOnArrival(keyAt(canonicalPath(location)));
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
