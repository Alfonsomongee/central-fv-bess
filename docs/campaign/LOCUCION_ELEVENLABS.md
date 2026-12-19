# Locución para ElevenLabs — Vega del Guadiana (ES)

> Licencia: CC BY 4.0 · Idioma de locución: **español único** (la versión inglesa se resuelve con subtítulos EN) · Ritmo de cálculo: **`2,3` palabras/segundo** (`160` palabras ≈ `69,6 s`; `309` sílabas a `5,1` sílabas/s ≈ `60,6 s`) + `3,4 s` de pausas + `1,5 s` de margen visual = **`65–74 s`** (objetivo `72 s`, dentro de `60–75 s`).

## 1. Texto exacto para pegar en ElevenLabs

Copia el bloque íntegro tal cual (una frase por línea, cifras escritas como se pronuncian, siglas resueltas y pausas SSML verificadas):

```text
Esta planta en Mérida no existe.
Sus datos, su mercado y su física, sí.
<break time="0.6s" />
Al mediodía sobra sol y el precio baja de cero.
La batería guarda noventa y seis megavatios.
De noche, los entrega a la red.
<break time="0.5s" />
En ese día extremo, con previsión perfecta, ingresa cincuenta y seis mil seiscientos cincuenta y tres euros brutos.
Sin batería, once mil novecientos dieciocho.
<break time="0.7s" />
Detrás entran cinco fuentes públicas: Omie, Open Meteo, Red Eléctrica, pe uve gis y el Boletín Oficial del Estado.
<break time="0.5s" />
Un flujo programado cada hora recalcula ayer, hoy y mañana.
La física usa librerías abiertas con cuarenta y ocho referencias y dinámica fasorial, erre eme ese.
Doscientos cincuenta y nueve parámetros clasificados; cada norma enlaza a su artículo oficial.
Dos clics llevan de cualquier cifra al código y a su fuente primaria.
<break time="0.4s" />
Ochocientas treinta y cuatro pruebas validan cada cambio, con contrastes reales y límites visibles.
<break time="0.7s" />
Cada cifra lleva a su fuente.
Vega del Guadiana: planta ficticia, código abierto.
```

## 2. Sintaxis de pausas y modelo verificados en ElevenLabs

- **Documentación oficial consultada (HTTP 200 el `2026-12-19`):**
  - `https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices`
  - `https://elevenlabs.io/docs/overview/capabilities/text-to-speech`
- **Regla crítica de compatibilidad:** según la documentación de ElevenLabs, las etiquetas SSML `<break time="x.xs" />` (pausas precisas de hasta `3 s`) son compatibles con **Eleven Multilingual v2** (y Flash v2 / v2.5), mientras que **Eleven v3 y Eleven v4 no soportan `<break>` SSML**. Además, ElevenLabs advierte de que usar demasiadas etiquetas `<break>` en una misma generación puede causar aceleración o artefactos; por eso se han limitado a **6 pausas limpias** (`0,4 s` a `0,7 s`) únicamente entre cambios de bloque.

## 3. Dirección de voz y ajustes recomendados

- **Modelo:** **Eleven Multilingual v2** (imprescindible para que interprete `<break time="x.xs" />`).
- **Tipo de voz en la biblioteca (sin nombrar una voz concreta ni imitar a nadie):** voz masculina o femenina de castellano de España, timbre medio-grave, sereno, técnico y documental, ritmo pausado, dicción limpia y neutra, sin inflexión comercial ni teatralidad de anuncio.
- **Ajustes recomendados (basados en la documentación de ElevenLabs para locución constante y neutra):**
  - **Estabilidad (*Stability*):** `65 %` (rango recomendado `55–70 %`; evita subidas emocionales aleatorias sin sonar robótica).
  - **Similitud (*Similarity*):** `75 %` (valor de referencia de ElevenLabs; mantiene el timbre fiel sin artefactos digitales).
  - **Exageración de estilo (*Style Exaggeration*):** `0 %` (recomendación expresa de ElevenLabs para máxima estabilidad y tono sobrio).
  - **Speaker Boost:** activado.
  - **Velocidad (*Speed*):** `1,0` (si la voz elegida resultara rápida en la prueba, bajar a `0,95`).

## 4. Guía de pronunciación y siglas resueltas

| Término escrito en pantalla | Forma escrita en el texto TTS | Pronunciación esperada |
|---|---|---|
| `96 MW` | `noventa y seis megavatios` | Lectura completa en español, sin abreviatura. |
| `56.653 €` | `cincuenta y seis mil seiscientos cincuenta y tres euros` | Lectura exacta de la cifra mostrada en portada y paso 4. |
| `11.918 €` | `once mil novecientos dieciocho` | Lectura exacta de la cifra contrafactual solo FV. |
| `OMIE` | `Omie` | Pronunciado como palabra llana/esdrújula habitual en el sector español (*«Ómie»*), evitando el deletreo *o-eme-i-e*. |
| `Open-Meteo` | `Open Meteo` | Sin guion para evitar corte brusco. |
| `PVGIS` | `pe uve gis` | Deletreo español estándar de *PV* + *gis*, evitando que TTS intente leer la consonante seguida. |
| `BOE` | `Boletín Oficial del Estado` | Nombre completo. |
| `RMS` | `dinámica fasorial, erre eme ese` | Coma breve previa para claridad fonética; la pantalla añade `(sin EMT)`. |
| `259`, `48`, `834` | `doscientos cincuenta y nueve`, `cuarenta y ocho`, `ochocientas treinta y cuatro` | Números cardinales concordados en género y número. |

