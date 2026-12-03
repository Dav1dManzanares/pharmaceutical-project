import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  createInternalUserRequest,
  getAdminBranchesRequest,
  getAdminUsersRequest,
  updateUserStatusRequest,
  type AdminUserDTO,
} from '../../api/admin.api';
import { getApiErrorMessage } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { EstadoCuenta, Rol, type BranchDTO } from '../../types';
import { AdminModal } from './AdminModal';

const ROLE_LABELS: Record<Rol, string> = {
  [Rol.ADMIN_SISTEMA]: 'Administrador',
  [Rol.PROPIETARIO]: 'Propietario',
  [Rol.EMPLEADO]: 'Empleado',
  [Rol.CLIENTE]: 'Cliente',
};

const ROLE_BADGES: Record<Rol, string> = {
  [Rol.ADMIN_SISTEMA]: 'badge-lime',
  [Rol.PROPIETARIO]: 'badge-teal',
  [Rol.EMPLEADO]: 'badge-yellow',
  [Rol.CLIENTE]: 'badge-neutral',
};

const STATUS_LABELS: Record<EstadoCuenta, string> = {
  [EstadoCuenta.ACTIVA]: 'Activa',
  [EstadoCuenta.DESACTIVADA]: 'Desactivada',
  [EstadoCuenta.PENDIENTE_CONFIRMACION]: 'Pendiente',
  [EstadoCuenta.BLOQUEADA]: 'Bloqueada',
};

const STATUS_BADGES: Record<EstadoCuenta, string> = {
  [EstadoCuenta.ACTIVA]: 'badge-lime',
  [EstadoCuenta.DESACTIVADA]: 'badge-danger',
  [EstadoCuenta.PENDIENTE_CONFIRMACION]: 'badge-yellow',
  [EstadoCuenta.BLOQUEADA]: 'badge-peach',
};

