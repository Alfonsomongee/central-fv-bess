import { readFileSync } from "node:fs";
import { formatQuantity, THIN_NBSP } from "@vega/units";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import type { AddedValue, EmsComparison, EmsStrategy } from "@vega/schema/run-manifest";
import { parseManifest } from "../data/runManifest";
import { EmsPanel } from "./EmsPanel";

const strategy = (revenueEur: number): EmsStrategy => ({
  revenue_eur: revenueEur,
  cycle_cost_eur: 0,
  net_after_cycle_cost_eur: revenueEur,
  bess_charged_mwh: 0,
  bess_discharged_mwh: 0,
  bess_equivalent_cycles: 0,
  pv_curtailed_mwh: 0,
});

const ems: EmsComparison = {
  scope: "test",
  pv_actual_mwh: 0,
  pv_forecast_mwh: null,
  pv_only_revenue_eur: 10_000,
  forecast_error_cost_eur: null,
  strategies: { fixed_rules: strategy(8267), predictive_mpc: strategy(10_000), perfect_foresight: strategy(27_104) },
};

/** Text of the «added vs PV» column (fourth cell), one entry per strategy row. */
function deltaColumn(path: string): string[] {
  const html = renderToStaticMarkup(
    <Router ssrPath={path}>
      <EmsPanel ems={ems} />
    </Router>,
  );
  const rows = [...html.matchAll(/<tr><th scope="row">.*?<\/tr>/g)].map((m) => m[0]);
  return rows.map((row) => [...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)][2]?.[1] ?? "");
}

describe("EmsPanel added-vs-PV column", () => {
  it("writes one sign per figure, with the typographic minus (ES)", () => {
    expect(deltaColumn("/operacion")).toEqual(["—", `−1.733${THIN_NBSP}€`, `0${THIN_NBSP}€`, `+17.104${THIN_NBSP}€`]);
  });

  it("does the same in the English format of the site", () => {
    expect(deltaColumn("/en/operacion")).toEqual(["—", `−1,733${THIN_NBSP}€`, `0${THIN_NBSP}€`, `+17,104${THIN_NBSP}€`]);
  });
});

/** The note under the table, or null when the panel does not show one. */
function idleNote(path: string, summary: EmsComparison): string | null {
  const html = renderToStaticMarkup(
    <Router ssrPath={path}>
      <EmsPanel ems={summary} />
    </Router>,
  );
  return /<p class="cr-ems__note cr-ems__idle">(.*?)<\/p>/.exec(html)?.[1] ?? null;
}

const moving = (revenueEur: number): EmsStrategy => ({
  ...strategy(revenueEur),
  bess_charged_mwh: 368.4,
  bess_discharged_mwh: 324.2,
});

describe("EmsPanel idle-strategy note", () => {
  const rulesIdle: EmsComparison = {
    ...ems,
    strategies: { fixed_rules: strategy(8267), predictive_mpc: moving(16_000), perfect_foresight: moving(27_104) },
  };

  it("names the strategy that moved no energy and says what the gap is (ES, EN)", () => {
    expect(idleNote("/operacion", rulesIdle)).toBe(
      "Reglas fijas (umbral): la diferencia con solo FV es el consumo de los auxiliares de la batería.",
    );
    expect(idleNote("/en/operacion", rulesIdle)).toBe(
      "Fixed rules (threshold): the gap to PV only is the battery&#x27;s auxiliary consumption.",
    );
  });

  it("is absent when every strategy moves the battery", () => {
    const allMove: EmsComparison = {
      ...ems,
      strategies: { fixed_rules: moving(12_000), predictive_mpc: moving(16_000), perfect_foresight: moving(27_104) },
    };
    expect(idleNote("/operacion", allMove)).toBeNull();
  });

  it("is absent for a strategy that charged without discharging", () => {
    const chargedOnly: EmsComparison = {
      ...rulesIdle,
      strategies: { ...rulesIdle.strategies, fixed_rules: { ...strategy(5000), bess_charged_mwh: 40 } },
    };
    expect(idleNote("/operacion", chargedOnly)).toBeNull();
  });
});

describe("EmsPanel leading figure (T17)", () => {
  const withMpc: EmsComparison = {
    ...ems,
    strategies: { ...ems.strategies, predictive_mpc: strategy(12_500) },
  };
  const html = (path: string, summary: EmsComparison) =>
    renderToStaticMarkup(
      <Router ssrPath={path}>
        <EmsPanel ems={summary} />
      </Router>,
    );

  it("leads with the predictive strategy's gain over PV alone, one sign, typographic minus", () => {
    const out = html("/operacion", withMpc);
    expect(out).toContain(`<p class="cr-ems__hero-figure">+2.500${THIN_NBSP}€</p>`);
    expect(out).toContain("previsión del día anterior");
  });

  it("falls back to the fixed rules, with their own words and sign, when the run has no predictive strategy", () => {
    const rest = Object.fromEntries(Object.entries(ems.strategies).filter(([key]) => key !== "predictive_mpc"));
    const out = html("/operacion", { ...ems, strategies: rest as unknown as EmsComparison["strategies"] });
    expect(out).toContain(`<p class="cr-ems__hero-figure">−1.733${THIN_NBSP}€</p>`);
    expect(out).toContain("reglas fijas");
  });

  it("draws one bar row per strategy", () => {
    expect([...html("/operacion", withMpc).matchAll(/class="cr-ems__bar-row"/g)]).toHaveLength(4);
  });
});

