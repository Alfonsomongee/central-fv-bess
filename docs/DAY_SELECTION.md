# Selección del día del lanzamiento (T7)

Documento metodológico y resultados del script reproducible `vega select-day` para elegir el día
real del lanzamiento v1.0 («Un día en la planta», `docs/PRODUCT.md §6`).

> **Estado:** fecha del lanzamiento **confirmada por el autor el `2026-12-07`**: **`2026-05-26`**
> (candidato #1 según el criterio publicado). Series publicadas en `data/market/omie_2026-05-26.csv`
> y `data/weather/open_meteo_merida_2026-05-26.csv` con sus respectivos `SOURCE.md`.

## 1. Criterio publicado (exacto, sin ajuste posterior)

El código (`engine/vega/data/day_selection.py`) aplica palabra por palabra las condiciones fijadas
antes de descargar los datos:

- **Periodo:** `2026-03-21` a `2026-06-21` (inclusive; 93 días de primavera de 2026).
- **Precio:** OMIE mercado diario, zona **España**, resolución **15 min**; los **16 cuartos de
  12:00 a 16:00 (hora local `Europe/Madrid`) $\le 0\text{ €/MWh}$**.
- **Cielo despejado:** índice diario
  $$\frac{\sum \text{GHI}_{\text{medida}}}{\sum \text{GHI}_{\text{Ineichen}}} \ge 0,90$$
  (sumado de orto a ocaso, horas con $\text{GHI}_{\text{Ineichen}} > 0$), **y ningún valor horario
  entre 10:00 y 17:00 (hora local) por debajo de $0,80$**.
- **Diferencial:** precio máximo en **19:00–23:00** (16 cuartos, hora local) menos la media en
  **12:00–16:00** (16 cuartos, hora local). **Gana el mayor** y, si hay empate, **la fecha más
  temprana**.
- **Regla de relajación:** si ningún día cumple, se relaja solo el precio ($\ge 12$ de 16 cuartos
  $\le 0\text{ €/MWh}$) y se documenta explícitamente. **No fue necesario relajarla** (47 días
  cumplen la regla estricta).

## 2. Fuentes de datos y convenciones temporales

| Dato | Fuente | Detalle técnico |
|---|---|---|
| Precios cuarto-horarios España | OMIE (`marginalpdbc_YYYYMMDD.1`) | Columna 6 (índice 5) = **España**, columna 5 (índice 4) = Portugal (verificado contra el fichero etiquetado `INT_PBC_EV_H_1` en día de desacoplamiento `2026-04-12` y en `2026-05-26`). Cambio de hora `2026-03-29` gestionado con 92 cuartos reales en `Europe/Madrid` → UTC. |
| Irradiancia y meteorología | Open-Meteo Historical Weather API (`archive-api.open-meteo.com`, ERA5/IFS) | Solicitado en **`timezone=UTC`** para `38,92° N, 6,34° O` (altitud devuelta `218 m`; coordenadas leídas de `data/registry/site.yaml`). En Open-Meteo, `shortwave_radiation` en el sello `t` es la media de la hora precedente `[t − 1 h, t]`; el motor la indexa por inicio de intervalo `t − 1 h`. |
| Referencia de cielo claro | `pvlib` 0.16.1 (`Location.get_clearsky(..., model="ineichen")`) | Media horaria calculada por integración a paso de 1 min (regla del punto medio) sobre cada intervalo `[t, t + 1 h)` para coincidir exactamente sin desfase con la media horaria de Open-Meteo. |

Las series crudas descargadas se almacenan únicamente en la caché local ignorada por git
(`data/cache/`) hasta confirmar su licencia de publicación.

## 3. Condiciones de uso verificadas (OMIE y Open-Meteo)

Verificadas directamente el `2026-12-07` en los documentos legales oficiales (detalladas en
`docs/LICENSING.md`):

- **OMIE** (`https://www.omie.es/es/aviso-legal`): la información pública y gratuita de su web
  **puede utilizarse libremente**, siempre que se respete íntegramente su contenido original y **se
  cite la fuente** (OMIE). Uso divulgativo, sin responsabilidad de OMIE.
- **Open-Meteo** (`https://open-meteo.com/en/terms`): los datos de la Historical Weather API se
  distribuyen bajo **CC BY 4.0** (compatible con CC BY 4.0 de nuestros datos y docs, ADR 0004) para
  **uso no comercial** (webs divulgativas/educativas sin publicidad ni suscripciones, < 10.000
  peticiones/día), citando a Open-Meteo y los datos subyacentes (Copernicus ERA5). Si el proyecto
  pasara a tener uso comercial (publicidad, suscripción o actividad promocional comercial), habría
  que contratar un plan comercial de Open-Meteo.

## 4. Top 5 días candidatos (ejecución del 2026-12-07)

- **Comando reproducible:** `uv run --directory engine python -m vega select-day --top 5`
- **Hash del registro:** `1b8c2eaf44c9ff45d4dbe91031f2f7b7d1ac3e2b8cd2a7d6523f3bb52463cacd`
- **Resumen:** `93` días evaluados (`2026-03-21` a `2026-06-21`); regla de precio **ESTRICTA**
  (`16/16` cuartos $\le 0\text{ €/MWh}$); **`47` días cumplen** todas las condiciones.

| # | Fecha | Día | Diferencial (€/MWh) | Máx 19–23 (€/MWh) | Hora pico (local) | Media 12–16 (€/MWh) | Mín día (€/MWh) | Cuartos ≤ 0 (12–16 / día) | Índice cielo diario | Mín horario 10–17 | GHI med / cs (kWh/m²) | Temp. (°C) |
|---:|---|---|---:|---:|---|---:|---:|---|---:|---:|---|---|
| **1** | **2026-05-26** | Mar | **167,27** | 167,20 | 22:00 | −0,07 | −0,39 (14:00) | 16/16 (25/96) | 0,973 | 1,000 | 7,89 / 8,12 | 20,8–37,4 |
| 2 | 2026-03-24 | Mar | 155,11 | 155,10 | 20:30 | −0,01 | −0,05 (12:15) | 16/16 (25/96) | 0,964 | 0,927 | 5,83 / 6,05 | 9,5–22,1 |
| 3 | 2026-04-15 | Mié | 152,68 | 152,24 | 20:45 | −0,44 | −0,81 (15:00) | 16/16 (29/96) | 0,992 | 0,976 | 6,94 / 6,99 | 9,8–24,2 |
| 4 | 2026-06-21 | Dom | 144,10 | 143,31 | 22:30 | −0,80 | −0,81 (12:15) | 16/16 (35/96) | 0,977 | 0,973 | 8,11 / 8,30 | 23,4–40,6 |
| 5 | 2026-04-16 | Jue | 141,01 | 141,01 | 21:15 | 0,00 | −0,01 (16:00) | 16/16 (21/96) | 0,995 | 0,973 | 7,00 / 7,03 | 10,2–28,1 |

*Verificación adicional:* los 5 días candidatos mantienen también índice horario $\ge 0,938$ en el
tramo 17:00–18:00 (insensibles al borde superior de la ventana). En `2026-05-26`, el informe oficial
etiquetado de OMIE (`INT_PBC_EV_H_1_26_05_2026_26_05_2026.TXT`) confirma exactamente los 96 cuartos
de España (pico de `167,20 €/MWh` en H23Q1 = 22:00–22:15 CEST y 25 cuartos consecutivos $\le 0$).

## 5. Fecha seleccionada

**`2026-05-26` (martes)** — confirmada por el autor el `2026-12-07` como ganadora #1 del criterio
publicado (`167,27 €/MWh` de diferencial, `16/16` cuartos de 12:00–16:00 ≤ 0 €/MWh, `25/96` cuartos
en el día ≤ 0 €/MWh, índice diario de cielo claro `0,973`, mínimo horario 10:00–17:00 `1,000`).

Datasets fijados en el repositorio con atribución:
- `data/market/omie_2026-05-26.csv` + `data/market/SOURCE.md`
- `data/weather/open_meteo_merida_2026-05-26.csv` + `data/weather/SOURCE.md`