export const UsersAdminPage = () => {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<AdminUserDTO[]>([]);
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [rol, setRol] = useState<Rol.EMPLEADO | Rol.PROPIETARIO>(Rol.EMPLEADO);
  const [sucursalId, setSucursalId] = useState('');
  const [codigoEmpleado, setCodigoEmpleado] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, branchesRes] = await Promise.all([
        getAdminUsersRequest(),
        getAdminBranchesRequest(),
      ]);
      setUsers(usersRes.users);
      setBranches(branchesRes.branches);
      if (branchesRes.branches.length > 0) {
        setSucursalId((prev) => prev || branchesRes.branches[0].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar el listado de usuarios y sucursales.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return users.filter((item) => {
      if (roleFilter !== 'ALL' && item.rol !== roleFilter) return false;
      if (!query) return true;
      return (
        item.nombre.toLowerCase().includes(query) ||
        item.correo.toLowerCase().includes(query) ||
        (item.codigoEmpleado ?? '').toLowerCase().includes(query)
      );
    });
  }, [users, roleFilter, searchTerm]);

  const resetForm = useCallback(() => {
    setFormError(null);
    setNombre('');
    setCorreo('');
    setTelefono('');
    setContrasena('');
    setRol(Rol.EMPLEADO);
    setSucursalId(branches[0]?.id ?? '');
    setCodigoEmpleado('');
  }, [branches]);

  const openCreateModal = () => {
    resetForm();
    setShowCreateModal(true);
  };

  const closeCreateModal = useCallback(() => {
    setShowCreateModal(false);
    resetForm();
  }, [resetForm]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await createInternalUserRequest({
        nombre,
        correo,
        telefono,
        contrasena,
        rol,
        sucursalId: rol === Rol.EMPLEADO ? sucursalId : null,
        codigoEmpleado: rol === Rol.EMPLEADO ? codigoEmpleado : null,
      });

      setUsers((prev) => [res.user, ...prev]);
      setFeedback(res.message);
      closeCreateModal();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'No se pudo crear la cuenta interna.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (target: AdminUserDTO) => {
    const nuevoEstado =
      target.estado === EstadoCuenta.DESACTIVADA
        ? EstadoCuenta.ACTIVA
        : EstadoCuenta.DESACTIVADA;

    setError(null);
    setFeedback(null);
    setUpdatingId(target.id);

    try {
      const res = await updateUserStatusRequest(target.id, nuevoEstado);
      setUsers((prev) => prev.map((item) => (item.id === target.id ? res.user : item)));
      setFeedback(res.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo actualizar el estado de la cuenta.'));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <span className="badge badge-lime">
            <ShieldCheck size={13} />
            <span>Administración del sistema</span>
          </span>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>Usuarios y roles</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Crea cuentas internas de empleados y propietarios, y controla el acceso a la plataforma.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Actualizar</span>
          </button>
          <button type="button" className="btn" onClick={openCreateModal}>
            <UserPlus size={15} />
            <span>Nueva cuenta interna</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{feedback}</span>
        </div>
      )}

      <section className="auth-card" style={{ padding: 24 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-neutral">
              <Users size={13} />
              <span>{filteredUsers.length} cuenta(s)</span>
            </span>

            {(
              [
                ['ALL', 'Todos'],
                [Rol.EMPLEADO, 'Empleados'],
                [Rol.PROPIETARIO, 'Propietarios'],
                [Rol.ADMIN_SISTEMA, 'Admins'],
                [Rol.CLIENTE, 'Clientes'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`btn ${roleFilter === value ? 'btn-lime' : 'btn-soft'}`}
                style={{ padding: '7px 14px', fontSize: 12 }}
                onClick={() => setRoleFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', minWidth: 240 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
              }}
            />
            <input
              type="search"
              className="input-control"
              style={{ paddingLeft: 36, paddingTop: 8, paddingBottom: 8, fontSize: 13 }}
              placeholder="Buscar por nombre, correo o código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '24px 0' }}>
            Cargando usuarios...
          </p>
        ) : filteredUsers.length === 0 ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '24px 0' }}>
            No se encontraron cuentas con los criterios seleccionados.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px', color: 'var(--muted)', fontWeight: 600 }}>
                    Usuario
                  </th>
                  <th style={{ padding: '10px 12px', color: 'var(--muted)', fontWeight: 600 }}>
                    Rol
                  </th>
                  <th style={{ padding: '10px 12px', color: 'var(--muted)', fontWeight: 600 }}>
                    Sucursal / Código
                  </th>
                  <th style={{ padding: '10px 12px', color: 'var(--muted)', fontWeight: 600 }}>
                    Estado
                  </th>
                  <th
                    style={{
                      padding: '10px 12px',
                      color: 'var(--muted)',
                      fontWeight: 600,
                      textAlign: 'right',
                    }}
                  >
                    Acceso
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((item) => {
                  const isSelf = currentUser?.id === item.id;
                  const isDeactivated = item.estado === EstadoCuenta.DESACTIVADA;

                  return (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--head)' }}>{item.nombre}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {item.correo} · {item.telefono}
                        </div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span className={`badge ${ROLE_BADGES[item.rol]}`}>
                          {ROLE_LABELS[item.rol]}
                        </span>
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text)' }}>
                        {item.rol === Rol.EMPLEADO ? (
                          <div>
                            <div style={{ fontWeight: 500 }}>
                              {item.sucursalNombre ?? 'Sin sucursal'}
                            </div>
                            {item.codigoEmpleado && (
                              <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                                Código: {item.codigoEmpleado}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span className={`badge ${STATUS_BADGES[item.estado]}`}>
                          {STATUS_LABELS[item.estado]}
                        </span>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right' }}>
                        {isSelf ? (
                          <span className="badge badge-neutral">Tu cuenta</span>
                        ) : (
                          <button
                            type="button"
                            className={`btn ${isDeactivated ? 'btn-lime' : 'btn-danger'}`}
                            style={{ padding: '7px 14px', fontSize: 12 }}
                            disabled={updatingId === item.id}
                            onClick={() => void handleToggleStatus(item)}
                          >
                            <Power size={13} />
                            <span>
                              {updatingId === item.id
                                ? 'Guardando...'
                                : isDeactivated
                                  ? 'Activar'
                                  : 'Desactivar'}
                            </span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AdminModal
        open={showCreateModal}
        title="Crear cuenta interna"
        subtitle="Las cuentas creadas por administración quedan activas de inmediato."
        onClose={closeCreateModal}
      >
        {formError && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{formError}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleCreateUser}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
            }}
          >
            <div className="form-field">
              <label htmlFor="admin-user-name">Nombre completo</label>
              <input
                id="admin-user-name"
                type="text"
                className="input-control"
                placeholder="Ej. Ana Martínez"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="admin-user-email">Correo electrónico</label>
              <input
                id="admin-user-email"
                type="email"
                className="input-control"
                placeholder="usuario@farmacia.local"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="admin-user-phone">Teléfono</label>
              <input
                id="admin-user-phone"
                type="tel"
                className="input-control"
                placeholder="Ej. 7000-0000"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="admin-user-pass">Contraseña inicial</label>
              <input
                id="admin-user-pass"
                type="password"
                className="input-control"
                placeholder="Mínimo 8 caracteres"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                required
              />
              <span className="form-hint">Al menos 8 caracteres, una letra y un número.</span>
            </div>

            <div className="form-field">
              <label htmlFor="admin-user-role">Rol asignado</label>
              <select
                id="admin-user-role"
                className="input-control"
                value={rol}
                onChange={(e) => setRol(e.target.value as Rol.EMPLEADO | Rol.PROPIETARIO)}
              >
                <option value={Rol.EMPLEADO}>Empleado</option>
                <option value={Rol.PROPIETARIO}>Propietario</option>
              </select>
            </div>

            {rol === Rol.EMPLEADO && (
              <>
                <div className="form-field">
                  <label htmlFor="admin-user-branch">Sucursal asignada</label>
                  <select
                    id="admin-user-branch"
                    className="input-control"
                    value={sucursalId}
                    onChange={(e) => setSucursalId(e.target.value)}
                    required
                  >
                    <option value="">Selecciona una sucursal</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.nombre} ({branch.municipio})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="admin-user-code">Código de empleado</label>
                  <input
                    id="admin-user-code"
                    type="text"
                    className="input-control"
                    placeholder="Ej. EMP-002"
                    value={codigoEmpleado}
                    onChange={(e) => setCodigoEmpleado(e.target.value)}
                    required
                  />
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-soft" onClick={closeCreateModal}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={submitting}>
              <UserPlus size={15} />
              <span>{submitting ? 'Guardando...' : 'Crear cuenta'}</span>
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
