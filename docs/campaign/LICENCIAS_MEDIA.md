# Licencias de medios y recursos — Campaña Vega del Guadiana

> Licencia de este documento: CC BY 4.0 · Última revisión: `2026-12-19`.
> Regla §0.3: sin música con derechos, sin imágenes de stock de equipos de marca y sin imágenes generadas por IA que puedan pasar por fotografías reales.

| Recurso | Origen / ruta | Licencia | Atribución / condiciones |
|---|---|---|---|
| **Locución en español** | `media/campaign/vo_es.mp3` (`44,1 kHz`, `128 kbps`, `65,07 s`) | Generada por el autor en **ElevenLabs** (plan del autor, texto original en `docs/campaign/LOCUCION_ELEVENLABS.md`) | Uso autorizado en redes y web conforme a los términos de la cuenta ElevenLabs del autor. No imita a ninguna persona real ni nombra una voz comercial concreta. |
| **Música de fondo** | Ninguna (`0` pistas externas) | N/A | Decisión `D07`: film técnico sobrio sin música. |
| **Transiciones sonoras** | Sintetizadas por `scripts/campaign/audio-mix.py` (senoide amortiguada `108→72 Hz` a `−26 dBFS` y pulso `880 Hz` a `−29 dBFS`) | CC0 / Apache-2.0 (propio del repositorio) | Generación determinista en NumPy; cero muestras externas. |
| **Tipografía `Archivo Variable`** | `apps/web/dist/assets/archivo-latin-wdth-normal-*.woff2` | **SIL Open Font License 1.1 (OFL-1.1)** | Auto-alojada en el repositorio; sin petición a servidores de terceros. |
| **Tipografías `Inter` y `JetBrains Mono` (carrusel PDF)** | `scripts/campaign/fonts/inter-latin-wght-normal.woff2` y `jetbrains-mono-latin-wght-normal.woff2` (vía Fontsource) | **SIL Open Font License 1.1 (OFL-1.1)** | Auto-alojadas localmente para render determinista del carrusel PDF (`carrusel_vega_construccion.pdf`). |
| **Escena 3D y capturas web** | Renderizadas localmente desde `apps/web/dist` (activos `.glb` generados por `assets-src/`) | **Apache-2.0** (código) / **CC BY 4.0** (salidas y documentación) | Sin marcas comerciales ni logotipos de fabricantes reales. |
| **Datos mostrados en planos y capturas** | `apps/web/public/runs/*`, `data/market/*`, `data/weather/*`, `data/validation/*`, `docs/campaign/data/*` | Ver `docs/DATA_LICENSES.md` | Atribuciones completas: **OMIE** (`https://www.omie.es/`), **Open-Meteo** (CC BY 4.0 + Copernicus C3S), **Red Eléctrica (REData)** (informativo no comercial), **PVGIS 5.3** (© European Union, JRC), **BOE** (reutilización AEBOE), **CAMS** (`doi:10.24381/5cab0912`, CC BY), **AEMET** (© AEMET), **ENTSO-E** (CC BY 4.0). |
| **Capturas y tablas de GitHub Actions** | Recreación determinista desde `docs/campaign/data/daily_runs.json` (sin tokens, correos ni rutas personales) | CC BY 4.0 (datos públicos del propio repositorio `Alfonsomongee/central-fv-bess`) | Verificado: ningún campo privado ni secreto incluido. |
