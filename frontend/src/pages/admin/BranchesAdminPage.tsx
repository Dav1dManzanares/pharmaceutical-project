import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  RefreshCw,
} from 'lucide-react';
import {
  createBranchRequest,
  getAdminBranchesRequest,
  updateBranchRequest,
} from '../../api/admin.api';
import { getApiErrorMessage } from '../../api/http';
import type { BranchDTO } from '../../types';
import { AdminModal } from './AdminModal';

interface BranchFormState {
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: string;
  longitud: string;
  activa: boolean;
}

const EMPTY_FORM: BranchFormState = {
  nombre: '',
  direccion: '',
  municipio: '',
  telefono: '',
  horario: '',
  latitud: '',
  longitud: '',
  activa: true,
};

export const BranchesAdminPage = () => {
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminBranchesRequest();
      setBranches(res.branches);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar el listado de sucursales.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const openCreateModal = () => {
    setFormError(null);
    setEditingBranchId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (branch: BranchDTO) => {
    setFormError(null);
    setEditingBranchId(branch.id);
    setForm({
      nombre: branch.nombre,
      direccion: branch.direccion,
      municipio: branch.municipio,
      telefono: branch.telefono,
      horario: branch.horario,
      latitud: branch.latitud !== null ? String(branch.latitud) : '',
      longitud: branch.longitud !== null ? String(branch.longitud) : '',
      activa: branch.activa,
    });
    setShowModal(true);
  };

  const closeModal = useCallback(() => {
    setShowModal(false);
    setFormError(null);
    setEditingBranchId(null);
    setForm(EMPTY_FORM);
  }, []);

  const parseOptionalCoordinate = (raw: string, label: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      throw new Error(`El campo ${label} debe ser un número válido.`);
    }
    return parsed;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    let latitud: number | null;
    let longitud: number | null;
    try {
      latitud = parseOptionalCoordinate(form.latitud, 'latitud');
      longitud = parseOptionalCoordinate(form.longitud, 'longitud');
    } catch (coordErr) {
      setFormError(coordErr instanceof Error ? coordErr.message : 'Coordenadas inválidas.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        nombre: form.nombre,
        direccion: form.direccion,
        municipio: form.municipio,
        telefono: form.telefono,
        horario: form.horario,
        latitud,
        longitud,
        activa: form.activa,
      };

      if (editingBranchId) {
        const res = await updateBranchRequest(editingBranchId, payload);
        setBranches((prev) => prev.map((b) => (b.id === editingBranchId ? res.branch : b)));
        setFeedback(res.message);
      } else {
        const res = await createBranchRequest(payload);
        setBranches((prev) => [...prev, res.branch].sort((a, b) => a.nombre.localeCompare(b.nombre)));
        setFeedback(res.message);
      }

      closeModal();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'No se pudo guardar la sucursal.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (branch: BranchDTO) => {
    setError(null);
    setFeedback(null);
    setTogglingId(branch.id);
    try {
      const res = await updateBranchRequest(branch.id, { activa: !branch.activa });
      setBranches((prev) => prev.map((b) => (b.id === branch.id ? res.branch : b)));
      setFeedback(
        res.branch.activa
          ? `Sucursal "${res.branch.nombre}" activada correctamente.`
          : `Sucursal "${res.branch.nombre}" desactivada correctamente.`,
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cambiar el estado de la sucursal.'));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <span className="badge badge-lime">
            <Building2 size={13} />
            <span>Configuración operativa</span>
          </span>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>Sucursales</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            Administra ubicaciones, teléfonos y horarios de atención (incluidos días festivos).
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void loadBranches()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Actualizar</span>
          </button>
          <button type="button" className="btn" onClick={openCreateModal}>
            <Plus size={15} />
            <span>Nueva sucursal</span>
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

      {loading ? (
        <div className="auth-card" style={{ textAlign: 'center', color: 'var(--muted)' }}>
          Cargando sucursales...
        </div>
      ) : branches.length === 0 ? (
        <div className="auth-card" style={{ textAlign: 'center', color: 'var(--muted)' }}>
          Aún no hay sucursales registradas.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
            gap: 18,
          }}
        >
          {branches.map((branch) => (
            <article
              key={branch.id}
              className="auth-card"
              style={{
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: 19, margin: 0 }}>{branch.nombre}</h2>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{branch.municipio}</span>
                  </div>
                  <span className={`badge ${branch.activa ? 'badge-lime' : 'badge-danger'}`}>
                    {branch.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </div>

                <div style={{ display: 'grid', gap: 8, fontSize: 13, color: 'var(--text)' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <MapPin size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--forest)' }} />
                    <span>{branch.direccion}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Phone size={15} style={{ flexShrink: 0, color: 'var(--forest)' }} />
                    <span>{branch.telefono}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <Clock size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--forest)' }} />
                    <span>{branch.horario}</span>
                  </div>
                  {branch.latitud !== null && branch.longitud !== null && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                        color: 'var(--muted)',
                      }}
                    >
                      <Compass size={14} style={{ flexShrink: 0 }} />
                      <span>
                        {branch.latitud}, {branch.longitud}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 8,
                  paddingTop: 12,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => openEditModal(branch)}
                >
                  <Pencil size={13} />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  className={`btn ${branch.activa ? 'btn-danger' : 'btn-lime'}`}
                  style={{ padding: '8px 14px', fontSize: 12 }}
                  disabled={togglingId === branch.id}
                  onClick={() => void handleToggleActive(branch)}
                >
                  <Power size={13} />
                  <span>
                    {togglingId === branch.id
                      ? 'Guardando...'
                      : branch.activa
                        ? 'Desactivar'
                        : 'Activar'}
                  </span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <AdminModal
        open={showModal}
        title={editingBranchId ? 'Editar sucursal' : 'Registrar nueva sucursal'}
        subtitle="Esta información se refleja en el catálogo público, horarios y búsqueda por cercanía."
        onClose={closeModal}
      >
        {formError && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{formError}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
            }}
          >
            <div className="form-field">
              <label htmlFor="branch-name">Nombre de sucursal</label>
              <input
                id="branch-name"
                type="text"
                className="input-control"
                placeholder="Ej. Sucursal Sur"
                value={form.nombre}
                onChange={(e) => setForm((prev) => ({ ...prev, nombre: e.target.value }))}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="branch-city">Municipio / Zona</label>
              <input
                id="branch-city"
                type="text"
                className="input-control"
                placeholder="Ej. San Miguel"
                value={form.municipio}
                onChange={(e) => setForm((prev) => ({ ...prev, municipio: e.target.value }))}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="branch-phone">Teléfono</label>
              <input
                id="branch-phone"
                type="tel"
                className="input-control"
                placeholder="Ej. 2661-3030"
                value={form.telefono}
                onChange={(e) => setForm((prev) => ({ ...prev, telefono: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="branch-address">Dirección exacta</label>
            <input
              id="branch-address"
              type="text"
              className="input-control"
              placeholder="Calle, avenida, número de local y referencia"
              value={form.direccion}
              onChange={(e) => setForm((prev) => ({ ...prev, direccion: e.target.value }))}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="branch-schedule">Horario de atención (incluidos días festivos)</label>
            <input
              id="branch-schedule"
              type="text"
              className="input-control"
              placeholder="Ej. Lunes a Sábado 7:00 a. m. - 9:00 p. m. | Domingos y festivos 8:00 a. m. - 6:00 p. m."
              value={form.horario}
              onChange={(e) => setForm((prev) => ({ ...prev, horario: e.target.value }))}
              required
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 16,
            }}
          >
            <div className="form-field">
              <label htmlFor="branch-lat">Latitud (opcional)</label>
              <input
                id="branch-lat"
                type="text"
                className="input-control"
                placeholder="Ej. 13.4834"
                value={form.latitud}
                onChange={(e) => setForm((prev) => ({ ...prev, latitud: e.target.value }))}
              />
            </div>

            <div className="form-field">
              <label htmlFor="branch-lng">Longitud (opcional)</label>
              <input
                id="branch-lng"
                type="text"
                className="input-control"
                placeholder="Ej. -88.1833"
                value={form.longitud}
                onChange={(e) => setForm((prev) => ({ ...prev, longitud: e.target.value }))}
              />
            </div>
          </div>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.activa}
              onChange={(e) => setForm((prev) => ({ ...prev, activa: e.target.checked }))}
            />
            <span>Sucursal activa y visible para atención al público</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-soft" onClick={closeModal}>
              Cancelar
            </button>
            <button type="submit" className="btn" disabled={submitting}>
              <span>
                {submitting
                  ? 'Guardando...'
                  : editingBranchId
                    ? 'Guardar cambios'
                    : 'Crear sucursal'}
              </span>
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
