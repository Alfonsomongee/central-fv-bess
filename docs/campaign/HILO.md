# Hilo de construcción — Vega del Guadiana

> Licencia: CC BY 4.0 · Formato elegido: **Opción (c) Ambas** (decisión `D11`) — carrusel PDF de 10 páginas (`docs/campaign/hilo/carrusel_vega_construccion.pdf`, `1080×1350`) como síntesis visual + serie de **7 posts secuenciales** (`≤ 1.300` caracteres cada uno, 5 de 7 = `71 %` dedicados a la capa de datos y verificación).
>
> Todo dato, PR, ADR, commit o documento enlazado está verificado en `docs/campaign/CRONOLOGIA.md`, `docs/campaign/RESPALDO.md` y `docs/campaign/FUENTES_CIFRAS.md`. Antes de publicar, sustituye `[URL post lanzamiento]` por el enlace real del post del Día 1.

## Calendario propuesto

| Día | Pieza | Recurso adjunto |
|---|---|---|
| **Día 1** | Post principal de lanzamiento (`POST_LANZAMIENTO.md`) | `dist/campaign/vega_lanzamiento_4x5.mp4` + `portada_4x5.png` |
| **Día 3** | Presentación del carrusel | `docs/campaign/hilo/carrusel_vega_construccion.pdf` (10 págs., `1080×1350`) |
| **Día 5** | Post 1 · Auditoría de la v0 y arranque desde cero | `docs/campaign/hilo/01-auditoria-v0.png` + `01-captura-portada.png` + `01-captura-diseno.png` |
| **Día 8** | Post 2 · Primera fuente real (OMIE + Open-Meteo) y revisión física | `docs/campaign/hilo/02-primera-fuente-omie.png` + `02-captura-mediodia-omie.png` + `02-captura-sala-control.png` |
| **Día 10** | Post 3 · Reloj horario automático y año real de 365 días | `docs/campaign/hilo/03-reloj-horario-365d.png` + `03-captura-operacion.png` + `03-captura-historico-anual.png` |
| **Día 12** | Post 4 · Registro de 259 parámetros, BOE, licencias y ledger | `docs/campaign/hilo/04-registro-boe-licencias.png` + `04-captura-registro-boe.png` + `04-captura-ilustrativos.png` |
| **Día 15** | Post 5 · Traza en dos clics y poda de lo no verificado | `docs/campaign/hilo/05-traza-dos-clics.png` + `05-captura-traza-sourcepanel.png` + `05-captura-bibliografia.png` |
| **Día 17** | Post 6 · 834 pruebas, contraste 3/3 y 2 límites abiertos (`xfail`) | `docs/campaign/hilo/06-validacion-834-pruebas.png` + `06-captura-validacion-pvgis.png` + `06-captura-anexo-rms.png` |
| **Día 19** | Post 7 · Autor frente a agentes de IA, PR `#71` y release `v1.2` | `docs/campaign/hilo/07-agentes-y-relevo.png` + `07-captura-ficha-equipo-3d.png` + `07-captura-fuentes-adrs.png` |

---

## Día 3 · Post de presentación del carrusel PDF (`612` caracteres)

**Adjunto:** `docs/campaign/hilo/carrusel_vega_construccion.pdf` (`10` páginas, `1080×1350`)

```text
Cómo pasó Vega del Guadiana de un HTML suelto a un sistema con 5 fuentes públicas reales, 259 parámetros verificados y 834 pruebas en verde.

Este carrusel resume en 10 páginas los 13 días de construcción (142 PRs, 40 ADRs, 79.843 líneas): qué errores de la v0 obligaron a empezar de cero, qué falló en producción con el cron horario, qué licencias nos hicieron descartar datos y por qué dejamos 2 límites abiertos a la vista.

En los próximos días publicaré la serie completa en 7 entregas, una por etapa.

Vídeo del producto: [URL post lanzamiento]
Código y ADRs: https://github.com/Alfonsomongee/central-fv-bess

#EnergiaSolar #BESS #IngenieriaSoftware #DatosAbiertos
```