## 5. Desglose de tiempos objetivo por bloque

| Bloque | Palabras | Duración a `2,3` pal/s | Sílabas | Duración a `5,1` síl/s | Pausa `<break>` | Ventana objetivo en el vídeo |
|---|---:|---:|---:|---:|---:|---|
| 1 · Gancho | 14 | `6,1 s` | 24 | `4,7 s` | `0,6 s` | `00:00.4–00:07.1` (`6,7 s`, + `0,4 s` entrada) |
| 2 · Problema y mecanismo | 24 | `10,4 s` | 39 | `7,6 s` | `0,5 s` | `00:07.1–00:18.0` (`10,9 s`) |
| 3 · Resultado | 24 | `10,4 s` | 47 | `9,2 s` | `0,7 s` | `00:18.0–00:29.2` (`11,2 s`) |
| 4.1 · Fuentes | 19 | `8,3 s` | 37 | `7,3 s` | `0,5 s` | `00:29.2–00:37.9` (`8,7 s`) |
| 4.2 · Reloj automático | 10 | `4,3 s` | 21 | `4,1 s` | `0,0 s` | `00:37.9–00:42.3` (`4,4 s`) |
| 4.3 · Modelos abiertos | 16 | `7,0 s` | 35 | `6,9 s` | `0,0 s` | `00:42.3–00:49.2` (`6,9 s`) |
| 4.4 · Registro y BOE | 13 | `5,7 s` | 30 | `5,9 s` | `0,0 s` | `00:49.2–00:54.9` (`5,7 s`) |
| 4.5 · Traza en dos clics | 13 | `5,7 s` | 20 | `3,9 s` | `0,4 s` | `00:54.9–01:01.0` (`6,1 s`) |
| 4.6 · Validación y pruebas | 14 | `6,1 s` | 29 | `5,7 s` | `0,7 s` | `01:01.0–01:07.8` (`6,8 s`) |
| 5 · Cierre | 13 | `5,7 s` | 27 | `5,3 s` | `0,0 s` | `01:07.8–01:14.5` (`6,7 s`, incl. `1,1 s` reposo final) |
| **Total** | **160** | **`69,6 s`** | **309** | **`60,6 s`** | **`3,4 s`** | **`65,5–74,5 s`** (Bloque 4 respaldo: **`51,8–54,6 %`**) |

## 6. Entrega del archivo de audio por el autor

- **Ruta exacta:** `media/campaign/vo_es.wav` (preferido: WAV PCM `48 kHz`), o bien `media/campaign/vo_es.mp3` (`≥ 192 kbps`), o bien `media/campaign/vo_es.mp4` (del que se extraerá la pista de audio sin recodificar pérdidas).
- Al recibir el archivo en `media/campaign/vo_es.*`, la Fase 5 extraerá marcas temporales por palabra y sincronizará cada plano, cifra y subtítulo al milisegundo.

## 7. Versión en inglés (solicitada por el autor)

Copia el bloque íntegro en ElevenLabs (mismo modelo **Eleven Multilingual v2**, `161` palabras habladas ≈ `65,7 s` a `2,45` pal/s + `3,4 s` de pausas + `1,5 s` de margen = **`70,6 s`**, respaldo `≥ 51 %`):

```text
This plant in Mérida does not exist.
Its data, its market, and its physics do.
<break time="0.6s" />
At midday, solar peaks and the price drops below zero.
The battery stores ninety-six megawatts.
At night, it delivers to the grid.
<break time="0.5s" />
On that extreme day, with perfect foresight, gross revenue reaches fifty-six thousand six hundred fifty-three euros.
Without a battery, eleven thousand nine hundred eighteen.
<break time="0.7s" />
Five public sources feed the model: Omie, Open Meteo, Red Eléctrica, P-V-G-I-S, and Spain's Official State Gazette.
<break time="0.5s" />
A workflow scheduled every hour recalculates yesterday, today, and tomorrow.
The physics runs on open libraries, forty-eight references, and R-M-S phasor dynamics.
Two hundred fifty-nine classified parameters link every regulation to its official article.
Two clicks trace any figure to its exact code and primary source.
<break time="0.4s" />
Eight hundred thirty-four automated tests verify every change, with real benchmarks and visible limits.
<break time="0.7s" />
Every figure leads to its source.
Vega del Guadiana: fictional plant, open source.
```

- **Pronunciación EN:** `Mérida` (*MEH-ree-dah*), `Omie` (*OH-mye* / *OH-mee-eh*, evitando deletreo), `Red Eléctrica` (*red eh-LEK-tree-kah*), `P-V-G-I-S` (deletreado letra a letra), `R-M-S` (deletreado letra a letra), `Vega del Guadiana` (*VEH-gah del gwah-DYAH-nah*).
- **Voz y ajustes:** inglés neutro (británico o internacional sobrio), timbre medio-grave, sereno y técnico, ritmo pausado, dicción limpia y sin entonación comercial. Modelo **Eleven Multilingual v2**, Estabilidad `65 %`, Similitud `75 %`, Exageración de estilo `0 %`, Speaker Boost activado, velocidad `1,0`.
- **Ruta exacta:** `media/campaign/vo_en.wav` (preferido: WAV PCM `48 kHz`), `media/campaign/vo_en.mp3` (`≥ 192 kbps`) o `media/campaign/vo_en.mp4`.
