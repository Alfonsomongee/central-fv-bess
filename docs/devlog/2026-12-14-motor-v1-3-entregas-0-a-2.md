# Motor v1.3: licencias, recorte por restricciones y hueco de tensión

## 1. Qué se ha hecho

Se ha documentado la procedencia y la licencia de cada fuente de datos (ADR 0028) y ANDES ha pasado
a ser una dependencia opcional del motor. Se ha añadido un escenario de contraste que aplica al año
real un límite de exportación mensual calibrado con la energía renovable no integrable (ERNI) del
nudo MERIDA 220 kV (ADR 0029). Se ha añadido una falta trifásica de `150 ms` en el punto de conexión,
simulada en RMS con el inversor seguidor de red (ADR 0030). El año base y los eventos ya publicados
no cambian. Nada de esto se ve todavía en la web.

## 2. Qué se ha validado

Tolerancias de `docs/VALIDATION.md` §2.8 y §2.9. `pnpm check` con las correcciones de la revisión y la
entrega 3: 280 pruebas de Python pasan y 2 fallos son esperados.

| Test | Referencia | Resultado | Tolerancia |
|---|---|---|---|
| `test_erni_validation.py` | Año base sin límite | idéntico, columna a columna | exacta |
| `test_erni_validation.py` | `%ERNI` de un CSV de prueba | reproducido en la planta solo FV | `≤ 0,1 pp` |
| `test_dip_validation.py`, corriente | `I_max` del inversor | máximo `0,899 pu` | `≤ I_max + 0,01 pu` |
| `test_dip_validation.py`, reactiva | Orden TED/749/2020, §2.3.1 | `90 %` en `49,9 ms` (SCR 4,5) y `49,0 ms` (SCR 1,6) | `≤ 50 ms` |
| `test_dip_validation.py`, activa | Orden TED/749/2020, §3.3.1 | `95 %` en `≈ 0,1 s` tras `0,85 pu` | `< 3 s` |
| `test_dip_validation.py`, paso | Paso `1 ms` frente a `0,5 ms` | diferencia `≤ 0,02 %` | `≤ 1 %` |
| `test_dip_validation.py`, GFM | `I_max` del inversor | **no pasa**: unas `3 pu` (`xfail`) | — |

## 3. Límites

- **ERNI, datos parciales:** 2 de 12 boletines tienen cifra (junio y noviembre de 2026), 2 meses no
  publican el nudo y faltan 8. Las cifras cargadas no están contrastadas con su PDF. No publicar
  ninguna antes de contrastarlas.
- Un buscador indexa el documento `3386` de ESIOS como el boletín de **julio** de 2026, y el CSV lo
  atribuye a noviembre. ESIOS reutiliza identificadores: hay que comprobar el periodo impreso.
- El reparto horario del recorte es `illustrative`: REE solo publica cifras mensuales. El despacho
  conoce precios, FV y límite, así que la energía recuperada es una cota superior.
- El punto de conexión de la planta es ficticio; MERIDA 220 kV es un contraste, no una conexión.
- **Hueco:** RMS, no EMT, sin protecciones, sin bloqueo del convertidor, solo falta trifásica. La
  reactancia de falta (`0,01 pu`) es `illustrative`. La sobretensión tras el despeje (hasta
  `1,43 pu`) no está validada. No es un ensayo de conformidad.
- El inversor grid-forming genérico de ANDES no limita corriente y no se publica.
- **Control de tensión (entrega 3, ADR 0031):** ingreso potencial, no de mercado. La consigna y la
  tensión de red son `illustrative`, las reglas se aplican a los doce meses (contrafactual), se
  supone cumplimiento perfecto y no hay peajes. Flujo de cargas horario, sin dinámica.

## 4. Reproducir

Sin tag todavía: commit `619c153`; `engine_version` `0.1.0`, `registry_hash` `62670819…`.

