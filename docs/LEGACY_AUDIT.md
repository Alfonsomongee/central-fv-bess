# Auditoría de la v0 (central-fv-bess.vercel.app, despliegue del 2026-12-02)

Revisión hecha el 2026-12-07 sobre el HTML publicado (el código fuente de la v0 no está en este
repo). Datos extraídos con `scripts/extract-legacy.mjs` a `data/legacy/`.

## 0. Inventario de lo que contiene la v0

| Bloque | Contenido | Destino en v1 |
|---|---|---|
| `meta` | nombre, ubicación (~38,9° N, Extremadura), disclaimer | `data/registry/meta.yaml` |
| `plant_pv` (9 parámetros) | 162 MWp, 120 MWn, DC/AC 1,35, 1500 Vdc, 24 MVPS × 5 MVA… | `registry/pv.yaml` |
| `bess` (18) | 8 × 4 contenedores, 1,78 MW / 7,14 MWh, RTE, SoC 5–95 %… | `registry/bess.yaml` |
| `substation` (5) | 30/220 kV, trafo 150 MVA, POI 120 MW, 50 Hz | `registry/substation.yaml` |
| `system` (7) | H_sys, SCR, pérdida de referencia, rampa, reserva de SoC | `registry/system.yaml` (illustrative) |
| `gfm_spec_ree` (21) | X_eff, H, T_m, tiempos de respuesta, corriente de falta… | `registry/gfm.yaml` (normative, verificar) |
| `market_context` (11) | potencia BESS instalada en España, bombeo, permisos, PNIEC, Portugal, Blackhillock | `registry/context.yaml` (market, verificar) |
| `regulation` (8) | referencias normativas BOE/CNMC | `registry/regulation.yaml` (verificar una a una) |
| `equipment` (72) | 9 FV, 4 DC/DC, 32 contenedores, 8 skids, 13 subestación, 6 control | `data/assets/equipment.yaml` |
| `scenarios` (12) + `scenario_equipment` | M1–M12: títulos, descripciones ES/EN, equipos implicados | `engine/vega/scenarios/` (como configuraciones) |
| `glossary` (71) | términos ES/EN con alias y categoría | `apps/web/src/i18n/glossary.*` (revisar) |
| `pv_layout` (4) | coordenadas de los 4 subcampos en la escena | referencia para el layout real |
| `unifilar.svg` | esquema unifilar de la v0 | referencia visual; el nuevo se genera desde topología |

## 1. Calidad de las fuentes

- Varias entradas tienen como fuente “§2 PROMPT” o “Diseño de planta (§2 PROMPT)”. **Eso no es una
  fuente**: es el encargo que se dio a los agentes. Reclasificar como `kind: design` y escribir la
  justificación de ingeniería (cálculo o referencia de clase de equipo).
- Las fuentes “Referencia mercado europeo 2026 (sin marca)” y “Fichas técnicas PCS SiC clase 2026”
  no se pueden comprobar. Mantener como `design` con rango típico y `verified: false` hasta
  contrastar con al menos dos fichas públicas de fabricante (sin citar la marca en la UI).
- Los 7 parámetros de `system` ya están marcados como ilustrativos por la propia v0: mantenerlos así
  y mostrarlo en la UI.

## 2. Normativa y datos de contexto pendientes de verificar

La v0 cita estas referencias. **Ninguna se da por buena hasta abrirla en la fuente oficial** y
comprobar número, fecha, objeto y apartado. Si alguna no existe o no dice lo que se le atribuye,
se elimina y se anota en OPEN_QUESTIONS.

- RD 1183/2020, art. 27 (acceso, conexión e hibridación) — **corregido en T6**: la v0 citaba
  `BOE-A-2020-17287` (que corresponde a un nombramiento judicial), el identificador real es
  `BOE-A-2020-17278` (verificado en `data/registry/regulation.yaml`).
- Orden TED/749/2020 (`BOE-A-2020-8965`, verificada en T6: 50 Hz y $Q/P_{\max} \in [-0,3,\;+0,3]$
  para MPE tipo D en Anexo I §2.3.2.1) y su modificación por Orden TED/82/2026 (`BOE-A-2026-3213`,
  verificada en T6).
- RD 997/2025, de 5 de noviembre (`BOE-A-2025-22434`, verificado en T6: factor 1,15 en bifaciales y
  art. 6 sobre tramitación abreviada de hibridaciones con almacenamiento).
- RD 88/2026, de 11 de febrero (`BOE-A-2026-3212`, verificado en T6: agregador independiente).
- RD-ley 7/2026, de 20 de marzo (`BOE-A-2026-6544`, corr. `BOE-A-2026-6868`, verificado en T6: acceso
  flexible y utilidad pública del bombeo hidráulico).
- P.O. 7.4 — Resolución CNMC de 30-06-2026 (`BOE-A-2026-15127`, verificada en T6: control dinámico de
  tensión; apdo. 6.1.1 suma capacidades reactivas obligatorias en híbridas).
- Orden TED/966/2026, de 15 de septiembre (`BOE-A-2026-19329`, verificada en T6: mercado de capacidad
  peninsular; no fija reserva de SoC del 35 %).
