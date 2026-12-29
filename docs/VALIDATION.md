# Validación de modelos

Regla: ningún modelo entra en `main` sin al menos un caso de esta lista implementado como test
automático (`engine/tests/validation/`). Cada caso declara referencia, magnitud comparada y
tolerancia. Si un caso falla, se arregla el modelo o se documenta por qué la referencia no aplica.
Las tolerancias son propuestas iniciales; ajustarlas exige ADR. Las que aplican hoy los tests, la
interpretación de «exacto» y la regla para tolerancias nuevas están en ADR 0013.

La marca `heavy` de pytest señala los casos que simulan días o años enteros o la dinámica RMS.
`pnpm check:fast` los deja fuera mientras se desarrolla; `pnpm check` y el CI los ejecutan todos, en
Linux y en Windows. El CI los reparte en tres lotes paralelos (`engine-tests`) y
`engine/tests/test_ci_lots.py` comprueba que entre los tres no falta ni se repite ninguno. Dentro de
una sesión, una simulación con las mismas entradas se calcula una sola vez y cada prueba recibe su
copia (`engine/tests/shared_runs.py`); las de determinismo ejecutan siempre el modelo dos veces.

## 1. Invariantes (tests de propiedad, hypothesis)

| Invariante | Tolerancia |
|---|---|
| Balance de potencias en cada paso: P_FV + P_BESS − pérdidas − aux = P_POI | 1e-6 pu |
| Conservación de energía BESS: ΔE = ∫(η_ch·P_ch − P_dis/η_dis) dt − aux | 1e-6 MWh |
| SoC siempre en [SoC_min, SoC_max] | exacto |
| P_POI ≤ límite de acceso en régimen permanente | exacto |
| \|S\| de cada convertidor ≤ su potencia aparente nominal | exacto |
| Determinismo: mismo input + semilla + `uv.lock` en la misma plataforma ⇒ mismo output | bit a bit |
| Reproducibilidad entre plataformas (Windows/Linux, distinta BLAS) | ≤ 1e-9 relativo; en el año entero, además, los empates del MILP (ADR 0013 §2) |
| Convenio de signos: descarga ⇒ p_bess_mw > 0 | exacto |
| Control Q/V en régimen permanente (ADR 0007): \|Q_POI − Q_ref(V_POI)\| | 1e-6 pu |
| \|Q_POI\| ≤ Q_max = Q/P_min · P_acceso (ADR 0007) | exacto |

«Exacto» (ADR 0013): sin tolerancia de modelado; holgura numérica ≤ 1e-6 en la unidad de la
magnitud cuando interviene un solver (pandapower, HiGHS, integración del SoC) y ≤ 1e-9 en
identidades aritméticas. «Relativo» en la reproducibilidad se mide por columna frente a su máximo
absoluto.

## 2. Benchmarks externos

### 2.1 FV
- **Rendimiento específico anual** (kWh/kWp) contra PVGIS para la misma ubicación, tecnología y
  seguidor: diferencia ≤ 3 %.
- **Ángulo de seguimiento**: `pvlib.tracking.singleaxis` contra cálculo analítico en solsticios y
  equinoccios: ≤ 0,1°.
- **Clipping**: energía recortada anual con DC/AC 1,35 dentro del rango esperado por
  literatura/herramientas (documentar fuente; SAM como contraste opcional).
- **Día claro**: perfil contra modelo de cielo claro (Ineichen) con TMY de día despejado: ≤ 2 % en
  energía AC en la ventana 07–17 h CEST del día `2026-05-26` y ≤ 10 % en el día completo
  (ADR 0013; contraste débil, pendiente de sustituir por días despejados por índice de claridad).
- El rendimiento anual completo **no cumple** (`+3,57 %` con el término de baja irradiancia de Huld,
  ADR 0018; `+4,33 %` sin él): test `xfail(strict=True)` (ADR 0013). Un test aparte comprueba de
  forma independiente la ecuación cerrada de Huld a 25 °C con los coeficientes publicados de PVGIS 5
  (`k1, k2`), verifica que el término reduce el desvío y comprueba sus invariantes.