### Índice del carrusel PDF (10 páginas, `1080×1350`)

1. **Portada:** De un prototipo HTML a un simulador híbrido auditable (`5 fuentes públicas · 259 parámetros · 2 límites abiertos` · Vega del Guadiana · Planta ficticia · Datos y cálculos reales.)
2. **01 · Auditoría de la v0:** los 4 fallos medidos en `LEGACY_AUDIT.md` → `ADR 0001` arquitectura desde cero (`0` literales en `179` ficheros) y nota `ADR 0006` (`scipy.optimize.milp` y `mypy`).
3. **02 · Datos reales de mercado y meteorología:** día de referencia `26/05/2026` (OMIE + Open-Meteo: `#1 / 47`, `25 / 96` cuartos `≤ 0 €/MWh`, `−0,39` a `167,20 €/MWh`, `984 W/m²`), revisión física `PR #14–#15` (`ADR 0007`) y resultado `56.653 €` vs `11.918 €`.
4. **03 · Motor físico y optimización:** `pvlib 0.16.1`, `pandapower 3.5.6`, `HiGHS (SciPy 1.16)`, `ANDES 2.0.0 (RMS)`, `NREL BLAST-Lite` (`SoH 89,48 %`), `48` referencias IEEE y curva real `REGF2` `49,53 Hz` (`+26,7 MW`) vs `REGCP1` `49,42 Hz`.
5. **04 · Operación automática:** `daily-run.yml` (`25` ejecuciones, `88 %` éxito), serie de `365 d` (`26,08` vs `13,24 M€`), `REData` `5 min` y 3 incidencias en producción (`PR #57`, `PR #119`, `NameError: tempfile`).
6. **05 · Registro de parámetros y licencias:** `259` parámetros (`34` normativos, `22` mercado, `123` diseño, `80` ilustrativos; `56/56` verificados, `BOE-A-2020-8965`), error de contorno del ledger (`PR #72`), frontera GPLv3 (`ADR 0028`) y exclusiones (Energy-Charts; ERNI: `2/12` con cifra, `2` no publicados, `8` pendientes; `0` contrastados con PDF, `ADR 0029`).
7. **06 · Trazabilidad de cifras:** `56.653 €` → `SourcePanel` → `trace.json (d93323f)` → `launch_day.py:415` → `OMIE marginalpdbc` (`L58`, `L90`); `1.779 → 10` bordes en `/como-esta-hecho` (`ADR 0034`); `check_citations.py` (`PR #101`); interior 3D oculto (`PR #93`).
8. **07 · Verificación y contraste externo:** `834` pruebas (`372` Python + `359` Vitest + `103` Playwright CI, `57/57` WCAG AA), `AEMET` (`r = 0,991`), `CAMS` (`r = 0,975`), `PVGIS 5.3 POA` (`+0,48 %`), `ENTSO-E` (`69.935` registros) y `39/40` fallos CI en snapshots visuales.
9. **08 · Límites del modelo:** `xfail #1` PVGIS (`+3,57 % > 3,0 %`, sin coeficientes Huld TOPCon); `xfail #2` GFM en hueco (`REGF2`, `ADR 0030`); `4` parámetros térmicos RC ilustrativos, `8` meses ERNI `pending` y PDF sin contrastar (`2` con cifra, `2` no publicados) y atribución EUMETSAT/Copernicus.
10. **09 · Flujo de trabajo y reproducibilidad:** gobernanza (`AGENTS.md`, `docs/HANDOFF.md`, `PR #6`, `PR #117`), decisiones retenidas (`ADR 0002`, `ADR 0028`, `PR #71`/`ADR 0027` descartado frente a `PR #125`/`ADR 0041`) y release `v1.2` (`web-ekwi.vercel.app`, `DOI 10.5281/zenodo.25417452`).

---

