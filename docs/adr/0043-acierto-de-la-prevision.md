# ADR 0043 — Cuánto acierta la previsión del día anterior

- Estado: aceptada
- Fecha: 2026-12-22
- Relacionadas: ADR 0024 (EMS en sombra), ADR 0025 (previsiones D−1 archivadas), ADR 0044 (archivo de
  días). No cambia ningún resultado publicado: añade `history/forecast-skill.json`.

## Contexto
El controlador predictivo planifica con la previsión del día anterior y la web enseña cuánto dinero
cuesta su error. No dice si la previsión es buena. Los datos ya están archivados: la previsión D−1 de
cada día, sus cuartos observados y el registro diario.

## Decisión
`vega.sim.forecast_skill` compara la previsión con la energía que la planta **podía** producir ese día
(`p_pv_ac_available_mw`), antes de recortes: un día con recorte no es un fallo de la previsión.

| Cifra | Definición |
|---|---|
| Sesgo, MAE y RMSE | sobre el error de energía de cada día, previsión − observado (MWh) |
| MAE relativo | suma de errores absolutos / suma de energía observada |
| Mejora sobre la persistencia | 1 − RMSE(previsión) / RMSE(persistencia), con la potencia media de cada hora |
| Coste neto | suma de `forecast_error_net_eur` del registro |

- **Persistencia** = mañana será como hoy: el perfil observado el día anterior. Es la referencia más
  simple y no necesita ningún dato nuevo.
- **Solo cuentan las horas con sol** en alguna de las tres series. De noche acierta cualquiera, y
  contarla abarataría los dos errores.
- **Hora local.** Así un cambio de hora no desplaza la comparación.
- **Se puntúa la última emisión**, la que usa el controlador.
- **Qué día se compara.** Hacen falta el día cerrado, sus cuartos, una previsión archivada y que las
  dos series salgan de los mismos parámetros FV. Lo demás se excluye, se cuenta y dice por qué
  (`excluded_reason`). No se rellena nada.
- **Muestra corta.** El fichero publica `min_days_count = 30`. Con menos días la web enseña las cifras
  y no saca conclusiones. Es un criterio editorial (cerca de un mes), no un parámetro de la planta:
  por eso está en el código y no en el registro.

El 2026-12-22, con lo publicado, hay 5 días comparables y 5 excluidos: sesgo −76,1 MWh, MAE 87,7 MWh
(28,9 %) y una mejora de 0,39 sobre la persistencia.

## Alternativas consideradas
- **MAPE diario.** Un día nublado de poca energía dominaría la media. El MAE relativo pondera por
  energía.
- **Comparar con la FV generada.** Mezclaría el error de la previsión con la decisión de recortar.
- **Conjuntos de previsiones (ensembles).** Fuera de alcance: exige otra fuente de datos.

## Validación (`VALIDATION.md` §2.12)
Series de dos días resueltas a mano, huecos, días de 23 y 25 h y 20 días aleatorios con semilla fija
contra las fórmulas (`engine/tests/validation/test_forecast_skill_validation.py`).
