# ADR 0017 — Nubes reales en la escena y plano de apertura

- **Estado:** aceptada (2026-12-12; fase 3 de la propuesta al autor, que pidió seguir sin
  preguntar por el camino)
- **Amplía:** ADR 0012 (escena fotorrealista) y ADR 0015 (la planta, ahora).
- **Cambia el esquema del run:** una columna nueva, `ghi_clear_w_per_m2`. No cambia el modelo
  físico, el registro ni el convenio de signos.

## Contexto
Desde la ADR 0015, la portada enseña la planta a la hora real de Mérida. Pero la escena siempre
dibujaba un cielo despejado, aunque el run del día fuera nublado y la FV diera un tercio de lo
normal. El visitante veía sol y leía «12 MW». La irradiancia real ya está en el run; lo que falta
es con qué compararla.

La fase 3 de la propuesta también pedía un vuelo de cámara en la intro y que `og:url` y
`og:image` dejaran de apuntar a la v0. El 2026-12-12, `central-fv-bess.vercel.app` seguía
sirviendo la v0 y su `/og.png` daba 404, así que los enlaces compartidos salían sin imagen.

## Decisión
1. **GHI de cielo despejado en el run.** `vega.pv.model` calcula la GHI de Ineichen con pvlib,
   con la climatología de turbidez de Linke por defecto, en los mismos puntos medios de cada cuarto
   de hora. El run la publica como `ghi_clear_w_per_m2`.
   - No entra en ningún cálculo del modelo.
   - La web la trata como columna opcional: un run publicado antes de existir sigue cargando, solo
     que sin nubes.
2. **Nubosidad de la escena** (`apps/web/src/scene/clouds.ts`). El índice de cielo despejado
   `kc = GHI / GHI_despejado` se convierte en una cobertura de 0 a 1:
   - `kc ≥ 0,92` → 0; `kc ≤ 0,30` → 1; entre medias, la curva `smoothstep`.
   - Si la GHI despejada baja de 80 W/m² (sol bajo), se usa la media del día.
   - Con la cobertura:
     - el cielo se agrisa y muestra un campo de nubes;
     - el halo y el disco solar se atenúan;
     - la luz directa se reduce hasta un 80 % y la del cielo sube (elección de render en
       `apps/web/src/scene/clouds.ts`, no transmitancia física: las cifras energéticas salen siempre
       del run);
     - el terreno recibe sombras de nubes que se desplazan con la hora del run, de forma
       determinista.
   - Es una **representación** de la nubosidad media del cuarto de hora: ni la forma ni la
     posición de las nubes son reales, y así se explica en `/como-esta-hecho`.
3. **Plano de apertura en la intro.** En la primera carga, la cámara sale de un punto 2,1 veces
   más lejos y 260 m más alto que la vista general. Baja durante 6,5 s con aceleración y
   frenado suaves y después sigue la órbita lenta.
   - Con `prefers-reduced-motion` no hay vuelo.
   - Si el visitante arrastra, el vuelo se corta.
4. **`og:url`, `og:image`, `twitter:image` y los enlaces del README** pasan a
   `web-ekwi.vercel.app`, que es la v1 y sí sirve `og.png`. Si el autor mueve el dominio
   `central-fv-bess.vercel.app` a la v1, se vuelven a cambiar.

## Alternativas descartadas
- **Nubes reales a partir de imágenes de satélite.** Habría que redistribuir imágenes de
  EUMETSAT y procesarlas; queda fuera de una web estática y de las licencias verificadas.
- **Calcular la GHI despejada en el navegador.** Habría que portar Ineichen y la climatología de
  Linke a TypeScript, cuando pvlib ya lo hace en el motor.
- **Nubes volumétricas.** Su coste no cabe en el presupuesto de móvil (PRODUCT §9).

## Consecuencias
- El día extremo no es despejado del todo. Hasta las 16:30 locales `kc` está entre 1,00 y 1,08
  y la cobertura es 0. Por la tarde baja: 0,94 a las 17:00, 0,76 a las 18:00 y 0,60 a las
  19:00–19:45, con cobertura de hasta 0,53. Sale así de la GHI de Open-Meteo, cuyas horas ya se
  alinean al inicio del intervalo en `vega/data/weather.py`; no es un desfase. Por eso las capturas
  del atardecer de ese día muestran algo de nubosidad. Como la GHI es horaria, `kc` es constante
  dentro de cada hora.
- El primer run horario tras el merge ya trae nubes. Hasta entonces, la portada en directo sale
  sin ellas.
- Las regresiones visuales usan movimiento reducido, así que no ven el vuelo.
