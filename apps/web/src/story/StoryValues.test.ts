import { describe, expect, it } from "vitest";
import { messages } from "../i18n";
import { bessState, plainReadings, pvUnusedMw } from "./StoryValues";

describe("context of the main-view values (DESIGN §4)", () => {
  it("reads the BESS state with the project sign convention (p > 0 discharges)", () => {
    expect(bessState(12.5)).toBe("discharge");
    expect(bessState(-40)).toBe("charge");
    expect(bessState(0.01)).toBe("idle");
    expect(bessState(-0.01)).toBe("idle");
  });

  it("reports PV left unused only when it is more than rounding noise", () => {
    expect(pvUnusedMw(90, 110)).toBe(20);
    expect(pvUnusedMw(90, 90.01)).toBe(0);
    expect(pvUnusedMw(0, 0)).toBe(0);
  });
});

describe("plain readings of the tour (T13)", () => {
  const base = { pPvMw: 90, pAvailableMw: 90, pBessMw: 0, socPct: 50, pPoiMw: 90, priceEurPerMwh: 80, counterfactual: false };
  const read = (over: Partial<typeof base>, locale: "es" | "en" = "es") =>
    plainReadings({ ...base, ...over }, messages[locale], locale);
  const byId = (rs: ReturnType<typeof plainReadings>, id: string) => rs.find((r) => r.id === id);

  it("has exactly four readings: sun, battery, grid and price (the hour belongs to the needle)", () => {
    expect(read({}).map((r) => r.id)).toEqual(["sun", "battery", "grid", "price"]);
  });

  it("names what the battery does with a verb, never with a minus sign", () => {
    const charge = byId(read({ pBessMw: -96 }), "battery");
    expect(charge?.value).toMatch(/^guarda\s/);
    expect(charge?.value).not.toContain("−");
    expect(charge?.value).toContain("96");
    const discharge = byId(read({ pBessMw: 96 }), "battery");
    expect(discharge?.value).toMatch(/^entrega\s/);
    expect(byId(read({ pBessMw: 0 }), "battery")?.value).toBe("en espera");
    expect(byId(read({ pBessMw: -0.01 }), "battery")?.value).toBe("en espera");
  });

  it("speaks English with the same verbs", () => {
    expect(byId(read({ pBessMw: -96 }, "en"), "battery")?.value).toMatch(/^stores\s/);
    expect(byId(read({ pBessMw: 96 }, "en"), "battery")?.value).toMatch(/^delivers\s/);
    expect(byId(read({ pBessMw: 0 }, "en"), "battery")?.value).toBe("on standby");
  });

  it("reads the grid as delivering or taking, and says the intake is the plant's own use", () => {
    expect(byId(read({ pPoiMw: 95.4 }), "grid")?.value).toMatch(/^entrega\s/);
    expect(byId(read({ pPoiMw: 0 }), "grid")?.value).toMatch(/^entrega\s/);
    const takes = byId(read({ pPoiMw: -2.6 }), "grid");
    expect(takes?.value).toMatch(/^toma\s/);
    expect(takes?.value).not.toContain("−");
    expect(takes?.context).toBe("consumo propio");
    expect(byId(read({ pPoiMw: -0.01 }), "grid")?.value).toMatch(/^entrega\s/);
  });

  it("shows the sun's power and what is left unused only when it is more than noise", () => {
    expect(byId(read({ pPvMw: 90, pAvailableMw: 110 }), "sun")?.context).toContain("20");
    expect(byId(read({ pPvMw: 90, pAvailableMw: 90.01 }), "sun")?.context).toBeUndefined();
    expect(byId(read({ pPvMw: 0, pAvailableMw: 0 }), "sun")?.value).toContain("0");
  });

  it("shows the price with its sign, and says so when it is negative", () => {
    expect(byId(read({ priceEurPerMwh: 81.64 }), "price")?.context).toBeUndefined();
    expect(byId(read({ priceEurPerMwh: 0 }), "price")?.context).toBeUndefined();
    const negative = byId(read({ priceEurPerMwh: -0.39 }), "price");
    expect(negative?.value).toContain("−");
    expect(negative?.context).toBe("precio negativo");
  });

  it("without a battery, marks the changed readings as counterfactual and reads the battery as stopped", () => {
    const rs = read({ counterfactual: true, pBessMw: -96, pPoiMw: -2.6 });
    expect(byId(rs, "battery")?.value).toBe("Parada");
    expect(byId(rs, "battery")?.context).toBe("contrafactual");
    expect(byId(rs, "sun")?.context).toContain("contrafactual");
    expect(byId(rs, "grid")?.context).toContain("contrafactual");
  });

  it("writes no acronym of the equipment in any reading", () => {
    for (const locale of ["es", "en"] as const) {
      for (const over of [{}, { pBessMw: -96 }, { pBessMw: 96, pPoiMw: -1 }, { counterfactual: true }]) {
        const text = read(over, locale).map((r) => `${r.label} ${r.value} ${r.context ?? ""}`).join(" ");
        expect(text, locale).not.toMatch(/\b(FV|BESS|POI|PV)\b/);
      }
    }
  });
});
