# Datos reales publicados (`live-runs`)

La planta es **ficticia**. La meteorología y los precios son reales, y todo lo demás es resultado de
una simulación. Nada de esto procede de una instalación en servicio.

La rama [`live-runs`](https://github.com/Alfonsomongee/central-fv-bess/tree/live-runs) contiene los
días reales simulados por el motor: ayer, hoy, mañana y el histórico. Es la misma que lee la web. Se
puede leer sin clave desde:

```
https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/
```

## Cuándo se actualiza
Está programada cada hora, pero GitHub se salta ejecuciones: en la práctica son entre tres y cinco
publicaciones al día. La hora real está en `generated_utc` de `index.json`. GitHub guarda cada
fichero en su caché unos minutos, así que dos ficheros pueden llegar de publicaciones distintas:
para evitarlo, comprueba los hashes (ver «Comprobar que los ficheros van juntos»).

La rama tiene un solo commit y se reescribe en cada publicación. Si necesitas citar un dato, guarda
una copia y su `sha256`: el histórico de Git no conserva las versiones anteriores.

## Ficheros

| Fichero | Contenido | Esquema |
|---|---|---|
| `index.json` | Qué días hay, con su fecha, sus hashes y, si falta alguno, por qué | `live-index` |
| `observed.parquet`, `observed.manifest.json` | Ayer, con meteorología observada | `run-quarter`, `run-manifest` |
| `today.parquet`, `today.manifest.json` | Hoy: observado hasta `observed_until_utc` y previsto después | `run-quarter`, `run-manifest` |
| `scheduled.parquet`, `scheduled.manifest.json` | Mañana: programa con la previsión y los precios de OMIE | `run-quarter`, `run-manifest` |
| `observed.context.json`, `today.context.json`, `scheduled.context.json` | Aire del día y subastas intradiarias; no son parte de la simulación | `day-context` |
| `history/index.json` | Dónde está cada día archivado, con hashes | `history-index` |
| `history/daily-ledger.json`, `history/daily-ledger.csv` | Una fila por día | `daily-ledger` |
| `history/days/AAAA-MM-DD.parquet`, `….manifest.json` | Días cerrados del mes en curso | `run-quarter`, `run-manifest` |
| `history/months/AAAA-MM.parquet`, `….manifests.json` | Meses cerrados: los mismos días, juntos | `run-quarter`, `month-manifests` |
| `history/context/AAAA-MM-DD.json` | El `context.json` de cada día cerrado; no se compacta | `day-context` |
| `history/forecasts/AAAA-MM-DD.json` | Previsión FV de ese día, con cada emisión | `forecast-snapshot` |
| `history/forecast-skill.json` | Previsión frente a lo que la planta podía producir | `forecast-skill` |

Los esquemas son JSON Schema y están en
[`packages/schema`](https://github.com/Alfonsomongee/central-fv-bess/tree/main/packages/schema).

`history/index.json` es la forma de encontrar un día: dice en qué Parquet está y en qué manifiesto.
En un mes ya compactado, sus filas son las que van de medianoche a medianoche en Europe/Madrid. Si el día
tiene contexto, `context` da su ruta y `context_files` su hash.

La irradiancia observada se pide a su paso de 10 minutos y se reparte en cuartos con la misma energía
(ADR 0047). `sources.weather.satellite_resolution_min` del manifiesto dice el paso usado, y
`satellite_resolution_fallback`, por qué se usó la horaria. Sin ese campo, el día es anterior al cambio y
la irradiancia es horaria: sus rampas son más suaves y no se comparan con las de los demás.

## Convenios
- **Tiempo.** `timestamp_utc` es el inicio de cada cuarto de hora, en UTC. Un día es el día local de
  Europe/Madrid, así que tiene 96 cuartos, 92 o 100 cuando cambia la hora.
- **Signos.** `p_poi_mw` es positiva hacia la red. `p_bess_mw` es positiva al descargar y negativa al
  cargar. La reactiva es positiva cuando se inyecta.
- **Unidades.** Van en el nombre:

| Final del nombre | Unidad | Final del nombre | Unidad |
|---|---|---|---|
| `_mw` | MW | `_eur` | € |
| `_mvar` | Mvar | `_eur_per_mwh` | €/MWh |
| `_mwh` | MWh | `_deg` | grados |
| `_w_per_m2` | W/m² | `_c` | °C |
| `_pct` | % | `_pu` | por unidad de la tensión nominal |

- **Potencias.** Son medias del cuarto de hora: la energía es la potencia por 0,25 h.
- **Estado de carga.** Va sobre la energía nominal y al final del cuarto.
- **Ingresos.** Son brutos: precio de OMIE por energía. No descuentan peajes, impuestos ni el coste
  de ciclar la batería, que va aparte.
- **Frontera de las estrategias.** Las columnas `ems_*` y los ingresos `revenue_*` y
  `pv_only_revenue_eur` del registro diario comparan estrategias sin las pérdidas de la red interna.
  Por eso no coinciden con `revenue_cum_eur`, que se mide en el punto de conexión.

## Columnas de cada cuarto de hora
Las descripciones salen del esquema, que está en inglés.

<!-- columnas: run-quarter -->
| Columna | Tipo | Significado |
|---|---|---|
| `timestamp_utc` | texto | Start of the quarter hour, UTC. It is the index of the file, stored as a timestamp. |
| `local_time` | texto | The same instant on the clock of Europe/Madrid. It repeats on the day of 25 hours. |
| `ghi_w_per_m2` | número | Global horizontal irradiance. |
| `ghi_clear_w_per_m2` | número | Global horizontal irradiance of a clear sky (Ineichen). |
| `poa_effective_w_per_m2` | número | Irradiance in the plane of the modules after reflection losses, front plus the useful part of the rear. |
| `solar_elevation_deg` | número | Apparent elevation of the sun at the middle of the quarter. Negative below the horizon. |
| `solar_azimuth_deg` | número | Azimuth of the sun, clockwise from north. |
| `tracker_angle_deg` | número | Rotation of the trackers: 0 is horizontal, negative faces east and positive faces west. |
| `temp_air_c` | número | Air temperature. |
| `pv_temp_cell_c` | número | Cell temperature of the PV modules. |
| `p_pv_available_mw` | número | PV power before the limit of the inverters and any curtailment. |
| `p_pv_ac_available_mw` | número | PV power after the limit of the inverters and before curtailment. |
| `p_pv_mw` | número | PV power delivered to the plant network, after curtailment. |
| `p_pv_clipped_mw` | número | PV power lost to the limit of the inverters. |
| `p_pv_curtailed_market_mw` | número | PV power curtailed by the dispatch (price or access limit). |
| `p_pv_curtailed_ppc_mw` | número | PV power curtailed by the plant controller to keep the access limit. |
| `p_bess_mw` | número | Battery power on the AC side: positive discharges, negative charges. |
| `soc_pct` | número | State of charge at the end of the quarter, over the nominal energy. |
| `bess_energy_mwh` | número | Energy stored at the end of the quarter. |
| `bess_temp_cell_c` | número | Mean cell temperature of the battery at the end of the quarter. |
| `bess_thermal_alarm` | sí/no | The battery limits its power because of its temperature. |
| `p_aux_mw` | número | Auxiliary consumption of the plant. |
| `p_losses_mw` | número | Losses of the internal network and transformers. |
| `p_poi_mw` | número | Active power at the point of connection: positive to the grid. |
| `q_pv_mvar` | número | Reactive power of the PV inverters: positive injects. |
| `q_bess_mvar` | número | Reactive power of the battery inverters: positive injects. |
| `q_poi_mvar` | número | Reactive power at the point of connection: positive to the grid. |
| `v_poi_pu` | número | Voltage at the point of connection, over its nominal voltage. |
| `v_gis_30_pu` | número | Voltage at the 30 kV busbar A, over its nominal voltage. |
| `max_trafo_loading_pct` | número | Loading of the most loaded transformer. |
| `max_line_loading_pct` | número | Loading of the most loaded line. |
| `poi_limit_active` | sí/no | The plant controller is holding the access limit. |
| `price_es_eur_per_mwh` | número | OMIE day-ahead price of the Spanish zone. |
| `revenue_step_eur` | número | Gross revenue of the quarter: price times energy at the point of connection. |
| `revenue_cum_eur` | número | Sum of revenue_step_eur from the start of the day. |
| `pv_only_p_pv_mw` | número | PV power of the same plant without battery. |
| `pv_only_p_pv_curtailed_mw` | número | PV power curtailed in the plant without battery. |
| `pv_only_p_poi_mw` | número | Active power at the point of connection of the plant without battery. |
| `pv_only_revenue_cum_eur` | número | Gross revenue of the plant without battery from the start of the day. |
| `ems_rules_p_bess_mw` | número | Battery power of the fixed rules: positive discharges. |
| `ems_rules_soc_pct` | número | State of charge of the fixed rules at the end of the quarter. |
| `ems_rules_p_poi_mw` | número | Active power at the EMS boundary with the fixed rules (without the losses of the network). |
| `ems_rules_revenue_cum_eur` | número | Gross revenue of the fixed rules from the start of the day, at the EMS boundary. |
| `ems_mpc_p_bess_mw` | número (puede faltar) | Battery power of the predictive controller: positive discharges. Absent on days without a day-ahead forecast. |
| `ems_mpc_soc_pct` | número (puede faltar) | State of charge of the predictive controller at the end of the quarter. Absent on days without a day-ahead forecast. |
| `ems_mpc_p_poi_mw` | número (puede faltar) | Active power at the EMS boundary with the predictive controller (without the losses of the network). Absent on days without a day-ahead forecast. |
| `ems_mpc_revenue_cum_eur` | número (puede faltar) | Gross revenue of the predictive controller from the start of the day, at the EMS boundary. Absent on days without a day-ahead forecast. |
<!-- fin -->

## Columnas del registro diario
Una fila con `day_kind = today` todavía mezcla observación y previsión: no la sumes con las cerradas.

<!-- columnas: daily-ledger#LedgerRow -->
| Columna | Tipo | Significado |
|---|---|---|
| `date_local` | texto | Local day (Europe/Madrid). One row per day. |
| `day_kind` | texto | `observed`: closed day with observed weather. `today`: still partly forecast. |
| `pv_forecast_mwh` | número o vacío | Available PV energy forecast for the day. Compare it with pv_available_mwh. |
| `pv_observed_mwh` | número | PV energy delivered after curtailment. |
| `poi_export_mwh` | número | Net energy at the point of connection, positive to the grid. |
| `bess_charged_mwh` | número | AC energy into the battery. |
| `bess_discharged_mwh` | número | AC energy out of the battery. |
| `bess_equivalent_cycles` | número | Discharged energy over the energy named by cycle_basis (nominal when it is null). |
| `bess_aux_mwh` | número | Auxiliary consumption of the plant, under its first name. Same value as plant_aux_mwh. |
| `bess_temp_cell_max_c` | número | Highest mean cell temperature of the day. |
| `price_min_eur_per_mwh` | número | Lowest OMIE day-ahead price. |
| `price_mean_eur_per_mwh` | número | Mean OMIE day-ahead price. |
| `price_max_eur_per_mwh` | número | Highest OMIE day-ahead price. |
| `pv_only_revenue_eur` | número | Gross revenue without battery, at the EMS boundary. |
| `revenue_rules_eur` | número | Gross revenue of the fixed rules. |
| `revenue_mpc_eur` | número o vacío | Gross revenue of the predictive controller; null without a D-1 forecast. |
| `revenue_perfect_eur` | número | Gross revenue of the optimum that knows the day. |
| `cycle_cost_eur` | número | Cycling cost of the optimum. |
| `forecast_error_eur` | número o vacío | Optimum minus predictive controller, both of the run in forecast_run_kind. If day_kind is observed and that run is today, neither this nor revenue_mpc_eur can be compared with the other revenues of the row. |
| `registry_hash` | texto | Registry the row was computed with. |
| `engine_version` | texto | Engine the row was computed with. |
| `weather_source` | texto | Provider of the weather data. |
| `updated_utc` | texto | When the row was last written. |
| `cycle_basis` | texto o vacío (puede faltar) | `usable`: cycles over the usable energy (SoC window). Absent in files published before 2026-12-22. |
| `pv_available_mwh` | número o vacío (puede faltar) | Available PV energy before curtailment. Absent in files published before 2026-12-22. |
| `plant_aux_mwh` | número o vacío (puede faltar) | Auxiliary consumption of the plant. Absent in files published before 2026-12-22. |
| `forecast_error_net_eur` | número o vacío (puede faltar) | forecast_error_eur after each strategy pays its cycling. Absent in files published before 2026-12-22. |
| `forecast_origin` | texto o vacío (puede faltar) | Whether the forecast was issued the day before or on the day itself. Absent in files published before 2026-12-22. |
| `forecast_issued_utc` | texto o vacío (puede faltar) | Issue the predictive controller planned with. Absent in files published before 2026-12-22. |
| `forecast_first_issued_utc` | texto o vacío (puede faltar) | First issue archived for that day. Absent in files published before 2026-12-22. |
| `forecast_run_kind` | texto o vacío (puede faltar) | Kind of run that measured the forecast error. Absent in files published before 2026-12-22. |
| `forecast_run_utc` | texto o vacío (puede faltar) | When that run was computed. Absent in files published before 2026-12-22. |
<!-- fin -->

## Aire del día y subastas intradiarias (`*.context.json`)
La simulación no lee nada de este fichero. Tiene tres secciones independientes, `weather`, `air_quality`
e `intraday`, y cada una lleva `available`. Si es `false`, `reason` dice por qué: `not_published_yet`,
`incomplete` o `failed`, con el detalle en `detail`. El día se publica igual.

- **`weather` y `air_quality`.** Un valor por hora en punto, de medianoche a medianoche local, las dos
  incluidas (25 en un día de 24 h). `timestamps_utc` es común a todas las señales de la sección y
  `signals.<señal>.values` va en el mismo orden.
- **Qué es cada valor.** Ninguno es una observación. `nature` dice si es salida de un modelo (`model`) o
  previsión (`forecast`), y desde `forecast_from_utc` todos son previsión.
- **Cuándo vale.** `valid_time`: el instante (`instant`), el máximo (`preceding_hour_max`) o la suma
  (`preceding_hour_sum`) de la hora que acaba ahí. `wind_direction_deg` es de dónde viene el viento; se
  interpola como ángulo.
- **`intraday`.** Solo en días cerrados: OMIE publica esos ficheros la madrugada siguiente. Hay tres
  subastas, con un valor por cuarto: `price_es_eur_per_mwh` es el precio de OMIE sin tocar y
  `minus_day_ahead_eur_per_mwh`, cálculo del proyecto, ese precio menos el del mercado diario. La tercera
  empieza a las 12:00 y antes lleva `null`. La planta no participa: **no son ingresos**.

## Comprobar que los ficheros van juntos
`index.json` y `history/index.json` dan el `sha256` y los `bytes` de cada fichero. Descarga primero el
índice, después los ficheros, y compara. Si no coinciden, la rama cambió entre medias: vuelve a leer
el índice y repite. Las publicaciones anteriores al 22 de diciembre de 2026 no llevan hashes. La rama lleva un
`.gitattributes` que impide a git cambiar los finales de línea, así que un clon también conserva las huellas.

## Versiones
- `schema_version` solo cambia si un lector antiguo deja de entender el fichero. Entretanto se pueden
  **añadir** campos y columnas, así que ignora los que no conozcas.
- Un campo que no aplica va vacío (`null`) o falta, y nunca se rellena con un cero.
- `registry_hash` identifica los parámetros de la planta y `engine_version` el motor. Días con
  distinto `registry_hash` no son comparables: cambió algún parámetro.
- Un día cerrado al que le falta el manifiesto o los cuartos se rehace solo si sus parámetros no han
  cambiado: cambian su `updated_utc` y su `engine_version`, y sus cifras solo si el proveedor ha
  revisado los datos. Con otros parámetros solo se rehace a mano, y entonces cambia su `registry_hash`.

## Ejemplos

Python, con `pandas` y `pyarrow`:

```python
import hashlib
import io
import json
from urllib.request import urlopen

import pandas as pd

BASE = "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/"


def read(path):
    with urlopen(BASE + path) as response:
        return response.read()


index = json.loads(read("history/index.json"))
day = index["days"][-1]
data = read("history/" + day["parquet"])
if hashlib.sha256(data).hexdigest() != index["files"][day["parquet"]]["sha256"]:
    raise SystemExit("La rama cambió entre medias: vuelve a leer el índice")

quarters = pd.read_parquet(io.BytesIO(data))
local = quarters.index.tz_convert("Europe/Madrid")
quarters = quarters[local.strftime("%Y-%m-%d") == day["date_local"]]
exported_mwh = quarters["p_poi_mw"].sum() * 0.25
print(f"{day['date_local']}: {exported_mwh:.1f} MWh en el punto de conexión")
```

JavaScript, en el navegador o en Node, sin dependencias:

```js
const BASE = "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/";

const response = await fetch(`${BASE}history/daily-ledger.json`);
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const { rows } = await response.json();

const closed = rows.filter((row) => row.day_kind === "observed");
for (const { date_local, revenue_rules_eur, revenue_perfect_eur } of closed.slice(-7)) {
  const share = (100 * revenue_rules_eur) / revenue_perfect_eur;
  console.log(`${date_local}: las reglas fijas ingresan el ${share.toFixed(1)} % del óptimo`);
}
```

Los dos se ejecutan en las pruebas del repositorio contra una publicación de ejemplo.

Para comprobar una copia completa, con el motor instalado:

```bash
uv run --directory engine python -m vega verify --live-dir RUTA_A_LA_COPIA
```

## Licencias y atribución
El código es Apache-2.0. Los datos de terceros conservan su licencia (detalle en
[`DATA_LICENSES.md`](DATA_LICENSES.md) y ADR 0028) y hay que citarlos si los reutilizas:

- **Meteorología** (`ghi_w_per_m2`, `temp_air_c` y lo que se calcula con ellas): «Weather data by
  Open-Meteo.com», con enlace a <https://open-meteo.com/>, licencia
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) e indicación de que este proyecto los ha
  modificado. La irradiancia observada viene de satélites de EUMETSAT.
- **Polvo y aerosoles** (`air_quality`): la atribución exacta a Open-Meteo y a Copernicus (CAMS) va en
  `source.attribution`.
- **Precios** (`price_es_eur_per_mwh` y los ingresos): «Fuente: OMIE (<https://www.omie.es/>)».

La licencia de los resultados calculados por el proyecto no está fijada todavía
(`docs/OPEN_QUESTIONS.md`). Cita el proyecto con
[`CITATION.cff`](https://github.com/Alfonsomongee/central-fv-bess/blob/main/CITATION.cff) e indica
siempre que la planta es ficticia.