### 2.2 BESS
En la semana 1 del lanzamiento solo se exigen la RTE y el tiempo de descarga. La recarga diaria
y la degradación necesitan la simulación anual y se validan en la actualización 2 (ROADMAP).

- RTE AC-AC simulado en ciclo completo a potencia nominal = valor del registro ± 0,5 pp.
- Tiempo de descarga a P nominal desde SoC_max hasta SoC_min = E_nom·(SoC_max − SoC_min)·η_dis / P_nom
  ± 1e-4 h (ADR 0013), coherente con 4 h y la ventana de SoC
  (comprobar que los 6,0 MWh del contenedor son energía nominal y no útil: abrir pregunta si no consta).
- Ciclos equivalentes: un ciclo es la energía útil (`E_nom·(SoC_max − SoC_min)`) descargada en AC. El
  mismo despacho da el mismo número en el modelo, el EMS y el año (igualdad exacta;
  `test_bess_validation.py`).
- Recarga diaria desde FV: contar los días del año en que la FV no puede recargar la energía útil
  de la batería; publicar el número, no ocultarlo (ADR 0002). Se hace sobre el año real de
  `/un-ano` (ADR 0020): un día cuenta cuando la FV, limitada a la potencia de carga y con el
  rendimiento de carga, no llega a la energía útil. Test: la energía que la FV podría cargar cada
  día se recalcula con pvlib y el registro y coincide con la publicada (≤ 2,5e-3 MWh), el recuento
  sale de ella, y el balance de energía del año cierra con el RTE (≤ 1e-4 relativo).
- Degradación (ADR 0023): curva de capacidad a 10 años bajo perfil 1 ciclo/día (`[5 %, 95 %]`, `25 °C`) frente a la referencia NREL BLAST-Lite `Lfp_Gr_250AhPrismatic` (`doi:10.1016/j.est.2023.109042`), ±2 pp (junto con monotonía estricta, determinismo y aceleración térmica a `35 °C`).

### 2.3 Red
- Flujo de cargas de planta: pandapower contra cálculo manual de caídas de tensión y pérdidas en el
  trafo principal en 3 puntos de operación: ≤ 0,5 % en tensión, ≤ 2 % en pérdidas.
- Cortocircuito IEC 60909 en el POI coherente con el SCR declarado del equivalente, calculado a
  través de la impedancia de Thévenin que usa el flujo de cargas (ADR 0007).
- Equivalente de Thévenin (ADR 0007): tensión en el POI del flujo de cargas contra la solución
  analítica de una fuente ideal tras Z_th, en red normal y débil: ≤ 0,5 %.
- Caso IEEE de prueba (p. ej. 9 o 14 nudos) reproducido con pandapower como control de la
  cadena de herramientas: tensiones ± 5e-4 pu y potencia del nudo de referencia ≤ 0,1 % (ADR 0013).

### 2.4 Dinámica RMS (ANDES)
- Control de la cadena de herramientas: ejecutar un caso de ejemplo de la documentación de ANDES
  con un modelo de renovables (`ieee14_solar`, REGCA1) y comprobar que es plausible (arranca en
  régimen, cae y se recupera, bandas de ADR 0013). ANDES no publica una curva de referencia de ese
  caso: es un control de plausibilidad, no una comparación punto a punto.
- Respuesta de frecuencia de una sola barra ante pérdida de generación: nadir y RoCoF inicial
  contra solución analítica (`RoCoF₀ = ΔP·f₀ / (2·H·S)`) ≤ 1 %.
- VSM: ante escalón de carga, la potencia del GFM responde con constante de tiempo y
  amortiguamiento coherentes con H_v y D_v (comparar con solución lineal de 2.º orden) ≤ 5 %.
- Parámetros GFM dentro de los rangos de la especificación GFM de REE que se adopte (test que lee
  el registro y comprueba rangos, con referencia exacta al apartado).
- Estabilidad numérica: reducir el paso a la mitad no cambia el nadir más de 0,1 %.
- Estabilidad a 30 s tras la contingencia: V_POI ∈ [0,95, 1,05] pu en GFM y GFL; estatismo
  estacionario GFM frente a ΔP = −(S/R)·Δf/f₀ ≤ 2 % sobre P total y ≤ 3 % sobre ΔP; el GFL vuelve
  a su consigna ± 1 MW (ADR 0013).
