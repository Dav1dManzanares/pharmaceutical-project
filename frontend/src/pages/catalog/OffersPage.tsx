import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Percent,
  RefreshCw,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import { addCartItemRequest } from '../../api/cart.api';
import { type CatalogOfferItem, getCatalogOffersRequest } from '../../api/catalog.api';
import { getApiErrorMessage } from '../../api/http';
import { ProductCard } from '../../components/ProductCard';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { CondicionVenta, type ProductCardDTO, Rol } from '../../types';

const formatShortDate = (isoDate: string): string => {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('es-SV', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const OffersPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { selectedBranch, branchesLoading: loadingBranches } = useBranch();

  const [offers, setOffers] = useState<CatalogOfferItem[]>([]);
  const [branchName, setBranchName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);

  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showCartLink?: boolean;
  } | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getCatalogOffersRequest(selectedBranch?.id);
      setOffers(response.ofertas);
      setBranchName(response.sucursal?.nombre ?? selectedBranch?.nombre ?? null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar las ofertas vigentes.'));
    } finally {
      setLoading(false);
    }
  }, [selectedBranch?.id, selectedBranch?.nombre]);

  useEffect(() => {
    if (loadingBranches) return;
    void loadOffers();
  }, [loadingBranches, loadOffers]);

  const visibleOffers = useMemo(
    () => (onlyAvailable ? offers.filter((item) => item.estadoStock !== 'AGOTADO') : offers),
    [offers, onlyAvailable],
  );

  const maxDiscount = useMemo(
    () => offers.reduce((max, item) => Math.max(max, item.porcentajeDescuento), 0),
    [offers],
  );

  const handleAddToCart = async (product: ProductCardDTO) => {
    setCartFeedback(null);

    if (product.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      setCartFeedback({
        type: 'error',
        message: 'Disponible solo en farmacia presentando receta médica.',
      });
      return;
    }

    if (authLoading) return;

    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }

    if (user.rol !== Rol.CLIENTE) {
      setCartFeedback({
        type: 'error',
        message: 'El carrito de compras está disponible únicamente para cuentas de cliente.',
      });
      return;
    }

    if (!selectedBranch) {
      setCartFeedback({
        type: 'error',
        message: 'Selecciona una sucursal antes de agregar productos al carrito.',
      });
      return;
    }

    setAddingProductId(product.id);
    try {
      await addCartItemRequest({
        branchId: selectedBranch.id,
        productoId: product.id,
        cantidad: 1,
      });
      setCartFeedback({
        type: 'success',
        message: `Se agregó "${product.nombre}" con precio promocional a tu carrito.`,
        showCartLink: true,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'No se pudo agregar el producto al carrito.');
      setCartFeedback({
        type: 'error',
        message: msg,
        showCartLink: msg.toLowerCase().includes('carrito') || msg.toLowerCase().includes('sucursal'),
      });
    } finally {
      setAddingProductId(null);
    }
  };

  return (
    <section>
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div>
          <span className="badge badge-lime">
            <Percent size={12} />
            Descuentos activos
          </span>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            Ofertas vigentes
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Aprovecha los descuentos activos de hoy
            {branchName ? ` · Existencias consultadas en ${branchName}` : ''}.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link to="/catalogo" className="btn btn-soft">
            <span>Explorar catálogo</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div
        className="card"
        style={{
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {branchName && (
            <span className="badge badge-neutral">
              <MapPin size={12} />
              {branchName}
            </span>
          )}
          <span className="badge badge-lime">
            <Tag size={12} />
            {visibleOffers.length} {visibleOffers.length === 1 ? 'oferta vigente' : 'ofertas vigentes'}
          </span>
          {maxDiscount > 0 && (
            <span className="badge badge-yellow">Hasta -{maxDiscount}% de ahorro</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--head)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
            />
            <span>Solo disponibles en esta sucursal</span>
          </label>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => void loadOffers()}
            disabled={loading}
          >
            <RefreshCw size={13} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {cartFeedback && (
        <div
          className={`alert ${cartFeedback.type === 'success' ? 'alert-success' : 'alert-error'}`}
          role="status"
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
            {cartFeedback.type === 'success' ? (
              <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
            ) : (
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
            )}
            <span>{cartFeedback.message}</span>
          </div>
          {cartFeedback.showCartLink && (
            <Link to="/carrito" className="btn btn-sm">
              <ShoppingCart size={13} />
              <span>Ver carrito</span>
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--muted)' }}>Cargando ofertas vigentes...</p>
        </div>
      ) : error ? (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertCircle size={18} />
            <strong>{error}</strong>
          </div>
          <button type="button" className="btn btn-soft" onClick={() => void loadOffers()}>
            Reintentar
          </button>
        </div>
      ) : visibleOffers.length === 0 ? (
        <div className="placeholder-box">
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <Tag size={18} />
          </span>
          <h2>
            {offers.length > 0 && onlyAvailable
              ? 'Sin ofertas con existencias en esta sucursal'
              : 'No hay ofertas vigentes en este momento'}
          </h2>
          <p>
            {offers.length > 0 && onlyAvailable
              ? 'Hay promociones activas, pero actualmente están agotadas en la sucursal seleccionada.'
              : 'Cuando la farmacia active nuevas promociones aparecerán automáticamente aquí con su porcentaje de ahorro.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
            {offers.length > 0 && onlyAvailable && (
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setOnlyAvailable(false)}
              >
                Ver todas las ofertas
              </button>
            )}
            <Link to="/catalogo" className="btn">
              <span>Ir al catálogo</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid-4">
          {visibleOffers.map((offer) => (
            <div key={offer.promocionId} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <ProductCard
                product={offer}
                onAddToCart={(item) => void handleAddToCart(item)}
                adding={addingProductId === offer.id}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '0 6px',
                  fontSize: 11,
                  color: 'var(--muted)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={11} />
                  Válida hasta {formatShortDate(offer.fechaFin)}
                </span>
                <strong style={{ color: 'var(--forest)' }}>
                  Ahorras ${(offer.precioRegular - offer.precioPromocional).toFixed(2)}
                </strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
