import React, { useEffect, useState } from 'react';
import {
  Power,
  Shield,
  FileText,
  Car,
  CheckSquare,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import Skeleton from '@/components/Skeleton';

type DashboardData = {
  title: string;
  subtitle: string;
  kpis: Array<{
    key: string;
    label: string;
    value: number | string;
    tone: 'ok' | 'warn' | 'danger' | 'info';
    href?: string;
    hint?: string;
  }>;
  queue: Array<{
    key: string;
    label: string;
    value: number;
    href: string;
    hint?: string;
  }>;
};

const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(true);

  useEffect(() => {
    let ignore = false;
    api
      .get('/dashboard/metrics')
      .then(({ data }) => {
        if (!ignore) {
          setDashData(data);
        }
      })
      .catch((err) => {
        console.error('Error al cargar métricas del dashboard:', err);
      })
      .finally(() => {
        if (!ignore) setLoadingMetrics(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  return (
    <div className="glass-panel dashboard-container mx-auto">
      <header className="dashboard-header" style={{ alignItems: 'center' }}>
        <div className="dashboard-title-group">
          <h1>Panel de Control</h1>
          <p>
            Bienvenido de vuelta, {user?.first_name} {user?.last_name}
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="btn btn-secondary"
          style={{
            width: 'auto',
            padding: '10px 20px',
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            margin: '4px 0',
          }}
        >
          <Power size={18} />
          <span>Cerrar Sesión</span>
        </button>
      </header>

      {/* Hero Metric Banner Card */}
      <div className="mb-8">
        <HeroMetricCard
          headline="Bienvenido al Sistema de Gestión Vehicular"
          author={`${user?.first_name || ''} ${user?.last_name || ''} · ${user?.role?.name || 'Usuario'} · ${user?.faculty_institution || 'ULEAM'}`}
          tag={{
            icon: <Shield size={13} />,
            label: `Rol: ${user?.role?.name || 'Usuario'}`,
          }}
          metricValue={
            dashData?.kpis?.[0]
              ? String(dashData.kpis[0].value)
              : (loadingMetrics ? '...' : '0')
          }
          metricLabel={dashData?.kpis?.[0]?.label.toUpperCase() || 'TAREAS PENDIENTES'}
          gradientClass="from-slate-900 via-slate-900 to-slate-800"
        />
      </div>

      <h2
        style={{
          fontSize: '18px',
          fontWeight: 600,
          color: 'var(--color-primary)',
          marginBottom: '16px',
          textAlign: 'left',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <span
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: 'var(--color-primary)',
          }}
        ></span>
        Métricas del Sistema
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {dashData?.kpis && dashData.kpis.length > 0 ? (
          dashData.kpis.slice(1).map((kpi) => (
            <StatCard
              key={kpi.key}
              label={kpi.label}
              value={kpi.value}
              hint={kpi.hint || 'Actualizado en tiempo real'}
              tone={kpi.tone || 'info'}
              href={kpi.href}
            />
          ))
        ) : loadingMetrics ? (
          <Skeleton className="col-span-full" label="Cargando métricas…" cards={4} rows={0} />
        ) : (
          <>
            <StatCard
              label="Solicitudes"
              value={0}
              hint="En espera de atención"
              icon={<FileText size={16} />}
              tone="info"
              href="/app/solicitudes"
            />
            <StatCard
              label="Vehículos"
              value={0}
              hint="Operativos en flota"
              icon={<Car size={16} />}
              tone="ok"
              href="/app/flota/vehiculos"
            />
            <StatCard
              label="Órdenes de Trabajo"
              value={0}
              hint="En taller y mantenimiento"
              icon={<CheckSquare size={16} />}
              tone="neutral"
              href="/app/mantenimiento"
            />
            <StatCard
              label="Alertas Operativas"
              value={0}
              hint="Novedades activas"
              icon={<AlertTriangle size={16} />}
              tone="warn"
              href="/app/novedades"
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
