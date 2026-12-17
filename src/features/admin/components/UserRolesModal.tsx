import { useState } from 'react';
import Modal from '@/components/Modal';
import Button from '@/components/Button';
import type { AdminRoleRecord, AdminUserRecord } from '../api';
import { adminApi } from '../api';
import { adminErrorMessage } from '../errors';
import { ROLE_ALIASES } from '@/config/roles';
import RoleCheckboxList from './RoleCheckboxList';

interface UserRolesModalProps {
  user: AdminUserRecord;
  roles: AdminRoleRecord[];
  /** Si true, no se puede quitar el rol administrador (propia cuenta). */
  lockAdminRole: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function UserRolesModal({
  user,
  roles,
  lockAdminRole,
  onClose,
  onSaved,
}: UserRolesModalProps) {
  const [selected, setSelected] = useState<string[]>(() => [
    ...new Set(user.roles.map((r) => ROLE_ALIASES[r.name] ?? r.name)),
  ]);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (name: string) => {
    setConfirming(false);
    setSelected((prev) => (prev.includes(name) ? prev.filter((r) => r !== name) : [...prev, name]));
  };

  const removesAdmin =
    user.roles.some((r) => (ROLE_ALIASES[r.name] ?? r.name) === 'administrador') &&
    !selected.includes('administrador');

  const requestSave = () => {
    if (selected.length === 0) {
      setError('El usuario debe conservar al menos un rol.');
      return;
    }
    setError(null);
    setConfirming(true);
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const { data } = await adminApi.updateUser(user.id, { roles: selected });
      onSaved(data.message ?? 'Roles actualizados con éxito.');
      onClose();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Roles de ${user.name}`}
      footer={
        confirming ? (
          <>
            <Button variant="secondary" type="button" onClick={() => setConfirming(false)} fullWidth={false} disabled={saving}>
              Volver
            </Button>
            <Button type="button" onClick={submit} isLoading={saving} fullWidth={false}>
              Confirmar cambio
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" type="button" onClick={onClose} fullWidth={false}>
              Cancelar
            </Button>
            <Button type="button" onClick={requestSave} fullWidth={false}>
              Guardar roles
            </Button>
          </>
        )
      }
    >
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {confirming && (
        <div className="alert alert-info" role="status">
          {removesAdmin
            ? `Se quitará el rol administrador a ${user.name}. Perderá acceso a la administración del sistema.`
            : `Se guardarán los roles seleccionados para ${user.name}. ¿Confirmar el cambio?`}
        </div>
      )}
      <RoleCheckboxList
        legend="Roles asignados"
        roles={roles}
        selected={selected}
        onToggle={toggle}
        lockedNote={(name) =>
          name === 'administrador' && lockAdminRole ? 'no puede quitarse a su propia cuenta' : null
        }
      />
    </Modal>
  );
}