```bash
uv sync --directory engine --extra dynamics
uv run --directory engine python -m vega erni --post-dir ../docs/devlog/erni-merida220
uv run --directory engine python -m vega dip --out-dir ../apps/web/public/runs --post-dir ../docs/devlog/huecos-de-tension
uv run --directory engine python -m vega volt --out-dir ../apps/web/public/runs --post-dir ../docs/devlog/control-de-tension
uv run --directory engine python -m pytest tests/validation/test_erni_validation.py tests/validation/test_dip_validation.py tests/validation/test_voltage_control_validation.py
```

## 5. Captura

- `docs/devlog/erni-merida220/erni-mensual.png`
- `docs/devlog/huecos-de-tension/hueco-de-tension.png`
- `docs/devlog/control-de-tension/control-de-tension.png`

## 6. Borradores de post

### Recorte por restricciones (no publicar hasta contrastar los boletines)

> En junio de 2026, el nudo MERIDA 220 kV no pudo integrar el 44,65 % de su renovable programada,
> según Red Eléctrica. ¿Cuánto de eso recuperaría una batería?
>
> Lo he probado en un gemelo digital de una planta ficticia de 162 MWp con 96 MW / 384 MWh de
> baterías, con meteorología y precios reales. Si la planta evacuara en un nudo con esa congestión,
> en junio la fotovoltaica sola perdería 11,5 GWh y la batería recuperaría 5,2 GWh.
>
> La energía no es lo mismo que el dinero: esos 5,2 GWh valen unos 11.000 € a precio diario. En
> noviembre, con un recorte del 6,86 %, se recuperan 0,8 GWh que valen unos 60.000 €.
>
> Límites: son solo dos meses, el reparto horario es supuesto y el despacho conoce precios y sol de
> antemano, así que es una cota superior.
>
> Código abierto: github.com/Alfonsomongee/central-fv-bess

### Hueco de tensión

> Una falta trifásica de 150 ms deja el punto de conexión casi a cero. El inversor de la batería
> pasa de entregar potencia a inyectar corriente reactiva, llega al 90 % de la respuesta en menos de
> 50 ms y no supera su corriente máxima.
>
> Lo he simulado en un gemelo digital de una planta ficticia fotovoltaica con baterías, con los
> requisitos de la Orden TED/749/2020 como referencia, en red normal (SCR 4,5) y débil (SCR 1,6).
>
> Lo más instructivo fue lo que no pude publicar: el modelo genérico grid-forming no limita
> corriente y entrega unas 3 veces la nominal. Ningún convertidor real puede hacer eso, así que ese
> caso queda fuera hasta tener un limitador que validar.
>
> Es una simulación fasorial RMS con modelos genéricos: no es un estudio EMT ni un ensayo de
> conformidad.
>
> Código abierto: github.com/Alfonsomongee/central-fv-bess

### Control de tensión

> Más de la mitad de lo que esta planta podría cobrar por controlar la tensión es término fijo:
> 213.000 € de 394.000 € al año se pagan por estar disponible, no por cada Mvarh.
>
> Lo he calculado en un gemelo digital de una planta ficticia de 162 MWp con 96 MW / 384 MWh de
> baterías, con las reglas del nuevo P.O. 7.4 (CNMC, 30 de junio de 2026) sobre un año de precios y
> sol reales, siguiendo consigna en tiempo real. Con consigna fija serían 196.000 €.
>
> Lo incierto es la tensión de la red: REE no publica consignas ni tensiones por nudo, así que las he
> supuesto. Mover esa tensión ±0,005 pu lleva el resultado de 341.000 a 447.000 €.
>
> Es un ingreso potencial: supone cumplimiento perfecto, aplica las reglas antes de que sean
> exigibles y no descuenta peajes. El modelo es un flujo de cargas horario, no una simulación
> dinámica.
>
> Código abierto: github.com/Alfonsomongee/central-fv-bess
>
> Basado en datos de la Agencia Estatal Boletín Oficial del Estado (https://www.boe.es).
