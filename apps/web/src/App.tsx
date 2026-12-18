import { lazy, Suspense, type ReactNode } from "react";
import { Route, Switch, useLocation } from "wouter";
import { ErrorBoundary } from "./errors/ErrorBoundary";
import { useDocumentLocale, useMessages } from "./i18n";
import { PlantView } from "./PlantView";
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

function LazyView({ resetKey, children }: { readonly resetKey: string; readonly children: ReactNode }) {
  return (
    <ErrorBoundary scope="view" resetKey={resetKey}>
      <Suspense fallback={<RouteLoading />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

/** Routes of PRODUCT §4: 4 areas (`/planta`, `/operacion`, `/historico`, `/como-esta-hecho`) + aliases and `/en/...`. */
export function App() {
  const [location] = useLocation();
  return (
    <Switch>
      <Route path="/">
        <ErrorBoundary scope="view" resetKey={location}>
          <PlantView intro />
        </ErrorBoundary>
      </Route>
      <Route path="/en">
        <ErrorBoundary scope="view" resetKey={location}>
          <PlantView intro />
        </ErrorBoundary>
      </Route>
      <Route path="/planta">
        <ErrorBoundary scope="view" resetKey={location}>
          <PlantView />
        </ErrorBoundary>
      </Route>
      <Route path="/en/planta">
        <ErrorBoundary scope="view" resetKey={location}>
          <PlantView />
        </ErrorBoundary>
      </Route>
      <Route path="/operacion">
        <LazyView resetKey={location}>
          <ControlRoomView />
        </LazyView>
      </Route>
      <Route path="/en/operacion">
        <LazyView resetKey={location}>
          <ControlRoomView />
        </LazyView>
      </Route>
      <Route path="/sala-de-control">
        <LazyView resetKey={location}>
          <ControlRoomView />
        </LazyView>
      </Route>
      <Route path="/en/sala-de-control">
        <LazyView resetKey={location}>
          <ControlRoomView />
        </LazyView>
      </Route>
      <Route path="/como-esta-hecho">
        <LazyView resetKey={location}>
          <HowItWorksView />
        </LazyView>
      </Route>
      <Route path="/en/como-esta-hecho">
        <LazyView resetKey={location}>
          <HowItWorksView />
        </LazyView>
      </Route>
      <Route path="/historico">
        <LazyView resetKey={location}>
          <YearView />
        </LazyView>
      </Route>
      <Route path="/en/historico">
        <LazyView resetKey={location}>
          <YearView />
        </LazyView>
      </Route>
      <Route path="/un-ano">
        <LazyView resetKey={location}>
          <YearView />
        </LazyView>
      </Route>
      <Route path="/en/un-ano">
        <LazyView resetKey={location}>
          <YearView />
        </LazyView>
      </Route>
      <Route>
        <LazyView resetKey={location}>
          <NotFoundView />
        </LazyView>
      </Route>
    </Switch>
  );
}
