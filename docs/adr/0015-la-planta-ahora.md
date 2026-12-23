# ADR 0015 — La planta, ahora: el día de hoy, recalculado cada hora

- **Estado:** aceptada (2026-12-11)
- **Amplía:** ADR 0014 (días reales). No cambia el modelo físico, el registro ni el convenio de
  signos.

## Contexto
La ADR 0014 añadió dos días reales a la sala de control: ayer observado y mañana programado. El
autor quiere que quien abra el enlace desde LinkedIn vea la planta **ahora**: con el sol, las
nubes y los precios de este momento en Mérida. La portada (`/`) mostraba el amanecer del día
extremo del 26 de mayo, igual para todos y a cualquier hora.

Las limitaciones de la ADR 0014 siguen valiendo: no hay consignas públicas de operador, la web es
estática y la irradiancia observada llega con retraso. Pero ese retraso es corto. El 2026-12-10 a
las 16:01 UTC, la *Satellite Radiation API* de Open-Meteo ya tenía la hora que terminaba a las
15:00 UTC, es decir, unos 60 minutos de retraso. Y OMIE publica los precios de hoy el día
anterior.

## Decisión
1. **Un tercer día real, `today`**, con el mismo `simulate_day` y las mismas comprobaciones que
   `observed` y `scheduled`:
   - **Irradiancia (GHI/DNI/DHI).** La del satélite (`satellite_radiation_seamless`) cubre las
     horas que ya ha publicado. Solo se toma el **tramo inicial continuo**, así que la fuente
     cambia una sola vez. Para el resto del día local se usa la del *Forecast API*.
   - **Momento del cambio.** El manifest lo guarda como `observed_until_utc`, que es `null` si el
     satélite aún no ha publicado ninguna hora.
   - **Temperatura y viento:** del *Forecast API*.
   - **Precios:** los de OMIE del día.
   - **Despacho:** el MILP se resuelve para el día entero con ese perfil mezclado. Las horas
     pasadas se resuelven a posteriori y las futuras con previsión. El supuesto
     `assumptions.dispatch` lo dice, y el disclaimer del run también: «No es una medida».
2. **Cada hora.** `.github/workflows/daily-run.yml` pasa de `20 13 * * *` a `25 * * * *` y
   calcula los tres días en cada ejecución.
   - Cuesta unos 4 minutos por ejecución, en un repositorio público. Open-Meteo recibe
     5 llamadas por ejecución, unas 120 al día, muy por debajo de su límite gratuito.
   - La rama `live-runs` se sigue reescribiendo con un único commit, ahora cada hora.
   - Mañana deja de estar disponible desde la medianoche hasta que OMIE publica (hacia las 13:00
     de Madrid). El índice lo dice y la sala de control desactiva esa opción.
3. **Portada en directo.** Si el índice lista `today` y coinciden `registry_hash` y
   `topology_hash`, `/` carga ese run y coloca el sol, los seguidores y los flujos en la hora real
   de Madrid, al minuto (cabezal fraccional). La posición se actualiza cada 30 s. La portada muestra:
   - la marca «En directo» y el título «La planta, ahora»;
   - la hora de Mérida;
   - los cinco valores de la vista principal (`StoryValues`);
   - qué parte es observación por satélite (hasta qué hora), qué parte es previsión y cuándo se
     calculó;
   - dos salidas: **«Entrar en la planta»**, el relato del día extremo, que no cambia, y **«Ver el
     día de hoy en la sala de control»** (`/sala-de-control?day=today`).
4. **Recurso si no hay run.** Si no hay run de hoy válido (sin red, índice antiguo, otro registro
   o la hora fuera del día del run), la portada vuelve a la intro del día extremo, como antes.
5. **Sala de control.** El selector «Día» suma «hoy, en curso», con su nota de procedencia. Si
   el enlace no trae `t`, se abre en el cuarto de hora actual.

## Alternativas descartadas
- **Valores «ahora» leídos directamente de APIs en el navegador** (Open-Meteo `current`, REData
  de REE). Se descartaron porque la respuesta de la planta no se puede calcular en el navegador:
  harían falta pvlib, el MILP y pandapower. Mostrar meteorología en directo junto a una planta de
  hace una hora confundiría más que el run horario. REData queda para la fase de visores.
- **Ejecutar cada 15 min.** El satélite no publica más deprisa y el coste se multiplica por cuatro.
- **Que el relato de `/planta` pase a hoy.** Sus capítulos (precios negativos, recorte) se basan
  en un día elegido por extremo, como explica la ADR 0014 §6.

## Consecuencias
- Cada visita a `/` es distinta según la hora. Las regresiones visuales y la prueba de fps siguen
  sobre la intro del día extremo, porque en los tests no hay índice en vivo: la URL apunta a un
  servidor que no existe.
- De noche la portada muestra la planta a oscuras y la FV a 0 MW. Es lo que ocurre de verdad, y
  el texto lo explica con la hora de Mérida.
- La rama `live-runs` cambia 24 veces al día. Su tamaño no crece, porque sigue teniendo un único
  commit.

## Enmienda (2026-12-22): cada hora es la programación, no una promesa
- GitHub no garantiza los disparos y en la práctica publica entre tres y cinco veces al día
  (`docs/LIVE_DATA.md`). La web ya no dice «se recalcula cada hora»: dice que está programado así y
  enseña la hora de la última publicación, con su día si no es de hoy.
- `/operacion` se mantiene al día sola. Solo con la pestaña a la vista, vuelve a leer `index.json`
  cada diez minutos, al regresar a ella (si ha pasado un minuto) y al cambiar el día local. Si hay
  una publicación nueva, carga el manifiesto y el Parquet, los comprueba y los cambia de una vez,
  sin mover la hora elegida ni la posición de la página.
- Si la comprobación falla, siguen los datos que había y se reintenta en la siguiente. Si son de
  otro día, un aviso lo dice; ese aviso depende del reloj, no de haber recargado.
