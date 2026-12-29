import UserEditModal from '../components/UserEditModal';
import { useFetch } from '@/lib/usePaged';
import Pagination from '@/components/Pagination';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { HeroMetricCard } from '@/components/Cards';
import { useAuth } from '@/context/AuthContext';
import { adminApi, type AdminRoleRecord, type AdminUserRecord } from '../api';
import { adminErrorMessage } from '../errors';
import {
  EMPTY_USER_FILTERS,
  hasActiveUserFilters,
  type UserFilters,
} from '../userFilters';
import UserFormModal from '../components/UserFormModal';
import UserRolesModal from '../components/UserRolesModal';
import UserFiltersBar from '../components/UserFiltersBar';
import RolePermissionsMatrix from '../components/RolePermissionsMatrix';
import Skeleton from '@/components/Skeleton';

type AdminView = 'users' | 'permissions';

export default function UsersRolesPage() {
  const mutationBusy = useRef(false);
  const { user: currentUser } = useAuth();
  const [roles, setRoles] = useState<AdminRoleRecord[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminUserRecord | null>(null);
  const [rolesTarget, setRolesTarget] = useState<AdminUserRecord | null>(null);
  const [blockTarget, setBlockTarget] = useState<AdminUserRecord | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [view, setView] = useState<AdminView>('users');
  const [permissionsDirty, setPermissionsDirty] = useState(false);
  const [pendingView, setPendingView] = useState<AdminView | null>(null);
  // Bloquea la navegación de rutas (menú) mientras haya permisos sin guardar.
  const navBlocker = useBlocker(permissionsDirty);
  const navBlocked = navBlocker.state === 'blocked';
  const [filters, setFilters] = useState<UserFilters>(EMPTY_USER_FILTERS);
  const [permissionCount, setPermissionCount] = useState(0);
  const [page, setPage] = useState(1);

  const filtersActive = hasActiveUserFilters(filters);

  const changeView = (next: AdminView) => {
    if (next === view) return;
    if (view === 'permissions' && permissionsDirty) {
      setPendingView(next);
      return;
    }
    setView(next);
  };

  const closeDiscardConfirm = () => {
    setPendingView(null);
    if (navBlocked) navBlocker.reset();
  };

  const confirmDiscardAndChangeView = () => {
    if (navBlocked) {
      setPermissionsDirty(false);
      navBlocker.proceed();
      return;
    }
    if (pendingView) {
      setPermissionsDirty(false);
      setView(pendingView);
    }
    setPendingView(null);
  };

  useEffect(() => {
    if (!permissionsDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [permissionsDirty]);

  // La búsqueda espera a que se deje de escribir; rol y estado se aplican al instante.
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(filters.search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const fetchUsers = useCallback(
    () =>
      adminApi.listUsers({
        page,
        search: search || undefined,
        role: filters.role === 'todos' ? undefined : filters.role,
        status: filters.status === 'todos' ? undefined : filters.status,
      }),
    [page, search, filters.role, filters.status]
  );
  const { data: result, loading, failed, reload: load } = useFetch(fetchUsers);
  const users = result?.data ?? [];
  const loadError = failed ? 'No se pudieron cargar los usuarios.' : null;

  const changeFilters = (next: UserFilters) => {
    setFilters(next);
    setPage(1);
  };

  useEffect(() => {
    let ignore = false;
    adminApi.listRoles().then((res) => {
      if (!ignore) setRoles(res.data ?? []);
    }).catch((err: unknown) => {
      if (!ignore) setError(adminErrorMessage(err));
    });
    return () => {
      ignore = true;
    };
  }, []);

  const isSelf = (u: AdminUserRecord) => currentUser?.id === u.id;
  const hasAdminRole = (u: AdminUserRecord) => u.roles.some((r) => r.name === 'administrador');

  const resetPassword = async (u: AdminUserRecord) => {
    setBusyId(u.id);
    setMsg(null);
    setError(null);
    try {
      const { data } = await adminApi.resetPassword(u.id);
      setMsg(data.message ?? 'Contraseña restablecida.');
      setResetTarget(null);
      load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleBlock = async (u: AdminUserRecord) => {
    if (mutationBusy.current) return;
    mutationBusy.current = true;
    setBusyId(u.id);
    setMsg(null);
    setError(null);
    try {
      const { data } = await adminApi.updateUser(u.id, { is_active: !u.is_active });
      setMsg(data.message ?? (u.is_active ? 'Usuario bloqueado.' : 'Usuario desbloqueado.'));
      setBlockTarget(null);
      load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      mutationBusy.current = false;
      setBusyId(null);
    }
  };

  const roleLabel = (name: string) => roles.find((r) => r.name === name)?.label ?? name;

  // Mientras no hay datos, mostrar guion y no un 0 que parezca un resultado.
  const usersMetric = result && !loadError ? result.summary.activos : '—';
  const permissionsMetric = permissionCount > 0 ? permissionCount : '—';

  return (
    <section className="module-page">
      <HeroMetricCard
        as="h1"
        badge="Administración"
        title="Usuarios y roles"
        description={
          view === 'users'
            ? 'Cree cuentas, asigne roles y controle el acceso a la plataforma.'
            : 'Defina qué puede hacer cada rol en la plataforma.'
        }
        metricValue={view === 'users' ? usersMetric : permissionsMetric}
        metricLabel={view === 'users' ? 'USUARIOS ACTIVOS' : 'PERMISOS'}
        actionLabel={view === 'users' ? 'Nuevo usuario' : undefined}
        onAction={view === 'users' ? () => setIsCreateOpen(true) : undefined}
      />

      <div className="flex gap-2 flex-wrap" role="group" aria-label="Vistas de administración">
        <Button
          variant={view === 'users' ? 'primary' : 'outline'}
          type="button"
          fullWidth={false}
          aria-pressed={view === 'users'}
          onClick={() => changeView('users')}
        >
          Usuarios
        </Button>
        <Button
          variant={view === 'permissions' ? 'primary' : 'outline'}
          type="button"
          fullWidth={false}
          aria-pressed={view === 'permissions'}
          onClick={() => changeView('permissions')}
        >
          Permisos por rol
        </Button>
      </div>

      {view === 'permissions' && (
        <RolePermissionsMatrix
          onDirtyChange={setPermissionsDirty}
          onCatalogLoaded={setPermissionCount}
        />
      )}

      {view === 'users' && (
        <>
      {msg && <div className="alert alert-success" role="status">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {loadError && (
        <div className="alert alert-danger" role="alert">
          {loadError}{' '}
          <Button variant="outline" type="button" onClick={() => void load()} fullWidth={false}>
            Reintentar
          </Button>
        </div>
      )}

      {!loadError && (
        <div className="sgv-dark-table-card p-6">
          <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Usuarios registrados</h2>
              <p className="text-xs text-slate-500 mt-0.5" role="status" aria-live="polite">
                {loading
                  ? 'Cuentas con acceso a la plataforma'
                  : `${result?.total ?? 0} de ${result?.summary.total ?? 0} usuarios`}
              </p>
            </div>
          </div>
          <UserFiltersBar
            filters={filters}
            onChange={changeFilters}
            onClear={() => changeFilters(EMPTY_USER_FILTERS)}
            hasActiveFilters={filtersActive}
          />
          <div className="sgv-dark-table-wrapper relative">
            <table className="sgv-dark-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Roles</th>
                  <th>Estado</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-500 text-sm" role="status">
                      {loading
                        ? <Skeleton label="Cargando usuarios…" rows={5} />
                        : !filtersActive
                        ? 'No hay usuarios registrados.'
                        : 'No hay usuarios que coincidan con los filtros.'}
                    </td>
                  </tr>
                )}
                {users.map((u, idx) => {
                  const self = isSelf(u);
                  const selfNote = self
                    ? hasAdminRole(u)
                      ? 'No puede bloquearse ni quitarse el rol de administrador.'
                      : 'No puede bloquear su propia cuenta.'
                    : null;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div
                            className={`sgv-avatar-squircle ${
                              idx % 3 === 0 ? 'is-purple' : idx % 3 === 1 ? 'is-mint' : 'is-amber'
                            }`}
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              {u.name}
                              {self && <span className="font-normal text-slate-500"> (usted)</span>}
                            </span>
                            <span className="text-xs text-slate-500 block">{u.email}</span>
                            <span className="text-xs text-slate-500 block">{u.job_title || "Sin cargo registrado"} · {u.faculty_institution || "Sin facultad registrada"}</span>
                            {selfNote && <span className="text-xs text-slate-500 block">{selfNote}</span>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {u.roles.length > 0
                            ? u.roles.map((r) => (
                                <span key={r.name} className="sgv-pill-capsule is-info">
                                  {roleLabel(r.name)}
                                </span>
                              ))
                            : '—'}
                        </div>
                      </td>
                      <td>
                        <span className={`sgv-pill-capsule ${u.is_active ? 'is-active' : 'is-danger'}`}>
                          {u.is_active ? 'Activo' : 'Bloqueado'}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex flex-wrap gap-2 justify-end">
                          <button type="button" className="btn-dark-cancel text-xs cursor-pointer whitespace-nowrap" style={{ padding: "6px 12px" }} disabled={busyId === u.id} onClick={() => setEditTarget(u)}>Editar datos<span className="sr-only"> de {u.name}</span></button>
                          <button
                            type="button"
                            className="btn-dark-cancel text-xs cursor-pointer whitespace-nowrap"
                            style={{ padding: '6px 12px' }}
                            disabled={busyId === u.id}
                            onClick={() => setRolesTarget(u)}
                          >
                            Editar roles<span className="sr-only"> de {u.name}</span>
                          </button>
                          <button
                            type="button"
                            className="btn-dark-cancel text-xs cursor-pointer whitespace-nowrap"
                            style={{ padding: '6px 12px' }}
                            disabled={busyId === u.id || !u.national_id}
                            title={!u.national_id ? 'Sin cédula registrada' : undefined}
                            onClick={() => setResetTarget(u)}
                          >
                            Restablecer contraseña<span className="sr-only"> de {u.name}</span>
                          </button>
                          {!(self && u.is_active) && (
                            <button
                              type="button"
                              className={
                                u.is_active
                                  ? 'btn-dark-cancel text-xs cursor-pointer whitespace-nowrap'
                                  : 'btn-dark-submit text-xs cursor-pointer whitespace-nowrap'
                              }
                              style={{ padding: '6px 12px' }}
                              disabled={busyId === u.id}
                              onClick={() => (u.is_active ? setBlockTarget(u) : void toggleBlock(u))}
                            >
                              {u.is_active ? 'Bloquear' : 'Desbloquear'}
                              <span className="sr-only"> a {u.name}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {result && <Pagination meta={result} loading={loading} onPageChange={setPage} />}
        </div>
      )}

      {isCreateOpen && (
        <UserFormModal
          isOpen
          roles={roles}
          onClose={() => setIsCreateOpen(false)}
          onSaved={(m) => {
            setMsg(m);
            void load();
          }}
        />
      )}

      {editTarget && <UserEditModal user={editTarget} onClose={() => setEditTarget(null)} onSaved={(m) => { setMsg(m); void load(); }} />}

      {rolesTarget && (
        <UserRolesModal
          user={rolesTarget}
          roles={roles}
          lockAdminRole={isSelf(rolesTarget)}
          onClose={() => setRolesTarget(null)}
          onSaved={(m) => {
            setMsg(m);
            void load();
          }}
        />
      )}


      <Modal
        isOpen={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        title="Restablecer contraseña"
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" fullWidth={false} onClick={() => setResetTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              type="button"
              fullWidth={false}
              isLoading={resetTarget !== null && busyId === resetTarget.id}
              onClick={() => resetTarget && void resetPassword(resetTarget)}
            >
              Sí, restablecer
            </Button>
          </>
        }
      >
        <p>
          La contraseña de <strong>{resetTarget?.name}</strong> pasará a ser su número de cédula y se
          cerrarán sus sesiones. Deberá cambiarla al ingresar.
        </p>
      </Modal>

      <Modal
        isOpen={blockTarget !== null}
        onClose={() => { if (!mutationBusy.current) setBlockTarget(null); }}
        title="Bloquear usuario"
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" fullWidth={false} disabled={busyId !== null} onClick={() => setBlockTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              type="button"
              fullWidth={false}
              isLoading={blockTarget !== null && busyId === blockTarget.id}
              onClick={() => blockTarget && void toggleBlock(blockTarget)}
            >
              Sí, bloquear
            </Button>
          </>
        }
      >
        <p>
          ¿Confirma que desea bloquear a <strong>{blockTarget?.name}</strong>? No podrá iniciar sesión
          hasta que la cuenta sea desbloqueada.
        </p>
      </Modal>
        </>
      )}

      <Modal
        isOpen={pendingView !== null || navBlocked}
        onClose={closeDiscardConfirm}
        title="Cambios sin guardar"
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" fullWidth={false} onClick={closeDiscardConfirm}>
              Seguir editando
            </Button>
            <Button variant="danger" type="button" fullWidth={false} onClick={confirmDiscardAndChangeView}>
              Descartar cambios
            </Button>
          </>
        }
      >
        <p>Tiene cambios sin guardar. ¿Desea descartarlos?</p>
      </Modal>
    </section>
  );
}
