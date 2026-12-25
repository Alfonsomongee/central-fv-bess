# ADR 0013 — Tolerancias de validación y fuentes secundarias de normas de pago

- Estado: aceptada (el autor pidió el 2026-12-10 cerrar la auditoría prelanzamiento 2.4 con este ADR y la revisión independiente del hito; incorpora los hallazgos de esa revisión)
- Fecha: 2026-12-10

## Contexto
`docs/VALIDATION.md` declara una tolerancia por caso y avisa: «Las tolerancias son propuestas
iniciales; ajustarlas exige ADR». La revisión independiente de la semana 1 (hallazgos M2 y M3,
`docs/OPEN_QUESTIONS.md`) encontró tolerancias que los tests aplican y el documento no recoge.
El inventario de `engine/tests/validation/` del 2026-12-10 confirma tres grupos:

1. **«Exacto» en §1.** Los tests de SoC, límite del POI, `|S|` de convertidores y `|Q_POI|`
   comparan con una holgura de `1e-6` en la unidad de la magnitud (o `1e-9` cuando no interviene un
   solver). Es inevitable: pandapower (Newton-Raphson), HiGHS y la integración del SoC trabajan en
   coma flotante y con tolerancia de convergencia propia. El documento no lo dice.
2. **Casos de §2 con tolerancia en el test y no en el documento:** día claro (§2.1), tiempo de
   descarga (§2.2), caso de ejemplo de ANDES, estabilidad a 30 s y estatismo estacionario (§2.4).
3. **Comprobaciones de coherencia de artefactos publicados** (sumas de series frente a KPI del
   manifiesto redondeadas, reproducción de KPI del evento) que no son validación física pero
   necesitan una cota escrita.
4. **Un caso que no cumple y cuyo test lo disimulaba.** El test del rendimiento anual frente a
   PVGIS exigía `diff_pct > 0` en lugar de `≤ 3 %`: una tolerancia redefinida a la medida del
   resultado, aunque el fallo estuviera declarado en MODEL_CARD.
5. **Una norma de pago verificada con fuentes secundarias** (`c_max` de IEC 60909-0, auditoría 2.4)
   sin una regla escrita sobre cuándo eso basta para `verified: true`.

Este ADR no amplía ninguna tolerancia: escribe las que ya aplicaban los tests, dice cuáles son
contrastes débiles y deja el fallo de PVGIS como fallo.

## Decisión

### 1. «Exacto» en VALIDATION §1
«Exacto» significa: **sin tolerancia de modelado**, con una holgura numérica que solo cubre la
aritmética de coma flotante y la convergencia de los solvers.
- Magnitudes que salen de un solver (pandapower, HiGHS, integración del SoC): `≤ 1e-6` en la
  unidad de la magnitud (`MW`, `Mvar`, `MVA`, `%` de SoC, `MWh`). Es del orden de la tolerancia de
  convergencia de Newton-Raphson de pandapower (`tolerance_mva = 1e-8` por defecto en `runpp`,
  comprobado en pandapower 3.5.6) multiplicada por el número de
  pasos y conversiones de base, y queda seis órdenes por debajo de la resolución que muestra la UI.
- Identidades aritméticas sin solver (p. ej. `disponible = generada + recortada`, `|ángulo| ≤
  límite`, signo de `p_bess_mw`): `≤ 1e-9` absoluto.
- Una holgura mayor exige enmendar este ADR.

### 2. Reproducibilidad entre plataformas (§1, `≤ 1e-9` relativo)
«Relativo» se mide **por columna frente al máximo absoluto de esa columna**, no punto a punto:
una señal que vale ~0 por construcción (`p_bess_mw` en reposo) se juzga a la escala de la señal y no
se divide por ~0. Es lo que ya hace `test_launch_day_run.py`.

**Enmienda del 2026-12-25: empates del MILP en el año entero.** Con precios repetidos o negativos hay días con dos
programas de batería que valen lo mismo salvo el peso que rompe los empates, y cada plataforma puede elegir uno. Ahí no
cabe exigir `1e-9`: el resultado es otro igual de bueno, no el mismo con ruido. Al repetir el año fuera de la plataforma
que lo publicó se acepta solo esto, y en no más de 3 días de 365:
- las mismas energías, SoC y precios del día, sin más holgura que el redondeo del fichero;
- un ingreso que se aparta como mucho `1,01e-3 €/MWh` (el peso de los desempates de `optimize_arbitrage`) por los MWh
  cargados y descargados ese día;
- una temperatura máxima de celda que se aparta `≤ 0,1 °C`, porque la misma energía va en otros cuartos.

