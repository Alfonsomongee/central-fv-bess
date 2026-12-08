import { describe, expect, it } from "vitest";
import { localeFromPath, messages } from "./index";

describe("i18n", () => {
  it("has the same keys in ES and EN (texts are added in both at once)", () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.es).sort());
    for (const value of [...Object.values(messages.es), ...Object.values(messages.en)]) {
      expect(value.trim()).not.toBe("");
    }
  });

  it("reads the locale from the /en prefix only", () => {
    expect(localeFromPath("/en")).toBe("en");
    expect(localeFromPath("/en/planta")).toBe("en");
    expect(localeFromPath("/planta")).toBe("es");
    expect(localeFromPath("/entrada")).toBe("es");
  });
});