- RD 1064/2026, de 26 de noviembre (`BOE-A-2026-24926`, vigor 01-01-2027, verificado en T6: Anexo V
  control coordinado de híbridas con temporización de 30 s; Anexo VI régimen propio de almacenamiento,
  POD-Q/POD-P obligatorios en C/D y GFM voluntario sujeto a futura especificación aprobada por DGPEM).
- “Propuesta REE ET-GFM nov-2025”: verificada íntegramente en T6 contra el PDF oficial de 33 páginas
  en `ree.es` — es una **propuesta técnica no vinculante aún** (pendiente de consulta pública y
  resolución DGPEM según RD 1064/2026 Anexo VI); los 21 parámetros coinciden con sus apartados/páginas
  y se han migrado verificados a `data/registry/gfm.yaml`.
- Portaria portuguesa n.º 464-A/2026/1 (publicada en Diário da República el 22-10-2026, enlace
  comprobado): fuera del alcance normativo de la planta española (semana 1); pendiente de abrir PDF si
  se cita en comparativas futuras.
- Datos de mercado: BESS instalado en España (96 MW cierre 2025; 260–320 MW otoño 2026), bombeo
  3.330 MW, permisos de acceso REE >24–25 GW, cifra de UNEF, objetivo PNIEC 2030, Blackhillock
  (pendientes de verificar fuera de la semana 1 antes de poblar `data/registry/context.yaml`).

## 3. Incoherencias técnicas detectadas

### 3.1 Convertidores DC/DC sin batería en el lado DC
La v0 incluye `DCDC-C1..C4` “para recuperar energía de clipping antes del inversor” en
acoplamiento DC. Pero el BESS de la planta es **acoplado en AC** (contenedores con PCS a 690 Vac,
skids 0,69/30 kV). Un DC/DC de recuperación de clipping necesita almacenamiento en el bus DC del
inversor FV. Opciones: (a) eliminar los DC/DC; (b) rediseñar una parte del BESS como acoplada en DC.
Decidir en ADR; (a) es lo coherente con el resto del diseño.

### 3.2 Capacidad de reactiva en el POI
FV: 24 × 5 MVA = 120 MVA de inversores para 120 MWn → a plena potencia activa no queda margen de Q
en los inversores FV. BESS: 8 skids × 7,5 MVA. Calcular la curva P-Q en el POI (incluyendo trafos
y cables) y compararla con el requisito de reactiva aplicable una vez verificado (§2). Si no cumple,
redimensionar (sobredimensionar MVA de inversores, o reservar capacidad del BESS) y documentarlo.

### 3.3 Masa del contenedor BESS frente a “ISO 20 ft estándar”
Se declaran 55 t por contenedor con fuente “ISO 20 ft estándar” para las dimensiones. La masa bruta
máxima de un contenedor ISO de 20 ft (ISO 668) está en torno a 30–36 t según versión, así que un
enclosure de 55 t no es un contenedor ISO transportable como tal: es un recinto con huella de 20 ft.
Verificar la cifra de masa con fichas de producto de su clase y corregir la redacción.

### 3.4 Energía por contenedor
7,14 MWh en un recinto de 20 ft está en el extremo alto de los productos 2025–2026. Confirmar con
fichas públicas si es energía nominal o útil, y si 1,78 MW / 7,14 MWh corresponden al mismo producto.
Afecta a 228,5 MWh y a la duración de 4 h.

### 3.5 Coherencia física de los escenarios
Captura de M1 (“Mañana — rampa solar”, 09:15): generación FV 120 MW con 37,4 MW de recorte, es
decir, ~157 MW de potencia disponible a primera hora de la mañana con 162 MWp. Es implausible
salvo condiciones muy concretas. Es la señal de que los escenarios están guionizados: en la v1, el
mismo instante se calcula con meteorología real y el número saldrá distinto. Nada de la v0 se
reutiliza como resultado.

### 3.6 Frecuencia y precio estáticos
El panel muestra 50,000 Hz con RoCoF 0 y “precio ilustrativo”. En v1: frecuencia desde el modelo
dinámico (o desde datos reales en replay) y precio de OMIE del día simulado.

### 3.7 MVPS agregados
Los 24 MVPS se representan como 4 entidades de “6 estaciones”. Para el modelo eléctrico, la escena
y el SCADA conviene desagregar en 24 activos (con agrupación por circuito), cada uno con su propio
estado y alarmas.

> Resolución: §3.1, §3.2 (parcial), §3.3 (parcial), §3.4 y §3.7 quedan decididas en
> `docs/adr/0001-planta-de-referencia.md`.

## 4. Qué se conserva de la v0
- Estructura de escenarios y textos (como punto de partida, reescritos).
- Lista de equipos y su jerarquía (desagregando §3.7, eliminando o justificando §3.1).
- Glosario (revisado).
- Idea de “cada cifra con fuente y marca de verificado”: es el principio central de la v1.

## 5. Qué no se conserva
- Código de la escena procedural, curvas guionizadas, lógica de simulación embebida en el cliente.
