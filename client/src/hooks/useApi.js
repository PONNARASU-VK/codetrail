import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

export function useApi(path, enabled = true) {
  const [state, setState] = useState({
    data: null,
    loading: enabled,
    error: null
  });

  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled || !path) return undefined;

    const controller = new AbortController();
    let retryTimer;
    let attempts = 0;

    const maxRetries = path.startsWith('/leaderboard') ? 3 : 0;

    setState((s) => ({
      ...s,
      loading: true,
      error: null
    }));

    const load = async () => {
      try {
        const data = await api(path, {
          signal: controller.signal
        });

        if (!controller.signal.aborted) {
          setState({
            data,
            loading: false,
            error: null
          });
        }

      } catch (error) {
        if (
          controller.signal.aborted ||
          error.name === 'AbortError'
        ) return;

        const retryable = [0, 408, 502, 503, 504]
          .includes(error.status);

        if (retryable && attempts < maxRetries) {
          attempts++;

          retryTimer = setTimeout(
            load,
            2000 * attempts
          );

          return;
        }

        setState((s) => ({
          ...s,
          loading: false,
          error
        }));
      }
    };

    load();

    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };

  }, [path, enabled, tick]);

  const reload = useCallback(
    () => setTick((t) => t + 1),
    []
  );

  return { ...state, reload };
}