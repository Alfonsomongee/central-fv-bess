# Especificación reproducible de planos v2 — Capturas reales en movimiento

> Licencia: CC BY 4.0 · Fecha: `2026-12-20` · Objetivo: grabar la **web real en producción / compilada** fotograma a fotograma con Playwright (`deviceScaleFactor: 2`, `30 fps`, reducción Lanczos a `1080×1350` en `4:5` y `1920×1080` en `16:9`), con **una única lámina gráfica (`B7`)** y **cierre minimalista (`B8`)** sobre el mismo sistema visual del carrusel PDF v1.2.

## 1. Sistema visual unificado (rótulos, `B7` y `B8`)

- **Paleta:** fondo `#0A0A0C`, superficie secundaria (solo cuando sea necesaria) `#141417` con borde `1 px rgba(255, 255, 255, 0.08)`, texto primario `#F5F5F7`, secundario `#A1A1A6`, terciario `#6E6E73`, acento único funcional BESS `#88C888`, alerta discreta (`xfail`) `#FF9F0A` en punto de `6 px` o texto.
- **Tipografía:** `Inter` variable + `JetBrains Mono` variable (`scripts/campaign/fonts/`, SIL OFL 1.1), `tabular-nums`, cero gradientes, cero neones, cero sombras difusas, cero emojis ni cajas recargadas.
- **Regla de rótulo:** un solo rótulo breve y grande por plano.
- **Subtítulos:** `≤ 2` líneas, `≤ 42` caracteres/línea, coma decimal española; zona segura `4:5` entre `y = 1110` y `y = 1230` (120 px libres abajo para el feed de LinkedIn).

## 2. Reglas de hidratación obligatoria (cero pantallas de carga)

Antes de capturar el primer fotograma de cada bloque:
- **Portada `/` y `/planta` (`B1`, `B2`, `B5`):** esperar `.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]`, `document.fonts.ready`, 2 `requestAnimationFrame` y estabilidad de cámara. Prohibido capturar los `2–3 s` grises iniciales de carga GLB.
- **Histórico `/historico` (`B3`):** esperar desaparición de `.view-loading`, carga completa de `year.json` y `capture_prices.json`, visibilidad de `#year-hero-figure` y ausencia total del texto `Cargando el año…`.
- **Operación `/operacion` (`B4`):** esperar día real cargado, SVG `.sld__svg` presente con texto de barras y curvas uPlot pintadas (incluyendo demanda `REData`).
- **Metodología `/como-esta-hecho` (`B6`):** esperar `.hiw-page[data-hiw-status="ready"]`, tabla de registro poblada y tabla PVGIS visible.

## 3. Legibilidad en `4:5` móvil y coreografía de cursor

- **Nunca encoger `1440×900` completo en `1080×1350`** cuando el texto de interfaz quede ilegible en móvil. Usar encuadres nativos/recortes y **zoom suave dirigido (`1,25×–1,6×`)** centrado en el elemento activo (interpolado con `easeInOutQuart` desde `scripts/campaign/easing.mjs`).
- **Cursor y clics reales:** cursor sobrio y limpio, desplazamiento suave, **pausa de `~0,5 s` antes y después de cada clic** para mostrar claramente el estado previo y posterior (anillo sutil de clic de `1,5 px`, sin destellos).

## 4. Tabla reproducible de bloques (`B1–B8`)

