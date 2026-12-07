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
- `data/legacy/`: datos de la v0 extraídos de https://central-fv-bess.vercel.app (15 bloques,
  72 equipos), con test que fija el resultado. El script ya no usa la URL de un despliegue concreto.
- Registro de parámetros: `packages/schema/registry.schema.json` con tipos TS y modelos pydantic
  generados (`pnpm schema:gen`, comprobado en CI), campos `decided_in` y `typical_range`, y
  `vega registry check` (unidades por sufijo, reglas de `kind` y `verified`, ADR existentes,
  claves duplicadas, `registry_hash`).
- ADR 0006: dependencias de la semana 1 (PyYAML, pydantic, pint, datamodel-code-generator,
  json-schema-to-typescript, argparse, scipy fijado en 1.16 por Smart App Control).
- `data/registry/`: valores de las ADR 0001 y 0002 (emplazamiento, POI, subestación, FV y BESS,
  `kind: design` con `decided_in` y `legacy_key`) y cifras de proyectos reales como `market` con
  URL. Ninguno está verificado todavía (T6). Tests de coherencia: 16 × 4 = 64 contenedores,
  64 × 1,5 = 96 MW, 64 × 6,0 = 384 MWh, 4 h y DC/AC 1,35.
- `AGENTS.md` y `docs/HANDOFF.md`: relevo entre agentes (estado, entorno, puertas y bitácora).

### Corregido
- Incoherencias de la documentación: ejemplo del registro con el contenedor de 1,5 MW
  (ARCHITECTURE §4.1), pregunta de reactiva con ~132 MVA de inversores, modo en vivo como
  "actualización 6" y subestación vecina como "actualización 4", sin "F0" en el ROADMAP,
  `data/weather` y `data/market` en la estructura de CLAUDE.md, comentario del job `data` del CI,
  "prácticamente igual" en la ADR 0002 y contenedor de 6,0 MWh en VALIDATION §2.2.
- Alcance de la semana 1: de VALIDATION §2.2 solo RTE y tiempo de descarga (recarga diaria y
  degradación pasan a la actualización 2); run publicado como fichero estático, sin Supabase.
