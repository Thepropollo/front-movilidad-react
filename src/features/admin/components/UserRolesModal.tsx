import { useState } from 'react';
import Modal from '@/components/Modal';
import Button from '@/components/Button';
import type { AdminRoleRecord, AdminUserRecord } from '../api';
import { adminApi } from '../api';
import { adminErrorMessage } from '../errors';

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
  const [selected, setSelected] = useState<string[]>(() => user.roles.map((r) => r.name));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((r) => r !== name) : [...prev, name]));

  const submit = async () => {
    if (selected.length === 0) {
      setError('El usuario debe conservar al menos un rol.');
      return;
    }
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
        <>
          <Button variant="secondary" type="button" onClick={onClose} fullWidth={false}>
            Cancelar
          </Button>
          <Button type="button" onClick={submit} isLoading={saving} fullWidth={false}>
            Guardar roles
          </Button>
        </>
      }
    >
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <fieldset className="form-group">
        <legend className="form-label">Roles asignados</legend>
        {roles.map((role) => {
          const isAdminRole = role.name === 'administrador';
          const disabled = isAdminRole && lockAdminRole;
          return (
            <label key={role.name} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(role.name)}
                disabled={disabled}
                onChange={() => toggle(role.name)}
              />
              {role.label}
              {disabled && <span className="text-sm">(no puede quitarse a su propia cuenta)</span>}
            </label>
          );
        })}
      </fieldset>
    </Modal>
  );
}
