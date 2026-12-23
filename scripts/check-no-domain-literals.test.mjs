import assert from "node:assert/strict";
import { test } from "node:test";
import { domainLiterals } from "./check-no-domain-literals.mjs";

const found = (line, file = "apps/web/src/view.tsx") => domainLiterals(line, file).map((hit) => hit.text);

test("a number with its unit", () => {
  assert.deepEqual(found('label: "120 MW"'), ["120 MW"]);
  assert.deepEqual(found("const text = `50,0 Hz`;"), ["50,0 Hz"]);
  assert.deepEqual(found('"lead": "Hasta 384 MWh cada noche"', "src/i18n/es.json"), ["384 MWh"]);
});

test("the ends of an axis written by hand, as the state of health had them (A19)", () => {
  assert.deepEqual(found("scales: { x: { time: false }, y: { range: [80, 102] } },"), ["range: [80, 102]"]);
  assert.deepEqual(found("soc: { range: [0, 100] },"), []);
  assert.deepEqual(found("y: { range: [0, max] },"), []);
});

test("a value given to the formatter as a number", () => {
  assert.deepEqual(found('formatQuantity(120, "MW", { digits: 0, locale })'), ["formatQuantity(120"]);
  assert.deepEqual(found("formatNumber(-4.5, { digits: 1, locale })"), ["formatNumber(-4.5"]);
  assert.deepEqual(found('formatQuantity(value, "MW", { digits: 0, locale })'), []);
});

test("a value given to a name that carries its unit", () => {
  assert.deepEqual(found("const ACCESS_CAPACITY_MW = 120;"), ["ACCESS_CAPACITY_MW = 120"]);
  assert.deepEqual(found("const plant = { accessMw: 120, p_poi_mw: 96.5 };"), ["accessMw: 120", "p_poi_mw: 96.5"]);
  assert.deepEqual(found("if (row.soc_pct > 90) return high;"), ["soc_pct > 90"]);
  assert.deepEqual(found("const empty = { pPoiMw: 0, socPct: 0 };"), []);
  assert.deepEqual(found("const totalMw = pvMw + bessMw;"), []);
  assert.deepEqual(found("const items = 12;"), []);
});

test("percentages and money in the texts", () => {
  assert.deepEqual(found('"body": "Pierde el 14 % de la energía"', "src/i18n/es.json"), ["14 %"]);
  assert.deepEqual(found('"body": "cuenta como 0 €"', "src/i18n/es.json"), []);
  assert.deepEqual(found('style={{ width: "50%" }}'), []);
});

test("recorded data of the tests may have values, but not a quantity in words", () => {
  assert.deepEqual(found("const row = { p_poi_mw: 96.5 };", "apps/web/src/data/run.test.ts"), []);
  assert.deepEqual(found("const row = { p_poi_mw: 96.5 };", "apps/web/e2e/liveRuns.ts"), []);
  assert.deepEqual(found('toHaveText("96,5 MW")', "apps/web/e2e/tour.spec.ts"), ["96,5 MW"]);
});

test("comments and justified lines are left out", () => {
  assert.deepEqual(found("// up to 120 MW"), []);
  assert.deepEqual(found("const IDLE_MWH = 0.05; // check-no-domain-literals: allow (drawn as nothing)"), []);
  assert.deepEqual(found("const IDLE_MWH = 0.05; // check-no-domain-literals: allow"), ["IDLE_MWH = 0.05"]);
});
