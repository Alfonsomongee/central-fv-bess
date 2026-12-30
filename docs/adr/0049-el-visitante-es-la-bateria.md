# ADR 0049 — El visitante es la batería

- Estado: aceptada. El autor aprobó el 2026-12-29 el primer incremento de la propuesta «Aguanta» y su cambio de datos.
- Fecha: 2026-12-29
- Enmienda: ADR 0032 (la portada ya no enseña el resultado: lo pregunta), ADR 0046 (apertura y zócalo de la portada)
  y ADR 0048 (los fotogramas de la portada son un activo más, con su presupuesto).
- No cambia: ningún modelo físico, el Parquet ni el manifiesto del día, el convenio de signos, los capítulos ni la película.

## Contexto
La portada enseñaba la respuesta escrita (dos cifras en euros) sobre una escena que tardaba en llegar. Con una 4G simulada
de 9 Mb/s, el texto salía a los 0,8 s, la primera imagen de la escena a los 9,1 s y la apertura acababa a los 29,2 s. Quien
llega desde LinkedIn no tenía nada que hacer en esos segundos salvo leer.

Se compararon tres prototipos y se probaron dos a ciegas. Esa prueba la hicieron evaluadores automáticos, no personas: sirve para
encontrar defectos, no para saber si se entiende.

## Decisión
**La portada pone la batería en la mano del visitante.** Son las 12:00 del día publicado y el campo está de almagra: nadie
paga por ese sol. Mientras se aprieta un botón, el día corre y la batería guarda. Al soltar, vende hasta vaciarse. A las 24:00
se ve lo que ha ingresado frente a la misma planta sin batería (contrafactual), y se puede probar otra hora.

### Los datos: `runs/<día>.hold-plans.json`
- El motor calcula **un programa para cada cuarto de hora en que se puede soltar**, de las 12:00 a las 24:00: 49. La web elige
  uno; no calcula nada. Esquema en `packages/schema/hold-plans.schema.json`.
- Hasta las 12:00 el día es el publicado. Después, la batería guarda a potencia nominal lo que el sol dé, hasta llenarse; al
  soltar entrega a potencia nominal hasta la reserva con la que el día tiene que acabar (`market.final_soc_min_pct`). Los límites son
  los de siempre: `simulate_hold` usa el mismo paso físico que las estrategias del EMS (ADR 0024).
- Lo escribe `vega run launch-day` y lo comprueba `vega verify`. La validación está en `docs/VALIDATION.md` §2.15.
- Lleva también los precios de esas horas. Así el gesto no espera al Parquet: pide un solo fichero de 5 kB comprimido.

**El importe no se compara con los del balance.** Se cuenta desde las 12:00 y usa la frontera económica del EMS, sin las pérdidas de la
red; los 56.653 € y los 11.918 € del balance son del día entero y del modelo completo. Por eso esas dos cifras salen de la portada y
no vuelven a aparecer junto a estas.

### Las imágenes: fotogramas de la propia escena
- El gesto corre sobre fotogramas de la escena, sacados de la propia web con un script (`pnpm render:video --only=cover --gpu`). Hay
  tres series, sin batería, guardando y vendiendo, para dos encuadres, alto (390 × 440) y ancho (1440 × 640). No hay imágenes generadas
  con IA.
- Son 46 por encuadre, en tres paquetes de grueso a fino. Entre dos fotogramas se funde el uno con el otro. La media de dos, comparada
  con el fotograma real que hay en medio (filtro `ssim` de ffmpeg), da de 0,92 a 0,95, y a la vista no se echa en falta ninguno. Con ahorro de datos solo se pide el primer paquete.
- La primera imagen va en el HTML. Quien no tiene tarjeta gráfica ve la misma portada que los demás.
- La escena viva se carga cuando el visitante ha cerrado un día, y sustituye al fotograma solo en reposo, nunca a mitad del gesto.
  Quien se va antes no descarga ni el motor gráfico ni sus texturas.
- En la portada, la parte del campo que se pierde se barre desde el norte: lo que la batería guarda se ve primero en lo que se tiene
  delante. En los capítulos sigue barriéndose desde el sur. Es el mismo porcentaje; cambia qué filas lo representan.

### El gesto
- Apretar y soltar, con el dedo, el ratón, la barra espaciadora o Intro. Un toque de menos de 0,7 s **no vende nunca**: el día sigue
  corriendo hasta el toque siguiente, y un doble toque cuenta como uno. Así también sirve a quien no puede mantener pulsado y a los
  lectores de pantalla. Un segundo dedo sobre el botón no cambia nada.
- Si el sistema interrumpe el gesto, o se cambia de pestaña, el día se para y espera a un toque. Tampoco vende.
- Con movimiento reducido no hay fundidos ni insinuación en el botón, y al soltar se pasa directamente al cierre.
- La rueda y las flechas no sacan de la portada. Las otras salidas están siempre a la vista, en texto, y pesan menos que el botón.
- `/?suelta=20:45` abre la portada con ese día ya cerrado: el resultado se puede compartir.

### Lo que sale
- La apertura automática de 19 s. El vuelo desde el polvo de un módulo sigue abriendo la película.
- Las dos cifras del día y su reparto en franjas, que siguen en el balance del recorrido y en «Hoy».

## Alternativas descartadas
- **Pon el sol** (arrastrar el sol hasta el ocaso): más bonita, pero enseña el cielo y no la batería.
- **Hacer el gesto sobre la escena viva**: el visitante no puede tocar nada hasta que llegan 3 MB, y un fotograma lento a mitad del gesto lo rompe.
- **Calcular en el navegador**: habría dos modelos de la batería, y uno sin validar.
- **Un vídeo en vez de fotogramas**: el tiempo lo lleva el dedo, y saltar por un vídeo da tirones en los teléfonos.
- **Contador de euros en marcha, puntuación o clasificación**: convierte el dato en premio y oculta de dónde sale.

## Consecuencias
- **Presupuestos** (`apps/web/budget.json`, ADR 0048): dos nuevos, 1,1 MB para la imagen y el primer paquete de la portada y 3,2 MB para
  todos sus fotogramas, contando el formato que más pesa. El código y los estilos de todas las páginas suben de 300 a 310 kB: la portada añade
  unos 8 kB y no sobra código que quitar a cambio. La entrada se queda en su límite de 200 kB (pesa 174).
- Los criterios de `docs/PRODUCT.md` §12 cambian: en la primera pantalla hay una pregunta y un botón, no un resultado.
- Al cambiar el registro o el día publicado hay que volver a escribir los programas y, si cambian las horas de precio cero, los fotogramas.
- **Marcha atrás.** Falta probarla con personas (`docs/OPEN_QUESTIONS.md`). Si dos de cada tres sueltan antes de las 18:00 y no
  repiten, se retira. Los incrementos siguientes de la propuesta necesitan otra aprobación.
