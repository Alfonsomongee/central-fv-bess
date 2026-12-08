---
paths:
  - "apps/web/**"
  - "packages/ui-tokens/**"
---
# Reglas de la web (`apps/web`)
- Lee `docs/PRODUCT.md` §3–5 y `docs/DESIGN.md` §0–1 antes de cualquier cambio visual. Si dudas, menos.
- Vista principal: ≤ 5 controles persistentes y ≤ 5 valores. Un control nuevo exige cambiar PRODUCT.md.
- Textos de capítulos en `src/story/chapters.<lang>.json`, nunca en componentes.
- Colores, tipografía y espaciado solo desde `packages/ui-tokens`. Sin librerías de UI genéricas.
- Magnitudes formateadas solo con `packages/units` (coma decimal en ES, espacio fino, decimales fijos).
- Ningún valor de dominio literal: se lee del registro o del run.
- Escena: 1 unidad = 1 m; +Z norte; origen en el POI. three.js es dextrógiro, así que +X es **oeste**:
  `layout.json` (x este) se convierte con `toScene` de `src/scene/frame.ts`, que tiene test. Assets glTF validados con gltf-validator.
- Valores `illustrative` llevan marca visual. El disclaimer de planta ficticia no se oculta nunca.
- Textos nuevos en ES y EN a la vez.
