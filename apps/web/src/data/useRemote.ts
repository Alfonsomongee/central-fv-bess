import { useCallback, useEffect, useState } from "react";

export type Remote<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly data: T }
  | { readonly status: "error" };

/**
 * Data that one part of a page reads for itself, so that its failure is its own (A17). `load` must keep
 * its identity between renders: a new one starts over.
 */
export function useRemote<T>(load: (signal: AbortSignal) => Promise<T>): Remote<T> & { readonly retry: () => void } {
  const [remote, setRemote] = useState<Remote<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setRemote({ status: "loading" });
    load(ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setRemote({ status: "ready", data });
      },
      () => {
        if (!ctrl.signal.aborted) setRemote({ status: "error" });
      },
    );
    return () => {
      ctrl.abort();
    };
  }, [load, attempt]);
  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);
  return { ...remote, retry };
}