## Día 5 · Post 1 — Auditar y tirar la v0 (`1.162` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/01-auditoria-v0.png` (`1080×1350`) — ficha resumen de los 4 fallos de la v0 y `ADR 0001`/`0006`.
- `docs/campaign/hilo/01-captura-portada.png` (`1440×900`) — captura real de la portada actual (`/`), planta ficticia en Mérida y aviso explícito.
- `docs/campaign/hilo/01-captura-diseno.png` (`1440×900`) — captura real de `/como-esta-hecho#hiw-design` con el diseño dimensionado desde el registro.
**Fuentes verificadas:** `docs/LEGACY_AUDIT.md`, `PR #1–#6`, `ADR 0001`, `ADR 0002`, `ADR 0006`.

```text
La primera versión de Vega del Guadiana fue un HTML único hecho en el ordenador del trabajo. Antes de escribir una línea nueva, lo audité entero y lo tiré.

En la etapa 1 levanté el monorepo, el CI y un registro tipado. Al extraer los 72 equipos y 12 escenarios de la v0 salieron errores indefendibles: 157 MW a las 09:15 con 162 MWp instalados, contenedores de 55 t rotulados como ISO 20 ft estándar y un enlace al BOE (BOE-A-2020-17287) que era un nombramiento judicial, no el RD 1183/2020.

La decisión fue radical (ADR 0001): no reciclar nada salvo la idea de que toda cifra lleve fuente. Bloqueé los literales de dominio por test automático (hoy 0 en 179 ficheros). El primer atasco llegó en local: Smart App Control en Windows bloqueó highspy y binarios compilados, y tocó fijar scipy.optimize.milp y mypy en Python puro (ADR 0006).

Yo descarté la v0, elegí Mérida y fijé 162 MWp + 96 MW / 384 MWh (ADR 0002); los agentes montaron la extracción, el esquema JSON y el relevo.

Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/blob/main/docs/LEGACY_AUDIT.md (PR #1–#6)

#IngenieriaElectrica #EnergiaSolar #BESS #DatosAbiertos
```

---

## Día 8 · Post 2 — Primera fuente real: OMIE y Open-Meteo (`1.201` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/02-primera-fuente-omie.png` (`1080×1350`) — ficha resumen de OMIE, Open-Meteo y revisión física `PR #14–#15`.
- `docs/campaign/hilo/02-captura-mediodia-omie.png` (`1440×900`) — captura real de `/planta?paso=2&t=14:00` (precio negativo y batería cargando `96 MW`).
- `docs/campaign/hilo/02-captura-sala-control.png` (`1440×900`) — captura real de `/sala-de-control?t=14:00` con el unifilar ISA-101 generado desde `plant.yaml`.
**Fuentes verificadas:** `PR #7–#15`, `ADR 0005`, `ADR 0007`, `docs/DAY_SELECTION.md`, `data/market/omie_2026-05-26.csv`.

```text
Conectar la primera fuente real de precios y meteorología desmontó la comodidad de las curvas guionizadas en dos tardes.

En la etapa 2 conecté OMIE (cuartos marginalpdbc) y Open-Meteo (ERA5 horario) para evaluar 93 días de primavera y elegir un día extremo sin inventarlo: salió el 26/05/2026, #1 de 47 candidatos estrictos (25 cuartos ≤ 0 €/MWh, mínimo −0,39 €/MWh y pico de 167,20 €/MWh). La física pasó a pvlib, pandapower y arbitraje MILP con HiGHS (PR #7–#13).

¿La duda real? Qué hacer con el desvío frente a PVGIS y el margen de reactiva. En vez de tocar pérdidas hasta cuadrar, documenté el +4,33 % inicial y subí la relación S/P de inversores a 1,15 para cumplir Q/Pmax = ±0,3 en el POI (ADR 0005).

El error gordo lo cazó una revisión independiente (PR #14–#15, ADR 0007): la red externa colgaba directa del POI, así que el SCR no movía la tensión y faltaba control Q/V. Añadimos el equivalente de Thévenin y el contraste PVGIS.

Yo aprobé el criterio de selección y la física; los agentes programaron clientes, red AC y pruebas.

Anterior: Post 1 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/15 (ADR 0005, 0007)

#EnergiaSolar #OMIE #BESS #Python
```

