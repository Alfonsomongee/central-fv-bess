# Arquitectura

## 1. Vista general

```mermaid
flowchart LR
  DATA["data/ (git)<br/>registro · activos · topología · meteorología · precios"] --> ENGINE
  SCHEMA["packages/schema<br/>JSON Schema → tipos TS y pydantic"] --> ENGINE
  SCHEMA --> WEB
  ENGINE["engine/ (Python, vega)<br/>FV → BESS → PPC → red → dinámica · mercado"] --> RUNS["apps/web/public/runs<br/>día, año, eventos y estudios (git)"]
  ENGINE -->|daily-run.yml| LIVE["rama live-runs<br/>ayer, hoy, mañana e histórico"]
  LIVE -->|opcional| SUPA["Supabase<br/>daily_ledger"]
  RUNS --> WEB["apps/web<br/>escena 3D · operación · año"]
  LIVE --> WEB
  SUPA -.-> WEB
```

El motor calcula por lotes y publica ficheros; la web los lee y los reproduce con su propio reloj de
simulación. No hay ningún servidor propio en marcha. Dos orígenes:
- **Publicado con la web**: el día de referencia, el año, los eventos y los estudios. Cambia con un commit.
- **Días reales**: la rama `live-runs`, que se reescribe varias veces al día (§8 y `docs/LIVE_DATA.md`).

El modo **en vivo** (motor a paso fijo con consignas del visitante por WebSocket) es la actualización 6
de la hoja de ruta y no está empezado. Su diseño está en §4.4 y §6.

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
- **Tiempo**: UTC. Paso de simulación: 15 min en el día, el año y el mercado (coincide con la unidad de
  programación del mercado diario europeo desde el 01-10-2025) y milisegundos en la dinámica RMS. Cada
  run declara su paso.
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

| Dato | Dónde | Formato |
|---|---|---|
| Registro, activos, topología | git (`data/`) | YAML validado por JSON Schema |
| Día de referencia, año, eventos y estudios | git (`apps/web/public/runs/`) | Parquet (zstd) con su manifiesto JSON, o JSON |
| Días reales, su histórico, el registro diario y las previsiones archivadas | rama `live-runs` | igual, con índice; contrato en `docs/LIVE_DATA.md` |
| Copia consultable del registro diario | Supabase, tabla `public.daily_ledger` (ADR 0025) | columnas de `supabase/migrations/`; la web cae al fichero de `live-runs` si no responde |

El manifiesto de cada run lleva lo que hace falta para repetirlo: `engine_version`, `registry_hash`,
`topology_hash`, `seed` y la procedencia de la meteorología y del precio. Las series no van a Postgres:
un año a 15 min son 35.040 instantes por señal, y el plan gratuito de Supabase da 500 MB.

### 4.4 Tablas del modo en vivo (diseño, sin crear)

Solo harían falta con la actualización 6. Ninguna migración las crea.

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

**Seguridad (obligatorio en toda migración)**: Row Level Security activada en todas las tablas.
`daily_ledger` se lee sin identificarse y solo la escribe la clave de servicio, desde el motor (nunca en
el cliente). Las tablas del modo en vivo solo darían lectura anónima de lo publicado. Claves en
variables de entorno del proveedor; `.env` fuera de git.

## 5. Motor de simulación (`engine/vega`)

### 5.1 Meteorología
- Open-Meteo para el día de referencia (ERA5) y para el año real (ERA5 e IFS); PVGIS (JRC) para los contrastes de la
  parte fotovoltaica.
- Guardar fichero, URL, fecha de descarga y licencia en `data/weather/`.
- Días reales diarios (ADR 0014, `vega.data.live_weather`, `vega.sim.real_day`): ayer con
  irradiancia de la Satellite Radiation API de Open-Meteo y temperatura y viento del Forecast API;
  mañana con el Forecast API. No se guardan en git: la procedencia va en cada manifest.
- La irradiancia satelital se pide a su paso nativo de 10 min y se pasa a cuartos con la misma energía
  (`vega.data.satellite_native`, ADR 0047). Si esa respuesta no sirve, el día usa la horaria. Un día ya
  cerrado con la horaria se rehace con ella (`vega.sim.ledger.satellite_resolution_for`).
