import { Link } from 'react-router-dom';
import { Pill, Plus, ShieldAlert } from 'lucide-react';
import { normalizeStockStatus } from '../api/catalog.api';
import { CondicionVenta, type ProductCardDTO } from '../types';

interface ProductCardProps {
  product: ProductCardDTO;
  onAddToCart?: (product: ProductCardDTO) => void;
  adding?: boolean;
}

export const ProductCard = ({ product, onAddToCart, adding = false }: ProductCardProps) => {
  const requiresPrescription = product.condicionVenta === CondicionVenta.REQUIERE_RECETA;
  const stockStatus = normalizeStockStatus(product.estadoStock, product.disponible);
  const isOutOfStock = stockStatus === 'AGOTADO';
  const finalPrice = product.precioPromocional ?? product.precioRegular;

  return (
    <article className="product-card">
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
