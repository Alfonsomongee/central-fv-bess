# Locución para ElevenLabs — Vega del Guadiana v2 (ES)

> Licencia: CC BY 4.0 · Fecha: `2026-12-20` · Idioma de locución: **español único** (la versión inglesa se resuelve con subtítulos EN; §7 incluye un borrador EN opcional).
>
> **Resumen de duración (calibrado sobre el ritmo real del primer `vo_es.mp3`, `~5,1` sílabas/s):** `171` palabras · `295` sílabas habladas · `6` pausas SSML (`2,8 s`) · **`~60,4 s` de audio / `~62,0 s` de vídeo final** (`0,4 s` entrada + `1,3 s` reposo final; objetivo `60–65 s`, máximo `67 s`).
> **Respaldo (`B4–B7`):** **`31,7 s / 62,0 s = 51,1 %`** (`≥ 50 %`). **Aviso de planta ficticia (`B1 + B8`):** **`10,2 s`** (`≥ 3 s`).

## 1. Texto exacto para pegar en ElevenLabs (ES)

Copia el bloque íntegro tal cual (una frase por línea, cifras escritas como se pronuncian, siglas resueltas y `6` pausas SSML compatibles con **Eleven Multilingual v2**):

```text
Vega del Guadiana, simulador híbrido auditable.
Planta ficticia; datos y cálculos reales.
<break time="0.5s" />
Al mediodía, a precio negativo, sin batería se recortan ciento veinte megavatios; con ella, guarda noventa y seis.
<break time="0.4s" />
De noche, a ciento sesenta y siete con veinte, los entrega a la red.
<break time="0.5s" />
En un año real, con previsión perfecta, suma doce con ochenta y cuatro millones brutos.
El precio capturado pasa de sesenta con ochenta y cuatro a ciento cuatro con veintiuno.
<break time="0.5s" />
En sala de control, unifilar y curvas responden a cada evento.
Suma la demanda de Red Eléctrica y compara reglas, predictivo y óptimo.
Cada equipo abre su ficha sobre la escena.
El anexo fasorial, erre eme ese, compara formador y seguidor en red fuerte y débil.
Cada cifra lleva a su código y fuente.
Doscientos cincuenta y nueve parámetros enlazan al Boletín Oficial del Estado y al contraste de pe uve gis.
<break time="0.4s" />
Un flujo horario actualiza los datos.
Ochocientas treinta y cuatro pruebas validan cada cambio, con dos límites abiertos.
<break time="0.5s" />
Vega del Guadiana: planta ficticia, código abierto.
```

## 2. Sintaxis de pausas y modelo verificados en ElevenLabs

- **Documentación oficial consultada (HTTP 200 el `2026-12-19`):**
  - `https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices`
  - `https://elevenlabs.io/docs/overview/capabilities/text-to-speech`
- **Compatibilidad:** las etiquetas SSML `<break time="x.xs" />` funcionan en **Eleven Multilingual v2** (y Flash v2 / v2.5); **Eleven v3 y Eleven v4 no soportan `<break>` SSML**. Limitarlas a **6 pausas breves** (`0,4–0,5 s`) entre cambios de bloque evita aceleraciones o artefactos.

## 3. Dirección de voz y ajustes recomendados

- **Modelo:** **Eleven Multilingual v2** (imprescindible para `<break time="x.xs" />`).
- **Tipo de voz:** castellano de España, timbre medio-grave, sereno, informativo y técnico, ritmo pausado, dicción limpia y neutra, sin inflexión publicitaria.
- **Ajustes:**
  - **Estabilidad (*Stability*):** `65 %`
  - **Similitud (*Similarity*):** `75 %`
  - **Exageración de estilo (*Style Exaggeration*):** `0 %`
  - **Speaker Boost:** activado
  - **Velocidad (*Speed*):** `1,0` (bajar a `0,95` si la voz elegida acelera)

## 4. Guía de pronunciación y cifras resueltas

| Término en pantalla | Forma escrita en TTS | Notas |
|---|---|---|
| `120 MW` / `96 MW` | `ciento veinte megavatios` / `noventa y seis` | Sin abreviaturas. |
| `167,20 €/MWh` | `ciento sesenta y siete con veinte` | Coma decimal española leída «con». |
| `+12,84 M€` | `doce con ochenta y cuatro millones brutos` | Condiciones de previsión perfecta indicadas en voz y pantalla. |
| `60,84` → `104,21 €/MWh` | `sesenta con ochenta y cuatro a ciento cuatro con veintiuno` | Precio capturado anual solo FV frente a híbrida neta. |
| `RMS` | `erre eme ese` | Acompañado de «anexo fasorial»; la pantalla añade «sin EMT». |
| `BOE` | `Boletín Oficial del Estado` | Denominación completa. |
| `PVGIS` | `pe uve gis` | Deletreo español estándar. |
| `259`, `834` | `doscientos cincuenta y nueve`, `ochocientas treinta y cuatro` | Concordados en género y número. |

