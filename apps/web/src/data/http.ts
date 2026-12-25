/**
 * Shared fetch layer with timeout, exponential retry on network/5xx errors, and in-flight
 * deduplication per URL. Never touches schemas or response parsers.
 */

export class HttpError extends Error {
  override name = "HttpError";
  readonly status: number;
  readonly url: string;

  constructor(status: number, url: string, label?: string) {
    super(`${label ?? url}: HTTP ${String(status)}`);
    this.status = status;
    this.url = url;
  }
}

export class TimeoutError extends Error {
  override name = "TimeoutError";
  readonly timeoutMs: number;
  readonly url: string;

  constructor(timeoutMs: number, url: string, label?: string) {
    super(`${label ?? url}: timeout after ${String(timeoutMs)} ms`);
    this.timeoutMs = timeoutMs;
    this.url = url;
  }
}

export interface FetchResilientOptions {
  readonly cache?: RequestCache | undefined;
  readonly headers?: HeadersInit | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly timeoutMs?: number | undefined;
  readonly retries?: number | undefined;
  readonly backoffMs?: number | undefined;
  readonly dedupe?: boolean | undefined;
  readonly label?: string | undefined;
}

class RetryableNetworkError extends Error {
  override name = "RetryableNetworkError";
  readonly causeError: unknown;

  constructor(causeError: unknown) {
    super(causeError instanceof Error ? causeError.message : String(causeError));
    this.causeError = causeError;
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;
/** The files of the scene are large: a slow connection has time for them, and one that hangs still ends. */
export const ASSET_WAIT_MS = 60_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_BACKOFF_MS = 250;
/** Turns of the event loop in which the timeout is counted. */
const TIMEOUT_TICKS = 10;

const inFlightJson = new Map<string, Promise<unknown>>();
const inFlightBuffer = new Map<string, Promise<ArrayBuffer>>();

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException) return err.name === "AbortError";
  return err instanceof Error && err.name === "AbortError";
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError());
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/**
 * Calls `onTimeout` after `ms` of a page that attends to its events. Time in which the main thread is blocked
 * (the first frames of the 3D scene without a graphics card take seconds) counts as one tick at most, so a
 * response that arrived meanwhile is read before the request is given up. Returns the cancellation.
 */
function startTimeout(ms: number, onTimeout: () => void): () => void {
  let left = TIMEOUT_TICKS;
  const tick = () => {
    left -= 1;
    if (left <= 0) onTimeout();
    else timer = setTimeout(tick, ms / TIMEOUT_TICKS);
  };
  let timer = setTimeout(tick, ms / TIMEOUT_TICKS);
  return () => {
    clearTimeout(timer);
  };
}

function isRetryableError(err: unknown): boolean {
  if (err instanceof RetryableNetworkError) return true;
  if (err instanceof HttpError) return err.status >= 500 && err.status < 600;
  return false;
}

async function runAttempt<T>(
  url: string,
  options: FetchResilientOptions | undefined,
  callerSignal: AbortSignal | undefined,
  parse: (res: Response) => Promise<T>,
): Promise<T> {
  if (callerSignal?.aborted) throw abortError();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ctrl = new AbortController();
  const timeoutState = { fired: false };

  const onCallerAbort = () => {
    ctrl.abort();
  };
  callerSignal?.addEventListener("abort", onCallerAbort, { once: true });

  const cancelTimeout = startTimeout(timeoutMs, () => {
    timeoutState.fired = true;
    ctrl.abort();
  });

  const init: RequestInit = { signal: ctrl.signal };
  if (options?.cache !== undefined) init.cache = options.cache;
  if (options?.headers !== undefined) init.headers = options.headers;

  try {
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch (err) {
      if (timeoutState.fired) throw new TimeoutError(timeoutMs, url, options?.label);
      if (isAbortError(err)) throw err;
      throw new RetryableNetworkError(err);
    }
    if (!res.ok) throw new HttpError(res.status, url, options?.label);
    return await parse(res);
  } catch (err) {
    if (timeoutState.fired && !(err instanceof TimeoutError)) {
      throw new TimeoutError(timeoutMs, url, options?.label);
    }
    throw err;
  } finally {
    cancelTimeout();
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

async function executeWithRetries<T>(
  url: string,
  options: FetchResilientOptions | undefined,
  callerSignal: AbortSignal | undefined,
  parse: (res: Response) => Promise<T>,
): Promise<T> {
  const maxRetries = Math.max(0, options?.retries ?? DEFAULT_RETRIES);
  const backoffMs = options?.backoffMs ?? DEFAULT_BACKOFF_MS;

  for (let attempt = 0; ; attempt++) {
    try {
      return await runAttempt(url, options, callerSignal, parse);
    } catch (err) {
      if (attempt >= maxRetries || !isRetryableError(err) || callerSignal?.aborted) {
        if (err instanceof RetryableNetworkError) {
          throw err.causeError instanceof Error ? err.causeError : new Error(err.message);
        }
        throw err;
      }
      await sleepWithSignal(backoffMs * 2 ** attempt, callerSignal);
    }
  }
}

function dedupeKey(url: string, cache?: RequestCache): string {
  return `${url}|${cache ?? ""}`;
}

export async function fetchJson<T = unknown>(url: string, options?: FetchResilientOptions): Promise<T> {
  if (options?.signal?.aborted) throw abortError();
  const dedupe = options?.dedupe ?? options?.headers === undefined;
  const parse = (res: Response) => res.json() as Promise<T>;

  if (!dedupe) {
    return executeWithRetries(url, options, options?.signal, parse);
  }

  const key = dedupeKey(url, options?.cache);
  let shared = inFlightJson.get(key) as Promise<T> | undefined;
  if (!shared) {
    shared = executeWithRetries(url, options, undefined, parse).finally(() => {
      inFlightJson.delete(key);
    });
    inFlightJson.set(key, shared);
  }
  return raceWithSignal(shared, options?.signal);
}

export async function fetchArrayBuffer(url: string, options?: FetchResilientOptions): Promise<ArrayBuffer> {
  if (options?.signal?.aborted) throw abortError();
  const dedupe = options?.dedupe ?? options?.headers === undefined;
  const parse = (res: Response) => res.arrayBuffer();

  if (!dedupe) {
    return executeWithRetries(url, options, options?.signal, parse);
  }

  const key = dedupeKey(url, options?.cache);
  let shared = inFlightBuffer.get(key);
  if (!shared) {
    shared = executeWithRetries(url, options, undefined, parse).finally(() => {
      inFlightBuffer.delete(key);
    });
    inFlightBuffer.set(key, shared);
  }
  return raceWithSignal(shared, options?.signal);
}
