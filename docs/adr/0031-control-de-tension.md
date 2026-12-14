# ADR 0031 — Servicio de control de tensión (P.O. 7.4 y 14.4) **[modelo]**

- Estado: **aceptada** (2026-12-14, aprobación por defecto del autor, la misma regla que dio para la
  entrega 2: no cambia el caso base publicado ni el esquema de los artefactos existentes)
- Fecha: 2026-12-14
- Relacionada: ADR 0007 (red y control Q/V), ADR 0013 (tolerancias), ADR 0020 (año real)

## Texto de referencia
Resolución de la CNMC de 30 de junio de 2026 (`BOE-A-2026-15127`, BOE de 10 de julio de 2026),
anejo 1 (P.O. 7.4) y anejo 2 (P.O. 14.4, apartado 29). Las fórmulas van en el BOE como imágenes; se
han leído de ellas.

| Apartado | Qué fija |
|---|---|
| P.O. 7.4 §6.1.1 a) | Prestación básica en factor de potencia: obligatoria, sin cobro, incumplimiento a `1 €/Mvarh` |
| §6.1.1 b) | Seguimiento de consigna fija de U o Q: voluntaria o requerida, con cobro |
| §6.2 | Consigna en tiempo real (TR), modalidades U y Q, con cobro |
| §6.1.3 | Híbridas: suma de las obligatorias de cada módulo, con un máximo del `30 %` de la potencia máxima de la híbrida |
| Anejo 2 | `K = 30`, banda muerta `0 kV`, `Qmax = 30 % Pmax`, 12 muestras por hora, tolerancias `εQ` |
| §10.3 | `Qreq = (ΔU ∓ dB)/Ubase · K · Qmax`; hora S1 con al menos el `75 %` de muestras válidas |
| §11 y P.O. 14.4 §29 | Precios, término fijo por `MW` y día, penalizaciones a `1,2` veces |

Precios (`pma`: precio horario del mercado diario):

| Modalidad | Producción neta `> 0` | Producción neta `≤ 0` | Fijo |
|---|---|---|---|
| TR | `2 €/Mvarh` | `0,05·1,15·max(0, pma) + 5 €/Mvarh` | `2,7 €/MW·día` |
| Consigna fija | `0 €/Mvarh` | `0,05·1,15·max(0, pma) + 4 €/Mvarh` | `0,7 €/MW·día` |

El fijo se cobra si en el mes se presta al menos el `50 %` de la reactiva obligatoria requerida en
horas de producción neta `≤ 0`.

## Decisión
1. **Parámetros** en `data/regulation/po74.yaml`, con el formato del registro y su
   apartado. Fuera de `data/registry/` para no cambiar `registry_hash` (como en ADR 0030).
2. **Capacidad reactiva obligatoria:** `30 %` de los `120 MW` de acceso (`36 Mvar`), igual que el
   control Q/V de ADR 0007. Interpretación del §6.1.3 (la potencia máxima de la híbrida es la de
   evacuación); el anejo 2 permite leer también la suma de módulos. Pregunta abierta.
3. **Término fijo:** potencia instalada `FV AC + BESS` (`216 MW`). Misma reserva.
4. **Curva P-Q en el POI** con el flujo de cargas de pandapower de ADR 0007, a `1,0 pu` en el
   POI: reactiva máxima de los convertidores `√(S² − P²)` (estaciones FV y bloques BESS), recortada
   para que ningún transformador supere su potencia aparente ni su cargabilidad y las barras de la
   planta queden entre `0,9` y `1,1 pu` (`illustrative`). Los inversores FV dan reactiva también de
   noche (`illustrative`).
5. **Tensión de red ilustrativa.** REE no publica consignas ni tensiones por nudo. Consigna
   `223 kV` (el valor por defecto del anejo 1 para 220 kV, previsto para otra categoría) y una
   fuente Thévenin con cuatro niveles por hora local (`illustrative`). La reactiva sale del lazo
   cerrado `Q = Qreq(U(Q))` en el POI. El resultado se publica como **ingreso potencial bajo
   consigna ilustrativa**, separado de los ingresos de mercado, con una sensibilidad de `±0,005 pu`
   en la tensión de red.
6. **Liquidación horaria sobre el año real**, con las reglas nuevas aplicadas a los doce meses
   (contrafactual: los plazos de aplicación vencen después). Cumplimiento perfecto: la planta da la
   reactiva requerida hasta su capacidad, así que no hay penalizaciones; sus fórmulas se prueban
   aparte. El lazo se resuelve en una rejilla de `P` para cada nivel de tensión y se interpola.
7. **Coste** asociado: las pérdidas activas con la reactiva requerida frente a las que habría con
   factor de potencia unidad en el POI (`Q = 0`, dentro de la banda de la prestación básica), al
   precio horario. Puede salir negativo (ahorro). No incluye el peaje de consumo ni las pérdidas internas de los
   convertidores.
8. **Artefactos nuevos:** `runs/voltage_control.json` y `docs/devlog/control-de-tension/`.

## Consecuencia observada
Cargando desde red a los `96 MW`, los transformadores de los bloques BESS quedan al `101 %` sin
reactiva (tensión en el POI `0,92 pu` con la red normal): ese punto no se dibuja en la curva P-Q. La
planta no carga desde red por defecto. Queda como pregunta abierta.

## Resultados (ejecución del 2026-12-14)
Consigna en tiempo real `393.642 €/año` y consigna fija `195.996 €/año`, con `27.519 Mvarh`. Con
`±0,005 pu` en la tensión de red: `341` a `447 mil €` y `147` a `245 mil €`. En tiempo real, el
término fijo son `212.868 €`.

## Fuera
Mercados zonales de capacidad adicional (no hay precios), desasignaciones, participación conjunta,
rampas y tiempos de respuesta (el modelo es horario) y validación de las pruebas de habilitación.
