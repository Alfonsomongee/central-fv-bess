# Prototipo 1 · Precio capturado y canibalización solar (`ADR 0038`)

- **Rama:** `research/precio-capturado`
- **Módulo de motor:** [`engine/vega/sim/capture.py`](../../engine/vega/sim/capture.py)
- **Comando CLI:** `engine\.venv\Scripts\python.exe -m vega capture --out-dir <dir_temporal>`
- **Tests offline:** [`engine/tests/test_capture_prices.py`](../../engine/tests/test_capture_prices.py) (fixtures de 3 días en `engine/tests/fixtures/capture_sample_*.csv`)
- **Licencias y bibliografía:** No introduce fuentes nuevas; reutiliza OMIE diario (`[omie-marginal]`) y Open-Meteo ERA5 (`[open-meteo]`, `[hersbach2020]`), ya registrados en [`docs/DATA_LICENSES.md`](../DATA_LICENSES.md) y [`data/bibliography/references.yaml`](../../data/bibliography/references.yaml).

---

## 1. Ejecución reproducida y metadatos del artefacto

- **Comando ejecutado:** `engine\.venv\Scripts\python.exe -m vega capture --out-dir <scratch>/phase3/capture`
- **Periodo (`Europe/Madrid`):** `2025-12-01` a `2026-11-30` (`35 040` cuartos horarios, `4 298` con precio `<= 0 €/MWh` y `2 819` estrictamente negativos `< 0 €/MWh`).
- **`registry_hash`:** `aee977ee8b4923f5da24cf0be15d4fc7a5d7150c07a67c59bb92342b3b6db8f6`
- **Versión de esquema:** `1.0.0` (`artifact_id: "capture-prices"`). El escritor rechaza cualquier ruta dentro de `apps/web/public/`.

---

## 2. Resultados del artefacto generado (`capture_prices.json`)

### Resumen anual

| Indicador | Valor | Unidad |
|---|---:|---|
| Precio medio aritmético de mercado (*baseload*) | `90,00` | `€/MWh` |
| Precio capturado FV disponible hasta acceso (sin recorte económico) | `40,56` | `€/MWh` |
| Ratio de captura FV sin recorte | `45,07` | `%` |
| Descuento por canibalización (`baseload − FV disponible`) | `49,44` | `€/MWh` |
| Precio capturado solo FV exportada (con recorte en `precio <= 0`) | `60,84` | `€/MWh` |
| Ratio de captura solo FV exportada | `67,60` | `%` |
| Precio capturado neto híbrido en el POI (con BESS + auxiliares) | `104,21` | `€/MWh` |
| Ratio de captura neto híbrido | `115,79` | `%` |
| Ganancia de captura frente a solo FV exportada | `+43,37` | `€/MWh` |
| Ganancia de captura frente a FV sin recorte | `+63,65` | `€/MWh` |
| Energía FV disponible AC / entregable POI (`<= 120 MW`) | `324 413,245` / `324 413,245` | `MWh` |
| Energía solo FV exportada (tras recorte económico) | `217 653,667` | `MWh` |
| Energía neta híbrida exportada en el POI | `250 311,256` | `MWh` |
| Ingreso solo FV | `13 242 905,01` | `€` |
| Ingreso híbrido neto | `26 084 996,71` | `€` |
| Ingreso añadido por la batería | `12 842 091,71` | `€` |

### Serie mensual (`Europe/Madrid`)

