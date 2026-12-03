import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  createInventoryPromotion,
  deactivateInventoryPromotion,
  getInventoryPromotions,
  type InventoryPromotionDTO,
  type PromotionProductOptionDTO,
  type PromotionValidityStatus,
  updateInventoryPromotion,
} from '../../api/inventory.api';

interface PromotionFormState {
  productoId: string;
  precioPromocional: string;
  fechaInicio: string;
  fechaFin: string;
}

const VALIDITY_BADGE: Record<PromotionValidityStatus, { label: string; className: string }> = {
  VIGENTE: { label: 'Vigente', className: 'badge badge-lime' },
  PROGRAMADA: { label: 'Programada', className: 'badge badge-teal' },
  EXPIRADA: { label: 'Expirada', className: 'badge badge-yellow' },
  FINALIZADA: { label: 'Finalizada', className: 'badge badge-neutral' },
};

const toLocalDateInputValue = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateShort = (iso: string): string => {
  return new Date(iso).toLocaleDateString('es-SV', {
    dateStyle: 'medium',
  });
};

const buildEmptyForm = (products: PromotionProductOptionDTO[]): PromotionFormState => {
  const today = new Date();
  const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    productoId: products[0]?.id ?? '',
    precioPromocional: '',
    fechaInicio: toLocalDateInputValue(today),
    fechaFin: toLocalDateInputValue(nextWeek),
  };
};