---

## Día 10 · Post 3 — Reloj horario automático y 365 días reales (`1.286` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/03-reloj-horario-365d.png` (`1080×1350`) — ficha resumen de `daily-run.yml` (`25` corridas, `88 %`) y los 3 fallos reales.
- `docs/campaign/hilo/03-captura-operacion.png` (`1440×900`) — captura real de `/operacion` (vista operativa diaria y unifilar).
- `docs/campaign/hilo/03-captura-historico-anual.png` (`1440×900`) — captura real de `/historico?tab=anual` con los 365 días reales (`26,08 M€` vs `13,24 M€`).
**Fuentes verificadas:** `.github/workflows/daily-run.yml`, `PR #57`, `PR #119`, `ADR 0014`, `ADR 0015`, `ADR 0016`, `ADR 0020`, `ADR 0037`, `docs/campaign/data/daily_runs.json`.

```text
Un día congelado sirve para explicar una idea, pero no prueba que el sistema aguante datos reales cada jornada.

En la etapa 4 pasé a operación automática: daily-run.yml (cron horario) descarga OMIE y satélite/previsión de Open-Meteo, calcula ayer, hoy y mañana y publica en live-runs (25 corridas, 88 % éxito, 4 min 3 s media; ADR 0014–0015). La web consulta REData (5 min) en el navegador sin guardar datos en git (ADR 0016) y simulamos 365 días reales (35.040 cuartos: 26,08 M€ brutos frente a 13,24 M€ solo FV; ADR 0020).

La decisión incómoda fue prescindir de servidor propio y usar GitHub Actions + rama estática con compactación mensual (ADR 0037). (El cron gratuito no clava el minuto, pero cuesta cero y deja rastro público.)

Fallos reales en producción: un timeout de 30 s en Open-Meteo tiró el run del 11-dic (PR #57); editar metadatos rompió registry_hash y descartó la previsión del 15-dic (resuelto con pv_model_hash en PR #119), que metió un NameError de tempfile y tumbó dos corridas el 17-dic.

Yo diseñé la arquitectura sin servidor; los agentes escribieron el pipeline y los parches.

Anterior: Post 2 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/119 (ADR 0014, 0037)

#DatosAbiertos #GitHubActions #BESS #MercadoElectrico
```

---

## Día 12 · Post 4 — Registro de 259 parámetros, BOE y licencias (`1.290` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/04-registro-boe-licencias.png` (`1080×1350`) — ficha resumen de los 259 parámetros, `BOE-A-2020-8965` y fronteras legales.
- `docs/campaign/hilo/04-captura-registro-boe.png` (`1440×900`) — captura real de `/como-esta-hecho?q=poi.reactive#hiw-registry` filtrada a `poi.reactive_q_over_p_min_ratio`.
- `docs/campaign/hilo/04-captura-ilustrativos.png` (`1440×900`) — captura real de `/como-esta-hecho#hiw-illustrative` declarando los supuestos ilustrativos.
**Fuentes verificadas:** `apps/web/public/registry/registry.json`, `docs/DATA_LICENSES.md`, `PR #72`, `ADR 0022`, `ADR 0023`, `ADR 0024`, `ADR 0028`, `ADR 0029`.

```text
Si un modelo mezcla números legales, supuestos de diseño y datos de mercado en el mismo archivo, nadie distingue qué es sólido y qué es hipótesis.

En la etapa 5 cerré el registro de 259 parámetros: 56/56 normativos y de mercado verificados con URL, localizador y cita (como Q/Pmax = ±0,3 en Orden TED/749/2020, BOE-A-2020-8965), 123 de diseño con ADR y 80 ilustrativos declarados en cada manifiesto. Entraron coste de ciclado (10 €/MWh, ADR 0022), degradación NREL BLAST-Lite a 10 años (SoH 89,48 %, ADR 0023) y EMS sombra (ADR 0024).

Dos decisiones incómodas: separar ANDES como extra opcional porque su GPLv3 choca con Apache-2.0 (ADR 0028), y descartar Energy-Charts el 16-dic por licencia de uso privado (DATA_LICENSES.md). También dejé ERNI fuera de la web porque solo 2 de 12 boletines de ESIOS estaban contrastados (ADR 0029).

El error más engañoso salió en el ledger diario (PR #72): mezclar contornos con y sin pérdidas AC ponía las reglas fijas +700 € sobre solo FV cuando en realidad perdían −4.986 €.

Yo decidí cada frontera legal y retener lo incompleto; los agentes automatizaron las comprobaciones y el fix.

Anterior: Post 3 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/72 (ADR 0028, 0029)

#Normativa #BOE #BESS #CodigoAbierto
```

