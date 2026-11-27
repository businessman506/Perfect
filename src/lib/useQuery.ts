import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { toAppError, userMessage } from './errors';

/** Version counters per key; bumping one makes every screen using that key reload. */
const useVersions = create<{ v: Record<string, number>; bump: (keys: string[]) => void }>()((set) => ({
  v: {},
  bump: (keys) => set((s) => ({ v: { ...s.v, ...Object.fromEntries(keys.map((k) => [k, (s.v[k] ?? 0) + 1])) } })),
}));

export function invalidate(...keys: string[]) {
  useVersions.getState().bump(keys);
}

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: string | undefined;
  reload: () => Promise<void>;
}

/**
 * Minimal data loader with loading, error and reload states (spec section 10). Data from the
 * previous load stays visible while a reload runs, so screens don't flash empty.
 */
export function useQuery<T>(key: string, fn: () => Promise<T>, enabled = true): QueryState<T> {
  const version = useVersions((s) => s.v[key] ?? 0);
  const token = `${key}#${version}`;
  const [state, setState] = useState<{ token?: string; data?: T; error?: string }>({});
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  }, [fn]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fnRef.current().then(
      (data) => !cancelled && setState({ token, data }),
      (e: unknown) => !cancelled && setState((prev) => ({ token, data: prev.data, error: userMessage(toAppError(e)) })),
    );
    return () => {
      cancelled = true;
    };
  }, [token, enabled]);

  const reload = useCallback(async () => invalidate(key), [key]);
  return { data: state.data, loading: enabled && state.token !== token, error: state.token === token ? state.error : undefined, reload };
}
