import { describe, expect, it } from "vitest";
import { isCalendarDate, localDate, weekday } from "./localDate";

describe("days of the calendar", () => {
  it("tells the day of an instant where the plant is", () => {
    expect(localDate(new Date("2026-12-24T23:30:00Z"), "Europe/Madrid")).toBe("2026-12-25");
  });

  it("knows a day that does not exist", () => {
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2026-02-30")).toBe(false);
  });

  it("names the day of the week in each language, with a capital", () => {
    expect(weekday("2026-12-23", "es")).toBe("Miércoles");
    expect(weekday("2026-12-23", "en")).toBe("Wednesday");
  });
});
