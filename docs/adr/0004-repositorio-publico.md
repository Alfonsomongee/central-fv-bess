# ADR 0004 — Repositorio público y licencias

- Estado: aceptada
- Fecha: 2026-12-07

## Decisión
- El repositorio `central-fv-bess` es **público** desde el primer commit.
- **Código** (`apps/`, `engine/`, `packages/`, `scripts/`, `assets-src/`): **Apache-2.0** (`LICENSE`).
- **Documentación, datos propios y modelos 3D generados** (`docs/`, `data/registry/`,
  `data/topology/`, `data/assets/`, `.glb`): **CC BY 4.0**.
- Datos de terceros conservan su licencia; cada uno lleva `SOURCE.md` (docs/LICENSING.md).

## Consecuencias de ser público
- Ningún secreto en el repo: `.env` ignorado, `permissions.deny` en `.claude/settings.json`, y
  escaneo de secretos de GitHub activado en la configuración del repositorio.
- Nada del ordenador del trabajo entra al repo: la v0 se recupera solo desde la web publicada
  (`scripts/extract-legacy.mjs`).
- Issues y PRs externos: se aceptan issues; los PRs externos no son prioritarios (proyecto personal).
- Toda cifra pública ya cumple la regla de trazabilidad; las `illustrative` llevan marca visible.
