import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';
import { AlertsContext, type AlertItem } from './AlertsContext';

interface AlertsPayload {
  alerts?: AlertItem[];
  unread_count?: number;
  important_unread_count?: number;
}

export const AlertsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [importantUnreadCount, setImportantUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const alertsRef = useRef<AlertItem[]>([]);
  const firstLoad = useRef(true);
  const requestPending = useRef(false);
  const refreshQueued = useRef(false);
  const lastRequestAt = useRef(0);

  const applyPayload = useCallback((data: AlertsPayload | null) => {
    const nextAlerts = data?.alerts ?? [];
    alertsRef.current = nextAlerts;
    setAlerts(nextAlerts);
    setUnreadCount(data?.unread_count ?? 0);
    setImportantUnreadCount(data?.important_unread_count ?? 0);
  }, []);

  const fetchAlerts = useCallback(function pullAlerts(silent = false, force = false) {
    if (requestPending.current) {
      if (force) refreshQueued.current = true;
      return;
    }
    // Agrupar eventos de foco y navegación; una actualización explícita conserva prioridad.
    if (silent && !force && Date.now() - lastRequestAt.current < 10000) return;
    requestPending.current = true;
    lastRequestAt.current = Date.now();
    if (!silent) setLoading(true);
    api
      .get('/alertas')
      .then(({ data }) => applyPayload(data))
      .catch(() => { /* Conservar los avisos conocidos ante un fallo temporal. */ })
      .finally(() => {
        requestPending.current = false;
        if (!silent) setLoading(false);
        if (refreshQueued.current) {
          refreshQueued.current = false;
          pullAlerts(true, true);
        }
      });
  }, [applyPayload]);

  useEffect(() => {
    fetchAlerts(!firstLoad.current);
    firstLoad.current = false;
  }, [fetchAlerts, location.pathname]);

  useEffect(() => {
    const timer = window.setInterval(() => fetchAlerts(true), 20000);
    const onFocus = () => fetchAlerts(true);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchAlerts]);

  const refresh = useCallback(() => fetchAlerts(true, true), [fetchAlerts]);

  const markRead = useCallback(async (id: number) => {
    const target = alertsRef.current.find((a) => a.id === id);
    if (!target || target.read) return;

    setAlerts((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, read: true } : a));
      alertsRef.current = next;
      return next;
    });
    setUnreadCount((c) => Math.max(0, c - 1));
    if (target.severity === 'alta') {
      setImportantUnreadCount((c) => Math.max(0, c - 1));
    }

    try {
      await api.post(`/alertas/${id}/leida`);
    } catch {
      fetchAlerts(true, true);
    }
  }, [fetchAlerts]);

  const value = useMemo(
    () => ({
      alerts,
      unreadCount,
      importantUnreadCount,
      loading,
      refresh,
      markRead,
    }),
    [alerts, unreadCount, importantUnreadCount, loading, refresh, markRead]
  );

  return (
    <AlertsContext.Provider value={value}>
      {children}
    </AlertsContext.Provider>
  );
};
