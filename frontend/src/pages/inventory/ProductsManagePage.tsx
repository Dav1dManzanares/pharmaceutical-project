import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  EyeOff,
  Image as ImageIcon,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  createInventoryProduct,
  getInventoryProducts,
  type InventoryBranchDTO,
  type InventoryCategoryDTO,
  type InventoryProductDTO,
  type ProductPayload,
  updateInventoryProduct,
  updateInventoryProductStatus,
} from '../../api/inventory.api';
import { CondicionVenta, EstadoProducto } from '../../types';

interface BranchStockFormRow {
  sucursalId: string;
  sucursalNombre: string;
  cantidad: string;
  umbralMinimo: string;
  reservada: number;
}

interface ProductFormState {
  nombre: string;
  presentacion: string;
  categoriaId: string;
  precio: string;
  condicionVenta: CondicionVenta;
  estado: EstadoProducto;
  componentesActivos: string;
  descripcion: string;
  modoUso: string;
  contraindicaciones: string;
  imagenFrente: string;
  imagenReverso: string;
  existencias: BranchStockFormRow[];
}

const STATUS_LABELS: Record<EstadoProducto, string> = {
  [EstadoProducto.PUBLICADO]: 'Publicado',
  [EstadoProducto.BORRADOR]: 'Borrador',
  [EstadoProducto.INACTIVO]: 'Desactivado',
};

const STATUS_BADGE_CLASS: Record<EstadoProducto, string> = {
  [EstadoProducto.PUBLICADO]: 'badge badge-lime',
  [EstadoProducto.BORRADOR]: 'badge badge-yellow',
  [EstadoProducto.INACTIVO]: 'badge badge-neutral',
};

const buildEmptyForm = (
  categories: InventoryCategoryDTO[],
  branches: InventoryBranchDTO[],
): ProductFormState => ({
  nombre: '',
  presentacion: '',
  categoriaId: categories[0]?.id ?? '',
  precio: '',
  condicionVenta: CondicionVenta.VENTA_LIBRE,
  estado: EstadoProducto.BORRADOR,
  componentesActivos: '',
  descripcion: '',
  modoUso: '',
  contraindicaciones: '',
  imagenFrente: '',
  imagenReverso: '',
  existencias: branches.map((branch) => ({
    sucursalId: branch.id,
    sucursalNombre: branch.nombre,
    cantidad: '0',
    umbralMinimo: '5',
    reservada: 0,
  })),
});

const buildEditForm = (
  product: InventoryProductDTO,
  branches: InventoryBranchDTO[],
): ProductFormState => {
  const stockByBranch = new Map(product.existencias.map((item) => [item.sucursalId, item]));

  return {
    nombre: product.nombre,
    presentacion: product.presentacion,
    categoriaId: product.categoriaId,
    precio: String(product.precio),
    condicionVenta: product.condicionVenta,
    estado: product.estado,
    componentesActivos: product.componentesActivos,
    descripcion: product.descripcion,
    modoUso: product.modoUso,
    contraindicaciones: product.contraindicaciones,
    imagenFrente: product.imagenes[0] ?? '',
    imagenReverso: product.imagenes[1] ?? '',
    existencias: branches.map((branch) => {
      const existing = stockByBranch.get(branch.id);
      return {
        sucursalId: branch.id,
        sucursalNombre: branch.nombre,
        cantidad: String(existing?.cantidad ?? 0),
        umbralMinimo: String(existing?.umbralMinimo ?? 5),
        reservada: existing?.reservada ?? 0,
      };
    }),
  };
};

