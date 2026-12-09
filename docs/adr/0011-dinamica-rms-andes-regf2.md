# ADR 0011 — Dinámica RMS del evento con ANDES 2.0 (`REGF2` frente a `REGCP1`)

- Estado: aceptada (aprobada explícitamente por el autor el 2026-12-09 antes de modificar modelo físico, registro y esquema)
- Fecha: 2026-12-09

## Contexto
En `docs/adr/0006-dependencias-semana-1.md` ANDES quedó aplazado hasta la semana 3 por un fallo de arranque (`os error 3`) en el equipo original bajo Smart App Control. En la semana 3 (`docs/ROADMAP.md`, `docs/PRODUCT.md §6`, `docs/VALIDATION.md §2.4`) corresponde decidir si el Capítulo 6 («El evento»: respuesta a cámara lenta del BESS en modo grid-forming frente a grid-following ante una perturbación de red) entra en `v1.0` y con qué modelo concreto (`docs/OPEN_QUESTIONS.md`, líneas 18–19).

Pruebas previas ejecutadas el 2026-12-09 con `andes==2.0.0` y el `scipy==1.16.3` fijado en ADR 0006 confirmaron:
1. Instalación y ejecución limpias en Windows y Linux sin conflicto con `scipy>=1.16,<1.17`.
2. Superación de los 5 contrastes de `docs/VALIDATION.md §2.4`:
   - Caso oficial `ieee14/ieee14_solar.xlsx` (`REGCA1/REECA1/REPCA1/GENROU`): convergencia (`exit_code = 0`).
   - `RoCoF` analítico en perturbación de carga constante: error `0,0000 %` (`≤ 1 %`).
   - Respuesta de segundo orden del VSM (`REGF2`) frente a la ecuación analítica linealizada: `1,03 %` NRMSE y `4,02 %` de error en sobreimpulso (`≤ 5 %`).
   - Parámetros GFM dentro de los rangos verificados de la propuesta técnica REE ET-GFM (`data/registry/gfm.yaml`).
   - Estabilidad al reducir el paso de integración a la mitad (`10 ms → 5 ms`): diferencia en el nadir de frecuencia `0,00000 %` (`≤ 0,1 %`).

## Decisión
1. **Dependencia directa**: añadir `andes>=2.0` a `dependencies` en `engine/pyproject.toml` para que tanto local como CI (`engine` en Linux y `engine-windows` en Windows) ejecuten los tests de `VALIDATION §2.4` en cada PR.
2. **Modelo GFM**: seleccionar **`REGF2`** (modelo genérico EPRI/WECC en secuencia positiva con máquina síncrona virtual `mf = 2·H_v`, reactancia efectiva `xf`, estatismo `wdrp` y límites de potencia activa y reactiva `Pmax/Pmin`, `Qmax/Qmin`) frente a `REGCV1` (descartado para el evento de planta por carecer de limitador de potencia/corriente).
3. **Modelo GFL de contraste**: **`REGCP1` + `PLL1`** (inversor seguidor de red con lazo de enganche de fase en idéntica red y punto de operación inicial).
4. **Equivalente de red externa y contingencia (`data/registry/dynamics.yaml`)**:
   - Se representa el sistema síncrono externo como un equivalente reducido (`GENROU` + `TGOV1`) acoplado al POI de `220 kV` mediante la impedancia Thévenin derivada de `grid.scr_normal_ratio` y `grid.x_over_r_ratio`.
   - Todos los parámetros del equivalente externo y de la contingencia (`dynamics.sys_equiv_*`, `dynamics.contingency_trip_mw`, `dynamics.bess_initial_power_mw`, `dynamics.gfm_damping_dd_pu`, `dynamics.gfm_rf_pu`, `dynamics.gfl_converter_lag_s`) se declaran explícitamente con `kind: illustrative` (`verified: false`).
   - Los parámetros de control y ventana de simulación (`dynamics.contingency_time_s`, `dynamics.window_duration_s`, `dynamics.timestep_ms`, `dynamics.gfm_freq_droop_ratio`, códigos de modelo) se registran con `kind: design` y `decided_in: ADR-0011`.
5. **Esquema y artefactos estáticos**: crear `packages/schema/event-manifest.schema.json` (con tipos generados TS y Pydantic vía `pnpm schema:gen`) y publicar `apps/web/public/runs/event-gfm-vs-gfl.parquet` y `.manifest.json` mediante `vega run event`.
6. **Frontera declarada en la UI**: el Capítulo 6 y `/como-esta-hecho` muestran explícitamente que la simulación es **fasorial RMS** (`Δt = 5 ms` en ANDES con modelos genéricos WECC/EPRI), **nunca EMT** ni modelos de fabricante.

## Consecuencias
- Se cierran las dos preguntas abiertas sobre ANDES y `REGF2` vs `REGCV1` en `docs/OPEN_QUESTIONS.md`.
- El despacho cuasiestático diario (`2026-05-26`) no cambia su física; sus parámetros `illustrative` excluyen el prefijo `dynamics.*`, que queda trazado en `event-gfm-vs-gfl.manifest.json`.
- Cualquier estudio de armónicos, conmutación o protecciones subciclo sigue fuera del alcance del proyecto.
