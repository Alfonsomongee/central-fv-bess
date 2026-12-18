import { formatQuantity, type Locale } from "@vega/units";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore, valueAt } from "../data/store";
import { useLocale, useMessages, type Messages } from "../i18n";
import { counterfactualActive, useStoryStore } from "./storyStore";

/** Below this magnitude (MW) a power is read as zero: rounding noise of the dispatch. */
const POWER_DEADBAND_MW = 0.05;

export type BessState = "charge" | "discharge" | "idle";

/** Sign convention (CLAUDE.md rule 4): `p_bess_mw > 0` discharges. */
export function bessState(pBessMw: number): BessState {
  if (pBessMw > POWER_DEADBAND_MW) return "discharge";
  if (pBessMw < -POWER_DEADBAND_MW) return "charge";
  return "idle";
}

/** Context shown next to the PV value: the AC power available when part of it is not used. */
export function pvUnusedMw(pPvMw: number, pAvailableMw: number): number {
  const unused = pAvailableMw - pPvMw;
  return unused > POWER_DEADBAND_MW ? unused : 0;
}

/** Thin SoC range bar (DESIGN §4: a range, not a gauge): 0–100 % with the operating window marked. */
function SocBar({ soc, min, max }: { soc: number; min: number; max: number }) {
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  return (
    <span className="values__range" aria-hidden="true">
      <span className="values__range-window" style={{ left: `${String(clamp(min))}%`, width: `${String(clamp(max) - clamp(min))}%` }} />
      <span className="values__range-fill" style={{ width: `${String(clamp(soc))}%` }} />
    </span>
  );
}

export interface Reading {
  readonly id: "sun" | "battery" | "grid" | "price";
  readonly label: string;
  readonly value: string;
  readonly context?: string;
  /** Battery only: state of charge for the range bar (not for the counterfactual side). */
  readonly socPct?: number;
}

export interface ReadingInput {
  readonly pPvMw: number;
  readonly pAvailableMw: number;
  readonly pBessMw: number;
  readonly socPct: number;
  readonly pPoiMw: number;
  readonly priceEurPerMwh: number;
  /** «Sin batería» side of the comparator (PRODUCT §5). */
  readonly counterfactual: boolean;
}

/**
 * The four readings of the tour in plain words (T13, ADR 0032): what the sun gives, what the battery
 * does (a verb, never a minus sign), what the grid does and the price. The signs of the convention
 * (CLAUDE.md rule 4) become verbs: `p_bess_mw < 0` stores, `> 0` delivers; `p_poi_mw ≥ 0` the grid
 * receives the plant's power, `< 0` the plant takes a little for itself.
 */
export function plainReadings(input: ReadingInput, t: Messages, locale: Locale): Reading[] {
  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 0) =>
    formatQuantity(v, unit, { digits, locale });
  const cf = input.counterfactual;
  const tagCf = (ctx: string | undefined) =>
    cf ? (ctx === undefined ? t.valueCounterfactual : `${ctx} · ${t.valueCounterfactual}`) : ctx;
  const unused = pvUnusedMw(input.pPvMw, input.pAvailableMw);
  const state = bessState(input.pBessMw);
  const takes = input.pPoiMw < -POWER_DEADBAND_MW;

  const sunContext = tagCf(unused > 0 ? t.valuePvUnused.replace("{mw}", q(unused, "MW", 1)) : undefined);
  const gridContext = tagCf(takes ? (cf ? t.valuePoiImportLosses : t.readOwnUse) : undefined);
  const batteryValue = cf
    ? t.valueBessOffline
    : state === "idle"
      ? t.readStandby
      : `${state === "charge" ? t.readStores : t.readDelivers} ${q(Math.abs(input.pBessMw), "MW", 1)}`;

  const optional = <K extends string>(key: K, v: string | undefined): Partial<Record<K, string>> =>
    v === undefined ? {} : ({ [key]: v } as Record<K, string>);

  return [
    { id: "sun", label: t.readSun, value: q(input.pPvMw, "MW", 1), ...optional("context", sunContext) },
    {
      id: "battery",
      label: t.readBattery,
      value: batteryValue,
      ...(cf ? { context: t.valueCounterfactual } : { socPct: input.socPct }),
    },
    {
      id: "grid",
      label: t.readGrid,
      value: `${takes ? t.readTakes : t.readDelivers} ${q(Math.abs(input.pPoiMw), "MW", 1)}`,
      ...optional("context", gridContext),
    },
    {
      id: "price",
      label: t.readPrice,
      value: q(input.priceEurPerMwh, "€/MWh", 2),
      ...(input.priceEurPerMwh < 0 ? { context: t.readNegativePrice } : {}),
    },
  ];
}

/**
 * The four readings of the main view (PRODUCT §3.6, §5) at the current time step, in plain words.
 * The battery carries its SoC inside the operating window (DESIGN §4). On the «Sin batería» side of
 * the comparator the sun and the grid come from the counterfactual series, the battery reads as
 * stopped, and every changed row says «contrafactual» so a cropped screenshot cannot pass it off as
 * plant operation.
 */
export function StoryValues({
  run,
  registry,
  step,
  compact = false,
}: {
  run: RunData;
  registry: Registry;
  step?: number;
  /** Phone layout: three readings on one line (the price is read on the chart's needle). */
  compact?: boolean;
}) {
  const storeStep = useRunStore((s) => s.step);
  const activeStep = step ?? storeStep;
  const t = useMessages();
  const locale = useLocale();
  const cf = useStoryStore(counterfactualActive);
  const socMin = registryNumber(registry, "bess.soc_min_pct");
  const socMax = registryNumber(registry, "bess.soc_max_pct");
  const readings = plainReadings(
    {
      pPvMw: valueAt(run, cf ? "pv_only_p_pv_mw" : "p_pv_mw", activeStep),
      pAvailableMw: valueAt(run, "p_pv_ac_available_mw", activeStep),
      pBessMw: valueAt(run, "p_bess_mw", activeStep),
      socPct: valueAt(run, "soc_pct", activeStep),
      pPoiMw: valueAt(run, cf ? "pv_only_p_poi_mw" : "p_poi_mw", activeStep),
      priceEurPerMwh: valueAt(run, "price_es_eur_per_mwh", activeStep),
      counterfactual: cf,
    },
    t,
    locale,
  );
  const shown = compact ? readings.filter((r) => r.id !== "price") : readings;
  return (
    <dl className={compact ? "values values--compact" : "values"} aria-label={t.valuesLabel}>
      {shown.map(({ id, label, value, context, socPct }) => (
        <div className="values__item" key={id}>
          <dt className="values__label">{label}</dt>
          <dd className="values__value">
            {value}
            {socPct !== undefined && (
              <>
                {" · "}
                {formatQuantity(socPct, "%", { digits: 0, locale })} <SocBar soc={socPct} min={socMin} max={socMax} />
              </>
            )}
            {context !== undefined && <span className="values__context">{context}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
