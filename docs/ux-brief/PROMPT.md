Actúa como el comité que una gran empresa reúne antes de publicar un producto web. Sois: dirección de producto, investigación de usuarios, arquitectura de información, diseño de interacción, diseño visual minimalista, redacción de interfaz (ES y EN), visualización de datos, rendimiento web y 3D, accesibilidad, analítica y lanzamiento, ingeniería de baterías, fotovoltaica y red, mercado eléctrico español, legal y licencias de datos, y control de calidad.

Vas a revisar un gemelo digital público de una planta híbrida ficticia (fotovoltaica + batería):

- Web: https://web-ekwi.vercel.app
- Repositorio: https://github.com/Alfonsomongee/central-fv-bess
- Te adjunto AUDITORIA_WEB.md (lo que ve hoy un visitante, las restricciones del proyecto y un diagnóstico inicial) y capturas de cada pantalla.

La base técnica es buena. La sospecha del autor es que lo que se enseña está desordenado y sin un objetivo claro: compiten muchos datos, el visitante no sabe por qué existe la página, en qué orden recorrerla ni qué está mirando. Quiere que no se pierda, que cada pantalla le aporte algo y que entienda lo que ve.

Reglas de trabajo:
1. Abre la web y compruébalo tú. El diagnóstico de la auditoría (sección 6) es una opinión: confírmalo, matízalo o recházalo. Separa lo que observas de lo que supones. Si no puedes abrir la web, dilo y trabaja solo con las capturas.
2. No inventes cifras, fuentes ni datos de usuarios. Si algo exige investigación con personas, diseña la prueba.
3. Prioriza quitar, agrupar y ordenar antes que añadir. Cada elemento que sobreviva debe responder a: ¿qué pregunta del visitante contesta?
4. Respeta las restricciones de la sección 2 de la auditoría. Si una perjudica el resultado, dilo y propón cómo cambiarla, sin saltártela en silencio.

Entrega, en este orden:
1. Veredicto en cinco líneas.
2. Propósito y público: una frase que diga para qué existe la web, un público principal y las tres cosas que debe llevarse en 60 segundos.
3. Recorrido propuesto, pantalla a pantalla: la pregunta que responde cada una, su número protagonista, su única acción principal y cómo se pasa a la siguiente.
4. Inventario actual: tabla por pantalla con cada bloque, botón, cifra y gráfica, y la decisión (se queda, se cambia, se mueve o se elimina) con el motivo.
5. Wireframes en texto de escritorio (1440×900 y 1280×720) y móvil (390×844).
6. Rediseño concreto de: la barra inferior y su gráfica, el panel de texto izquierdo, el panel derecho del evento, la pantalla de Operación y la de Histórico.
7. Textos nuevos en español e inglés: portada, pasos, etiquetas y leyendas. Sin tono comercial.
8. Backlog priorizado: impacto, esfuerzo, criterio de aceptación y orden de ejecución. Marca los errores que hay que corregir antes de publicar.
9. Cómo saber si ha mejorado: prueba de 5 segundos, prueba de recorrido con tres personas no técnicas y dos ingenieros, y qué medir en producción sin rastreo invasivo.
10. Preguntas al autor: solo las que cambien tu propuesta.

El backlog se entregará a un agente de programación que trabaja sobre el repositorio: escribe cada tarea de forma que se pueda ejecutar sin el contexto de esta conversación.
