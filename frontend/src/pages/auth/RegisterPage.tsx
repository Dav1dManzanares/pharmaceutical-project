import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, ShieldPlus, UserPlus } from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import { getHomeRouteByRole, useAuth } from '../../context/AuthContext';

export const RegisterPage = () => {
  const { user, loading, register } = useAuth();

  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to={getHomeRouteByRole(user.rol)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setDevLink(null);

    if (contrasena.length < 8 || !/[A-Za-z]/.test(contrasena) || !/\d/.test(contrasena)) {
      setError('La contraseña debe tener al menos 8 caracteres, una letra y un número.');
      return;
    }

    if (contrasena !== confirmarContrasena) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await register({ nombre, correo, telefono, contrasena });
      setSuccessMessage(response.message);
      if (response.devVerificationLink) {
        setDevLink(response.devVerificationLink);
      }
      setNombre('');
      setCorreo('');
      setTelefono('');
      setContrasena('');
      setConfirmarContrasena('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo completar el registro.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-wrapper">
      <div className="auth-aside" style={{ background: 'var(--teal)' }}>
        <div>
          <span className="badge badge-lime">Nueva cuenta</span>
          <h1 style={{ marginTop: 16 }}>Crea tu cuenta de cliente</h1>
          <p>
            Guarda tus medicamentos favoritos, arma tu carrito por sucursal y recibe avisos cuando
            tu pedido esté listo para retiro.
          </p>
        </div>

        <ul className="auth-aside-list">
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <Mail size={15} />
            </span>
            <span>Confirmación segura vía correo electrónico (vigencia 24 h)</span>
          </li>
          <li>
            <span className="icon-circle" style={{ width: 28, height: 28 }}>
              <ShieldPlus size={15} />
            </span>
            <span>Contraseña cifrada y validación de correo único</span>
          </li>
        </ul>
      </div>

      <div className="auth-card">
        <h2>Registro</h2>
        <p className="auth-subtitle">Completa tus datos para crear tu cuenta en minutos.</p>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="alert alert-success" role="status">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <div>{successMessage}</div>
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
            <label htmlFor="reg-name">Nombre completo</label>
            <input
              id="reg-name"
              type="text"
              className="input-control"
              placeholder="Ej. María López"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-email">Correo electrónico</label>
            <input
              id="reg-email"
              type="email"
              className="input-control"
              placeholder="correo@ejemplo.com"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-phone">Teléfono</label>
            <input
              id="reg-phone"
              type="tel"
              className="input-control"
              placeholder="Ej. 7000-0000"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-pass">Contraseña</label>
            <input
              id="reg-pass"
              type="password"
              className="input-control"
              placeholder="Mínimo 8 caracteres"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              required
            />
            <span className="form-hint">Debe tener al menos 8 caracteres, una letra y un número.</span>
          </div>

          <div className="form-field">
            <label htmlFor="reg-pass-confirm">Confirmar contraseña</label>
            <input
              id="reg-pass-confirm"
              type="password"
              className="input-control"
              placeholder="Repite tu contraseña"
              value={confirmarContrasena}
              onChange={(e) => setConfirmarContrasena(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-block" disabled={submitting}>
            <UserPlus size={15} />
            <span>{submitting ? 'Creando cuenta...' : 'Crear cuenta'}</span>
          </button>
        </form>

        <p style={{ marginTop: 22, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
          ¿Ya tienes una cuenta?{' '}
          <Link to="/login" className="link-accent">
            Inicia sesión aquí
          </Link>
        </p>
      </div>
    </section>
  );
};
