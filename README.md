# Planta Híbrida Vega del Guadiana

Gemelo digital de una planta **ficticia** de 162 MWp fotovoltaica y 96 MW / 384 MWh de baterías
grid-forming, conectada a 220 kV con 120 MW de acceso, en el término de Mérida (Badajoz).
Meteorología, precios y normativa reales; dimensionado contrastado con hibridaciones reales en
Extremadura ([ADR 0002](docs/adr/0002-emplazamiento-y-dimensionado.md)).

> La planta no existe. Los resultados no sirven para estudios de conexión ni decisiones de inversión.
> Límites del modelo: [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

## Qué hay aquí
- **Motor de simulación** (`engine/`): FV con pvlib, BESS, controlador de planta, red con
  pandapower, dinámica RMS con ANDES, despacho contra precios de OMIE.
- **Visor y SCADA** (`apps/web/`): escena 3D a escala real gobernada por la simulación y pantallas
  de operación.
- **Datos con fuente** (`data/`): cada parámetro indica de dónde sale y si está verificado.

## Estado
Fase actual y siguientes: [`docs/ROADMAP.md`](docs/ROADMAP.md). Cambios: [`CHANGELOG.md`](CHANGELOG.md).

## Desarrollo
```bash
pnpm install && uv sync --directory engine
pnpm dev
pnpm check
```
Arquitectura: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Diseño: [`docs/DESIGN.md`](docs/DESIGN.md).

## Licencia
Código bajo [Apache-2.0](LICENSE). Documentación, datos propios y modelos 3D bajo
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Datos de terceros con su propia licencia
([docs/LICENSING.md](docs/LICENSING.md)).