- Aire del día (nubes por altura, viento, humedad, visibilidad, lluvia, polvo y aerosoles) y subastas
  intradiarias: `vega.sim.day_context` los escribe aparte, en `<día>.context.json`. El modelo no los lee.

### 5.2 FV (pvlib)
- Seguidor 1 eje con backtracking (`pvlib.tracking.singleaxis`, GCR del layout).
- Irradiancia en plano: Perez; bifacial con `pvlib.bifacial.infinite_sheds`.
- Temperatura de célula: Faiman.
- DC: modelo PVWatts con coeficiente de temperatura, término de baja irradiancia de Huld (ADR 0018) y
  pérdidas desglosadas (suciedad, desajuste, cableado, disponibilidad).
- Inversor: rendimiento PVWatts y **recorte** a la potencia AC nominal.
- Pérdidas de transformadores y red de media tensión: las calcula pandapower con la topología (§5.5).
- **Salida**: ángulo de los seguidores (alimenta la escena 3D), potencia disponible en AC y en DC.

### 5.3 BESS
- Energía: `dE/dt = −p_dc`, con `η_ch` y `η_dis` iguales a la raíz del rendimiento AC-AC del registro,
  más un consumo de auxiliares en espera y otro proporcional a la potencia.
- Límites de carga y de potencia. Avisa si la celda pasa de su temperatura de alarma, pero no baja la
  potencia: en ningún cálculo publicado se acerca a ella.
- Térmica: un nodo RC con coeficientes ilustrativos (OPEN_QUESTIONS).
- Degradación: proyección a 10 años con el modelo LFP de NREL BLAST-Lite (ADR 0023), fuera del despacho.

### 5.4 PPC (Power Plant Controller)
Régimen cuasiestático, un punto por paso; sin red también se puede probar.
- Restricción de acceso: `p_poi_mw ≤ poi.access_capacity_mw` en régimen permanente.
- La batería carga solo de la fotovoltaica por defecto y los convertidores no pasan de su potencia aparente.
- Rampa de subida opcional en el punto de conexión.
- Q: control de tensión V-Q con estatismo (ADR 0007), dentro de `±Q_max`.
- La respuesta a la frecuencia no está aquí: pertenece a la dinámica (§5.6).

### 5.5 Red y subestación (pandapower)
- Topología de planta desde `data/topology/plant.yaml`.
- Red externa: equivalente Thevenin en 220 kV parametrizado por SCR y X/R (red normal / débil).
- **Subestación vecina** (actualización 4, sin empezar): segundo nudo de 220 kV con cargas y otra
  generación ficticias, unido por línea, para que el PPC reciba consignas de tensión y vea maniobras.
- Flujo de cargas por paso cuasiestático; cortocircuito IEC 60909 para dimensionado.

### 5.6 Dinámica RMS (`vega.dynamics`)
No se escribe un simulador dinámico propio. Se usa **ANDES** (Python, código abierto, extra `dynamics`
por su licencia, ADR 0028), con los modelos genéricos que se emplean en estudios de conexión:
- **BESS grid-forming**: `REGF2` (VSM) con `PLL2`.
- **BESS grid-following** (contraste): `REGCP1` + `REECA1` con `PLL1`.
- **Red**: un generador síncrono equivalente (`GENROU` + `TGOV1` + `SEXS`) que fija la inercia y la
  frecuencia, detrás de la impedancia que da el SCR del registro.
- **Eventos**: pérdida de generación con red fuerte y débil (ADR 0011 y 0019) y hueco de tensión, solo
  con la batería que sigue a la red (ADR 0030).

La fotovoltaica no participa en estos eventos. Trabajo propio que sí se hace: ajuste de parámetros a los
rangos de la ET-GFM de REE, escenarios, extracción de señales y tests de validación (VALIDATION §2.4).

Límites declarados en la UI: modelo RMS (fasorial), paso típico 1–10 ms en ANDES pero sin
transitorios electromagnéticos; el salto de fase se representa como cambio de ángulo en el
equivalente de red y se observa la respuesta fasorial. Si ANDES no cubre algo, se documenta en un
ADR antes de escribir un modelo propio.

### 5.7 Mercado
- Precios: mercado diario de OMIE, a 15 min desde octubre de 2025. Sin servicios de ajuste: el
  cliente de e·sios está aplazado.
