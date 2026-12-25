# ADR 0003 — Activos 3D producidos por agentes de IA

- Estado: aceptada
- Fecha: 2026-12-07
- Enmienda (2026-12-24, ADR 0046): los activos v2 se generan todos con la capa 2, scripts de Blender versionados
  (`assets-src/blender/`). Los generadores en TypeScript desaparecen. El CI no necesita Blender: comprueba las huellas de
  `manifest.json`, además de `gltf-validator`, la caja envolvente, los triángulos y el peso (VALIDATION §2.6).
- Sustituye: "Blender para piezas protagonistas, a mano o encargado" (ARCHITECTURE §7.1, versión anterior)

## Contexto
El autor quiere que los activos 3D los produzcan agentes de IA de la mejor forma posible. Requisitos:
dimensiones exactas (salen del registro), reproducibilidad, revisión visual y licencias limpias.

## Decisión: tres capas, todas manejadas por Claude Code

| Capa | Qué | Cómo | Fuente de verdad |
|---|---|---|---|
| 1. Paramétrica (por defecto) | Seguidor 1P, módulo, contenedor BESS, skid, estación MT, vallado, viales, zanjas, pórticos, cableado aéreo | Generadores TypeScript (three.js + gltf-transform en Node) que leen dimensiones de `data/registry/` y exportan `.glb` | `assets-src/generators/*.ts` |
| 2. Blender por script | Piezas protagonistas del modo cine: trafo de 150 MVA, despiece del contenedor (racks, HVAC, extinción), aparamenta AIS 220 kV | Scripts Python de Blender (`bpy`) ejecutados sin interfaz: `blender -b -P assets-src/blender/<pieza>.py -- --out <ruta>.glb` | `assets-src/blender/*.py` |
| 3. Blender interactivo (opcional) | Inspeccionar, encuadrar y renderizar para revisión | Servidor MCP de Blender (`blender-mcp`) declarado en `.mcp.json`; todo cambio útil se vuelca después a un script de la capa 2 | Nunca el archivo `.blend` editado a mano |

Reglas:
- **Nada de modelos generados por IA de texto a 3D** (malla aproximada, escala inventada, licencia
  dudosa) para equipos. Tampoco modelos de bancos de assets con marca.
- Texturas y HDRI solo de bibliotecas CC0 (Poly Haven, ambientCG), con `SOURCE.md` junto a cada una.
- Cada activo pasa `gltf-validator` y la prueba de dimensiones de VALIDATION §2.6.
- Revisión visual en cada cambio: captura con Playwright de vistas de cámara fijas + subagente
  `design-critic`; para la capa 2, render de Blender de la pieza aislada.
- Blender sin permisos de administrador: versión portable (.zip) descomprimida en una carpeta de
  usuario; su ruta se configura en `.env` (`BLENDER_BIN`).

## Consecuencias
- Todos los activos se regeneran con un comando (`pnpm assets:build`), así que cambiar una dimensión
  del registro cambia el modelo.
- El MCP de Blender ejecuta código Python dentro de Blender: usarlo solo en local y con proyectos
  propios.
