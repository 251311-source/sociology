import { useEffect, useState, useSyncExternalStore } from 'react';

export function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => matchMedia(q).matches,
    () => false,
  );
}

export type Size = 'wide' | 'mid' | 'narrow';
export function useSize(): Size {
  const wide = useMedia('(min-width: 1400px)');
  const mid = useMedia('(min-width: 1000px)');
  return wide ? 'wide' : mid ? 'mid' : 'narrow';
}

export function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}
