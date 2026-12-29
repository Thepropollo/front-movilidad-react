import { userProfileChanges } from '../UserProfile';
import { useRef, useState } from 'react';
import Modal from '@/components/Modal';
import Input from '@/components/Input';
import Button from '@/components/Button';
import { adminApi, type AdminUserRecord } from '../api';
import { adminErrorMessage } from '../errors';

export default function UserEditModal({ user, onClose, onSaved }: {
  user: AdminUserRecord; onClose: () => void; onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState({
    first_name: user.first_name, last_name: user.last_name, email: user.email,
    national_id: user.national_id?.startsWith('PRV') ? '' : user.national_id || '',
    job_title: user.job_title || '', faculty_institution: user.faculty_institution || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const busy = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const close = () => { if (!busy.current) onClose(); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const payload = userProfileChanges(user, form);
    if (!Object.keys(payload).length) { onClose(); return; }
    busy.current = true;
    setSaving(true); setError(null); setErrors({});
    try {
      const { data } = await adminApi.updateUser(user.id, payload);
      onSaved(data.message || 'Datos del usuario actualizados.');
      onClose();
    } catch (err) {
      setError(adminErrorMessage(err));
      const raw = (err as { response?: { data?: { errors?: Record<string, string[]> } } }).response?.data?.errors;
      if (raw) setErrors(Object.fromEntries(Object.entries(raw).map(([key, messages]) => [key, messages[0]])));
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
    } finally { busy.current = false; setSaving(false); }
  };
  return <Modal isOpen title={`Editar datos de ${user.name}`} size="lg" onClose={close} footer={<>
    <Button type="button" variant="secondary" fullWidth={false} disabled={saving} onClick={close}>Cancelar</Button>
    <Button type="submit" form="admin-edit-user" fullWidth={false} isLoading={saving}>Guardar cambios</Button>
  </>}>
    <p className="ops-muted mb-3">Los campos con * son obligatorios. Revise la facultad o institución: determina las solicitudes visibles para su responsable.</p>
    <form id="admin-edit-user" ref={formRef} onSubmit={submit} aria-busy={saving}>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <fieldset disabled={saving} className="border-0 p-0 m-0 min-w-0">
        <Input id="edit-first-name" name="first_name" label="Nombres" required maxLength={100} autoComplete="given-name" value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} error={errors.first_name} />
        <Input id="edit-last-name" name="last_name" label="Apellidos" required maxLength={100} autoComplete="family-name" value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} error={errors.last_name} />
        <Input id="edit-email" name="email" label="Correo electrónico" type="email" required maxLength={100} autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} error={errors.email} />
        <Input id="edit-national-id" name="national_id" label="Cédula" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required={!!user.national_id && !user.national_id.startsWith('PRV')} hint="Ingrese los 10 dígitos. Si la cuenta tiene un identificador provisional, puede completarlo aquí." value={form.national_id} onChange={e => setForm({ ...form, national_id: e.target.value })} error={errors.national_id} />
        <Input id="edit-job" name="job_title" label="Cargo" required maxLength={150} value={form.job_title} onChange={e => setForm({ ...form, job_title: e.target.value })} error={errors.job_title} />
        <Input id="edit-faculty" name="faculty_institution" label="Facultad o institución" required={!!user.faculty_institution || user.roles.some(role => role.name === 'responsable_facultad')} maxLength={150} value={form.faculty_institution} onChange={e => setForm({ ...form, faculty_institution: e.target.value })} error={errors.faculty_institution} />
      </fieldset>
    </form>
  </Modal>;
}