| Bloque | Duración est. | URL / origen | Condición de hidratación | Encuadre `4:5` (`zoom` dirigido) | Encuadre `16:9` | Interacción real grabada |
|---|---:|---|---|---|---|---|
| **B1** · Portada | `5,9 s` | `/` (producción o build local) | Escena `ready` + `data-frame-ready="true"` + 2 `rAF` | Recorte `1,15×` centrado en subestación y flujos verdes `220 kV`, titular y aviso visibles desde `t = 0`. | `1920×1080` nativo a pantalla completa con deriva mínima. | Flujos verdes `220 kV` vivos en movimiento; sin clic. |
| **B2** · Cambio físico | `10,7 s` | `/planta?paso=2` → `/planta?paso=3` | Escena `ready` en `14:00` y en `22:00` | `1,35×` sobre interruptor **`Sin batería` / `Con batería`** + patio BESS; luego `1,25×` sobre subestación nocturna (`22:00`). | Plano amplio izquierdo (escena 3D) + carril de interruptor y lecturas nítidas (`~1,2×`). | Clic en `Sin batería` (`0,5 s` antes/después: `120 MW recortados`, flujos apagados) → clic en `Con batería` (`96 MW cargando`, flujos encendidos) → salto a `22:00` (`4,2 s` reales descargando a `167,20 €/MWh`). |
| **B3** · Impacto económico | `9,4 s` | `/historico` | Sin `.view-loading` ni `Cargando el año…`; `#year-hero-figure` visible | `1,4×` en bloque de año (`+12,84 M€`: `13,24` vs `26,08 M€`) y pan suave a **`60,84 → 104,21 €/MWh`** (precio capturado). Rótulo enlaza día extremo `11.918 → 56.653 €`. | `1,15×` mostrando año + barras mensuales + bloque precio capturado. | Scroll suave de `#year-hero-figure` a precio capturado. *Sin matriz `4×4`.* |
| **B4** · Sala de control | `7,8 s` | `/operacion` | `.sld__svg` + 5 curvas uPlot (incl. `REData`) + EMS cargados | `1,45×` en **unifilar ISA-101** → pan a fila evento **`19:30` (ISA-18.2)** → zoom `1,35×` a curva `REData` + comparativa EMS. | `1,15×` en bloque unifilar + `REData` / EMS tras clic `19:30`. | Clic real en **`19:30`** (`0,5 s` antes/después) viendo actualizarse flechas de potencia, curva `REData` y estado EMS. |
| **B5** · Equipo y RMS | `8,0 s` | `/operacion` → `/planta?eq=TR-30-220` → `/planta?anexo=red` | Escena `ready` + `.sheet` + `.event-panel` | `1,3×` sobre vuelo 3D y ficha **`TR-30-220`**; corte a `1,45×` sobre panel **`Dinámica RMS: GFM frente a GFL`** (selector `SCR` + curvas `49,53` / `49,42 Hz` + aviso `RMS fasorial, sin EMT`). | Vista amplia `1,15×` de ficha 3D y panel tripartito `/planta?anexo=red`. | Clic en `TR-30-220` (vuelo de cámara + ficha) → clic en `Red débil (SCR 1,6)` (`0,5 s` antes/después). |
| **B6** · Trazabilidad | `8,4 s` | `/planta?paso=4` → `/como-esta-hecho` | `[data-hiw-status="ready"]` + registro + PVGIS | `1,4×` sobre botón/panel **`Fuentes de estas cifras`**, corte a `1,5×` en buscador filtrando **`poi.reactive_q_over_p_min_ratio`** (`BOE-A-2020-8965`) y pan a fila **PVGIS `+3,57 %`** (`Fuera de tolerancia`). | `1,2×` centrado en buscador + BOE y fila PVGIS. | Clic en `Fuentes de estas cifras` → escritura en buscador `poi.reactive_q_over_p_min_ratio` → scroll a tabla PVGIS. *Sin barrido de 13 proyectos BOE.* |
| **B7** · Lámina única | `7,5 s` | Lámina HTML/SVG minimalista (`#0A0A0C` / `#141417`) | Fuentes `Inter` y `JetBrains Mono` cargadas | 3 filas limpias en línea vertical: `daily-run.yml` (horario) · **`834`** pruebas CI · **`2`** límites `xfail`. | 3 columnas limpias con divisores `1 px rgba(255,255,255,0.08)`. | Entrada escalonada sobria con `easeOutCubic`. |
| **B8** · Cierre | `4,3 s` | Lámina final minimalista (`#0A0A0C`) | Fuentes `Inter` y `JetBrains Mono` cargadas | Composición vertical limpia con aire generoso: `Vega del Guadiana`, `Simulador híbrido auditable`, aviso, URL, repo, DOI, licencias. | Misma jerarquía horizontal/centrada en `1920×1080`. | Estático limpio (`1,3 s` de reposo final). |
