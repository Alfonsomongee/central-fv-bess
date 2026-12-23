# Arquitectura

## 1. Vista general

```
           ┌──────────────── data/ (git) ────────────────┐
           │ registry/*.yaml  assets/  topology/  weather/│
           └───────┬──────────────────────────┬──────────┘
                   │ carga + valida            │ genera
                   ▼                           ▼
   ┌───────────────────────────┐     ┌──────────────────────┐
   │ engine/ (Python, `vega`)  │     │ packages/schema      │
   │  weather → pv → bess →    │     │  JSON Schema →       │
   │  ppc → grid → dynamics    │     │  tipos TS + pydantic │
   │  market (optimizador)     │     └──────────┬───────────┘
   └───────┬───────────┬───────┘                │
     batch │           │ en vivo                │
           ▼           ▼                        ▼
   ┌──────────────┐  ┌──────────────────┐  ┌──────────────────────────┐
   │ Supabase     │◄─┤ apps/engine-api  │─►│ apps/web                 │
   │ sim_run,     │  │ FastAPI + WS     │  │ escena 3D · HMI · cine   │
   │ timeseries,  │  └──────────────────┘  │ (lee runs o stream WS)   │
   │ events       │────────────────────────►                          │
   └──────────────┘        REST/Realtime   └──────────────────────────┘
```

Dos modos de funcionamiento:
- **Replay** (por defecto, coste cero): el motor ejecuta runs en batch (un día, un año, un
  escenario); se guardan en Supabase y como JSON/Parquet estático versionado para la web. La web
  reproduce el run con su reloj de simulación. Es lo que se publica.
- **Live** (actualización 6): el motor corre en Railway/Fly a paso fijo y emite estado por WebSocket. El
  usuario puede mover consignas (P, Q, V, f del PPC; maniobras en la subestación) y ver la respuesta.

## 2. Planta de referencia

Diseño fijado en `docs/adr/0001-planta-de-referencia.md` y `docs/adr/0002-emplazamiento-y-dimensionado.md`
(contrastado con hibridaciones reales en España y Extremadura en 2025–2026). Resumen:

| Bloque | Valor v1 | kind / estado |
|---|---|---|
| Acceso en POI | 120 MW compartido FV + BESS, 220 kV | normative (RD 1183/2020, verificar apartado) |
| FV DC / AC | 162 MWp / 120 MW (DC/AC 1,35) | design |
| Módulos | Bifacial TOPCon 620–720 Wp; bifacialidad efectiva ≠ nominal | design |
| Seguidores | 1P, un eje N-S, backtracking (2P como variante) | design |
| Inversores FV | String, S/P ≥ 1,1, ~20 estaciones MT de ~6,6 MVA (número exacto lo calcula `vega.pv.layout`) | design, verificar requisito de Q |
| BESS | 96 MW / 384 MWh (4 h), LFP, acoplado en AC, grid-forming | design (ADR 0002) |
| Contenedor | AC-block 20 ft, 1,5 MW / 6,0 MWh | design (clase de producto real) |
| Bloques BESS | 16 × 4 contenedores (64); skid MT 0,69/30 kV ~6,6 MVA por bloque | design (ADR 0002) |
| Colectora MT | 30 kV | design |
| Subestación | 30/220 kV, trafo 150 MVA, GIS 30 kV, AIS 220 kV | design |
| PPC | Híbrido: limita FV + BESS en el POI; consignas P, Q/V, f | design |
| Ubicación | Término de Mérida (Badajoz), Vega del Guadiana; meteorología en 38,92° N, 6,34° O; sin usar la parcela de ninguna planta real | design (ADR 0002) |
| DC/DC en campo FV | Eliminados (la v0 los tenía sin batería en el lado DC) | ADR 0001 |

## 3. Convenios (únicos y obligatorios)

- **Signos**: P > 0 inyectada hacia la red. `p_bess_mw > 0` en descarga y `< 0` en carga.
  Q > 0 = inyección de reactiva (comportamiento capacitivo visto desde la red).
- **Base por unidad**: S_base = 150 MVA (trafo principal) para el modelo de planta; V_base = tensión
  nominal del nudo. El equivalente de red usa su propia base, documentada.
