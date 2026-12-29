import { useRef, useState } from 'react';
import Modal from '@/components/Modal';
import Input from '@/components/Input';
import Button from '@/components/Button';
import type { AdminRoleRecord } from '../api';
import { adminApi } from '../api';
import { adminErrorMessage } from '../errors';
import RoleCheckboxList from './RoleCheckboxList';

interface UserFormModalProps {
  isOpen: boolean;
  roles: AdminRoleRecord[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const emptyForm = { name: '', email: '', password: '', job_title: '', national_id: '', faculty_institution: '' };

export default function UserFormModal({ isOpen, roles, onClose, onSaved }: UserFormModalProps) {
  const [form, setForm] = useState(emptyForm);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const close = () => { if (!submitting.current) onClose(); };
  const [error, setError] = useState<string | null>(null);
  // Errores de validación por campo (formato Laravel: { campo: [mensajes] }).
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fieldError = (name: string) => fieldErrors[name];

  const toggleRole = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((r) => r !== name) : [...prev, name]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    if (selected.length === 0) {
      setError('Asigne al menos un rol al usuario.');
      formRef.current?.querySelector<HTMLInputElement>('input[type=checkbox]')?.focus();
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const { data } = await adminApi.createUser({ ...form, roles: selected });
      onSaved(data.message ?? 'Usuario creado con éxito.');
      onClose();
    } catch (err) {
      setError(adminErrorMessage(err));
      const raw = (err as { response?: { data?: { errors?: Record<string, string[]> } } }).response?.data?.errors;
      if (raw) {
        setFieldErrors(
          Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v[0] ?? 'Campo inválido.']))
        );
      }
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Nuevo usuario"
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={close} disabled={saving} fullWidth={false}>
            Cancelar
          </Button>
          <Button type="submit" form="admin-user-form" isLoading={saving} fullWidth={false}>
            Crear usuario
          </Button>
        </>
      }
    >
      <p className="ops-muted mb-3">Los campos con * son obligatorios. Asigne al menos un rol.</p>
      <form ref={formRef} id="admin-user-form" onSubmit={submit} aria-busy={saving}>
        <fieldset disabled={saving} className="border-0 p-0 m-0 min-w-0">
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        <Input
          id="admin-user-name"
          label="Nombre completo"
          name="name"
          autoComplete="name"
          maxLength={200}
          error={fieldError('name')}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <Input
          id="admin-user-email"
          label="Correo electrónico"
          name="email"
          autoComplete="email"
          maxLength={100}
          error={fieldError('email')}
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />
        <Input
          id="admin-user-national-id" label="Cédula (opcional)" name="national_id"
          inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10}
          hint="Ingrese una cédula ecuatoriana válida de 10 dígitos. Si la deja vacía, se crea un identificador provisional."
          value={form.national_id} error={fieldError('national_id')}
          onChange={(event) => setForm({ ...form, national_id: event.target.value })}
        />
        <Input
          id="admin-user-faculty" label="Facultad o dependencia (opcional)" name="faculty_institution" maxLength={150}
          hint="Complete la facultad para docentes y responsables de facultad; se utiliza para relacionar sus solicitudes."
          value={form.faculty_institution} error={fieldError('faculty_institution')}
          onChange={(event) => setForm({ ...form, faculty_institution: event.target.value })}
        />
        <Input
          id="admin-user-job-title"
          label="Cargo"
          name="job_title"
          maxLength={150}
          hint="Ejemplo: docente, conductor o asistente administrativo."
          error={fieldError('job_title')}
          value={form.job_title}
          onChange={(e) => setForm({ ...form, job_title: e.target.value })}
          required
        />
        <Input
          id="admin-user-password"
          label="Contraseña temporal"
          name="password"
          minLength={12}
          pattern="(?=.*\p{L})(?=.*\p{N}).{12,}"
          title="Use al menos 12 caracteres, con letras y números."
          hint="Use al menos 12 caracteres, con letras y números."
          error={fieldError('password')}
          type="password"
          maxLength={72}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />
        <RoleCheckboxList legend="Roles (obligatorio)" roles={roles} selected={selected} onToggle={toggleRole} />
        </fieldset>
      </form>
    </Modal>
  );
}
