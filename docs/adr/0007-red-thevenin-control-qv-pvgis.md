# ADR 0007 — Equivalente de Thévenin tras el POI, control Q/V del PPC y benchmark anual PVGIS

- Estado: aceptada (el autor aprueba el bloque B de la revisión independiente en la conversación
  del 2026-12-08, «A and B together»). Los tres valores de diseño nuevos (`ppc.voltage_droop_pct`,
  `grid.sc_voltage_factor_cmax_ratio` y `pv.iam_martin_ruiz_ar_ratio`) quedan a su revisión en el PR.
- Fecha: 2026-12-08

## Contexto
La revisión independiente del cierre de la semana 1 encontró:
- **I5**: la red externa era una `ext_grid` de pandapower en la propia barra del POI. En flujo de
  cargas eso fija `v_poi_pu = 1,0` y el SCR solo interviene en el cortocircuito: red normal y débil
  daban el mismo resultado, aunque el manifiesto declaraba `grid.scr_*` como parámetros influyentes.
- **M5**: por lo mismo, el test IEC 60909 del POI devolvía el valor que se le había impuesto.
- **M6**: el PPC no regulaba Q (consignas a 0) aunque `ppc.reactive_control_mode_code` declara
  control combinado Q/V; con 118 MW la planta absorbía ~17,6 Mvar sin que nadie lo decidiera.
- **M7**: si el recorte iterativo no bastaba, el PPC devolvía un POI por encima del techo sin avisar.
- **I6**: VALIDATION §2.1 exige el rendimiento específico anual contra PVGIS (≤ 3 %) y no existía.
- **M6** (cont.): además, la rampa del PPC solo limita la subida (fuera de alcance aquí; OPEN_QUESTIONS).

## Decisión

### 1. Equivalente de red de Thévenin
- La red de transporte es una **fuente ideal** (barra infinita) en una barra interna de 220 kV a
  `grid.poi_voltage_setpoint_pu`, conectada al POI por una impedancia serie
  `Z_th = c_max · U_n² / S''_k`, con `S''_k = SCR · P_acceso` y la relación `X/R` del registro.
  Es la impedancia de una alimentación de red de IEC 60909-0; con ella el cortocircuito en el POI
  sale de la impedancia del flujo de cargas y vale `S''_k` por construcción de la norma, no porque
  se imponga en el nudo.
- Se implementa con el elemento `impedance` de pandapower (sin dependencias nuevas). En el
  cortocircuito, la fuente interna se trata como infinita (`S_sc = 1e9 · S''_k`).
- `P_POI` y `Q_POI` se miden en el extremo POI de la impedancia (lo que la planta entrega a la red),
  no en la fuente: las pérdidas en `Z_th` son de la red, no de la planta.
- Nuevo parámetro `grid.sc_voltage_factor_cmax_ratio = 1,10` (`design`): factor de tensión c_max
  para redes > 1 kV de IEC 60909-0, Tabla 1. No hay copia accesible de la norma para verificarlo;
  queda `verified: false` con su línea en OPEN_QUESTIONS.
  *Nota 2026-12-10:* valor confirmado con fuentes secundarias que reproducen la Tabla 1 (ver
  OPEN_QUESTIONS); el cambio a `verified: true` se agrupa con la próxima regeneración de runs.

### 2. Control de tensión con estatismo en el POI
- El modo `voltage_q_combined` se implementa en régimen permanente como **control de tensión con
  estatismo**: `Q_ref = −(V_POI − V_ref) / estatismo · Q_max`, saturado a `±Q_max`, con
  `V_ref = grid.poi_voltage_setpoint_pu` y `Q_max = poi.reactive_q_over_p_min_ratio · P_acceso`
  (36 Mvar). El PPC busca la Q total de inversores que cumple `Q_POI = Q_ref(V_POI)` con un
  flujo de cargas en cada iteración (búsqueda de raíz monótona, `scipy.optimize.brentq`).
