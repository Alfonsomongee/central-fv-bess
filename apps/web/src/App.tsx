import { Redirect, Route, Switch } from "wouter";
import { PlantView } from "./PlantView";

/** Routes of PRODUCT §4: the intro at `/`, the plant at `/planta`, both also under `/en`. */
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
      <Route>
        <Redirect to="/" />
      </Route>
    </Switch>
  );
}
