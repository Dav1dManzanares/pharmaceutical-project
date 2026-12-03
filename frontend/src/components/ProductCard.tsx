import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Pill, Plus, ShieldAlert } from 'lucide-react';
import { normalizeStockStatus } from '../api/catalog.api';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { CondicionVenta, type ProductCardDTO, Rol } from '../types';

interface ProductCardProps {
  product: ProductCardDTO;
  onAddToCart?: (product: ProductCardDTO) => void;
  adding?: boolean;
}

export const ProductCard = ({ product, onAddToCart, adding = false }: ProductCardProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();

  const requiresPrescription = product.condicionVenta === CondicionVenta.REQUIERE_RECETA;
  const stockStatus = normalizeStockStatus(product.estadoStock, product.disponible);
  const isOutOfStock = stockStatus === 'AGOTADO';
  const finalPrice = product.precioPromocional ?? product.precioRegular;

  const showFavoriteButton = !user || user.rol === Rol.CLIENTE;
  const favorited = isFavorite(product.id);
  const togglingFavorite = isToggling(product.id);

  const handleFavoriteClick = async () => {
    if (authLoading) return;
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    if (user.rol !== Rol.CLIENTE) return;
    await toggleFavorite(product.id);
  };

  return (
    <article className="product-card">
      <div className="product-card-media-wrap">
        {showFavoriteButton && (
          <button
            type="button"
            className={`product-card-fav-btn ${favorited ? 'is-favorite' : ''}`}
            onClick={() => void handleFavoriteClick()}
            disabled={togglingFavorite}
            aria-label={
              favorited
                ? `Quitar ${product.nombre} de favoritos`
                : `Agregar ${product.nombre} a favoritos`
            }
            aria-pressed={favorited}
            title={
              !user
                ? 'Inicia sesión para guardar en favoritos'
                : favorited
                  ? 'Quitar de favoritos'
                  : 'Guardar en favoritos'
            }
          >
            <Heart size={16} fill={favorited ? 'currentColor' : 'none'} />
          </button>
        )}

        <Link to={`/producto/${product.id}`} className="product-card-media">
          {product.imagenes[0] ? (
            <img src={product.imagenes[0]} alt={product.nombre} />
          ) : (
            <Pill size={48} strokeWidth={1.6} />
          )}
          {product.porcentajeDescuento ? (
            <span className="product-card-tag">-{product.porcentajeDescuento}%</span>
          ) : null}
        </Link>
      </div>

      <div className="product-card-body">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{product.categoriaNombre}</span>
          {requiresPrescription ? (
            <span className="badge badge-peach" style={{ fontSize: 10, padding: '2px 8px' }}>
              <ShieldAlert size={11} />
              Venta con Receta
            </span>
          ) : (
            <span className="badge badge-neutral" style={{ fontSize: 10, padding: '2px 8px' }}>
              Venta libre
            </span>
          )}
        </div>

        <Link to={`/producto/${product.id}`} className="product-card-title">
          {product.nombre} — {product.presentacion}
        </Link>

        <div>
          {stockStatus === 'DISPONIBLE' && (
            <span className="badge badge-lime">Disponible ({product.disponible})</span>
          )}
          {stockStatus === 'POCAS_UNIDADES' && (
            <span className="badge badge-yellow">Pocas unidades ({product.disponible})</span>
          )}
          {isOutOfStock && <span className="badge badge-danger">Agotado</span>}
        </div>

        <div className="product-card-footer">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={requiresPrescription || isOutOfStock || adding}
            onClick={() => onAddToCart?.(product)}
            title={
              requiresPrescription
                ? 'Disponible solo en farmacia presentando receta médica'
                : isOutOfStock
                  ? 'Producto agotado en esta sucursal'
                  : 'Agregar al carrito'
            }
          >
            <Plus size={13} />
            <span>
              {requiresPrescription ? 'Solo farmacia' : adding ? 'Agregando...' : 'Agregar'}
            </span>
          </button>

          <span className="product-price">
            {product.precioPromocional ? <s>${product.precioRegular.toFixed(2)}</s> : null}$
            {finalPrice.toFixed(2)}
          </span>
        </div>
      </div>
    </article>
  );
};
