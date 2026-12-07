# Ficha del modelo (model card) — motor `vega`

Documento para quien vaya a fiarse (o no) de los resultados. Se actualiza con `/validate` en cada
cambio de modelo y antes de cada publicación.

## Qué es
Simulador de una planta híbrida FV + BESS **ficticia** (ADR 0001) con meteorología, precios y
normativa reales. Pensado para divulgación técnica y como demostración de ingeniería.

## Para qué sirve
- Producción FV anual y diaria, pérdidas desglosadas y recorte por límite de acceso.
- Operación del BESS (SoC, térmica, degradación) y del PPC en régimen cuasiestático.
- Despacho de arbitraje contra precios reales de OMIE.
- Respuesta RMS de la planta ante eventos de frecuencia, tensión, salto de fase e isla.

## Para qué no sirve
- Estudios de conexión reales, dimensionado contractual o decisiones de inversión.
- Fenómenos electromagnéticos (EMT): armónicos, interacción de control rápida, conmutación.
- Representar el comportamiento de un equipo comercial concreto.

## Modelos y herramientas
| Bloque | Herramienta / modelo | Versión | Estado |
|---|---|---|---|
| FV | pvlib (seguidor, Perez, infinite_sheds, Faiman, PVWatts + clipping) | fijada en `uv.lock` | pendiente |
| BESS | propio (SoC, RC térmico, degradación semiempírica LFP) | — | pendiente |
| PPC | propio (`vega.ppc`) acoplado a REPCA1 | — | pendiente |
| Red estática | pandapower (flujo de cargas, IEC 60909) | fijada | pendiente |
| Dinámica RMS | ANDES: REGCA1/REECA1 (FV), REGF2 o REGCV1 (BESS GFM), REGCP1 (GFL) | fijada | pendiente |
| Mercado | HiGHS (MILP) | fijada | pendiente |

## Resultados de validación
| Apartado VALIDATION | Prueba | Resultado | Tolerancia | Fecha | Versión |
|---|---|---|---|---|---|
| §1 | Invariantes | — | — | — | — |
| §2.1 | Rendimiento anual vs PVGIS | — | ≤ 3 % | — | — |
| §2.2 | RTE BESS | — | ± 0,5 pp | — | — |
| §2.3 | Flujo de cargas vs cálculo manual | — | ≤ 0,5 % V | — | — |
| §2.4 | RoCoF inicial vs analítico | — | ≤ 1 % | — | — |
| §2.5 | Arbitraje vs enumeración | — | exacto | — | — |

## Parámetros ilustrativos que influyen en resultados publicados
Lista generada por `vega registry check --illustrative` (rellenar en cada publicación).

## Sesgos y riesgos conocidos
- La bifacialidad nominal sobrestima la ganancia real; se usa un factor efectivo (ADR 0001).
- Los parámetros de red (H del sistema, SCR) son ilustrativos y dominan los resultados dinámicos.
- Los modelos genéricos WECC representan comportamiento típico, no el de un fabricante.
