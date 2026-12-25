import { readFile } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { parseRegistry } from "../data/registry";
import { parseRun, readRunParquet, type RunData } from "../data/run";
import { parseTopology } from "../data/topology";
import { SingleLineDiagram } from "./SingleLineDiagram";

const file = (path: string) => readFile(new URL(`../../public/${path}`, import.meta.url));
const json = async (path: string) => JSON.parse(String(await file(path))) as unknown;

const parquet = await file("runs/2026-05-26.parquet");
const rows = await readRunParquet(parquet.buffer.slice(parquet.byteOffset, parquet.byteOffset + parquet.byteLength));
const run = parseRun(await json("runs/2026-05-26.manifest.json"), rows);
const registry = parseRegistry(await json("registry/registry.json"));
const topology = parseTopology(await json("topology/topology.json"));

/** Text of the drawing at the first step of the day, with the given flags raised there. */
function drawing(raised: Partial<Record<keyof RunData["flags"], boolean[]>>): string {
  const html = renderToStaticMarkup(
    <Router ssrPath="/operacion">
      <SingleLineDiagram topology={topology} registry={registry} run={{ ...run, flags: { ...run.flags, ...raised } }} step={0} chosen={[]} onChoose={() => undefined} onPoint={() => undefined} />
    </Router>,
  );
  return /<svg class="sld__svg".*?<\/svg>/s.exec(html)?.[0].replace(/<[^>]+>/g, "") ?? "";
}

describe("alarms on the single-line diagram", () => {
  it("writes the priority beside the value, not only its colour", () => {
    expect(drawing({ bess_thermal_alarm: [false], poi_limit_active: [false] })).not.toMatch(/\[P\d\]/);
    expect(drawing({ bess_thermal_alarm: [true], poi_limit_active: [false] })).toMatch(/SoC \d+\s?% \[P1\]/);
    expect(drawing({ bess_thermal_alarm: [false], poi_limit_active: [true] })).toMatch(/MW \[P2\]/);
  });
});