- **Tiempo**: UTC. Paso de simulación: 15 min (anual/mercado; coincide con la unidad de
  programación de 15 min del mercado diario europeo desde el 01-10-2025), 1 s (operación cuasiestática),
  10 ms (dinámica RMS). Cada run declara su paso.
- **Unidades**: SI y unidades de sector (MW, MWh, Mvar, kV, pu, °C, €/MWh). Sufijo obligatorio.

## 4. Modelo de datos

### 4.1 Registro de parámetros (git, `data/registry/*.yaml`)
```yaml
bess.container_power_mw:
  value: 1.5
  unit: MW
  kind: design            # normative | market | design | illustrative
  source: "Clase de producto AC-block 20 ft, mercado europeo 2026"
  source_url: null
  cites: []              # ids de data/bibliography/references.yaml (ADR 0033)
  locator: null          # artículo, apartado, tabla, página o línea de la obra citada
  rationale: "AC-block de 20 ft de la clase 6,0–6,25 MWh a 4 h (ADR 0001)"
  typical_range: null     # [min, max] de la clase de producto, si se conoce
  decided_in: ADR-0001    # decidido en una ADR no significa verificado
  verified: false
  verified_on: null
  verified_by: null
  legacy_key: container_power_mw
```
Estructura: `packages/schema/registry.schema.json` (de él salen los tipos TS y los modelos
pydantic con `pnpm schema:gen`). `vega registry check` añade lo que el JSON Schema no expresa: la
unidad debe coincidir con el sufijo de la clave (`engine/vega/registry/units.py`), `verified: true`
exige `source_url`, `verified_on` y `verified_by` (y `locator` si es normativo), un valor
`illustrative` no puede estar verificado y exige `rationale`, `normative` y `market` exigen
`source_url`, `cites` y `locator`, cada id de `cites` existe en la bibliografía, una norma con texto
consolidado se enlaza a `buscar/act.php` (con ancla de bloque cuando el localizador señala uno),
`design` exige `decided_in` o `source_url`, `decided_in` debe existir en `docs/adr/`, y no hay
claves duplicadas. Imprime el `registry_hash` que cada run guarda: sha256 de clave, valor y unidad
de cada parámetro, sin los metadatos de procedencia (ADR 0033).

La bibliografía (`data/bibliography/references.yaml`, esquema
`packages/schema/bibliography.schema.json`) tiene una entrada por obra y se formatea en estilo IEEE
con `vega.bibliography.ieee`. Su `verified` dice que los datos bibliográficos se cotejaron con
`verified_against` (Crossref, API del BOE, arXiv o la página); no que la obra sostenga una cifra.

### 4.2 Activos y topología (git)
- `data/assets/equipment.yaml`: `id` (legacy), `rds` (IEC 81346), `category`, `parent`,
  `name_es/en`, `role_es/en`, `voltage_level`, `spec_refs` (claves del registro), `topology_refs`
  (elementos de `plant.yaml` que lo modelan), `model3d` (nodo glTF), `camera_preset`. Esquema en
  `packages/schema/equipment.schema.json`; `vega assets check` comprueba referencias, padres y que
  los textos de función no lleven cifras (la ficha las toma de `spec_refs`). `vega assets export`
  lo publica para la web en `apps/web/public/equipment/equipment.json`, con el `registry_hash`.
- `data/topology/plant.yaml`: nodos (barras) y ramas (cables, trafos, interruptores) con parámetros
  eléctricos referenciados al registro. **De aquí salen el unifilar SVG y la red pandapower.**
  Un solo origen: si el unifilar y el cálculo discrepan, el bug está en el generador.

### 4.3 Dónde vive cada dato

Regla de tamaño: una serie anual a 15 min tiene 35.040 instantes; con ~500 señales son ~17,5 M de
valores por run. Eso no cabe en Postgres del plan gratuito de Supabase (500 MB por proyecto) ni
tiene sentido allí. Por tanto:

