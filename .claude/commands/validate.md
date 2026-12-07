---
description: Ejecuta la batería de validación física y actualiza MODEL_CARD
---
1. `uv run --directory engine pytest engine/tests/validation -q --junitxml=engine/validation.xml`
2. Resume resultados por apartado de `docs/VALIDATION.md` (pasa / falla / no implementado).
3. Actualiza la tabla de resultados de `docs/MODEL_CARD.md` con fecha y versión del motor.
4. Si algo falla, no lo arregles en este comando: lista causas probables y para.
