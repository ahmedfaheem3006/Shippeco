/**
 * «تحديث كل البوليصات من DHL» — page state only. The Backend chooses the
 * shipments, its worker asks DHL (the browser never does) and the automatic
 * 15-minute sweep runs without this page. While a run is open the page polls
 * its progress (display only); a run this page watched is announced once when
 * it ends, and the page is refreshed (counters, list).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { shipmentTrackingService, type StartUpdateAllResult, type UpdateAllRun, type UpdateAllStatus } from '../../services/shipmentTracking.service';

export const UPDATE_ALL_POLL_MS = 4_000;

export function useUpdateAll({ refreshKey = 0, onChanged }: { refreshKey?: number; onChanged: () => void }) {
  const [status, setStatus] = useState<UpdateAllStatus | null>(null);
  const [finished, setFinished] = useState<UpdateAllRun | null>(null);
  /** The run this page watched while it was open: only its end is announced. */
  const watched = useRef<number | null>(null);
  const changed = useRef(onChanged);
  useEffect(() => { changed.current = onChanged; }, [onChanged]);

  const apply = useCallback((s: UpdateAllStatus) => {
    setStatus(s);
    const run = s.run;
    if (!run) return;
    if (run.status === 'running' || run.status === 'paused') {
      if (watched.current !== run.id) setFinished(null);
      watched.current = run.id;
      return;
    }
    if (watched.current === run.id) {
      watched.current = null;
      if (run.status === 'completed') setFinished(run);
      changed.current();
    }
  }, []);

  const load = useCallback(() => shipmentTrackingService.updateAllStatus().then(apply, () => undefined), [apply]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  const open = status?.run?.status === 'running' || status?.run?.status === 'paused';
  useEffect(() => {
    if (!open) return undefined;
    const t = window.setInterval(() => void load(), UPDATE_ALL_POLL_MS);
    return () => window.clearInterval(t);
  }, [open, load]);

  const busy = useRef(false);
  const start = useCallback(async (): Promise<StartUpdateAllResult | null> => {
    if (busy.current) return null; // double click: one request
    busy.current = true;
    try {
      const r = await shipmentTrackingService.startUpdateAll();
      apply(r.status);
      return r;
    } finally {
      busy.current = false;
    }
  }, [apply]);

  return { status, finished, dismiss: () => setFinished(null), start, reload: load, running: open };
}
