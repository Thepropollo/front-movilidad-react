import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { isValidEcuadorianId, isValidEmail } from '@/lib/validation';

type FormFields = {
  national_id: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  faculty_institution: string;
};

// Docentes y trabajadores: @uleam.edu.ec; estudiantes: @live.uleam.edu.ec. El backend asigna el rol.
const isInstitutionalEmail = (email: string) => /@(live\.)?uleam\.edu\.ec$/i.test(email);
type FieldErrors = Partial<Record<keyof FormFields, string>>;

const validate = (f: FormFields): FieldErrors => {
  const errors: FieldErrors = {};
  const id = f.national_id.trim();
  if (!id) errors.national_id = 'Ingrese su cédula';
  else if (!isValidEcuadorianId(id)) errors.national_id = 'Ingrese una cédula válida (10 dígitos)';
  if (!f.first_name.trim()) errors.first_name = 'Ingrese sus nombres';
  if (!f.last_name.trim()) errors.last_name = 'Ingrese sus apellidos';
  if (!f.email.trim()) errors.email = 'Ingrese su correo institucional';
  else if (!isValidEmail(f.email.trim())) errors.email = 'Ingrese un correo válido';
  else if (!isInstitutionalEmail(f.email.trim()))
    errors.email = 'Use su correo institucional (@uleam.edu.ec o @live.uleam.edu.ec)';
  if (!f.password) errors.password = 'Ingrese una contraseña';
  else if (f.password.length < 12) errors.password = 'La contraseña debe tener al menos 12 caracteres';
  else if (f.password.length > 72) errors.password = 'La contraseña no puede tener más de 72 caracteres';
  if (!f.faculty_institution.trim()) errors.faculty_institution = 'Ingrese su facultad o institución';
  return errors;
};

