import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

// Loads data from the API. Returns { data, loading, error, reload }.
// While reloading (e.g. a filter changed) the OLD data stays visible, so the page does not flicker.
export function useApi(path, enabled = true) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled || !path) return undefined;
    const controller = new AbortController();           // cancels the request if the page changes
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path, { signal: controller.signal })
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((error) => { if (error.name !== 'AbortError') setState((s) => ({ ...s, loading: false, error })); });
    return () => controller.abort();
  }, [path, enabled, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
