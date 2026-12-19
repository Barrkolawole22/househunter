"use client";

import { useEffect, useState, useCallback } from "react";
import { idbGet, idbSet } from "./indexeddb";

/**
 * Thrown (into the nearest error.tsx) when a page's data can't be loaded at all.
 * error.tsx recognises it by name and shows "couldn't load" instead of "something
 * broke", with a Try again button that refetches.
 */
export class LoadError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "LoadError";
  }
}

export interface CachedDataOptions {
  /**
   * Checks the shape of what came back. Data that fails it is treated as a failed
   * load, and a cached copy that fails it is thrown away. That matters after an
   * update: a copy cached by the previous version can have an older shape, and
   * rendering it used to crash the page with a TypeError.
   */
  validate?: (data: unknown) => boolean;
  /**
   * What to do when the load fails and there's nothing cached to show:
   *  - "throw" (default): hand the error to the page's error boundary, so the user
   *    sees a message and a Try again button. Before, the page sat on its loading
   *    skeleton forever.
   *  - "return": leave it to the caller, through the returned `error`. For
   *    secondary data (a badge, a side panel) whose failure shouldn't blank the page.
   */
  onError?: "throw" | "return";
}

/**
 * Stale-while-revalidate data hook: on mount, immediately renders any
 * cached value from IndexedDB (no blank screen), then calls `fetcher`
 * in the background and updates both state and the cache.
 */
export function useCachedData<T>(cacheKey: string, fetcher: () => Promise<T>, options: CachedDataOptions = {}) {
  const { validate, onError = "throw" } = options;
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(() => {
    setIsLoading(true);
    fetcher()
      .then((fresh) => {
        if (validate && !validate(fresh)) {
          throw new LoadError("The server sent something this page didn't expect.");
        }
        setData(fresh);
        setError(null);
        idbSet(cacheKey, fresh);
      })
      // The original error is kept (an ApiError keeps its status, so a page can tell
      // a 404 from a network failure); it's wrapped in LoadError only when thrown.
      .catch((err) => setError(err instanceof Error ? err : new Error(String(err))))
      .finally(() => setIsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    let cancelled = false;
    idbGet<T>(cacheKey).then((cached) => {
      if (cancelled) return;
      if (cached !== null && (!validate || validate(cached))) {
        setData(cached);
        setIsLoading(false);
      }
    });
    // Intentional: this is a stale-while-revalidate hook, so kicking off
    // the background refresh from the mount effect is the desired behavior.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  // Nothing to show and the load failed: let error.tsx handle it. A failure while a
  // cached copy is on screen is not thrown; the page keeps showing the cached copy.
  if (onError === "throw" && error && data === null) {
    throw error instanceof LoadError ? error : new LoadError(error.message, error);
  }

  return { data, isLoading: isLoading && data === null, error, refresh };
}

/** Shape checks for `validate`, kept loose on purpose: they catch the wrong kind of
 *  value (an error object where a list should be), not every field. */
export const isList = (d: unknown) => Array.isArray(d);
export const isObjectWith =
  (...keys: string[]) =>
  (d: unknown) =>
    typeof d === "object" && d !== null && keys.every((k) => k in (d as Record<string, unknown>));
export const orNull = (check: (d: unknown) => boolean) => (d: unknown) => d === null || check(d);
