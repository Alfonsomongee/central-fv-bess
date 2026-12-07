---
paths:
  - "engine/**"
---
# Reglas del motor (`engine/vega`)
- Test de validación (VALIDATION.md) antes que el modelo. Tolerancias del documento, no inventadas.
- Unidades en el nombre de variables y columnas (`p_mw`, `soc_pct`). `pint` solo en fronteras.
- Nada de parámetros numéricos en el código: se leen del registro con su clave.
- Dinámica con ANDES (modelos WECC); flujo de cargas con pandapower; FV con pvlib. Un modelo propio
  solo con ADR que explique por qué la librería no basta.
- Cada run guarda `engine_version`, `registry_hash`, `seed` y fuente meteorológica.
- Al cambiar un modelo: actualiza `docs/MODEL_CARD.md` con el resultado de su validación.
