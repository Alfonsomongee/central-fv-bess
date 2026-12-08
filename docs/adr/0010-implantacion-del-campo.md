# ADR 0010 — Implantación del campo y `layout.json`

- Estado: aceptada (el autor la aprueba en la conversación del 2026-12-08, «Approve all three»).
- Fecha: 2026-12-08

## Contexto
La escena (W2-6) necesita saber dónde está cada seguidor, estación MT, bloque BESS, la
subestación, los viales y el vallado. Hoy el registro y `vega.pv.layout` fijan las cantidades:
- 4.380 seguidores 1P de 72,8 m con un paso entre filas de 6,263 m (GCR 0,38);
- 20 estaciones MT en 4 circuitos de 5;
- 16 bloques BESS de 4 contenedores en 4 circuitos de 4;
- una línea de evacuación de 2,0 km.

Nada fija todavía su posición. Las reglas de la web exigen 1 u = 1 m, +Z norte y el origen en el
POI (`.claude/rules/web.md`), y cada valor debe salir del registro o de un run.

La v0 tenía 4 subcampos de unos 140 × 95 m (`data/legacy/pv_layout.json`): una maqueta, no una
planta a escala. No se reutiliza.

## Decisión

### 1. Bloque FV
- Un **bloque** es una estación MT con sus 20 inversores string y 219 seguidores
  (4.380 / 20, exacto).
- Los 219 seguidores van en **3 columnas N–S × 73 filas E–O**. Cada fila es un seguidor con el eje
  N–S. Las filas se repiten hacia el este con el paso del registro.
- Entre columnas queda un pasillo E–O de mantenimiento.
- Dimensiones del bloque: 73 × 6,263 = **457,2 m** E–O y 3 × 72,8 + 2 × 6 = **230,4 m** N–S.
- La estación MT va en el vial sur del bloque, centrada E–O.

### 2. Campo
- **5 bloques E–O × 4 bloques N–S.** Cada fila E–O de 5 bloques es un circuito colector; el
  circuito 1 es el más cercano a la subestación.
- Viales internos de 6 m entre bloques. Vallado perimetral a 10 m de la estructura más exterior.
- Campo vallado: unos **2.330 × 960 m**, es decir **223,6 ha (1,38 ha/MWp)**.
- La parcela es abstracta: rectangular y llana. No se apoya en un catastro ni en un MDT real
  (ADR 0002: no se usa la parcela de ninguna planta).

### 3. Subestación, BESS y POI
- La subestación de la planta (AIS 220 kV, transformador principal, GIS 30 kV) va **al sur del
  campo, centrada E–O**. El patio BESS va al oeste de la subestación.
- En el patio BESS, cada circuito es una fila E–O de 4 bloques. Cada bloque tiene 4 contenedores
  en 2 × 2 alrededor del skid MT, con 3 m entre contenedores y 10 m entre bloques.
- La línea de evacuación sale hacia el sur y llega al **POI, que es el origen de la escena**
  (0, 0, 0). La subestación queda en Z ≈ +2.000 m y el campo al norte de ella.
- La escena encuadra la planta. El POI y la línea solo se ven en el capítulo que los cuenta.

### 4. Valores nuevos para el registro (`data/registry/layout.yaml`)
| Clave | Valor | `kind` | Motivo |
|---|---|---|---|
| `layout.block_tracker_columns_count` | 3 | design | 219 = 3 × 73: bloque casi el doble de ancho que de alto, con la estación en el centro del vial |
| `layout.blocks_east_west_count` | 5 | design | igual a `pv.mv_stations_per_feeder_count`: un circuito por fila |
| `layout.tracker_column_gap_m` | 6 | illustrative | pasillo de mantenimiento; sin fuente |
| `layout.internal_road_width_m` | 6 | illustrative | sin fuente |
| `layout.fence_setback_m` | 10 | illustrative | depende de la normativa municipal; sin fuente |
| `layout.bess_container_gap_m` | 3 | illustrative | la separación real la fija el análisis de incendio del fabricante y la normativa |
| `layout.bess_block_gap_m` | 10 | illustrative | sin fuente |

