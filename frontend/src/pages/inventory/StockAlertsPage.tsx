import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  getBranchStockAlerts,
  type InventoryBranchDTO,
  registerStockMovement,
  type StockAlertDTO,
} from '../../api/inventory.api';
import { EstadoAlerta, TipoMovimiento } from '../../types';

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return date.toLocaleString('es-SV', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
};

export const StockAlertsPage = () => {
  const [branch, setBranch] = useState<InventoryBranchDTO | null>(null);
  const [alerts, setAlerts] = useState<StockAlertDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Reposición rápida desde la alerta
  const [restockTarget, setRestockTarget] = useState<StockAlertDTO | null>(null);
  const [restockQuantity, setRestockQuantity] = useState('');
  const [restockReason, setRestockReason] = useState('');
  const [restocking, setRestocking] = useState(false);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getBranchStockAlerts();
      setBranch(data.branch);
      setAlerts(data.alerts);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar las alertas de stock.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const { pendingAlerts, resolvedAlerts, outOfStockCount } = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch = (item: StockAlertDTO) => {
      if (!term) return true;
      return (
        item.productoNombre.toLowerCase().includes(term) ||
        item.presentacion.toLowerCase().includes(term) ||
        item.categoriaNombre.toLowerCase().includes(term)
      );
    };

    const pending = alerts.filter(
      (item) => item.estado === EstadoAlerta.PENDIENTE && matchesSearch(item),
    );
    const resolved = alerts.filter(
      (item) => item.estado === EstadoAlerta.ATENDIDA && matchesSearch(item),
    );
    const outOfStock = alerts.filter(
      (item) => item.estado === EstadoAlerta.PENDIENTE && item.disponible <= 0,
    ).length;

    return {
      pendingAlerts: pending,
      resolvedAlerts: resolved,
      outOfStockCount: outOfStock,
    };
  }, [alerts, searchTerm]);

  const totalPending = useMemo(
    () => alerts.filter((item) => item.estado === EstadoAlerta.PENDIENTE).length,
    [alerts],
  );
  const totalResolved = useMemo(
    () => alerts.filter((item) => item.estado === EstadoAlerta.ATENDIDA).length,
    [alerts],
  );

  const handleOpenRestock = (alert: StockAlertDTO) => {
    setRestockTarget(alert);
    setRestockQuantity(String(Math.max(1, alert.faltante)));
    setRestockReason('Reposición de stock por alerta de faltante');
    setError(null);
    setSuccess(null);
  };

  const handleCloseRestock = () => {
    setRestockTarget(null);
    setRestockQuantity('');
    setRestockReason('');
  };

  const handleSubmitRestock = async (e: FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;

    const qty = Number(restockQuantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setError('La cantidad de reposición debe ser un entero mayor a 0.');
      return;
    }

    if (restockReason.trim().length < 3) {
      setError('Ingresa un motivo válido para registrar la reposición.');
      return;
    }

    setRestocking(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await registerStockMovement({
        productoId: restockTarget.productoId,
        tipo: TipoMovimiento.ENTRADA,
        cantidad: qty,
        motivo: restockReason.trim(),
      });

      const resolvedNow = response.stock.disponible > response.stock.umbralMinimo;
      setSuccess(
        resolvedNow
          ? `Reposición registrada para ${restockTarget.productoNombre}. Disponible actual: ${response.stock.disponible} (alerta marcada como Atendida).`
          : `Entrada registrada para ${restockTarget.productoNombre}. Disponible actual: ${response.stock.disponible} (aún por debajo del umbral ${response.stock.umbralMinimo}).`,
      );
      handleCloseRestock();
      await loadAlerts();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo registrar la reposición de stock.'));
    } finally {
      setRestocking(false);
    }
  };

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Alertas de stock bajo</h1>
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
            <span>
              Monitorea productos en o por debajo de su umbral mínimo para solicitar reposición a
              tiempo.
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/panel/existencias" className="btn btn-soft">
            <Boxes size={15} />
            <span>Ir a existencias</span>
          </Link>
          <button
            type="button"
            className="btn btn-lime"
            onClick={() => void loadAlerts()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div
          className="card"
          style={{
            padding: 16,
            borderColor: totalPending > 0 ? '#fca5a5' : 'var(--line)',
            background: totalPending > 0 ? '#fef2f2' : 'var(--card)',
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: totalPending > 0 ? 'var(--danger-text)' : 'var(--muted)',
            }}
          >
            Faltantes pendientes
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: totalPending > 0 ? 'var(--danger-text)' : 'var(--forest)',
              marginTop: 4,
            }}
          >
            {totalPending}
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Agotados (0 disponibles)</div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: outOfStockCount > 0 ? 'var(--danger-text)' : 'var(--head)',
              marginTop: 4,
            }}
          >
            {outOfStockCount}
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Alertas atendidas</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>
            {totalResolved}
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

      {/* Panel de reposición rápida */}
      {restockTarget && (
        <section
          className="card"
          style={{
            marginBottom: 20,
            border: '1.5px solid #fca5a5',
            background: '#fffafa',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 14,
            }}
          >
            <div>
              <h2 style={{ fontSize: 18 }}>Reponer stock: {restockTarget.productoNombre}</h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                {restockTarget.presentacion} · Disponible actual:{' '}
                <strong style={{ color: 'var(--danger-text)' }}>{restockTarget.disponible}</strong>{' '}
                · Umbral mínimo: <strong>{restockTarget.umbralMinimo}</strong> (sugerido:{' '}
                +{restockTarget.faltante} para superar el umbral)
              </p>
            </div>
            <button type="button" className="btn btn-soft" onClick={handleCloseRestock}>
              <X size={15} />
              <span>Cerrar</span>
            </button>
          </div>

          <form onSubmit={handleSubmitRestock} className="form-grid">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(160px, 220px) 1fr',
                gap: 14,
              }}
            >
              <div className="form-field">
                <label htmlFor="restock-qty">Unidades a ingresar *</label>
                <input
                  id="restock-qty"
                  type="number"
                  min={1}
                  step="1"
                  className="input-control"
                  value={restockQuantity}
                  onChange={(e) => setRestockQuantity(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="restock-reason">Motivo de la entrada *</label>
                <input
                  id="restock-reason"
                  className="input-control"
                  value={restockReason}
                  onChange={(e) => setRestockReason(e.target.value)}
                  placeholder="Ej. Reposición recibida de proveedor"
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-soft" onClick={handleCloseRestock}>
                Cancelar
              </button>
              <button type="submit" className="btn" disabled={restocking}>
                <ArrowUpCircle size={15} />
                <span>{restocking ? 'Registrando...' : 'Registrar entrada'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Buscador */}
      <div style={{ marginBottom: 16, maxWidth: 420, position: 'relative' }}>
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
          placeholder="Buscar alerta por producto, presentación o categoría..."
        />
      </div>

      {/* Listado de faltantes (destacado en rojo) */}
      <section
        className="card"
        style={{
          marginBottom: 24,
          borderColor: pendingAlerts.length > 0 ? '#f87171' : 'var(--line)',
          borderLeft: pendingAlerts.length > 0 ? '5px solid #dc2626' : undefined,
        }}
      >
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="icon-circle"
              style={{
                background: pendingAlerts.length > 0 ? 'var(--danger-bg)' : 'var(--success-bg)',
                color: pendingAlerts.length > 0 ? 'var(--danger-text)' : 'var(--forest)',
              }}
            >
              {pendingAlerts.length > 0 ? (
                <AlertTriangle size={18} />
              ) : (
                <CheckCircle2 size={18} />
              )}
            </span>
            <div>
              <h2
                style={{
                  fontSize: 20,
                  color: pendingAlerts.length > 0 ? 'var(--danger-text)' : 'var(--head)',
                }}
              >
                Listado de faltantes
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Productos con disponible menor o igual al umbral mínimo en tu sucursal.
              </p>
            </div>
          </div>

          <span
            className={pendingAlerts.length > 0 ? 'badge badge-danger' : 'badge badge-lime'}
          >
            {pendingAlerts.length > 0
              ? `${pendingAlerts.length} pendiente${pendingAlerts.length === 1 ? '' : 's'}`
              : 'Sin faltantes'}
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--muted)' }}>
            Evaluando existencias de la sucursal...
          </div>
        ) : pendingAlerts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--muted)' }}>
            Todos los productos de tu sucursal están por encima del umbral mínimo.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1.5px solid #fecaca',
                    textAlign: 'left',
                    color: 'var(--danger-text)',
                    fontSize: 12,
                  }}
                >
                  <th style={{ padding: '10px 8px' }}>Producto</th>
                  <th style={{ padding: '10px 8px' }}>Disponible</th>
                  <th style={{ padding: '10px 8px' }}>Umbral mín.</th>
                  <th style={{ padding: '10px 8px' }}>Mín. a reponer</th>
                  <th style={{ padding: '10px 8px' }}>Estado</th>
                  <th style={{ padding: '10px 8px' }}>Detectada</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {pendingAlerts.map((alert) => (
                  <tr
                    key={alert.id}
                    style={{
                      borderBottom: '1px solid #fee2e2',
                      background: '#fff5f5',
                    }}
                  >
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--danger-text)' }}>
                        {alert.productoNombre}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {alert.presentacion} · {alert.categoriaNombre}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '12px 8px',
                        fontWeight: 800,
                        fontSize: 15,
                        color: 'var(--danger-text)',
                      }}
                    >
                      {alert.disponible}
                      {alert.reservada > 0 && (
                        <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted)' }}>
                          ({alert.cantidad} total · {alert.reservada} res.)
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 8px', fontWeight: 600 }}>{alert.umbralMinimo}</td>
                    <td style={{ padding: '12px 8px', fontWeight: 700, color: 'var(--danger-text)' }}>
                      +{alert.faltante} uds.
                    </td>
                    <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-danger">Pendiente</span>
                        {alert.disponible <= 0 && (
                          <span className="badge badge-danger">Agotado</span>
                        )}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '12px 8px',
                        whiteSpace: 'nowrap',
                        fontSize: 12,
                        color: 'var(--muted)',
                      }}
                    >
                      {formatDateTime(alert.fechaCreacion)}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                        onClick={() => handleOpenRestock(alert)}
                      >
                        <ArrowUpCircle size={13} />
                        <span>Reponer</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Historial de alertas atendidas */}
      <section className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ fontSize: 18 }}>Alertas atendidas recientemente</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
              Cambiadas automáticamente a Atendida al reponer stock por encima del umbral mínimo.
            </p>
          </div>
          <span className="badge badge-lime">{resolvedAlerts.length}</span>
        </div>

        {resolvedAlerts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '22px 12px', color: 'var(--muted)' }}>
            Todavía no hay alertas atendidas registradas en esta sucursal.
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
                  <th style={{ padding: '10px 8px' }}>Disponible actual</th>
                  <th style={{ padding: '10px 8px' }}>Umbral mín.</th>
                  <th style={{ padding: '10px 8px' }}>Estado</th>
                  <th style={{ padding: '10px 8px' }}>Fecha alerta</th>
                  <th style={{ padding: '10px 8px' }}>Atendida el</th>
                </tr>
              </thead>
              <tbody>
                {resolvedAlerts.map((alert) => (
                  <tr key={alert.id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--head)' }}>
                        {alert.productoNombre}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                        {alert.presentacion}
                      </div>
                    </td>
                    <td style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--forest)' }}>
                      {alert.disponible}
                    </td>
                    <td style={{ padding: '10px 8px', color: 'var(--muted)' }}>
                      {alert.umbralMinimo}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <span className="badge badge-lime">Atendida</span>
                    </td>
                    <td style={{ padding: '10px 8px', fontSize: 12, color: 'var(--muted)' }}>
                      {formatDateTime(alert.fechaCreacion)}
                    </td>
                    <td style={{ padding: '10px 8px', fontSize: 12, color: 'var(--muted)' }}>
                      {formatDateTime(alert.updatedAt)}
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
