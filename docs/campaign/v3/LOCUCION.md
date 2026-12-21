# Locución v3 para ElevenLabs

> Licencia: CC BY 4.0 · Fecha: 2026-12-21 · Plan: [`PLAN.md`](PLAN.md)

## Ajustes recomendados

- Modelo: Eleven Multilingual v2 (español). Sin etiquetas SSML: las pausas salen de los puntos y
  de los saltos de párrafo.
- Voz neutra, registro medio-grave, lectura informativa. Estabilidad 60 %, similitud 75 %,
  estilo 0 %, refuerzo del hablante activado, velocidad 1,0.
- Exportar en WAV 48 kHz si el plan lo permite; si no, MP3 de 192 kbps o MP4. Un solo archivo con
  el texto completo, sin cortar por párrafos.
- Duración estimada: 2 min 20 s – 2 min 45 s (437 palabras).

## Dónde dejar el archivo

`media/campaign/v3/vo_es.wav` (o `vo_es.mp3`, o `vo_es.mp4`: del MP4 se extrae solo el audio).

## Texto (copiar tal cual)

```text
Vega del Guadiana es un simulador híbrido auditable de una planta solar con batería, en el término de Mérida. La planta es ficticia. Los datos y los cálculos son reales.

Tiene ciento sesenta y dos megavatios pico de fotovoltaica, una batería de noventa y seis megavatios y trescientos ochenta y cuatro megavatios hora, y un acceso a la red de ciento veinte megavatios en doscientos veinte kilovoltios.

El veintiséis de mayo de dos mil veintiséis, a las dos de la tarde, el mercado diario paga menos treinta y nueve céntimos por megavatio hora. Sin batería, la planta tiene que recortar ciento veinte megavatios. Con batería, guarda noventa y seis.

A las diez de la noche, el precio sube a ciento sesenta y siete euros con veinte, y la batería entrega a la red la energía que guardó.

Ese día, la planta ingresa cincuenta y seis mil seiscientos cincuenta y tres euros con batería, y once mil novecientos dieciocho sin ella. Son ingresos brutos de un día extremo, calculados con previsión perfecta.

Con el mismo cálculo, repetido día a día durante un año real, la batería añade doce coma ocho millones de euros brutos. Cada megavatio hora vendido se cobra, de media, a ciento cuatro euros con veintiuno, frente a sesenta euros con ochenta y cuatro sin batería.

Cada día, un proceso automático recalcula ayer, hoy y mañana con la irradiancia observada por satélite, la previsión meteorológica y los precios publicados. La sala de control compara reglas fijas, control predictivo y el óptimo a posteriori, junto a la demanda peninsular que publica Red Eléctrica.

Cada equipo de la escena abre su ficha, con sus parámetros y su fuente.

El registro reúne doscientos cincuenta y nueve parámetros, cada uno con su tipo, su fuente y su estado de verificación. Las normas españolas se comprueban en el Boletín Oficial del Estado, y los ochenta valores ilustrativos se declaran como tales.

Los modelos se contrastan con referencias externas. Frente al sistema de información fotovoltaica de la Comisión Europea, la producción anual queda un tres coma cincuenta y siete por ciento por encima. Supera la tolerancia del tres por ciento, y se publica como límite abierto.

Un anexo simula la pérdida repentina de ciento veinte megavatios de generación en la red. Si la batería forma la red, la frecuencia baja hasta cuarenta y nueve coma cincuenta y tres hercios. Si solo la sigue, hasta cuarenta y nueve coma cuarenta y dos. Es una simulación fasorial, con un equivalente de red ilustrativo.

El código, los datos y el método están publicados con licencia abierta.

Vega del Guadiana. Planta ficticia. Datos y cálculos reales.
```

## Correspondencia con las cifras

| Frase | Cifra | Origen |
|---|---|---|
| ciento sesenta y dos megavatios pico… doscientos veinte kilovoltios | 162 MWp · 96 MW · 384 MWh · 120 MW · 220 kV | `data/registry/` (C01–C04) |
| menos treinta y nueve céntimos | −0,39 €/MWh a las 14:00 | `omie_2026-05-26.csv` (C05) |
| recortar ciento veinte / guarda noventa y seis | 120 MW sin batería; 96 MW con batería | `2026-05-26.parquet`, 14:00 |
| ciento sesenta y siete euros con veinte | 167,20 €/MWh a las 22:00 | C06 |
| cincuenta y seis mil… / once mil… | 56.653 € / 11.918 € | `2026-05-26.manifest.json` (C09, C10) |
| doce coma ocho millones | 12.842.092 € | `year.json`, `bess_added_revenue_eur` |
| ciento cuatro con veintiuno / sesenta con ochenta y cuatro | 104,21 / 60,84 €/MWh | `capture_prices.json` (C14) |
| doscientos cincuenta y nueve… ochenta | 259 parámetros, 80 ilustrativos | `registry.json` (C20) |
| tres coma cincuenta y siete… tres por ciento | +3,57 % frente a PVGIS 5.3, tolerancia 3 % | `validation/pvgis.json` |
| cuarenta y nueve coma cincuenta y tres / coma cuarenta y dos | 49,53 / 49,42 Hz (SCR 4,5) | `event-gfm-vs-gfl.manifest.json` (C16) |

## Nota tras la grabación (2026-12-21)

El audio de `media/campaign/v3/vo_es.mp3` se grabó con este texto. La revisión independiente
señaló tres simplificaciones, que el vídeo matiza con un rótulo en pantalla en lugar de regrabar:

- «Las normas españolas se comprueban en el Boletín Oficial del Estado»: 21 de los 34 valores
  normativos vienen de la propuesta de Red Eléctrica para grid-forming, aún no vinculante.
  Rótulo: «21 de 34 normativos: propuesta de REE, no vinculante».
- «la producción anual queda un tres coma cincuenta y siete por ciento por encima»: es el
  rendimiento de un seguidor aislado con el año tipo de PVGIS. Rótulo: «Seguidor aislado · año
  tipo de PVGIS».
- «Es una simulación fasorial»: rótulo «Simulación RMS, no EMT».

Los posts y el PDF ya usan la redacción precisa.
