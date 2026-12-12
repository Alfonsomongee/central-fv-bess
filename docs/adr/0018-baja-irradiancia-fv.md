# ADR 0018 — Pérdida por baja irradiancia en el modelo FV

- **Estado:** aceptada (2026-12-12; el autor pidió cerrar la deuda de modelo sin preguntar por el
  camino)
- **Cambia el modelo físico [modelo]:** la potencia DC de la FV. No cambia el esquema del run, el
  convenio de signos ni la red.
- **Cierra en parte:** la pregunta abierta de ADR 0007 sobre el desvío anual frente a PVGIS.

## Contexto
El motor calcula la potencia DC con PVWatts (`pvlib.pvsystem.pvwatts_dc`), que es lineal en la
irradiancia efectiva: un módulo a 100 W/m² rinde lo mismo por vatio que a 1000 W/m². Los módulos
cristalinos reales pierden eficiencia con poca luz.

El contraste anual frente a PVGIS 5.3 (ADR 0007, VALIDATION §2.1) daba un rendimiento completo
`+4,33 %` por encima de PVGIS, fuera del ±3 %. La irradiancia en el plano (`+0,48 %`) y la cadena
sin término térmico ni de baja irradiancia (`+0,02 %`) sí cumplían. Es decir, el desvío está en
el modelo de potencia del módulo, y PVGIS usa el modelo de Huld para silicio cristalino genérico.

## Decisión
1. **Término de baja irradiancia de Huld para c-Si**, con los coeficientes de PVGIS 5 (Huld et
   al., 2011, implementado en `pvlib.pvarray.huld`, `cell_type="csi"`, `k_version="pvgis5"`).
   - La irradiancia efectiva que entra en PVWatts se multiplica por la eficiencia relativa de
     Huld evaluada a 25 °C: `G_dc = G · η_rel(G, 25 °C)`.
   - Así solo actúan los términos de irradiancia de Huld. La temperatura sigue en PVWatts, con el
     coeficiente TOPCon del registro (`−0,30 %/K`).
   - `η_rel(1000 W/m²) = 1`, y entre unos 700 y 1000 W/m² supera ligeramente 1 (`1,0018` a
     800 W/m²), como en PVGIS. A irradiancias muy bajas, donde los logaritmos de Huld la vuelven
     negativa, se limita a 0.
2. **Nueva clave del registro `pv.low_irradiance_model_code`**, con valor `huld_csi` (`design`,
   `verified: false`). El otro valor admitido, `none`, recupera el comportamiento lineal.
3. **Contraste PVGIS coherente.** La fila «sin término térmico» del contraste quita en el motor el
   coeficiente de temperatura **y** el término de baja irradiancia, igual que PVGIS quita su
   `l_tg`, que agrupa ambos. Así esa fila no cambia.

## Resultado (TMY de PVGIS, seguidor aislado monofacial)
| Fila | Antes | Con Huld c-Si |
|---|---|---|
| Irradiancia en el plano | `+0,48 %` | `+0,48 %` |
| Rendimiento sin término térmico ni de baja irradiancia | `+0,02 %` | `+0,02 %` |
| Rendimiento completo | `+4,33 %` | `+3,57 %` |

El rendimiento completo **sigue sin cumplir** el ±3 %, y el test sigue como `xfail` estricto.
Lo que queda se explica por el comportamiento térmico: el TOPCon del registro (`−0,30 %/K`)
pierde menos con el calor que el c-Si genérico de PVGIS. Es una diferencia física esperable, no un
error de cálculo, pero no se ha aislado con un contraste propio.

## Alternativas descartadas
- **Huld completo, con su temperatura de módulo.** Sustituiría el coeficiente TOPCon del registro
  por el de un c-Si genérico y cerraría el desvío por construcción, con lo que el contraste dejaría
  de contrastar algo.
- **Modelo ADR (Driesse) o Heydenreich con parámetros de un módulo TOPCon.** Harían falta
  coeficientes medidos de un módulo concreto, y no hay fuente pública verificada sin marca.

## Consecuencias
- Baja algo la producción a primera y última hora y en días nublados. El día extremo
  (`2026-05-26`, despejado) cambia poco; se regenera con sus artefactos.
- Afecta a los días reales nublados, que es donde más importa.
- `docs/MODEL_CARD.md`, `docs/VALIDATION.md` y `docs/OPEN_QUESTIONS.md` recogen las cifras nuevas.
