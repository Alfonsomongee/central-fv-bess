# Inventario del producto actual — Vega del Guadiana

> Licencia: CC BY 4.0 · Fecha de inventario: 2026-12-19 · Commit base: `main` (`566c90a`, release `v1.2`, DOI [`10.5281/zenodo.25417452`](https://doi.org/10.5281/zenodo.25417452)) · URL en producción: `https://web-ekwi.vercel.app` · Repositorio: `https://github.com/Alfonsomongee/central-fv-bess`

Planta ficticia en el término municipal de Mérida (Badajoz, `38,92° N, 6,34° O`): `162 MWp` fotovoltaica (`120 MW` AC, relación DC/AC `1,35`, `4.380` seguidores a un eje con backtracking en `20` bloques) + batería LFP `96 MW / 384 MWh` (`4 h` nominales, `345,6 MWh` útiles entre `5 %` y `95 %` de SoC, `64` contenedores en `16` bloques, rendimiento AC-AC `88,0 %`, modo grid-forming) conectada a `220 kV` mediante subestación `30/220 kV` (`150 MVA`) y línea de evacuación de `2,0 km` con `120 MW` de capacidad de acceso compartida.

## 1. Pregunta guía

**¿Qué gana una planta solar por tener una batería?** (ADR 0032, `apps/web/src/i18n/es.json`: `introTitle`).

## 2. Vistas de la web (`ES` y `/en/...`)

| Ruta | Nombre en barra | Qué muestra | Controles y particularidades |
|---|---|---|---|
| `/` | Portada | Pregunta guía, ingresos del día de referencia (`2026-05-26`) con y sin batería sobre la escena 3D al amanecer, y un botón: «Ver el día en 4 pasos». | Sin menú lateral ni tarjetas; aviso «planta ficticia» visible. |
| `/planta` | El día | Recorrido 3D en scroll de 4 pasos (`?paso=1..4`: Mañana `09:00`, Mediodía `14:00`, Noche `22:00`, El día `23:45`) más cierre anual (`?paso=cierre`). | Máximo 4 lecturas llanas (Sol, Batería, Red, Precio), gráfica de dos carriles, presupuesto cerrado `≤ 5` controles persistentes (`PRODUCT.md §3`), comparador contrafactual solo en Mediodía (`?cf=1`), panel «Fuentes de estas cifras», fichas de 52 equipos (`?eq=`) y directorio por teclado. En móvil sin WebGL o bajo rendimiento cae a vídeo del día. |
| `/planta?anexo=red` | Anexo de red | Simulación fasorial RMS (ANDES `2.0.0`, sin EMT) de pérdida brusca de `120 MW` en red equivalente: `grid-forming` (`REGF2`) frente a `grid-following` (`REGCP1 + REECA1`). | Selector «Red fuerte (`SCR 4,5`) / Red débil (`SCR 1,6`)», nadir de frecuencia, aporte de la batería y tensión mínima en POI. Parámetros equivalentes marcados como ilustrativos. |
| `/operacion` (alias `/sala-de-control`) | Hoy | Pantalla ISA-101 de operación diaria con comparativa EMS sombra (Solo FV, Reglas fijas, Predictivo D−1 MPC, Óptimo teórico), resumen del día, 4 tendencias uPlot (5 en días reales con demanda peninsular REData), unifilar IEC 60617 generado desde `plant.yaml` y lista de eventos ISA-18.2. | Selector «Ayer · Hoy · Mañana · El día del recorrido» (`?day=observed\|today\|scheduled\|extreme`); arranca en el día real más reciente disponible de `live-runs`. |
| `/historico` (alias `/un-ano`) | El año | Tres pestañas (`?tab=anual\|degradacion\|diario`): año real completo (`2025-12-01` a `2026-11-30`), degradación LFP a 10 años (NREL BLAST-Lite) y registro diario acumulado de `live-runs`/Supabase con exportación CSV y JSON con atribución. | Incluye sección «Cuánto cobra cada MWh» (precio capturado, ADR 0038) y tabla estática de sensibilidad 4×4 de tamaños de batería + barrido de coste de ciclado (ADR 0039). |
| `/como-esta-hecho` | Cómo está hecho | Metodología, diseño y comparativa frente a `13` proyectos reales del BOE (`BOE-B`), modelos y versiones, tabla de validación (incluido contraste PVGIS y variabilidad interanual `2005–2023`), límites, registro buscable de `259` parámetros, bibliografía de `48` obras en estilo IEEE, ADRs y licencias. | Enlace directo a cada fuente primaria y al repositorio. |

## 3. Cifras protagonistas y su origen

| Cifra | Valor en la web / artefacto | Condiciones declaradas | Origen exacto en el repositorio |
|---|---|---|---|
| Ingreso híbrida día extremo (`2026-05-26`) | `56.653 €` (`56.653,29 €`) | Bruto mercado diario OMIE, previsión perfecta, sin coste de ciclado (`53.411,27 €` neto con `10 €/MWh`), día extremo (#1 de 47 candidatos). | `apps/web/public/runs/2026-05-26.manifest.json` → `kpis.hybrid_revenue_eur` |
| Ingreso solo FV día extremo (contrafactual) | `11.918 €` (`11.918,12 €`) | Misma planta y red, BESS parado sin auxiliares, recorte total con precio `≤ 0 €/MWh`, bruto mercado diario. | `apps/web/public/runs/2026-05-26.manifest.json` → `kpis.pv_only_revenue_eur` |
| Diferencia diaria con batería | `+44.735 €` (`+375,35 %`) | Cota superior de un día extremo; no extrapolable al año. | `apps/web/public/runs/2026-05-26.manifest.json` → `kpis.bess_added_revenue_eur`, `bess_added_revenue_pct` |
| Carga / descarga y recorte evitado (`2026-05-26`) | `96,0 MW` a las `14:00` y `22:00`; `368,4 MWh` cargados y de recorte evitado; `324,2 MWh` descargados | Precio `−0,39 €/MWh` a las `14:00` (mínimo del día) y `167,20 €/MWh` a las `22:00` (máximo); diferencial captado `141,69 €/MWh`. | `apps/web/public/runs/2026-05-26.manifest.json` y `2026-05-26.parquet` |
| Ingresos año real (`2025-12-01` a `2026-11-30`) | `26,08 M€` (`26.084.997 €`) con batería frente a `13,24 M€` (`13.242.905 €`) solo FV (`+12,84 M€`); reglas fijas `21,78 M€` | Nivel de energía, horizonte deslizante 48 h, auxiliares (`4,086 GWh`) y térmica RC, sin flujo de cargas AC; bruto mercado diario. | `apps/web/public/runs/year.json` → `manifest.kpis` |
| Precio capturado anual | Media mercado `90,00 €/MWh`; solo FV exportada `60,84 €/MWh` (`67,6 %`); híbrida neta `104,21 €/MWh` (`115,8 %`) | `35.040` cuartos de hora (`4.298` con precio `≤ 0 €/MWh`, `121` días con precios negativos). | `apps/web/public/runs/capture_prices.json` → `annual` |
| Degradación LFP a 10 años | `SoH = 89,48 %` (`309,23 MWh` útiles; `2.780,2` ciclos equivalentes) | Proyección NREL BLAST-Lite (`Lfp_Gr_250AhPrismatic`) sin reposición DC. | `apps/web/public/runs/year.json` → `degradation_10y[10]` |
| Dinámica RMS (`event-gfm-vs-gfl`, `SCR 4,5`) | Nadir `49,53 Hz` (`+26,7 MW` aporte GFM) frente a `49,42 Hz` (GFL); mejora `+110,7 mHz` | Disparo `120 MW` en red equivalente ilustrativa; RMS fasorial en ANDES `2.0.0`, sin EMT. En red débil (`SCR 1,6`): `V_min` `0,949 pu` (GFM) frente a `0,914 pu` (GFL). | `apps/web/public/runs/event-gfm-vs-gfl.manifest.json`, `event-weak-grid.manifest.json` |

## 4. Motor de simulación y cadencia de recálculo

El motor Python (`engine/vega`) encadena seis bloques a partir de `data/registry/` y `data/topology/plant.yaml`:
1. **FV (`vega.pv`, `pvlib 0.16.1`):** seguidor 1P con backtracking, transposición Perez, bifacial `infinite_sheds`, IAM Martin–Ruiz, temperatura Faiman, PVWatts con recorte por inversor y pérdida de baja irradiancia de Huld (c-Si a 25 °C).
2. **BESS (`vega.bess`):** balance energético con `η_ch`, `η_dis`, auxiliares en reposo y activos, modelo térmico RC de 1 nodo y degradación LFP NREL BLAST-Lite.
3. **Mercado y EMS (`vega.market`, HiGHS vía `scipy.optimize.milp`):** despacho cuarto-horario MILP con coste de ciclado (`10 €/MWh`) y comparativa sombra de estrategias (reglas fijas, MPC D−1 y óptimo teórico).
4. **Controlador de planta y red AC (`vega.ppc`, `vega.grid`, `pandapower 3.5.6`):** límite de acceso `120 MW`, carga exclusiva desde FV, control de tensión Q/V por estatismo, equivalente de Thévenin en `220 kV` y cortocircuito IEC 60909.
5. **Dinámica fasorial RMS (`vega.dynamics`, `andes 2.0.0`, extra opcional `vega[dynamics]`):** contingencia de pérdida de generación (`REGF2` GFM frente a `REGCP1 + REECA1` GFL) y hueco trifásico GFL (Orden TED/749/2020).
6. **Publicación automática (`vega run real-days` + `.github/workflows/daily-run.yml`):** flujo programado cada hora (`cron: "25 * * * *"`) que recalcula `observed` (ayer por satélite), `today` (hoy en curso: satélite + previsión) y `scheduled` (mañana: previsión + OMIE publicado) y los publica en la rama de datos `live-runs` y, opcionalmente, en Supabase.

## 5. Fuentes de datos

- **OMIE:** precios marginales cuarto-horarios del mercado diario, zona España (`marginalpdbc`).
- **Open-Meteo:** reanálisis ERA5/IFS histórico, radiación satelital EUMETSAT (`satellite_radiation_seamless`) y previsión meteorológica.
- **Red Eléctrica (REData):** demanda peninsular real y prevista (consultada por el navegador en días reales, refresco cada 5 min).
- **PVGIS 5.3 (JRC):** TMY y serie interanual `2005–2023` (`PVGIS-SARAH3`) para contraste de rendimiento y variabilidad.
- **BOE:** textos consolidados de normativa eléctrica (RD 1183/2020, Orden TED/749/2020, RD 1064/2026, P.O. 7.4/14.4) y 9 anuncios `BOE-B` con 13 proyectos reales de hibridación.
- **Contraste independiente (ADR 0040):** AEMET OpenData (estación `4410X` Mérida), CAMS Solar Radiation (Copernicus ADS) y ENTSO-E 17.1.G (desbalances España).

## 6. Diferenciación comprobable del proyecto

- **Trazabilidad de cada cifra:** cero literales de dominio en el código web (`check-no-domain-literals.mjs`); cada cifra de los pasos enlaza en dos clics al código fijado a commit (`trace.json`), a los parámetros del registro y a las `48` obras de la bibliografía.
- **Código y datos abiertos:** código bajo Apache-2.0, documentación y datos propios bajo CC BY 4.0, paquete de datos citable con DOI en Zenodo (`10.5281/zenodo.25417452`) y tabla de licencias de terceros (`docs/DATA_LICENSES.md`).
- **Datos reales:** precios cuarto-horarios OMIE, meteorología satelital/ERA5 y demanda de Red Eléctrica en días reales y en un año completo.
- **Física calculada en herramientas abiertas:** `pvlib`, `pandapower`, `HiGHS`, `ANDES` (RMS) y `NREL BLAST-Lite`.
- **Validaciones y transparencia de límites:** `834` pruebas automáticas en verde en CI (`+ 2` `xfail` estrictos publicados abiertamente: PVGIS `+3,57 %` y limitación de corriente GFM en hueco) y clasificación explícita de los `80` parámetros ilustrativos.