const Register: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    national_id: '',
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    faculty_institution: 'FACULTAD DE CIENCIAS INFORMATICAS',
  });

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  // Error por campo de Laravel (err.response.data.errors), que AuthContext deja en `cause`.
  const serverFieldErrors = (err: unknown): FieldErrors => {
    const errors = (err as { cause?: { response?: { data?: { errors?: Record<string, string[]> } } } })
      .cause?.response?.data?.errors;
    if (!errors) return {};
    return Object.fromEntries(
      Object.entries(errors).map(([field, messages]) => [field, messages[0]])
    ) as FieldErrors;
  };

  const fieldError = (name: keyof FormFields) =>
    fieldErrors[name] ? (
      <p id={`${name}-error`} className="form-error" role="alert">
        {fieldErrors[name]}
      </p>
    ) : null;

  const fieldProps = (name: keyof FormFields) => ({
    'aria-invalid': fieldErrors[name] ? true : undefined,
    'aria-describedby': fieldErrors[name] ? `${name}-error` : undefined,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const errors = validate(formData);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setIsSubmitting(true);

    try {
      await register(formData);
      navigate('/app');
    } catch (err: unknown) {
      setFieldErrors(serverFieldErrors(err));
      setError(
        err instanceof Error
          ? err.message
          : 'Error durante el registro. Por favor intente de nuevo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sl-page">
      <section className="sl-side" aria-labelledby="register-story-title">
        <img
          className="sl-photo"
          src="/brand/monumento-alfaro.webp"
          alt="Monumento a Eloy Alfaro en el ingreso principal de la ULEAM, Manta"
        />
        <div className="sl-brand">
          <img className="sl-brand-logo" src="/brand/logo-uleam-blanco.png" alt="ULEAM" />
          <span>
            <b>SIGMOV</b>
            <small>Gestión y Movilidad · ULEAM</small>
          </span>
        </div>
        <div className="sl-title">
          <span className="sl-cap">Universidad Laica Eloy Alfaro de Manabí</span>
          <h1 id="register-story-title">Solicitud y asignación de vehículos institucionales</h1>
        </div>
      </section>

      <main className="sl-main">
        <div className="sl-card sl-card-wide">
          <Link to="/login" className="sl-back">← Volver al acceso</Link>
          <span className="sl-cap sl-cap-teal">Alta de docente o estudiante</span>
          <h2 id="register-title">Crear cuenta</h2>

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate aria-labelledby="register-title">
          <div className="sl-row">
            <div>
              <label className="sl-label" htmlFor="first_name">Nombres</label>
              <div className="sl-field">
                <input
                  id="first_name"
                  name="first_name"
                  maxLength={100}
                  type="text"
                  placeholder="Ej. Juan"
                  value={formData.first_name}
                  required
                  onChange={handleChange}
                  {...fieldProps('first_name')}
                />
              </div>
              {fieldError('first_name')}
            </div>
            <div>
              <label className="sl-label" htmlFor="last_name">Apellidos</label>
              <div className="sl-field">
                <input
                  id="last_name"
                  name="last_name"
                  maxLength={100}
                  type="text"
                  placeholder="Ej. Pérez"
                  value={formData.last_name}
                  required
                  onChange={handleChange}
                  {...fieldProps('last_name')}
                />
              </div>
              {fieldError('last_name')}
            </div>
          </div>
          <div className="sl-row">
            <div>
              <label className="sl-label" htmlFor="national_id">Cédula</label>
              <div className="sl-field">
                <input
                  id="national_id"
                  name="national_id"
                  maxLength={10}
                  type="text"
                  placeholder="0000000000"
                  value={formData.national_id}
                  required
                  inputMode="numeric"
                  onChange={handleChange}
                  {...fieldProps('national_id')}
                />
              </div>
              {fieldError('national_id')}
            </div>
            <div>
              <label className="sl-label" htmlFor="phone_number">Teléfono (opcional)</label>
              <div className="sl-field">
                <input
                  id="phone_number"
                  name="phone_number"
                  maxLength={20}
                  type="tel"
                  placeholder="+593 999 999 999"
                  inputMode="tel"
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>
            <div>
              <label className="sl-label" htmlFor="faculty_institution">Facultad / Institución</label>
              <div className="sl-field">
                <input
                  id="faculty_institution"
                  name="faculty_institution"
                  maxLength={150}
                  type="text"
                  placeholder="Ej. Facultad de Ciencias Informáticas"
                  value={formData.faculty_institution}
                  required
                  onChange={handleChange}
                  {...fieldProps('faculty_institution')}
                />
              </div>
              {fieldError('faculty_institution')}
            </div>
            <div>
              <label className="sl-label" htmlFor="email">Correo institucional</label>
              <div className="sl-field">
                <input
                  id="email"
                  name="email"
                  maxLength={100}
                  type="email"
                  placeholder="nombre@uleam.edu.ec"
                  value={formData.email}
                  required
                  autoComplete="email"
                  onChange={handleChange}
                  {...fieldProps('email')}
                />
              </div>
              <p className="sl-hint">Docentes y personal: @uleam.edu.ec · Estudiantes: @live.uleam.edu.ec</p>
              {fieldError('email')}
            </div>
            <div>
              <label className="sl-label" htmlFor="password">Contraseña</label>
              <div className="sl-field">
                <input
                  id="password"
                  name="password"
                  maxLength={72}
                  type="password"
                  placeholder=""
                  value={formData.password}
                  required
                  minLength={12}
                  autoComplete="new-password"
                  onChange={handleChange}
                  {...fieldProps('password')}
                />
              </div>
              <p className="sl-hint">Entre 12 y 72 caracteres.</p>
              {fieldError('password')}
            </div>

            <button type="submit" className="sl-go" disabled={isSubmitting}>
              {isSubmitting ? 'Creando cuenta…' : 'Registrarse'}
            </button>
          </form>

          <p className="sl-new">
            ¿Ya tienes una cuenta? <Link to="/login">Inicia sesión</Link>
          </p>
        </div>
      </main>
    </div>
  );
};

export default Register;
