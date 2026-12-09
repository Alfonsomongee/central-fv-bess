# ADR 0011 — Dinámica RMS del evento con ANDES 2.0 (`REGF2` frente a `REGCP1`)

- Estado: aceptada (aprobada explícitamente por el autor el 2026-12-09 antes de modificar modelo físico, registro y esquema; revisada en el cierre W3-6 tras auditoría independiente)
- Fecha: 2026-12-09

## Contexto
En `docs/adr/0006-dependencias-semana-1.md` ANDES quedó aplazado hasta la semana 3 por un fallo de arranque (`os error 3`) en el equipo original bajo Smart App Control. En la semana 3 (`docs/ROADMAP.md`, `docs/PRODUCT.md §6`, `docs/VALIDATION.md §2.4`) corresponde decidir si el Capítulo 6 («El evento»: respuesta a cámara lenta del BESS en modo grid-forming frente a grid-following ante una perturbación de red) entra en `v1.0` y con qué modelo concreto (`docs/OPEN_QUESTIONS.md`, líneas 18–19).

Las pruebas con `andes==2.0.0` y `scipy==1.16.3` (fijado en ADR 0006) confirmaron instalación y ejecución limpias en Windows y Linux, así como la superación de los 5 contrastes de `docs/VALIDATION.md §2.4` (incluyendo estabilidad de tensión a `30 s` con regulador automático de tensión `SEXS`, controlador eléctrico `REECA1` en GFL, `PLL2` explícito a `50 Hz`, conversión de base `S_bess / S_sys` en `mf` y `wdrp`, e impedancia serie interna de planta desde el registro).

## Decisión
1. **Dependencia directa**: añadir `andes>=2.0` a `dependencies` en `engine/pyproject.toml` para que tanto local como CI (`engine` en Linux y `engine-windows` en Windows) ejecuten los tests de `VALIDATION §2.4` en cada PR.
2. **Modelo GFM**: seleccionar **`REGF2` + `PLL2` (`50 Hz`)** (modelo genérico EPRI/WECC de máquina síncrona virtual en secuencia positiva con `mf = 2·H_v·(S_bess/S_sys)`, reactancia efectiva `xf = 0,25 pu` en terminales UGE y `0,397 pu ≤ 0,50 pu` vista desde el POI de `220 kV`, estatismo `wdrp = 0,04 / (S_bess/S_sys)`, amortiguamiento `dd = 0,11` por defecto del memorando EPRI, limitador de potencia `Tpm = 0,01 s`, `KPplim = 5,0`, `KIplim = 2,0` para evitar deriva estacionaria fuera de saturación, y límites `Pmax/Pmin`) frente a `REGCV1` (descartado para el evento de planta por carecer de limitador de potencia/corriente).
3. **Modelo GFL de contraste**: **`REGCP1` + `REECA1` + `PLL1`** (inversor seguidor de red con controlador eléctrico de potencia activa y lazo de enganche de fase a `50 Hz` en idéntica red y despacho inicial).
4. **Red de 3 barras e impedancia interna de planta**:
   - Barra 1 (`GRID-SRC`) acoplada a la Barra 2 (`POI-220`) mediante la impedancia Thévenin externa derivada de `grid.scr_normal_ratio`, `grid.x_over_r_ratio` y `grid.sc_voltage_factor_cmax_ratio`.
   - Barra 2 (`POI-220`) acoplada a la Barra 3 (`BESS-AC`) mediante la impedancia serie agregada de los 16 skids BESS, 4 circuitos colectores MT de `30 kV`, transformador principal `TR-30-220` (`150 MVA`) y línea de evacuación `OHL-220KV` (`2,0 km`), calculada directamente desde `bess.yaml`, `substation.yaml` y `grid.yaml` (`r_plant = 0,0110 pu`, `x_plant = 0,1396 pu` en base `100 MVA`).
   - Generador síncrono equivalente (`GENROU`) equipado con regulador de turbina (`TGOV1`) y regulador automático de tensión (`SEXS`) para sostener la tensión de red sin colapso tras la contingencia (`V_POI ∈ [0,95, 1,05] pu` hasta `t = 30 s`).
5. **Registro de parámetros (`data/registry/dynamics.yaml`)**:
   - Todos los parámetros del equivalente síncrono (`GENROU`, `TGOV1`, `SEXS`), de los lazos genéricos del inversor (`PLL1`, `PLL2`, `REECA1`, `dd`, `rf`, `Tpm`, `KPplim`, `KIplim`, `Tg`) y de la contingencia (`dynamics.contingency_trip_mw`, `dynamics.bess_initial_power_mw`) se declaran explícitamente con `kind: illustrative` (`verified: false`) para eliminar literales físicos del código.
   - Los parámetros de ventana, paso de integración, tolerancia de paso a la mitad (`5 ms → 2,5 ms` sobre `Δf_nadir` en GFM y GFL), estatismo GFM y códigos de modelo se registran con `kind: design` y `decided_in: ADR-0011`.
6. **Esquema y artefactos estáticos**: `packages/schema/event-manifest.schema.json` (tipos generados TS y Pydantic vía `pnpm schema:gen`) y publicación de `apps/web/public/runs/event-gfm-vs-gfl.parquet` y `.manifest.json` mediante `vega run event`.
7. **Frontera declarada en la UI**: el Capítulo 6 y `/como-esta-hecho` declaran explícitamente que la simulación es **fasorial RMS** (`Δt = 5 ms` en ANDES con modelos genéricos WECC/EPRI), **nunca EMT** ni modelos de fabricante.

## Consecuencias
- Se cierran las preguntas abiertas sobre ANDES y `REGF2` vs `REGCV1` en `docs/OPEN_QUESTIONS.md` y se registra una entrada para los parámetros `illustrative` de `dynamics.yaml`.
- El despacho cuasiestático diario (`2026-05-26`) no cambia su física; sus parámetros `illustrative` excluyen el prefijo `dynamics.*`, que queda trazado en `event-gfm-vs-gfl.manifest.json`.
- Cualquier estudio de armónicos, conmutación o protecciones subciclo sigue fuera del alcance del proyecto.