- Subastas intradiarias (`vega.data.omie_intraday`, ADR 0047): solo su precio y su diferencia con el
  diario en los días cerrados. La planta no participa en ellas y ningún ingreso las usa.
- Optimizador de arbitraje (`vega.market.arbitrage`): MILP en HiGHS, a través de
  `scipy.optimize.milp`, con horizonte de 24 h en un día y de 48 h en el año, coste de ciclado y el
  acceso compartido con la FV.
- Estrategias que se comparan (`vega.market.ems`, ADR 0024): solo FV, reglas fijas, predictiva con la
  previsión del día anterior y óptimo con todo conocido. De cada una se da de dónde sale lo que añade
  (ADR 0042).
- Estudios sobre el año: precio capturado (ADR 0038), tamaño de la batería (ADR 0039), restricciones de
  red (ADR 0029) y control de tensión (ADR 0031).

### 5.8 Escenarios
Lo que se publica es un cálculo del motor con su fecha, su meteorología y sus parámetros, nunca una
curva guionizada. De los 12 escenarios de la v0 (M1–M12) se han rehecho los que la web usa: el día
extremo, los días reales, el año, la pérdida de generación (red fuerte y débil) y el hueco de tensión.
Los demás no tienen comando ni fecha.

### 5.9 Línea de órdenes y comprobaciones

`python -m vega <comando>` (`vega/cli/`, una familia por módulo). Cada comando carga sus dependencias
al ejecutarse, y los valores por defecto (rutas y fechas) están en `vega/defaults.py`.

| Comando | Qué hace | Salida |
|---|---|---|
| `registry check`, `topology check`, `assets check` | Validan los datos declarados | 0 bien · 1 con problemas |
| `verify` | Comprueba `apps/web/public` sin escribir: contratos, hashes del registro, de la topología y de los parámetros de cada estudio, Parquet frente a manifiesto, programas de la portada frente a su día, y cifras que comparten `year`, `year-raster`, `capture_prices` y `bess_sensitivity`. Los ficheros exportados se generan de nuevo en memoria y se comparan | 0 bien · 1 con problemas |
| `verify --live-dir DIR` | Lo mismo con una copia de la rama `live-runs`, incluido su histórico | 0 bien · 1 con problemas |
| `doctor` | Dice qué puede ejecutar esta máquina: Python, dependencias, HiGHS, extras y qué claves hay, sin enseñarlas | 0 si se puede simular · 1 si falta algo necesario |
| `run launch-day`, `annual`, `run event`, `dip` | Día de referencia con los programas de la portada (`runs/<día>.hold-plans.json`, ADR 0049), año real, pérdida de generación y hueco de tensión | 0 · 1 si algo falla |
| `raster` | Escribe el año publicado por cuartos de hora, `runs/year-raster.*` (ADR 0047). Va después de `annual` | 0 · 1, sin escribir nada, si el año recalculado no es el publicado |
| `capture`, `sensitivity`, `erni`, `volt` | Estudios sobre el año (§5.7) | 0 · 1 si algo falla |
| `… export` | Regenera los JSON que lee la web a partir de `data/` | 0 · 1 si algo falla |
| `run real-days` | Publica los días reales (§8) | 0 · 1 si no hay ningún día · 3 si no puede leer el histórico |
| `run backfill` | Rellena días del histórico (ADR 0044) | 0 · 1 si algún día queda incompleto · 3 si no puede leer el histórico |

Un argumento mal escrito sale siempre con 2. Los comandos `check`, `verify` y `doctor` aceptan
`--json`: `ok` más la lista de problemas (en `doctor`, la de comprobaciones). Otra versión del motor en un fichero
publicado es un aviso, no un error: publicar una versión no cambia las cifras por sí solo.

## 6. API del motor (`apps/engine-api`): sin implementar

La carpeta no existe. Es el diseño del modo en vivo (actualización 6); hoy la web no necesita servidor.

- `GET /runs`, `GET /runs/{id}`, `GET /runs/{id}/signals?names=...&from=&to=&decimate=`
- `POST /runs` (lanza run batch; protegido)
- `WS /live`: mensajes `{t, signals: {id: value}, events: [...]}` a 10 Hz para la UI;
  entrada `{command: {...}}` validada contra límites del PPC antes de aplicarse.
- Esquemas de mensajes en `packages/schema`; la web y el motor comparten tipos generados.

## 7. Web (`apps/web`)

