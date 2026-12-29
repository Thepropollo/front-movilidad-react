import { useState, type FormEvent } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '../api';

const MIN_LENGTH = 12;
const HAS_LETTER = /[A-Za-z]/;
const HAS_NUMBER = /\d/;

export default function ChangePasswordPage() {
  const { isAuthenticated, fetchCurrentUser } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!currentPassword) return setError('Ingrese su contraseña actual.');
    if (password.length < MIN_LENGTH || !HAS_LETTER.test(password) || !HAS_NUMBER.test(password)) {
      return setError(`La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres, con letras y números.`);
    }
    if (password !== confirmation) return setError('La confirmación no coincide con la nueva contraseña.');

    setIsSubmitting(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        password,
        password_confirmation: confirmation,
      });
      await fetchCurrentUser();
      navigate('/app', { replace: true });
    } catch (err: unknown) {
      const data = axios.isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(err)
        ? err.response?.data
        : undefined;
      const firstFieldError = data?.errors ? Object.values(data.errors).flat()[0] : undefined;
      setError(firstFieldError ?? data?.message ?? 'No se pudo cambiar la contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sl-page">
      <a className="skip-link" href="#change-password-form">
        Saltar al formulario
      </a>
      <section className="sl-side" aria-labelledby="change-password-story-title">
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
          <h1 id="change-password-story-title">Solicitud y asignación de vehículos institucionales</h1>
        </div>
      </section>

      <main className="sl-main">
        <div className="sl-card">
          <img className="sl-card-logo" src="/brand/logo-uleam-vertical.png" alt="" aria-hidden />
          <span className="sl-cap sl-cap-teal">Acceso institucional</span>
          <h2 id="change-password-title">Cambiar contraseña</h2>
          <p>
            Su contraseña fue restablecida. Elija una nueva de al menos 12 caracteres con letras y números.
          </p>

          {error && (
            <div id="change-password-error" className="alert alert-danger" role="alert">
              {error}
            </div>
          )}

          <form
            id="change-password-form"
            onSubmit={(event) => void handleSubmit(event)}
            noValidate
            aria-labelledby="change-password-title"
          >
            <label className="sl-label" htmlFor="current-password">
              Contraseña actual
            </label>
            <div className="sl-field">
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <label className="sl-label" htmlFor="new-password">
              Nueva contraseña
            </label>
            <div className="sl-field">
              <input
                id="new-password"
                type="password"
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <label className="sl-label" htmlFor="confirm-password">
              Confirmar nueva contraseña
            </label>
            <div className="sl-field">
              <input
                id="confirm-password"
                type="password"
                maxLength={72}
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <button type="submit" className="sl-go" disabled={isSubmitting}>
              {isSubmitting ? 'Guardando…' : 'Guardar nueva contraseña'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