## 5. Tiempos estimados por bloque (B1–B8)

| Bloque | Vista real / contenido | Palabras | Sílabas | Pausa SSML | Ventana estimada | Duración |
|---|---|---:|---:|---:|---|---:|
| **B1** · Portada | `/` (flujos 220 kV + aviso) | 12 | 25 | `0,5 s` | `00:00.0–00:05.9` | `5,9 s` *(incl. `0,4 s` entrada)* |
| **B2** · Cambio físico | `/planta?paso=2 → 3` (`14:00` → `22:00`) | 32 | 51 | `0,4 + 0,5 s` | `00:05.9–00:16.6` | `10,7 s` *(`6,5 s` día + `4,2 s` noche)* |
| **B3** · Impacto económico | `/historico` (día extremo, `365` d y precio capturado) | 30 | 48 | `0,5 s` | `00:16.6–00:26.0` | `9,4 s` |
| **B4** · **[Respaldo 1]** Sala de control | `/operacion` (unifilar ISA-101, `19:30`, REData, EMS) | 23 | 39 | `0,0 s` | `00:26.0–00:33.8` | `7,8 s` |
| **B5** · **[Respaldo 2]** Equipo y RMS | `/planta?eq=TR-30-220` → `?anexo=red` (`SCR 4,5 → 1,6`) | 23 | 40 | `0,0 s` | `00:33.8–00:41.8` | `8,0 s` |
| **B6** · **[Respaldo 3]** Trazabilidad | `Fuentes de estas cifras` → `/como-esta-hecho` (`BOE` + `PVGIS`) | 26 | 41 | `0,4 s` | `00:41.8–00:50.2` | `8,4 s` |
| **B7** · **[Respaldo 4]** Automatización y CI | Única lámina gráfica (`daily-run.yml`, `834` pruebas, `2` `xfail`) | 18 | 36 | `0,5 s` | `00:50.2–00:57.7` | `7,5 s` |
| **B8** · Cierre | Cierre sobrio (`Simulador híbrido auditable`, URL, DOI) | 7 | 15 | `0,0 s` | `00:57.7–01:02.0` | `4,3 s` *(incl. `1,3 s` reposo)* |
| **Total** | **8 bloques (`B4–B7` = `31,7 s`, `51,1 %` respaldo)** | **171** | **295** | **`2,8 s`** | **`00:00.0–01:02.0`** | **`~62,0 s`** |

## 6. Entrega del audio

- **Ruta:** `media/campaign/vo_es.wav` (preferido: PCM `48 kHz`), `media/campaign/vo_es.mp3` (`≥ 192 kbps`) o el audio de un MP4 en `media/campaign/vo_es.mp4`.
- Una vez revisado este texto y depositado el audio, se alineará al milisegundo y se montará el vídeo v2 con capturas reales en movimiento.

## 7. Borrador opcional en inglés (v2)

Mismos ajustes en **Eleven Multilingual v2** (`65 % / 75 % / 0 %`, Speaker Boost, velocidad `1,0`; ruta `media/campaign/vo_en.*`):

```text
Vega del Guadiana, an auditable hybrid simulator.
Fictional plant; real data and calculations.
<break time="0.5s" />
At midday, with negative prices, without storage one hundred twenty megawatts are curtailed; with it, ninety-six are stored.
<break time="0.4s" />
At night, at one hundred sixty-seven point two zero, they are delivered to the grid.
<break time="0.5s" />
Over a real year, with perfect foresight, gross revenue adds twelve point eight four million euros.
The captured price rises from sixty point eight four to one hundred four point two one.
<break time="0.5s" />
In the control room, single-line diagram and curves respond to every event.
It adds Red Eléctrica demand and compares fixed rules, predictive control, and optimum dispatch.
Each asset opens its datasheet over the scene.
The phasor annex, R-M-S, compares grid-forming and grid-following in strong and weak grids.
Every figure leads to its code and source.
Two hundred fifty-nine parameters link to Spain's Official State Gazette and the P-V-G-I-S check.
<break time="0.4s" />
An hourly workflow refreshes the data.
Eight hundred thirty-four tests validate every change, with two open limits.
<break time="0.5s" />
Vega del Guadiana: fictional plant, open source.
```
