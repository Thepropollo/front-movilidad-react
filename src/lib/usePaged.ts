import { useCallback, useEffect, useState } from 'react';

/** Carga una respuesta y la repite cuando cambia `fetcher` (memorizarlo con useCallback) o al llamar reload. */
export function useFetch<T>(fetcher: () => Promise<{ data: T }>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [settled, setSettled] = useState<{ fetcher: typeof fetcher; version: number } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let ignore = false;
    fetcher()
      .then((response) => {
        if (ignore) return;
        setData(response.data);
        setFailed(false);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      })
      .finally(() => {
        if (!ignore) { setLoading(false); setSettled({ fetcher, version }); }
      });
    return () => {
      ignore = true;
    };
  }, [fetcher, version]);

  const reload = useCallback(() => {
    setLoading(true);
    setVersion((v) => v + 1);
  }, []);

  const pending = loading || settled?.fetcher !== fetcher || settled?.version !== version;
  return { data, loading: pending, failed: !pending && failed, reload };
}

/** Paginado en pantalla para listas acotadas que ya se necesitan completas (totales, desplegables). */
export function usePaged<T>(items: T[], perPage = 10) {
  // Si la lista cambia de tamaño (filtro, alta, baja) se vuelve a la primera página.
  const [state, setState] = useState({ page: 1, total: items.length });
  const lastPage = Math.max(1, Math.ceil(items.length / perPage));
  const current = state.total === items.length ? Math.min(state.page, lastPage) : 1;
  const setPage = (page: number) => setState({ page, total: items.length });
  const start = (current - 1) * perPage;
  const rows = items.slice(start, start + perPage);
  const meta = {
    current_page: current,
    last_page: lastPage,
    per_page: perPage,
    total: items.length,
    from: rows.length ? start + 1 : null,
    to: rows.length ? start + rows.length : null,
  };

  return { rows, meta, setPage };
}
