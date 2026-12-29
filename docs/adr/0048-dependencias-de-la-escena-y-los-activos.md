# ADR 0048 — Dependencias de la escena y de los activos, y presupuestos de peso

- Estado: aceptada (autorizada por el encargo del autor del 2026-12-23)
- Fecha: 2026-12-24
- Enmendada por: ADR 0049 (2026-12-29). Los fotogramas de la portada tienen su propio presupuesto.
- Relacionadas: ADR 0003 (activos 3D), 0008 (dependencias web), 0046 (motor gráfico)

## Decisión

| Paquete | Dónde | Licencia | Para qué | Alternativa descartada |
|---|---|---|---|---|
| `@gltf-transform/extensions` 4.5.1 | `assets-src`, desarrollo | MIT | Escribir la compresión meshopt en los `.glb` | Hacerlo a mano |
| `meshoptimizer` 1.1.1 | `assets-src`, desarrollo | MIT | Simplificar y comprimir las mallas | Draco: descomprime más despacio |
| Blender 5.3.1 | Fuera del repositorio, portátil | GPL (la herramienta, no lo que produce) | Modelar equipos y encinas con scripts | Generar por texto: prohibido por la ADR 0003 |

Salen `@react-three/fiber` y `@react-three/drei` (ADR 0046).

Las dos bibliotecas son JavaScript y WebAssembly: Smart App Control no las bloquea. Blender se descargó de
blender.org y se comprobó su SHA-256 antes de abrirlo. El CI no lo necesita: comprueba en `manifest.json`
las huellas del modelo, de su script y de las dimensiones del registro.

En la web no entra ninguna dependencia nueva. El transcodificador de KTX2 y el descompresor de meshopt vienen con
three y se sirven desde la propia web, así que la política de seguridad de contenido no se relaja.

El transcodificador de KTX2 que trae three crea dos funciones con `new Function`, y esa política lo prohíbe: en
producción las texturas no llegaban. `apps/web/src/build/basisWithoutEval.ts` las cambia por dos cierres
equivalentes al compilar. Su test descodifica una textura real con la generación de código prohibida, y la
compilación se detiene si una versión nueva de three trae otro fichero.

## Presupuestos
Los números de cada recurso están en `apps/web/budget.json` y los comprueba `pnpm check:budget`. Los límites del
encargo son 200 kB (gzip) de código sin la escena, y 6 MB en móvil y 12 MB en escritorio hasta el primer
fotograma en el que se puede tocar algo.