### 7.1 Escena 3D (ADR 0046)
- Escala real (1 u = 1 m), origen en el POI, eje +Z al norte y +X al oeste (`scene/frame.ts`, con test).
- `src/stage/` es un escenario imperativo de three.js (`three/webgpu`, sombreadores en TSL), sin React Three Fiber. Con WebGPU
  o, si no lo hay, WebGL2, con el mismo código. El alias `three` → `three/webgpu` de `vite.config.ts` evita dos copias.
- `Director.ts` tiene **un lienzo para toda la visita**: las páginas lo adoptan y lo sueltan. Dibuja solo si algo cambia y se
  para con la pestaña oculta. Lo que la escena sabe del día le llega de los datos; ella no calcula dominio.
- **Campo**: instancias de cuatro números por seguidor, con tres niveles de detalle, y a lo lejos una lámina con la cobertura
  exacta de las filas. El número y el sitio de los seguidores salen de `layout.json`; el ángulo, del run.
- **Luz**: tablas de dispersión calculadas al arrancar, sol del run, luna y estrellas de `stage/sky/`. Las nubes son
  volumétricas y se dibujan por franjas en un mapa del cielo. Las sombras entre filas se calculan en forma cerrada; las
  de los equipos, con un mapa de sombras.
- **Lugar** (`public/place/`, `docs/place/README.md`): relieve, texturas, encinas y estrellas.
- **Equipos** (`public/assets/`): Blender con scripts versionados (ADR 0003), glTF 2.0 con Meshopt.
- **Final**: desenfoque solo en el primer plano de la película, halo, corrección nocturna del ojo (Purkinje), AgX.
- **Cámara**: `stage/camera/` guarda el guion, las trayectorias de quinto grado y la altura libre sobre los equipos.
- `?render=clean` deja la escena sin interfaz para los vídeos de campaña (`scripts/campaign/`). En `/`, con `t=` y `suelta=`, da
  los fotogramas de la portada.

### 7.2 HMI / SCADA
- Una sola pantalla en el lanzamiento (PRODUCT §7): unifilar simplificado, 4 tendencias y lista de
  eventos, sincronizada con la línea de tiempo de la escena. Sin pantallas de detalle por área.
- La primera pantalla lleva la escena de esa hora y el unifilar; las subastas y el aire salen de `<día>.context.json`.
- Unifilar generado desde la topología con símbolos IEC 60617; estado de interruptores y flujos.
- Tendencias con uPlot y su tabla hora a hora; eventos con prioridad en lista cronológica. No hay
  reconocimiento de alarmas: lo que se ve es un día ya calculado, no una sala en servicio.

### 7.3 Presupuesto de rendimiento
- Objetivo: 60 fps a 1080p en GPU integrada reciente; ≥ 30 fps en móvil de gama media o caída a
  vídeo. Póster visible < 1,5 s; escena interactiva < 6 s en 4G. Carga antes del primer fotograma
  interactivo ≤ 6 MB comprimido en móvil y ≤ 12 MB en escritorio; el resto en streaming.
- En CI se controlan solo métricas deterministas: draw calls (≤ 300), triángulos visibles por
  vista de cámara predefinida, tamaño de bundle y de assets, `gltf-validator` sin errores.
  Los fps en CI (GPU por software) no son fiables y no se usan como criterio.
- Los fps se miden a mano en el portátil de referencia del autor antes de cada tag y se anotan en
  el devlog.
- Arranque: el texto, las cifras y la gráfica salen en cuanto llega el día, sin esperar al 3D. La escena aparece con el campo, el
  cielo y los equipos; las encinas, la hierba y las texturas finas llegan después sin parar el dibujo.
- Calidad: cuatro niveles (`stage/levels.ts`). `Governor.ts` mide el tiempo de fotograma, adapta la resolución y, si no
  basta, pide al `Director` un nivel menos; por debajo del último, vídeo. Con la tarjeta gráfica perdida, la escena se rehace una vez.
- Con la escena ya en pantalla se lee por adelantado `year.json`, que usa el cierre, en un momento de
  inactividad y nunca si el navegador pide ahorrar datos.

### 7.4 Relato, estado y móvil
- Los capítulos son datos (`apps/web/src/story/chapters.<lang>.json`): título, texto ≤ 2 frases,
  clave del número protagonista (señal del run o del registro), hora, preset de cámara, capas.
  Cambiar el relato no exige tocar código.
