# ADR 0045 — «Servicios de red» en `/como-esta-hecho`

- Estado: aceptada
- Fecha: 2026-12-23
- Relacionadas: ADR 0030 (hueco de tensión), ADR 0031 (control de tensión), ADR 0020 (vistas del año).
  No cambia ningún modelo ni ningún artefacto.

## Contexto
El motor publica desde diciembre dos resultados que ninguna pantalla enseña: la respuesta de la batería a
un hueco de tensión (`runs/event-dip*.{manifest.json,parquet}`) y el control de tensión del año
(`runs/voltage_control.json`). Son los que un ingeniero de red busca primero, y también los que peor se
entienden sin sus límites.

## Decisión
1. **Una sección en `/como-esta-hecho`**, detrás de la validación. No es una pantalla ni un control nuevos:
   es lectura, para quien ya ha llegado a la página técnica. El recorrido y «Hoy» no cambian.
2. **Hueco de tensión.** Tensión, potencia activa y reactiva en tres gráficas con el mismo eje, cada una
   con la red normal y la débil. La tensión lleva el perfil de la Orden TED/749/2020 que obliga a seguir
   conectado. Debajo, las cifras de los dos casos y qué comprobación pasa cada una: se dice «dentro del
   límite», nunca «cumple».
3. **Control de tensión.** El ingreso del año, siempre con el nombre «ingreso potencial bajo consigna de
   tensión ilustrativa» y su sensibilidad al lado; las dos modalidades mes a mes; y la curva P-Q en el
   punto de conexión frente a la reactiva obligatoria. No se suma a los ingresos de mercado de ninguna
   otra vista.
4. **Los límites van a la vista**, no plegados: RMS y no EMT, sin protecciones, sin las condiciones de
   ensayo de la Orden, falta y red externa ilustrativas, sobretensión tras el despeje sin validar.
5. **Solo el control `grid-following`.** El modelo `grid-forming` disponible no limita la corriente (ADR
   0030); la página lo explica en una frase y no enseña sus trazas.
6. **Se carga al acercarse.** El título está en la página desde el principio, para los enlaces directos;
   los datos y las gráficas se piden cuando la sección va a entrar en pantalla. Si fallan, falla la
   sección, con su botón para reintentar.

## Lo que no se enseña
- **El valor de emergencia de `year_erni.json`** (ADR 0029). Sale de boletines de ESIOS sin permiso de
  redistribución.
- Cifras de `grid-forming` en el hueco, ni siquiera en texto.

## Alternativas consideradas
- **Llevar el hueco al anexo del recorrido.** El anexo cuenta un suceso, con un selector y dos
  indicadores (T16); añadirle un segundo suceso y sus límites lo rompería.
- **Una pestaña en `/historico`.** El ingreso por tensión quedaría junto a los de mercado, y es de otra
  clase: depende de una consigna que Red Eléctrica no publica por nudo.