- Red débil (ADR 0019): la misma contingencia con `grid.scr_weak_ratio` converge en GFM y GFL, pasa
  el paso a la mitad (≤ 0,1 %), el hueco de tensión en el POI (medido desde la tensión previa de
  cada caso) es más profundo que con red normal en ambos controles y el GFM lo mantiene menos
  profundo que el GFL. Es un contraste de orden y coherencia, no de valor: no hay referencia
  publicada para esta red equivalente ilustrativa, y con red débil no se exigen la estabilidad a
  30 s ni el estatismo.

### 2.5 Mercado y EMS
- Optimizador de arbitraje: en un caso pequeño (6 h, precios conocidos) la solución coincide con
  la solución por enumeración exhaustiva tanto con `cycle_cost = 0` como con `cycle_cost > 0` (ADR 0022).
- Coste de ciclado: en un perfil en zigzag con diferencial inferior a `RTE + cycle_cost`, el
  optimizador no realiza alternancias (`p_charge = p_discharge = 0`).
- Motor EMS en sombra (`test_ems.py`, ADR 0024): todas las estrategias (`fixed_rules`,
  `predictive_mpc`, `perfect_foresight`) respetan los invariantes §1 y cumplen `reglas ≤ óptimo` y
  `MPC ≤ óptimo` en `2026-05-26` y los fixtures reales grabados.
- Propiedades del despacho (`test_dispatch_properties.py`): en siete días aleatorios y repetibles
  (precios altos, muy negativos y casi planos, nubes y recorte), con y sin carga desde red, las tres
  estrategias y el optimizador cumplen los invariantes §1 a `1e-6`, y ningún plan (reglas, MPC, al
  azar, comprar barato y vender caro, parado) gana más que el óptimo con su mismo objetivo, sus
  mismos límites y la misma energía final.
- Coste del error de previsión bruto y neto de ciclado: caso de 4 h con batería sin pérdidas resuelto
  a mano (`80 €` y `75 €`), igualdad a `1e-6 €` (`test_ems.py`).
- Desglose del ingreso que añade la batería (ADR 0042, `test_added_value_validation.py`): cuatro
  cuartos resueltos a mano, a `1e-9 €`; en días con precios negativos, recorte, sin ciclado y con
  carga desde red, las partidas publicadas suman al céntimo la diferencia con «solo FV».
- Bucles de la batería (`test_dispatch_characterization.py`): el EMS, el año, el precio capturado y la
  matriz de sensibilidad dan los resultados redondeados congelados antes de compartir código
  (igualdad exacta).
- Ingresos de un día real recalculados a mano en una hoja independiente: ≤ 0,5 %.

### 2.6 Activos 3D e implantación
- Activos (ADR 0003, `assets-src/blender/assets.test.ts`), hechos con scripts de Blender versionados y con las
  dimensiones del registro exportadas a `dimensions.json`. Cada `.glb` de
  `apps/web/public/assets/`:
  - pasa `gltf-validator` sin errores;
  - tiene la caja envolvente del registro con un error ≤ 1 % por eje;
  - coincide con `manifest.json`: huella SHA-256 del modelo, de su script, del código común y de las dimensiones. Así el
    CI, que no tiene Blender, detecta un modelo sin regenerar (`pnpm assets:build` lo rehace donde lo hay);
  - respeta el presupuesto de triángulos de cada nivel de detalle, y entre todos pesan ≤ 2,5 MB.
  El detalle que no está en el registro es ilustrativo.
- Implantación (ADR 0010, `engine/tests/test_layout_geometry.py`):
  - el número de seguidores y de bloques es el de `vega.pv.layout`, y el de contenedores el del registro;
  - ningún seguidor, contenedor ni huella se solapa con otro;
  - el campo FV queda dentro de su vallado, y la subestación y el BESS fuera;
  - el POI está en el origen y la línea mide `grid.evacuation_line_length_km`;
  - la longitud equivalente de los circuitos FV del registro está dentro del intervalo de recorridos
    de la implantación;
  - los identificadores coinciden con `data/assets/equipment.yaml`;
  - `layout.json` publicado = exportación nueva.