- Reparto entre FV y BESS proporcional a su margen de reactiva `√(S_nom² − P²)`.
- Nuevo parámetro `ppc.voltage_droop_pct = 4,0` (`design`, rango típico 2–7 %): con 4 % de
  desviación de tensión el PPC pide toda la reactiva disponible. Es una elección de diseño, no un
  valor normativo.
- Fuera de alcance: la dinámica del lazo (semana 3, REPCA1 en ANDES) y la rampa de bajada.

### 3. El PPC no oculta un POI por encima del techo
Tras las iteraciones de recorte, si `P_POI` supera el techo en más de la tolerancia numérica, el
PPC lanza una excepción en lugar de devolver `converged = True`.

### 4. Benchmark anual PVGIS (VALIDATION §2.1) y modificador de ángulo de incidencia
- Referencia: PVGIS 5.3 (JRC), `PVcalc` en el emplazamiento del registro con eje único horizontal
  N-S (`inclined_axis = 1`, `inclinedaxisangle = 0`; `trackingtype` no se aplica en `PVcalc`),
  silicio cristalino genérico, sin horizonte, con `loss = 6,72 %`, el equivalente de las pérdidas
  DC y del rendimiento del inversor del registro. El test reescala el resultado de PVGIS a esa
  cadena exacta.
- Modelo: `vega.pv` sobre el TMY de PVGIS del mismo punto, en la configuración comparable con
  PVGIS: **seguidor aislado** (`isolated_tracker=True`: sin backtracking, sin filas vecinas,
  transposición de Perez en el plano), **monofacial** y **antes del recorte del inversor**. La
  planta se sigue simulando siempre con filas (`infinite_sheds`).
- Se comparan con la tolerancia del documento (≤ 3 %):
  1. la irradiancia anual en el plano `H(i)_y`, que cubre meteorología, geometría solar, seguidor y
     transposición;
  2. el rendimiento sin el término térmico y de baja irradiancia en ambos lados (`l_tg` de PVGIS
     retirado; motor con coeficiente de temperatura 0), que cubre el IAM, las pérdidas DC y el
     inversor.
- El rendimiento completo **no** cabe en el 3 %: el motor queda un +4,3 % por encima de PVGIS
  porque su módulo (TOPCon, −0,30 %/K, PVWatts sin pérdida por baja irradiancia) pierde menos
  por temperatura que el c-Si genérico de PVGIS (modelo de Huld). Según VALIDATION, se documenta en
  MODEL_CARD y OPEN_QUESTIONS en lugar de ajustar parámetros para que encaje.
- El contraste reveló que la cadena FV **no aplicaba modificador de ángulo de incidencia**. Se
  añade el modelo de Martin y Ruiz de pvlib (haz directo con IAM(AOI); difusa de cielo y de suelo
  con sus medias hemisféricas) con `pv.iam_martin_ruiz_ar_ratio = 0,16` (`design`, valor por
  defecto de pvlib para vidrio estándar). Resultado: −1,6 % anual, frente al −1,58 % de PVGIS.
- Datos: respuestas JSON de PVGIS guardadas en `data/weather/pvgis/` con `SOURCE.md`.

### 5. Casos nuevos en VALIDATION
- §1: `|Q_POI − Q_ref(V_POI)| ≤ 1e-6 pu` y `|Q_POI| ≤ Q_max` en régimen permanente.
- §2.3: tensión en el POI del flujo de cargas contra la solución analítica de una fuente ideal tras
  `Z_th` (≤ 0,5 %, la misma tolerancia de tensión de §2.3), en red normal y débil.

## Consecuencias
- El SCR y X/R (`illustrative`) influyen ahora de verdad en el run publicado: tensión en el POI,
  reactiva y pérdidas. Las cifras del `2026-05-26` cambian ligeramente y se regeneran.
- El test IEC 60909 deja de ser circular: comprueba que la impedancia usada en el flujo de cargas
  reproduce el `S''_k` declarado.
- La reactiva de la planta deja de ser un subproducto: la decide el PPC y se publica.
