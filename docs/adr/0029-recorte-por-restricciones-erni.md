# ADR 0029 — Recorte por restricciones técnicas: escenario ERNI de MERIDA 220 kV **[modelo]**

- Estado: **aceptada** (2026-12-14, autor), con los cambios de «Decisiones del autor».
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
- `data/market/esios_erni_merida220_2025-12_2026-11.csv`: una **serie de mercado**, un mes por fila,
  con `month, status, pdbf_re_gwh, erni_gwh, erni_pct, rank, source_url, document_date`. `status` es
  `published` o `not_published` (el nudo no aparece en el Top 30). Un mes sin publicar **nunca es un
  0 %**.
- **El `%ERNI` no va al registro.** El manifiesto de `year_erni.json` incluye el SHA-256 del CSV, así
  que `registry_hash` no cambia y no se regenera nada del caso base.
- ESIOS **reutiliza los identificadores de documento**: `documents/3386` mostraba octubre de 2026 y
  después noviembre. La URL sola no identifica un boletín. Por cada uno, `data/market/SOURCE.md`
  guarda URL, fecha de descarga, SHA-256 del PDF y el título del periodo tal como aparece impreso.
- Los PDF no se suben al repositorio (ADR 0028). ESIOS rechaza las descargas automáticas (403), así
  que los baja una persona.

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
   - Energía y euros rescatados, por diferencia entre escenarios sin etiquetar electrones:
     `(solo FV sin límite − con límite) − (híbrida sin límite − con límite)`, sobre la energía
     exportada y sobre el ingreso.
   - `R`, carga tomada del excedente recortado, en el lado FV: `Σ min(p_ch, max(0, p_cf − C_m))·Δt`.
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
- `docs/devlog/erni-merida220/year_erni.json` (hasta el 2026-12-23, en `apps/web/public/runs/`), **aparte** de `year.json`: KPIs mensuales (`L`, `R`, euros
  rescatados, ciclos extra, `C_m`, estado del dato). El año base y su esquema no cambian.
- Figura PNG 1080×1350 (barras mensuales, recortado frente a rescatado) y `post-data.json` con las
  cifras exactas y sus fuentes. La figura usa `matplotlib`, que **se declara aquí** como dependencia
  de desarrollo (ya instalada con ANDES y se importa en el PC del autor). El texto del post lo
  escribe el autor.

## Consecuencias y límites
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

## Decisiones del autor (2026-12-14)
1. La calibración usa lo programable tras mercado.
2. Energía y euros rescatados, por diferencia entre escenarios.
3. Se aceptan los dos invariantes de este ADR en lugar de los del encargo.
4. El `%ERNI` va solo en el CSV de `data/market/`, no en el registro.
5. El autor entrega los PDF de los 12 meses en la carpeta que indique.
6. Mientras no estén, se publica con **datos parciales**: estado `pending` para los boletines sin
   cargar (sin límite, sin cifra, fuera de los totales), etiqueta «Datos parciales» en
   `year_erni.json`, la figura y `post-data.json`, y URL y fecha opcionales solo mientras quede
   algún mes pendiente. Al completar la serie se vuelven obligatorias.

**Aclaración de la decisión 2.** «Por diferencia» se aplica a las dos magnitudes. `R` se publica
además como magnitud física y es la que acota el invariante 3; la energía por diferencia no tiene
por qué quedar entre `0` y `L`, porque incluye pérdidas y auxiliares de la batería.

## Enmienda (2026-12-23): el resultado sale de la web
El aviso legal de Red Eléctrica permite un uso informativo y no comercial de los boletines, sin
redistribución. Ninguna vista leía `year_erni.json`, pero al estar en `public/` cualquiera podía
descargarlo de la web. Pasa a `docs/devlog/erni-merida220/`, junto a su figura y a `post-data.json`, con
el mismo contenido. `vega erni` escribe ahí por defecto y un test comprueba que no vuelve a `public/`.
La dirección `/runs/year_erni.json` deja de existir.
