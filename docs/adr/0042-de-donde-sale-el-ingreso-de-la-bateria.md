# ADR 0042 — De dónde sale el ingreso que añade la batería

- Estado: aceptada
- Fecha: 2026-12-22
- Relacionada: ADR 0022 (coste de ciclado), ADR 0024 (EMS en sombra). No cambia ningún resultado
  publicado: añade campos opcionales a `ems.strategies.*` del manifiesto.

## Contexto
La sala de control enseña cuánto ingresa cada estrategia y cuánto ingresaría la planta sin batería,
pero no por qué. El 2026-12-12 la planta sin batería habría ingresado 78.411,98 €; con reglas fijas
ingresó menos, 76.783,96 €, y con el óptimo más, 88.063,08 €. Con esas cifras no se sabe si la
diferencia viene de vender más caro, de cargar más barato, de perder menos sol o de los auxiliares.

## Decisión
La diferencia entre una estrategia y la planta solo con FV se descompone cuarto a cuarto, en la misma
frontera de energía que las estrategias (sin pérdidas de red). Es una identidad, no un reparto:

| Campo | Cuenta en cada cuarto | Signo habitual |
|---|---|---|
| `discharge_sale_eur` | precio × descarga | + |
| `charge_opportunity_eur` | −max(precio, 0) × carga desde FV − precio × carga desde red | − |
| `curtailment_avoided_eur` | max(precio, 0) × (FV aprovechada − FV que se vendería sin batería) | + |
| `auxiliaries_eur` | −precio × consumo de auxiliares | − |

- **Precio de oportunidad.** La FV sola se para con precio cero o negativo. Guardar energía en esas
  horas no renuncia a nada, y por eso su carga cuenta 0 €.
- **El recorte evitado con precio ≤ 0 vale 0 € en ese momento.** Su valor aparece al venderlo, en
  `discharge_sale_eur`. Para no esconderlo se publica también la energía (`curtailment_avoided_mwh`).
- **El ciclado va aparte** (`cycle_cost_eur`): es un coste de la planta, no del mercado.
- **Redondeo.** Los cuatro importes se redondean de forma que suman exactamente la diferencia entre
  los dos ingresos publicados. El ajuste es de 1 o 2 céntimos y va a los que más movió el redondeo.

## Alternativas consideradas
- **Repartir la venta entre «energía salvada» y «energía desplazada».** Más vistoso, pero la batería
  mezcla las dos y el reparto exige una hipótesis (primera en entrar, media ponderada…). La cifra
  dependería de ella.
- **Una partida «otros».** Escondería errores de la cuenta. Sin ella, un desajuste
  mayor que el redondeo es un error y no se publica.

## Validación (`VALIDATION.md` §2.5)
Cuatro cuartos resueltos a mano, uno por caso; carga desde red con precio negativo; descarga que
ocupa el acceso que llenaría el sol; y seis días sintéticos (normal, precios negativos, recorte por
acceso, sin ciclado, carga desde red y todo el día en negativo) en los que las partidas suman al
céntimo (`engine/tests/validation/test_added_value_validation.py`).
