import { describe, expect, it } from "vitest";
import { formatQuantity } from "./index";

const NBSP = " ";
const MINUS = "−";

describe("formatQuantity", () => {
  it("uses a decimal comma in Spanish and a decimal point in English", () => {
    expect(formatQuantity(1.5, "MW", { digits: 1, locale: "es" })).toBe(`1,5${NBSP}MW`);
    expect(formatQuantity(1.5, "MW", { digits: 1, locale: "en" })).toBe(`1.5${NBSP}MW`);
  });

  it("uses a typographic minus sign for negative values", () => {
    expect(formatQuantity(-2, "€/MWh", { digits: 0, locale: "es" })).toBe(`${MINUS}2${NBSP}€/MWh`);
  });

  it("rounds to the requested digits", () => {
    expect(formatQuantity(0.987_65, "pu", { digits: 3, locale: "en" })).toBe(`0.988${NBSP}pu`);
  });

  it("rejects non-finite values instead of printing NaN", () => {
    expect(() => formatQuantity(Number.NaN, "MW", { digits: 0, locale: "es" })).toThrow(RangeError);
  });
});
