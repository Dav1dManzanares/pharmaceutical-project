import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Phone,
  Printer,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  cancelOrderRequest,
  getOrderReceiptRequest,
  type OrderReceiptDTO,
} from '../../api/orders.api';
import { EstadoPedido } from '../../types';

interface ReceiptLocationState {
  comprobante?: OrderReceiptDTO;
  justConfirmed?: boolean;
}

const CANCELABLE_STATES: readonly EstadoPedido[] = [
  EstadoPedido.PENDIENTE,
  EstadoPedido.EN_PREPARACION,
  EstadoPedido.LISTO_PARA_RETIRO,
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

const getStatusBadgeClass = (estado: EstadoPedido): string => {
  switch (estado) {
    case EstadoPedido.PENDIENTE:
      return 'badge badge-yellow';
    case EstadoPedido.EN_PREPARACION:
      return 'badge badge-teal';
    case EstadoPedido.LISTO_PARA_RETIRO:
      return 'badge badge-lime';
    case EstadoPedido.ENTREGADO:
      return 'badge badge-lime';
    case EstadoPedido.CANCELADO:
      return 'badge badge-danger';
    default:
      return 'badge badge-yellow';
  }
};

export const OrderReceiptPage = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const routeState = (location.state as ReceiptLocationState | null) ?? null;

  const [comprobante, setComprobante] = useState<OrderReceiptDTO | null>(
    routeState?.comprobante ?? null,
  );
  const [loading, setLoading] = useState<boolean>(!routeState?.comprobante);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(
    routeState?.justConfirmed
      ? 'Tu pedido fue confirmado y las existencias quedaron reservadas para retiro en sucursal.'
      : null,
  );

  const [showCancelForm, setShowCancelForm] = useState<boolean>(false);
  const [motivoCancelacion, setMotivoCancelacion] = useState<string>('');
  const [canceling, setCanceling] = useState<boolean>(false);

  const loadReceipt = useCallback(async () => {
    if (!id) {
      setError('Identificador de pedido no válido.');
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const fresh = await getOrderReceiptRequest(id);
      setComprobante(fresh);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar el comprobante del pedido.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadReceipt();
  }, [loadReceipt]);

  const handleCancelOrder = async () => {
    if (!comprobante || canceling) return;

    setCanceling(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await cancelOrderRequest(comprobante.id, motivoCancelacion);
      setComprobante(res.comprobante);
      setFeedback(res.message);
      setShowCancelForm(false);
      setMotivoCancelacion('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cancelar el pedido. Intenta nuevamente.'));
    } finally {
      setCanceling(false);
    }
  };

  if (loading) {
    return (
      <section style={{ maxWidth: 920, margin: '0 auto', padding: '24px 16px' }}>
        <div className="auth-card" style={{ padding: 28 }}>
          <p style={{ color: 'var(--muted)' }}>Cargando comprobante del pedido...</p>
        </div>
      </section>
    );
  }

  if (!comprobante) {
    return (
      <section style={{ maxWidth: 920, margin: '0 auto', padding: '24px 16px' }}>
        <div className="auth-card" style={{ padding: 28 }}>
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error ?? 'No se encontró el comprobante solicitado.'}</span>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/catalogo" className="btn">
              <ShoppingBag size={15} />
              <span>Ir al catálogo</span>
            </Link>
            <Link to="/pedidos" className="btn btn-ghost">
              <ArrowLeft size={15} />
              <span>Mis pedidos</span>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const canCancel = CANCELABLE_STATES.includes(comprobante.estado);

  return (
    <section style={{ maxWidth: 920, margin: '0 auto', padding: '24px 16px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/pedidos" className="link-accent" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ArrowLeft size={16} />
            <span>Mis pedidos</span>
          </Link>
          <span style={{ color: 'var(--muted)' }}>/</span>
          <span style={{ fontSize: 14, color: 'var(--muted)' }}>Comprobante {comprobante.numero}</span>
        </div>

        <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
          <Printer size={15} />
          <span>Imprimir comprobante</span>
        </button>
      </div>

      {feedback && (
        <div className="alert alert-success" role="status" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      <article className="auth-card" style={{ padding: 26 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 14,
            paddingBottom: 18,
            borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <FileText size={18} />
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, color: 'var(--muted)' }}>
                Comprobante de pedido (sin valor fiscal)
              </span>
            </div>
            <h1 style={{ fontSize: 26, margin: 0 }}>{comprobante.numero}</h1>
            <p
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 6,
                fontSize: 14,
                color: 'var(--muted)',
              }}
            >
              <Calendar size={15} />
              <span>Emitido el {formatDateTime(comprobante.fecha)}</span>
            </p>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span className={getStatusBadgeClass(comprobante.estado)}>
              {comprobante.estadoTexto}
            </span>
          </div>
        </div>

        {/* Leyenda obligatoria sin valor fiscal y pago presencial */}
        <div
          role="note"
          style={{
            marginTop: 18,
            padding: '12px 16px',
            borderRadius: 10,
            background: 'rgba(20, 62, 74, 0.07)',
            border: '1px solid rgba(20, 62, 74, 0.2)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            fontSize: 13.5,
          }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Documento sin valor fiscal:</strong> {comprobante.leyenda} No sustituye a la
            factura comercial; el pago se efectúa presencialmente en caja al momento de retirar tus
            productos.
          </div>
        </div>

        {/* Plazo de retiro de 48 horas */}
        <div
          style={{
            marginTop: 12,
            padding: '12px 16px',
            borderRadius: 10,
            background: 'rgba(0, 0, 0, 0.03)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            fontSize: 13.5,
          }}
        >
          <Clock size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Plazo de retiro: {comprobante.plazoRetiroHoras} horas.</strong>{' '}
            {comprobante.avisoRetiro}
            {comprobante.fechaLimiteRetiro &&
              comprobante.estado === EstadoPedido.LISTO_PARA_RETIRO && (
                <div style={{ marginTop: 4, fontWeight: 600 }}>
                  Fecha límite de retiro: {formatDateTime(comprobante.fechaLimiteRetiro)}
                </div>
              )}
          </div>
        </div>

        {/* Motivo de cancelación cuando corresponde */}
        {comprobante.estado === EstadoPedido.CANCELADO && comprobante.motivoCancelacion && (
          <div className="alert alert-error" role="status" style={{ marginTop: 14 }}>
            <XCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Motivo de cancelación:</strong> {comprobante.motivoCancelacion}
            </div>
          </div>
        )}

        {/* Sucursal de retiro */}
        {comprobante.sucursal && (
          <div
            style={{
              marginTop: 20,
              padding: 16,
              borderRadius: 12,
              border: '1px solid rgba(0, 0, 0, 0.08)',
              display: 'grid',
              gap: 6,
            }}
          >
            <h2 style={{ fontSize: 16, margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={16} />
              <span>Sucursal de retiro: {comprobante.sucursal.nombre}</span>
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
              {comprobante.sucursal.direccion}
              {comprobante.sucursal.municipio ? `, ${comprobante.sucursal.municipio}` : ''}
            </p>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, color: 'var(--muted)' }}>
              {comprobante.sucursal.telefono && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Phone size={14} />
                  <span>{comprobante.sucursal.telefono}</span>
                </span>
              )}
              {comprobante.sucursal.horario && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={14} />
                  <span>{comprobante.sucursal.horario}</span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Tabla de productos */}
        <div style={{ marginTop: 22 }}>
          <h2 style={{ fontSize: 17, marginBottom: 12 }}>Productos del pedido</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(0, 0, 0, 0.12)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px' }}>Producto</th>
                  <th style={{ padding: '10px 8px', textAlign: 'center' }}>Cantidad</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Precio unitario</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {comprobante.items.map((item) => (
                  <tr
                    key={item.productoId}
                    style={{ borderBottom: '1px solid rgba(0, 0, 0, 0.06)' }}
                  >
                    <td style={{ padding: '12px 8px', fontWeight: 500 }}>{item.nombre}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>{item.cantidad}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                      {formatCurrency(item.precioUnitario)}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 600 }}>
                      {formatCurrency(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '2px solid rgba(0, 0, 0, 0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 14, color: 'var(--muted)' }}>
              Total final (IVA incluido · pago presencial en sucursal)
            </span>
            <strong style={{ fontSize: 24 }}>{formatCurrency(comprobante.total)}</strong>
          </div>
        </div>

        {/* Acciones del pedido (cancelación permitida en Pendiente, En preparación o Listo para retiro) */}
        <div
          style={{
            marginTop: 24,
            paddingTop: 18,
            borderTop: '1px solid rgba(0, 0, 0, 0.08)',
            display: 'grid',
            gap: 14,
          }}
        >
          {canCancel && !showCancelForm && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                Puedes cancelar este pedido mientras no haya sido entregado; tus existencias
                reservadas se liberarán automáticamente.
              </span>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setError(null);
                  setShowCancelForm(true);
                }}
              >
                <XCircle size={15} />
                <span>Cancelar pedido</span>
              </button>
            </div>
          )}

          {canCancel && showCancelForm && (
            <div
              style={{
                padding: 16,
                borderRadius: 12,
                background: 'rgba(185, 28, 28, 0.05)',
                border: '1px solid rgba(185, 28, 28, 0.25)',
                display: 'grid',
                gap: 12,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                ¿Confirmas que deseas cancelar el pedido {comprobante.numero}?
              </div>
              <div className="form-field">
                <label htmlFor="cancel-reason">Motivo de cancelación (opcional)</label>
                <input
                  id="cancel-reason"
                  type="text"
                  maxLength={250}
                  className="input-control"
                  placeholder="Ej. Ya no podré pasar a retirarlo hoy"
                  value={motivoCancelacion}
                  onChange={(e) => setMotivoCancelacion(e.target.value)}
                  disabled={canceling}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleCancelOrder()}
                  disabled={canceling}
                >
                  <XCircle size={15} />
                  <span>{canceling ? 'Cancelando...' : 'Confirmar cancelación'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowCancelForm(false);
                    setMotivoCancelacion('');
                  }}
                  disabled={canceling}
                >
                  Volver
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/catalogo" className="btn btn-soft">
              <ShoppingBag size={15} />
              <span>Seguir comprando</span>
            </Link>
          </div>
        </div>
      </article>
    </section>
  );
};
