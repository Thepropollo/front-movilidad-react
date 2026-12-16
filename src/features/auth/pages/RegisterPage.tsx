import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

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
    role_name: 'docente',
  });

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await register(formData);
      navigate('/app');
    } catch (err: unknown) {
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

          <form onSubmit={handleSubmit} aria-labelledby="register-title">
          <div className="sl-row">
            <div>
              <label className="sl-label" htmlFor="first_name">Nombres</label>
              <div className="sl-field">
                <input
                  id="first_name"
                  name="first_name"
                  type="text"
                  placeholder="Ej. Juan"
                  value={formData.first_name}
                  required
                  onChange={handleChange}
                />
              </div>
            </div>
            <div>
              <label className="sl-label" htmlFor="last_name">Apellidos</label>
              <div className="sl-field">
                <input
                  id="last_name"
                  name="last_name"
                  type="text"
                  placeholder="Ej. Pérez"
                  value={formData.last_name}
                  required
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>
          <div className="sl-row">
            <div>
              <label className="sl-label" htmlFor="national_id">Cédula</label>
              <div className="sl-field">
                <input
                  id="national_id"
                  name="national_id"
                  type="text"
                  placeholder="0000000000"
                  value={formData.national_id}
                  required
                  inputMode="numeric"
                  onChange={handleChange}
                />
              </div>
            </div>
            <div>
              <label className="sl-label" htmlFor="phone_number">Teléfono (opcional)</label>
              <div className="sl-field">
                <input
                  id="phone_number"
                  name="phone_number"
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
                  type="text"
                  placeholder="Ej. Facultad de Ciencias Informáticas"
                  value={formData.faculty_institution}
                  required
                  onChange={handleChange}
                />
              </div>
            </div>
            <div>
              <label className="sl-label" htmlFor="role_name">Rol</label>
              <div className="sl-field">
                <select
                  id="role_name"
                  name="role_name"
                  value={formData.role_name}
                  onChange={handleChange}
                >
                  <option value="docente">Docente</option>
                  <option value="estudiante">Estudiante</option>
                </select>
              </div>
            </div>
            <div>
              <label className="sl-label" htmlFor="email">Correo institucional</label>
              <div className="sl-field">
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="nombre@uleam.edu.ec"
                  value={formData.email}
                  required
                  autoComplete="email"
                  onChange={handleChange}
                />
              </div>
            </div>
            <div>
              <label className="sl-label" htmlFor="password">Contraseña</label>
              <div className="sl-field">
                <input
                  id="password"
                  name="password"
                  type="password"
                  placeholder=""
                  value={formData.password}
                  required
                  minLength={12}
                  autoComplete="new-password"
                  onChange={handleChange}
                />
              </div>
              <p className="sl-hint">Mínimo 12 caracteres.</p>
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
