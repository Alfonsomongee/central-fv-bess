import { lazy, Suspense } from "react";
import { Redirect, Route, Switch } from "wouter";
import { PlantView } from "./PlantView";

const ControlRoomView = lazy(() =>
  import("./control-room/ControlRoomView").then((m) => ({ default: m.ControlRoomView })),
);

const YearView = lazy(() => import("./year/YearView").then((m) => ({ default: m.YearView })));

const HowItWorksView = lazy(() =>
  import("./how-it-works/HowItWorksView").then((m) => ({ default: m.HowItWorksView })),
);

/** Routes of PRODUCT §4: 4 areas (`/planta`, `/operacion`, `/historico`, `/como-esta-hecho`) + aliases and `/en/...`. */
export function App() {
  return (
    <Switch>
      <Route path="/">
        <PlantView intro />
      </Route>
      <Route path="/en">
        <PlantView intro />
      </Route>
      <Route path="/planta">
        <PlantView />
      </Route>
      <Route path="/en/planta">
        <PlantView />
      </Route>
      <Route path="/operacion">
        <Suspense fallback={null}>
          <ControlRoomView />
        </Suspense>
      </Route>
      <Route path="/en/operacion">
        <Suspense fallback={null}>
          <ControlRoomView />
        </Suspense>
      </Route>
      <Route path="/sala-de-control">
        <Suspense fallback={null}>
          <ControlRoomView />
        </Suspense>
      </Route>
      <Route path="/en/sala-de-control">
        <Suspense fallback={null}>
          <ControlRoomView />
        </Suspense>
      </Route>
      <Route path="/como-esta-hecho">
        <Suspense fallback={null}>
          <HowItWorksView />
        </Suspense>
      </Route>
      <Route path="/en/como-esta-hecho">
        <Suspense fallback={null}>
          <HowItWorksView />
        </Suspense>
      </Route>
      <Route path="/historico">
        <Suspense fallback={null}>
          <YearView />
        </Suspense>
      </Route>
      <Route path="/en/historico">
        <Suspense fallback={null}>
          <YearView />
        </Suspense>
      </Route>
      <Route path="/un-ano">
        <Suspense fallback={null}>
          <YearView />
        </Suspense>
      </Route>
      <Route path="/en/un-ano">
        <Suspense fallback={null}>
          <YearView />
        </Suspense>
      </Route>
      <Route>
        <Redirect to="/" />
      </Route>
    </Switch>
  );
}
