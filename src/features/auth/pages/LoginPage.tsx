import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { isValidEmail } from '@/lib/validation';

const ENABLE_DEMO = import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';
const ALLOW_REGISTER = import.meta.env.VITE_ALLOW_REGISTER === 'true';

const DEMO_ACCOUNTS: ReadonlyArray<{ readonly role: string; readonly email: string }> = ENABLE_DEMO
  ? [
      { role: 'Administrador', email: 'admin@uleam.edu.ec' },
      { role: 'Secretaría', email: 'secretaria@uleam.edu.ec' },
      { role: 'Secretaría 2', email: 'secretaria2@uleam.edu.ec' },
      { role: 'Secretaría 3', email: 'secretaria3@uleam.edu.ec' },
      { role: 'Docente', email: 'docente@uleam.edu.ec' },
      { role: 'Docente 2', email: 'docente2@uleam.edu.ec' },
      { role: 'Docente 3', email: 'docente3@uleam.edu.ec' },
      { role: 'Gerencia Administrativa', email: 'gerencia@uleam.edu.ec' },
      { role: 'Gerencia Administrativa 2', email: 'gerencia2@uleam.edu.ec' },
      { role: 'Gerencia Administrativa 3', email: 'gerencia3@uleam.edu.ec' },
      { role: 'Conductor', email: 'conductor1@uleam.edu.ec' },
      { role: 'Conductor 2', email: 'conductor2@uleam.edu.ec' },
      { role: 'Conductor 3', email: 'conductor3@uleam.edu.ec' },
      { role: 'Mecánico', email: 'mecanico@uleam.edu.ec' },
      { role: 'Mecánico 2', email: 'mecanico2@uleam.edu.ec' },
      { role: 'Mecánico 3', email: 'mecanico3@uleam.edu.ec' },
      { role: 'Electricista', email: 'electricista@uleam.edu.ec' },
      { role: 'Facultad', email: 'decano@uleam.edu.ec' },
      { role: 'Facultad 2', email: 'facultad2@uleam.edu.ec' },
      { role: 'Facultad 3', email: 'facultad3@uleam.edu.ec' },
      { role: 'Estudiante', email: 'e1314433382@live.uleam.edu.ec' },
      { role: 'Estudiante 2', email: 'estudiante2@uleam.edu.ec' },
      { role: 'Estudiante 3', email: 'estudiante3@uleam.edu.ec' },
    ]
  : [];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [authNotice] = useState(() => {
    try {
      const notice = sessionStorage.getItem('auth_notice');
      sessionStorage.removeItem('auth_notice');
      return notice;
    } catch {
      return null;
    }
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Iniciar sesión | SIGMOV - ULEAM';
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const errors: typeof fieldErrors = {};
    if (!email.trim()) errors.email = 'Ingrese su correo institucional';
    else if (!isValidEmail(email.trim())) errors.email = 'Ingrese un correo válido';
    if (!password) errors.password = 'Ingrese su contraseña';
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    setIsSubmitting(true);
    try {
      const loggedUser = await login(email, password);
      let destination = '/app';
      try {
        const saved = sessionStorage.getItem('auth_redirect_to');
        const owner = sessionStorage.getItem('auth_redirect_owner');
        sessionStorage.removeItem('auth_redirect_to');
        sessionStorage.removeItem('auth_redirect_owner');
        if (owner === String(loggedUser.id) && saved?.startsWith('/') && !saved.startsWith('//')) {
          destination = saved;
        }
      } catch {
        // Use the role-specific app home when browser storage is unavailable.
      }
      if (loggedUser.must_change_password) destination = '/cambiar-contrasena';
      navigate(destination, { replace: true });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Correo o contraseña no válidos.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    if (!ENABLE_DEMO) return;
    setEmail(demoEmail);
    setPassword('password');
    setError(null);
  };

  return (
    <div className="sl-page">
      <a className="skip-link" href="#login-form">
        Saltar al formulario
      </a>
      <section className="sl-side" aria-labelledby="login-story-title">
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
          <h1 id="login-story-title">Solicitud y asignación de vehículos institucionales</h1>
        </div>
      </section>

      <main className="sl-main">
        <div className="sl-card">
          <img className="sl-card-logo" src="/brand/logo-uleam-vertical.png" alt="" aria-hidden />
          <span className="sl-cap sl-cap-teal">Acceso institucional</span>
          <h2 id="login-title">Iniciar sesión</h2>

          {error && (
            <div id="login-error" className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
          {authNotice && (
            <div className="alert alert-info" role="status">
              {authNotice}
            </div>
          )}

          <form
            id="login-form"
            onSubmit={(event) => void handleSubmit(event)}
            noValidate
            aria-labelledby="login-title"
          >
            <label className="sl-label" htmlFor="email">
              Correo institucional
            </label>
            <div className="sl-field">
              <input
                id="email"
                type="email"
                placeholder="nombre@uleam.edu.ec"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                required
                disabled={isSubmitting}
                aria-invalid={fieldErrors.email || error ? true : undefined}
                aria-describedby={fieldErrors.email ? 'email-error' : error ? 'login-error' : undefined}
              />
            </div>
            {fieldErrors.email && (
              <p id="email-error" className="form-error" role="alert">
                {fieldErrors.email}
              </p>
            )}

            <label className="sl-label" htmlFor="password">
              Contraseña
            </label>
            <div className="sl-field">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                required
                disabled={isSubmitting}
                aria-invalid={fieldErrors.password || error ? true : undefined}
                aria-describedby={fieldErrors.password ? 'password-error' : error ? 'login-error' : undefined}
              />
              <button
                type="button"
                className="sl-show"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
            {fieldErrors.password && (
              <p id="password-error" className="form-error" role="alert">
                {fieldErrors.password}
              </p>
            )}

            <button type="submit" className="sl-go" disabled={isSubmitting}>
              {isSubmitting ? 'Verificando…' : 'Ingresar'}
            </button>
          </form>

          {ENABLE_DEMO && (
            <details className="sl-demo">
              <summary>Cuentas de demostración académica</summary>
              <p>
                Rellenan el formulario con usuarios de prueba. Contraseña:{' '}
                <code>password</code>.
              </p>
              <div className="auth-demo-grid">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="auth-demo-chip"
                    onClick={() => fillDemo(account.email)}
                    disabled={isSubmitting}
                  >
                    {account.role}
                  </button>
                ))}
              </div>
            </details>
          )}

          {ALLOW_REGISTER && (
            <p className="sl-new">
              ¿Docente o estudiante nuevo? <Link to="/register">Solicitar alta</Link>
            </p>
          )}
          <p className="sl-foot">Dirección de Transporte y Movilidad · Campus Matriz Manta</p>
        </div>
      </main>
    </div>
  );
}
