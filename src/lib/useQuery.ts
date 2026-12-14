import { useCallback, useEffect, useState } from 'react';

type Query<T> = { data: T | null; loading: boolean; error: unknown };

export function useQuery<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<Query<T>>({ data: null, loading: true, error: null });

  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data, loading: false, error: null });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ data: null, loading: false, error });
    });
    return () => controller.abort();
  }, [load, version]);

  const reload = useCallback(() => setVersion(current => current + 1), []);
  const updateData = useCallback((update: (data: T) => T) => {
    setState(current => current.data === null ? current : { ...current, data: update(current.data) });
  }, []);
  return { ...state, reload, updateData };
}
