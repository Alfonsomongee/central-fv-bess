# Fase 2 · Exploración de datos, APIs y nuevas funciones para Vega del Guadiana

- Fecha de verificación: `2026-12-16`
- Base de partida: [`docs/research/INVENTARIO_DATOS.md`](INVENTARIO_DATOS.md), [`docs/DATA_LICENSES.md`](../DATA_LICENSES.md), [`docs/PRODUCT.md`](../PRODUCT.md) y ADR `0014`–`0036`.
- Restricciones vigentes: frontend estático en Vercel (plan gratuito), cálculo horario en GitHub Actions (`daily-run.yml`, rama `live-runs`), Supabase opcional únicamente para el registro diario (`ADR 0025`), REData consultada desde el navegador del visitante sin redistribución (`ADR 0016`), cero literales de dominio en `apps/web/src`, sin marcas reales de equipos y aviso permanente de planta ficticia (`162 MWp` FV, `96 MW / 384 MWh` BESS, `120 MW` POI en Mérida).
- Estado de encargos previos (no se reduplican ni contradicen): el recorte por restricciones ERNI (`ADR 0029`, `year_erni.json`), los huecos de tensión RMS (`ADR 0030`), el control de tensión reactiva (`ADR 0031`), la vigilancia de vigencia normativa (`ADR 0035`, `vigencia.yml`), los proyectos reales del BOE-B (`ADR 0036`) y la trazabilidad/bibliografía (`ADR 0033`, `trace.py`) ya existen en el motor y datos; las propuestas siguientes amplían esas bases sin romper la estructura de pregunta única (*«¿Qué gana una planta solar por tener una batería?»*).

---

## 1. Marco de valor y reglas de descarte

Toda idea debe responder a una pregunta concreta que se haría un visitante sobre cómo se comporta una batería junto a una planta FV o qué valor aporta al sistema eléctrico y al proyecto. Si no contesta una pregunta ligada a la planta, se descarta.

### Criterios de puntuación (0 a 5)

| Criterio | Qué mide |
|---|---|
| **V · Valor para el visitante** | Mejora de comprensión o utilidad diferenciada para el **público principal** (no especialista con cultura técnica) y para el **público secundario** (ingeniero o analista del sector) |
| **F · Fiabilidad del dato** | Fuente primaria u oficial, estabilidad del endpoint, revisiones, latencia real y ausencia de huecos; sin verificación abierta + prueba real (salvo token) no supera `2` |
| **T · Trazabilidad** | Citabilidad exacta con URL estable, fecha/periodo y encaje directo con `data/bibliography/references.yaml` y `trace.json` |
| **L · Licencia** | Compatibilidad de redistribución en repositorio/web (`ADR 0028`) y claridad de atribución |
| **C · Coste y mantenimiento** | Llamadas diarias, minutos mensuales de GitHub Actions, MB/año y fragilidad operativa (`5` = casi nulo) |
| **E · Esfuerzo** | Coste de implementación (`5` = `< 1 día`; `4` = `1–3 días`; `3` = `4–7 días`; `2` = `1–2 semanas`; `1` = `> 2 semanas`) |
| **P · Encaje con el producto** | Integración natural en «El día», «Hoy», «El año» o «Cómo está hecho» sin romper la estructura de una pregunta ni añadir una sección |

**Fórmula de puntuación (máximo 65):**

`Puntuación = V×3 + F×2 + T×2 + L×2 + P×2 + C + E`

### Descarte automático

1. Licencia incompatible con redistribución o uso externo en web pública (`Energy-Charts`, precios día siguiente de `ENTSO-E`).
2. Fuente no verificada con `V < 4`.
3. Exige servidores propios de pago o cuota mensual recurrente.
4. Duplica una funcionalidad o fuente ya existente en el repositorio (`vigencia.yml` + BOE-B `ADR 0036`, `BLAST-Lite` `ADR 0023`).
5. Convierte la web en un panel genérico del sistema eléctrico sin relación directa con la batería y la planta FV.

---

## 2. Tabla de puntuación ordenada (todas las ideas evaluadas)

| # | Código | Idea | V | F | T | L | P | C | E | Total / 65 | Estado / selección |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | **A3** | Precio capturado y canibalización solar | 5 | 5 | 5 | 5 | 5 | 5 | 4 | **64** | **Top 1 · Prototipo Fase 3** (`ADR 0038`) |
| 2 | **A1** | «¿Cuánta batería?» Matriz de sensibilidad `P × duración` | 5 | 5 | 5 | 5 | 5 | 4 | 4 | **63** | **Top 2 · Prototipo Fase 3** (`ADR 0039`) |
| 3 | **B3** | PVGIS 5.3 multi-año (`seriescalc` 2005–2023) y horizonte | 4 | 5 | 5 | 5 | 5 | 5 | 4 | **61** | **Top 3** |
| 4 | **A7** | Conjunto de datos citable (Zenodo + DOI + `CITATION.cff`) | 4 | 5 | 5 | 5 | 5 | 5 | 4 | **61** | **Top 4** |
| 5 | **A6** | Degradación y dinero (`cycle_cost` frente a ingresos 10 años) | 4 | 4 | 5 | 5 | 5 | 5 | 4 | **59** | **Top 5** |
| 6 | **B1** | OMIE Intradiario subastas europeas (`marginalpibc` IDA1–3) | 4 | 5 | 5 | 5 | 4 | 4 | 3 | **57** | Candidata sin token (siguiente ola) |
| 7 | **A2** | Elige día del año (arquetipos precalculados) | 5 | 5 | 5 | 5 | 3 | 3 | 3 | **57** | Candidata con compromiso de peso (`254,5 kB` / 5 días) |
| 8 | **A4** | Valor de la previsión (`MPC D−1` frente a óptimo) | 4 | 4 | 5 | 5 | 4 | 5 | 4 | **57** | Parcialmente en ledger; falta visual en «Hoy» |
| 9 | **B5** | NLR / NREL ATB 2025 (CAPEX / LCOS / retorno ilustrativo) | 4 | 4 | 5 | 5 | 4 | 5 | 4 | **57** | En espera de consenso geográfico (EE. UU. vs UE) |
| 10 | **B4** | Open-Meteo Ensemble (`ecmwf_ifs025` 51 miembros) + Historical Forecast | 4 | 4 | 5 | 4 | 5 | 4 | 4 | **56** | Mejor candidata de mejora en «Hoy» (tiempo real D+1) |
| 11 | **B2** | OMIE Curvas agregadas (`curva_pbc`, día puntual de ejemplo) | 4 | 5 | 5 | 5 | 4 | 3 | 3 | **56** | Viable solo para 1 día ejemplo (`21,29 MB`/día crudo) |
| 12 | **A8** | Cuadernos reproducibles (Jupyter / marimo) | 3 | 5 | 5 | 5 | 4 | 4 | 4 | **55** | Complemento directo de **A7** |
| 13 | **A5** | Error de previsión meteorológica (Forecast frente a satélite/ERA5) | 3 | 4 | 5 | 4 | 4 | 5 | 4 | **52** | Útil dentro de «Cómo está hecho» / diagnóstico |
| 14 | **B6** | Ember datos abiertos precios europeos (CSV `CC BY 4.0`) | 3 | 4 | 5 | 5 | 3 | 5 | 4 | **52** | Contexto macro europeo; menor encaje planta |
| 15 | **B9** | ENTSO-E balanceo y desbalance (`CC BY 4.0`, sin precios DA) | 4 | 2 | 4 | 5 | 4 | 3 | 2 | **47** | No verificada (exige security token) |
| 16 | **B8** | ESIOS API servicios de ajuste (`aFRR`, `mFRR`, desvíos, ERNI) | 5 | 2 | 4 | 2 | 5 | 3 | 2 | **46** | No verificada (exige `x-api-key` + aviso no comercial) |
| 17 | **A9** | Consultas SQL en navegador (`DuckDB-WASM`) | 2 | 5 | 4 | 5 | 2 | 2 | 2 | **42** | Desaconsejada (`8,3 MB` gzip WASM vs `hyparquet`) |
| 18 | **B7** | REData emisiones CO₂ y balance eléctrico (solo diario) | 3 | 3 | 4 | 2 | 3 | 4 | 4 | **41** | Limitada: `time_trunc=hour` devuelve `400`; solo diario |
| 19 | **B12** | Capacidad de acceso REE por nudo | 4 | 2 | 3 | 2 | 4 | 2 | 3 | **39** | No verificada (sin endpoint JSON/CSV nodal público) |

### Justificación criterio a criterio de cada idea puntuada

