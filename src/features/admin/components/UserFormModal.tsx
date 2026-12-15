import { useState } from 'react';
import Modal from '@/components/Modal';
import Input from '@/components/Input';
import Button from '@/components/Button';
import type { AdminRoleRecord } from '../api';
import { adminApi } from '../api';
import { adminErrorMessage } from '../errors';

interface UserFormModalProps {
  isOpen: boolean;
  roles: AdminRoleRecord[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const emptyForm = { name: '', email: '', password: '', job_title: '' };

export default function UserFormModal({ isOpen, roles, onClose, onSaved }: UserFormModalProps) {
  const [form, setForm] = useState(emptyForm);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleRole = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((r) => r !== name) : [...prev, name]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length === 0) {
      setError('Asigne al menos un rol al usuario.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data } = await adminApi.createUser({ ...form, roles: selected });
      onSaved(data.message ?? 'Usuario creado con éxito.');
      onClose();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nuevo usuario"
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} fullWidth={false}>
            Cancelar
          </Button>
          <Button type="submit" form="admin-user-form" isLoading={saving} fullWidth={false}>
            Crear usuario
          </Button>
        </>
      }
    >
      <form id="admin-user-form" onSubmit={submit}>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        <Input
          id="admin-user-name"
          label="Nombre completo"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <Input
          id="admin-user-email"
          label="Correo electrónico"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />
        <Input
          id="admin-user-job-title"
          label="Cargo"
          value={form.job_title}
          onChange={(e) => setForm({ ...form, job_title: e.target.value })}
          required
        />
        <Input
          id="admin-user-password"
          label="Contraseña temporal"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />
        <fieldset className="form-group">
          <legend className="form-label">Roles</legend>
          {roles.map((role) => (
            <label key={role.name} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(role.name)}
                onChange={() => toggleRole(role.name)}
              />
              {role.label}
            </label>
          ))}
        </fieldset>
      </form>
    </Modal>
  );
}