| Dato | Dónde | Formato |
|---|---|---|
| Registro, activos, topología | git (`data/`) | YAML validado por JSON Schema |
| Metadatos de runs, KPIs, eventos, consignas | Postgres (Supabase) | tablas abajo |
| Series temporales de cada run | Supabase Storage (o `apps/web/public/runs/` si es un run publicado) | Parquet, columnas por señal, compresión zstd |
| Estado en vivo (actualización 6) | WebSocket / Supabase Realtime | mensajes efímeros, no se persisten salvo eventos |

```sql
create table sim_run (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  scenario text not null,              -- 'M1'..'M12', 'annual', 'custom'
  t_start timestamptz not null,
  t_end timestamptz not null,
  step_ms integer not null,
  engine_version text not null,        -- git describe del motor
  registry_hash text not null,         -- sha256 de data/registry
  weather_source text not null,
  seed bigint not null,
  params jsonb not null,               -- overrides del escenario
  series_uri text not null,            -- ruta al Parquet
  summary jsonb,                       -- KPIs: energía, ciclos, ingresos, PR...
  published boolean not null default false
);

create table event (                   -- alarmas y eventos, filosofía ISA-18.2
  id bigserial primary key,
  run_id uuid not null references sim_run(id) on delete cascade,
  ts timestamptz not null,
  asset_id text not null,
  priority smallint not null check (priority between 1 and 4),
  code text not null,
  message_es text not null,
  message_en text not null,
  state text not null check (state in ('active','acked','cleared'))
);

create table command (                 -- consignas y maniobras (modo live)
  id bigserial primary key,
  run_id uuid references sim_run(id),
  ts timestamptz not null,
  source text not null check (source in ('user','tso','ppc','scenario')),
  target text not null,
  name text not null,                  -- 'p_set_mw', 'q_set_mvar', 'breaker_open'...
  value double precision,
  accepted boolean not null,
  reason text
);
```

**Seguridad (obligatorio desde la primera migración)**: Row Level Security activada en todas las
tablas; lectura anónima solo de `sim_run` y `event` con `published = true`; escritura solo con la
clave de servicio desde el motor (nunca en el cliente). Bucket de Storage público solo para runs
publicados. Claves en variables de entorno del proveedor; `.env` fuera de git.

## 5. Motor de simulación (`engine/vega`)

### 5.1 Meteorología
- PVGIS TMY (JRC) para el año tipo; Open-Meteo histórico para días concretos (p. ej. 28-04-2025).
- Guardar fichero, URL, fecha de descarga y licencia en `data/weather/`.
- Días reales diarios (ADR 0014, `vega.data.live_weather`, `vega.sim.real_day`): ayer con
  irradiancia de la Satellite Radiation API de Open-Meteo y temperatura y viento del Forecast API;
  mañana con el Forecast API. No se guardan en git: la procedencia va en cada manifest.

### 5.2 FV (pvlib)
- Seguidor 1 eje con backtracking (`pvlib.tracking.singleaxis`, GCR del layout).
- Irradiancia en plano: Perez; bifacial con `pvlib.bifacial.infinite_sheds`.
- Temperatura de célula: Faiman o SAPM con parámetros de vidrio-vidrio.
- DC: modelo PVWatts con coeficiente de temperatura y pérdidas DC desglosadas (mismatch, cableado,
  suciedad, LID/LeTID, degradación anual).
- Inversor: curva de rendimiento (CEC o ADR) + **clipping** a la potencia AC nominal.
- Pérdidas en trafo MVPS, red de MT y trafo principal (cobre + hierro) a partir de la topología.
- **Salida**: ángulo de cada seguidor (alimenta la escena 3D), P/Q por MVPS, potencia recortable.

### 5.3 BESS
- Energía: `dE/dt = −p_dc`, con `η_ch`, `η_dis` separados (RTE AC-AC del registro), consumo
  auxiliar (HVAC) dependiente de temperatura ambiente y potencia.
- Límites: SoC_min/SoC_max, curva P(SoC) y derating térmico.
- Térmica: modelo RC de primer orden por contenedor (celda ↔ refrigerante ↔ ambiente).
- Degradación: modelo semiempírico LFP calendario + ciclo (conteo rainflow), con fuente citada.
- BMS: estados (normal, derating, alarma, disparo), equilibrado entre bloques.