- Estado de la vista en la URL (`paso`, `anexo`, `t`, `eq`, `day`, idioma) con `history.replaceState`; cargar una URL
  reconstruye exactamente esa vista.
- Capacidad al arrancar (`scene/capability.ts`): sin WebGL2 o con un renderizador por software, vídeo; si no, el nivel sale de
  la tarjeta y la memoria que declara el navegador. `?quality=` y `?gpu=webgl` lo fuerzan.
- Cambio de página con View Transitions (`pageTurn.ts`): la escena se queda y el foco va al título.
- Portada (`src/cover/`, ADR 0049): `gesture.ts` es la máquina de estados del gesto, sin React ni reloj propio; `holdPlans.ts` lee los
  programas del motor (`runs/<día>.hold-plans.json`) y `frames.ts`, los fotogramas. Estos son WebP de la propia escena reunidos en
  tres paquetes por formato (`public/media/cover/`), de grueso a fino: con el primero ya se juega el día entero. La lista está en
  `frameList.ts`, que comparten la web y `pnpm render:video --only=cover --gpu`. `/?suelta=HH:MM` abre un día cerrado.
- La portada no pide la escena hasta que se cierra un día o se pide la película; con ahorro de datos, solo si se pide.
- Película (`src/cinema/`): el guion ata plano, hora, cifra y subtítulo (`docs/GUION_PLANOS.md`).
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
- Supabase: un proyecto, solo para `daily_ledger`; cambios solo con migraciones de `supabase/migrations`,
  que aplica el autor. Es opcional: sin él, la web y la publicación siguen funcionando.
- Secretos (clave de servicio de Supabase y claves de los clientes de contraste) en GitHub Secrets.

### 8.1 Cabeceras de seguridad y caché (`apps/web/vercel.json`)
La compilación escribe un HTML por cada ruta canónica (`index.html`, `en.html`, `planta.html`, `en/planta.html`…) con su idioma, título, descripción, Open Graph, canónica y `hreflang`, y con un armazón de texto (nombre de la planta, aviso de planta ficticia, título y descripción, sin ninguna cifra) que React sustituye al montar. Lo hace `src/build/routeHtml.tsx` a partir de `src/siteConfig.ts` y de los textos de la web. Ese HTML no precarga los datos: se probó, y con red lenta retrasaba la hoja de estilo y con ella la primera pintura. La portada es la excepción: lleva su primera imagen en el HTML y precarga sus programas, que ocupan 5 kB comprimidos.

Cada ruta conocida se reescribe a su archivo, y cada alias (`/sala-de-control`, `/un-ano`) al de su ruta canónica. No hay regla general y `trailingSlash` queda en `false`, de modo que cualquier ruta inexistente sirve el archivo estático `404.html` con código HTTP 404 real. Una ruta nueva va en `CANONICAL_PATHS` y en `vercel.json`: `src/vercelConfig.test.ts` comprueba que coinciden.

Los textos de las páginas que se cargan aparte están en `src/i18n/pages.<lang>.json` (`usePageMessages`); los de la barra, la portada, el recorrido y los errores, en `src/i18n/<lang>.json`, que va en la entrada.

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
| Web | Vite 7 (Rollup y esbuild en WASM; ADR 0008), React 19, TypeScript estricto, three.js (WebGPU y WebGL2, TSL; ADR 0046), Zustand, uPlot |
| Assets | Blender con scripts versionados y gltf-transform → glTF 2.0 (Meshopt), `gltf-validator` (ADR 0003 y 0048) |
| Motor | numpy, scipy (HiGHS a través de `scipy.optimize.milp`), pvlib, pandapower, pint, pydantic v2; ANDES como extra `dynamics` |
| API | Ninguna; FastAPI + WebSocket para el modo en vivo (§6) |
| Datos | Parquet (pyarrow) en git y en `live-runs`; Supabase (Postgres) opcional |
| Calidad | Vitest, Playwright, pytest + hypothesis, ruff, mypy, ESLint |
| CI/CD | GitHub Actions, Vercel |

Versiones exactas solo en los lockfiles (`pnpm-lock.yaml`, `uv.lock`); nunca en la documentación.
Renderizado WebGPU con respaldo WebGL2 desde el mismo código (ADR 0046).
