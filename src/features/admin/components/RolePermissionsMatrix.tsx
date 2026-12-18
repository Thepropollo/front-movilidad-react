import { Fragment, useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import { adminApi, type AdminPermissionRecord, type AdminRoleRecord } from '../api';
import { adminErrorMessage } from '../errors';
import { ROLE_ALIASES } from '@/config/roles';
import Skeleton from '@/components/Skeleton';

/** Roles canónicos, en el orden en que se muestran como columnas. */
const CANONICAL_ROLE_NAMES = [
  'administrador',
  'secretaria',
  'conductor',
  'mecanico',
  'docente',
  'responsable_facultad',
  'gerencia_administrativa',
  'estudiante',
] as const;

/** Encabezados cortos para las columnas de roles; el label completo va en el title. */
const ROLE_SHORT_LABELS: Record<string, string> = {
  administrador: 'Administrador',
  secretaria: 'Secretaría',
  conductor: 'Conductor',
  mecanico: 'Mecánico',
  docente: 'Docente',
  responsable_facultad: 'Resp. facultad',
  gerencia_administrativa: 'Gerencia Administrativa',
  estudiante: 'Estudiante',
};

const ADMIN_ROLE = 'administrador';
const PROTECTED_PERMISSIONS = ['usuarios.gestionar', 'roles.gestionar'];
const PROTECTED_MESSAGE = 'Protegido: el administrador siempre conserva este permiso.';

type PermissionSets = Record<string, Set<string>>;

const toSets = (roles: AdminRoleRecord[]): PermissionSets =>
  Object.fromEntries(roles.map((r) => [r.name, new Set(r.permissions ?? [])]));

const sameSet = (a: Set<string> | undefined, b: Set<string> | undefined) => {
  if (!a || !b) return a === b;
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
};

/** Cuántos permisos difieren entre dos conjuntos (agregados + quitados). */
const countChanges = (a: Set<string> | undefined, b: Set<string> | undefined) => {
  let n = 0;
  for (const v of a ?? []) if (!b?.has(v)) n += 1;
  for (const v of b ?? []) if (!a?.has(v)) n += 1;
  return n;
};

interface RolePermissionsMatrixProps {
  /** Notifica si hay cambios sin guardar (comparados contra el estado guardado). */
  onDirtyChange?: (dirty: boolean) => void;
  /** Notifica cuántos permisos tiene el catálogo cuando termina de cargar. */
  onCatalogLoaded?: (permissionCount: number) => void;
}

export default function RolePermissionsMatrix({
  onDirtyChange,
  onCatalogLoaded,
}: RolePermissionsMatrixProps = {}) {
  const [permissions, setPermissions] = useState<AdminPermissionRecord[]>([]);
  const [roles, setRoles] = useState<AdminRoleRecord[]>([]);
  const [saved, setSaved] = useState<PermissionSets>({});
  const [draft, setDraft] = useState<PermissionSets>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const applyData = (permRes: AdminPermissionRecord[], loadedRoles: AdminRoleRecord[]) => {
    setPermissions(permRes);
    setRoles(loadedRoles);
    setSaved(toSets(loadedRoles));
    setDraft(toSets(loadedRoles));
    onCatalogLoaded?.(permRes.length);
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([adminApi.listPermissions(), adminApi.listRoles()])
      .then(([permRes, rolesRes]) => {
        if (!ignore) applyData(permRes.data ?? [], rolesRes.data ?? []);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo se carga al montar
  }, []);

  const retry = () => {
    setLoading(true);
    setLoadError(null);
    Promise.all([adminApi.listPermissions(), adminApi.listRoles()])
      .then(([permRes, rolesRes]) => applyData(permRes.data ?? [], rolesRes.data ?? []))
      .catch((err: unknown) => setLoadError(adminErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  const canonicalRoles = useMemo(
    () =>
      CANONICAL_ROLE_NAMES.map((name) => roles.find((r) => r.name === name)).filter(
        (r): r is AdminRoleRecord => r !== undefined,
      ),
    [roles],
  );

  const aliasRoles = roles.filter((r) => r.name in ROLE_ALIASES);
  const signerRoles = roles.filter(
    (r) => !(r.name in ROLE_ALIASES) && !(CANONICAL_ROLE_NAMES as readonly string[]).includes(r.name),
  );

  const groups = useMemo(() => {
    const map = new Map<string, AdminPermissionRecord[]>();
    for (const p of permissions) {
      map.set(p.group, [...(map.get(p.group) ?? []), p]);
    }
    return [...map.entries()];
  }, [permissions]);

  const changedRoles = canonicalRoles.filter((r) => !sameSet(saved[r.name], draft[r.name]));
  const isDirty = changedRoles.length > 0;
  const pendingCount = changedRoles.reduce(
    (total, r) => total + countChanges(saved[r.name], draft[r.name]),
    0,
  );
  const showProtectedNote =
    canonicalRoles.some((r) => r.name === ADMIN_ROLE) &&
    permissions.some((p) => PROTECTED_PERMISSIONS.includes(p.key));
  const pendingLabel =
    pendingCount === 0
      ? 'Sin cambios pendientes'
      : pendingCount === 1
        ? '1 cambio sin guardar'
        : `${pendingCount} cambios sin guardar`;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const removalsFor = (roleName: string) =>
    [...(saved[roleName] ?? [])].filter((perm) => !draft[roleName]?.has(perm));

  const pendingRemovals = changedRoles
    .map((role) => ({
      role,
      removed: removalsFor(role.name)
        .map((key) => permissions.find((p) => p.key === key)?.label ?? key),
    }))
    .filter((item) => item.removed.length > 0);

  const togglePermission = (roleName: string, key: string) => {
    if (roleName === ADMIN_ROLE && PROTECTED_PERMISSIONS.includes(key)) return;
    setMsg(null);
    setError(null);
    setDraft((prev) => {
      const next = new Set(prev[roleName] ?? []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...prev, [roleName]: next };
    });
  };

  const discard = () => {
    setDraft(Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, new Set(v)])));
    setMsg(null);
    setError(null);
  };

  const save = async () => {
    setConfirmOpen(false);
    setSaving(true);
    setMsg(null);
    setError(null);
    let updated = 0;
    let failure: string | null = null;
    for (const role of changedRoles) {
      const keys = [...(draft[role.name] ?? [])];
      if (role.id === undefined) {
        failure = `No se pudo guardar "${role.label}": el rol no tiene identificador.`;
        break;
      }
      try {
        await adminApi.updateRolePermissions(role.id, keys);
      } catch (err) {
        failure = `No se pudo guardar "${role.label}": ${adminErrorMessage(err)}`;
        break;
      }
      setSaved((prev) => ({ ...prev, [role.name]: new Set(keys) }));
      updated += 1;
    }
    if (failure) setError(failure);
    if (updated > 0 && !failure) {
      setMsg(
        updated === 1
          ? 'Permisos del rol actualizados con éxito.'
          : `Permisos de ${updated} roles actualizados con éxito.`,
      );
    }
    setSaving(false);
  };

  const requestSave = () => {
    if (changedRoles.length === 0) return;
    if (pendingRemovals.length > 0) setConfirmOpen(true);
    else void save();
  };

  if (loading) return <Skeleton label="Cargando permisos…" rows={8} />;

  if (loadError) {
    return (
      <div className="alert alert-danger" role="alert">
        {loadError}{' '}
        <Button variant="outline" type="button" onClick={retry} fullWidth={false}>
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <section aria-label="Permisos por rol" className="flex flex-col gap-4">
      {msg && <div className="alert alert-success" role="status">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="sgv-dark-table-card p-6">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4 pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Permisos por rol</h2>
            <p className="text-xs text-slate-500 mt-0.5" aria-live="polite">
              {pendingCount === 0
                ? 'Marque los permisos de cada rol y presione «Guardar cambios».'
                : pendingLabel}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="secondary"
              type="button"
              fullWidth={false}
              onClick={discard}
              disabled={changedRoles.length === 0 || saving}
            >
              Descartar
            </Button>
            <Button
              type="button"
              fullWidth={false}
              onClick={requestSave}
              isLoading={saving}
              disabled={changedRoles.length === 0 || saving}
            >
              Guardar cambios
            </Button>
          </div>
        </div>

        <div className="text-xs text-slate-500 mb-4 flex flex-col gap-1">
          {showProtectedNote && (
            <p className="flex items-center gap-2 m-0">
              <Lock size={12} aria-hidden="true" className="shrink-0" />
              Las celdas con candado no se pueden modificar: el administrador siempre conserva ese permiso.
            </p>
          )}
          {aliasRoles.length > 0 && (
            <p className="m-0">
              Alias antiguos (usan los permisos de su rol base):{' '}
              {aliasRoles.map((r) => `${r.name} → ${ROLE_SHORT_LABELS[ROLE_ALIASES[r.name]] ?? r.label}`).join(', ')}.
            </p>
          )}
          {signerRoles.length > 0 && (
            <p className="m-0">
              Roles de firma, sin permisos en la plataforma: {signerRoles.map((r) => r.label).join(', ')}.
            </p>
          )}
        </div>

        <div className="sgv-dark-table-wrapper perm-matrix-scroll relative">
          <table className="sgv-dark-table perm-matrix">
            <thead>
              <tr>
                <th scope="col" className="perm-matrix__perm">
                  Permiso
                </th>
                {canonicalRoles.map((role) => (
                  <th scope="col" key={role.name} className="perm-matrix__role" title={role.label}>
                    {ROLE_SHORT_LABELS[role.name] ?? role.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map(([group, perms]) => (
                <Fragment key={group}>
                  <tr>
                    <th scope="rowgroup" colSpan={canonicalRoles.length + 1} className="perm-matrix__group">
                      {group}
                    </th>
                  </tr>
                  {perms.map((perm) => (
                    <tr key={perm.key}>
                      <th scope="row" className="perm-matrix__perm">
                        <span className="perm-matrix__name" title={perm.label}>
                          {perm.label}
                        </span>
                        <span className="perm-matrix__desc" title={perm.description}>
                          {perm.description}
                        </span>
                      </th>
                      {canonicalRoles.map((role) => {
                        const isProtected =
                          role.name === ADMIN_ROLE && PROTECTED_PERMISSIONS.includes(perm.key);
                        const checked = isProtected || (draft[role.name]?.has(perm.key) ?? false);
                        return (
                          <td key={role.name} className="perm-matrix__role">
                            <label className="perm-matrix__cell">
                              <input
                                type="checkbox"
                                aria-label={`${perm.label} para ${role.label}`}
                                checked={checked}
                                disabled={saving || isProtected}
                                onChange={() => togglePermission(role.name, perm.key)}
                              />
                              {isProtected && (
                                <span
                                  className="perm-matrix__lock"
                                  role="img"
                                  aria-label={PROTECTED_MESSAGE}
                                  title={PROTECTED_MESSAGE}
                                >
                                  <Lock size={12} aria-hidden="true" />
                                </span>
                              )}
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmar quitar permisos"
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" fullWidth={false} onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" type="button" fullWidth={false} onClick={() => void save()}>
              Sí, guardar cambios
            </Button>
          </>
        }
      >
        <p>Los siguientes cambios quitan permisos a los roles:</p>
        <ul>
          {pendingRemovals.map(({ role, removed }) => (
            <li key={role.name}>
              <strong>{role.label}</strong>: {removed.join(', ')}
            </li>
          ))}
        </ul>
      </Modal>
    </section>
  );
}