### 5.4 PPC (Power Plant Controller)
Jerarquía: TSO/REE → PPC (100 ms) → controladores de bloque (PCS/inversores) → equipos.
- Restricción de acceso: `p_poi_mw ≤ 120` en régimen permanente (verificar RD 1183/2020).
- Reparto FV/BESS por prioridad configurable (autoconsumo de excedentes, arbitraje, reserva).
- Rampas: límite MW/min parametrizado.
- Q: modos consigna Q, factor de potencia y control de tensión V-Q con estatismo (requisitos de
  control de tensión vigentes: verificar referencia exacta del P.O. aplicable).
- f: respuesta P-f con banda muerta y estatismo (FSM/LFSM), y emulación de inercia en GFM.
- Implementación como sistema de bloques discretos con estados explícitos; testeable sin red.

### 5.5 Red y subestación (pandapower)
- Topología de planta desde `data/topology/plant.yaml`.
- Red externa: equivalente Thevenin en 220 kV parametrizado por SCR y X/R (red normal / débil).
- **Subestación vecina** (actualización 4): segundo nudo 220 kV con cargas y otra generación ficticias,
  unido por línea; permite que el PPC reciba consignas de tensión y vea el efecto de maniobras.
- Flujo de cargas por paso cuasiestático; cortocircuito IEC 60909 para dimensionado.

### 5.6 Dinámica RMS (`vega.dynamics`)
No se escribe un simulador dinámico propio. Se usa **ANDES** (Python, código abierto), que implementa
los modelos genéricos de segunda generación usados en estudios de conexión de renovables:
- **FV**: `REGCA1` + `REECA1` (convertidor y control eléctrico), agregado por circuito de MT.
- **PPC**: `REPCA1` (control de planta: P, Q/V, f) como base; la lógica de reparto FV/BESS y el
  límite de 120 MW se implementan en `vega.ppc` y se acoplan como consignas.
- **BESS grid-forming**: `REGF2` (VSM) o `REGCV1`; `REGF1` (droop) como variante de comparación.
- **BESS grid-following** (contraste en M8/M9): `REGCP1` con PLL.
- **Red**: equivalente de Thevenin en 220 kV con SCR y X/R del registro, más un sistema reducido
  con un generador síncrono equivalente (`GENROU`) que fija inercia y frecuencia del sistema.
- Topología generada desde `data/topology/plant.yaml` (la misma que usa pandapower).

Trabajo propio que sí se hace: ajuste de parámetros a los rangos de la ET-GFM de REE (una vez
verificados), escenarios, extracción de señales y tests de validación (VALIDATION §2.4).

Límites declarados en la UI: modelo RMS (fasorial), paso típico 1–10 ms en ANDES pero sin
transitorios electromagnéticos; el salto de fase se representa como cambio de ángulo en el
equivalente de red y se observa la respuesta fasorial. Si ANDES no cubre algo, se documenta en un
ADR antes de escribir un modelo propio.

### 5.7 Mercado
- Precios: OMIE (diario e intradiario, resolución de 15 min desde octubre de 2025; antes, horaria)
  y e·sios (REE) para precios y servicios de ajuste. El motor debe manejar ambas resoluciones
  según la fecha simulada.
  Clave API de e·sios en variable de entorno, nunca en el repo.
- Optimizador de arbitraje: MILP en HiGHS con horizonte 24–48 h, coste de degradación
  incluido, restricción de POI compartido con la FV.
- Resultados con precio real del día: ingresos, ciclos, energía recortada evitada.

### 5.8 Escenarios
Los 12 escenarios de la v0 (M1–M12) se reescriben como **configuraciones** del motor
(fecha, meteorología, evento, parámetros de red), no como curvas guionizadas. Si un escenario
no puede calcularse con rigor todavía, se marca `illustrative` en la UI hasta que pueda.

### 5.9 Línea de órdenes y comprobaciones

`python -m vega <comando>` (`vega/cli/`, una familia por módulo). Cada comando carga sus dependencias
al ejecutarse, y los valores por defecto (rutas y fechas) están en `vega/defaults.py`.

