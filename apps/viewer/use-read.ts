import { useEffect, useState } from 'react';
import { request } from './api.js';

export function useRead<T>(route: string | undefined, refresh = 0): { data?: T; error?: string } {
  const [result, set] = useState<{ route: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!route) return;
    let active = true;
    request<T>(route).then(data => { if (active) set({ route, data }); })
      .catch(e => { if (active) set({ route, error: e.message }); });
    return () => { active = false; };
  }, [route, refresh]);
  return result?.route === route ? result ?? {} : {};
}
