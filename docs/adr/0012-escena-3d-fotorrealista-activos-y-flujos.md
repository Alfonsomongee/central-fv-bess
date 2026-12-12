# ADR 0012 — Escena 3D fotorrealista, activos de subestación/evacuación, flujos ADR 0009 y despiece BESS

- Estado: aceptada (el autor aprueba los bloques 0, 1 y 2 el 2026-12-09)
- Fecha: 2026-12-09
- Amplía: ADR 0003 (activos 3D paramétricos), ADR 0009 (colores por nivel de tensión), ADR 0010 (implantación del campo) y ADR 0011 (evento RMS)

## Contexto

La versión `v1.0` completó el motor físico, de mercado y dinámico (`pvlib`, `pandapower`, `HiGHS`, `ANDES 2.0.0`) y la sala de control ISA-101, pero dejó la escena 3D en un mínimo funcional: suelo liso monocolor sin sombras ni cielo atmosférico, subestación reducida a una explanada vacía, línea de evacuación como una línea plana de 1 px, ausencia de flujos eléctricos 3D (paleta ADR 0009), ausencia de despiece interno del BESS y desconexión visual en el Capítulo 6.

Además, el paso de la portada `/` a `/planta` desmontaba brevemente el `<Canvas>` durante el arranque de la URL, lo que provocaba que React Three Fiber lanzara `webglcontextlost` y degradara de forma permanente la sesión al vídeo de respaldo (`VideoFallback`).

## Decisión

1. **Estabilidad del contexto WebGL e interpolación continua a 60 fps (Bloque 0)**
   - `<PlantScene>` permanece montado durante la transición `/` → `/planta`; el manejador de `webglcontextlost` se desacopla en desmontaje para no confundir limpiezas de React con pérdidas reales de GPU.
   - El motor de tiempo mantiene un cabezal fraccionario continuo (`playhead`) que interpola ángulo de seguidores, elevación/acimut solar (arco mínimo) y cielo/flujos a 60 fps en `useFrame` sin provocar re-renders de React a 60 Hz.
   - Los vuelos de cámara entre capítulos siguen arcos cuadráticos suaves (sin atravesar el campo).

2. **Entorno físico y sombreado (`DESIGN §6`, Bloque 1)**
   - **Cielo físico atmosférico** (dispersión Rayleigh/Mie en GLSL) acoplado a `solar_azimuth_deg` y `solar_elevation_deg` del run, con disco solar, crepúsculo civil y cielo nocturno sutil con relleno lunar.
   - **Iluminación basada en entorno (IBL / PMREM)** sintetizada desde el cielo físico para que vidrio solar y acero galvanizado reflejen la luz real de cada hora.
   - **Tone mapping ACES Filmic** y **sombras proyectadas dinámicas** centradas en el foco de cámara (con ajuste a rejilla de téxeles para evitar parpadeos), haciendo visibles las sombras entre filas del *backtracking* al amanecer y el apoyo real de los contenedores, skids y subestación sobre la grava.
   - **Texturas PBR procedurales deterministas** (suelo de secano extremeño, grava compactada, viales internos de 6 m, trama de células solares con anisotropía para eliminar moiré), postes de vallado perimetral cada 12 m y horizonte suave lejano.

3. **Catálogo completo de activos 3D paramétricos desde el registro (Bloque 1)**
   - Todas las dimensiones de envolventes y estructuras se registran en `data/registry/asset.yaml` como `kind: illustrative`, `verified: false` (solo afectan a la escena 3D, nunca a los cálculos eléctricos, térmicos ni de mercado) y se validan con `gltf-validator` y cajas envolventes (`VALIDATION §2.6`):
     - `tracker-1p.glb` (módulos con marco anodizado, tubo de torsión, correas y actuador central) y `tracker-pile.glb` (perfil hincado con soporte de cojinete).
     - `bess-container.glb` (recinto de 20 ft con bastidor, chapa grecada, puertas frontales y unidad HVAC superior) y `bess-cutaway.glb` (despiece interno a escala: 8 racks LFP, colectores de refrigeración líquida, armario PCS y extinción).
     - `bess-skid.glb` (16 skids MT `0,69/30 kV` en el hueco central de `3 × 3 m` de cada bloque BESS).
     - `mv-station.glb` (20 estaciones MT FV `7,0 MVA` sobre el vial sur de cada bloque FV).
     - `tr-30-220.glb` (transformador principal `150 MVA`: cuba, 4 bancos de radiadores, conservador cilíndrico, pasatapas de porcelana 220 kV y 30 kV, foso y muros cortafuegos).
     - `substation-ais.glb` (parque intemperie 220 kV: pórticos de celosía, embarrados, interruptores, seccionadores y aisladores).
     - `substation-gis.glb` (edificio GIS 30 kV y sala de control).
     - `ohl-tower-220kv.glb` (torres de celosía de 220 kV a lo largo de los 2,0 km hasta el POI con conductores en catenaria real).
     - `meteo-station.glb` (mástil meteorológico de 10 m con piranómetros y anemómetro).
   - Todos los activos principales son clicables en 3D y abren su ficha existente en `data/assets/equipment.yaml` (`TR-30-220`, `AIS-220KV`, `GIS-30KV`, `OHL-220KV`, `MET-STATION`, `PV-B01..B20`, `BESS-B01..B16`).