| Comando | Qué hace | Salida |
|---|---|---|
| `registry check`, `topology check`, `assets check` | Validan los datos declarados | 0 bien · 1 con problemas |
| `verify` | Comprueba `apps/web/public` sin escribir: contratos, hashes del registro, de la topología y de los parámetros de cada estudio, Parquet frente a manifiesto, y cifras que comparten `year`, `capture_prices` y `bess_sensitivity`. Los ficheros exportados se generan de nuevo en memoria y se comparan | 0 bien · 1 con problemas |
| `verify --live-dir DIR` | Lo mismo con una copia de la rama `live-runs`, incluido su histórico | 0 bien · 1 con problemas |
| `doctor` | Dice qué puede ejecutar esta máquina: Python, dependencias, HiGHS, extras y qué claves hay, sin enseñarlas | 0 si se puede simular · 1 si falta algo necesario |
| `run real-days` | Publica los días reales (§8) | 0 · 1 si no hay ningún día · 3 si no puede leer el histórico |
| `run backfill` | Rellena días del histórico (ADR 0044) | 0 · 1 si algún día queda incompleto · 3 si no puede leer el histórico |

Un argumento mal escrito sale siempre con 2. Los comandos `check`, `verify` y `doctor` aceptan
`--json`: `ok` más la lista de problemas (en `doctor`, la de comprobaciones). Otra versión del motor en un fichero
publicado es un aviso, no un error: publicar una versión no cambia las cifras por sí solo.

## 6. API del motor (`apps/engine-api`)

- `GET /runs`, `GET /runs/{id}`, `GET /runs/{id}/signals?names=...&from=&to=&decimate=`
- `POST /runs` (lanza run batch; protegido)
- `WS /live`: mensajes `{t, signals: {id: value}, events: [...]}` a 10 Hz para la UI;
  entrada `{command: {...}}` validada contra límites del PPC antes de aplicarse.
- Esquemas de mensajes en `packages/schema`; la web y el motor comparten tipos generados.

## 7. Web (`apps/web`)

### 7.1 Escena 3D
- Escala real (1 u = 1 m), origen en el POI, eje +Z al norte (documentado en `scene/README.md`).
- Campo FV: `InstancedMesh` por tipo de pieza (módulo, tubo de torsión, poste, motor), LOD en
  3 niveles e impostores a distancia. El número de módulos sale del registro (no se aproxima).
- Rotación de cada fila de seguidores = ángulo de backtracking del run en el instante actual.
- Sol: dirección calculada (pvlib en el run o algoritmo SPA en cliente) para lat/long/hora; luz
  direccional con sombras en cascada (CSM) y cielo físico (Preetham/Hosek o HDRI calibrado).
- Postprocesado sobrio: SMAA o TAA, AO (N8AO/GTAO), bloom solo en emisores reales (indicadores),
  tone mapping AgX o ACES, sin aberración cromática ni viñeteado exagerado.
- Activos 3D producidos por agentes según `docs/adr/0003-activos-3d-con-agentes.md`: generadores
  paramétricos en TypeScript por defecto; scripts `bpy` de Blender ejecutados sin interfaz para las
  piezas protagonistas; MCP de Blender solo para inspección. Dimensiones siempre del registro,
  texturas CC0, sin marcas comerciales, sin modelos de texto a 3D.
- Interacción: selección por raycast → ficha técnica; despiece animado de equipos clave
  (contenedor BESS: racks, HVAC, extinción; MVPS: inversor, trafo, celdas); capas por nivel de
  tensión con el código de colores de DESIGN §2.
- Modo cine: recorridos con curvas Catmull-Rom/Bezier, guion en JSON por escenario, sincronizado
  con el reloj del run.

### 7.2 HMI / SCADA
- Una sola pantalla en el lanzamiento (PRODUCT §7): unifilar simplificado, 4 tendencias y lista de
  eventos, sincronizada con la línea de tiempo de la escena. Sin pantallas de detalle por área.
- Unifilar generado desde la topología con símbolos IEC 60617; estado de interruptores y flujos.
- Tendencias con uPlot; alarmas con prioridad, reconocimiento y lista cronológica.

