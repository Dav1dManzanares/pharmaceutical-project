import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import { getMyOrdersRequest, type MyOrderSummaryDTO } from '../../api/orders.api';
import { EstadoPedido } from '../../types';

type FilterState = 'TODOS' | EstadoPedido;

interface StatusVisual {
  label: string;
  badgeClass: string;
  icon: ReactNode;
  hint: string;
}

const STATUS_VISUALS: Record<EstadoPedido, StatusVisual> = {
  [EstadoPedido.PENDIENTE]: {
    label: 'Pendiente',
    badgeClass: 'badge badge-yellow',
    icon: <Clock size={14} />,
    hint: 'Tu pedido fue registrado y pronto comenzará su preparación en sucursal.',
  },
  [EstadoPedido.EN_PREPARACION]: {
    label: 'En preparación',
    badgeClass: 'badge badge-teal',
    icon: <Package size={14} />,
    hint: 'El equipo de la sucursal está alistando tus productos.',
  },
  [EstadoPedido.LISTO_PARA_RETIRO]: {
    label: 'Listo para retiro',
    badgeClass: 'badge badge-lime',
    icon: <PackageCheck size={14} />,
    hint: 'Ya puedes pasar a retirarlo y pagar en caja (plazo máximo de 48 horas).',
  },
  [EstadoPedido.ENTREGADO]: {
    label: 'Entregado',
    badgeClass: 'badge badge-neutral',
    icon: <CheckCircle2 size={14} />,
    hint: 'Pedido entregado y cobrado en sucursal.',
  },
  [EstadoPedido.CANCELADO]: {
    label: 'Cancelado',
    badgeClass: 'badge badge-danger',
    icon: <XCircle size={14} />,
    hint: 'Pedido cancelado; las existencias reservadas fueron liberadas.',
  },
};

const FILTER_OPTIONS: Array<{ value: FilterState; label: string }> = [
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

export const MyOrdersPage = () => {
  const [orders, setOrders] = useState<MyOrderSummaryDTO[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<FilterState>('TODOS');

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await getMyOrdersRequest();
      setOrders(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar tu historial de pedidos.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  const countsByState = useMemo(() => {
    const counts: Record<FilterState, number> = {
      TODOS: orders.length,
      [EstadoPedido.PENDIENTE]: 0,
      [EstadoPedido.EN_PREPARACION]: 0,
      [EstadoPedido.LISTO_PARA_RETIRO]: 0,
      [EstadoPedido.ENTREGADO]: 0,
      [EstadoPedido.CANCELADO]: 0,
    };
    for (const order of orders) {
      counts[order.estado] = (counts[order.estado] ?? 0) + 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (selectedFilter === 'TODOS') return orders;
    return orders.filter((order) => order.estado === selectedFilter);
  }, [orders, selectedFilter]);

  return (
    <section style={{ maxWidth: 1040, margin: '0 auto', padding: '24px 16px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <span className="badge badge-teal">Historial del cliente</span>
          <h1 style={{ fontSize: 26, marginTop: 8 }}>Mis pedidos</h1>
          <p style={{ marginTop: 4, fontSize: 14, color: 'var(--muted)' }}>
            Consulta el estado actual de tus pedidos y abre su comprobante para retiro en sucursal.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void loadOrders(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} />
            <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
          <Link to="/catalogo" className="btn">
            <ShoppingBag size={15} />
            <span>Explorar catálogo</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          className="alert alert-error"
          role="alert"
          style={{
            marginBottom: 18,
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

      {loading ? (
        <div className="auth-card" style={{ padding: 28 }}>
          <p style={{ color: 'var(--muted)' }}>Cargando historial de pedidos...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="auth-card" style={{ padding: 34, textAlign: 'center' }}>
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <ShoppingBag size={20} />
          </span>
          <h2 style={{ marginTop: 14, fontSize: 20 }}>Aún no tienes pedidos registrados</h2>
          <p style={{ marginTop: 6, color: 'var(--muted)', fontSize: 14 }}>
            Cuando confirmes un pedido desde tu carrito, aparecerá aquí con su estado y comprobante
            para retirar en la sucursal elegida.
          </p>
          <div style={{ marginTop: 18 }}>
            <Link to="/catalogo" className="btn">
              <ShoppingBag size={15} />
              <span>Ir al catálogo</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Filtros rápidos por estado */}
          <div
            role="tablist"
            aria-label="Filtrar pedidos por estado"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 18,
            }}
          >
            {FILTER_OPTIONS.map((option) => {
              const active = selectedFilter === option.value;
              const count = countsByState[option.value] ?? 0;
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

          {filteredOrders.length === 0 ? (
            <div className="auth-card" style={{ padding: 26, textAlign: 'center' }}>
              <p style={{ color: 'var(--muted)', marginBottom: 14 }}>
                No tienes pedidos en estado{' '}
                <strong>
                  {FILTER_OPTIONS.find((f) => f.value === selectedFilter)?.label ?? selectedFilter}
                </strong>
                .
              </p>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setSelectedFilter('TODOS')}
              >
                Ver todos mis pedidos
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              {filteredOrders.map((order) => {
                const visual = STATUS_VISUALS[order.estado] ?? STATUS_VISUALS[EstadoPedido.PENDIENTE];
                const statusLabel = order.estadoTexto || visual.label;

                return (
                  <article
                    key={order.id}
                    className="auth-card"
                    style={{
                      padding: 20,
                      display: 'grid',
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 12,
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
                            <span>{statusLabel}</span>
                          </span>
                        </div>

                        <div
                          style={{
                            marginTop: 8,
                            display: 'flex',
                            gap: 18,
                            flexWrap: 'wrap',
                            fontSize: 13.5,
                            color: 'var(--muted)',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <Calendar size={14} />
                            <span>{formatDateTime(order.fecha)}</span>
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <MapPin size={14} />
                            <span>{order.sucursal?.nombre ?? 'Sucursal no disponible'}</span>
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total final</div>
                        <strong style={{ fontSize: 21 }}>{formatCurrency(order.total)}</strong>
                      </div>
                    </div>

                    <div
                      style={{
                        paddingTop: 12,
                        borderTop: '1px solid rgba(0, 0, 0, 0.07)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <span style={{ fontSize: 13, color: 'var(--muted)' }}>{visual.hint}</span>

                      <Link
                        to={`/pedidos/${order.id}/comprobante`}
                        className="btn btn-soft"
                        style={{ padding: '8px 14px', fontSize: 13 }}
                      >
                        <FileText size={15} />
                        <span>Ver comprobante</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};
