import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { resendVerificationRequest } from '../../api/auth.api';
import { getApiErrorMessage } from '../../api/http';
import { getHomeRouteByRole, useAuth } from '../../context/AuthContext';

export const LoginPage = () => {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mantenerSesion, setMantenerSesion] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from;

  if (!loading && user) {
    return <Navigate to={getHomeRouteByRole(user.rol)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setResendFeedback(null);
    setDevLink(null);
    setSubmitting(true);

    try {
      const loggedUser = await login({ correo, contrasena, mantenerSesion });
      const target = fromPath && fromPath !== '/login' ? fromPath : getHomeRouteByRole(loggedUser.rol);
      navigate(target, { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'No se pudo iniciar sesión. Verifica tus credenciales.');
      setError(msg);
      if (msg.toLowerCase().includes('confirmar tu cuenta')) {
        setNeedsVerification(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!correo.trim()) return;
    setResending(true);
    setResendFeedback(null);
    setDevLink(null);
    try {
      const res = await resendVerificationRequest(correo);
      setResendFeedback({ ok: true, text: res.message });
      if (res.devVerificationLink) {
        setDevLink(res.devVerificationLink);
      }
    } catch (err) {
      setResendFeedback({
        ok: false,
        text: getApiErrorMessage(err, 'No se pudo reenviar el enlace.'),
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <section className="auth-wrapper">
      <div className="auth-aside">
        <div>
          <span className="badge badge-yellow">Acceso seguro</span>
          <h1 style={{ marginTop: 16 }}>Bienvenido a Farmacia La Bendición</h1>
          <p>
            Consulta disponibilidad en tiempo real por sucursal, arma tu carrito y retira tu pedido
            en farmacia sin filas.
          </p>
        </div>

        <ul className="auth-aside-list">
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <ShieldCheck size={15} />
            </span>
            <span>Acceso protegido por rol y bloqueo automático ante intentos fallidos</span>
          </li>
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <MapPin size={15} />
            </span>
            <span>Retiro y pago presencial en tu sucursal preferida</span>
          </li>
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <CheckCircle2 size={15} />
            </span>
            <span>Precios finales con IVA incluido y comprobante inmediato</span>
          </li>
        </ul>
      </div>

      <div className="auth-card">
        <h2>Iniciar sesión</h2>
        <p className="auth-subtitle">Ingresa tus credenciales para acceder a tu cuenta.</p>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <div>{error}</div>
              {needsVerification && (
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleResend}
                    disabled={resending || !correo.trim()}
                  >
                    <RefreshCw size={14} />
                    <span>{resending ? 'Reenviando...' : 'Reenviar enlace de confirmación'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {resendFeedback && (
          <div
            className={`alert ${resendFeedback.ok ? 'alert-success' : 'alert-error'}`}
            role="status"
          >
            {resendFeedback.ok ? (
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div>
              <div>{resendFeedback.text}</div>
              {devLink && (
                <div style={{ marginTop: 8 }}>
                  <a href={devLink} className="link-accent">
                    Abrir enlace de confirmación (modo desarrollo)
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              type="email"
              className="input-control"
              placeholder="ejemplo@correo.com"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              className="input-control"
              placeholder="Ingresa tu contraseña"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <div className="form-row-between">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={mantenerSesion}
                onChange={(e) => setMantenerSesion(e.target.checked)}
              />
              <span>Mantener sesión iniciada (30 días)</span>
            </label>

            <Link to="/recuperar-contrasena" className="link-accent">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          <button type="submit" className="btn btn-block" disabled={submitting}>
            <Lock size={15} />
            <span>{submitting ? 'Ingresando...' : 'Iniciar sesión'}</span>
            <ArrowRight size={15} />
          </button>
        </form>

        <p style={{ marginTop: 22, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
          ¿Aún no tienes cuenta?{' '}
          <Link to="/registro" className="link-accent">
            Crear cuenta gratis
          </Link>
        </p>
      </div>
    </section>
  );
};
