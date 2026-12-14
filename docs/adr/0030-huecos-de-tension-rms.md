# ADR 0030 — Hueco de tensión en el POI, simulación RMS **[modelo]**

- Estado: **aceptada** (2026-12-14, aprobación por defecto del autor: no cambia el caso base
  publicado ni el esquema de los artefactos existentes)
- Fecha: 2026-12-14
- Corrección (2026-12-14, revisión independiente): la primera versión dejaba la reactiva total
  llegar a `1,0 pu`, contra la saturación de `0,9 pu` del §2.3.1 a). Ahora la saturación limita la
  corriente reactiva total y el resto hasta la nominal es activa; la ventana de establecimiento
  incluye todas las muestras de la falta y el tiempo de respuesta se interpola: `49,9 ms` (SCR `4,5`)
  y `49,0 ms` (SCR `1,6`) frente a `50 ms`. Ese margen de `0,1 ms` depende de los retardos
  `illustrative` del convertidor y del filtro de tensión.
- Relacionada: ADR 0011 (evento RMS), ADR 0013 (tolerancias), ADR 0019 (red débil), ADR 0028 (ANDES
  como extra)

## Requisitos, con su cita
| Fuente | Qué fija |
|---|---|
| `RD 1064/2026` (`BOE-A-2026-24926`), Anexo VI | El almacenamiento cumple «todos los requisitos técnicos exigidos en el anexo II», como módulo de parque eléctrico si no es síncrono, inyectando y absorbiendo. No fija perfil de hueco propio. Grid forming voluntario |
| Mismo RD, Anexo II §1 | Los módulos peninsulares cumplen el Reglamento (UE) 2016/631 y la Orden TED/749/2020 con salvedades; ninguna cambia el perfil de hueco |
| Orden `TED/749/2020` (`BOE-A-2020-8965`), Anexo I §3.1.1 d), Figura 16 | Parque eléctrico tipo D a `≥ 110 kV`: `0 pu` hasta `0,15 s` y rampa hasta `0,85 pu` a `1,5 s` |
| Ídem §2.3.1 | Inyección rápida de reactiva: ganancia por defecto `3,5 pu`, sin banda muerta, saturación `±0,9 pu`, `t_i + t_r ≤ 50 ms` al `90 %`, establecimiento `≤ 60 ms` en `+20 % / −10 %`; capacidad de corriente al menos nominal |
| Ídem §2.1.1, Tabla 2 (110–300 kV) | Márgenes `V_min = 0,85 pu` y `V_max = 1,15 pu` |
| Ídem §3.3.1 | Con tensión residual `< 0,2 pu`: `95 %` de la potencia previa en `< 3 s` desde que `V ≥ 0,85 pu`, y `100 %` en `2 s` más |

## Decisión
1. **Caso publicado: solo GFL** (`REGCP1 + REECA1 + PLL1`), con la inyección de reactiva de §2.3.1,
   prioridad de reactiva y corriente máxima nominal. Red de tres barras del evento (ADR 0011) sin
   pérdida de generación, con SCR `4,5` y `1,6`.
2. **Falta:** dispositivo `Fault` de ANDES en el POI, `0,15 s` de duración (el plazo de la Figura 16).
   Reactancia de falta `0,01 pu` (`illustrative`): la falta franca no converge con `REGCP1`; la
   tensión residual queda entre `0,03` y `0,06 pu`, por debajo del umbral de `0,2 pu`.
3. **GFM fuera del caso publicado.** `REGF2` (y `REGF1`, `REGF3`, `REGCV1/2`) no limita corriente:
   durante la falta entrega unas `3 pu` (picos de `3,9 pu`), que ningún convertidor de batería puede dar. Publicar
   esas trazas sería presentar como capacidad algo físicamente imposible. Queda un test `xfail`
   estricto sobre `|I| ≤ I_max`, como el de PVGIS (ADR 0013 §6): si el modelo gana un limitador, el
   test falla y se revisa. Escribir un limitador propio es un modelo nuevo sin referencia con la que
   validarlo; no se hace.
4. **Tablas de corriente por tensión de `REECA1` planas** en la corriente máxima: las que trae
   ANDES por defecto quedan muy por encima de `Imax` y dejan la inicialización inconsistente.
   **Paso de `1 ms`** para este caso (el evento de frecuencia sigue en `5 ms`).
5. **Parámetros** en `data/dynamics/dip_ted749.yaml`, con el mismo formato que el registro (valor,
   unidad, tipo, fuente, apartado, `verified`). Están fuera de `data/registry/` para no cambiar
   `registry_hash` ni regenerar el caso base; el manifiesto guarda su SHA-256. El resto de la red
   y de la planta sale del registro.
6. **Artefactos nuevos**, sin tocar los del evento actual: `event-dip.parquet` y
   `event-dip-weak-grid.parquet` con sus `.manifest.json`, y `docs/devlog/huecos-de-tension/` (figura
   1080×1350 y `post-data.json`).
7. **Oscilaciones forzadas: fuera.** Se pueden excitar en ANDES (perturbando la consigna del
   regulador del equivalente a `0,63 Hz` se ve una oscilación), pero no hay referencia publicada con
   la que validar la respuesta, y el RD remite las funciones POD a una especificación sin aprobar.

## Límites obligatorios (manifiesto, MODEL_CARD y web)
Simulación fasorial RMS con modelos genéricos. No es un estudio EMT ni un ensayo de conformidad, y
no acredita cumplimiento del RD ni de ninguna especificación de Red Eléctrica.

- Los modelos no llevan protecciones: **que no haya desconexión no se puede ensayar**. Lo que se
  comprueba es que la tensión simulada queda dentro del perfil que obliga a permanecer conectado y
  que el inversor vuelve a su punto de funcionamiento.
- Las condiciones de ensayo de la Orden (`S_cc = 5·P_max`, `P = P_max`, absorbiendo reactiva) no
  se reproducen: el SCR y el despacho son los del capítulo del evento.
- Tras el despeje el modelo genérico da una sobretensión breve (hasta unas `1,46 pu` con SCR `1,6`),
  atribuible al retardo de medida y del convertidor, no validada.
- Solo falta trifásica equilibrada (secuencia positiva).

## Alternativas descartadas
- Publicar GFM y GFL juntos con una nota: la corriente de `3 pu` falsea la comparación.
- Subir la reactancia de falta hasta que el GFM quepa en su corriente: el hueco dejaría de serlo.
- Añadir los parámetros al registro y regenerar todos los artefactos: cambia ficheros del caso base
  sin cambiar ningún resultado.
