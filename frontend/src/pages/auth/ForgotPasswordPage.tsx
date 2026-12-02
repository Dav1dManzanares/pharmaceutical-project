import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { forgotPasswordRequest, resetPasswordRequest } from '../../api/auth.api';
import { getApiErrorMessage } from '../../api/http';
import { getHomeRouteByRole, useAuth } from '../../context/AuthContext';

type RecoveryStep = 'request' | 'reset' | 'done';

const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const ForgotPasswordPage = () => {
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();

  const initialEmail = searchParams.get('correo') ?? '';
  const initialCode = searchParams.get('codigo') ?? '';

  const [step, setStep] = useState<RecoveryStep>(
    initialEmail && /^\d{6}$/.test(initialCode) ? 'reset' : 'request',
  );
  const [correo, setCorreo] = useState(initialEmail);
  const [codigo, setCodigo] = useState(initialCode);
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to={getHomeRouteByRole(user.rol)} replace />;
  }

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const res = await forgotPasswordRequest(correo);
      setInfoMessage(res.message);
      setStep('reset');
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'No se pudo procesar la solicitud. Verifica el correo ingresado.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{6}$/.test(codigo.trim())) {
      setError('El código de verificación debe tener exactamente 6 dígitos.');
      return;
    }

    if (!PASSWORD_REGEX.test(nuevaContrasena)) {
      setError('La contraseña debe tener al menos 8 caracteres, una letra y un número.');
      return;
    }

    if (nuevaContrasena !== confirmarContrasena) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordRequest({
        correo,
        codigo: codigo.trim(),
        nuevaContrasena,
      });
      setInfoMessage(res.message);
      setStep('done');
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'No se pudo restablecer la contraseña. Revisa el código ingresado.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-wrapper">
      <div className="auth-aside" style={{ background: 'var(--teal)' }}>
        <div>
          <span className="badge badge-yellow">Recuperación segura</span>
          <h1 style={{ marginTop: 16 }}>Recupera el acceso a tu cuenta</h1>
          <p>
            Te enviaremos un código temporal de 6 dígitos a tu correo para crear una nueva
            contraseña y desbloquear tu cuenta si es necesario.
          </p>
        </div>

        <ul className="auth-aside-list">
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <Clock size={15} />
            </span>
            <span>Código de 6 dígitos válido por 30 minutos y de un solo uso</span>
          </li>
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <ShieldCheck size={15} />
            </span>
            <span>Desbloquea cuentas bloqueadas e invalida sesiones anteriores</span>
          </li>
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <KeyRound size={15} />
            </span>
            <span>Contraseña cifrada con mínimo 8 caracteres, letra y número</span>
          </li>
        </ul>
      </div>

      <div className="auth-card">
        {step === 'request' && (
          <>
            <h2>Olvidé mi contraseña</h2>
            <p className="auth-subtitle">
              Ingresa tu correo electrónico para recibir un código de restablecimiento.
            </p>

            {error && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <form className="form-grid" onSubmit={handleRequestCode}>
              <div className="form-field">
                <label htmlFor="forgot-email">Correo electrónico</label>
                <input
                  id="forgot-email"
                  type="email"
                  className="input-control"
                  placeholder="ejemplo@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              <button type="submit" className="btn btn-block" disabled={submitting}>
                <Mail size={15} />
                <span>{submitting ? 'Enviando...' : 'Enviar código de recuperación'}</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <div
              style={{
                marginTop: 22,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 13,
              }}
            >
              <Link to="/login" className="link-accent">
                Volver a iniciar sesión
              </Link>
              <button
                type="button"
                className="btn btn-soft"
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => {
                  setError(null);
                  setStep('reset');
                }}
              >
                Ya tengo un código
              </button>
            </div>
          </>
        )}

        {step === 'reset' && (
          <>
            <h2>Restablecer contraseña</h2>
            <p className="auth-subtitle">
              Ingresa el código de 6 dígitos enviado a tu correo y define tu nueva contraseña.
            </p>

            {infoMessage && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{infoMessage}</span>
              </div>
            )}

            {error && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <form className="form-grid" onSubmit={handleResetPassword}>
              <div className="form-field">
                <label htmlFor="reset-email">Correo electrónico</label>
                <input
                  id="reset-email"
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
                <label htmlFor="reset-code">Código de 6 dígitos</label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input-control"
                  placeholder="Ej. 123456"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
                <span className="form-hint">Vigencia de 30 minutos, válido para un solo uso.</span>
              </div>

              <div className="form-field">
                <label htmlFor="reset-pass">Nueva contraseña</label>
                <input
                  id="reset-pass"
                  type="password"
                  className="input-control"
                  placeholder="Mínimo 8 caracteres"
                  value={nuevaContrasena}
                  onChange={(e) => setNuevaContrasena(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                <span className="form-hint">
                  Debe incluir al menos 8 caracteres, una letra y un número.
                </span>
              </div>

              <div className="form-field">
                <label htmlFor="reset-pass-confirm">Confirmar nueva contraseña</label>
                <input
                  id="reset-pass-confirm"
                  type="password"
                  className="input-control"
                  placeholder="Repite tu nueva contraseña"
                  value={confirmarContrasena}
                  onChange={(e) => setConfirmarContrasena(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>

              <button type="submit" className="btn btn-block" disabled={submitting}>
                <KeyRound size={15} />
                <span>{submitting ? 'Guardando...' : 'Guardar nueva contraseña'}</span>
              </button>
            </form>

            <div
              style={{
                marginTop: 20,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 13,
              }}
            >
              <button
                type="button"
                className="btn btn-soft"
                style={{ padding: '7px 14px', fontSize: 12 }}
                onClick={() => {
                  setError(null);
                  setInfoMessage(null);
                  setStep('request');
                }}
              >
                <ArrowLeft size={14} />
                <span>Solicitar un nuevo código</span>
              </button>
              <Link to="/login" className="link-accent">
                Volver a iniciar sesión
              </Link>
            </div>
          </>
        )}

        {step === 'done' && (
          <div>
            <h2>Contraseña actualizada</h2>
            <p className="auth-subtitle">
              Tu acceso se ha restablecido correctamente y las sesiones anteriores fueron cerradas.
            </p>

            {infoMessage && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{infoMessage}</span>
              </div>
            )}

            <Link to="/login" className="btn btn-block">
              <span>Ir a iniciar sesión</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
};