---

## Día 15 · Post 5 — Traza en dos clics y cirugía de interfaz (`1.278` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/05-traza-dos-clics.png` (`1080×1350`) — ficha resumen de la cadena `56.653 € → launch_day.py:415 → OMIE`.
- `docs/campaign/hilo/05-captura-traza-sourcepanel.png` (`1440×900`) — captura real de `/planta?paso=4` con el panel «Fuentes de estas cifras» abierto.
- `docs/campaign/hilo/05-captura-bibliografia.png` (`1440×900`) — captura real de `/como-esta-hecho#hiw-bibliography` con las `48` referencias IEEE.
**Fuentes verificadas:** `apps/web/public/runs/trace.json` (`d93323f`), `engine/vega/sim/launch_day.py:415`, `PR #93`, `PR #101`, `ADR 0032`, `ADR 0033`, `ADR 0034`, `ADR 0035`, `ADR 0036`.

```text
De nada sirve guardar 259 parámetros y 48 referencias si quien lee una cifra en pantalla tiene que creérsela por fe.

En la etapa 6 cerré la trazabilidad en dos clics (ADR 0033): trace.json, fijado al commit d93323f, enlaza 20 cifras desde «Fuentes de estas cifras» hasta su función (launch_day.py:415 para 56.653 €) y su fichero primario en OMIE o el BOE. Además, check_citations.py exige cita en los 63 ficheros del motor (PR #101), vigencia.yml revisa cada martes si cambió una norma (ADR 0035) y verificamos 13 proyectos BOE-B (ADR 0036).

La duda fue cuánto podar la interfaz sin perder rigor. Pasé de 6 capítulos a 4 pasos sobre una sola pregunta (ADR 0032) y fijé 5 neutros y un acento verde para la batería (ADR 0034): en /como-esta-hecho los bordes bajaron de 1.779 a 10.

El recorte que más dolió fue ocultar «Ver interior 3D» de la batería (PR #93): una de sus cuatro piezas (extinción de incendios) carecía de fuente verificada. Si no tiene fuente, no se enseña.

Yo impuse la regla de trazabilidad y recorté el interior 3D; los agentes montaron trace.json, SourcePanel y la poda CSS.

Anterior: Post 4 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/101 (ADR 0033, 0034)

#Trazabilidad #IngenieriaSoftware #BESS #EnergiaSolar
```

---

## Día 17 · Post 6 — 834 pruebas, contrastes 3/3 y límites abiertos (`1.277` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/06-validacion-834-pruebas.png` (`1080×1350`) — ficha resumen de las `834` pruebas, contrastes `3/3` y el cuello de botella `visual`.
- `docs/campaign/hilo/06-captura-validacion-pvgis.png` (`1440×900`) — captura real de `/como-esta-hecho#hiw-validation` con la tabla PVGIS 5.3 (`+0,48 %` / `+3,57 %`).
- `docs/campaign/hilo/06-captura-anexo-rms.png` (`1440×900`) — captura real de `/planta?anexo=red` con el evento ANDES RMS (`49,53` vs `49,42 Hz`, sin EMT).
**Fuentes verificadas:** CI run `50509891758`, `data/validation/input_crosscheck.json`, `apps/web/public/validation/pvgis.json`, `PR #143`, `ADR 0030`, `ADR 0040`, `docs/campaign/CRONOLOGIA.md §3`.

