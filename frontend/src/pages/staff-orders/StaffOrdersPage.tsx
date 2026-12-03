import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Mail,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  User,
  XCircle,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  getBranchOrdersRequest,
  updateOrderStatusRequest,
  type BranchOrderDTO,
} from '../../api/orders.api';
import { EstadoPedido } from '../../types';

type StaffFilter = 'ACTIVOS' | 'TODOS' | EstadoPedido;

interface StatusVisual {
  label: string;
  badgeClass: string;
  icon: ReactNode;
}

const STATUS_VISUALS: Record<EstadoPedido, StatusVisual> = {
  [EstadoPedido.PENDIENTE]: {
    label: 'Pendiente',
    badgeClass: 'badge badge-yellow',
    icon: <Clock size={14} />,
  },
  [EstadoPedido.EN_PREPARACION]: {
    label: 'En preparación',
    badgeClass: 'badge badge-teal',
    icon: <Package size={14} />,
  },
  [EstadoPedido.LISTO_PARA_RETIRO]: {
    label: 'Listo para retiro',
    badgeClass: 'badge badge-lime',
    icon: <PackageCheck size={14} />,
  },
  [EstadoPedido.ENTREGADO]: {
    label: 'Entregado',
    badgeClass: 'badge badge-neutral',
    icon: <CheckCircle2 size={14} />,
  },
  [EstadoPedido.CANCELADO]: {
    label: 'Cancelado',
    badgeClass: 'badge badge-danger',
    icon: <XCircle size={14} />,
  },
};

const ACTIVE_STATES: readonly EstadoPedido[] = [
  EstadoPedido.PENDIENTE,
  EstadoPedido.EN_PREPARACION,
  EstadoPedido.LISTO_PARA_RETIRO,
];

const NEXT_STEP_CONFIG: Partial<
  Record<EstadoPedido, { next: EstadoPedido; label: string; icon: ReactNode }>
> = {
  [EstadoPedido.PENDIENTE]: {
    next: EstadoPedido.EN_PREPARACION,
    label: 'Iniciar preparación',
    icon: <Package size={15} />,
  },
  [EstadoPedido.EN_PREPARACION]: {
    next: EstadoPedido.LISTO_PARA_RETIRO,
    label: 'Marcar listo para retiro',
    icon: <PackageCheck size={15} />,
  },
  [EstadoPedido.LISTO_PARA_RETIRO]: {
    next: EstadoPedido.ENTREGADO,
    label: 'Confirmar entrega y cobro',
    icon: <CheckCircle2 size={15} />,
  },
};

const FILTER_OPTIONS: Array<{ value: StaffFilter; label: string }> = [
  { value: 'ACTIVOS', label: 'En curso' },
  { value: 'TODOS', label: 'Todos' },
  { value: EstadoPedido.PENDIENTE, label: 'Pendiente' },
  { value: EstadoPedido.EN_PREPARACION, label: 'En preparación' },
  { value: EstadoPedido.LISTO_PARA_RETIRO, label: 'Listo para retiro' },
  { value: EstadoPedido.ENTREGADO, label: 'Entregado' },
  { value: EstadoPedido.CANCELADO, label: 'Cancelado' },
];

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('es-SV', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);

const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat('es-SV', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));

