import { describe, expect, it } from "vitest";
import { formatNumber, formatQuantity, printedSign, THIN_NBSP } from "./index";

const NBSP = THIN_NBSP;
const MINUS = "−";

describe("formatQuantity", () => {
  it("uses a decimal comma in Spanish and a decimal point in English", () => {
    expect(formatQuantity(1.5, "MW", { digits: 1, locale: "es" })).toBe(`1,5${NBSP}MW`);
    expect(formatQuantity(1.5, "MW", { digits: 1, locale: "en" })).toBe(`1.5${NBSP}MW`);
  });

  it("uses a typographic minus sign for negative values", () => {
    expect(formatQuantity(-2, "€/MWh", { digits: 0, locale: "es" })).toBe(`${MINUS}2${NBSP}€/MWh`);
  });

  it("writes the units of the air: wind and dust", () => {
    expect(formatQuantity(3.26, "m/s", { digits: 1, locale: "es" })).toBe(`3,3${NBSP}m/s`);
    expect(formatQuantity(12, "µg/m³", { digits: 0, locale: "es" })).toBe(`12${NBSP}µg/m³`);
  });

  it("rounds to the requested digits", () => {
    expect(formatQuantity(0.987_65, "pu", { digits: 3, locale: "en" })).toBe(`0.988${NBSP}pu`);
  });

  it("rejects non-finite values instead of printing NaN", () => {
    expect(() => formatQuantity(Number.NaN, "MW", { digits: 0, locale: "es" })).toThrow(RangeError);
  });
});

describe("formatNumber", () => {
  it("formats without a unit, with the same separators as formatQuantity", () => {
    expect(formatNumber(1234.5, { digits: 1, locale: "es" })).toBe(formatQuantity(1234.5, "MW", { digits: 1, locale: "es" }).replace(`${NBSP}MW`, ""));
    expect(formatNumber(-3, { digits: 0, locale: "en" })).toBe(`${MINUS}3`);
  });

  it("can show the sign of a difference, but not on a zero", () => {
    const signed = { digits: 0, locale: "es", signDisplay: "exceptZero" } as const;
    expect(formatNumber(1733, signed)).toBe("+1.733");
    expect(formatNumber(-1733, signed)).toBe(`${MINUS}1.733`);
    expect(formatNumber(-0.39, signed)).toBe("0");
    expect(formatNumber(0.39, signed)).toBe("0");
  });

  it("never prints a negative zero", () => {
    expect(formatNumber(-0.39, { digits: 0, locale: "es" })).toBe("0");
    expect(formatQuantity(-0.04, "MW", { digits: 1, locale: "en" })).toBe(`0.0${NBSP}MW`);
  });
});

describe("printedSign", () => {
  it("is the sign of what is printed with those digits", () => {
    for (const value of [0, 0.04, -0.04, 0.049, 0.051, -0.051, 0.4, -12]) {
      for (const digits of [0, 1, 2]) {
        const printed = Number(formatNumber(value, { digits, locale: "en" }).replace(MINUS, "-"));
        expect(printedSign(value, digits) === Math.sign(printed), `${String(value)} with ${String(digits)}`).toBe(true);
      }
    }
  });
});