En la plataforma que publicó, la repetición sigue siendo exacta, byte a byte, y `vega raster` no escribe nada si no lo es.
Esta cota se fija después de ver el caso, en contra de la regla del apartado 8, y por eso se dice: Linux se apartó
en 2 días, hasta `0,078 €` (cota de ese día, `0,57 €`) y `0,048 °C`. La del ingreso sale de los pesos y no de la medida; la de la
temperatura es de criterio.

### 3. Tolerancias de §2 que pasan al documento
| Caso | Tolerancia | Por qué esta cifra |
|---|---|---|
| §2.1 Día claro `2026-05-26` frente a Ineichen, ventana 07–17 h CEST | `≤ 2 %` en energía AC | Ineichen con turbidez de Linke climatológica difiere de la irradiancia real de un día despejado en unos pocos puntos; `2 %` detecta un error de modelo (p. ej. un factor de pérdidas mal aplicado) sin exigir un día idealmente claro. **Contraste débil:** la ventana se fijó con el día ya elegido, viendo las nubes de la tarde. Se sustituirá por días despejados seleccionados por índice de claridad sobre la serie meteorológica (`OPEN_QUESTIONS`) |
| §2.1 Día claro, día completo | `≤ 10 %` en energía AC | Solo descarta un error grueso; no es validación |
| §2.2 Tiempo de descarga a `P_nom` de `SoC_max` a `SoC_min` | `≤ 1e-4 h` frente a `E_nom·(SoC_max − SoC_min)·η_dis / P_nom` | Error de discretización del paso de `0,01 h` en el cruce del límite; `1e-4 h` = 0,36 s |
| §2.3 Caso IEEE de 9 barras | `V` de barra `± 5e-4 pu`; `P` del nudo de referencia `rel ≤ 1e-3` | Los valores de referencia del test (punto de operación de MATPOWER `case9`) están escritos con 4 decimales en tensión y 5 cifras en potencia: la tolerancia es del orden de la última cifra escrita. Es un control de la cadena de herramientas, no de un modelo propio |
| §2.4 Caso de ejemplo de ANDES (`ieee14/ieee14_solar.xlsx`) | `f` inicial `60 ± 0,01 Hz`; nadir en `[59,90, 59,99] Hz`; `f` final `60 ± 0,02 Hz`; `V ≥ 0,95 pu`; `P` del FV `35 ± 0,5 MW` al inicio y al final | ANDES no publica una curva de referencia numérica de este caso. Es un **control de plausibilidad** de la cadena de herramientas (arranca en régimen, cae y se recupera), no una comparación punto a punto. VALIDATION §2.4 se reescribe para decirlo así |
| §2.4 Estabilidad a 30 s tras la contingencia | `V_POI ∈ [0,95, 1,05] pu` en GFM y GFL | Banda normal de operación en régimen permanente; comprueba ausencia de colapso, no calidad de la respuesta |
| §2.4 Estatismo estacionario GFM a 30 s frente a `ΔP = −(S/R)·Δf/f₀` | `≤ 2 %` sobre `P` total, `≤ 3 %` sobre `ΔP` | A 30 s el sistema aún no ha alcanzado el régimen del todo (la frecuencia sigue moviéndose con la constante del regulador `TGOV1`); `3 %` sobre una magnitud pequeña (`ΔP`) es la cota más estricta que deja margen a ese residuo |
| §2.4 GFL mantiene la consigna | `|P_final − P_inicial| ≤ 1 MW` (≈ 1 % de `P_nom`) | `REGCP1 + REECA1` sin lazo de frecuencia debe volver a su consigna |
| §2.4 Orden físico GFM frente a GFL | nadir GFM > nadir GFL; `|RoCoF|` GFM < GFL; pico de `P` GFM > pico GFL `+ 15 MW` | Guarda de regresión del resultado cualitativo del capítulo 6, no validación. El umbral de `15 MW` queda por debajo de la diferencia medida (`26,6 MW`) para que un cambio de parámetros que borre la ventaja GFM no pase inadvertido |

Las tolerancias que ya estaban en VALIDATION (`≤ 0,1°` seguidor, `≤ 3 %` PVGIS, `± 0,5 pp` RTE,
`≤ 0,5 %` / `≤ 2 %` flujo de cargas, `≤ 1 %` / `≤ 5 %` / `≤ 0,1 %` dinámica, `≤ 0,5 %` ingresos,
`≤ 1 %` cajas envolventes) **no cambian**.

