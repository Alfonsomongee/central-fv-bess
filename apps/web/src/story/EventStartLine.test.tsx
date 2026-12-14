import { THIN_NBSP } from "@vega/units";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import type { EventData } from "../data/event";
import { EventStartLine } from "./EventStartLine";

const line = (path: string, p0Mw: number): string =>
  renderToStaticMarkup(
    <Router ssrPath={path}>
      <EventStartLine event={{ manifest: { kpis: { bess_initial_power_mw: p0Mw } } } as unknown as EventData} />
    </Router>,
  ).replace(/<[^>]+>/g, "");

describe("EventStartLine", () => {
  it("says the battery delivers when its starting power is positive", () => {
    expect(line("/planta", 48)).toBe(`Antes del evento, la batería entrega 48,0${THIN_NBSP}MW`);
  });

  it("says it stores, without a minus sign, when the scenario starts charging", () => {
    expect(line("/planta", -30)).toBe(`Antes del evento, la batería guarda 30,0${THIN_NBSP}MW`);
    expect(line("/en/planta", -30)).toBe(`Before the event, the battery stores 30.0${THIN_NBSP}MW`);
  });
});
