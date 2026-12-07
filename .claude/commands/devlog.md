---
description: Crea la entrada de devlog de un hito cerrado (base del post de LinkedIn)
argument-hint: <slug-del-hito>
---
Crea `docs/devlog/$(fecha de hoy AAAA-MM-DD)-$ARGUMENTS.md` con estas secciones, sin adjetivos de
marketing y con cifras solo de runs reproducibles:

1. **Qué se ha hecho** (3–6 frases).
2. **Qué se ha validado**: tabla con test, referencia, resultado y tolerancia (de `pytest`).
3. **Límites**: qué no hace todavía el modelo y qué valores son `illustrative`.
4. **Reproducir**: tag de git, `sim_run` id, comando exacto.
5. **Captura**: ruta a la imagen o vídeo.
6. **Borrador de post** (≤ 1.300 caracteres): primera frase con el hallazgo técnico, no con
   "Estoy orgulloso de…"; menciona que la planta es ficticia y el modelo, RMS.

Después actualiza `CHANGELOG.md`.
