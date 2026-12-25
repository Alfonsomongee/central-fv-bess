import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { DayTabs } from "./DayTabs";

const names = (today: string) => {
  const html = renderToStaticMarkup(
    <Router ssrPath="/operacion"><DayTabs
      dates={{ observed: "2026-12-22", today: "2026-12-23", scheduled: "2026-12-24", extreme: "2026-05-26" }}
      archivedDate={null}
      today={today}
      pressed="today"
      onChoose={() => undefined}
    /></Router>,
  );
  return [...html.matchAll(/cr-day-tab__name">([^<]+)</g)].map((m) => m[1]);
};

describe("the days of «Hoy»", () => {
  it("go by yesterday, today and tomorrow while that is what they are", () => {
    expect(names("2026-12-23")).toEqual(["Ayer", "Hoy", "Mañana", "El día del recorrido"]);
  });

  it("never call today a day that has gone: an old publication shows the name of each day", () => {
    expect(names("2026-12-25")).toEqual(["Martes", "Miércoles", "Ayer", "El día del recorrido"]);
  });
});