const render = (path: string, summary: EmsComparison) =>
  renderToStaticMarkup(
    <Router ssrPath={path}>
      <EmsPanel ems={summary} />
    </Router>,
  );

describe("EmsPanel forecast error cost (A3)", () => {
  const withCost = (extra: Partial<EmsComparison>): EmsComparison => ({ ...ems, forecast_error_cost_eur: 1862.48, ...extra });
  const header = (html: string) => /data-forecast-cost="">(.*?)<\/span>/.exec(html)?.[1] ?? null;

  it("shows the cost after cycling when the run has it", () => {
    const html = render("/operacion", withCost({ forecast_error_net_eur: 1748.42 }));
    expect(header(html)).toBe(`Coste de error de previsión: 1.748${THIN_NBSP}€ (tras ciclado)`);
    expect(html).not.toContain("antes de calcularse");
  });

  it("falls back to the gross cost of an older run, and says so", () => {
    const html = render("/operacion", withCost({}));
    expect(header(html)).toBe(`Coste de error de previsión: 1.862${THIN_NBSP}€ (bruto)`);
    expect(html).toContain("antes de calcularse");
    expect(header(render("/en/operacion", withCost({})))).toBe(`Forecast error cost: 1,862${THIN_NBSP}€ (gross)`);
  });

  it("keeps a negative cost in sight and explains it with the charge left by each strategy", () => {
    const left = (soc: number): EmsStrategy => ({ ...strategy(12_000), final_soc_pct: soc });
    const html = render(
      "/operacion",
      withCost({
        forecast_error_net_eur: -35.2,
        strategies: { fixed_rules: left(20), predictive_mpc: left(14.6), perfect_foresight: left(20) },
      }),
    );
    expect(header(html)).toBe(`Coste de error de previsión: −35${THIN_NBSP}€ (tras ciclado)`);
    expect(html).toContain('data-testid="ems-negative-cost"');
    expect(html).toContain(`14,6${THIN_NBSP}%`);
    expect(render("/operacion", withCost({ forecast_error_net_eur: 35 }))).not.toContain("ems-negative-cost");
  });

  it("says nothing about a forecast that the run does not have", () => {
    expect(header(render("/operacion", ems))).toBeNull();
  });
});

describe("EmsPanel origin of the added revenue (C4, ADR 0042)", () => {
  const manifest = parseManifest(JSON.parse(readFileSync("public/runs/2026-05-26.manifest.json", "utf8")));
  const reference = manifest.ems as EmsComparison;
  const eur = (v: number) => formatQuantity(v, "€", { digits: 2, locale: "es", signDisplay: "exceptZero" });
  /** Rows of the table of origins, first cell included. */
  const origins = (html: string): string[][] => {
    const table = /<table[^>]*data-origin.*?<\/table>/.exec(html)?.[0] ?? "";
    return [...table.matchAll(/<tr>.*?<\/tr>/g)].map((row) => [...row[0].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => c[1] ?? ""));
  };
  const PARTS = ["discharge_sale_eur", "charge_opportunity_eur", "curtailment_avoided_eur", "auxiliaries_eur"] as const;

  it("prints the four items and a total that is their sum, to the cent, on the reference day", () => {
    const rows = origins(render("/operacion", reference));
    const strategies = [reference.strategies.fixed_rules, reference.strategies.perfect_foresight];
    expect(rows).toHaveLength(6);
    PARTS.forEach((part, i) => {
      expect(rows[i + 1]?.slice(1)).toEqual(strategies.map((s) => eur((s.added_value as AddedValue)[part])));
    });
    expect(rows[5]?.slice(1)).toEqual(
      strategies.map((s) => {
        const parts = s.added_value as AddedValue;
        const total = PARTS.reduce((sum, part) => sum + parts[part], 0);
        expect(total).toBeCloseTo(s.revenue_eur - reference.pv_only_revenue_eur, 6);
        return eur(total);
      }),
    );
  });

  it("tells the reference day in one sentence, with the sun that would have been lost", () => {
    const html = render("/operacion", reference);
    expect(html).toContain(`Con reglas fijas, la batería vende por 39.059${THIN_NBSP}€`);
    expect(html).toContain(`211,0${THIN_NBSP}MWh`);
  });

  it("does not speak of lost sun on a day without curtailment", () => {
    const added: AddedValue = {
      discharge_sale_eur: 900,
      charge_opportunity_eur: -500,
      curtailment_avoided_eur: 0,
      auxiliaries_eur: -100,
      total_eur: 300,
      curtailment_avoided_mwh: 0,
      auxiliaries_mwh: 1,
    };
    const part = (revenue: number): EmsStrategy => ({ ...moving(revenue), added_value: added });
    const html = render("/operacion", {
      ...ems,
      strategies: { fixed_rules: part(10_300), predictive_mpc: part(10_300), perfect_foresight: part(10_300) },
    });
    expect(html).toContain("Con la estrategia predictiva, la batería vende por");
    expect(html).not.toContain("se habrían recortado");
  });

  it("has no table for an older run, nor a sentence about a battery that did not move", () => {
    expect(origins(render("/operacion", ems))).toEqual([]);
    const still = { ...reference.strategies.fixed_rules, bess_charged_mwh: 0, bess_discharged_mwh: 0 };
    const html = render("/operacion", { ...reference, strategies: { ...reference.strategies, fixed_rules: still } });
    expect(html).not.toContain("la batería vende por");
    expect(origins(html)).toHaveLength(6);
  });
});