### 2.7 Coherencia de artefactos publicados (no es validación física; ADR 0013)
- Suma de una serie publicada × Δt frente a su KPI del manifiesto: ≤ 1e-3 MWh y ≤ 1e-2 € (redondeo
  del manifiesto).
- KPI del evento RMS frente a un run nuevo: ≤ 1e-4 Hz.
- Implantación discreta frente a cifras de diseño del registro: DC instalada ≤ 0,2 % relativo.
- Precio capturado (`capture_prices.json`, ADR 0038) y matriz de batería (`bess_sensitivity.json`,
  ADR 0039) frente a `year.json`: misma huella del registro y mismo periodo; ingresos híbrido, solo
  FV y añadido, y celda de referencia de la matriz, ≤ 0,05 € (`test_published_annual_consistency.py`).

**Ráster del año** (`runs/year-raster.*`, ADR 0047; `engine/tests/validation/test_year_raster_validation.py` y
`vega verify`): los 365 días de `year.json` contra los cuartos cuantizados. Con paso de cuantización `q`,
cada valor se aparta como mucho `q/2`, y la suma de los `n` cuartos de un día, `n · q/2 · 0,25 h` más el
redondeo de `year.json` (`0,0005`). Se comprueban en cada día la energía disponible, la recortada, la
cargada y la descargada, el precio medio, mínimo y máximo y el SoC final y máximo, incluidos los días de
92 y 100 cuartos. El comando no escribe nada si el año recalculado no es el publicado. La repetición es exacta en la
plataforma que publicó; en otra se aceptan solo los empates del MILP, con la cota de ADR 0013 §2.

### 2.8 Escenario de recorte por restricciones (ADR 0029)
`engine/tests/validation/test_erni_validation.py`. Se usa un CSV de prueba: ningún test depende de
las cifras publicadas por Red Eléctrica.

- Con `%ERNI = 0`, el año con límite es **idéntico** al año base, columna a columna (igualdad exacta
  de floats): la matriz del MILP no cambia.
- La calibración del límite mensual reproduce cada `%ERNI` en la solo FV con error `≤ 0,1 pp`.
- Cada día: `0 ≤ R ≤ L`; `Σ p_ch·η_ch·Δt ≤ E_útil + Σ p_dis·Δt/η_dis + (E_fin − E_ini)⁺`
  (≤ 1e-6 MWh); balance diario como en el año base. Cada cuarto de hora, lo exportado no supera el
  límite (≤ 1e-6 MW).
- `hypothesis`: más recorte nunca da más ingreso a la solo FV; la híbrida no ingresa menos que la
  solo FV con el mismo límite en el ingreso de mercado del MILP sobre su ventana, antes de
  auxiliares (tolerancia: el peso de los desempates del MILP).
- Un mes `not_published` no tiene límite ni cifra de `%ERNI`, y el total anual se rotula como cota
  inferior. El CSV se rechaza si falta un mes, si un mes sin publicar trae un número o si el
  `%ERNI` no casa con `ERNI / PDBF` (≤ 0,05 pp, redondeo de los GWh impresos).
- Un mes `pending` (boletín sin cargar) no lleva cifra ni límite, sus KPIs son `null` y no entran en
  los totales; el artefacto, la figura y `post-data.json` llevan la etiqueta «Datos parciales». Solo
  mientras quede un mes pendiente se admiten filas sin URL ni fecha de documento.
- `post-data.json` repite las cifras del artefacto sin recalcularlas; la figura mide 1080×1350 px y
  un mes sin dato se escribe como tal, nunca como una barra de cero.

### 2.9 Hueco de tensión en el POI (ADR 0030)
`engine/tests/validation/test_dip_validation.py`. Requisitos de la Orden TED/749/2020, Anexo I.

- Cadena de herramientas: el caso de falta de ANDES `ieee14_fault` converge; la barra en falta baja
  de `0,05 pu` durante la falta y a los `10 s` todas las tensiones vuelven a `±0,01 pu` de las
  previas. ANDES no publica curva de referencia: es un control de plausibilidad.
