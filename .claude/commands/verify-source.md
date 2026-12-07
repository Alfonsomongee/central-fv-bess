---
description: Verifica claves del registro contra sus fuentes con el subagente source-verifier
argument-hint: <claves o archivo yaml>
---
Usa el subagente `source-verifier` con las claves `$ARGUMENTS` de `data/registry/`.
Con su tabla: actualiza `verified`, `verified_on` y `verified_by` solo en las filas `confirmado`;
para `discrepa` o `no encontrado`, no cambies el valor y añade la línea correspondiente a
`docs/OPEN_QUESTIONS.md`. Muestra el diff antes de terminar.
