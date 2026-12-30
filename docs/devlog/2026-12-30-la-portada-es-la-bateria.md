# La portada: el visitante es la batería

## 1. Qué se ha hecho

La portada enseñaba la respuesta escrita y tardaba en moverse. Ahora hace la pregunta y deja que la conteste quien entra (ADR 0049). Son las
12:00 del 26 de mayo de 2026, el campo está en rojo porque nadie paga por ese sol, y hay un botón que es la batería. Mientras se
aprieta, el día corre y la batería guarda. Al soltar, vende. A las 24:00 se ve lo ingresado frente a la misma planta sin batería
(contrafactual). El motor calcula de antemano un programa por cada cuarto de hora en que se puede vender, y otro si no se vende: 49. La web elige uno.
El gesto corre sobre fotogramas de la propia escena, así que no espera al 3D y es igual en un equipo sin tarjeta gráfica.

## 2. Qué se ha validado

| Test | Referencia | Resultado | Tolerancia |
|---|---|---|---|
| `test_hold_plans_validation.py`, frontera | Óptimo del manifiesto del día | `57.568,51 €`, el mismo | ≤ 0,05 € |
| `test_hold_plans_validation.py`, límites | 96 MW, 120 MW y límites de carga | los 49 programas dentro | ≤ 1e-6 |
| `test_hold_plans_validation.py`, cota | Óptimo neto del día | ningún programa lo supera | + 0,05 € |
| `vega verify` | Parquet y manifiesto del día | precios, carga e ingreso cuadran | precios, exacta; carga, medio paso por valor redondeado; ingreso, 0,5 € y el redondeo de la potencia |

Desde las 12:00 y por hora de venta: `5.598 €` sin batería, `45.032 €` soltando a las 20:45, que es lo más que se puede ingresar así, y `5.386 €`
si no se suelta nunca.

Medido en la web compilada, con Chromium y la tarjeta gráfica del portátil del autor (mediana o peor caso de lo que se indica):

| Qué | Teléfono simulado (4G de 9 Mb/s, procesador ×4 más lento) | Portátil, 1920 × 1080 |
|---|---|---|
| Primer texto | 1,0 s | 0,1 s |
| Imagen de la planta en pantalla | 1,1 s | 0,2 s |
| Botón listo | 1,8 s | 0,2 s |
| Respuesta al apretar | 42–52 ms | 11 ms |
| Fotograma mientras se aprieta, percentil 95 | 16,8 ms | 16,7 ms |
| Desplazamiento de la página (CLS) | 0,02 | 0,002 |

**Revisión independiente** (`independent-reviewer`, 2026-12-30). Recalculó las cifras desde el JSON y el Parquet: correctas. Encontró cuatro
bloqueos, ya corregidos: la planta sin batería había perdido el rótulo de contrafactual, este texto hablaba de «49 horas» donde hay 49
programas, y faltaban un dato en el relevo y dos justificaciones en el código. Además, ahora la frase de la venta sigue al precio de cada
momento, un segundo dedo o un doble toque ya no venden, y los textos ya no dicen que «nadie compra» un sol por el que nadie paga.

**Crítica de diseño** (`design-critic`, el mismo día). Pidió, entre otras cosas, que el rojo se viera por las dos caras de los módulos, que el precio
estuviera a la vista también antes de tocar y que la curva llevara siempre su rótulo. Está aplicado.

## 3. Límites

- **No se ha probado con personas.** La prueba con al menos tres, en su teléfono, está en `docs/OPEN_QUESTIONS.md` con su criterio para retirarla.
  Tampoco se ha medido en un teléfono real ni dentro de la aplicación de LinkedIn.
- Los importes de la portada se cuentan desde las 12:00 y sin las pérdidas de la red. No se comparan con los `56.653 €` del día entero.
- La regla es simple a propósito: guardar todo lo que quepa y vender de una vez. La estrategia óptima del día reparte la venta y, en ingreso neto, nunca sale peor.
- Los precios son los del mercado diario ya casado: quien juega los ve, la batería de verdad también. No hay previsión que falle.
- La planta es ficticia y el modelo dinámico de la web es RMS, no EMT. Aquí no interviene.

## 4. Reproducir

Sin etiqueta todavía: rama `main` después de este cambio. `sim_run`: `vega-launch-2026-05-26`.

```bash
uv run --directory engine python -m vega run launch-day --date 2026-05-26
uv run --directory engine python -m vega verify
pnpm build && pnpm render:video --only=cover --gpu
pnpm --filter @vega/web exec playwright test e2e/cover.spec.ts
```

## 5. Captura

![La portada en un teléfono: antes de tocarla y con el día cerrado](img/2026-12-30-portada.jpg)

## 6. Borrador de post

> En una simulación, una planta solar ficticia de 162 MWp ingresa 5.598 € entre las 12:00 y la medianoche de un día de mayo. Con una batería que
> guarda sol de mediodía y lo vende desde las 20:45, 45.032 €.
>
> Sin batería, el sol de mediodía se pierde, porque el precio es cero o menos. Con ella, parte se vende de noche.
>
> En la web de este gemelo digital puedes ser la batería. Mantén pulsado para guardar y suelta cuando quieras vender. Si sueltas pronto, no pagan
> casi nada. Si sueltas tarde, el día se acaba con la batería a medias.
>
> Los 49 programas posibles, uno por cuarto de hora, están calculados con el motor de la planta, que es abierto. Los precios son los de OMIE del
> 26 de mayo de 2026. Los ingresos son brutos y simulados, y el modelo dinámico del proyecto es RMS.
>
> Web: https://web-ekwi.vercel.app
> Código: https://github.com/Alfonsomongee/central-fv-bess