export const ProductsManagePage = () => {
  const [products, setProducts] = useState<InventoryProductDTO[]>([]);
  const [categories, setCategories] = useState<InventoryCategoryDTO[]>([]);
  const [branches, setBranches] = useState<InventoryBranchDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [pendingImages, setPendingImages] = useState<{
    imagenFrente: { file: File | null; previewUrl: string };
    imagenReverso: { file: File | null; previewUrl: string };
  }>({
    imagenFrente: { file: null, previewUrl: '' },
    imagenReverso: { file: null, previewUrl: '' },
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | EstadoProducto>('TODOS');

  const [showForm, setShowForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => buildEmptyForm([], []));

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getInventoryProducts();
      setProducts(data.products);
      setCategories(data.categories);
      setBranches(data.branches);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar los productos.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let publicados = 0;
    let borradores = 0;
    let inactivos = 0;
    for (const item of products) {
      if (item.estado === EstadoProducto.PUBLICADO) publicados += 1;
      else if (item.estado === EstadoProducto.BORRADOR) borradores += 1;
      else inactivos += 1;
    }
    return { total: products.length, publicados, borradores, inactivos };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products.filter((item) => {
      if (statusFilter !== 'TODOS' && item.estado !== statusFilter) return false;
      if (!term) return true;
      return (
        item.nombre.toLowerCase().includes(term) ||
        item.presentacion.toLowerCase().includes(term) ||
        item.componentesActivos.toLowerCase().includes(term) ||
        item.categoriaNombre.toLowerCase().includes(term)
      );
    });
  }, [products, searchTerm, statusFilter]);

  const clearPendingImages = useCallback(() => {
    setPendingImages((prev) => {
      if (prev.imagenFrente.previewUrl) URL.revokeObjectURL(prev.imagenFrente.previewUrl);
      if (prev.imagenReverso.previewUrl) URL.revokeObjectURL(prev.imagenReverso.previewUrl);
      return {
        imagenFrente: { file: null, previewUrl: '' },
        imagenReverso: { file: null, previewUrl: '' },
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingImages.imagenFrente.previewUrl) {
        URL.revokeObjectURL(pendingImages.imagenFrente.previewUrl);
      }
      if (pendingImages.imagenReverso.previewUrl) {
        URL.revokeObjectURL(pendingImages.imagenReverso.previewUrl);
      }
    };
  }, [pendingImages.imagenFrente.previewUrl, pendingImages.imagenReverso.previewUrl]);

  const handleOpenCreate = () => {
    clearPendingImages();
    setEditingProductId(null);
    setForm(buildEmptyForm(categories, branches));
    setShowForm(true);
    setError(null);
    setSuccess(null);
  };

  const handleOpenEdit = (product: InventoryProductDTO) => {
    clearPendingImages();
    setEditingProductId(product.id);
    setForm(buildEditForm(product, branches));
    setShowForm(true);
    setError(null);
    setSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseForm = () => {
    clearPendingImages();
    setShowForm(false);
    setEditingProductId(null);
  };

  const handleStockRowChange = (
    sucursalId: string,
    field: 'cantidad' | 'umbralMinimo',
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      existencias: prev.existencias.map((row) =>
        row.sucursalId === sucursalId ? { ...row, [field]: value } : row,
      ),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedPrice = Number(form.precio);
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setError('Ingresa un precio válido mayor a 0.');
      return;
    }

    if (!form.categoriaId) {
      setError('Selecciona una categoría para el producto.');
      return;
    }

    const existenciasPayload = [];
    for (const row of form.existencias) {
      const cantidad = Number(row.cantidad);
      const umbralMinimo = Number(row.umbralMinimo);

      if (!Number.isInteger(cantidad) || cantidad < 0) {
        setError(`La existencia en ${row.sucursalNombre} debe ser un entero mayor o igual a 0.`);
        return;
      }
      if (cantidad < row.reservada) {
        setError(
          `La existencia en ${row.sucursalNombre} no puede ser menor a la cantidad reservada (${row.reservada}).`,
        );
        return;
      }
      if (!Number.isInteger(umbralMinimo) || umbralMinimo < 0) {
        setError(
          `El umbral mínimo en ${row.sucursalNombre} debe ser un entero mayor o igual a 0.`,
        );
        return;
      }
      existenciasPayload.push({
        sucursalId: row.sucursalId,
        cantidad,
        umbralMinimo,
      });
    }

    const payload: ProductPayload = {
      nombre: form.nombre.trim(),
      presentacion: form.presentacion.trim(),
      categoriaId: form.categoriaId,
      precio: parsedPrice,
      condicionVenta: form.condicionVenta,
      estado: form.estado,
      componentesActivos: form.componentesActivos.trim(),
      descripcion: form.descripcion.trim(),
      modoUso: form.modoUso.trim(),
      contraindicaciones: form.contraindicaciones.trim(),
      imagenFrenteActual: pendingImages.imagenFrente.file ? '' : form.imagenFrente.trim(),
      imagenReversoActual: pendingImages.imagenReverso.file ? '' : form.imagenReverso.trim(),
      imagenFrenteFile: pendingImages.imagenFrente.file,
      imagenReversoFile: pendingImages.imagenReverso.file,
      existencias: existenciasPayload,
    };

    setSubmitting(true);
    try {
      const response = editingProductId
        ? await updateInventoryProduct(editingProductId, payload)
        : await createInventoryProduct(payload);

      clearPendingImages();
      setSuccess(response.message);
      setShowForm(false);
      setEditingProductId(null);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo guardar el producto.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleImageFileSelect = (
    slot: 'imagenFrente' | 'imagenReverso',
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen válido (JPG, PNG, WEBP o GIF).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen excede el tamaño máximo permitido de 5 MB.');
      return;
    }

    setError(null);
    const previewUrl = URL.createObjectURL(file);
    setPendingImages((prev) => {
      if (prev[slot].previewUrl) URL.revokeObjectURL(prev[slot].previewUrl);
      return {
        ...prev,
        [slot]: { file, previewUrl },
      };
    });
  };

  const handleRemoveImage = (slot: 'imagenFrente' | 'imagenReverso') => {
    setPendingImages((prev) => {
      if (prev[slot].previewUrl) URL.revokeObjectURL(prev[slot].previewUrl);
      return {
        ...prev,
        [slot]: { file: null, previewUrl: '' },
      };
    });
    setForm((prev) => ({ ...prev, [slot]: '' }));
  };

  const handleStatusChange = async (product: InventoryProductDTO, nuevoEstado: EstadoProducto) => {
    setUpdatingStatusId(product.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await updateInventoryProductStatus(product.id, nuevoEstado);
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? response.product : item)),
      );
      setSuccess(response.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo actualizar el estado del producto.'));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Gestión de productos</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Registra, edita, publica o desactiva medicamentos del catálogo y configura sus
            existencias por sucursal.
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
            <span>Nuevo producto</span>
          </button>
        </div>
      </div>

      {/* Resumen */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total catálogo</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--head)', marginTop: 4 }}>
            {counts.total}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Publicados</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>
            {counts.publicados}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Borradores</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--warning-text)', marginTop: 4 }}>
            {counts.borradores}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Desactivados</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--muted)', marginTop: 4 }}>
            {counts.inactivos}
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

      {/* Formulario crear / editar producto */}
      {showForm && (
        <section className="card" style={{ marginBottom: 24 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div>
              <h2 style={{ fontSize: 20 }}>
                {editingProductId ? 'Editar producto' : 'Registrar nuevo producto'}
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                No se permiten duplicados con el mismo nombre y presentación/gramaje.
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
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 14,
              }}
            >
              <div className="form-field">
                <label htmlFor="prod-nombre">Nombre del producto *</label>
                <input
                  id="prod-nombre"
                  className="input-control"
                  value={form.nombre}
                  onChange={(e) => setForm((prev) => ({ ...prev, nombre: e.target.value }))}
                  placeholder="Ej. Acetaminofén"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="prod-presentacion">Presentación / gramaje *</label>
                <input
                  id="prod-presentacion"
                  className="input-control"
                  value={form.presentacion}
                  onChange={(e) => setForm((prev) => ({ ...prev, presentacion: e.target.value }))}
                  placeholder="Ej. 500 mg x 20 tabletas"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="prod-categoria">Categoría *</label>
                <select
                  id="prod-categoria"
                  className="input-control"
                  value={form.categoriaId}
                  onChange={(e) => setForm((prev) => ({ ...prev, categoriaId: e.target.value }))}
                  required
                >
                  <option value="">Selecciona una categoría</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.etiqueta}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="prod-precio">Precio vigente (USD) *</label>
                <input
                  id="prod-precio"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input-control"
                  value={form.precio}
                  onChange={(e) => setForm((prev) => ({ ...prev, precio: e.target.value }))}
                  placeholder="0.00"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="prod-condicion">Condición de venta *</label>
                <select
                  id="prod-condicion"
                  className="input-control"
                  value={form.condicionVenta}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      condicionVenta: e.target.value as CondicionVenta,
                    }))
                  }
                >
                  <option value={CondicionVenta.VENTA_LIBRE}>Venta libre</option>
                  <option value={CondicionVenta.REQUIERE_RECETA}>Requiere receta médica</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="prod-estado">Estado de publicación *</label>
                <select
                  id="prod-estado"
                  className="input-control"
                  value={form.estado}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, estado: e.target.value as EstadoProducto }))
                  }
                >
                  <option value={EstadoProducto.BORRADOR}>Borrador</option>
                  <option value={EstadoProducto.PUBLICADO}>Publicado</option>
                  <option value={EstadoProducto.INACTIVO}>Desactivado</option>
                </select>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="prod-componentes">Componentes activos *</label>
              <input
                id="prod-componentes"
                className="input-control"
                value={form.componentesActivos}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, componentesActivos: e.target.value }))
                }
                placeholder="Ej. Paracetamol 500 mg"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="prod-descripcion">Descripción *</label>
              <textarea
                id="prod-descripcion"
                className="input-control"
                rows={2}
                value={form.descripcion}
                onChange={(e) => setForm((prev) => ({ ...prev, descripcion: e.target.value }))}
                placeholder="Descripción breve y clara del producto."
                required
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: 14,
              }}
            >
              <div className="form-field">
                <label htmlFor="prod-modo-uso">Modo de uso *</label>
                <textarea
                  id="prod-modo-uso"
                  className="input-control"
                  rows={2}
                  value={form.modoUso}
                  onChange={(e) => setForm((prev) => ({ ...prev, modoUso: e.target.value }))}
                  placeholder="Indicaciones de dosis y administración."
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="prod-contra">Contraindicaciones *</label>
                <textarea
                  id="prod-contra"
                  className="input-control"
                  rows={2}
                  value={form.contraindicaciones}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, contraindicaciones: e.target.value }))
                  }
                  placeholder="Precauciones o situaciones en las que no debe usarse."
                  required
                />
              </div>
            </div>

            {/* Imágenes opcionales (frente y reverso) */}
            <div className="card-soft" style={{ padding: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 700,
                    fontSize: 13,
                    color: 'var(--head)',
                  }}
                >
                  <ImageIcon size={16} />
                  <span>Imágenes del empaque (opcionales)</span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  JPG, PNG, WEBP o GIF · Máx. 5 MB
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: 14,
                  alignItems: 'start',
                }}
              >
                {(
                  [
                    {
                      slot: 'imagenFrente',
                      label: 'Imagen frontal',
                      fileId: 'prod-img-frente-file',
                    },
                    {
                      slot: 'imagenReverso',
                      label: 'Imagen reverso',
                      fileId: 'prod-img-reverso-file',
                    },
                  ] as const
                ).map(({ slot, label, fileId }) => {
                  const pending = pendingImages[slot];
                  const previewSrc = pending.previewUrl || form[slot];

                  return (
                    <div
                      key={slot}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        background: '#ffffff',
                        padding: 12,
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border)',
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          minHeight: 28,
                        }}
                      >
                        <span
                          style={{
                            margin: 0,
                            fontSize: 13,
                            fontWeight: 700,
                            color: 'var(--head)',
                          }}
                        >
                          {label}
                        </span>
                        {previewSrc && (
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            style={{
                              padding: '4px 10px',
                              fontSize: 12,
                              color: '#b91c1c',
                            }}
                            onClick={() => handleRemoveImage(slot)}
                            disabled={submitting}
                          >
                            <Trash2 size={13} />
                            Quitar
                          </button>
                        )}
                      </div>

                      <div
                        style={{
                          width: '100%',
                          height: 150,
                          borderRadius: 'var(--radius-sm)',
                          border: previewSrc
                            ? '1px solid var(--border)'
                            : '1px dashed var(--border)',
                          background: 'var(--bg-soft, #f8fafc)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          color: 'var(--muted)',
                          fontSize: 12,
                        }}
                      >
                        {previewSrc ? (
                          <img
                            src={previewSrc}
                            alt={label}
                            style={{
                              maxWidth: '100%',
                              maxHeight: '100%',
                              objectFit: 'contain',
                            }}
                          />
                        ) : (
                          <span>Sin imagen seleccionada</span>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <input
                          id={fileId}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          style={{
                            position: 'absolute',
                            width: 1,
                            height: 1,
                            opacity: 0,
                            overflow: 'hidden',
                            pointerEvents: 'none',
                          }}
                          onChange={(e) => handleImageFileSelect(slot, e)}
                          disabled={submitting}
                        />
                        <label
                          htmlFor={fileId}
                          className="btn btn-soft btn-sm"
                          style={{
                            cursor: submitting ? 'not-allowed' : 'pointer',
                            opacity: submitting ? 0.65 : 1,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            color: 'var(--head)',
                            margin: 0,
                          }}
                        >
                          <Upload size={14} />
                          {previewSrc ? 'Cambiar imagen' : 'Seleccionar imagen'}
                        </label>
                        {pending.file && (
                          <span
                            style={{
                              fontSize: 12,
                              color: 'var(--muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 200,
                            }}
                            title={pending.file.name}
                          >
                            {pending.file.name}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Existencias y umbral mínimo por sucursal */}
            {form.existencias.length > 0 && (
              <div className="card-soft" style={{ padding: 16 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 13,
                    color: 'var(--head)',
                    marginBottom: 12,
                  }}
                >
                  Existencias y umbral mínimo por sucursal
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {form.existencias.map((row) => (
                    <div
                      key={row.sucursalId}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(160px, 1.4fr) 1fr 1fr',
                        gap: 12,
                        alignItems: 'end',
                        background: '#ffffff',
                        padding: 12,
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--line)',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--head)' }}>
                          {row.sucursalNombre}
                        </div>
                        {row.reservada > 0 && (
                          <div className="form-hint">Reservada actual: {row.reservada}</div>
                        )}
                      </div>

                      <div className="form-field">
                        <label htmlFor={`stock-cant-${row.sucursalId}`}>Existencia</label>
                        <input
                          id={`stock-cant-${row.sucursalId}`}
                          type="number"
                          min={row.reservada}
                          step="1"
                          className="input-control"
                          value={row.cantidad}
                          onChange={(e) =>
                            handleStockRowChange(row.sucursalId, 'cantidad', e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="form-field">
                        <label htmlFor={`stock-umbral-${row.sucursalId}`}>Umbral mínimo</label>
                        <input
                          id={`stock-umbral-${row.sucursalId}`}
                          type="number"
                          min={0}
                          step="1"
                          className="input-control"
                          value={row.umbralMinimo}
                          onChange={(e) =>
                            handleStockRowChange(row.sucursalId, 'umbralMinimo', e.target.value)
                          }
                          required
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-soft" onClick={handleCloseForm}>
                Cancelar
              </button>
              <button type="submit" className="btn" disabled={submitting}>
                {submitting
                  ? 'Guardando...'
                  : editingProductId
                    ? 'Guardar cambios'
                    : 'Registrar producto'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filtros y tabla de productos */}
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
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 420 }}>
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
              placeholder="Buscar por nombre, presentación o componente..."
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                { value: 'TODOS', label: 'Todos' },
                { value: EstadoProducto.PUBLICADO, label: 'Publicados' },
                { value: EstadoProducto.BORRADOR, label: 'Borradores' },
                { value: EstadoProducto.INACTIVO, label: 'Desactivados' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                className={statusFilter === option.value ? 'btn btn-lime' : 'btn btn-soft'}
                style={{ padding: '8px 14px', fontSize: 12 }}
                onClick={() => setStatusFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--muted)' }}>
            Cargando productos...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--muted)' }}>
            <Package size={28} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>No se encontraron productos con los filtros aplicados.</div>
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
                  <th style={{ padding: '10px 8px' }}>Categoría</th>
                  <th style={{ padding: '10px 8px' }}>Precio</th>
                  <th style={{ padding: '10px 8px' }}>Existencias por sucursal</th>
                  <th style={{ padding: '10px 8px' }}>Estado</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => {
                  const isBusy = updatingStatusId === product.id;

                  return (
                    <tr
                      key={product.id}
                      style={{ borderBottom: '1px solid var(--line)', verticalAlign: 'top' }}
                    >
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--head)' }}>
                          {product.nombre}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {product.presentacion}
                        </div>
                        <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {product.condicionVenta === CondicionVenta.REQUIERE_RECETA ? (
                            <span className="badge badge-peach">Venta con Receta</span>
                          ) : (
                            <span className="badge badge-teal">Venta libre</span>
                          )}
                          {product.imagenes.length > 0 && (
                            <span className="badge badge-neutral">
                              <ImageIcon size={11} />
                              {product.imagenes.length} img
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '12px 8px', color: 'var(--text)' }}>
                        {product.categoriaNombre}
                      </td>

                      <td
                        style={{
                          padding: '12px 8px',
                          fontWeight: 700,
                          color: 'var(--head)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ${product.precio.toFixed(2)}
                      </td>

                      <td style={{ padding: '12px 8px' }}>
                        {product.existencias.length === 0 ? (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Sin existencias configuradas
                          </span>
                        ) : (
                          <div style={{ display: 'grid', gap: 4 }}>
                            {product.existencias.map((stock) => (
                              <div key={stock.sucursalId} style={{ fontSize: 12 }}>
                                <strong>{stock.sucursalNombre}:</strong> {stock.disponible} disp.
                                <span style={{ color: 'var(--muted)' }}>
                                  {' '}
                                  (total {stock.cantidad} · mín. {stock.umbralMinimo})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                        <span className={STATUS_BADGE_CLASS[product.estado]}>
                          {STATUS_LABELS[product.estado]}
                        </span>
                      </td>

                      <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                        <div
                          style={{
                            display: 'inline-flex',
                            gap: 6,
                            flexWrap: 'wrap',
                            justifyContent: 'flex-end',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-soft"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={() => handleOpenEdit(product)}
                            disabled={isBusy}
                          >
                            <Pencil size={13} />
                            <span>Editar</span>
                          </button>

                          {product.estado !== EstadoProducto.PUBLICADO && (
                            <button
                              type="button"
                              className="btn btn-lime"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              onClick={() =>
                                void handleStatusChange(product, EstadoProducto.PUBLICADO)
                              }
                              disabled={isBusy}
                            >
                              <CheckCircle2 size={13} />
                              <span>Publicar</span>
                            </button>
                          )}

                          {product.estado === EstadoProducto.PUBLICADO && (
                            <button
                              type="button"
                              className="btn btn-soft"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              onClick={() =>
                                void handleStatusChange(product, EstadoProducto.BORRADOR)
                              }
                              disabled={isBusy}
                            >
                              <EyeOff size={13} />
                              <span>Borrador</span>
                            </button>
                          )}

                          {product.estado !== EstadoProducto.INACTIVO && (
                            <button
                              type="button"
                              className="btn btn-danger"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              onClick={() =>
                                void handleStatusChange(product, EstadoProducto.INACTIVO)
                              }
                              disabled={isBusy}
                            >
                              <Ban size={13} />
                              <span>Desactivar</span>
                            </button>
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