- Perfil: la tensión del POI desde el inicio de la falta no baja del perfil de la Figura 16.
- Corriente: `|I| ≤ I_max + 0,01 pu` en todas las muestras (GFL). El GFM `REGF2` no lo cumple y su
  test es `xfail` estricto.
- Reactiva (§2.3.1): `90 %` de la corriente requerida en `≤ 50 ms`; entre `60 ms` y el despeje, la
  corriente reactiva queda entre `0,9` y `1,2` veces la requerida,
  `min(I_1i + 3,5·ΔU_1, 0,9)`.
- Activa (§3.3.1): `95 %` de la potencia previa en `< 3 s` desde que `V ≥ 0,85 pu` y `99 %` en
  `2 s` más (el `100 %` de la Orden, con `1 %` de holgura numérica).
- Régimen: al final de la ventana `V_POI ∈ [0,95, 1,05] pu`.
- Determinismo: dos ejecuciones dan las mismas trazas, bit a bit.
- Corriente y potencia se miden en bornes del inversor (§2.3.1 admite medir ahí la tensión).
- Paso a la mitad (`1 → 0,5 ms`): la corriente reactiva media, entre `60 ms` y el despeje, cambia
  `≤ 1 %`.
- Parámetros: cada uno con fuente y tipo; el texto publicado nunca dice «cumple» ni «certifica».

### 2.10 Control de tensión (ADR 0031)
`engine/tests/validation/test_voltage_control_validation.py`. Reglas de `BOE-A-2026-15127`.

- Precios, penalizaciones y término fijo contra ejemplos calculados a mano (P.O. 7.4 §11,
  P.O. 14.4 §29); reactiva requerida en modo tensión (§10.3) y tolerancias `εQ` del anejo 2.
- Curva P-Q a `1,0 pu` en el POI: nunca supera la potencia aparente de los convertidores ni de
  ningún transformador, barras de la planta en `[0,9, 1,1] pu`, y cada punto está limitado por
  alguno de esos elementos. Incluye `P = 0` (noche) con al menos `±36 Mvar`.
- Lazo `Q = Qreq(U)` a `±0,01 Mvar`; pérdidas iguales a las del flujo de cargas de pandapower y a
  la suma de líneas y transformadores (`±0,001 MW`); referencia de pérdidas a `Q_POI = 0`.
- Liquidación de un mes construido a mano. Todo parámetro lleva fuente, y los normativos, `verified`.

### 2.11 Contraste de entradas externas (ADR 0040)
`data/validation/input_crosscheck.json` (`2025-12-01` a `2026-11-30`, Mérida `38,92° N, 6,34° O`):
- **CAMS solar radiation time-series** (satélite, Copernicus ADS, media horaria en horas con sol): `4.733` horas comparadas, media de referencia `394,061 W/m²`, sesgo **`−10,616 W/m²`**, RMSE **`70,356 W/m²`**, `r = 0,9745`; integral anual `1.814,8 kWh/m²` (ERA5 vía Open-Meteo) frente a `1.865,1 kWh/m²` (CAMS), ratio **`0,9731`**.
- **AEMET OpenData** (estación `4410X` `MÉRIDA`, `228 m`): `364` días comparados, temperatura media de referencia `18,789 °C`, sesgo **`+0,081 °C`**, RMSE **`1,194 °C`**, `r = 0,9911` y `fields_missing_from_metadatos: []`.
- **ENTSO-E 17.1.G** (`10YES-REE------0`): `69.935` filas a `15 min` (categoría `A04`: `34.946` filas, media `66,78 €/MWh`, `23,46 %` negativos; `A05`: `34.989` filas, media `101,65 €/MWh`, `9,17 %` negativos).

### 2.12 Acierto de la previsión D−1 (ADR 0043)
`engine/tests/validation/test_forecast_skill_validation.py`:
- dos días resueltos a mano: sesgo, MAE, RMSE, MAE relativo, RMSE horario de previsión y persistencia,
  mejora (`0,7`) y coste neto, a `1e-9`;
- repetir el día anterior da mejora `0` y una previsión perfecta da `1`;
- un día sin previsión, sin el día anterior o sin coste no se rellena: se excluye de su cifra y se
  cuenta;
