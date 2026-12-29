import { lazy, Suspense, useEffect, useState } from 'react';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppShell from './components/AppShell';
import RoleRoute from './components/RoleRoute';
import RoleHomePage from '@features/shared/RoleHomePage';
import RouteErrorPage from '@features/shared/RouteErrorPage';
import NotFoundPage from '@features/shared/NotFoundPage';
import { homeForRoles, type RoleId } from './config/roles';

const LoginPage = lazy(() => import('@features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('@features/auth/pages/RegisterPage'));
const ChangePasswordPage = lazy(() => import('@features/auth/pages/ChangePasswordPage'));
const ChecklistDigitalPage = lazy(() => import('@features/workshop/pages/ChecklistDigitalPage'));
const DriverFuelTicketsPage = lazy(() => import('@features/fuel/pages/DriverFuelTicketsPage'));
const GasStationDispatcherPage = lazy(() => import('@features/fuel/pages/GasStationDispatcherPage'));
const PendingFeedbackBanner = lazy(() => import('@features/trips/components/PendingFeedbackBanner'));
const RequestFormPage = lazy(() => import('@features/solicitudes/pages/RequestFormPage'));
const TripEvaluationPage = lazy(() => import('@features/trips/pages/TripEvaluationPage'));
const TeacherLiquidationPage = lazy(() => import('@features/compensations/pages/TeacherLiquidationPage'));
const TransportAuditPanelPage = lazy(() => import('@features/compensations/pages/TransportAuditPanelPage'));
const GerenciaPanelPage = lazy(() => import('@features/gerencia/pages/GerenciaPanelPage'));
const TransportPanelPage = lazy(() => import('@features/transport/pages/TransportPanelPage'));
const WorkshopPanelPage = lazy(() => import('@features/workshop/pages/WorkshopPanelPage'));
const SuppliesPage = lazy(() => import('@features/workshop/pages/SuppliesPage'));
const AgendaPage = lazy(() => import('@features/trips/pages/AgendaPage'));
const AuthorizePage = lazy(() => import('@features/solicitudes/pages/AuthorizePage'));
const ConductorTripsPage = lazy(() => import('@features/trips/pages/ConductorTripsPage'));
const ConductorRouteMapPage = lazy(() => import('@features/trips/pages/ConductorRouteMapPage'));
const UsersRolesPage = lazy(() =>
  import('@features/admin/pages/UsersRolesPage')
);
const AuditRequestsPage = lazy(() =>
  import('@features/admin/pages/AuditRequestsPage')
);
const MobilizationOverviewPage = lazy(() => import('@features/admin/pages/MobilizationOverviewPage'));
const DisponibilidadPage = lazy(() => import('@features/vehicles/pages/DisponibilidadPage'));
const FleetDriversPage = lazy(() => import('@features/vehicles/pages/FleetDriversPage'));
const FleetStatusPage = lazy(() => import('@features/vehicles/pages/FleetStatusPage'));
const FleetVehiclesPage = lazy(() => import('@features/vehicles/pages/FleetVehiclesPage'));
const FlujoPage = lazy(() => import('@features/solicitudes/pages/FlujoPage'));
const GasStationsPage = lazy(() => import('@features/fuel/pages/GasStationsPage'));
const MapPage = lazy(() => import('@features/trips/pages/MapPage'));
const ParticipantsPage = lazy(() => import('@features/solicitudes/pages/ParticipantsPage'));
const ReassignPage = lazy(() => import('@features/trips/pages/ReassignPage'));
const ReportsPage = lazy(() => import('@features/reports/pages/ReportsPage'));
const InstitutionalDocumentsPage = lazy(() => import('@features/documents/pages/InstitutionalDocumentsPage'));
const RateConfigurationPage = lazy(() => import('@features/admin/pages/RateConfigurationPage'));
const StudentInvitationsPage = lazy(() => import('@features/solicitudes/pages/StudentInvitationsPage'));
const ConductorNoveltyPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.ConductorNoveltyPage }))
);
const ConductorPaymentsPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.ConductorPaymentsPage }))
);
const ConductorVehiclePage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.ConductorVehiclePage }))
);
const DocumentsHistoryPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.DocumentsHistoryPage }))
);
const LubricantsPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.LubricantsPage }))
);
const MechanicHistoryPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.MechanicHistoryPage }))
);
const TripDetailPage = lazy(() =>
  import('@features/trips/pages/ConductorOpsPages').then((module) => ({ default: module.TripDetailPage }))
);

const allowRegister = import.meta.env.VITE_ALLOW_REGISTER === 'true';

