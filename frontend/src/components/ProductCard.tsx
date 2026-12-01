import { Link } from 'react-router-dom';
import { Pill, Plus, ShieldAlert } from 'lucide-react';
import { CondicionVenta, type ProductCardDTO } from '../types';

interface ProductCardProps {
  product: ProductCardDTO;
  onAddToCart?: (product: ProductCardDTO) => void;
}

export const ProductCard = ({ product, onAddToCart }: ProductCardProps) => {
  const requiresPrescription = product.condicionVenta === CondicionVenta.REQUIERE_RECETA;
  const isOutOfStock = product.estadoStock === 'AGOTADO';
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{product.categoriaNombre}</span>
          {requiresPrescription && (
            <span className="badge badge-peach" style={{ fontSize: 10, padding: '2px 8px' }}>
              <ShieldAlert size={11} />
              Venta con Receta
            </span>
          )}
        </div>

        <Link to={`/producto/${product.id}`} className="product-card-title">
          {product.nombre} — {product.presentacion}
        </Link>

        <div>
          {product.estadoStock === 'DISPONIBLE' && (
            <span className="badge badge-lime">Disponible ({product.disponible})</span>
          )}
          {product.estadoStock === 'POCAS_UNIDADES' && (
            <span className="badge badge-yellow">Pocas unidades ({product.disponible})</span>
          )}
          {isOutOfStock && <span className="badge badge-danger">Agotado</span>}
        </div>

        <div className="product-card-footer">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={requiresPrescription || isOutOfStock}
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
            <span>{requiresPrescription ? 'Solo farmacia' : 'Agregar'}</span>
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
