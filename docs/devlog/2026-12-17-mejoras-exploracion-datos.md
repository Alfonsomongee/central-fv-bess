# Mejoras de la exploración de datos: dimensionado, precio capturado y variabilidad interanual

## 1. Qué se ha hecho

La página «El año» responde ahora a la pregunta de por qué la batería mide 96 MW y 384 MWh. Para
contestarla hay una matriz de 4 potencias × 4 duraciones simulada con el mismo año, la misma FV y el
mismo acceso a red (ADR 0039). La pestaña de degradación añade un barrido del coste de ciclado: cuánto
ingreso se pierde por cuidar la batería y cuánta salud gana a 10 años. El precio capturado y la
canibalización solar (ADR 0038) y la variabilidad interanual de PVGIS 2005-2023 con la pérdida por
horizonte (B3) entran en el motor y en la web. En el mismo hito, cada uno en su PR, entran también:
el paquete de datos citable (#121), la compactación mensual del histórico (#122, ADR 0037), los
clientes de contraste AEMET, CAMS y ENTSO-E (#126, ADR 0040), la escena en colores reales apagados
(#125) y el relato en scroll con un capítulo por pantalla (#127 y #129, ADR 0041).

## 2. Qué se ha validado

`pytest` de los módulos del hito (2026-12-17): 13 pasan (`test_capture_prices.py`,
`test_pvgis_multiyear.py`, `test_bess_sensitivity.py`). El último pase local de toda la batería, el del PR #123, dio 340
pasan y 2 fallos esperados (`xfail`).

| Test | Referencia | Resultado | Tolerancia |
|---|---|---|---|
| `test_bess_sensitivity.py`, celda de referencia | Ingreso añadido de `year.json` | `12 842 091,69 €` en 96 MW / 4 h, idéntico | exacta |
| `test_bess_sensitivity.py`, barrido de ciclado | Más coste de ciclado → menos ciclos y más SoH | EFC `320,9` → `262,6`; SoH a 10 años `89,25 %` → `90,32 %` (0 → 50 €/MWh) | monotonía |
| `test_capture_prices.py`, analítico | Caso de 4 cuartos resuelto a mano | reproducido | exacta |
| `test_capture_prices.py`, contrato | Esquema y vuelta de ida | reproducido | exacta |
| `test_pvgis_multiyear.py`, agregación | Sumas anuales por año natural | 19 años, 2005-2023 | exacta |
| `test_pvgis_multiyear.py`, artefacto publicado | Recalculado desde el CSV versionado | igual al publicado | exacta |

## 3. Límites

- **Dimensionado:** es ingreso bruto del mercado diario con previsión perfecta. No descuenta
  inversión, mantenimiento ni ciclado, así que **no indica el tamaño más rentable**. La FV, el acceso
  y la estrategia de despacho son fijos.
- **Barrido de ciclado:** el ingreso a 10 años es casi plano entre 0 y 10 €/MWh (`119,77`, `119,84` y
  `119,81 M€`). La diferencia está por debajo de lo que el modelo de degradación puede distinguir.
- **Precio capturado:** sobre el año real 2025-12 a 2026-11, con precios OMIE. El contrafactual
  «solo FV» recorta con precio ≤ 0 y es un contrafactual, no una planta real.
- **Variabilidad interanual:** procede de PVGIS (SARAH-3), no de la meteorología de entrada
  (ERA5 vía Open-Meteo). El año de referencia queda en el percentil `31,6 %` de los 19 años de PVGIS.
- La meteorología de entrada aún no tiene contraste independiente: los clientes del #126 no se han
  ejecutado con datos reales.
- Todo lo `illustrative` del registro sigue igual. Este hito no añade parámetros de dominio.

## 4. Reproducir

Sin tag todavía (pendiente de confirmación del autor). `main` en el merge del #120;
`engine_version` `0.1.0`, `registry_hash` `aee977ee…`, año `2025-12-01` a `2026-11-30`.

```bash
uv sync --directory engine --extra dynamics
uv run --directory engine python -m vega sensitivity
uv run --directory engine python -m vega capture
uv run --directory engine python -m vega validation interannual
uv run --directory engine python -m pytest tests/test_bess_sensitivity.py tests/test_capture_prices.py tests/test_pvgis_multiyear.py
```

## 5. Captura

- `docs/devlog/img/2026-12-17-dimensionado-bess.png` (tabla «¿Por qué esta batería y no otra?»,
  `/historico`, pestaña anual).

## 6. Borrador de post

> Pasar la batería de 96 MW y 4 horas a 120 MW y 6 horas sube el ingreso añadido de 12,8 a
> 21,3 M€ en un año, pero cada MWh instalado rinde menos: de 36 828 € por MWh y año en la más pequeña
> a 29 516 € en la más grande. Ese rendimiento decreciente explica, sin contar la inversión, por qué
> el dimensionado no es «cuanto más, mejor».
>
> He simulado una matriz de 16 tamaños de batería sobre el mismo año real de precios OMIE y
> meteorología de Mérida, con el mismo despacho y la misma degradación. La celda de la planta
> reproduce al euro el resultado del año publicado. También medí el precio capturado: la FV sola
> cobra el 68 % del precio medio del año; con batería, la planta cobra el 116 %.
>
> Límites: ingreso bruto con previsión perfecta, sin inversión ni mantenimiento. La planta es
> ficticia, la física y los precios son reales, y la dinámica de red es un modelo RMS, no EMT.
>
> Código y datos abiertos: github.com/Alfonsomongee/central-fv-bess