function AppHome() {
  const { roleIds } = useAuth();
  return <Navigate to={homeForRoles(roleIds)} replace />;
}

function RoleAwareRedirect({
  destinations,
  priority = [
    'secretaria',
    'gerencia_administrativa',
    'responsable_facultad',
    'docente',
    'conductor',
    'mecanico',
    'estudiante',
  ],
}: {
  destinations: Partial<Record<RoleId, string>>;
  priority?: RoleId[];
}) {
  const { roleIds } = useAuth();
  const destination = priority.find(
    (role) => roleIds.includes(role) && destinations[role]
  );
  return <Navigate to={destination ? destinations[destination]! : homeForRoles(roleIds)} replace />;
}

function NewRequestRedirect() {
  return (
    <RoleAwareRedirect
      priority={['responsable_facultad', 'docente', 'secretaria', 'gerencia_administrativa', 'conductor', 'mecanico', 'estudiante']}
      destinations={{
        responsable_facultad: '/app/facultad/solicitar',
        docente: '/app/docente/solicitar',
      }}
    />
  );
}

function HomeOrLogin() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <AppHome /> : <LoginPage />;
}

function AppLayout() {
  const { isAuthenticated, user } = useAuth();
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    const onForbidden = () => setForbidden(true);
    window.addEventListener('app:forbidden', onForbidden);
    return () => window.removeEventListener('app:forbidden', onForbidden);
  }, []);

  return (
    <Suspense
      fallback={
        <div className="app-loading" role="status" aria-live="polite">
          Cargando pantalla…
        </div>
      }
    >
      {isAuthenticated && !user?.must_change_password && <PendingFeedbackBanner />}
      {forbidden && (
        <div className="alert alert-danger" role="alert">
          <span>No tienes permiso para completar esa acción.</span>
          <button type="button" onClick={() => setForbidden(false)} aria-label="Cerrar aviso">
            Cerrar
          </button>
        </div>
      )}
      <Outlet />
    </Suspense>
  );
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<AppLayout />} errorElement={<RouteErrorPage />}>
        <Route
          path="/"
          element={<HomeOrLogin />}
        />
        <Route
          path="/login"
          element={<HomeOrLogin />}
        />
        <Route
          path="/register"
          element={
            allowRegister ? <RegisterPage /> : <Navigate to="/login" replace />
          }
        />

        <Route path="/cambiar-contrasena" element={<ChangePasswordPage />} />

        <Route
          path="/app/conductor/en-ruta"
          element={
            <RoleRoute roles={['conductor']}>
              <ConductorRouteMapPage fullscreen />
            </RoleRoute>
          }
        />

        <Route
          path="/app"
          element={
            <RoleRoute
              roles={[
                'administrador',
                'secretaria',
                'conductor',
                'mecanico',
                'docente',
                'responsable_facultad',
                'gerencia_administrativa',
                'estudiante',
              ]}
            >
              <AppShell />
            </RoleRoute>
          }
        >
          <Route index element={<AppHome />} />
          <Route path="evaluar" element={<TripEvaluationPage />} />
          <Route path="solicitudes/nueva" element={<NewRequestRedirect />} />
          <Route
            path="solicitudes"
            element={
              <RoleAwareRedirect
                destinations={{
                  secretaria: '/app/secretaria/solicitudes',
                  responsable_facultad: '/app/facultad/solicitudes',
                  docente: '/app/docente/reportes',
                }}
              />
            }
          />
          <Route
            path="documentos"
            element={
              <RoleAwareRedirect
                destinations={{
                  secretaria: '/app/secretaria/documentos',
                  conductor: '/app/conductor/documentos',
                  mecanico: '/app/mecanico/documentos',
                  docente: '/app/docente/documentos',
                  responsable_facultad: '/app/facultad/documentos',
                  gerencia_administrativa: '/app/gerencia-administrativa/documentos',
                  estudiante: '/app/estudiante/documentos',
                }}
              />
            }
          />
          <Route
            path="secretaria/asignacion"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/asignar' }} />}
          />
          <Route
            path="admin/flota/choferes"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/flota/conductores' }} />}
          />
          <Route
            path="admin/flota/vehiculos"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/flota/vehiculos' }} />}
          />
          <Route
            path="admin/flota/disponibilidad"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/disponibilidad' }} />}
          />
          <Route
            path="admin/flota/gasolineras"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/gasolineras' }} />}
          />
          <Route
            path="operaciones/mapa"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/mapa' }} />}
          />
          <Route
            path="transporte/auditoria"
            element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/economico' }} />}
          />
          <Route
            path="conductor/ruta-guiada"
            element={<RoleAwareRedirect destinations={{ conductor: '/app/conductor/hoja-ruta' }} />}
          />
          <Route
            path="conductor/vales-combustible"
            element={
              <RoleAwareRedirect
                destinations={{
                  secretaria: '/app/secretaria/combustible/despacho',
                  conductor: '/app/conductor/combustible',
                }}
              />
            }
          />
          <Route
            path="mantenimiento"
            element={
              <RoleAwareRedirect
                destinations={{
                  secretaria: '/app/secretaria/taller',
                  mecanico: '/app/mecanico/ordenes',
                }}
              />
            }
          />
          <Route
            path="novedades"
            element={<RoleAwareRedirect destinations={{ conductor: '/app/conductor/novedades' }} />}
          />

          <Route
            path="secretaria"
            element={<RoleRoute roles={['secretaria']} />}
          >
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['secretaria']}
                  title="Panel de Secretaría"
                />
              }
            />
            <Route path="solicitudes" element={<TransportPanelPage />} />
            <Route path="consultar" element={<MobilizationOverviewPage />} />
            <Route path="asignar" element={<TransportPanelPage />} />
            <Route path="disponibilidad" element={<DisponibilidadPage />} />
            <Route path="flota/estado" element={<FleetStatusPage />} />
            <Route path="taller" element={<WorkshopPanelPage />} />
            <Route path="materiales" element={<SuppliesPage />} />
            <Route path="economico" element={<TransportAuditPanelPage />} />
            <Route path="liquidar" element={<TeacherLiquidationPage />} />
            <Route path="tarifas" element={<RateConfigurationPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="participantes" element={<ParticipantsPage />} />
            <Route path="autorizar" element={<AuthorizePage />} />
            <Route path="flujo" element={<FlujoPage />} />
            <Route path="agenda" element={<AgendaPage />} />
            <Route path="reasignar" element={<ReassignPage />} />
            <Route path="flota/conductores" element={<FleetDriversPage />} />
            <Route path="flota/vehiculos" element={<FleetVehiclesPage />} />
            <Route path="gasolineras" element={<GasStationsPage />} />
            <Route path="combustible" element={<DriverFuelTicketsPage />} />
            <Route
              path="combustible/despacho"
              element={<GasStationDispatcherPage />}
            />
            <Route path="combustible/emision" element={<DriverFuelTicketsPage />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="reportes" element={<ReportsPage />} />
            <Route path="inspeccion" element={<ChecklistDigitalPage />} />
          </Route>

          <Route
            path="administrador"
            element={<RoleRoute roles={['administrador']} />}
          >
            <Route index element={<Navigate to="usuarios" replace />} />
            <Route path="usuarios" element={<UsersRolesPage />} />
            <Route path="movilizaciones" element={<MobilizationOverviewPage />} />
          </Route>

          <Route
            path="administrador/auditoria"
            element={<RoleRoute roles={['administrador', 'secretaria']} />}
          >
            <Route index element={<AuditRequestsPage />} />
          </Route>

          <Route path="conductor" element={<RoleRoute roles={['conductor']} />}>
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['conductor']}
                  title="Panel del Conductor"
                />
              }
            />
            <Route path="combustible" element={<DriverFuelTicketsPage />} />
            <Route path="viajes" element={<ConductorTripsPage />} />
            <Route path="hoja-ruta" element={<ConductorRouteMapPage />} />
            <Route path="mapa" element={<ConductorRouteMapPage />} />
            <Route path="pagos" element={<ConductorPaymentsPage />} />
            <Route path="novedades" element={<ConductorNoveltyPage />} />
            <Route path="vehiculo" element={<ConductorVehiclePage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
          </Route>

          <Route path="mecanico" element={<RoleRoute roles={['mecanico']} />}>
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['mecanico']}
                  title="Panel de Mantenimiento"
                />
              }
            />
            <Route path="ordenes" element={<WorkshopPanelPage />} />
            <Route path="inspeccion" element={<ChecklistDigitalPage />} />
            <Route path="lubricantes" element={<LubricantsPage />} />
            <Route path="materiales" element={<SuppliesPage />} />
            <Route path="historial" element={<MechanicHistoryPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="reportes" element={<ReportsPage />} />
          </Route>

          <Route path="docente" element={<RoleRoute roles={['docente']} />}>
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['docente']}
                  title="Panel Docente"
                />
              }
            />
            <Route path="solicitar" element={<RequestFormPage />} />
            <Route path="liquidar" element={<TeacherLiquidationPage />} />
            <Route path="evaluar" element={<TripEvaluationPage />} />
            <Route path="participantes" element={<ParticipantsPage />} />
            <Route path="flujo" element={<FlujoPage />} />
            <Route path="seguimiento" element={<TripDetailPage />} />
            <Route path="historial" element={<DocumentsHistoryPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="reportes" element={<ReportsPage />} />
          </Route>

          <Route
            path="facultad"
            element={<RoleRoute roles={['responsable_facultad']} />}
          >
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['responsable_facultad']}
                  title="Panel de Facultad"
                />
              }
            />
            <Route path="solicitar" element={<RequestFormPage />} />
            <Route path="solicitudes" element={<DocumentsHistoryPage />} />
            <Route path="seguimiento" element={<FlujoPage />} />
            <Route path="historial" element={<DocumentsHistoryPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="reportes" element={<ReportsPage />} />
          </Route>

          <Route
            path="gerencia-administrativa"
            element={<RoleRoute roles={['gerencia_administrativa']} />}
          >
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['gerencia_administrativa']}
                  title="Panel Gerencia Administrativa"
                />
              }
            />
            <Route path="pendientes" element={<GerenciaPanelPage />} />
            <Route path="historial" element={<DocumentsHistoryPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="reportes" element={<ReportsPage />} />
          </Route>

          <Route
            path="estudiante"
            element={<RoleRoute roles={['estudiante']} />}
          >
            <Route
              index
              element={
                <RoleHomePage
                  focusRoles={['estudiante']}
                  title="Panel Estudiante"
                />
              }
            />
            <Route path="evaluar" element={<TripEvaluationPage />} />
            <Route path="invitaciones" element={<StudentInvitationsPage />} />
            <Route path="flujo" element={<FlujoPage />} />
            <Route path="detalle" element={<TripDetailPage />} />
            <Route path="historial" element={<DocumentsHistoryPage />} />
            <Route path="documentos" element={<InstitutionalDocumentsPage />} />
            <Route path="mapa" element={<MapPage />} />
          </Route>
        </Route>

        <Route path="/dashboard" element={<Navigate to="/app" replace />} />
        <Route path="/solicitar" element={<NewRequestRedirect />} />
        <Route
          path="/gerencia"
          element={<Navigate to="/app/gerencia-administrativa/pendientes" replace />}
        />
        <Route path="/transporte" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/asignar' }} />} />
        <Route path="/transporte/panel" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/asignar' }} />} />
        <Route path="/transporte/disponibilidad" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/disponibilidad' }} />} />
        <Route
          path="/transporte/vales-combustible"
          element={
            <RoleAwareRedirect
              destinations={{
                secretaria: '/app/secretaria/combustible/despacho',
                conductor: '/app/conductor/combustible',
              }}
            />
          }
        />
        <Route path="/transporte/liquidaciones-auditoria" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/economico' }} />} />
        <Route path="/transporte/vehiculos" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/flota/vehiculos' }} />} />
        <Route
          path="/transporte/taller"
          element={
            <RoleAwareRedirect
              destinations={{
                secretaria: '/app/secretaria/taller',
                mecanico: '/app/mecanico/ordenes',
              }}
            />
          }
        />
        <Route path="/transporte/flota/estado" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/flota/estado' }} />} />
        <Route
          path="/transporte/insumos"
          element={
            <RoleAwareRedirect
              destinations={{
                secretaria: '/app/secretaria/taller',
                mecanico: '/app/mecanico/lubricantes',
              }}
            />
          }
        />
        <Route
          path="/transporte/historial-documentos"
          element={
            <RoleAwareRedirect
              destinations={{
                secretaria: '/app/secretaria/documentos',
                conductor: '/app/conductor/documentos',
                mecanico: '/app/mecanico/documentos',
                docente: '/app/docente/documentos',
                responsable_facultad: '/app/facultad/documentos',
                gerencia_administrativa: '/app/gerencia-administrativa/documentos',
                estudiante: '/app/estudiante/documentos',
              }}
            />
          }
        />
        <Route path="/agenda" element={<RoleAwareRedirect destinations={{ secretaria: '/app/secretaria/agenda' }} />} />
        <Route
          path="/taller"
          element={<Navigate to="/app/mecanico/ordenes" replace />}
        />
        <Route
          path="/mis-vales"
          element={<Navigate to="/app/conductor/combustible" replace />}
        />
        <Route
          path="/liquidar"
          element={<Navigate to="/app/docente/liquidar" replace />}
        />
        <Route
          path="/auditar-liquidaciones"
          element={<Navigate to="/app/secretaria/economico" replace />}
        />
        <Route
          path="/inspeccion"
          element={<Navigate to="/app/mecanico/inspeccion" replace />}
        />
        <Route path="*" element={<NotFoundPage />} />
    </Route>
  )
);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
