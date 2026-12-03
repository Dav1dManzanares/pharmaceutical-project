import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  History,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  type BranchStockItemDTO,
  getBranchStock,
  getBranchStockMovements,
  type InventoryBranchDTO,
  registerStockMovement,
  type StockMovementDTO,
} from '../../api/inventory.api';
import { TipoMovimiento } from '../../types';

const STOCK_STATUS_BADGE: Record<
  BranchStockItemDTO['estadoStock'],
  { label: string; className: string }
> = {
  DISPONIBLE: { label: 'Disponible', className: 'badge badge-lime' },
  POCAS_UNIDADES: { label: 'Pocas unidades', className: 'badge badge-yellow' },
  AGOTADO: { label: 'Agotado', className: 'badge badge-danger' },
};

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return date.toLocaleString('es-SV', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
};

export const StockManagePage = () => {
  const [branch, setBranch] = useState<InventoryBranchDTO | null>(null);
  const [stock, setStock] = useState<BranchStockItemDTO[]>([]);
  const [movements, setMovements] = useState<StockMovementDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState<
    'TODOS' | 'DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO'
  >('TODOS');
  const [historyProductFilter, setHistoryProductFilter] = useState('');

  // Formulario de movimiento
  const [selectedProductId, setSelectedProductId] = useState('');
  const [movementType, setMovementType] = useState<TipoMovimiento>(TipoMovimiento.ENTRADA);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stockRes, movRes] = await Promise.all([
        getBranchStock(),
        getBranchStockMovements(),
      ]);
      setBranch(stockRes.branch);
      setStock(stockRes.stock);
      setMovements(movRes.movements);
      setSelectedProductId((prev) => prev || stockRes.stock[0]?.productoId || '');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar el inventario de tu sucursal.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedStockItem = useMemo(
    () => stock.find((item) => item.productoId === selectedProductId) ?? null,
    [stock, selectedProductId],
  );

  const parsedQuantity = quantity.trim() === '' ? null : Number(quantity);
  const projectedTotal =
    selectedStockItem && parsedQuantity !== null && Number.isInteger(parsedQuantity)
      ? selectedStockItem.cantidad + parsedQuantity
      : null;
  const projectedBelowReserved =
    selectedStockItem !== null &&
    projectedTotal !== null &&
    projectedTotal < selectedStockItem.reservada;

  const summary = useMemo(() => {
    let disponibles = 0;
    let pocasUnidades = 0;
    let agotados = 0;
    for (const item of stock) {
      if (item.estadoStock === 'DISPONIBLE') disponibles += 1;
      else if (item.estadoStock === 'POCAS_UNIDADES') pocasUnidades += 1;
      else agotados += 1;
    }
    return { total: stock.length, disponibles, pocasUnidades, agotados };
  }, [stock]);

  const filteredStock = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return stock.filter((item) => {
      if (stockFilter !== 'TODOS' && item.estadoStock !== stockFilter) return false;
      if (!term) return true;
      return (
        item.productoNombre.toLowerCase().includes(term) ||
        item.presentacion.toLowerCase().includes(term) ||
        item.categoriaNombre.toLowerCase().includes(term)
      );
    });
  }, [stock, searchTerm, stockFilter]);

  const filteredMovements = useMemo(() => {
    if (!historyProductFilter) return movements;
    return movements.filter((mov) => mov.productoId === historyProductFilter);
  }, [movements, historyProductFilter]);

  const handleQuickSelect = (productoId: string, tipo: TipoMovimiento) => {
    setSelectedProductId(productoId);
    setMovementType(tipo);
    setQuantity('');
    setReason('');
    setError(null);
    setSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitMovement = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedProductId) {
      setError('Selecciona un producto de tu sucursal.');
      return;
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty)) {
      setError('La cantidad debe ser un número entero.');
      return;
    }

    if (movementType === TipoMovimiento.ENTRADA && qty <= 0) {
      setError('En una entrada la cantidad debe ser mayor a 0.');
      return;
    }

    if (movementType === TipoMovimiento.AJUSTE && qty === 0) {
      setError('En un ajuste la cantidad debe ser distinta de 0.');
      return;
    }

    if (selectedStockItem && selectedStockItem.cantidad + qty < selectedStockItem.reservada) {
      setError(
        `La existencia resultante no puede ser menor a la cantidad reservada (${selectedStockItem.reservada}).`,
      );
      return;
    }

    if (reason.trim().length < 3) {
      setError('Debes ingresar un motivo claro (mínimo 3 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await registerStockMovement({
        productoId: selectedProductId,
        tipo: movementType,
        cantidad: qty,
        motivo: reason.trim(),
      });

      setStock((prev) =>
        prev.map((item) =>
          item.productoId === response.stock.productoId ? response.stock : item,
        ),
      );
      setMovements((prev) => [response.movement, ...prev]);
      setQuantity('');
      setReason('');
      setSuccess(response.message);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo registrar el movimiento de inventario.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Existencias de sucursal</h1>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 6,
              color: 'var(--muted)',
              fontSize: 13,
              flexWrap: 'wrap',
            }}
          >
            {branch && (
              <span className="badge badge-lime">
                <MapPin size={12} />
                {branch.nombre} — {branch.municipio}
              </span>
            )}
            <span>Registra entradas y ajustes con motivo obligatorio en tiempo real.</span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-soft"
          onClick={() => void loadData()}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPIs de stock de la sucursal */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Productos en sede</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--head)', marginTop: 4 }}>
            {summary.total}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Disponibles</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>
            {summary.disponibles}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Pocas unidades</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--warning-text)', marginTop: 4 }}>
            {summary.pocasUnidades}
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Agotados</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--danger-text)', marginTop: 4 }}>
            {summary.agotados}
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

      {/* Formulario de entrada / ajuste */}
      <section className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 19, marginBottom: 4 }}>Registrar movimiento de inventario</h2>
        <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--muted)' }}>
          Las entradas suman unidades recibidas. Los ajustes admiten cantidades positivas o
          negativas, pero nunca por debajo de la cantidad reservada.
        </p>

        <form onSubmit={handleSubmitMovement} className="form-grid">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 14,
            }}
          >
            <div className="form-field">
              <label htmlFor="mov-producto">Producto *</label>
              <select
                id="mov-producto"
                className="input-control"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                required
              >
                <option value="">Selecciona un producto</option>
                {stock.map((item) => (
                  <option key={item.productoId} value={item.productoId}>
                    {item.productoNombre} — {item.presentacion} (Disp: {item.disponible})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="mov-tipo">Tipo de movimiento *</label>
              <select
                id="mov-tipo"
                className="input-control"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as TipoMovimiento)}
              >
                <option value={TipoMovimiento.ENTRADA}>Entrada de existencias (+)</option>
                <option value={TipoMovimiento.AJUSTE}>Ajuste de inventario (+ / -)</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="mov-cantidad">
                {movementType === TipoMovimiento.ENTRADA
                  ? 'Cantidad a ingresar *'
                  : 'Cantidad del ajuste (+ o -) *'}
              </label>
              <input
                id="mov-cantidad"
                type="number"
                step="1"
                min={movementType === TipoMovimiento.ENTRADA ? 1 : undefined}
                className="input-control"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={movementType === TipoMovimiento.ENTRADA ? 'Ej. 20' : 'Ej. -3 o 5'}
                required
              />
              {movementType === TipoMovimiento.AJUSTE && (
                <span className="form-hint">
                  Usa un valor negativo (ej. -2) para restar o positivo (ej. 4) para sumar.
                </span>
              )}
            </div>
          </div>

          {selectedStockItem && (
            <div
              className="card-soft"
              style={{
                padding: '12px 14px',
                display: 'flex',
                gap: 18,
                flexWrap: 'wrap',
                alignItems: 'center',
                fontSize: 13,
              }}
            >
              <span>
                <strong>Existencia actual:</strong> {selectedStockItem.cantidad}
              </span>
              <span>
                <strong>Reservada:</strong> {selectedStockItem.reservada}
              </span>
              <span>
                <strong>Disponible actual:</strong> {selectedStockItem.disponible}
              </span>
              <span>
                <strong>Umbral mínimo:</strong> {selectedStockItem.umbralMinimo}
              </span>
              {projectedTotal !== null && (
                <span
                  className={projectedBelowReserved ? 'badge badge-danger' : 'badge badge-teal'}
                >
                  {projectedBelowReserved
                    ? `Inválido: quedaría en ${projectedTotal} (< reservada ${selectedStockItem.reservada})`
                    : `Resultado: ${projectedTotal} total (${projectedTotal - selectedStockItem.reservada} disp.)`}
                </span>
              )}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="mov-motivo">Motivo del movimiento *</label>
            <input
              id="mov-motivo"
              className="input-control"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Recepción de pedido de proveedor / Ajuste por conteo físico o vencimiento"
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="btn"
              disabled={submitting || projectedBelowReserved || stock.length === 0}
            >
              {movementType === TipoMovimiento.ENTRADA ? (
                <ArrowUpCircle size={16} />
              ) : (
                <ArrowDownUp size={16} />
              )}
              <span>
                {submitting
                  ? 'Registrando...'
                  : movementType === TipoMovimiento.ENTRADA
                    ? 'Registrar entrada'
                    : 'Registrar ajuste'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Tabla de existencias de la sucursal */}
      <section className="card" style={{ marginBottom: 24 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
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
              placeholder="Filtrar inventario por producto o categoría..."
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                { value: 'TODOS', label: 'Todos' },
                { value: 'DISPONIBLE', label: 'Disponibles' },
                { value: 'POCAS_UNIDADES', label: 'Pocas unidades' },
                { value: 'AGOTADO', label: 'Agotados' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={stockFilter === opt.value ? 'btn btn-lime' : 'btn btn-soft'}
                style={{ padding: '8px 14px', fontSize: 12 }}
                onClick={() => setStockFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--muted)' }}>
            Cargando existencias...
          </div>
        ) : filteredStock.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--muted)' }}>
            <Boxes size={28} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>No hay existencias que coincidan con el filtro seleccionado.</div>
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
                  <th style={{ padding: '10px 8px' }}>Existencia</th>
                  <th style={{ padding: '10px 8px' }}>Reservada</th>
                  <th style={{ padding: '10px 8px' }}>Disponible</th>
                  <th style={{ padding: '10px 8px' }}>Umbral mín.</th>
                  <th style={{ padding: '10px 8px' }}>Estado</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.map((item) => {
                  const statusInfo = STOCK_STATUS_BADGE[item.estadoStock];
                  return (
                    <tr key={item.existenciaId} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--head)' }}>
                          {item.productoNombre}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {item.presentacion} · {item.categoriaNombre}
                        </div>
                      </td>
                      <td style={{ padding: '12px 8px', fontWeight: 600 }}>{item.cantidad}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--muted)' }}>
                        {item.reservada}
                      </td>
                      <td
                        style={{
                          padding: '12px 8px',
                          fontWeight: 800,
                          color: item.disponible <= 0 ? 'var(--danger-text)' : 'var(--forest)',
                        }}
                      >
                        {item.disponible}
                      </td>
                      <td style={{ padding: '12px 8px', color: 'var(--muted)' }}>
                        {item.umbralMinimo}
                      </td>
                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                        <span className={statusInfo.className}>{statusInfo.label}</span>
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-lime"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={() =>
                              handleQuickSelect(item.productoId, TipoMovimiento.ENTRADA)
                            }
                          >
                            Entrada
                          </button>
                          <button
                            type="button"
                            className="btn btn-soft"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={() =>
                              handleQuickSelect(item.productoId, TipoMovimiento.AJUSTE)
                            }
                          >
                            Ajustar
                          </button>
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

      {/* Historial de movimientos */}
      <section className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={18} color="var(--forest)" />
            <h2 style={{ fontSize: 18 }}>Historial de movimientos de la sucursal</h2>
          </div>

          <select
            className="input-control"
            style={{ width: 'auto', minWidth: 220 }}
            value={historyProductFilter}
            onChange={(e) => setHistoryProductFilter(e.target.value)}
            aria-label="Filtrar historial por producto"
          >
            <option value="">Todos los productos</option>
            {stock.map((item) => (
              <option key={item.productoId} value={item.productoId}>
                {item.productoNombre}
              </option>
            ))}
          </select>
        </div>

        {filteredMovements.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--muted)' }}>
            Aún no hay movimientos registrados para este filtro.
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
                  <th style={{ padding: '10px 8px' }}>Fecha</th>
                  <th style={{ padding: '10px 8px' }}>Producto</th>
                  <th style={{ padding: '10px 8px' }}>Tipo</th>
                  <th style={{ padding: '10px 8px' }}>Cantidad</th>
                  <th style={{ padding: '10px 8px' }}>Motivo</th>
                  <th style={{ padding: '10px 8px' }}>Empleado</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((mov) => (
                  <tr key={mov.id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', color: 'var(--muted)' }}>
                      {formatDateTime(mov.fecha)}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--head)' }}>
                        {mov.productoNombre}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{mov.presentacion}</div>
                    </td>
                    <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                      <span
                        className={
                          mov.tipo === TipoMovimiento.ENTRADA
                            ? 'badge badge-lime'
                            : 'badge badge-peach'
                        }
                      >
                        {mov.tipo === TipoMovimiento.ENTRADA ? 'Entrada' : 'Ajuste'}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: '10px 8px',
                        fontWeight: 700,
                        color: mov.cantidad > 0 ? 'var(--forest)' : 'var(--danger-text)',
                      }}
                    >
                      {mov.cantidad > 0 ? `+${mov.cantidad}` : mov.cantidad}
                    </td>
                    <td style={{ padding: '10px 8px' }}>{mov.motivo}</td>
                    <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', fontSize: 12 }}>
                      <div>{mov.empleadoNombre}</div>
                      {mov.codigoEmpleado && (
                        <div style={{ color: 'var(--muted)' }}>{mov.codigoEmpleado}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