| Mes | Cuartos `<= 0` (`< 0`) | *Baseload* (`€/MWh`) | FV sin recorte (`€/MWh`) | Ratio FV (`%`) | Solo FV exportada (`€/MWh`) | Híbrida POI (`€/MWh`) | Ratio híb. (`%`) | Ganancia vs solo FV (`€/MWh`) | Ingreso añadido (`€`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `2025-12` | `0` (`0`) | `77,90` | `62,55` | `80,29 %` | `62,55` | `100,70` | `129,26 %` | `+38,15` | `299 409,91` |
| `2026-01` | `85` (`50`) | `71,67` | `57,01` | `79,54 %` | `61,87` | `105,94` | `147,81 %` | `+44,07` | `292 671,43` |
| `2026-02` | `851` (`520`) | `16,41` | `1,24` | `7,54 %` | `6,46` | `58,21` | `354,74 %` | `+51,76` | `535 606,41` |
| `2026-03` | `620` (`486`) | `41,77` | `10,87` | `26,02 %` | `31,23` | `70,58` | `168,98 %` | `+39,35` | `789 030,56` |
| `2026-04` | `718` (`525`) | `42,44` | `8,10` | `19,08 %` | `23,68` | `56,18` | `132,35 %` | `+32,50` | `840 434,52` |
| `2026-05` | `594` (`349`) | `54,23` | `12,93` | `23,85 %` | `23,65` | `57,96` | `106,89 %` | `+34,32` | `1 103 297,44` |
| `2026-06` | `487` (`355`) | `69,59` | `27,38` | `39,35 %` | `43,08` | `75,20` | `108,06 %` | `+32,12` | `1 138 425,08` |
| `2026-07` | `321` (`215`) | `104,75` | `56,80` | `54,23 %` | `73,13` | `104,67` | `99,92 %` | `+31,54` | `1 281 665,78` |
| `2026-08` | `258` (`149`) | `118,24` | `47,58` | `40,24 %` | `59,48` | `109,97` | `93,00 %` | `+50,49` | `1 769 615,28` |
| `2026-09` | `147` (`88`) | `143,25` | `61,66` | `43,04 %` | `71,09` | `136,47` | `95,26 %` | `+65,37` | `1 935 023,76` |
| `2026-10` | `131` (`35`) | `166,59` | `85,19` | `51,14 %` | `99,03` | `180,50` | `108,35 %` | `+81,47` | `1 789 396,13` |
| `2026-11` | `86` (`47`) | `167,89` | `112,38` | `66,94 %` | `126,37` | `220,64` | `131,42 %` | `+94,27` | `1 067 515,41` |

*Nota sobre el denominador:* `pv_deliverable_mwh` coincide exactamente con `pv_ac_available_mwh` (`324 413,245 MWh`, `pv_poi_clipped_mwh = 0,0 MWh`) porque la potencia máxima AC de los inversores FV (`120 MW` nominales) no excede la capacidad de acceso (`120 MW`). En cambio, el recorte económico en el contrafactual «solo FV» reduce el volumen exportado a `217 653,667 MWh` al desconectar en horas con precio `<= 0 €/MWh`, lo que explica por qué el precio capturado por MWh realmente exportado (`60,84 €/MWh`) sube frente al de la energía disponible (`40,56 €/MWh`).

---

## 3. Límites del modelo

- **Contorno energético:** Al igual que `year.json` (`ADR 0020`), opera al nivel de energía en inversores + `BessModel` sin pérdidas óhmicas del colector de media tensión ni del transformador de subestación.
- **Horizonte perfecto de precios D−1:** El despacho diario asume precios OMIE conocidos en la ventana móvil de 48 h (`[d, d+1]`), sin participación intradiaria (`IDA`/`SIDC`) ni servicios de ajuste (`aFRR`/`mFRR`).
- **Único año de referencia (`2025-12..2026-11`):** No captura variabilidad climática o regulatoria interanual (cubrible a futuro combinando con `PVGIS` multi-año).

---

## 4. Qué faltaría para llevarlo a la web

1. **Decisión de producto y ADR:** Aprobar `docs/adr/0038-precio-capturado-y-canibalizacion.md` y añadir una enmienda breve en `docs/PRODUCT.md` (§7 «El año») para mostrar el gráfico mensual de precio capturado sin crear una nueva página.
2. **Esquema y tipos:** Añadir `packages/schema/capture-prices.schema.json`, regenerar tipos Pydantic/TypeScript con `pnpm schema:gen` y registrar las series/KPIs en `engine/vega/trace.py`.
3. **Interfaz ES/EN:** Incorporar el gráfico mensual (barras FV vs híbrida + línea *baseload*) dentro de la vista «El año», declarando explícitamente la diferencia entre FV sin recorte y FV solo exportada, y sin literales de dominio en `apps/web/src`.