export const StaffOrdersPage = () => {
  const [branchName, setBranchName] = useState<string | null>(null);
  const [orders, setOrders] = useState<BranchOrderDTO[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<StaffFilter>('ACTIVOS');

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [cancelingOrderId, setCancelingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await getBranchOrdersRequest();
      setBranchName(data.sucursal?.nombre ?? null);
      setOrders(data.pedidos);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar los pedidos de la sucursal.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  const countsByFilter = useMemo(() => {
    const counts: Record<StaffFilter, number> = {
      ACTIVOS: 0,
      TODOS: orders.length,
      [EstadoPedido.PENDIENTE]: 0,
      [EstadoPedido.EN_PREPARACION]: 0,
      [EstadoPedido.LISTO_PARA_RETIRO]: 0,
      [EstadoPedido.ENTREGADO]: 0,
      [EstadoPedido.CANCELADO]: 0,
    };

    for (const order of orders) {
      counts[order.estado] = (counts[order.estado] ?? 0) + 1;
      if (ACTIVE_STATES.includes(order.estado)) {
        counts.ACTIVOS += 1;
      }
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (selectedFilter === 'TODOS') return orders;
    if (selectedFilter === 'ACTIVOS') {
      return orders.filter((order) => ACTIVE_STATES.includes(order.estado));
    }
    return orders.filter((order) => order.estado === selectedFilter);
  }, [orders, selectedFilter]);

  const applyUpdatedOrder = (updated: BranchOrderDTO) => {
    setOrders((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleAdvanceStatus = async (order: BranchOrderDTO, nextState: EstadoPedido) => {
    if (busyOrderId) return;

    setBusyOrderId(order.id);
    setError(null);
    setFeedback(null);

    try {
      const res = await updateOrderStatusRequest(order.id, { estado: nextState });
      applyUpdatedOrder(res.pedido);
      setFeedback(`${order.numero}: ${res.message}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo actualizar el estado del pedido.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmCancel = async (order: BranchOrderDTO) => {
    const trimmed = cancelReason.trim();
    if (trimmed.length < 5) {
      setCancelError('Ingresa un motivo de cancelación (mínimo 5 caracteres).');
      return;
    }

    setBusyOrderId(order.id);
    setCancelError(null);
    setError(null);
    setFeedback(null);

    try {
      const res = await updateOrderStatusRequest(order.id, {
        estado: EstadoPedido.CANCELADO,
        motivoCancelacion: trimmed,
      });
      applyUpdatedOrder(res.pedido);
      setFeedback(`${order.numero}: ${res.message}`);
      setCancelingOrderId(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(getApiErrorMessage(err, 'No se pudo cancelar el pedido.'));
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <span className="badge badge-teal">Atención en sucursal</span>
          <h1 style={{ marginTop: 8 }}>Pedidos de sucursal</h1>
          <p style={{ marginTop: 4, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={15} />
            <span>
              {branchName
                ? `${branchName} · Ordenados por llegada (más antiguo primero)`
                : 'Gestiona la preparación, entrega y cancelación de pedidos de tu sucursal.'}
            </span>
          </p>
        </div>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void loadOrders(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw size={15} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      </div>

      {feedback && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          className="alert alert-error"
          role="alert"
          style={{
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
          <button type="button" className="btn btn-soft" onClick={() => void loadOrders(false)}>
            Reintentar
          </button>
        </div>
      )}

      {/* Filtros por estado */}
      <div
        role="tablist"
        aria-label="Filtrar pedidos de sucursal por estado"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}
      >
        {FILTER_OPTIONS.map((option) => {
          const active = selectedFilter === option.value;
          const count = countsByFilter[option.value] ?? 0;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={active}
              className={active ? 'btn' : 'btn btn-soft'}
              style={{ padding: '7px 14px', fontSize: 13 }}
              onClick={() => setSelectedFilter(option.value)}
            >
              <span>{option.label}</span>
              <span style={{ opacity: 0.85 }}>({count})</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="card" style={{ padding: 28 }}>
          <p style={{ color: 'var(--muted)' }}>Cargando pedidos de la sucursal...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <ClipboardList size={20} />
          </span>
          <h2 style={{ marginTop: 12, fontSize: 19 }}>No hay pedidos en esta vista</h2>
          <p style={{ marginTop: 6, color: 'var(--muted)', fontSize: 14 }}>
            {selectedFilter === 'ACTIVOS'
              ? 'No hay pedidos pendientes, en preparación ni listos para retiro en tu sucursal.'
              : 'No se encontraron pedidos registrados con el filtro seleccionado.'}
          </p>
          {selectedFilter !== 'TODOS' && orders.length > 0 && (
            <button
              type="button"
              className="btn btn-soft"
              style={{ marginTop: 14 }}
              onClick={() => setSelectedFilter('TODOS')}
            >
              Ver todos los pedidos ({orders.length})
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {filteredOrders.map((order) => {
            const visual = STATUS_VISUALS[order.estado] ?? STATUS_VISUALS[EstadoPedido.PENDIENTE];
            const nextStep = NEXT_STEP_CONFIG[order.estado];
            const canCancel = order.transicionesPermitidas.includes(EstadoPedido.CANCELADO);
            const isBusy = busyOrderId === order.id;
            const isCancelOpen = cancelingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="card"
                style={{ padding: 20, display: 'grid', gap: 14 }}
              >
                {/* Cabecera del pedido */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 12,
                    paddingBottom: 12,
                    borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <h2 style={{ fontSize: 18, margin: 0 }}>{order.numero}</h2>
                      <span
                        className={visual.badgeClass}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        {visual.icon}
                        <span>{order.estadoTexto || visual.label}</span>
                      </span>
                    </div>

                    <div
                      style={{
                        marginTop: 8,
                        display: 'flex',
                        gap: 16,
                        flexWrap: 'wrap',
                        fontSize: 13,
                        color: 'var(--muted)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={14} />
                        <span>Llegada: {formatDateTime(order.fecha)}</span>
                      </span>
                      {order.cliente && (
                        <>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <User size={14} />
                            <span>{order.cliente.nombre}</span>
                          </span>
                          {order.cliente.telefono && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Phone size={14} />
                              <span>{order.cliente.telefono}</span>
                            </span>
                          )}
                          {order.cliente.correo && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Mail size={14} />
                              <span>{order.cliente.correo}</span>
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total a cobrar</div>
                    <strong style={{ fontSize: 21 }}>{formatCurrency(order.total)}</strong>
                  </div>
                </div>

                {/* Plazo 48 h o motivo cancelación */}
                {order.estado === EstadoPedido.LISTO_PARA_RETIRO && order.fechaLimiteRetiro && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'rgba(132, 204, 22, 0.14)',
                      fontSize: 13,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Clock size={15} />
                    <span>
                      Plazo límite de retiro (48 h):{' '}
                      <strong>{formatDateTime(order.fechaLimiteRetiro)}</strong>
                    </span>
                  </div>
                )}

                {order.estado === EstadoPedido.CANCELADO && order.motivoCancelacion && (
                  <div className="alert alert-error" role="status" style={{ margin: 0 }}>
                    <XCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <strong>Motivo de cancelación:</strong> {order.motivoCancelacion}
                    </span>
                  </div>
                )}

                {/* Detalle de productos */}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(0, 0, 0, 0.1)', textAlign: 'left' }}>
                        <th style={{ padding: '8px 6px' }}>Producto</th>
                        <th style={{ padding: '8px 6px', textAlign: 'center' }}>Cantidad</th>
                        <th style={{ padding: '8px 6px', textAlign: 'right' }}>P. unitario</th>
                        <th style={{ padding: '8px 6px', textAlign: 'right' }}>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((item) => (
                        <tr
                          key={item.productoId}
                          style={{ borderBottom: '1px solid rgba(0, 0, 0, 0.05)' }}
                        >
                          <td style={{ padding: '8px 6px', fontWeight: 500 }}>{item.nombre}</td>
                          <td style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 600 }}>
                            {item.cantidad}
                          </td>
                          <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                            {formatCurrency(item.precioUnitario)}
                          </td>
                          <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 600 }}>
                            {formatCurrency(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Botones de transición permitidos */}
                {(nextStep || canCancel) && (
                  <div
                    style={{
                      paddingTop: 12,
                      borderTop: '1px solid rgba(0, 0, 0, 0.08)',
                      display: 'grid',
                      gap: 12,
                    }}
                  >
                    {!isCancelOpen ? (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        {nextStep && (
                          <button
                            type="button"
                            className="btn"
                            disabled={isBusy}
                            onClick={() => void handleAdvanceStatus(order, nextStep.next)}
                          >
                            {nextStep.icon}
                            <span>{isBusy ? 'Actualizando...' : nextStep.label}</span>
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={isBusy}
                            onClick={() => {
                              setCancelingOrderId(order.id);
                              setCancelReason('');
                              setCancelError(null);
                            }}
                          >
                            <XCircle size={15} />
                            <span>Cancelar pedido</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: 14,
                          borderRadius: 10,
                          background: 'rgba(185, 28, 28, 0.05)',
                          border: '1px solid rgba(185, 28, 28, 0.25)',
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                          Cancelar pedido {order.numero} (motivo obligatorio)
                        </div>
                        {cancelError && (
                          <div className="alert alert-error" role="alert" style={{ margin: 0 }}>
                            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                            <span>{cancelError}</span>
                          </div>
                        )}
                        <div className="form-field">
                          <label htmlFor={`staff-cancel-reason-${order.id}`}>
                            Motivo de cancelación
                          </label>
                          <input
                            id={`staff-cancel-reason-${order.id}`}
                            type="text"
                            maxLength={250}
                            className="input-control"
                            placeholder="Ej. Producto dañado en empaque o solicitud presencial del cliente"
                            value={cancelReason}
                            onChange={(e) => {
                              setCancelReason(e.target.value);
                              if (cancelError) setCancelError(null);
                            }}
                            disabled={isBusy}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={isBusy}
                            onClick={() => void handleConfirmCancel(order)}
                          >
                            <XCircle size={15} />
                            <span>{isBusy ? 'Cancelando...' : 'Confirmar cancelación'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setCancelingOrderId(null);
                              setCancelReason('');
                              setCancelError(null);
                            }}
                          >
                            Volver
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
