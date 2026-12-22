import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const repo = path.resolve(import.meta.dirname, "../../../..");
const guide = readFileSync(path.join(repo, "docs/LIVE_DATA.md"), "utf8");
const publication = path.join(repo, "engine/tests/fixtures/live_runs");
const LIVE_RUNS = "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/";

describe("docs/LIVE_DATA.md", () => {
  it("runs its JavaScript example against a publication", async () => {
    const example = /```js\r?\n([\s\S]*?)```/.exec(guide)?.[1] ?? "";
    expect(example).toContain(`"${LIVE_RUNS}"`);
    const printed: string[] = [];
    await vm.runInNewContext(`(async () => {${example}})()`, {
      console: { log: (line: string) => printed.push(line) },
      fetch: (url: string) =>
        Promise.resolve(
          new Response(readFileSync(path.join(publication, url.replace(LIVE_RUNS, "")))),
        ),
    });
    expect(printed.length).toBeGreaterThan(0);
    for (const line of printed) expect(line).toMatch(/^2026-12-\d\d: .* \d+\.\d % del óptimo$/);
  });
});
