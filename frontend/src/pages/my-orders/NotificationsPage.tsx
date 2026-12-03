import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  getNotificationsRequest,
  markNotificationReadRequest,
  type OrderNotificationDTO,
} from '../../api/orders.api';

type NotificationFilter = 'TODAS' | 'NO_LEIDAS' | 'LEIDAS';

const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat('es-SV', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));

export const NotificationsPage = () => {
  const [notifications, setNotifications] = useState<OrderNotificationDTO[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>('TODAS');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await getNotificationsRequest();
      setNotifications(data.notificaciones);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar tus notificaciones.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications(false);
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.leida).length,
    [notifications],
  );
  const readCount = notifications.length - unreadCount;

  const filteredNotifications = useMemo(() => {
    if (filter === 'NO_LEIDAS') return notifications.filter((item) => !item.leida);
    if (filter === 'LEIDAS') return notifications.filter((item) => item.leida);
    return notifications;
  }, [notifications, filter]);

  const handleMarkAsRead = async (item: OrderNotificationDTO) => {
    if (item.leida || markingId) return;

    setMarkingId(item.id);
    setError(null);

    try {
      const res = await markNotificationReadRequest(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, ...res.notificacion, leida: true } : n)),
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo marcar la notificación como leída.'));
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <section style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px' }}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-teal">Avisos de pedidos</span>
            {unreadCount > 0 && (
              <span className="badge badge-lime">
                {unreadCount} {unreadCount === 1 ? 'sin leer' : 'sin leer'}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: 26, marginTop: 8 }}>Mis notificaciones</h1>
          <p style={{ marginTop: 4, fontSize: 14, color: 'var(--muted)' }}>
            Recibe avisos automáticos al confirmar tus pedidos y en cada cambio de estado en sucursal.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void loadNotifications(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} />
            <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
          <Link to="/pedidos" className="btn btn-soft">
            <FileText size={15} />
            <span>Mis pedidos</span>
          </Link>
        </div>
      </div>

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
          <button type="button" className="btn btn-soft" onClick={() => void loadNotifications(false)}>
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="auth-card" style={{ padding: 28 }}>
          <p style={{ color: 'var(--muted)' }}>Cargando tus notificaciones...</p>
        </div>
      ) : notifications.length === 0 ? (
        <div className="auth-card" style={{ padding: 34, textAlign: 'center' }}>
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <Bell size={20} />
          </span>
          <h2 style={{ marginTop: 14, fontSize: 20 }}>No tienes notificaciones todavía</h2>
          <p style={{ marginTop: 6, color: 'var(--muted)', fontSize: 14 }}>
            Cuando confirmes un pedido o su estado cambie en sucursal, los avisos aparecerán aquí.
          </p>
          <div style={{ marginTop: 18 }}>
            <Link to="/catalogo" className="btn">
              <ShoppingBag size={15} />
              <span>Explorar catálogo</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Filtrar notificaciones por lectura"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}
          >
            {(
              [
                { value: 'TODAS', label: 'Todas', count: notifications.length },
                { value: 'NO_LEIDAS', label: 'No leídas', count: unreadCount },
                { value: 'LEIDAS', label: 'Leídas', count: readCount },
              ] as const
            ).map((tab) => {
              const active = filter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={active ? 'btn' : 'btn btn-soft'}
                  style={{ padding: '7px 14px', fontSize: 13 }}
                  onClick={() => setFilter(tab.value)}
                >
                  <span>{tab.label}</span>
                  <span style={{ opacity: 0.85 }}>({tab.count})</span>
                </button>
              );
            })}
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="auth-card" style={{ padding: 26, textAlign: 'center' }}>
              <p style={{ color: 'var(--muted)', marginBottom: 14 }}>
                {filter === 'NO_LEIDAS'
                  ? 'Estás al día: no tienes notificaciones pendientes por leer.'
                  : 'Todavía no tienes notificaciones marcadas como leídas.'}
              </p>
              <button type="button" className="btn btn-soft" onClick={() => setFilter('TODAS')}>
                Ver todas las notificaciones
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {filteredNotifications.map((item) => {
                const isMarking = markingId === item.id;
                return (
                  <article
                    key={item.id}
                    className="auth-card"
                    style={{
                      padding: 18,
                      display: 'grid',
                      gap: 10,
                      borderLeft: item.leida
                        ? '4px solid rgba(0, 0, 0, 0.12)'
                        : '4px solid var(--teal)',
                      background: item.leida ? 'rgba(255, 255, 255, 0.78)' : '#ffffff',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {item.leida ? (
                          <span
                            className="badge badge-neutral"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <CheckCircle2 size={13} />
                            <span>Leída</span>
                          </span>
                        ) : (
                          <span
                            className="badge badge-lime"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <Bell size={13} />
                            <span>Nueva</span>
                          </span>
                        )}
                        {item.pedidoNumero && (
                          <strong style={{ fontSize: 14 }}>{item.pedidoNumero}</strong>
                        )}
                      </div>

                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12.5,
                          color: 'var(--muted)',
                        }}
                      >
                        <Calendar size={13} />
                        <span>{formatDateTime(item.fecha)}</span>
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: 14.5,
                        lineHeight: 1.5,
                        fontWeight: item.leida ? 400 : 500,
                      }}
                    >
                      {item.mensaje}
                    </p>

                    <div
                      style={{
                        paddingTop: 10,
                        borderTop: '1px solid rgba(0, 0, 0, 0.06)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <Link
                        to={`/pedidos/${item.pedidoId}/comprobante`}
                        className="link-accent"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 }}
                      >
                        <FileText size={14} />
                        <span>Ver comprobante del pedido</span>
                      </Link>

                      {!item.leida && (
                        <button
                          type="button"
                          className="btn btn-soft"
                          style={{ padding: '6px 12px', fontSize: 12.5 }}
                          disabled={isMarking}
                          onClick={() => void handleMarkAsRead(item)}
                        >
                          <Check size={14} />
                          <span>{isMarking ? 'Guardando...' : 'Marcar como leída'}</span>
                        </button>
                      )}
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