export const PromotionsManagePage = () => {
  const [promotions, setPromotions] = useState<InventoryPromotionDTO[]>([]);
  const [products, setProducts] = useState<PromotionProductOptionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODAS' | PromotionValidityStatus>('TODAS');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PromotionFormState>(() => buildEmptyForm([]));

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getInventoryPromotions();
      setPromotions(data.promotions);
      setProducts(data.products);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar las promociones.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === form.productoId) ?? null,
    [products, form.productoId],
  );

  const promoPreview = useMemo(() => {
    if (!selectedProduct) return null;
    const promoPrice = Number(form.precioPromocional);
    if (Number.isNaN(promoPrice) || promoPrice <= 0) return null;
    if (promoPrice >= selectedProduct.precio) {
      return {
        valid: false,
        message: `Debe ser menor al precio regular ($${selectedProduct.precio.toFixed(2)})`,
      };
    }
    const saving = selectedProduct.precio - promoPrice;
    const pct = Math.round((saving / selectedProduct.precio) * 100);
    return {
      valid: true,
      message: `Ahorro de $${saving.toFixed(2)} (-${pct}%)`,
    };
  }, [selectedProduct, form.precioPromocional]);

  const counts = useMemo(() => {
    let vigentes = 0;
    let programadas = 0;
    let inactivas = 0;
    for (const item of promotions) {
      if (item.estadoVigencia === 'VIGENTE') vigentes += 1;
      else if (item.estadoVigencia === 'PROGRAMADA') programadas += 1;
      else inactivas += 1;
    }
    return { total: promotions.length, vigentes, programadas, inactivas };
  }, [promotions]);

  const filteredPromotions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return promotions.filter((promo) => {
      if (statusFilter !== 'TODAS' && promo.estadoVigencia !== statusFilter) return false;
      if (!term) return true;
      return (
        promo.productoNombre.toLowerCase().includes(term) ||
        promo.presentacion.toLowerCase().includes(term)
      );
    });
  }, [promotions, searchTerm, statusFilter]);

  const handleOpenCreate = () => {
    setEditingId(null);
    setForm(buildEmptyForm(products));
    setShowForm(true);
    setError(null);
    setSuccess(null);
  };

  const handleOpenEdit = (promo: InventoryPromotionDTO) => {
    setEditingId(promo.id);
    setForm({
      productoId: promo.productoId,
      precioPromocional: String(promo.precioPromocional),
      fechaInicio: toLocalDateInputValue(new Date(promo.fechaInicio)),
      fechaFin: toLocalDateInputValue(new Date(promo.fechaFin)),
    });
    setShowForm(true);
    setError(null);
    setSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!form.productoId) {
      setError('Selecciona un producto para la promoción.');
      return;
    }

    const parsedPrice = Number(form.precioPromocional);
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setError('Ingresa un precio promocional válido mayor a 0.');
      return;
    }

    if (selectedProduct && parsedPrice >= selectedProduct.precio) {
      setError(
        `El precio promocional debe ser menor al precio regular ($${selectedProduct.precio.toFixed(2)}).`,
      );
      return;
    }

    if (!form.fechaInicio || !form.fechaFin) {
      setError('Selecciona las fechas de inicio y fin.');
      return;
    }

    if (form.fechaInicio > form.fechaFin) {
      setError('La fecha de inicio debe ser menor o igual a la fecha de fin.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        productoId: form.productoId,
        precioPromocional: parsedPrice,
        fechaInicio: form.fechaInicio,
        fechaFin: form.fechaFin,
      };

      const response = editingId
        ? await updateInventoryPromotion(editingId, payload)
        : await createInventoryPromotion(payload);

      setSuccess(response.message);
      setShowForm(false);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo guardar la promoción.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (promo: InventoryPromotionDTO) => {
    setDeactivatingId(promo.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await deactivateInventoryPromotion(promo.id);
      setPromotions((prev) =>
        prev.map((item) => (item.id === promo.id ? response.promotion : item)),
      );
      setSuccess(response.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo finalizar la promoción.'));
    } finally {
      setDeactivatingId(null);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Gestión de promociones</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Crea, edita y finaliza descuentos vigentes sin solapamiento de fechas por producto.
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
          <button type="button" className="btn btn-lime" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Nueva promoción</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total promociones</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--head)', marginTop: 4 }}>
            {counts.total}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Vigentes ahora</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>
            {counts.vigentes}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Programadas</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--head)', marginTop: 4 }}>
            {counts.programadas}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Expiradas / finalizadas</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>
            {counts.inactivas}
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{success}</span>
        </div>
      )}

      {/* Formulario crear / editar promoción */}
      {showForm && (
        <section className="card" style={{ marginBottom: 24 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 16,
            }}
          >
            <div>
              <h2 style={{ fontSize: 20 }}>
                {editingId ? 'Editar promoción' : 'Crear nueva promoción'}
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                El precio promocional debe ser menor al precio regular y no puede solaparse con otra
                promoción activa del mismo producto.
              </p>
            </div>
            <button type="button" className="btn btn-soft" onClick={handleCloseForm}>
              <X size={15} />
              <span>Cerrar</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="form-grid">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: 14,
              }}
            >
              <div className="form-field">
                <label htmlFor="promo-producto">Producto *</label>
                <select
                  id="promo-producto"
                  className="input-control"
                  value={form.productoId}
                  onChange={(e) => setForm((prev) => ({ ...prev, productoId: e.target.value }))}
                  required
                >
                  <option value="">Selecciona un producto</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.nombre} — {prod.presentacion} (${prod.precio.toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="promo-precio">Precio promocional (USD) *</label>
                <input
                  id="promo-precio"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input-control"
                  value={form.precioPromocional}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, precioPromocional: e.target.value }))
                  }
                  placeholder="0.00"
                  required
                />
                {selectedProduct && (
                  <span className="form-hint">
                    Precio regular actual: ${selectedProduct.precio.toFixed(2)}
                  </span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="promo-inicio">Fecha de inicio *</label>
                <input
                  id="promo-inicio"
                  type="date"
                  className="input-control"
                  value={form.fechaInicio}
                  onChange={(e) => setForm((prev) => ({ ...prev, fechaInicio: e.target.value }))}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="promo-fin">Fecha de fin *</label>
                <input
                  id="promo-fin"
                  type="date"
                  className="input-control"
                  value={form.fechaFin}
                  onChange={(e) => setForm((prev) => ({ ...prev, fechaFin: e.target.value }))}
                  required
                />
              </div>
            </div>

            {(promoPreview || (form.fechaInicio && form.fechaFin && form.fechaInicio > form.fechaFin)) && (
              <div
                className="card-soft"
                style={{
                  padding: '12px 14px',
                  display: 'flex',
                  gap: 12,
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                {promoPreview && (
                  <span className={promoPreview.valid ? 'badge badge-lime' : 'badge badge-danger'}>
                    <Tag size={12} />
                    {promoPreview.message}
                  </span>
                )}
                {form.fechaInicio && form.fechaFin && form.fechaInicio > form.fechaFin && (
                  <span className="badge badge-danger">
                    La fecha de inicio no puede ser mayor a la fecha de fin
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-soft" onClick={handleCloseForm}>
                Cancelar
              </button>
              <button
                type="submit"
                className="btn"
                disabled={
                  submitting ||
                  (promoPreview !== null && !promoPreview.valid) ||
                  Boolean(form.fechaInicio && form.fechaFin && form.fechaInicio > form.fechaFin)
                }
              >
                {submitting
                  ? 'Guardando...'
                  : editingId
                    ? 'Guardar cambios'
                    : 'Crear promoción'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filtros y tabla de promociones */}
      <section className="card">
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
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 400 }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
              }}
            />
            <input
              className="input-control"
              style={{ paddingLeft: 36 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar promoción por producto..."
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                { value: 'TODAS', label: 'Todas' },
                { value: 'VIGENTE', label: 'Vigentes' },
                { value: 'PROGRAMADA', label: 'Programadas' },
                { value: 'EXPIRADA', label: 'Expiradas' },
                { value: 'FINALIZADA', label: 'Finalizadas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={statusFilter === opt.value ? 'btn btn-lime' : 'btn btn-soft'}
                style={{ padding: '8px 14px', fontSize: 12 }}
                onClick={() => setStatusFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--muted)' }}>
            Cargando promociones...
          </div>
        ) : filteredPromotions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--muted)' }}>
            <Percent size={28} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>No hay promociones registradas que coincidan con este filtro.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1.5px solid var(--line)',
                    textAlign: 'left',
                    color: 'var(--muted)',
                    fontSize: 12,
                  }}
                >
                  <th style={{ padding: '10px 8px' }}>Producto</th>
                  <th style={{ padding: '10px 8px' }}>Precio y ahorro</th>
                  <th style={{ padding: '10px 8px' }}>Vigencia</th>
                  <th style={{ padding: '10px 8px' }}>Estado</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredPromotions.map((promo) => {
                  const statusInfo = VALIDITY_BADGE[promo.estadoVigencia];
                  const isBusy = deactivatingId === promo.id;

                  return (
                    <tr key={promo.id} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--head)' }}>
                          {promo.productoNombre}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {promo.presentacion}
                        </div>
                      </td>

                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <s style={{ color: 'var(--muted)', fontSize: 12 }}>
                            ${promo.precioRegular.toFixed(2)}
                          </s>
                          <strong style={{ fontSize: 15, color: 'var(--forest)' }}>
                            ${promo.precioPromocional.toFixed(2)}
                          </strong>
                          <span className="badge badge-lime">-{promo.porcentajeDescuento}%</span>
                        </div>
                      </td>

                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap', fontSize: 12 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Calendar size={13} color="var(--muted)" />
                          <span>
                            {formatDateShort(promo.fechaInicio)} — {formatDateShort(promo.fechaFin)}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                        <span className={statusInfo.className}>{statusInfo.label}</span>
                      </td>

                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {promo.activa && (
                            <>
                              <button
                                type="button"
                                className="btn btn-soft"
                                style={{ padding: '6px 12px', fontSize: 12 }}
                                onClick={() => handleOpenEdit(promo)}
                                disabled={isBusy}
                              >
                                <Pencil size={13} />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: '6px 12px', fontSize: 12 }}
                                onClick={() => void handleDeactivate(promo)}
                                disabled={isBusy}
                              >
                                <Ban size={13} />
                                <span>{isBusy ? 'Finalizando...' : 'Finalizar'}</span>
                              </button>
                            </>
                          )}
                          {!promo.activa && (
                            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                              Sin acciones
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
