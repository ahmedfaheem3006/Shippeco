import { useCallback, useEffect, useMemo, useState } from 'react'

/**
 * Loads `fetcher()` whenever it (or `refreshKey`) changes, or reload() is
 * called. Results only land from async callbacks and an answer for an older
 * request is dropped, so a slow response can never overwrite a newer one.
 * `loading` is derived (the last answer belongs to an older request), and the
 * previous data stays visible while a new request is in flight.
 *
 * Pass `null` as fetcher to stay idle (e.g. a search box below its minimum).
 */
export function useAsyncResource<T>(fetcher: (() => Promise<T>) | null, refreshKey?: unknown) {
  const [nonce, setNonce] = useState(0)
  // A new object per request: identity says which request an answer belongs to.
  const request = useMemo(() => (fetcher ? { fetcher, nonce, refreshKey } : null), [fetcher, nonce, refreshKey])
  const [result, setResult] = useState<{ request: object | null; data: T | null; error: unknown } | null>(null)

  useEffect(() => {
    if (!request) return
    let cancelled = false
    request.fetcher().then(
      (data) => { if (!cancelled) setResult({ request, data, error: null }) },
      (error: unknown) => { if (!cancelled) setResult((prev) => ({ request, data: prev?.data ?? null, error })) },
    )
    return () => { cancelled = true }
  }, [request])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  /** Replace the data locally (e.g. with the server's answer to an update). */
  const setData = useCallback((data: T) => setResult({ request, data, error: null }), [request])

  const loading = !!request && result?.request !== request
  return {
    data: result?.data ?? null,
    error: loading ? null : (result?.error ?? null),
    loading,
    reload,
    setData,
  }
}