- **A3 · Precio capturado y canibalización (`64`):** `V=5` explica al visitante general el «efecto pato/canibalización solar» con una sola cifra y da al ingeniero ratios mensuales de captura; `F=5` calculada sobre OMIE 15 min + ERA5 sin huecos ni llamadas nuevas; `T=5` trazable 1:1 en `trace.json` (`omie-marginal`, `hersbach2020`, `scipy-1.16`); `L=5` cero datos nuevos y licencias ya aprobadas; `P=5` encaja nativamente en «El año»; `C=5` añade `< 5 kB` y `0` min/mes de cron; `E=4` prototipo y tests en ~1–2 días.
- **A1 · «¿Cuánta batería?» Matriz de sensibilidad (`63`):** `V=5` responde directamente «¿por qué `96 MW / 384 MWh`?» para ambos públicos; `F=5` usa exactamente el mismo MILP 48 h y `BessModel` que `year.json`; `T=5` 100 % parametrizado desde `data/registry/`; `L=5` sin fuentes nuevas; `P=5` refuerza «El año» o «Diseño de la planta» sin añadir sección; `C=4` requiere `244,06 s` en offline (`0` min/mes en Actions); `E=4` módulo + CLI + tests en `~2` días.
- **B3 · PVGIS 5.3 multi-año y horizonte (`61`):** `V=4` contextualiza si 2026 fue un año solar normal (principal) y cuantifica P10/P50/P90 de recurso en 19 años (secundario); `F=5` API oficial JRC verificada (`2005–2023`, `166 536` horas, `HTTP 200`); `T=5` entrada `pvgis-5.3` ya existe en `references.yaml`; `L=5` condiciones de uso PVGIS permiten redistribución con atribución; `P=5` encaja en «El año» y validación PVGIS; `C=5` cálculo estático anual con `0` cron mensual; `E=4` ~2–3 días.
- **A7 · Conjunto de datos citable en Zenodo (`61`):** `V=4` resuelve la reutilización reproducible para estudiantes/investigadores (secundario) con ficha clara de citas (principal); `F=5` `14` archivos ya auditados (`2,39 MB` exactos); `T=5` complementa `trace.json` y `references.yaml`; `L=5` excluye REData/ERNI y separa Apache-2.0 / CC BY 4.0 / OMIE; `P=5` enlace directo en «Cómo está hecho»; `C=5` coste cero en Zenodo; `E=4` empaquetado Parquet/CSV + `CITATION.cff` en `~2` días.
- **A6 · Degradación y dinero (`59`):** `V=4` muestra cuánto cuesta acelerar ciclos frente al SoH a 10 años; `F=4` curva de ingresos exacta sobre OMIE, aunque la extrapolación 10 años repite el perfil del año 1; `T=5` enlaza `ADR 0022` y `ADR 0023` (`blast-lite`, `gasper2023`); `L=5` sin fuentes nuevas; `P=5` amplía la pestaña existente de degradación en «El año»; `C=5` ~`118 s` offline (`0` min/mes cron); `E=4` ~2 días.
- **B1 · OMIE Intradiario IDA1–3 (`57`):** `V=4` cuantifica cuánto añadiría arbitrar tras el diario; `F=5` descarga oficial `marginalpibc` 15 min verificada (`200`, `2 889 B`/archivo); `T=5` misma citabilidad que OMIE diario; `L=5` mismo aviso legal de OMIE citando fuente; `P=4` encaja en «El día»/«Hoy» pero requiere explicar la secuencia D−1 → IDA sin dispersar la historia; `C=4` +3 llamadas/día pequeñas (`< 0,5` min/mes); `E=3` adaptar `market/` y modelar re-despacho intradiario lleva ~4–5 días.
- **A2 · Elige día del año (`57`):** `V=5` responde «¿esto pasa todos los días?» comparando día nublado, sin negativos y pico; `F=5` los 365 días reales ya están simulados; `T=5` trazabilidad completa a `year.json`; `L=5` sin fuentes nuevas; `P=3` abrir 365 Parquet AC completos pesa `18,14 MB` y `13,7 h`, por lo que debe limitarse a `4–5` arquetipos (`254,5 kB`); `C=3` regenerar 5 arquetipos cuesta ~`11 min` offline; `E=3` ~4 días si se añade selector visual.
- **A4 · Valor de la previsión (`57`):** `V=4` muestra cuánto dinero cuesta equivocarse con el tiempo; `F=4` verificado en mayo (`881,76 €` = `0,05 %`) pero el `daily-ledger.json` en vivo arrastra `null` por cambio de `registry_hash`; `T=5` `ADR 0024` y `history/forecasts/`; `L=5` CC BY 4.0 / OMIE; `P=4` «Hoy» y «Cómo está hecho»; `C=5` ya se calcula en `real-days`; `E=4` ~2 días tras corregir la compatibilidad de hashes antiguos en `load_forecast_snapshot`.
- **B5 · NLR / NREL ATB 2025 (`57`):** `V=4` traduce el ingreso anual en orden de magnitud de retorno financiero; `F=4` CSV oficial `10,97 MB` verificado (`200`), aunque los costes están en `USD 2023` de EE. UU. y no España; `T=5` fuente pública OEDI `8759`; `L=5` datos abiertos DOE/OEDI; `P=4` exige rótulo claro de estimación ilustrativa geográfica externa; `C=5` actualización anual estática; `E=4` ~2 días.
- **B4 · Open-Meteo Ensemble + Historical Forecast (`56`):** `V=4` muestra banda de incertidumbre para la previsión de mañana en «Hoy»; `F=4` `ecmwf_ifs025` (51 miembros) e historial desde `2025-12-01` verificados (`200`, CORS `*`); `T=5` cubierto por `open-meteo`; `L=4` CC BY 4.0 datos pero sujeto al límite no comercial de 10 000 llamadas/día del API gratuito; `P=5` mejora directa de la vista «Hoy»; `C=4` +1 llamada ligera/hora + ~1 MB/año; `E=4` ~2–3 días.
- **B2 · OMIE Curvas agregadas (`56`):** `V=4` explica visualmente el orden de mérito y por qué el precio cae a `0 €/MWh` con sol; `F=5` `curva_pbc` oficial (`200`), 15 min; `T=5` OMIE oficial; `L=5` aviso legal OMIE; `P=4` solo cabe como caso didáctico puntual; `C=3` cada día pesa `21,29 MB` descomprimido (`7,77 GB`/año impide archivar todo); `E=3` requiere agregación por tecnologías/tramos en ~4–5 días.
- **A8 · Cuadernos reproducibles (`55`):** `V=3` alto valor para investigador/estudiante, nulo para visitante no especialista; `F=5` reproducen datos ya validados (`pandas`, `pyarrow`, `matplotlib` ya en `.venv`); `T=5` trazabilidad directa a `year.json` y Parquets; `L=5` Apache-2.0 / CC BY 4.0; `P=4` vive en repositorio + enlace desde «Cómo está hecho»; `C=4` cero runtime en web; `E=4` `jupyter`/`marimo` no están instalados hoy en `.venv` (requiere extra opcional).
- **A5 · Error de previsión meteorológica (`52`):** `V=3` más técnico que financiero (`MBE −20,51 W/m²` apenas cuesta `0,05 %` de ingreso porque el arbitraje diario depende sobre todo de la forma de precios); `F=4` verificado en mayo 2026 y `12–16 dic`; `T=5` trazable a `ERA5` y Open-Meteo; `L=4` CC BY 4.0 / término no comercial API; `P=4` subapartado de validación en «Cómo está hecho»; `C=5` despreciable; `E=4` ~2 días.
- **B6 · Ember precios mayoristas (`52`):** `V=3` da contexto europeo plurianual de precios bajos/cero; `F=4` CSV mensual verificado (`200`, `122,8 kB`), API v1 requiere clave; `T=5` metodología abierta Ember; `L=5` `CC BY 4.0` verificada en web y OpenAPI; `P=3` roza contexto general más que operación FV+BESS; `C=5` descarga anual/mensual mínima; `E=4` ~2 días.
- **B9 · ENTSO-E balanceo y desbalance (`47`):** `V=4` útil para comparar desbalances y reservas europeas; `F=2` sin verificación de series porque la API exige token (`401`); `T=4` citable pero condicionado a descarga por API; `L=5` ítems `#18` y `#22–#27` están en la lista oficial `CC BY 4.0` del `2023-10-18` (precios DA excluidos); `P=4` complemento de servicios de ajuste; `C=3` token + XML ENTSO-E más pesado de mantener; `E=2` ~1–2 semanas de parser + gestión de secreto.
- **B8 · ESIOS API servicios de ajuste (`46`):** `V=5` respondería «¿ganaría más vendiendo `aFRR`/`mFRR` que arbitrando?» para ambos públicos; `F=2` catálogo abierto (`2 085` indicadores, IDs reales localizados), pero la descarga de series devuelve `403` sin `x-api-key` personal; `T=4` indicadores exactos documentados; `L=2` aviso legal no comercial de Red Eléctrica sin permiso claro de redistribución masiva de series derivadas; `P=5` encaje directo en ingresos del BESS; `C=3` depende de secreto `ESIOS_API_KEY`; `E=2` requiere rediseñar co-optimización de banda + energía.
- **A9 · DuckDB-WASM en navegador (`42`):** `V=2` solo útil para una minoría experta; `F=5` lee los mismos Parquet validados; `T=4` consultas libres más difíciles de fijar en `trace.json`; `L=5` MIT/Apache; `P=2` el bundle WASM (`8,3 MB` gzip) rompe el presupuesto ligero (`475 kB`) y duplica la lectura que ya resuelve `hyparquet`; `C=2` descarga pesada en cliente; `E=2` integrar consultas seguras UI/i18n lleva >1 semana.
- **B7 · REData emisiones CO₂ y balance (`41`):** `V=3` permitiría estimar CO₂ desplazado; `F=3` verificado `200` pero `time_trunc=hour` falla con `400` en `estructura-generacion` y `emisiones-CO2`, dejando solo resolución **diaria** (insuficiente para atribución horaria real entre valle solar y pico nocturno); `T=4` fuente oficial REE; `L=2` no redistribuible (`ADR 0016`), solo lectura directa de navegador; `P=3` aproximación diaria débil frente al desplazamiento intradiario; `C=4` solo consulta de cliente; `E=4` ~2 días.
- **B12 · Capacidad de acceso REE por nudo (`39`):** `V=4` respondería si caben más plantas en Mérida (`120 MW`); `F=2` mapa web interactivo sin API JSON/CSV nodal verificada (`UmbralesWSCR_NudosRdT.xlsx` y `BOE-A-2026-24895.pdf` sí están en `200`); `T=3` dependiente de publicación manual/PDF de nudos; `L=2` aviso legal no comercial de REE sin redistribución; `P=4` conecta con `poi.access_capacity_mw`; `C=2` mantenimiento frágil ante cambios web/PDF; `E=3` ~1 semana si existiera tabla por nudo.

