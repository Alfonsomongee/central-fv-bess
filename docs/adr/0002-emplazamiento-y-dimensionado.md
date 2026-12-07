# ADR 0002 — Emplazamiento en la Vega del Guadiana y dimensionado final del BESS

- Estado: aceptada
- Fecha: 2026-12-07
- Sustituye: en ADR 0001, la fila "BESS potencia / energía", "Disposición BESS" y la variante "Zelestra"

## Contexto
El autor pide (1) situar la planta donde existe una hibridación FV + BESS real y (2) el dimensionado
más cercano a la realidad del sector. La ADR 0001 dejó un BESS base de 60 MW / 240 MWh y una
variante de ~95 MW / 380 MWh.

## Hibridaciones reales en Extremadura consultadas (2026-12-07)

| Proyecto | Municipio | FV | BESS | Ratio MW BESS / MW FV | Estado | Fuente |
|---|---|---|---|---|---|---|
| ALM HIB San Serván 2020 | Mérida (Badajoz) | 43,2 MWn existente | 40 MW / 160 MWh (37 contenedores) | 0,93 | Información pública AAP/AAC | BOE-B-2026-34144 |
| La Fernandina | Mérida (Badajoz) | 49,99 MW existente | 24,04 MW | 0,48 | En tramitación | BOE-B-2025-27847 |
| Serván 6 y Serván 7 | provincia de Badajoz | 42,30 MW cada una | 18,8 MW cada una | 0,44 | En tramitación | BOE-A-2025-17250 |
| BESS Gaetana | La Roca de la Sierra (Badajoz) | 166,40 MW existente | 120 MW | 0,72 | Información pública AAP/AAC | BOE-B-2026-23608 |
| Valdesolar | Valdecaballeros (Badajoz) | 221,43 MW existente | 200 MW | 0,90 | AAP/AAC | BOE-B-2026-8272 |
| Ardila (Endesa) | Fregenal de la Sierra (Badajoz) | 44 MWp existente | 36,10 MW / 72,20 MWh, GFM | 0,82 | En construcción, operación 2027 | endesa.com |
| Zelestra–EDP | Trujillo (Cáceres) | 170 MWdc nueva | 400 MWh | — | En construcción | zelestra.energy |
| Arañuelo III (Iberdrola) | Romangordo (Cáceres) | 40 MW | 3 MW / 9 MWh | 0,08 | En operación desde 2021 | iberdrola.com |

Lectura: los proyectos de 2025–2026 en Extremadura ponen entre 0,44 y 0,93 MW de BESS por MW de
FV, con 4 h cuando se publica la energía (San Serván: 160 MWh / 40 MW). El caso de mayor escala
parecida a esta planta (Gaetana, 166 MW FV) pone 120 MW de BESS. La única hibridación grande ya
operativa en la región es pequeña (Arañuelo III); las grandes están en tramitación o construcción.

## Decisión

### Emplazamiento
- **Término municipal de Mérida (Badajoz), en la Vega del Guadiana**, junto a la zona donde se
  tramitan varias hibridaciones reales (San Serván 2020, La Fernandina). El nombre de la planta
  queda geográficamente correcto.
- Coordenadas de referencia para meteorología: **38,92° N, 6,34° O** (nivel de municipio).
  **No se usa la parcela de ninguna planta real**: la planta es ficticia y ponerla sobre una
  instalación existente invitaría a confundirla con ella.
- Red: conexión en 220 kV a una subestación de transporte ficticia de la zona; no se identifica con
  ninguna subestación real de REE.

### Dimensionado del BESS
| Parámetro | Valor | Motivo |
|---|---|---|
| Potencia / energía | **96 MW / 384 MWh (4 h)** | 0,80 MW por MW de FV AC (120 MW), dentro del rango 0,44–0,93 de Extremadura; 2,37 MWh por MWp, prácticamente igual que Zelestra (2,35) en Trujillo (400 MWh / 170 MWp) |
| Contenedores | **64 AC-block de 20 ft, 1,5 MW / 6,0 MWh** | Clase de producto 2025–2026 (ADR 0001) |
| Bloques | **16 bloques × 4 contenedores**, skid MT 0,69/30 kV ~6,6 MVA por bloque | 6 MW / 24 MWh por bloque, como en ADR 0001 |
| Carga | Desde la FV en prioridad; desde red solo si el escenario lo declara | Hibridación con acceso compartido de 120 MW |

El resto de la ADR 0001 (FV 162 MWp / 120 MW, 1P, inversores string, sin DC/DC, GFM, PPC híbrido,
subestación 30/220 kV 150 MVA) se mantiene.

## Consecuencias
- Comprobar en la simulación anual (ROADMAP, actualización 2) que la FV recarga 384 MWh a diario en invierno con la meteorología de Mérida
  (test en VALIDATION §2.2); si no, documentar los días en que no ocurre.
- Con 96 MW de BESS y 120 MW de FV detrás de 120 MW de acceso, el PPC limita más a menudo: buen
  material para el lanzamiento (capítulos 3–4).

## Fuentes
- https://www.boe.es/boe/dias/2026/10/20/pdfs/BOE-B-2026-34144.pdf
- https://boe.es/boe/dias/2025/07/30/pdfs/BOE-B-2025-27847.pdf
- https://www.boe.es/boe/dias/2025/08/27/pdfs/BOE-A-2025-17250.pdf
- https://boe.es/boe/dias/2026/07/09/pdfs/BOE-B-2026-23608.pdf
- https://boe.es/boe/dias/2026/03/17/pdfs/BOE-B-2026-8272.pdf
- https://www.endesa.com/es/prensa/sala-de-prensa/noticias/transicion-energetica/renovables/construccion-proyectos-baterias-litio-plantas-solares
- https://zelestra.energy/en/news/edp
- https://iberdrola.com/press-room/news/detail/aranuelo-iii-first-photovoltaic-plant-spain-storage-battery