### 4. Coherencia de artefactos publicados (no es validación física)
- Suma de una serie publicada × `Δt` frente a la KPI del manifiesto: `≤ 1e-3 MWh` y `≤ 1e-2 €`,
  porque el manifiesto redondea las KPI de energía a 3 decimales y las de euros a 2.
- Reproducción de las KPI del evento RMS (`f_nadir`) frente a un run nuevo: `≤ 1e-4 Hz`.
- Coherencia de registro (p. ej. DC instalada de la implantación frente a `pv.dc_power_mwp`,
  `rel ≤ 2e-3`; DC/AC derivado, `abs ≤ 0,005`): la implantación es discreta (módulos y strings
  enteros) y no puede reproducir la cifra de diseño exacta.

### 5. Margen medido (para que se vea que no son tolerancias a medida)
| Caso | Medido | Tolerancia |
|---|---|---|
| Balance de potencias del run publicado | `9,5e-17 pu` | `1e-6 pu` |
| Seguidor frente a fórmula analítica | `≤ 1e-12°` | `0,1°` |
| Día claro, ventana núcleo | `0,50 %` | `2 %` |
| RTE en ciclo completo | `88,00 %` (registro `88 %`) | `± 0,5 pp` |
| Flujo de cargas frente a cálculo manual | `< 0,001 %` | `0,5 %` / `2 %` |
| RoCoF₀ / `Δf_nadir` analíticos | `0,71 %` / `0,007 %` | `1 %` |
| Paso a la mitad sobre `Δf_nadir` | `0,00017 %` | `0,1 %` |
| Estatismo estacionario a 30 s | `0,44 %` (`P`) / `2,37 %` (`ΔP`) | `2 %` / `3 %` |
| **Rendimiento FV anual frente a PVGIS** | **`+4,3 %`** | **`3 %`: no cumple (decisión 6)** |

El estatismo sobre `ΔP` (`2,37 %` frente a `3 %`) es el caso con menos margen. Si un cambio de
parámetros de `dynamics.yaml` lo supera, la respuesta correcta es alargar la ventana de simulación
hasta el régimen, no ampliar la tolerancia.

### 6. El fallo de PVGIS es un fallo
El test del rendimiento anual completo exige `≤ 3 %` y se marca `xfail(strict=True)` con la razón
y el enlace a la pregunta abierta. Así el fallo aparece en cada ejecución, y el día que el modelo
cumpla (auditoría 3.2: término de baja irradiancia) el test falla hasta que se retiren el `xfail`,
la nota de MODEL_CARD y la pregunta abierta. Las magnitudes intermedias (irradiancia en el plano,
cadena sin término térmico) siguen siendo tests normales con `≤ 3 %`. La causa no está aislada:
`vega.pv.benchmark` agrupa el término térmico y el de baja irradiancia, y la UI lo dice así.

### 7. Normas de pago verificadas con fuentes secundarias
Un parámetro `normative` cuya norma es de pago y no se ha consultado puede pasar a `verified: true`
solo si:
- dos fuentes secundarias independientes y públicas reproducen el mismo valor y apartado;
- `source` dice «norma original no consultada» y nombra ambas fuentes;
- `section` cita el apartado de la norma y su reproducción en la fuente enlazada;
- la verificación la hace el subagente `source-verifier`.
Primer caso: `grid.sc_voltage_factor_cmax_ratio` (`c_max = 1,10`, IEC 60909-0:2016 Tabla 1), que
pasa de `kind: design` a `kind: normative` con `section` y URL canónica de arXiv.

### 8. Regla para el futuro
Toda tolerancia de un test de `engine/tests/validation/` cita el apartado de VALIDATION que la fija.
Una tolerancia nueva o más holgada exige enmendar este ADR antes del cambio, nunca después de ver el
resultado.

## Consecuencias
- `docs/VALIDATION.md` §1 define «exacto» y «relativo», §2.1, §2.2 y §2.4 recogen las tolerancias de
  la tabla 3, y se añade un apartado de coherencia de artefactos (tabla 4).
- Se cierra la pregunta de `docs/OPEN_QUESTIONS.md` sobre tolerancias ausentes (M2, M3).
- No cambia ningún modelo ni ninguna tolerancia en vigor. Cambian el test de PVGIS (decisión 6) y
  los metadatos de `c_max` (decisión 7); este último cambia el `registry_hash` y obliga a
  regenerar los artefactos publicados, sin que cambie ningún resultado numérico.
- El fallo PVGIS `+4,3 %` sigue abierto en `OPEN_QUESTIONS.md` (auditoría 3.2: modelo de baja
  irradiancia).
