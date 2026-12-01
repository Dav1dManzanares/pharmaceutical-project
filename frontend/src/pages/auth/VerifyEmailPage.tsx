import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { resendVerificationRequest, verifyEmailRequest } from '../../api/auth.api';
import { getApiErrorMessage } from '../../api/http';

export const VerifyEmailPage = () => {
  const { token } = useParams<{ token: string }>();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Validando tu enlace de confirmación...');

  const [correo, setCorreo] = useState('');
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Enlace de confirmación inválido.');
      return;
    }

    let cancelled = false;
    verifyEmailRequest(token)
      .then((res) => {
        if (!cancelled) {
          setStatus('success');
          setMessage(res.message);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus('error');
          setMessage(getApiErrorMessage(err, 'El enlace es inválido o ha expirado.'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    setResending(true);
    setResendInfo(null);
    setDevLink(null);

    try {
      const res = await resendVerificationRequest(correo);
      setResendInfo(res.message);
      if (res.devVerificationLink) {
        setDevLink(res.devVerificationLink);
      }
    } catch (err) {
      setResendInfo(getApiErrorMessage(err, 'No se pudo reenviar el enlace.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <section style={{ maxWidth: 540, margin: '36px auto' }}>
      <div className="auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <span className="icon-circle icon-circle-lime">
            {status === 'success' ? (
              <CheckCircle2 size={20} />
            ) : status === 'error' ? (
              <AlertCircle size={20} />
            ) : (
              <Mail size={20} />
            )}
          </span>
          <h2>Confirmación de cuenta</h2>
        </div>

        <div
          className={`alert ${
            status === 'success'
              ? 'alert-success'
              : status === 'error'
                ? 'alert-error'
                : 'alert-warning'
          }`}
        >
          <span>{message}</span>
        </div>

        {status === 'success' && (
          <Link to="/login" className="btn btn-block">
            Ir a iniciar sesión
          </Link>
        )}

        {status === 'error' && (
          <form className="form-grid" onSubmit={handleResend} style={{ marginTop: 18 }}>
            <div className="form-field">
              <label htmlFor="resend-email">Solicitar un nuevo enlace de confirmación</label>
              <input
                id="resend-email"
                type="email"
                className="input-control"
                placeholder="Ingresa tu correo registrado"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-block" disabled={resending}>
              <RefreshCw size={15} />
              <span>{resending ? 'Enviando...' : 'Reenviar enlace de confirmación'}</span>
            </button>

            {resendInfo && (
              <div className="alert alert-success" style={{ marginTop: 4 }}>
                <div>
                  <div>{resendInfo}</div>
                  {devLink && (
                    <div style={{ marginTop: 6 }}>
                      <a href={devLink} className="link-accent">
                        Abrir nuevo enlace (modo desarrollo)
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </section>
  );
};