```text
Lo más lento del proyecto no fue la física ni el 3D: fue sostener las pruebas en verde sin maquillar límites.

En la etapa 7 cerré la auditoría pre-lanzamiento y el contraste externo 3/3 (ADR 0040, PR #143): Open-Meteo frente a AEMET 4410X Mérida dio r = 0,991 (sesgo +0,08 °C, 364 días), frente a CAMS satélite r = 0,975 (4.733 horas) y ENTSO-E sumó 69.935 filas de desbalance. Cada PR pasa 834 pruebas en CI (372 motor + 359 Vitest + 103 Playwright) y 57/57 WCAG AA.

El gran cuello de botella fue el job visual: de 432 corridas de ci.yml fallaron 170, y 39 de los últimos 40 fallos fueron diferencias tipográficas Windows vs Linux (hubo que crear un flujo dedicado para regenerar snapshots en Linux).

La decisión que define el proyecto es dejar 2 xfail estrictos a la vista: el rendimiento anual frente a PVGIS sigue en +3,57 % (> 3 %, sin coeficientes Huld de TOPCon), y la respuesta grid-forming en hueco (ANDES RMS) no se publica porque REGF2 carece de limitador de corriente (ADR 0030).

Yo fijé tolerancias y rechacé ocultar los xfail; los agentes armaron las pruebas y clientes de contraste.

Anterior: Post 5 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/143 (ADR 0030, 0040)

#Validacion #Testing #IngenieriaElectrica #BESS
```

---

## Día 19 · Post 7 — Autor frente a agentes de IA y release `v1.2` (`1.163` caracteres)

**Imágenes adjuntas (3):**
- `docs/campaign/hilo/07-agentes-y-relevo.png` (`1080×1350`) — ficha resumen de autor frente a agentes de IA y `v1.2`.
- `docs/campaign/hilo/07-captura-ficha-equipo-3d.png` (`1440×900`) — captura real de `/planta?paso=2&t=14:00&eq=BESS-B01` (Tono A oscuro + ficha de equipo).
- `docs/campaign/hilo/07-captura-fuentes-adrs.png` (`1440×900`) — captura real de `/como-esta-hecho#hiw-sources` (licencias de datos y directorio de ADRs).
**Fuentes verificadas:** `AGENTS.md`, `docs/HANDOFF.md`, `PR #6`, `PR #71`, `PR #117`, `PR #125`, `PR #144`, `ADR 0002`, `ADR 0027`, `ADR 0028`, `ADR 0041`, `CITATION.cff`.

```text
Este proyecto se hizo en 13 días con 142 PRs fusionados, 40 ADRs y 79.843 líneas dirigiendo agentes de IA. Pero los agentes no decidieron el producto.

El trabajo se repartió por turnos entre Antigravity y Claude Code usando dos archivos como memoria obligatoria: AGENTS.md y docs/HANDOFF.md (PR #6). Cuando los tests maduraron, activé la fusión autónoma de PRs solo con las 5 comprobaciones de CI en verde (PR #117).

¿Qué decidí yo sin delegar? Emplazamiento y tamaño (ADR 0002), licencias (ADR 0028), retener ERNI y el hueco GFM, y la dirección visual: el PR #71 proponía una «maqueta» clara (ADR 0027); al probarla la descarté, dejé el PR abierto como rastro y elegí el Tono A oscuro rescatando el relato en scroll (PR #125, ADR 0041). También decidí cuándo publicar la v1.2 y su DOI en Zenodo (10.5281/zenodo.25417452, PR #144).

Dirigir agentes multiplica la ejecución; el cuello de botella real pasa a ser verificar qué es cierto, cortar lo que sobra y dejar por escrito cada límite.

Anterior: Post 6 · Vídeo: [URL post lanzamiento]
Respaldo: github.com/Alfonsomongee/central-fv-bess/pull/144 (PR #6, #71, #117, #125)

#IA #Ingenieria #CodigoAbierto #BESS
```
