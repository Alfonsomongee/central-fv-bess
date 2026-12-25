# Guion de planos

Qué cuenta cada plano y con qué dato. Las cámaras están en `apps/web/src/stage/camera/film.ts`, medidas desde la
implantación de la planta; el montaje, en `apps/web/src/cinema/script.ts`; los textos, en
`apps/web/src/cinema/captions.*.json` y `apps/web/src/story/chapters.*.json`. Si este documento y el código no
coinciden, manda el código.

## Reglas
- Un plano, una idea y una cifra del run.
- La cámara no se para en seco ni gira de golpe: posición, velocidad y aceleración son continuas.
- La cámara va por donde iría una persona, una grúa o un dron. No cruza equipos ni baja del suelo.
- Ópticas de 22 a 40 mm. Sin gran angular extremo.
- Lo que es representación (pulsos de luz, almagra, línea de carga, el año pintado) se dice en pantalla.
- Con `prefers-reduced-motion` no hay vuelos: cada plano se ve por su encuadre final, y por corte.

## Apertura (19 s, se puede saltar)
La cifra en euros y el botón están desde el primer momento; la apertura corre detrás.

| Plano | Dura | Qué se ve | Dato |
|---|---|---|---|
| Polvo en el vidrio | 6 s | Un módulo a un palmo, a contraluz, con su suciedad | Pérdida por suciedad del registro |
| La planta despierta | 13 s | La cámara se aleja hasta que caben los 162 MWp | Potencia de módulos |

## Recorrido
Desplazarse pasa de plano; dentro de un capítulo la cámara vuela y entre capítulos pasan las horas.

| Capítulo | Plano | Idea |
|---|---|---|
| Mañana, 09:00 | Entre dos filas | Cada fila gira y no da sombra a la de al lado |
| | Seguidores hasta el horizonte | La escala |
| | Hasta la subestación | Las zanjas, el edificio de 30 kV y la salida de la energía |
| Mediodía, 14:00 | La batería se llena | El precio cae y la energía se guarda |
| | Un contenedor tras otro | La carga, escrita en luz en cada contenedor |
| | El sol que se pierde | Lo rojo se recorta. «Sin batería» tiñe el campo entero |
| Noche, 22:00 | Lo guardado sale | La calle de contenedores entregando |
| | El transformador | De 30 a 220 kV |
| | Hacia la red | La línea, la luna y las estrellas de esa noche |
| Balance | El día entero | El ingreso en una banda: ocre, el sol solo; añil, lo que añade la batería |
| Cierre | Un año de noches así | La cifra del año |
| Anexo | Donde se sostiene la red | Respuesta de la batería a una pérdida de generación |

## Modo cine (unos 88 s)
Pantalla completa, sin interfaz, con la cifra y el subtítulo dentro de la imagen. Se puede pausar, saltar y cerrar con Esc.
Orden: polvo, despertar, filas, campo, batería, niveles, recorte, sin batería, atardecer, noche, transformador,
línea y balance. El mismo guion da los vídeos de 16:9 y de 4:5 (`pnpm render:video`).

## Otras vistas
- **Hoy:** batería, subestación y campo bajo mucho cielo, para que se vea el aire del día.
- **El año:** el campo entero desde arriba; cada fila es un día.
- **Ficha de equipo:** la cámara se pone de pie junto a la máquina, a 2,2 m; sube para los bloques y se aleja para
  los circuitos (`src/scene/cameras.ts`).
