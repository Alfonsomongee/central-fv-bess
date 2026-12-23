import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchArrayBuffer, fetchJson, HttpError, TimeoutError } from "./http";

describe("resilient HTTP layer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("retries 5xx responses with backoff and resolves once upstream recovers", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("err1", { status: 503 }))
      .mockResolvedValueOnce(new Response("err2", { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await fetchJson<{ ok: boolean }>("/api/recover", { retries: 2, backoffMs: 1, dedupe: false });
    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("retries network rejections and recovers on the next attempt", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await fetchJson<{ ok: number }>("/api/net", { retries: 2, backoffMs: 1, dedupe: false });
    expect(data).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry 4xx HTTP errors", async () => {
    for (const status of [401, 404, 429]) {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("nope", { status }));
      vi.stubGlobal("fetch", fetchMock);
      await expect(
        fetchJson(`/api/err-${String(status)}`, { retries: 2, backoffMs: 1, label: "item", dedupe: false }),
      ).rejects.toThrow(new HttpError(status, `/api/err-${String(status)}`, "item"));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it("does not count the time in which the page was blocked: a response that arrived meanwhile is kept", async () => {
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const arrival = setTimeout(() => {
          resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
        }, 45);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(arrival);
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
    );
    const pending = fetchJson("/api/blocked", { timeoutMs: 40, dedupe: false });
    // The 3D scene draws a first frame of several seconds on a computer without a graphics card.
    const until = performance.now() + 80;
    while (performance.now() < until);
    await expect(pending).resolves.toEqual({ ok: true });
  });

  it("aborts with TimeoutError when the server exceeds timeoutMs without retrying", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchJson("/api/slow", { timeoutMs: 25, retries: 2, backoffMs: 1, label: "slow.json", dedupe: false }),
    ).rejects.toBeInstanceOf(TimeoutError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent JSON and ArrayBuffer requests while honoring per-caller AbortSignal", async () => {
    let resolveJson: (value: Response) => void = () => {};
    let resolveBuf: (value: Response) => void = () => {};
    const fetchMock = vi.fn<typeof fetch>((url) => {
      const urlStr = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
      if (urlStr.includes("buf")) {
        return new Promise<Response>((r) => {
          resolveBuf = r;
        });
      }
      return new Promise<Response>((r) => {
        resolveJson = r;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const ctrlA = new AbortController();
    const pJsonA = fetchJson<{ a: number }>("/api/shared.json", { signal: ctrlA.signal, retries: 0 });
    const pJsonB = fetchJson<{ a: number }>("/api/shared.json", { retries: 0 });

    const pBufA = fetchArrayBuffer("/api/shared.buf", { retries: 0 });
    const pBufB = fetchArrayBuffer("/api/shared.buf", { retries: 0 });

    expect(fetchMock).toHaveBeenCalledTimes(2);

    ctrlA.abort();
    await expect(pJsonA).rejects.toMatchObject({ name: "AbortError" });

    resolveJson(new Response(JSON.stringify({ a: 42 }), { status: 200 }));
    await expect(pJsonB).resolves.toEqual({ a: 42 });

    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
    resolveBuf(new Response(bytes, { status: 200 }));
    const [bufA, bufB] = await Promise.all([pBufA, pBufB]);
    expect(bufA.byteLength).toBe(4);
    expect(bufB.byteLength).toBe(4);
  });
});
