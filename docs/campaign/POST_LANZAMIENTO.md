# Post de lanzamiento — Vega del Guadiana (LinkedIn)

> Licencia: CC BY 4.0 · Fecha: `2026-12-19` · Vídeo adjunto recomendado: `dist/campaign/vega_lanzamiento_4x5.mp4` (`1080×1350`) con portada `dist/campaign/portada_4x5.png` y subtítulos `.srt` opcionales (`vega_lanzamiento_es.srt`).
>
> **Recomendación:** publicar la **versión principal (`1.242` caracteres)** porque recoge el alcance exacto de las cifras (previsión perfecta, ingresos brutos, `25` cuartos `≤ 0 €/MWh`), las `5` fuentes públicas con su frecuencia, los `2` límites abiertos visibles y el aviso de planta ficticia, manteniéndose por debajo del límite de `1.300` caracteres.

## 1. Versión principal recomendada (`1.242` caracteres)

```text
Esta planta solar con batería en Mérida no existe, pero cada cifra que muestra sale de datos públicos, modelos citados y código auditable.

Vega del Guadiana responde a una pregunta: ¿qué gana una solar de 162 MWp al añadir una batería de 96 MW / 384 MWh en 120 MW de acceso? En el día extremo de referencia (26/05/2026, 25 cuartos ≤ 0 €/MWh en OMIE), el ingreso bruto con previsión perfecta pasa de 11.918 € sin batería a 56.653 € con ella.

El 3D es solo el envoltorio. Lo que cuenta está detrás:
- 5 fuentes públicas reales (OMIE 15 min, Open-Meteo 1 h, REData 5 min, PVGIS 5.3 y BOE) y 3 contrastes externos (AEMET, CAMS, ENTSO-E).
- Un flujo automático cada hora (daily-run.yml) que recalcula ayer, hoy y mañana.
- 259 parámetros tipados (56/56 normativos y de mercado verificados con localizador BOE) y 48 referencias IEEE.
- Traza en dos clics al código y la fuente primaria, con 834 pruebas en verde en CI y sus 2 límites abiertos visibles.

Planta ficticia. Código abierto (Apache-2.0 / CC BY 4.0). La construí en 13 días dirigiendo agentes de IA (Antigravity y Claude Code) bajo tests y auditoría.

https://web-ekwi.vercel.app
https://github.com/Alfonsomongee/central-fv-bess

#EnergiaSolar #BESS #IngenieriaElectrica #CodigoAbierto
```

## 2. Versión corta (`634` caracteres)

```text
Esta planta FV + BESS en Mérida es ficticia, pero sus datos, su mercado y su física no lo son.

Vega del Guadiana responde con cifras verificables a qué aporta una batería (96 MW / 384 MWh) a una solar de 162 MWp cuando el precio diario cae bajo cero: en un día extremo con previsión perfecta, 56.653 € brutos frente a 11.918 € sin batería.

Detrás: 5 fuentes públicas, recálculo horario, 259 parámetros con fuente BOE, traza al código en dos clics y 834 pruebas en verde. Código abierto, hecho dirigiendo agentes de IA.

https://web-ekwi.vercel.app
https://github.com/Alfonsomongee/central-fv-bess

#EnergiaSolar #BESS #CodigoAbierto
```

## 3. Texto alternativo de accesibilidad del vídeo

```text
Vídeo técnico de Vega del Guadiana, gemelo digital abierto de una planta ficticia fotovoltaica con batería (162 MWp FV y 96 MW / 384 MWh BESS en 120 MW de acceso a 220 kV en Mérida). Empieza con un plano aéreo 3D al amanecer con el aviso «Planta ficticia. Datos, mercado y física reales.» Después muestra una gráfica de dos carriles del 26 de mayo de 2026 junto a la escena 3D: a las 14:00 el precio OMIE baja a −0,39 €/MWh y la batería carga 96 MW; a las 22:00 sube a 167,20 €/MWh y descarga 96 MW. A continuación compara los ingresos brutos del día extremo con previsión perfecta: 56.653 € con batería frente a 11.918 € sin batería (contrafactual), indicando la referencia anual de 365 días (26,08 M€ frente a 13,24 M€). La segunda mitad del vídeo muestra el respaldo real: las 5 fuentes públicas (OMIE 15 min, Open-Meteo 1 h, Red Eléctrica REData 5 min, PVGIS 5.3 y BOE) con líneas literales de sus CSV vinculadas a la curva; el flujo horario automático daily-run.yml (25 ejecuciones, 88 % en verde) publicando ayer, hoy y mañana en live-runs; las librerías abiertas (pvlib, pandapower, HiGHS MILP, ANDES en dinámica fasorial RMS sin EMT y NREL BLAST-Lite) con 48 referencias IEEE y curva real 49,53 Hz frente a 49,42 Hz; el registro de 259 parámetros (56/56 normativos y de mercado verificados) con la ficha oficial BOE-A-2020-8965 (Q/Pmax = ±0,3); una traza continua en dos clics de 56.653 € a trace.json (commit d93323f), launch_day.py línea 415 y OMIE marginalpdbc; y el panel de validación con 834 pruebas en verde en CI, contrastes externos AEMET (r = 0,991), CAMS (r = 0,975) y PVGIS POA (+0,48 %), junto a dos límites abiertos marcados como xfail (PVGIS +3,57 % y hueco grid-forming sin limitador en REGF2). Cierra sobre el amanecer 3D con «Cada cifra lleva a su fuente», aviso de planta ficticia, web-ekwi.vercel.app, Apache-2.0 / CC BY 4.0 y DOI 10.5281/zenodo.25417452.
```