4. **Flujos de energía 3D ADR 0009, despiece animado BESS y sincronización RMS en Capítulo 6 (Bloque 2)**
   - **Flujos de energía 3D**: colectoras de 30 kV (`#82B3E5`) desde las 20 estaciones FV y los 16 skids BESS hacia la subestación GIS, y línea aérea de 220 kV (`#C68F8A`) hacia el POI, con pulsos direccionales sobrios proporcionales a la potencia activa real del run (sin efectos neón) e indicador sutil de recorte por mercado cuando `p_pv_curtailed_market_mw > 0` y de estado de carga `soc_pct` sobre el patio BESS.
   - **Despiece animado del contenedor BESS**: botón contextual dentro de la ficha de equipo (`EquipmentSheet`, sin añadir controles persistentes al presupuesto de 5 de `PRODUCT §3.2`) que acerca la cámara al bloque seleccionado, abre la envolvente del recinto y revela los racks LFP, refrigeración líquida y PCS modulados por SoC, potencia y temperatura de celda del run.
   - **Capítulo 6 RMS en 3D**: controles contextuales dentro de `EventChartPanel` (reproducción lenta `×0,25` y selector `GFM REGF2` frente a `GFL REGCP1`) sincronizados con la escena 3D: onda de perturbación entrando por la línea de 220 kV en `t = 1,0 s` y respuesta inmediata de potencia desde el patio BESS hacia `TR-30-220` y el POI en modo grid-forming frente a respuesta plana en grid-following.

## Consecuencias

- Ninguna dependencia npm nueva: todo se construye con Three.js (`~0.187.0`), React Three Fiber y `@gltf-transform/core` ya aprobados en ADR 0008.
- Añadir claves `asset.*` cambia el `registry_hash`: se re-exportan `registry.json`, `layout.json`, `equipment.json`, `topology.json` y los manifiestos de los runs publicados (los Parquet físicos no cambian).
- Los controles persistentes de `/planta` permanecen estrictamente en `5/5` (`PRODUCT §3.2`); los controles de despiece y evento RMS viven dentro de paneles contextuales (`.sheet` y `.event-panel`).
- Si el código adicional de la escena 3D eleva el total de JS+CSS gzip ligeramente por encima de `450 kB`, el ajuste de `apps/web/budget.json` se justifica explícitamente en el PR correspondiente manteniendo el total de escena muy por debajo de `ARCHITECTURE §7.3` (`≤ 6 MB` móvil / `≤ 12 MB` escritorio).

## Enmienda 2026-12-12 — presupuesto de entrada y de todas las rutas
El techo de 475 kB gzip se pensó para la descarga de la vista principal (PRODUCT §12), pero
`check-budget.mjs` sumaba todos los trozos de `dist/assets`, también los de las rutas perezosas
(sala de control, `/como-esta-hecho`, `/un-ano`) que quien llega a la escena no descarga. Al sumar
la demanda de REE (ADR 0016) y las nubes (ADR 0017), el total pasó a 476,2 kB, con 433,8 kB de
entrada.

Desde ahora el presupuesto se mide en dos partes:
- `initial_js_css_gzip_kb` = **475**: lo que `index.html` carga de entrada (script, `modulepreload`
  y CSS). Es el techo de esta ADR, sin cambios.
- `all_js_css_gzip_kb` = **540**: todos los trozos. Sirve para que las rutas secundarias no crezcan
  sin control.

Justificación numérica del techo de `540 kB` (medido en producción tras integrar `v1.1`, compresión gzip nivel 9 en `apps/web/dist/assets/`):
- **Entrada (`initial_js_css_gzip_kb`):** `437,6 kB` (`index.js` `244,0 kB` + `three.js` `187,8 kB` + `index.css` `5,9 kB`), dentro de `475 kB`.
- **Trozos perezosos (`46,2 kB`):** `uPlot.min.js` (`22,7 kB`), `uPlot.css` (`0,7 kB`), `ControlRoomView` (`10,9 kB`), `HowItWorksView` (`6,0 kB`), `YearView` (`3,8 kB`) y `EventChartPanel` (`2,2 kB`).
- **Total de todas las rutas:** `483,9 kB` (`437,6 + 46,2`). El techo de `540 kB` equivale al techo de entrada (`475 kB`) más `65 kB` para rutas perezosas (`46,2 kB` actuales y unos `19 kB` de margen acotado para futuras vistas secundarias sin alterar los `475 kB` de entrada).
- **Fuentes `woff2`:** `88,0 kB` de `120 kB` (Archivo variable, ADR 0021).