- los días de 23 y 25 h se comparan por hora local;
- 20 días aleatorios con semilla fija coinciden con las fórmulas aplicadas a los cuartos (`1e-9`).

### 2.13 Irradiancia satelital de 10 minutos (ADR 0047)
`engine/tests/validation/test_native_satellite_validation.py`, sobre una respuesta real guardada
(21 a 23 de diciembre de 2026) y series aleatorias con semilla fija. Un valor de 10 min es la media de
los 10 min anteriores a su etiqueta; un cuarto de hora se forma con las partes de cada valor que caen
dentro de él.
- **Conservación de la energía** al pasar de 10 a 15 min: la suma de cada media hora, y por tanto la de
  cada hora y la del día, es la misma en GHI, DNI y DHI, `≤ 1e-9` relativo (identidad aritmética,
  ADR 0013). Una serie constante queda igual y ningún cuarto sale del rango de los valores que lo forman.
- **Etiquetas**: la media de los seis valores de cada hora reproduce la respuesta horaria del mismo
  proveedor en GHI y DHI, `≤ 0,1 W/m²` (los dos ficheros redondean a una décima). Desplazar las
  etiquetas un paso rompe la prueba. La DNI horaria no se compara: el proveedor la calcula con la
  altura del sol de la hora, no como media de las de 10 min.
- **Alternativa horaria**: sin respuesta, con otro paso, con un hueco o con un valor imposible, el día
  sale idéntico al que daba el modo horario y el manifiesto dice por qué.
- **Lo publicado no cambia**: un día cerrado antes de la irradiancia de 10 min se rehace con la horaria. Uno
  posterior que se cerró con la alternativa horaria, y lo dice, puede pasar a 10 min al repetirlo.

### 2.14 Aire del día y subastas intradiarias (ADR 0047)
No es un modelo: son datos de terceros que acompañan al día y no entran en la simulación
(`engine/tests/test_day_context.py`, `test_omie_intraday.py`).
- Los valores publicados son los de la respuesta guardada, en su instante, con 24, 25 o 26 horas en punto
  según el día tenga 23, 24 o 25 h.
- Precios de las tres subastas: los del fichero, sin tocar, en días de 92, 96 y 100 cuartos. La
  diferencia con el diario coincide con la resta, exacta a dos decimales.
- Con cualquiera de las tres fuentes caída, el día se publica igual (mismos cuartos y mismo manifiesto)
  y el fichero dice qué falta y por qué.

### 2.15 Programas de la portada: guardar y soltar (ADR 0049)
`engine/tests/validation/test_hold_plans_validation.py` y `vega verify`. No es un modelo nuevo: `simulate_hold` da órdenes a
`BessModel` por el mismo paso físico que las estrategias del EMS.

- El programa publicado del día, por esa misma frontera, ingresa lo que dice su manifiesto para el óptimo (≤ 0,05 €).
- Hay un programa por cada cuarto de hora entre las 12:00 y las 24:00, y todos coinciden hasta el momento de soltar (exacto).
- En los 49: balance de energía, límites de carga, 96 MW, 120 MW, carga solo con sol y potencia en el punto de conexión como en §1 (≤ 1e-6).
- Solo se guarda antes de soltar y solo se vende después, y la venta se para en la reserva del final del día.
- Ninguno supera al óptimo en ingreso neto de ciclado (+ 0,05 €).
- El fichero publicado es el que el motor vuelve a escribir. Contra su Parquet: precios exactos; carga frente a potencia, medio paso
  por cada valor redondeado; ingreso frente a potencia y precio, 0,5 € más `Σ|precio| · 0,05 MW · 0,25 h`.

## 3. Revisión independiente
En hitos que se publiquen (ver ROADMAP), el subagente `independent-reviewer` (sin el contexto de
quien escribió el modelo) revisa: fuentes del registro tocadas, tests de validación y textos de la UI. Sus
hallazgos se registran en el devlog del hito.

## 4. Qué se publica junto a cada resultado
- Versión del motor, hash del registro, fuente meteorológica, paso de simulación.
- Lista de supuestos `illustrative` que intervienen en el resultado.