### 7.3 Presupuesto de rendimiento
- Objetivo: 60 fps a 1080p en GPU integrada reciente; ≥ 30 fps en móvil de gama media o caída a
  vídeo. Póster visible < 1,5 s; escena interactiva < 6 s en 4G. Carga antes del primer fotograma
  interactivo ≤ 6 MB comprimido en móvil y ≤ 12 MB en escritorio; el resto en streaming.
- En CI se controlan solo métricas deterministas: draw calls (≤ 300), triángulos visibles por
  vista de cámara predefinida, tamaño de bundle y de assets, `gltf-validator` sin errores.
  Los fps en CI (GPU por software) no son fiables y no se usan como criterio.
- Los fps se miden a mano en el portátil de referencia del autor antes de cada tag y se anotan en
  el devlog.
- Arranque de la escena: el texto, las cifras y la gráfica salen en cuanto llega el día, sin esperar al
  3D; mientras tanto la escena dice que se está cargando. Los sombreadores se compilan con
  `compileAsync`, en los hilos del controlador gráfico, y la planta aparece cuando están listos. Tienen
  que ser los mismos que luego se dibujan: por eso el tipo de sombra se fija al crear el lienzo y se
  compila con los reflejos ya puestos. Con la caché de sombreadores vacía, en el portátil del autor, la
  escena baja de 3,2 s a 1,8 s y el tramo más largo con la página parada, de 1,9 s a 0,7 s.
- Con la escena ya en pantalla se lee por adelantado `year.json`, que usa el cierre, en un momento de
  inactividad y nunca si el navegador pide ahorrar datos.

### 7.4 Relato, estado y móvil
- Los capítulos son datos (`apps/web/src/story/chapters.<lang>.json`): título, texto ≤ 2 frases,
  clave del número protagonista (señal del run o del registro), hora, preset de cámara, capas.
  Cambiar el relato no exige tocar código.
- Estado de la vista en la URL (`cap`, `t`, `eq`, idioma) con `history.replaceState`; cargar una URL
  reconstruye exactamente esa vista.
- Detección de capacidad al arrancar (WebGL2, prueba de 2 s): calidad alta, media o vídeo.
- Vídeo del día y vídeo del post: captura determinista fotograma a fotograma con Playwright desde la
  propia app y montaje con ffmpeg (`pnpm render:video`). El mismo pipeline genera la imagen OG.

## 8. Despliegue y entornos
- `main` → Vercel producción (web estática con runs publicados).
- PR → preview de Vercel.
- `daily-run.yml` → rama de datos `live-runs` (un solo commit, reescrito en cada publicación). Está
  programado cada hora, pero GitHub Actions no garantiza los disparos y en la práctica publica entre
  tres y cinco veces al día: la hora real está en `generated_utc` de `index.json`. Publica `index.json`,
  `{observed,today,scheduled}.{parquet,manifest.json}` (ADR 0014 y 0015) e `history/` (ADR 0025 y
  0037). `scripts/live_runs.py` recupera la publicación anterior y no publica un histórico menor.
  La web los lee de `raw.githubusercontent.com` y solo los ofrece si coinciden `registry_hash` y
  `topology_hash`.
- `live-watch.yml` revisa esa rama cada seis horas (`scripts/live_watch.py`): antigüedad, contratos,
  hashes, días cerrados que faltan e histórico que encoge respecto a la última copia completa que vio.
  El límite de antigüedad es de 24 h: entre el 10 y el 22 de diciembre de 2026 (33 publicaciones) la
  espera más larga fue de 21,6 h. Mantiene una sola incidencia y la cierra cuando se arregla, igual
  que `link-check.yml` y `vigencia.yml` (`scripts/tracked_issue.py`).
- Motor live y Supabase: proyecto `vega-dev` y `vega-prod`; migraciones solo vía `supabase/migrations`.
- Secretos (clave e·sios, Supabase service key) en variables de entorno del proveedor.

### 8.1 Cabeceras de seguridad y caché (`apps/web/vercel.json`)
Las rutas conocidas de la SPA se reescriben explícitamente a `/index.html` y `trailingSlash` queda en `false`, de modo que cualquier ruta inexistente sirve el archivo estático `404.html` con código HTTP 404 real.

