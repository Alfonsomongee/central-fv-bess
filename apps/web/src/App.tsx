import { lazy, Suspense } from "react";
import { Redirect, Route, Switch } from "wouter";
import { PlantView } from "./PlantView";

const ControlRoomView = lazy(() =>
  import("./control-room/ControlRoomView").then((m) => ({ default: m.ControlRoomView })),
);

/** Routes of PRODUCT §4: intro `/`, plant `/planta`, control room `/sala-de-control`, and `/en/...`. */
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
      <Route>
        <Redirect to="/" />
      </Route>
    </Switch>
  );
}
