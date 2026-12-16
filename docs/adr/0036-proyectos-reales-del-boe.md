# ADR 0036 — Proyectos reales de hibridación FV + BESS del BOE (fase 4.2)

- Estado: **aceptada** (2026-12-16; el autor delegó la decisión y la revisión de las filas)
- Fecha: 2026-12-16
- Relacionadas: ADR 0001 y 0002 (dimensionado), ADR 0033 (fuentes), ADR 0035 (vigencia),
  `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md` §3

## Contexto
El dimensionado de la planta (ADR 0001 y 0002) se apoya en un puñado de proyectos reales citados en
`data/registry/references.yaml`. No hay forma de ver si la planta ficticia se parece a lo que de
verdad se tramita. Los anuncios BOE-B de información pública de módulos de almacenamiento que se
añaden a plantas fotovoltaicas dan esas cifras en documentos oficiales, con página. La auditoría de
la fase 1 midió que el Radar Normativo los detecta y que su texto se puede leer (§3); también
concluyó que cada fila necesita revisión humana antes de publicarse.

## Decisión
1. **Datos.** `data/references/boe_projects.yaml`, con su esquema en
   `packages/schema/boe-projects.schema.json` (de él salen el tipo TS y el modelo Pydantic con
   `pnpm schema:gen`). Cada cifra (FV, MW de baterías, MWh y, si el anuncio la da, la potencia de
   acceso) lleva la página impresa del BOE y una cita literal de 25 palabras como máximo. La energía
   dice qué es según el anuncio: útil, nominal, instalada o al inicio de vida.
2. **Origen de las filas.** Títulos del radar entre el 2026-10-22 y el 2026-11-25 que combinan
   almacenamiento o baterías con hibridación, fotovoltaica o solar, en la sección 5B: 13 anuncios.
   Se descartan cuatro híbridos con eólica (BOE-B-2026-35162, -35371, -35372 y -36166): no son
   FV + BESS. Los 9 anuncios que quedan dan 13 proyectos, porque tres traen dos o tres cada uno. Las cifras
   las leyó Claude Code de los PDF del BOE el 2026-12-16; un script comprobó que las 40 citas
   aparecen tal cual en la página que citan. Todas las filas tienen `verified: false`.
3. **Reglas que comprueba `vega.references.boe`** (y sus tests):
   - el enlace es el PDF del propio anuncio y su fecha coincide con `published_on`;
   - cada cifra aparece en su cita (admite kWh frente a MWh y los ceros que imprime el anuncio);
   - ninguna cita, nombre ni nota menciona una marca de equipos (lista de `bibliography/export.py`,
     a la que se añade una marca que aparece en estos anuncios);
   - `verified: true` exige `verified_by` y `verified_on`.
4. **Publicación.** `vega references export` escribe `apps/web/public/references/boe_projects.json`
   **solo con las filas verificadas**, sin las citas. Un test comprueba que el fichero publicado está
   al día.
5. **Web.** Subapartado en «Cómo está hecho», dentro de «Diseño de la planta»:
   - dos gráficas de tiras, una por medida, sin eje compartido: MW de baterías / MW de acceso y
     horas a potencia nominal (MWh / MW);
   - la planta ficticia es una línea de referencia con su nombre; sus cifras salen del registro
     (`bess.power_mw`, `bess.energy_mwh`, `poi.access_capacity_mw`);
   - debajo, la tabla con el enlace al PDF y las páginas de cada cifra.

   Sin filas verificadas solo se ve el título y una línea: cuántos anuncios se leyeron y que
   ninguno está revisado.
6. **Potencia de acceso.** Solo un anuncio (BOE-B-2026-36301) da la capacidad de acceso como cifra.
   Los demás dicen que la instalación híbrida no podrá superar la concedida, sin darla. En esas filas
   el cociente usa la potencia instalada de la planta fotovoltaica existente y lleva un asterisco
   con su nota. Es una aproximación declarada, no un dato del anuncio.

## Cómo se verifica una fila
1. Abrir `pdf_url` e ir a la página de cada cifra.
2. Comprobar el valor, la página y la cita, y que `basis` describe bien la energía.
3. Poner `verified: true`, `verified_by` (quién revisó) y `verified_on`.
4. Ejecutar `uv run --directory engine vega references export` y hacer commit del JSON.

## Consecuencias
- La comparación es honesta por construcción: nada sale en la web sin que alguien haya abierto el PDF
  y comprobado la fila. Mientras tanto la página lo dice.
- La muestra es pequeña (cinco semanas de BOE) y sesgada: son anuncios en tramitación, no plantas
  construidas. La nota de la tabla debería decirlo cuando se publique; queda como pregunta abierta.
- Al cambiar `bess.power_mw`, `bess.energy_mwh` o `poi.access_capacity_mw`, la posición de la planta
  en la gráfica cambia sola.
- **Esquema nuevo.** CLAUDE.md pide parar ante cambios de esquema de datos. Este esquema es nuevo y
  aditivo, no cambia ninguno existente; aun así lo decide el autor en el PR.
- **PRODUCT §8.** «Cómo está hecho» incluye «diseño de la planta y por qué», y este subapartado cabe
  ahí. Si el autor prefiere que el documento lo nombre, la enmienda propuesta es añadir a §8, tras
  «(ADR resumidas)»: «comparación con proyectos reales de hibridación del BOE revisados a mano».

## Revisión de las 13 filas (2026-12-16)
El autor pidió que la revisión la hiciera Claude Code (Opus 5.5) en lugar de él. Se hizo así:
- se volvieron a descargar los 9 PDF de boe.es; eran idénticos byte a byte a los usados al extraer;
- para cada cifra se leyó la página citada con su contexto. Se comprobó que el valor está en la cita,
  que la cita habla de ese proyecto y que `basis` describe la energía como la da el anuncio;
- en los anuncios que describen varios módulos (34479, 35253 y 38457) cada párrafo se asignó por su
  título o por el término municipal que da. En 35253, Ayora III y Ayora IV tienen párrafos de igual
  redacción en la pág. 57189, y la cita vale para los dos.

Las 13 filas pasaron. `verified_by` dice «Claude Code (Opus 5.5), a petición del autor». No es una
revisión independiente: la hizo el mismo agente que extrajo las cifras. Si el autor quiere una revisión
propia, basta con volver a poner `verified: false` en las filas que no haya comprobado y exportar.

## Alternativas descartadas
- **Publicar sin revisión y marcar las filas como pendientes.** Nada se publica sin revisar la fila
  contra su PDF.
- **Extraer las cifras con un LLM en el flujo semanal.** El encargo excluye LLM en tiempo de
  ejecución, y la extracción falla justo donde importa (energía útil frente a instalada).
- **Una gráfica de dispersión ratio frente a duración.** Con 13 puntos y nueve a 4 h se tapan; las
  dos tiras con puntos apilados muestran cuántos hay en cada valor.
