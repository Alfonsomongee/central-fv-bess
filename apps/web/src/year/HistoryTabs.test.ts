import { describe, expect, it } from "vitest";
import { tabForKey } from "./HistoryTabs";

describe("tabForKey", () => {
  it("goes round with the arrows and to the ends with Home and End", () => {
    expect([tabForKey("anual", "ArrowRight"), tabForKey("diario", "ArrowRight")]).toEqual(["degradacion", "anual"]);
    expect([tabForKey("degradacion", "ArrowLeft"), tabForKey("anual", "ArrowLeft")]).toEqual(["anual", "diario"]);
    expect([tabForKey("degradacion", "Home"), tabForKey("degradacion", "End")]).toEqual(["anual", "diario"]);
  });

  it("leaves every other key alone", () => {
    for (const key of ["Tab", "Enter", " ", "ArrowDown", "toString"]) expect(tabForKey("anual", key)).toBeUndefined();
  });
});
