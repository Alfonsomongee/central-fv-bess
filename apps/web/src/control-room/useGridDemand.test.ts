import { afterEach, expect, it, vi } from "vitest";
import type { RunData } from "../data/run";
import { readGridDemand, type GridState } from "./useGridDemand";

afterEach(() => {
  vi.unstubAllGlobals();
});

const runOf = (date: string): RunData => {
  const start = Date.parse(`${date}T00:00:00Z`);
  return {
    steps: 2,
    timeUtc: [new Date(start), new Date(start + 15 * 60_000)],
    manifest: { date },
  } as unknown as RunData;
};

const demandOf = (date: string) => ({
  included: [
    {
      type: "Real",
      attributes: {
        values: [0, 5, 10].map((minute) => ({
          datetime: `${date}T00:${String(minute).padStart(2, "0")}:00Z`,
          value: 30_000,
        })),
      },
    },
  ],
});

it("a fast change of day never shows the demand of the day left behind (A15)", async () => {
  // The answers are held and given back in the wrong order, by a network that ignores the abort.
  const answers = new Map<string, (body: Response) => void>();
  vi.stubGlobal(
    "fetch",
    (url: string) =>
      new Promise<Response>((resolve) => {
        answers.set(new URL(url).searchParams.get("start_date")?.slice(0, 10) ?? "", resolve);
      }),
  );
  const answer = (date: string) => answers.get(date)?.(Response.json(demandOf(date)));
  const seen: GridState[] = [];
  const onState = (state: GridState) => seen.push(state);

  const leave = readGridDemand(runOf("2026-12-21"), onState);
  leave();
  readGridDemand(runOf("2026-12-22"), onState);
  answer("2026-12-22");
  await vi.waitFor(() => {
    expect(seen).toHaveLength(1);
  });
  answer("2026-12-21");
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(seen.map((s) => [s.status, s.demand?.date])).toEqual([["ready", "2026-12-22"]]);
});