---

## 3. Línea A · Nuevos usos de datos ya disponibles (cálculos reales)

Todos los cálculos de esta sección se ejecutaron sobre los datos reales del repositorio mediante [`scripts/research/explore_line_a.py`](../../scripts/research/explore_line_a.py) el `2026-12-16`. Con el registro actual (`poi.access_capacity_mw = 120 MW`, `bess.cycle_cost_eur_per_mwh = 10 €/MWh`), el contrafactual **«solo FV»** obtiene **`13 242 905,01 €`** en el año completo (`2025-12-01` a `2026-11-30`).

### A1 · «¿Cuánta batería?» Matriz de sensibilidad (`244,06 s` totales, `0` red)

| Potencia BESS (`P / P_acceso`) | Duración | Energía (`MWh`) | Ingreso total (`€`) | Ingreso añadido vs FV (`€`) | Añadido / MW (`€/MW·año`) | Añadido / MWh (`€/MWh·año`) | Descargado (`GWh`) | Ciclos (`EFC`) | Recorte FV (`GWh`) | Exportado POI (`GWh`) | Aux (`GWh`) | Tiempo (`s`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `30 MW` (`0,25`) | `1 h` | `30` | `14 347 746` | `1 104 841` | `36 828` | `36 828` | `9,445` | `349,8` | `102,396` | `219,714` | `1,021` | `9,85` |
| `30 MW` (`0,25`) | `2 h` | `60` | `15 435 949` | `2 193 044` | `73 101` | `36 551` | `18,320` | `339,3` | `98,224` | `222,585` | `1,115` | `11,98` |
| `30 MW` (`0,25`) | `4 h` | `120` | `17 363 607` | `4 120 702` | `137 357` | `34 339` | `35,341` | `327,2` | `90,525` | `227,791` | `1,297` | `19,53` |
| `30 MW` (`0,25`) | `6 h` | `180` | `18 972 649` | `5 729 744` | `190 991` | `31 832` | `51,212` | `316,1` | `84,013` | `231,979` | `1,467` | `16,73` |
| `60 MW` (`0,50`) | `1 h` | `60` | `15 445 249` | `2 202 344` | `36 706` | `36 706` | `18,545` | `343,4` | `98,064` | `221,792` | `2,038` | `11,13` |
| `60 MW` (`0,50`) | `2 h` | `120` | `17 610 390` | `4 367 485` | `72 791` | `36 396` | `36,066` | `333,9` | `89,743` | `227,546` | `2,225` | `13,14` |
| `60 MW` (`0,50`) | `4 h` | `240` | `21 417 332` | `8 174 427` | `136 240` | `34 060` | `69,189` | `320,3` | `74,448` | `237,990` | `2,578` | `19,30` |
| `60 MW` (`0,50`) | `6 h` | `360` | `24 553 297` | `11 310 392` | `188 507` | `31 418` | `99,243` | `306,3` | `61,542` | `246,496` | `2,899` | `17,28` |
| `96 MW` (`0,80`) | `1 h` | `96` | `16 751 924` | `3 509 019` | `36 552` | `36 552` | `29,195` | `337,9` | `92,886` | `224,306` | `3,255` | `12,67` |
| `96 MW` (`0,80`) | `2 h` | `192` | `20 178 508` | `6 935 603` | `72 246` | `36 123` | `56,523` | `327,1` | `79,675` | `233,515` | `3,547` | `14,02` |
| **`96 MW` (`0,80`, ref.)** | **`4 h`** | **`384`** | **`26 084 997`** | **`12 842 092`** | **`133 772`** | **`33 443`** | **`107,011`** | **`309,6`** | **`55,485`** | **`250,311`** | **`4,086`** | **`16,38`** |
| `96 MW` (`0,80`) | `6 h` | `576` | `30 828 012` | `17 585 107` | `183 178` | `30 530` | `150,474` | `290,3` | `35,779` | `263,657` | `4,550` | `16,02` |
| `120 MW` (`1,00`) | `1 h` | `120` | `17 615 090` | `4 372 185` | `36 435` | `36 435` | `36,246` | `335,6` | `89,464` | `225,960` | `4,066` | `14,40` |
| `120 MW` (`1,00`) | `2 h` | `240` | `21 855 014` | `8 612 109` | `71 768` | `35 884` | `69,866` | `323,5` | `73,060` | `237,439` | `4,425` | `14,73` |
| `120 MW` (`1,00`) | `4 h` | `480` | `29 008 562` | `15 765 657` | `131 380` | `32 845` | `130,278` | `301,6` | `43,493` | `258,161` | `5,070` | `16,71` |
| `120 MW` (`1,00`) | `6 h` | `720` | `34 494 700` | `21 251 795` | `177 098` | `29 516` | `180,361` | `278,3` | `20,612` | `273,717` | `5,605` | `17,17` |

- **Hallazgo:** La celda de referencia (`96 MW / 4 h`) reproduce al euro el dato de `year.json` (`12 842 092 €`). Al pasar de `1 h` a `6 h` el ingreso añadido bruto se multiplica `~4,8–5,0×`, pero el rendimiento unitario por MWh instalado cae un `16,5 %` en `96 MW` (`36 552 → 30 530 €/MWh·año`) y los ciclos bajan de `337,9` a `290,3 EFC` por saturación de los tramos horarios caros y límite de generación solar/acceso.

### A2 · Arquetipos del año («¿Esto pasa todos los días?»)

- Sobre los `365` días de `year.json`: **`342` días (`93,7 %`)** tienen `ingreso_híbrido > solo_FV`, y **`23` días (`6,3 %`)** quedan `<= 0 €` en el día aislado porque el horizonte rodante de 48 h retiene carga al final del día para descargarla a mejor precio al día siguiente.
- Percentiles de ingreso añadido diario: `p10 = 3 075,39 €`, `p50 = 32 564,56 €`, `media = 35 183,81 €`, `p90 = 74 815,63 €`.
- Ejemplos medidos:
  - Día de apertura (`2026-05-26`): FV `1 249,95 MWh`, `18` cuartos `< 0 €/MWh` (`−0,39..167,20`), `+54 005,81 €` añadidos.
  - Invierno nublado sin negativos (`2026-01-01`): FV `90,70 MWh`, carga `86,54 MWh`, descarga `0 MWh` (retenida para el día 2), ingreso añadido diario `−5 878,13 €`.
  - Mínimo diario por retención interdiaria (`2026-11-29`): carga `265,10 MWh` al cierre de precios `182,50..247,25 €/MWh`, `−52 687,56 €` en el día contable `d` antes de descargar en `d+1`.
  - Verano soleado sin negativos (`2026-07-01`, mínimo `0,00 €/MWh`): FV `1 401,35 MWh`, recorte evitado (`600 → 231,59 MWh`), `+35 994,27 €`.
  - Máximo diario (`2026-11-02`, mínimo `0,84`, máximo `309,10 €/MWh`): `+146 487,76 €` descargando `516,20 MWh` acumulados del día previo + día actual.
- **Coste técnico medido:** simular 1 día completo con flujo AC `pandapower` (`run_launch_day`) tarda **`135,36 s`**; `365` días completos costarían `~13,7 h` y `~18,14 MB` de Parquet+manifiestos, mientras que **`5` arquetipos curados** suponen **`~254,5 kB`** (`~11,3 min` una sola vez en offline).

### A3 · Precio capturado y canibalización solar (anual y mensual)

| Periodo | Baseload (`€/MWh`) | FV sin recorte (`€/MWh`) | Ratio FV (`%`) | FV solo exportada (`€/MWh`) | Híbrida neta POI (`€/MWh`) | Ratio híbrida (`%`) | Ganancia BESS (`€/MWh`) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `2025-12` | `77,90` | `62,55` | `80,3 %` | `62,55` | `100,70` | `129,3 %` | `+38,15` |
| `2026-01` | `71,67` | `57,01` | `79,5 %` | `61,87` | `105,94` | `147,8 %` | `+44,07` |
| **`2026-02`** | **`16,41`** | **`1,24`** | **`7,5 %`** | **`6,46`** | **`58,21`** | **`354,7 %`** | **`+51,76`** |
| `2026-03` | `41,77` | `10,87` | `26,0 %` | `31,23` | `70,58` | `169,0 %` | `+39,35` |
| `2026-04` | `42,44` | `8,10` | `19,1 %` | `23,68` | `56,18` | `132,4 %` | `+32,50` |
| `2026-05` | `54,23` | `12,93` | `23,8 %` | `23,65` | `57,96` | `106,9 %` | `+34,32` |
| `2026-06` | `69,59` | `27,38` | `39,3 %` | `43,08` | `75,20` | `108,1 %` | `+32,12` |
| `2026-07` | `104,75` | `56,80` | `54,2 %` | `73,13` | `104,67` | `99,9 %` | `+31,54` |
| `2026-08` | `118,24` | `47,58` | `40,2 %` | `59,48` | `109,97` | `93,0 %` | `+50,49` |
| `2026-09` | `143,25` | `61,66` | `43,0 %` | `71,09` | `136,47` | `95,3 %` | `+65,37` |
| `2026-10` | `166,59` | `85,19` | `51,1 %` | `99,03` | `180,50` | `108,4 %` | `+81,47` |
| `2026-11` | `167,89` | `112,38` | `66,9 %` | `126,37` | `220,64` | `131,4 %` | `+94,27` |
| **Año completo** | **`90,00`** | **`40,56`** | **`45,1 %`** | **`60,84`** | **`104,21`** | **`115,8 %`** | **`+43,37`** |

- **Hallazgo:** En primavera (feb–may 2026) la FV sin batería sufre una canibalización extrema: en febrero apenas captura **`1,24 €/MWh`** (`7,5 %` de la media de mercado), mientras la batería eleva el precio capturado neto en el POI a **`58,21 €/MWh`** (`354,7 %`). En el promedio anual, la batería aporta **`+43,37 €/MWh`** sobre la FV sola exportada (`+63,65 €/MWh` respecto a FV sin recorte).

### A4 y A5 · Valor de la previsión y error meteorológico (`2026-05` + `2026-12`)

- **Retrospectiva de mayo 2026 (`31` días, Historical Forecast Open-Meteo vs ERA5):**
  - Horas diurnas evaluadas: `465` h. Error de GHI (`previsto − ERA5`): `MBE = −20,51 W/m²`, `MAE = 35,78 W/m²`, `RMSE = 67,50 W/m²`; producción FV prevista `37 027,2 MWh` vs real ERA5 `38 957,8 MWh` (**sesgo `−4,96 %`**).
  - Ingreso óptimo (previsión perfecta): `1 789 011,90 €` vs `MPC D−1` re-optimizado cada hora: `1 788 130,14 €`.
  - **Coste económico del error de previsión:** **`881,76 €` en el mes (`0,05 %`)**; mediana diaria `15,11 €`, máximo diario `121,78 €` (`23/31` días con error `> 0,01 €`). Al conocer los precios reales OMIE `D−1` y re-optimizar cada hora observando el cuarto actual, el MPC absorbe el `-5 %` de desviación solar casi sin pérdida económica.
- **Registro en vivo (`live-runs`, `2026-12-12..16`, `INVENTARIO_DATOS.md` §3):**
  - Satélite vs previsión (`2026-12-12..15`, `40` h diurnas): `MBE = −24,97 W/m²`, `MAE = 25,51 W/m²`, `RMSE = 45,13 W/m²`.
  - En `2026-12-16` (`today`), `PV prevista 301,86 MWh` vs `260,15 MWh` (`+16,03 %`) causó **`137,74 €`** (`0,27 %`) de diferencia frente al óptimo perfecto.
  - **Incidencia detectada en Fase 1:** `history/forecasts/2026-12-15.json` existe (`557,913 MWh`), pero `daily-ledger.json` dejó `pv_forecast_mwh = null` al cambiar el `registry_hash` (`62670819…` → `aee977ee…`).

### A6 · Degradación y dinero (`cycle_cost` vs ingresos a 10 años, `96 MW / 384 MWh`)

| Coste de ciclado (`€/MWh`) | Añadido Año 1 (`€`) | EFC Año 1 | SoH Año 10 (`%`) | Pérdida cal. Año 10 (`%`) | Pérdida cic. Año 10 (`%`) | Energía útil Año 10 (`MWh`) | Ingreso añadido 10 años (`€`) | Energía desplazada 10 años (`GWh`) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0` | `12 856 678` | `320,9` | `89,25 %` | `3,50 %` | `7,25 %` | `308,46` | `119 771 114` | `1 033,287` |
| `5` | `12 853 620` | `315,2` | `89,37 %` | `3,50 %` | `7,13 %` | `308,88` | **`119 836 719`** | `1 015,474` |
| **`10` (actual)** | **`12 842 092`** | **`309,6`** | **`89,48 %`** | **`3,51 %`** | **`7,01 %`** | **`309,23`** | **`119 809 715`** | **`998,353`** |
| `15` | `12 817 642` | `303,7` | `89,55 %` | `3,55 %` | `6,89 %` | `309,50` | `119 636 296` | `979,625` |
| `20` | `12 796 833` | `300,0` | `89,62 %` | `3,56 %` | `6,82 %` | `309,73` | `119 493 133` | `968,252` |
| `30` | `12 710 257` | `290,2` | `89,81 %` | `3,56 %` | `6,63 %` | `310,40` | `118 836 544` | `937,629` |
| `50` | `12 351 781` | `262,6` | `90,32 %` | `3,59 %` | `6,10 %` | `312,13` | `115 860 839` | `851,309` |

- **Hallazgo:** Sin coste de ciclado (`0 €/MWh`), la batería hace `11,3` ciclos más en el año 1 que a `10 €/MWh` (`+14 586 €` brutos en Año 1), pero la mayor degradación reduce su capacidad acumulada y acaba ingresando **`−38 601 €` menos en 10 años** que a `10 €/MWh` (y `−65 605 €` menos que el óptimo en `5 €/MWh`). Con `10 €/MWh`, `384 MWh` nominales entregan `119,81 M€` en 10 años (`~312 €/kWh` acumulado en valor presente sin descontar), cerrando con `89,48 %` de SoH.

### A7, A8 y A9 · Reproducibilidad, cuadernos y consultas en navegador

- **A7 · Conjunto de datos citable (Zenodo):** `14` archivos ya en el repositorio (`runs/*`, `data/market/omie*.csv`, `data/weather/open_meteo*.csv`) suman exactamente **`2 391 561 B` (`2,28 MiB`)**. Excluyen `REData` y los PDFs `ERNI` de ESIOS por licencia. Con `CITATION.cff`, esquema JSON y doble capa de licencia (código Apache-2.0, artefactos propios CC BY 4.0, OMIE con atribución, Open-Meteo CC BY 4.0), cabe en Zenodo gratuitamente (hasta 50 GB/dataset) con DOI permanente.
- **A8 · Cuadernos reproducibles:** `pandas 2.3.3`, `pyarrow 26.0.1` y `matplotlib 3.11.2` ya están en `engine/.venv`, mientras que `jupyter`, `notebook`, `jupyterlab`, `marimo` y `nbconvert` no están instalados hoy (requerirían un grupo opcional `research` en `engine/pyproject.toml`).
- **A9 · DuckDB-WASM en navegador:** `@duckdb/duckdb-wasm@1.33.1-dev57.0` pesa `149,4 MB` desempaquetado; en red, solo `duckdb-eh.wasm` (`35,91 MB` crudo / **`8,10 MB` gzip**) + worker (`773 kB` / `189 kB` gzip) + loader (`32 kB` / `8,4 kB` gzip) suman **`8,30 MB` transferidos**. Frente al presupuesto de `475 kB` de la aplicación (que ya lee Parquet nativamente con `hyparquet` + `fzstd`), es desproporcionado.

---

## 4. Línea B · Fuentes y APIs externas verificadas (`2026-12-16`)

### Tabla resumen de verificación

| Fuente | Estado (`2026-12-16`) | URL oficial abierta | Muestra guardada (`<= 5 kB`) | Resolución / histórico / latencia | CORS | Licencia |
|---|---|---|---|---|---|---|
| **OMIE Intradiario (IDA1)** | **Verificada** (`200`) | `https://www.omie.es/es/file-access-list` / `marginalpibc_2026121501.1` | `data/research/samples/omie-intraday/2026-12-16.csv` (`2 889 B`) | `15 min` (96 cuartos), ES y PT | No (`null`) | Aviso legal OMIE (citar fuente, no alterar) |
| **OMIE Continuo (SIDC)** | **No verificada** (`404` en ruta probada) | `https://www.omie.es/es/file-access-list` | — | No se localizó fichero público único `precios_mibc` | No | Aviso legal OMIE |
| **OMIE Curvas agregadas (`curva_pbc`)** | **Verificada** (`200`) | `https://www.omie.es/es/file-download?parents=curva_pbc&filename=curva_pbc_20261215.1` | `data/research/samples/omie-curves/2026-12-16.csv` (`5 095 B`) | `15 min` (`H1Q1..`), **`21,29 MB`/día crudo** | No (`null`) | Aviso legal OMIE (citar fuente) |
| **ESIOS API** | **Parcial (catálogo `200`, series `403` sin token)** | `https://www.esios.ree.es/es/pagina/api` y `GET https://api.esios.ree.es/indicators` | No procede (exige token para valores) | `2 085` indicadores catalogados; resolución variable (`5 min`/`15 min`/`1 h`) | No probada | Aviso legal REE (no comercial, no redistribuir sin permiso) |
| **REData (NUEVOS endpoints)** | **Verificada** (`200` diario, `400` horario, `404` potencia, `502` intercambios) | `https://www.ree.es/es/datos/apidatos` (`apidatos.ree.es`) | Probada en vivo (`826 B`); **excluida de git por ADR 0016** | `estructura-generacion`, `emisiones-CO2` y `balance-electrico` solo **diarios** (`200`); horario da `400` | Sí (`*`) | Aviso legal REE (ADR 0016: solo navegador, 0 redistribución) |
| **ENTSO-E Transparency Platform** | **Licencia verificada / API `401` sin token** | `https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions` y `231018_List_of_Data_available_for_reuse.pdf` | No procede (exige token) | API REST XML; requiere token de seguridad | No | `CC BY 4.0` en #18 y #22–#27; **excluye precios DA (Art. 12.1.d)** |
| **Ember (precios e API v1)** | **Verificada** (`200` CSV, OpenAPI `200`) | `https://ember-energy.org/data/` y `https://api.ember-energy.org/v1/openapi.json` | `data/research/samples/ember/2026-12-16.csv` (`855 B`) | CSVs diarios/horarios/mensuales abiertos; API v1 requiere clave gratuita | No probada | **`CC BY 4.0`** (personal y comercial con atribución) |
| **Energy-Charts API (Fraunhofer)** | **Verificada y DESCARTADA** (`200`) | `https://api.energy-charts.info/` (`/price`, `/public_power?country=es`) | Probada en vivo (`1 351 B`); **excluida de git por licencia** | `15 min`, España, incluye `Battery` y `price` | Restringido | **PROHIBIDA** (*«private/internal use only; external use expressly prohibited»*) |
| **REE Capacidad de acceso** | **Parcial (página + Excel WSCR `200`, sin API nodal)** | `https://www.ree.es/es/clientes/generador/acceso-conexion/conoce-la-capacidad-de-acceso` | — | `UmbralesWSCR_NudosRdT.xlsx` (`40,6 kB`) y `BOE-A-2026-24895.pdf`; mapa sin JSON público | No | Aviso legal REE (no comercial) |
| **P.O. y vigencia** | **Cubierta (ADR 0035)** | `vigencia.yml` / API BOE | — | `7/9` normas consolidadas; faltan `TED/82/2026` y `P.O. 7.4` consolidado | Sí (`*` en BOE) | Reutilización BOE |
| **CAMS McClear / ADS** | **No verificada** (exige registro/clave) | `https://ads.atmosphere.copernicus.eu/licences/cc-by` y `soda-pro.com` (`200`) | No procede (exige cuenta) | Satélite / cielo despejado `1 min`–`1 h` | No | `CC BY` (ADS Copernicus) |
| **AEMET OpenData** | **No verificada** (exige API key; WAF bloquea sin clave) | `https://opendata.aemet.es/` (`200` docs y aviso legal) | No procede (exige clave) | Estaciones Mérida / Badajoz; bloqueada por WAF sin token | No | Aviso legal AEMET (gratuita con atribución) |
| **Open-Meteo Ensemble** | **Verificada** (`200`) | `https://open-meteo.com/en/docs/ensemble-api` y `ensemble-api.open-meteo.com/v1/ensemble` | `data/research/samples/open-meteo-ensemble/2026-12-16.json` (`801 B`) | Horaria; `ecmwf_ifs025` (`51` miembros), `icon_seamless` (`40`), `gfs_seamless` (`31`) | Sí (`*`) | `CC BY 4.0` datos; API gratuita no comercial `<10k req/día` |
| **Open-Meteo Historical Forecast** | **Verificada** (`200`) | `https://open-meteo.com/en/docs/historical-forecast-api` y `historical-forecast-api.open-meteo.com/v1/forecast` | `data/research/samples/open-meteo-historical-forecast/2026-12-16.json` (`1 613 B`) | Horaria desde `2025-12-01` (verificada mayo y dic 2026) | Sí (`*`) | `CC BY 4.0` datos; API gratuita no comercial |
| **PVGIS 5.3 (`seriescalc` + `horizon`)** | **Verificada** (`200`) | `https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en` | `pvgis-seriescalc/2026-12-16.json` (`4 943 B`), `pvgis-horizon/2026-12-16.json` (`833 B`) | `2005–2023` (`166 536` h SARAH3+ERA5) + `48` acimuts horizonte | No (`null`) | Uso libre JRC con atribución |
| **NLR / NREL ATB 2025** | **Verificada** (`200`) | `https://data.openei.org/submissions/8759` y `https://atb.nlr.gov/` | `data/research/samples/nrel-atb/2026-12-16.csv` (`3 321 B`) | CSV `2025_v1_Model_Parameters_08-27-2026.csv` (`10,97 MB`); `60 MW / 240 MWh` = `1 372 $/kW` (2023 USD) | No probada | Datos abiertos DOE / OEDI |
| **BatteryArchive / BLAST-Lite** | **Parcial** (`batteryarchive.org` apex `200`, `www.` error SSL; BLAST-Lite `200`) | `https://batteryarchive.org/` y `https://github.com/NatLabRockies/BLAST-Lite` | — | `BLAST-Lite` ya integrado en `ADR 0023` (`BSD-3-Clause`) | No | `BSD-3-Clause` (BLAST-Lite) |
| **MITECO PRETOR / BOE-B** | **PRETOR `404` / BOE-B ya integrado** | `ADR 0036` (`data/references/boe_projects.yaml`) | — | PRETOR `InformesPublicos.aspx` devolvió `404`; BOE-B activo con `13` proyectos | No / Sí (`*` BOE) | Reutilización BOE |

### Detalles clave de indicadores y hallazgos verificados

1. **ESIOS (`GET https://api.esios.ree.es/indicators` abierto sin token):** Se extrajeron `2 085` indicadores del catálogo real el `2026-12-16`. Indicadores exactos localizados (pendientes de lectura de series hasta disponer de `ESIOS_API_KEY`):
   - **Secundaria (aFRR):** requerimientos `630`/`631`, asignación `632`/`633`, precio reserva bajar `634` (nota: precio banda a subir **por localizar** consultando `GET /indicators` filtrando `regulación secundaria` + `precio reserva` o `banda`), energía activada `680`/`681`, precio energía `682`/`683`, componente banda cuarto-horaria `811`.
   - **Terciaria (mFRR):** necesidades `672`/`673`, asignación `674`/`675` y `1883`–`1886`, precio marginal AP `676`/`677`, necesidad cubierta `1891`–`1894`.
   - **Reserva de sustitución (RR):** **por localizar** en esta descarga (la búsqueda exacta de texto en los 2 085 títulos arrojó 0 coincidencias; buscar por `sustitución` o `RR` tras autenticación o en la web `esios.ree.es`).
   - **Restricciones técnicas y desvíos:** restricciones Fase I/II y tiempo real (`701`–`708`, `720`–`723`); gestión y precios de desvíos (`664`–`669`, `686`–`687`, `763`–`764`).
   - **Previsión solar, bombeo y ERNI:** solar prevista (`542`, `543`, `10034`), demanda residual (`10249`), bombeo (`3`, `25`, `73`, `95`, `465`), curtailment ERNI (`2200`–`2202`, `2276`, `10456`–`10462`, `10488`–`10490`).
   - *Cómo obtener el token:* el autor solicita un token personal escribiendo a `consultasios@ree.es` desde `https://www.esios.ree.es/es/pagina/api` y lo guarda en GitHub Secrets como `ESIOS_API_KEY`. Nunca se pide ni se crea cuenta en su nombre.
2. **REData (`apidatos.ree.es`):** Confirmado el `2026-12-16` que ni `estructura-generacion` ni `no-renovables-detalle-emisiones-CO2` aceptan `time_trunc=hour` (`HTTP 400`, incluso con `geo_limit=peninsular&geo_ids=8741`); solo devuelven agregado **diario** (`tCO2 eq.` y `tCO2 eq./MWh`), insuficiente para atribuir CO₂ evitado por desplazamiento horario FV → tarde/noche. `generacion/potencia-instalada` devolvió `404` y `intercambios/todas-fronteras-programados` devolvió `502` («No hay datos») para `2026-12-15`.
3. **Ember vs OMIE (control cruzado real):** El CSV mensual de Ember para España reproduce casi al céntimo nuestras medias mensuales aritméticas de OMIE (`2025-12`: `77,93` vs `77,90`; `2026-06`: `69,58` vs `69,59`; `2026-11`: `167,85` vs `167,89 €/MWh`).

---

## 5. Línea C · Comparativa de almacenamiento (`live-runs` vs alternativas)

Partiendo de los datos reales de `INVENTARIO_DATOS.md` §4 (`358 961 B` en `17` blobs a `2026-12-16`, crecimiento diario de `~48,8–53,0 kB/día`: `44,8 kB` Parquet + `6,1 kB` previsión/índices), la comparativa a 1, 3 y 5 años es:

| Criterio | (a) Seguir en `live-runs` (compactando por mes) | (b) Parquet mensual estático + `DuckDB-WASM` | (c) Supabase Postgres (series 15-min + RLS) | (d) Almacenamiento de objetos gratuito (`Cloudflare R2`) |
|---|---:|---:|---:|---:|
| **Volumen a 1 / 3 / 5 años** | `19,5` / `58,2` / `96,9 MB` | `~18` / `~54` / `~90 MB` + `8,3 MB` WASM | `~13` / `~39` / `~65 MB` (+ índices ~`1,5–2×`) | `~18` / `~54` / `~90 MB` |
| **Coste a 1 / 3 / 5 años** | `0 €` | `0 €` | `0 €` | `0 €` (exige método de pago activo) |
| **Límites verificados (`2026-12-16`)** | GitHub: aviso `50 MiB`, bloqueo `100 MiB`/archivo; repo ideal `< 1 GB` (`< 5 GB` rec.) | Vercel Hobby `100 MB` source upload; paquete DuckDB `149,4 MB` (`8,3 MB` gzip al usuario) | Free: `500 MB` DB, `1 GB` files, `5 GB` egress + `5 GB` cached, **pausa tras 7 días inactivos** | R2 Free: `10 GB-mes`, `1M` op. Class A, `10M` op. Class B, **$0 egress**; `r2.dev` throttled |
| **Latencia en navegador** | `< 150 ms` (`raw.githubusercontent.com`, `ACAO: *`), `hyparquet` ~`40 kB` | `1,5–4 s` primer arranque (descarga `8,3 MB` gzip WASM) | `80–250 ms` vía PostgREST | `50–150 ms` con dominio custom; sin él, `r2.dev` limitado |
| **Complejidad de mantenimiento** | Muy baja (`git` orphan commit + compactación mensual) | Alta (bundle lazy-load, worker WASM, i18n SQL) | Media (`SUPABASE_SERVICE_ROLE_KEY`, migraciones, vigilancia pausa 7 días) | Media (secretos S3 en Actions, dominio custom DNS/Cloudflare) |
| **Riesgo de cambio de plan gratuito** | Muy bajo (repo público GitHub + CDN `raw`) | Igual en datos; alto en tamaño del frontend | Moderado (pausa por inactividad si cron falla 7 días; `500 MB` techo) | Moderado-bajo (requiere tarjeta y cuenta Cloudflare activa) |
| **Reproducibilidad por terceros** | **100 %** desde git | **100 %** si Parquet está en git | Baja (DB externa privada en escritura) | Media (bucket externo fuera de git) |
| **Encaje con licencias (`ADR 0028`)** | Solo OMIE + Open-Meteo + cálculos propios; **REData nunca** (`ADR 0016`) | Igual que (a) | Igual (y evitar guardar datos sin permiso de redistribución) | Igual que (a) |

**Recomendación:** Mantener **la opción (a) evolucionada con compactación mensual de Parquets** (`docs/adr/0037-almacenamiento-historico.md`), leerla en el navegador con `hyparquet` ya existente (descartando DuckDB-WASM por peso), mantener Supabase solo como espejo opcional del resumen diario (`ADR 0025`) y reservar Cloudflare R2 únicamente si dentro de más de una década el histórico se acercase a `~500 MB`.

---

## 6. Línea D · Datos en tiempo real

### Hallazgo crítico de infraestructura (`daily-run.yml`)

Aunque el workflow está programado cada hora (`25 * * * *`, `720 runs/mes` nominales que consumirían `~2 796 min/mes` a `3,88 min/run`), los logs reales de `2026-12-10..16` demuestran una cadencia efectiva de **`1,14 runs/día` (`~133 min/mes` reales)** debido al *throttling* de GitHub Actions sobre crons horarios en repositorios sin actividad constante. Cualquier función nueva en tiempo real debe diseñarse **asumiendo saltos de varias horas entre ejecuciones automáticas**, no fiabilidad subhoraria.

| Dato en tiempo real | Latencia de fuente | Frecuencia de cron | Estado degradado en UI (sin ceros falsos) | Etiqueta exacta de hora | Coste en Actions (`min/mes`) |
|---|---|---|---|---|---|
| **Previsión por conjuntos `ecmwf_ifs025` (B4, D+1)** | Publicado cada `6–12 h`, disponible al instante para mañana (`200`, CORS `*`) | Dentro del mismo `daily-run.yml` existente (solo cuando corre D+1 o cada `6 h`) | Si falla la API: ocultar banda P10–P90 y mostrar aviso explícito *«Banda de incertidumbre meteorológica no disponible para esta ejecución»* | *«Previsión por conjuntos de las `HH:MM` UTC (`51` miembros ECMWF), consultada a las `HH:MM` CET»* | `~+2 s/run` (`+1–2 min/mes` reales, `~+18 min` nominales) |
| **Precios subastas intradiarias OMIE IDA1–3 (B1)** | Publicados tras cada subasta (~`15:50`, `22:50`, `10:50` CET) | Dentro de `daily-run.yml` (solo días `today`/`observed` existentes) | Si falta fichero (`404` / timeout): mostrar despacho `D−1` solo y cartel *«Subastas intradiarias IDA aún no publicadas o no disponibles; mostrando solo mercado diario»* | *«Precios IDA1 (`YYYY-MM-DD HH:MM`), descargados a las `HH:MM` CET»* | `~+1–2 s/run` (`< 1 min/mes`) |
| **REData demanda y estructura diaria (ya en uso / B7)** | En directo desde el navegador (`~5–15 min` en demanda; `D−1` en CO₂ diario) | `0` (consulta cliente `ACAO: *`, `ADR 0016`) | Si REE devuelve `4xx/502` o sin red: tarjeta atenúa el bloque REE con *«Servicio REData temporalmente no disponible»* (nunca `0 MW`) | *«Fuente: Red Eléctrica (REData), dato de las `HH:MM`, consultado a las `HH:MM`»* | `0 min/mes` |
| **OMIE diario + EUMETSAT satélite (ya en uso)** | OMIE `D+1` a `~13:00` CET; EUMETSAT `~1–3 h` | Mismo `daily-run.yml` + retry TLS/backoff (tras fallo `48782492937` de Open-Meteo) | Ya distingue `scheduled` / `today` / `observed`; si un run falla, el sello de última actualización muestra el retraso exacto en horas | *«Dato horario/cuarto-horario hasta las `HH:MM` (`día`), actualizado a las `HH:MM`»* | `~133 min/mes` reales hoy (`2 796` nominales) |

---

## 7. Las cinco mejores propuestas (en detalle)

### Propuesta 1 (64/65) · Precio capturado y canibalización solar (`A3`) — *Prototipo Fase 3*

- **Pregunta del visitante y público:** *«¿Por qué el sol vale cada vez menos a mediodía y cuánto recupera la batería?»* — **Principal** (comprensión directa en 1 gráfico mensual de barra/línea) y **Secundario** (ratios de captura mensuales y definición exacta del recorte económico).
- **Dónde vive en la web:** Dentro de **«El año»**, como una sub-vista o tarjeta analítica junto a la comparativa anual actual («Con batería» vs «Solo FV»). No crea una nueva sección en `PRODUCT.md` ni rompe la pregunta central: la explica por mes.
- **Datos:** Mismas fuentes ya integradas y verificadas (`omie_year_2025-12_2026-11.csv` de OMIE 15 min y `open_meteo_merida_year_2025-12_2026-11.csv` vía Open-Meteo ERA5). **Cero fuentes nuevas.** Atribución vigente en [`docs/DATA_LICENSES.md`](../DATA_LICENSES.md): *«Fuente: OMIE (https://www.omie.es/)»* y *«Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0»*.
- **Contrato de datos:** JSON `capture_prices.json` (y futura extensión de `year.json`) con zona horaria `Europe/Madrid` para agrupación mensual:
  - `annual` y `months[]` (`month`: `YYYY-MM`): `baseload_eur_mwh` (`€/MWh`), `pv_no_curtail_captured_eur_mwh` (`€/MWh`), `pv_only_exported_captured_eur_mwh` (`€/MWh`), `hybrid_net_captured_eur_mwh` (`€/MWh`), `pv_capture_ratio_pct` (`%`), `hybrid_capture_ratio_pct` (`%`), `capture_gain_eur_mwh` (`€/MWh`), más energías MWh del denominador (`pv_deliverable_mwh`, `pv_only_exported_mwh`, `hybrid_net_exported_mwh`).
  - Validación en **Pydantic v2** en `engine/vega/sim/capture.py` y futuro tipo TypeScript/Zod en `packages/schema/`.
- **Pipeline:** Nuevo módulo `engine/vega/sim/capture.py` + subcomando CLI `python -m vega capture` (en fase 3 escribe en directorio temporal; en el futuro se invoca junto a `vega annual`). Frecuencia: estática (cuando cambia el año de referencia o el registro).
- **Interfaz en texto y esquema ASCII:** Debajo de los KPIs anuales de «El año», dos tarjetas resumen (`40,56 → 104,21 €/MWh` anual frente a `90,00 €/MWh` baseload) seguidas de un gráfico mensual con tres series: precio medio de mercado (línea discontinua), precio capturado solo FV (barras bajas en primavera, mínimo `1,24 €/MWh` en feb) y precio capturado híbrido neto en POI (barras altas).

```text
+-------------------------------------------------------------------+
| EL AÑO · PRECIO CAPTURADO (€/MWh)         [Anual: 40,6 -> 104,2]  |
| €/MWh  220 |                                               [H]    |
|        160 |                                        [H]    --- M  |
|        100 | [H] [H]                 --- [H] [H] [H]              |
|         40 | --- --- [H] [H] [H] [H] [F] [F] [F]                  |
|          0 +-[F]-[F]-[f]-[f]-[f]-[f]------------------------------+
|              Dic Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov      |
|  [H] Híbrida POI   [F] Solo FV exportada   --- Media mercado      |
+-------------------------------------------------------------------+
```

- **Trazabilidad:** Cita `[omie-marginal]`, `[open-meteo]`, `[hersbach2020]`, `[scipy-1.16]`, `[huangfu2018]` y los modelos FV en `references.yaml`. Añade entradas `capture:*` en `engine/vega/trace.py` cuando entre en `apps/web/public/runs/`.
- **Riesgos:** Confundir precio capturado «FV sin recorte económico» (`40,56 €/MWh`) con «FV exportada tras recortar precios negativos» (`60,84 €/MWh`); mitigado nombrando y explicando ambos denominadores de forma explícita.
- **Coste:** `0` llamadas/día, `0 min/mes` en Actions, `< 4 kB` de JSON estático al año.
- **Esfuerzo y aceptación:** `1,5 días` (motor + CLI + tests) + `1 día` futuro en web. Aceptación: `annual.hybrid_net_captured_eur_mwh` multiplicado por `poi_export_gwh` coincide con `revenue_eur` de `year.json` dentro de `±1 €`, `mypy --strict`, `pytest` y `check_citations.py` en verde.

---

### Propuesta 2 (63/65) · «¿Cuánta batería?» Matriz de sensibilidad `P × duración` (`A1`) — *Prototipo Fase 3*

- **Pregunta del visitante y público:** *«¿Por qué 96 MW / 384 MWh y no una batería más pequeña o de más horas?»* — **Principal** (visualizar rendimientos decrecientes frente al tamaño) y **Secundario** (ingreso marginal por `€/MW·año` y `€/MWh·año` a acceso fijo).
- **Dónde vive en la web:** Dentro de **«El año»** o en «Cómo está hecho · Diseño de la planta» (junto a la comparativa de proyectos reales del BOE de `ADR 0036`). No crea nueva vista ni añade cálculo en el cliente.
- **Datos:** Mismas series OMIE 15 min y Open-Meteo ERA5 del repositorio + registro (`data/registry/`). **Cero fuentes nuevas.**
- **Contrato de datos:** JSON `bess_sensitivity.json` con metadatos de contorno fijo (`pv_peak_mw`, `poi_access_mw`, `cycle_cost_eur_per_mwh`, `pv_only_revenue_eur`), `power_ratios` (`[0.25, 0.50, 0.80, 1.00]`), `durations_h` (`[1, 2, 4, 6]`), y `cells[16]` con `p_bess_mw`, `e_nom_mwh`, `duration_h`, `ratio_to_access`, `revenue_eur`, `added_revenue_eur`, `added_rev_per_mw_eur_yr`, `added_rev_per_mwh_eur_yr`, `bess_discharged_gwh`, `bess_equivalent_cycles`, `pv_curtailed_gwh`, `poi_export_gwh`, `bess_aux_gwh`, `is_reference` (`bool`), y campos opcionales `soh_year_10_pct`. Validado con **Pydantic v2**.
- **Pipeline:** Nuevo módulo `engine/vega/sim/sensitivity.py` + subcomando `python -m vega sensitivity` (escribe en directorio temporal durante fase 3; precalculado bajo demanda solo cuando cambia el año base o el registro).
- **Interfaz en texto y esquema ASCII:** Matriz interactiva 4×4 precalculada donde el visitante elige potencia (`30..120 MW`) y duración (`1..6 h`), marcando la celda de referencia (`96 MW / 4 h`, `+12,84 M€`) e indicando cuánto cae el ingreso marginal por MWh (`36 552 → 30 530 €/MWh·año`). Nota explícita: *«Ingreso operativo bruto adicional; no descuenta inversión ni mantenimiento»*.

```text
+-------------------------------------------------------------------+
| ¿CUÁNTA BATERÍA? · INGRESO AÑADIDO (M€/año)  [162 MWp / 120 POI]  |
| Potencia \ Duración |   1 h   |   2 h   |   4 h    |   6 h        |
|---------------------+---------+---------+----------+--------------|
|  30 MW (0,25×POI)   |  1,10 M |  2,19 M |  4,12 M  |  5,73 M      |
|  60 MW (0,50×POI)   |  2,20 M |  4,37 M |  8,17 M  | 11,31 M      |
|  96 MW (0,80×POI)   |  3,51 M |  6,94 M | [12,84M] | 17,59 M      |
| 120 MW (1,00×POI)   |  4,37 M |  8,61 M | 15,77 M  | 21,25 M      |
| Nota: valores brutos sin CAPEX; celda marcada = planta actual.    |
+-------------------------------------------------------------------+
```

- **Trazabilidad:** Cita `[omie-marginal]`, `[open-meteo]`, `[hersbach2020]`, `[scipy-1.16]`, `[huangfu2018]` y los ADR `0001`/`0002`/`0020`/`0022`.
- **Riesgos:** Interpretación errónea como tamaño «óptimo financiero» sin mostrar costes de inversión (CAPEX/O&M); mitigado con aviso contractual en el manifiesto y, a futuro, cruce opcional con `B5` (ATB). Tiempo de cálculo offline `~4,1 min` (`~6,5 min` si se activa degradación en las 16 celdas).
- **Coste:** `0` llamadas/día, `0 min/mes` en Actions, `~6 kB` de JSON estático.
- **Esfuerzo y aceptación:** `2 días` (motor + CLI + tests) + `1 día` futuro en web. Aceptación: la celda `is_reference=true` (`96 MW / 384 MWh`) reproduce `bess_added_revenue_eur = 12 842 092 €` de `year.json`, monotonía creciente con `P` y con `duración`, `mypy --strict` y tests en verde.

---

### Propuesta 3 (61/65) · Variabilidad interanual y horizonte con PVGIS 5.3 multi-año (`B3`)

- **Pregunta del visitante y público:** *«¿Fue 2026 un año solar normal o excepcional para esta planta en Mérida?»* — **Principal** (contexto claro sobre un promedio histórico) y **Secundario** (distribución `2005–2023`, pérdidas por horizonte local).
- **Dónde vive en la web:** En **«El año»** (indicador de percentil del año actual dentro de la serie histórica `2005–2023`) y en **«Cómo está hecho · Validación»** (junto al benchmark TMY de PVGIS ya existente).
- **Datos:** API pública PVGIS 5.3 verificado el `2026-12-16`:
  - `https://re.jrc.ec.europa.eu/api/v5_3/seriescalc` (`166 536` horas `2005–2023`, SARAH3 + ERA5, muestra `data/research/samples/pvgis-seriescalc/2026-12-16.json`, `4 943 B`).
  - `https://re.jrc.ec.europa.eu/api/v5_3/printhorizon` (`48` sectores de elevación solar, muestra `data/research/samples/pvgis-horizon/2026-12-16.json`, `833 B`).
  - **Borrador fila `DATA_LICENSES.md`:** Ya cubierta bajo la fila `PVGIS (JRC)` existente (*«Data and calculations based on PVGIS – © European Union, Joint Research Centre»*), añadiendo el detalle de los endpoints `v5_3/seriescalc` y `v5_3/printhorizon` (`verificado 2026-12-16`).
- **Contrato de datos:** JSON `pvgis_interannual.json` (`years: 2005..2023`, `annual_ghi_kwh_m2`, `annual_pv_yield_gwh`, `p10_gwh`, `p50_gwh`, `p90_gwh`, `reference_year_percentile`, `horizon_loss_pct`), validado con Pydantic v2.
- **Pipeline:** Nuevo módulo `engine/vega/data/pvgis_multiyear.py` + `vega validation multiyear` (ejecución manual anual, nunca en cron horario).
- **Interfaz en texto y esquema ASCII:** Un diagrama de barras/banda P10–P50–P90 con los 19 años históricos (`2005–2023`) y un marcador destacando la posición del año simulado (`324,4 GWh`), más el perfil mínimo de horizonte en Mérida.

```text
+-------------------------------------------------------------------+
| ¿FUE UN AÑO NORMAL? · PRODUCCIÓN FV 2005-2023 (PVGIS SARAH3)      |
| GWh  350 |       [x]                                [x]           |
|      325 |   [x] [x] [x] [x]  ---P90--- (*)2026 [x] [x]           |
|      300 |   [x] [x] [x] [x] [x] [x] [x] [x] [x] [x] [x] [x]      |
|      275 +---05--07--09--11--13--15--17--19--21--23---------------+
|  P10 / P50 / P90 histórico (19 años) vs (*) año de referencia.    |
+-------------------------------------------------------------------+
```

- **Trazabilidad:** Cita `[pvgis-5.3]` en `references.yaml` y se registra en `validation/*.json` y `trace.json`.
- **Riesgos:** Límite de velocidad de PVGIS (`~30 req/s`) y divergencia metodológica entre `PVGIS-SARAH3` y `ERA5/IFS`; mitigado al consultar 1 sola vez y declarar el origen de cada serie.
- **Coste:** `0` llamadas/día, `0 min/mes` en Actions, `< 15 kB` de JSON estático.
- **Esfuerzo y aceptación:** `2 días`. Aceptación: descarga y parseo sin errores sobre la muestra `pvgis-seriescalc` (`166 536` horas completas sin años partidos) + tests offline en verde.

---

### Propuesta 4 (61/65) · Conjunto de datos citable en Zenodo (`A7`)

- **Pregunta del visitante y público:** *«¿Puedo descargar, auditar y citar formalmente estos datos en un trabajo o estudio?»* — **Secundario** (investigadores, estudiantes, docentes) y **Principal** (confianza y transparencia abierta).
- **Dónde vive en la web:** En **«Cómo está hecho · Descargas y trazabilidad»** (`/historico` y pie metodológico), como insignia DOI + enlace al depósito Zenodo y archivo `CITATION.cff` en raíz.
- **Datos:** Empaqueta exclusivamente los `14` archivos ya verificados y redistribuibles (`2 391 561 B` / `2,28 MiB`: Parquets + manifiestos + `year.json` + `year_erni.json` + `voltage_control.json` + `trace.json` + CSVs de OMIE y Open-Meteo), excluyendo explícitamente `REData` (`ADR 0016`) y PDFs `ERNI` (`ADR 0029`). **Cero fuentes nuevas.**
- **Contrato de datos:** Archivo `CITATION.cff` (CFF 1.2.0) + `.zenodo.json` con metadatos, licencia por capa (`Apache-2.0` código, `CC BY 4.0` datos generados y Open-Meteo, OMIE aviso legal) + `datapackage.json` (Frictionless Data) describiendo unidades, signos (`p_bess_mw > 0` descarga) y zona horaria (`UTC` e `Europe/Madrid`).
- **Pipeline:** Comando `python -m vega dataset export --out-dir ...` + flujo GitHub Release → Zenodo automático cuando se publica etiqueta `v*`.
- **Interfaz en texto y esquema ASCII:** Bloque compacto en «Cómo está hecho» con botón de copia de cita BibTeX/IEEE, DOI y lista exacta de lo que incluye y excluye el paquete por licencia.

```text
+-------------------------------------------------------------------+
| DATOS ABIERTOS CITABLES (ZENODO · 2,28 MiB)                       |
| DOI: 10.5281/zenodo.<pendiente>   Licencias: Apache-2.0 / CC BY   |
| Incluye: año 15 min, día tipo, eventos RMS, OMIE, Open-Meteo      |
| Excluye por licencia: REData (REE) y boletines ERNI completos     |
| [Descargar paquete]   [Copiar cita BibTeX]                        |
+-------------------------------------------------------------------+
```

- **Trazabilidad:** El propio paquete incluye `trace.json` y `bibliography.json` fijados al `commit` de la etiqueta publicada.
- **Riesgos:** Que se empaquete inadvertidamente un fichero de `REData` o `ESIOS`; mitigado con lista blanca explícita en el exportador y test en `pytest`.
- **Coste:** `0` llamadas/día, `0 min/mes` en Actions, `0 €` de almacenamiento (alojado en Zenodo en cada release).
- **Esfuerzo y aceptación:** `2 días`. Aceptación: `vega dataset export` genera paquete autocontenido con SHA-256 verificable y un test comprueba que ningún path pertenece a dominios excluidos.

---

### Propuesta 5 (59/65) · Degradación y dinero: coste de ciclado a 10 años (`A6`)

- **Pregunta del visitante y público:** *«¿Compensa exprimir la batería todos los días o es más rentable cuidar su vida útil?»* — **Principal** (conexión intuitiva entre uso diario, desgaste y euros) y **Secundario** (curva paramétrica `cycle_cost` vs SoH BLAST-Lite y valor acumulado a 10 años).
- **Dónde vive en la web:** En **«El año · Degradación a 10 años»**, justo debajo de la curva actual de pérdida de capacidad (`89,48 %` al año 10).
- **Datos:** Mismos datos y modelos actuales (`omie-marginal`, `open-meteo`, `hersbach2020`, `blast-lite`, `gasper2023`, `safari2011`). **Cero fuentes nuevas.**
- **Contrato de datos:** Array `degradation_sensitivity[]` añadido al artefacto anual con puntos para `cycle_cost_eur_per_mwh ∈ {0, 5, 10, 15, 20, 30, 50}`: `year1_added_revenue_eur`, `bess_equivalent_cycles`, `soh_year_10_pct`, `calendar_loss_year_10_pct`, `cycling_loss_year_10_pct`, `projected_added_revenue_10yr_eur`. Validado con Pydantic v2.
- **Pipeline:** Extensión de `engine/vega/sim/annual.py` precalculada únicamente cuando cambia el año base o el registro (`~118 s` para 7 puntos).
- **Interfaz en texto y esquema ASCII:** Pequeño selector o gráfica dual («Ingreso 10 años» frente a «SoH restante al año 10») marcando el compromiso actual de `10 €/MWh` (`89,48 %` SoH y `119,81 M€`).

```text
+-------------------------------------------------------------------+
| ¿CUIDAR LA BATERÍA O EXPRIMIRLA? · 10 AÑOS (96 MW / 384 MWh)     |
| Coste ciclado  | Ciclos/año | SoH año 10 | Ingreso añadido 10a   |
|----------------+------------+------------+------------------------|
|  0 €/MWh       |   320,9    |  89,25 %   |  119,77 M€            |
|  5 €/MWh       |   315,2    |  89,37 %   |  119,84 M€  (máx)     |
| 10 €/MWh (act) |   309,6    |  89,48 %   |  119,81 M€            |
| 50 €/MWh       |   262,6    |  90,32 %   |  115,86 M€            |
+-------------------------------------------------------------------+
```

- **Trazabilidad:** Enlaza directamente con `ADR 0022`, `ADR 0023` y las referencias `[blast-lite]`, `[gasper2023]`, `[safari2011]`.
- **Riesgos:** La proyección a 10 años repite el perfil meteorológico y de precios del año 1 (sin tasa de descuento ni reposición de celdas); debe declararse en el texto junto a la tabla.
- **Coste:** `0` llamadas/día, `0 min/mes` en Actions, `< 2 kB` añadidos a `year.json`.
- **Esfuerzo y aceptación:** `1–2 días`. Aceptación: reproduce exactamente `89,48 %` SoH en `10 €/MWh` y verifica el cruce de pérdidas de ingreso acumulado a 10 años entre `0` y `5 €/MWh`.

---

## 8. Listas de cierre

### Descartadas

- **Energy-Charts API (Fraunhofer ISE):** Descartada automáticamente por licencia incompatible (*«for private and internal use only. The utilization of any data, whether in its raw or derived form, for external or commercial purposes is expressly prohibited»*, `2026-12-16`).
- **ENTSO-E Transparency Platform · Precios día siguiente (`Art. 12.1.d`):** Descartada por quedar expresamente excluida de la lista oficial de reutilización libre `CC BY 4.0` (`231018_List_of_Data_available_for_reuse.pdf`, consultada `2026-12-16`).
- **Consultas SQL en navegador con `DuckDB-WASM` (`A9`):** Descartada por coste desproporcionado de ancho de banda (`8,30 MB` gzip frente a `475 kB` de presupuesto) cuando el frontend ya lee Parquet nativamente con `hyparquet` + `fzstd`.
- **REData `estructura-generacion` y `emisiones-CO2` horarios (`B7`):** Descartada para cálculo de CO₂ evitado por desplazamiento horario porque la API devuelve `HTTP 400` con `time_trunc=hour` y solo entrega agregados diarios (`2026-12-16`), además de no ser redistribuible (`ADR 0016`).
- **Base de datos Postgres como almacenamiento principal de series 15-min (`Línea C op. c`):** Descartada frente a `live-runs` compactado por límite de `500 MB`, pausa tras 7 días de inactividad del plan gratuito y necesidad de secretos (`ADR 0037`).
- **Duplicación de vigilancia normativa (`P.O.`) y anuncios `BOE-B`:** Ya resueltas en `vigencia.yml` (`ADR 0035`) y `data/references/boe_projects.yaml` (`ADR 0036`).

### No verificadas (estado a `2026-12-16` y qué falta para verificarlas)

- **ESIOS API · series de servicios de ajuste (`aFRR` banda a subir, `RR`, `mFRR`, desvíos, ERNI):** Catálogo de `2 085` indicadores leído sin token y muchos IDs ya localizados (`630–634`, `672–677`, `680–683`, `701–723`, etc.), pero la descarga de series devuelve `403` sin `x-api-key` personal y falta localizar en catálogo el identificador de reserva de sustitución (`RR`) y banda aFRR subir; **falta:** que el autor solicite `ESIOS_API_KEY` a `consultasios@ree.es` y autorice el contorno de uso bajo el aviso legal de REE.
- **ENTSO-E API · series de balanceo (`#22–#26`) y desbalance (`#27`) `CC BY 4.0`:** Lista legal verificada, pero las llamadas API devuelven `401` sin token; **falta:** token de seguridad de ENTSO-E aprobado por el autor.
- **Ember Data API v1 (`/electricity-generation/monthly`, `/carbon-intensity/monthly`):** OpenAPI verificada (`CC BY 4.0`), pero las consultas JSON devuelven sin token solo la documentación; **falta:** clave gratuita generada en `https://ember-energy.org/data/api/` (mientras tanto los CSV/ZIP públicos sí descargan sin clave).
- **AEMET OpenData:** Documentación abierta (`200`), pero llamada sin token rechazada por el WAF; **falta:** clave personal gratuita de AEMET OpenData y consulta real a estaciones cercanas (`Mérida`/`Badajoz`).
- **CAMS McClear / Atmosphere Data Store (`ADS`):** Licencia `CC BY` y documentación verificadas (`200`), sin llamada real de descarga; **falta:** cuenta gratuita ADS y clave API.
- **OMIE mercado intradiario continuo (`SIDC`):** La ruta probada (`precios_mibc_YYYYMMDD.1`) devolvió `404`; **falta:** inspeccionar el índice completo de ficheros `file-access-list` de OMIE o las estadísticas mensuales de continuo.
- **REE Capacidad de acceso nodal (`Mérida 220/400 kV`) y MITECO `PRETOR`:** `UmbralesWSCR_NudosRdT.xlsx` y `BOE-A-2026-24895.pdf` respondieron `200`, pero el visor interactivo nodal de REE no expone un endpoint JSON/CSV abierto verificado y `PRETOR InformesPublicos.aspx` dio `404`; **falta:** localizar los ficheros adjuntos oficiales por distribuidora/transportista o confirmar si MITECO movió la URL de PRETOR.
- **BatteryArchive (`www.` error SSL / apex `200`):** Pendiente de descargar un dataset CSV de celdas LFP concretas bajo su endpoint operativo sin `www`.

### Preguntas para el autor (solo decisiones de alcance, tokens o licencias)

1. **Tokens y secretos de APIs externas:** ¿Quieres solicitar e introducir `ESIOS_API_KEY` (para estudiar el valor de `aFRR`/`mFRR` y desvíos en el prototipo económico), token de `ENTSO-E`, o claves gratuitas de `AEMET OpenData` / `CAMS` / `Ember API v1`? Si alguno no entra en este alcance, lo cerramos explícitamente.
2. **Licencias de REE / ESIOS y Open-Meteo:**
   - Para `ESIOS` (servicios de ajuste): el aviso legal de REE restringe a uso informativo no comercial y sin redistribución de series; ¿aceptas usar los precios de ajuste solo como parámetro resumen calibrado (al modo de `year_erni.json`) o prefieres evitar series con restricción?
   - Para **Open-Meteo Ensemble** (`ecmwf_ifs025` en tiempo real `D+1`): confirma que la web pública sigue bajo uso no comercial (`< 10 000 req/día` en `daily-run.yml`, nunca desde el navegador del visitante).
3. **Radar Normativo (`ADR 0035` y `ADR 0036`):** ¿Cuál es la URL del repositorio de tu Radar Normativo y cómo deseas conectar los secretos `VIGENCIA_URL` y `RADAR_READ_TOKEN` para activar `vigencia.yml` sin duplicar el seguimiento de `BOE-B`?
4. **Almacenamiento histórico (`ADR 0037`) y Zenodo (`A7`):** ¿Apruebas pasar a compactación mensual de Parquets en `live-runs` según el borrador `ADR 0037`, y quieres enlazar el repositorio con Zenodo para activar el DOI de la propuesta `A7`?
5. **Prototipos Fase 3 y futura integración visual:** Los dos prototipos elegidos sin bloqueo de tokens son **A3 (Precio capturado y canibalización, `ADR 0038`)** y **A1 (Matriz de sensibilidad `P × duración`, `ADR 0039`)**; una vez revisados sus PRs en borrador, ¿deseas enmendar `docs/PRODUCT.md` para integrarlos en «El año»? (Si integrases `B5` NLR ATB para retorno financiero en `A1`, ¿prefieres mantener costes `ATB` de EE. UU. debidamente rotulados o buscar una referencia europea equivalente?)
