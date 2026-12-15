import { THIN_NBSP } from "@vega/units";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import type { EmsStrategyMetrics, RunEmsSummary } from "../data/run";
import { EmsPanel } from "./EmsPanel";

const strategy = (revenueEur: number): EmsStrategyMetrics => ({
  revenue_eur: revenueEur,
  cycle_cost_eur: 0,
  net_after_cycle_cost_eur: revenueEur,
  bess_charged_mwh: 0,
  bess_discharged_mwh: 0,
  bess_equivalent_cycles: 0,
  pv_curtailed_mwh: 0,
});

const ems: RunEmsSummary = {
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
function idleNote(path: string, summary: RunEmsSummary): string | null {
  const html = renderToStaticMarkup(
    <Router ssrPath={path}>
      <EmsPanel ems={summary} />
    </Router>,
  );
  return /<p class="cr-ems__note cr-ems__idle">(.*?)<\/p>/.exec(html)?.[1] ?? null;
}

const moving = (revenueEur: number): EmsStrategyMetrics => ({
  ...strategy(revenueEur),
  bess_charged_mwh: 368.4,
  bess_discharged_mwh: 324.2,
});

describe("EmsPanel idle-strategy note", () => {
  const rulesIdle: RunEmsSummary = {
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
    const allMove: RunEmsSummary = {
      ...ems,
      strategies: { fixed_rules: moving(12_000), predictive_mpc: moving(16_000), perfect_foresight: moving(27_104) },
    };
    expect(idleNote("/operacion", allMove)).toBeNull();
  });

  it("is absent for a strategy that charged without discharging", () => {
    const chargedOnly: RunEmsSummary = {
      ...rulesIdle,
      strategies: { ...rulesIdle.strategies, fixed_rules: { ...strategy(5000), bess_charged_mwh: 40 } },
    };
    expect(idleNote("/operacion", chargedOnly)).toBeNull();
  });
});

describe("EmsPanel leading figure (T17)", () => {
  const withMpc: RunEmsSummary = {
    ...ems,
    strategies: { ...ems.strategies, predictive_mpc: strategy(12_500) },
  };
  const html = (path: string, summary: RunEmsSummary) =>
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
    const out = html("/operacion", { ...ems, strategies: rest as unknown as RunEmsSummary["strategies"] });
    expect(out).toContain(`<p class="cr-ems__hero-figure">−1.733${THIN_NBSP}€</p>`);
    expect(out).toContain("reglas fijas");
  });

  it("draws one bar row per strategy", () => {
    expect([...html("/operacion", withMpc).matchAll(/class="cr-ems__bar-row"/g)]).toHaveLength(4);
  });
});