| Cabecera | Valor / Regla | Motivo |
|---|---|---|
| `Content-Security-Policy` (`/(.*)`) | `default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self'; worker-src 'self' blob:; connect-src 'self' blob: https://raw.githubusercontent.com https://apidatos.ree.es https://*.supabase.co` | Bloquea scripts de terceros, `'unsafe-inline'` y `'unsafe-eval'` en JS y el encuadre externo. `'wasm-unsafe-eval'` habilita exclusivamente `WebAssembly.instantiate()` para `meshopt_decoder` (`useGLTF` / `@react-three/drei`) sin permitir `eval()` de JS. `'unsafe-inline'` solo se permite en estilos por el estilo crítico inline inicial (`criticalStyle.ts`), `404.html` y posicionamiento React/uPlot. `blob:` y `data:` en `img-src`/`worker-src`/`connect-src` cubren texturas/buffers de `three` (`GLTFLoader`), workers y exportación CSV/JSON (`URL.createObjectURL`). Los orígenes externos permitidos son únicamente `live-runs`, REData (ADR 0016) y Supabase (ADR 0025). |
| `X-Content-Type-Options` (`/(.*)`) | `nosniff` | Impide MIME sniffing en navegadores. |
| `Referrer-Policy` (`/(.*)`) | `strict-origin-when-cross-origin` | En enlaces externos solo envía el origen HTTPS sin query ni ruta. |
| `Permissions-Policy` (`/(.*)`) | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=()` | Deshabilita sensores y APIs de dispositivo que la aplicación no utiliza. |
| `X-Frame-Options` (`/(.*)`) | `DENY` | Defensa en profundidad frente a clickjacking junto a `frame-ancestors 'none'`. |
| `Cache-Control` (`/assets/(.*)\.(js\|css\|woff2)`) | `public, max-age=31536000, immutable` | Solo los paquetes con hash de Vite y la tipografía local autoalojada se cachean de forma inmutable. |
| `Cache-Control` (`/assets/(.*)\.glb`) | `public, max-age=3600, must-revalidate` | Los modelos 3D no llevan hash en el nombre de archivo; se revalidan tras 1 hora. |
| `Cache-Control` (`/runs/*`, `/registry/*`, `/bibliography/*`, `/topology/*`, `/layout/*`, `/equipment/*`, `/validation/*`, `/references/*`) | `public, max-age=0, must-revalidate` | Los datos simulados y catálogos JSON/Parquet se revalidan siempre para evitar mezclas de versión. |
| `Cache-Control` (`/media/*`) | `public, max-age=86400, must-revalidate` | Póster y vídeo de respaldo de WebGL; revalidación diaria. |

## 9. Stack y versiones
| Capa | Tecnología |
|---|---|
| Monorepo | pnpm workspaces (TS) + uv workspace (Python); Node 22 LTS (`.nvmrc`), Python 3.12 |
| Web | Vite 7 (Rollup y esbuild en WASM; ADR 0008), React 19, TypeScript estricto, React Three Fiber + drei, pmndrs/postprocessing, Zustand, uPlot |
| Assets | Generadores paramétricos en TS (three.js + gltf-transform) y scripts `bpy` de Blender (portable, sin interfaz) → glTF 2.0 (Meshopt + KTX2), `gltf-validator`; MCP de Blender opcional |
| Motor | numpy, scipy, pvlib, pandapower, ANDES, pint, pydantic v2, HiGHS (`highspy`) |
| API | FastAPI + WebSocket |
| Datos | Supabase (Postgres + Storage), Parquet (pyarrow) |
| Calidad | Vitest, Playwright, pytest + hypothesis, ruff, mypy, ESLint |
| CI/CD | GitHub Actions, Vercel |

Versiones exactas solo en los lockfiles (`pnpm-lock.yaml`, `uv.lock`); nunca en la documentación.
Renderizado WebGL2; WebGPU se evaluará en un ADR cuando three.js y los navegadores objetivo lo
permitan sin perder compatibilidad.
