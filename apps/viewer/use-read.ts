import { useEffect, useState } from 'react';
import { request } from './api.js';

export function useRead<T>(route: string | undefined, refresh: number | string = 0, retainOnError = false): { data?: T; error?: string; loading: boolean } {
  const [result, set] = useState<{ route: string; refresh: number | string; data?: T; error?: string }>();
  useEffect(() => {
    if (!route) return;
    let active = true;
    request<T>(route).then(data => { if (active) set({ route, refresh, data }); })
      .catch(e => {
        if (active) set(previous => ({
          route, refresh, error: e.message,
          data: retainOnError && previous?.route === route ? previous.data : undefined
        }));
      });
    return () => { active = false; };
  }, [route, refresh, retainOnError]);
  return result && result.route === route
    ? { data: result.data, error: result.error, loading: result.refresh !== refresh }
    : { loading: !!route };
}