Los `illustrative` llevan su línea en `docs/OPEN_QUESTIONS.md` y la marca visual de la web.

### 5. Coherencia con el modelo eléctrico
`substation.mv_pv_feeder_length_km` (1,5 km) es la longitud equivalente de cada circuito en el
flujo de cargas. Con esta implantación, la distancia por viales a la estación más lejana va de
0,96 km (circuito 1) a 1,67 km (circuito 4), y 1,5 km cae dentro de ese intervalo. No se cambia el
valor del registro; un test de la implantación comprueba que siga dentro del intervalo.
`substation.mv_bess_feeder_length_km` (0,6 km) se comprueba igual contra el patio BESS.

### 6. `layout.json`
- `vega layout export` escribe `apps/web/public/layout/layout.json`.
- No lista los 4.380 seguidores. Lleva, por bloque: el origen, el paso, las filas, las columnas,
  la longitud de seguidor y la posición de la estación. La escena los instancia (`InstancedMesh`).
- Lleva además el polígono del vallado, los ejes de los viales, las huellas de la subestación y
  de los bloques BESS, y el trazado de la línea hasta el POI.
- Incluye `layout_hash`, `registry_hash` y `engine_version`, como el manifiesto del run.
- Los identificadores de bloques y circuitos son los de `data/assets/equipment.yaml` (W2-3).

### 7. Validación (antes de la implementación)
Tests en `engine/tests/test_layout_geometry.py`:
- número total de seguidores = `vega.pv.layout.tracker_count`;
- sin solapes entre seguidores, bloques, viales y huellas;
- todo dentro del vallado, y el POI en el origen;
- las longitudes de los circuitos MT dentro del intervalo del punto 5.

Se añaden como VALIDATION §2.6, junto a los activos 3D.

## Enmienda W2-4 (implementación, 2026-12-08)
- **Dos valores `illustrative` más** para dibujar la subestación: `layout.substation_width_m` (120 m) y
  `layout.substation_depth_m` (80 m). Sin fuente. Con ellos, el borde sur de la subestación queda
  en Z = 2.000 m (la línea es recta N–S y mide `grid.evacuation_line_length_km`), y el vallado del
  campo empieza un vial más al norte.
- **Distancias exactas** medidas por viales ortogonales desde el centro de la subestación hasta la
  estación más lejana de cada circuito FV: 0,979 / 1,216 / 1,452 / 1,689 km. Los 1,5 km del registro
  caen dentro, y el test lo comprueba.
- **BESS: el punto 5 no se cumple.** El patio queda a 0,15–0,19 km de la subestación y
  `substation.mv_bess_feeder_length_km` vale 0,6 km. No se cambia ninguno de los dos:
  - alejar el patio no tiene motivo de diseño;
  - cambiar la longitud del registro cambia el flujo de cargas, y eso es una puerta del autor.

  No hay test para el BESS; la cuestión queda en `docs/OPEN_QUESTIONS.md`.
- Los valores `layout.*` no aparecen en `illustrative_parameters` del manifiesto del run, porque no
  intervienen en él. Añadir `layout.yaml` cambia el `registry_hash`: el run publicado se ha
  regenerado con los mismos datos (Parquet idéntico) y el nuevo hash.

## Consecuencias
- La escena puede dibujar la planta a escala real: unos 2,3 km de ancho.
- Las cámaras de los capítulos se definen sobre coordenadas reales (W2-6).
- Cambiar el GCR, el módulo o la potencia cambia `layout.json` sin tocar la web.
- Cinco valores `illustrative` nuevos. Ninguno entra en el modelo eléctrico ni en los KPIs del run.

## Alternativas descartadas
- **Origen en la subestación de la planta**: más cómodo para la cámara, pero contradice la regla de
  la web. Si el autor la prefiere, se cambia la regla en el mismo PR que este ADR.
- **Otra forma de bloque**: 219 = 3 × 73 y 73 es primo, así que la única alternativa es una sola
  columna de 219 filas (1,37 km E–O por bloque). Cambiar la forma exigiría cambiar el número de
  seguidores que calcula `vega.pv.layout`.
- **Listar cada seguidor en `layout.json`**: unos 130 kB más sin información nueva.
