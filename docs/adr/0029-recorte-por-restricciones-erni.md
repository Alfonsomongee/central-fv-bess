# ADR 0029 — Recorte por restricciones técnicas: escenario ERNI de MERIDA 220 kV **[modelo]**

- Estado: **propuesta**. No se programa nada hasta que el autor la apruebe.
- Fecha: 2026-12-14
- Relacionada: ADR 0002 (POI ficticio), ADR 0013 (tolerancias), ADR 0020 (año real), ADR 0022
  (coste de ciclado), ADR 0028 (licencias).

## Contexto
La planta pierde hoy energía solo por su propio límite de acceso. En la zona, la red recorta por
restricciones técnicas del diario una parte grande de la renovable de algunos nudos. Red Eléctrica
publica cada mes, por nudo, la Energía Renovable No Integrable (ERNI) y su peso sobre el PDBF
renovable. Para MERIDA 220 kV en junio de 2026 la investigación del autor confirmó `44,65 %`
(`48,46` de `108,55 GWh`, <https://api.esios.ree.es/documents/4245/download?locale=es>). Ese
documento **no se ha reabierto** al escribir este ADR.

El POI de la planta es ficticio (ADR 0002). Esto es un **escenario de contraste** —«si la planta
evacuara en un nudo con la congestión de MERIDA 220 kV»—, nunca una afirmación de conexión.

## Datos
- `data/market/esios_erni_merida220_2025-12_2026-11.csv`: un mes por fila, con
  `month, status, pdbf_re_gwh, erni_gwh, erni_pct, source_url, document_date`, y su `SOURCE.md`.
  `status` es `published` o `not_published` (el nudo no aparece en el Top 30). Un mes sin publicar
  **nunca es un 0 %**.
- `%ERNI` mensual también en `data/registry/market.yaml`, `kind: market`, `verified: true` solo
  tras el procedimiento de `source-verifier`.
- No se guardan los boletines completos (ADR 0028). ESIOS rechaza las descargas automáticas (403),
  así que los 12 PDF los baja una persona.

## Método
1. **Base solo FV**, la misma regla del año actual: `p_cf = min(FV disponible, P_acceso)` si el
   precio es `> 0` y `0` si no.
2. **Límite de exportación mensual** `C_m` (MW) en el POI, igual en todos los cuartos del mes. Se
   busca por bisección el `C_m` con
   `Σ max(0, p_cf − C_m) / Σ p_cf = %ERNI_m`.
   El denominador es lo programable tras el mercado, que es lo más parecido al PDBF. La FV ya
   recortada por precio no cuenta dos veces. Con `%ERNI = 0`, `C_m = P_acceso`.
3. **Planta híbrida**: el mismo MILP de 48 h, con el límite de exportación por cuarto de hora
   (`optimize_arbitrage` gana un vector opcional; sin él, la matriz es idéntica a la actual). El
   despacho conoce el límite en D−1. BESS, auxiliares y térmica, sin cambios. Carga solo desde FV.
4. **Magnitudes por mes**
   - `L`, energía que la solo FV pierde por el límite.
   - `R`, energía rescatada en el lado FV: `Σ min(p_ch, max(0, p_cf − C_m))·Δt`. Lo entregado a
     red es `R · η_ch · η_dis`.
   - Euros rescatados, por diferencia entre escenarios sin etiquetar electrones:
     `(ingreso solo FV sin límite − con límite) − (ingreso híbrida sin límite − con límite)`.
   - Ciclos equivalentes adicionales frente al año base.
5. **Meses sin publicar**: sin límite ese mes; el total anual se rotula como cota inferior.

## Validación (antes del código)
1. Con `%ERNI = 0` en los doce meses, el resultado es **idéntico** al año base, columna a columna.
2. La calibración reproduce cada `%ERNI` publicado en la solo FV con error `≤ 0,1 pp`.
3. Cada día: `0 ≤ R ≤ L`, y `Σ p_ch·η_ch·Δt ≤ E_útil + Σ p_dis·Δt/η_dis + (E_fin − E_ini)⁺` con la
   tolerancia de ADR 0013. Balance diario cerrado como en el año base.
4. `hypothesis`: más recorte nunca da más ingreso a la solo FV. La híbrida no ingresa menos que la
   solo FV con el mismo límite **en el ingreso de mercado del MILP sobre su ventana, antes de
   auxiliares**.

### Dos cambios respecto a lo pedido, y por qué
- El encargo pide `energía rescatada ≤ capacidad útil de la batería` cada día. No es una ley física:
  con nubes la batería puede cargar, descargar en un hueco y volver a cargar el mismo día. Se
  sustituye por la cota de energía del punto 3.
- El encargo pide que la híbrida nunca ingrese menos que la solo FV. Día a día puede no cumplirse:
  los auxiliares consumen aunque no haya arbitraje, y el horizonte de 48 h puede guardar energía
  para el día siguiente. Se exige donde el óptimo lo garantiza (punto 4).

## Artefactos
- `apps/web/public/runs/year_erni.json`, **aparte** de `year.json`: KPIs mensuales (`L`, `R`, euros
  rescatados, ciclos extra, `C_m`, estado del dato). El año base y su esquema no cambian.
- Figura PNG 1080×1350 (barras mensuales, recortado frente a rescatado) y `post-data.json` con las
  cifras exactas y sus fuentes. La figura usa `matplotlib`, que **se declara aquí** como dependencia
  de desarrollo (ya instalada con ANDES y se importa en el PC del autor). El texto del post lo
  escribe el autor.

## Consecuencias y límites
- **Cambiar el registro cambia `registry_hash`**: añadir las claves de `%ERNI` obliga a regenerar el
  día publicado, los eventos, el año y los JSON derivados. Los valores no cambian, solo el hash. Va
  en commits de artefactos separados de los de código.
- No hay perfil horario publicado. Un límite constante en el mes es `illustrative`: decide en qué
  horas cae el recorte y, con ello, cuánto puede rescatar la batería. Irá en `MODEL_CARD.md`.
- El `%ERNI` es de toda la renovable del nudo y se aplica a una planta FV.
- Previsión perfecta de precios, FV **y límite**: lo rescatado es una cota superior.
- Sin intradiario ni servicios de ajuste.

## Alternativas descartadas
- Reducir cada cuarto de hora en el mismo porcentaje: no representa una congestión y no da nada que
  trasladar en el tiempo de forma realista.
- Límite solo en horas solares, o perfil del recorte peninsular: añade supuestos sin fuente por
  nudo. Se puede mostrar como sensibilidad si el autor quiere.

## Lo que el autor decide
1. Base de calibración: lo programable tras mercado (propuesto) o toda la FV disponible.
2. Definición de energía y euros rescatados (punto 4 del método).
3. Los dos cambios de invariantes.
4. `%ERNI` en el registro y regenerar artefactos (propuesto), o solo en `data/market/`.
5. Bajar los 12 boletines mensuales (diciembre de 2025 a noviembre de 2026).
