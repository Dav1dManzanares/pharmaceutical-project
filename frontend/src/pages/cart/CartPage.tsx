import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, MapPin, Minus, Plus, ShoppingBag, ShoppingCart, Trash2, } from 'lucide-react';
import { getCartRequest, removeCartItemRequest, revalidateCartRequest, updateCartItemRequest, } from '../../api/cart.api';
import { getApiErrorMessage } from '../../api/http';
import {
  createOrderRequest,
  extractOrderStockAdjustments,
  type OrderStockAdjustmentDTO,
} from '../../api/orders.api';
import { useBranch } from '../../context/BranchContext';
import type { CartDTO, CartItemDTO } from '../../types';

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('es-SV', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);

const itemNeedsAdjustment = (item: CartItemDTO): boolean =>
  Boolean(item.requiereAjuste) || item.disponible <= 0 || item.cantidad > item.disponible;

export const CartPage = () => {
  const navigate = useNavigate();
  const { selectedBranch } = useBranch();

  const [cart, setCart] = useState<CartDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [revalidating, setRevalidating] = useState<boolean>(false);
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stockAlert, setStockAlert] = useState<string | null>(null);
  const [branchNotice, setBranchNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<boolean>(false);
  const [orderAdjustments, setOrderAdjustments] = useState<OrderStockAdjustmentDTO[]>([]);

  const initialLoadDone = useRef<boolean>(false);
  const lastValidatedBranchId = useRef<string | null>(selectedBranch?.id ?? null);

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let currentCart = await getCartRequest();

      if (
        selectedBranch &&
        currentCart.items.length > 0 &&
        currentCart.sucursalId !== selectedBranch.id
      ) {
        currentCart = await revalidateCartRequest(selectedBranch.id);
        setBranchNotice(
          `Tu carrito se actualizó según las existencias de la sucursal ${selectedBranch.nombre}.`,
        );
      }

      setCart(currentCart);
      lastValidatedBranchId.current = selectedBranch?.id ?? currentCart.sucursalId ?? null;
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cargar tu carrito de compras.'));
    } finally {
      setLoading(false);
      initialLoadDone.current = true;
    }
  }, [selectedBranch]);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  useEffect(() => {
    if (!initialLoadDone.current || !selectedBranch) return;
    if (lastValidatedBranchId.current === selectedBranch.id) return;

    lastValidatedBranchId.current = selectedBranch.id;
    let active = true;

    const runRevalidation = async () => {
      setRevalidating(true);
      setError(null);
      setStockAlert(null);
      setOrderAdjustments([]);

      try {
        const updatedCart = await revalidateCartRequest(selectedBranch.id);
        if (!active) return;
        setCart(updatedCart);

        if (updatedCart.items.length > 0) {
          const flaggedCount = updatedCart.items.filter(itemNeedsAdjustment).length;
          setBranchNotice(
            flaggedCount > 0
              ? `Cambiaste a ${selectedBranch.nombre}. Revisa los ${flaggedCount} ${flaggedCount === 1 ? 'producto marcado' : 'productos marcados'} por disponibilidad.`
              : `Disponibilidad verificada en ${selectedBranch.nombre}. Todos tus productos están listos.`,
          );
        } else {
          setBranchNotice(null);
        }
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            'No se pudo revalidar el carrito para la nueva sucursal seleccionada.',
          ),
        );
      } finally {
        if (active) setRevalidating(false);
      }
    };

    void runRevalidation();
    return () => {
      active = false;
    };
  }, [selectedBranch]);

  const handleChangeQuantity = async (item: CartItemDTO, nextQuantity: number) => {
    if (nextQuantity < 1) return;

    if (nextQuantity > item.disponible) {
      setStockAlert(
        `No alcanza el stock disponible para "${item.nombre}". Máximo disponible: ${item.disponible} ${item.disponible === 1 ? 'unidad' : 'unidades'}.`,
      );
      return;
    }

    setStockAlert(null);
    setError(null);
    setUpdatingProductId(item.productoId);

    try {
      const updatedCart = await updateCartItemRequest(item.productoId, {
        cantidad: nextQuantity,
      });
      setCart(updatedCart);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo actualizar la cantidad del producto.'));
    } finally {
      setUpdatingProductId(null);
    }
  };

  const handleRemoveItem = async (item: CartItemDTO) => {
    setStockAlert(null);
    setError(null);
    setUpdatingProductId(item.productoId);

    try {
      const updatedCart = await removeCartItemRequest(item.productoId);
      setCart(updatedCart);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo eliminar el producto del carrito.'));
    } finally {
      setUpdatingProductId(null);
    }
  };

  const items = cart?.items ?? [];
  const itemsToAdjust = items.filter(itemNeedsAdjustment);
  const hasItemsToAdjust = itemsToAdjust.length > 0;
  const totalUnidades = items.reduce((acc, item) => acc + item.cantidad, 0);

  const hasActiveBranch = Boolean(selectedBranch?.id || cart?.sucursalId);

  const handleConfirmOrder = async () => {
    if (items.length === 0 || hasItemsToAdjust || !hasActiveBranch || confirming) return;

    setConfirming(true);
    setError(null);
    setStockAlert(null);
    setOrderAdjustments([]);

    try {
      const response = await createOrderRequest();
      navigate(`/pedidos/${response.comprobante.id}/comprobante`, {
        state: { comprobante: response.comprobante, justConfirmed: true },
      });
    } catch (err) {
      const adjustments = extractOrderStockAdjustments(err);
      if (adjustments.length > 0) {
        setOrderAdjustments(adjustments);
        try {
          const refreshedCart = await getCartRequest();
          setCart(refreshedCart);
        } catch {
          // Mantener el mensaje de ajuste aunque falle la recarga del carrito
        }
      } else {
        setError(
          getApiErrorMessage(err, 'No se pudo confirmar tu pedido. Intenta nuevamente.'),
        );
      }
    } finally {
      setConfirming(false);
    }
  };

  return (
    <section style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 16px' }}>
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
          <span className="badge badge-yellow">Venta libre</span>
          <h1 style={{ fontSize: 26, marginTop: 8 }}>Mi carrito de compras</h1>
        </div>

        <Link to="/catalogo" className="btn btn-ghost">
          <ArrowLeft size={16} />
          <span>Seguir comprando</span>
        </Link>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '12px 16px',
          borderRadius: 10,
          background: 'rgba(0, 0, 0, 0.03)',
          marginBottom: 18,
          fontSize: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MapPin size={17} />
          <span>
            Sucursal de retiro:{' '}
            <strong>
              {selectedBranch?.nombre ?? cart?.sucursalNombre ?? 'Sin sucursal seleccionada'}
            </strong>
          </span>
        </div>
        <Link to="/sucursales" className="link-accent">
          Cambiar sucursal
        </Link>
      </div>

      {revalidating && (
        <div className="alert" role="status" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>Verificando disponibilidad de tus productos en la nueva sucursal...</div>
        </div>
      )}

      {branchNotice && (
        <div
          className={`alert ${hasItemsToAdjust ? 'alert-error' : 'alert-success'}`}
          role="status"
          style={{ marginBottom: 16 }}
        >
          {hasItemsToAdjust ? (
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <div>{branchNotice}</div>
        </div>
      )}

      {hasItemsToAdjust && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Ajuste requerido por disponibilidad:</strong> Uno o más productos superan el
            stock disponible en la sucursal actual. Ajusta sus cantidades o elimínalos antes de
            continuar con tu pedido.
          </div>
        </div>
      )}

      {orderAdjustments.length > 0 && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>No se pudo confirmar el pedido. Ajusta los siguientes productos:</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'grid', gap: 4 }}>
              {orderAdjustments.map((adj) => (
                <li key={adj.productoId}>
                  <strong>{adj.nombre}:</strong> solicitaste {adj.solicitado}, disponible:{' '}
                  {adj.disponible} ({adj.motivo})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {stockAlert && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>{stockAlert}</div>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>{error}</div>
        </div>
      )}

      {loading ? (
        <div className="auth-card">
          <p style={{ color: 'var(--muted)' }}>Cargando productos de tu carrito...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="auth-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <span className="icon-circle" style={{ width: 48, height: 48, margin: '0 auto 14px' }}>
            <ShoppingBag size={22} />
          </span>
          <h2>Tu carrito está vacío</h2>
          <p className="auth-subtitle" style={{ maxWidth: 420, margin: '8px auto 20px' }}>
            Explora nuestro catálogo de medicamentos de venta libre y agrégalos para preparar tu
            retiro en sucursal.
          </p>
          <Link to="/catalogo" className="btn">
            <ShoppingCart size={16} />
            <span>Ir al catálogo</span>
          </Link>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.6fr) minmax(290px, 1fr)',
            gap: 20,
            alignItems: 'start',
          }}
        >
          {/* Lista de líneas del carrito */}
          <div className="auth-card" style={{ padding: 20 }}>
            <h2 style={{ fontSize: 18, marginBottom: 14 }}>
              Productos seleccionados ({totalUnidades}{' '}
              {totalUnidades === 1 ? 'unidad' : 'unidades'})
            </h2>

            <div style={{ display: 'grid', gap: 14 }}>
              {items.map((item) => {
                const needsAdjust = itemNeedsAdjustment(item);
                const isBusy = updatingProductId === item.productoId || revalidating;

                return (
                  <article
                    key={item.productoId}
                    style={{
                      padding: 16,
                      borderRadius: 10,
                      border: needsAdjust
                        ? '1.5px solid #dc2626'
                        : '1px solid rgba(0, 0, 0, 0.09)',
                      background: needsAdjust ? 'rgba(220, 38, 38, 0.04)' : '#fff',
                      display: 'grid',
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <Link
                            to={`/producto/${item.productoId}`}
                            style={{ fontWeight: 700, fontSize: 16 }}
                          >
                            {item.nombre}
                          </Link>
                          {needsAdjust && (
                            <span
                              className="badge"
                              style={{ background: '#fee2e2', color: '#b91c1c' }}
                            >
                              Requiere ajuste
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
                          {item.presentacion}
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4 }}>
                          Precio unitario: <strong>{formatCurrency(item.precioUnitario)}</strong>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>Subtotal</div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>
                          {formatCurrency(item.subtotal)}
                        </div>
                      </div>
                    </div>

                    {needsAdjust && (
                      <div style={{ fontSize: 13, color: '#b91c1c', fontWeight: 500 }}>
                        {item.disponible <= 0
                          ? 'Este producto está agotado en la sucursal actual. Elimínalo para continuar.'
                          : `Solo hay ${item.disponible} ${item.disponible === 1 ? 'unidad disponible' : 'unidades disponibles'} en esta sucursal (tienes ${item.cantidad}).`}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        paddingTop: 8,
                        borderTop: '1px solid rgba(0, 0, 0, 0.06)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => handleChangeQuantity(item, item.cantidad - 1)}
                          disabled={isBusy || item.cantidad <= 1}
                          aria-label={`Disminuir cantidad de ${item.nombre}`}
                        >
                          <Minus size={14} />
                        </button>

                        <span
                          style={{
                            minWidth: 32,
                            textAlign: 'center',
                            fontWeight: 700,
                            fontSize: 15,
                          }}
                        >
                          {item.cantidad}
                        </span>

                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => handleChangeQuantity(item, item.cantidad + 1)}
                          disabled={isBusy || item.disponible <= 0}
                          aria-label={`Aumentar cantidad de ${item.nombre}`}
                        >
                          <Plus size={14} />
                        </button>

                        <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 4 }}>
                          ({item.disponible} disponibles)
                        </span>
                      </div>

                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleRemoveItem(item)}
                        disabled={isBusy}
                        style={{ color: '#b91c1c' }}
                      >
                        <Trash2 size={14} />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <aside className="auth-card" style={{ padding: 20 }}>
            <h2 style={{ fontSize: 18, marginBottom: 6 }}>Resumen del pedido</h2>
            <p className="auth-subtitle" style={{ marginBottom: 16 }}>
              Revisa el monto total antes de confirmar tu retiro en farmacia.
            </p>

            <div style={{ display: 'grid', gap: 10, fontSize: 14, marginBottom: 16 }}>
              <div className="form-row-between">
                <span style={{ color: 'var(--muted)' }}>Sucursal</span>
                <strong>{selectedBranch?.nombre ?? cart?.sucursalNombre ?? '—'}</strong>
              </div>
              <div className="form-row-between">
                <span style={{ color: 'var(--muted)' }}>Artículos</span>
                <span>{totalUnidades}</span>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid rgba(0, 0, 0, 0.1)',
                paddingTop: 14,
                marginBottom: 18,
              }}
            >
              <div className="form-row-between" style={{ alignItems: 'baseline' }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>Total a pagar</span>
                <span style={{ fontSize: 24, fontWeight: 700 }}>
                  {formatCurrency(cart?.total ?? 0)}
                </span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                Precios finales con IVA incluido (sin desglose de impuestos). Pago presencial al
                retirar en sucursal.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-block"
              onClick={() => void handleConfirmOrder()}
              disabled={
                items.length === 0 ||
                hasItemsToAdjust ||
                !hasActiveBranch ||
                revalidating ||
                confirming ||
                updatingProductId !== null
              }
            >
              <span>{confirming ? 'Confirmando pedido...' : 'Confirmar pedido'}</span>
              <ArrowRight size={16} />
            </button>
          </aside>
        </div>
      )}
    </section>
  );
};