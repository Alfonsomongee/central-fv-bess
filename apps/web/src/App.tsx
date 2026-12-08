import { Redirect, Route, Switch } from "wouter";
import { PlantView } from "./PlantView";

/** Routes of PRODUCT §4. The intro (`/`) arrives with the chapters (W2-7). */
export function App() {
  return (
    <Switch>
      <Route path="/planta" component={PlantView} />
      <Route path="/en/planta" component={PlantView} />
      <Route path="/en">
        <Redirect to="/en/planta" />
      </Route>
      <Route>
        <Redirect to="/planta" />
      </Route>
    </Switch>
  );
}
