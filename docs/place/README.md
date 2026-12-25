# El lugar: relieve, cielo, suelo y vegetación

Datos de `apps/web/public/place/`. Todo se regenera con los scripts de `scripts/place/` y
`assets-src/blender/flora/`; los originales pesados quedan fuera del repositorio.

| Archivo | Contenido | Se genera con |
|---|---|---|
| `terrain.bin`, `terrain.json` | Relieve real en 45 km (MDT25), centro nivelado, curvatura restada | `build_terrain.py --src <carpeta> --fetch` |
| `horizon.json` | Perfil del horizonte por grado, para comprobar el relieve | el mismo |
| `stars.bin`, `stars.json` | 1 605 estrellas hasta magnitud 5 (Wikidata, CC0) | `build_stars.py --csv <archivo> --fetch` |
| `textures/*.ktx2` | Tierra, pasto seco, zahorra y corteza | `fetch_textures.py` y `encode_textures.mjs` |
| `flora/oaks.glb`, `flora/oak_*.ktx2` | Cuatro encinas, tres niveles e impostor | `leaf_atlas.py`, `oaks.py`, `pack_flora.mjs`, `encode_textures.mjs` |
| `flora/ground_cover.glb` | Matas de hierba y piedras | `ground_cover.py`, `pack_flora.mjs` |

`apps/web/src/stage/sky/moon.ts` da la posición y la fase de la Luna, el Sol y la rotación de las estrellas; sus pruebas
lo contrastan con JPL Horizons y el USNO (`fixtures/reference-ephemeris.json`). El visor usa ese mismo módulo.

## Límites
- La planta es ficticia: los 1,5 km centrales son un plano y el relieve vuelve entre 1,5 y 4 km.
  El origen es la coordenada municipal del registro, no una parcela.
- La cobertura del MDT25 (primera o segunda) no consta en el servicio, así que la atribución va sin fecha.
- La vegetación es una representación modelada por script, no un inventario del terreno.

## Geometría de la flora
Ejes glTF: +Y arriba, pie en el origen, 1 u = 1 m, nodos sin transformación.
`COLOR_0` es un tinte lineal que multiplica la textura. `TEXCOORD_1` = (peso de flexión por el viento,
oclusión ambiental). Las normales de hojas y hierba siguen el volumen de la copa: el sombreador no
debe invertirlas en la cara posterior.

## Herramientas (fuera del repositorio)
`ktx2-encoder` 0.6.0, `@gltf-transform/{core,extensions,functions}` 4.5.1 y `meshoptimizer` 1.3.0 en
una carpeta temporal que se pasa con `--tools`. Todo es JavaScript o WebAssembly.

Opciones con las que se generó lo publicado: `pack_flora.mjs --step 256` para `oaks.glb` y el valor por
defecto para `ground_cover.glb`; `encode_textures.mjs --normal-quality 150` para los normales de la
encina y el valor por defecto para el resto.
