# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado: SemVer para la web
y el motor; los cambios de modelo físico se marcan con **[modelo]**.

## [Sin publicar]
### Añadido
- Bases del proyecto: CLAUDE.md, arquitectura, diseño, validación, hoja de ruta, auditoría de la v0,
  ADR 0001 (planta de referencia), configuración de Claude Code (reglas por ruta, hooks, subagentes,
  comandos), CI, script de extracción de la v0 y comprobación de literales de dominio.
- ADR 0002: emplazamiento en el término de Mérida y BESS de 96 MW / 384 MWh **[modelo]**.
- ADR 0003: activos 3D producidos por agentes (generadores TS, scripts `bpy`, MCP de Blender).
- `docs/PRODUCT.md`: producto cerrado (tres destinos, capítulos, presupuesto de 5 controles, móvil, lanzamiento) y ROADMAP rehecho como lanzamiento de 3 semanas + actualizaciones.
- ADR 0004: repositorio público; `LICENSE` Apache-2.0, CC BY 4.0 para docs y datos; `SECURITY.md`.
- Monorepo: pnpm workspaces (TypeScript estricto, ESLint, Vitest), `packages/units` (formato de
  magnitudes) y motor `engine/vega` con uv (ruff, mypy estricto, pytest); `pnpm check` cubre TS y
  Python. CI con jobs condicionados a que existan la web y el registro, y pytest también en Windows.
- Herramientas compatibles con Smart App Control: mypy 1.18 en Python puro, invocación con
  `python -m` y HiGHS vía `scipy.optimize.milp`.
