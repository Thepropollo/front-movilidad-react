import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { HeroMetricCard } from '@/components/Cards';
import { useAuth } from '@/context/AuthContext';
import { adminApi, type AdminRoleRecord, type AdminUserRecord } from '../api';
import { adminErrorMessage } from '../errors';
import {
  EMPTY_USER_FILTERS,
  filterUsers,
  hasActiveUserFilters,
  type UserFilters,
} from '../userFilters';
import UserFormModal from '../components/UserFormModal';
import UserRolesModal from '../components/UserRolesModal';
import UserFiltersBar from '../components/UserFiltersBar';
import RolePermissionsMatrix from '../components/RolePermissionsMatrix';

type AdminView = 'users' | 'permissions';

export default function UsersRolesPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [roles, setRoles] = useState<AdminRoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [rolesTarget, setRolesTarget] = useState<AdminUserRecord | null>(null);
  const [blockTarget, setBlockTarget] = useState<AdminUserRecord | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [view, setView] = useState<AdminView>('users');
  const [permissionsDirty, setPermissionsDirty] = useState(false);
  const [pendingView, setPendingView] = useState<AdminView | null>(null);
  // Bloquea la navegación de rutas (menú) mientras haya permisos sin guardar.
  const navBlocker = useBlocker(permissionsDirty);
  const navBlocked = navBlocker.state === 'blocked';
  const [filters, setFilters] = useState<UserFilters>(EMPTY_USER_FILTERS);
  const [permissionCount, setPermissionCount] = useState(0);

  const filteredUsers = useMemo(() => filterUsers(users, filters), [users, filters]);
  const filtersActive = hasActiveUserFilters(filters);
  const activeUserCount = useMemo(() => users.filter((u) => u.is_active).length, [users]);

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

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [usersRes, rolesRes] = await Promise.all([adminApi.listUsers(), adminApi.listRoles()]);
      setUsers(usersRes.data ?? []);
      setRoles(rolesRes.data ?? []);
    } catch (err) {
      setLoadError(adminErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    adminApi
      .listUsers()
      .then(async (usersRes) => {
        const rolesRes = await adminApi.listRoles();
        if (ignore) return;
        setUsers(usersRes.data ?? []);
        setRoles(rolesRes.data ?? []);
      })
      .catch((err: unknown) => {
        if (!ignore) setLoadError(adminErrorMessage(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const isSelf = (u: AdminUserRecord) => currentUser?.id === u.id;
  const hasAdminRole = (u: AdminUserRecord) => u.roles.some((r) => r.name === 'administrador');

  const toggleBlock = async (u: AdminUserRecord) => {
    setBusyId(u.id);
    setMsg(null);
    setError(null);
    try {
      const { data } = await adminApi.updateUser(u.id, { is_active: !u.is_active });
      setMsg(data.message ?? (u.is_active ? 'Usuario bloqueado.' : 'Usuario desbloqueado.'));
      setBlockTarget(null);
      await load();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const roleLabel = (name: string) => roles.find((r) => r.name === name)?.label ?? name;

  // Mientras no hay datos, mostrar guion y no un 0 que parezca un resultado.
  const usersMetric = loadError || (loading && users.length === 0) ? '—' : activeUserCount;
  const permissionsMetric = permissionCount > 0 ? permissionCount : '—';

  return (
    <section className="module-page">
      <HeroMetricCard
        as="h1"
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

      <div className="flex gap-2 flex-wrap mb-4" role="group" aria-label="Vistas de administración">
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

      {loading && <p role="status">Cargando usuarios…</p>}
      {loadError && (
        <div className="alert alert-danger" role="alert">
          {loadError}{' '}
          <Button variant="outline" type="button" onClick={() => void load()} fullWidth={false}>
            Reintentar
          </Button>
        </div>
      )}

      {!loading && !loadError && (
        <UserFiltersBar
          filters={filters}
          onChange={setFilters}
          onClear={() => setFilters(EMPTY_USER_FILTERS)}
          hasActiveFilters={filtersActive}
          visibleCount={filteredUsers.length}
          totalCount={users.length}
        />
      )}

      {!loading && !loadError && (
        <div className="sgv-dark-table-card p-6">
          <table className="sgv-dark-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Roles</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={5}>No hay usuarios registrados.</td>
                </tr>
              )}
              {users.length > 0 && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="flex gap-2 items-center flex-wrap">
                      <span>No hay usuarios que coincidan con los filtros.</span>
                      <Button
                        variant="outline"
                        type="button"
                        fullWidth={false}
                        onClick={() => setFilters(EMPTY_USER_FILTERS)}
                      >
                        Limpiar filtros
                      </Button>
                    </div>
                  </td>
                </tr>
              )}
              {filteredUsers.map((u) => {
                const self = isSelf(u);
                const blockReason = self ? 'No puede bloquear su propia cuenta.' : undefined;
                const rolesReason =
                  self && hasAdminRole(u) ? 'No puede quitarse su propio rol de administrador.' : undefined;
                return (
                  <tr key={u.id}>
                    <td>
                      {u.name}
                      {self && <span className="text-sm"> (usted)</span>}
                    </td>
                    <td>{u.email}</td>
                    <td>{u.roles.map((r) => roleLabel(r.name)).join(', ') || '—'}</td>
                    <td>{u.is_active ? 'Activo' : 'Bloqueado'}</td>
                    <td>
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          variant="outline"
                          type="button"
                          fullWidth={false}
                          onClick={() => setRolesTarget(u)}
                          disabled={busyId === u.id}
                          title={rolesReason ?? 'Editar roles'}
                        >
                          Editar roles
                        </Button>
                        <Button
                          variant={u.is_active ? 'danger' : 'success'}
                          type="button"
                          fullWidth={false}
                          disabled={busyId === u.id || (self && u.is_active)}
                          title={self && u.is_active ? blockReason : undefined}
                          onClick={() => (u.is_active ? setBlockTarget(u) : void toggleBlock(u))}
                        >
                          {u.is_active ? 'Bloquear' : 'Desbloquear'}
                        </Button>
                      </div>
                      {self && (
                        <p className="text-sm mt-1">
                          {blockReason}
                          {rolesReason && <> {rolesReason}</>}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
        isOpen={blockTarget !== null}
        onClose={() => setBlockTarget(null)}
        title="Bloquear usuario"
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" fullWidth={false} onClick={() => setBlockTarget(null)}>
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
        <p>Tienes cambios sin guardar. ¿Descartarlos?</p>
      </Modal>
    </section>
  );
}
