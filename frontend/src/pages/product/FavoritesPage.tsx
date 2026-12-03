import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Heart,
  MapPin,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { addCartItemRequest } from '../../api/cart.api';
import { getApiErrorMessage } from '../../api/http';
import { ProductCard } from '../../components/ProductCard';
import { useBranch } from '../../context/BranchContext';
import { useFavorites } from '../../context/FavoritesContext';
import { CondicionVenta, type ProductCardDTO } from '../../types';

export const FavoritesPage = () => {
  const { selectedBranch } = useBranch();
  const { favorites, loading, error, branchName, refreshFavorites } = useFavorites();

  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showCartLink?: boolean;
  } | null>(null);

  const activeBranchName = branchName ?? selectedBranch?.nombre ?? null;

  const handleAddToCart = async (product: ProductCardDTO) => {
    setCartFeedback(null);

    if (product.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      setCartFeedback({
        type: 'error',
        message: 'Disponible solo en farmacia presentando receta médica.',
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
        message: `Se agregó "${product.nombre}" a tu carrito en ${selectedBranch.nombre}.`,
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
            <Heart size={12} />
            Tu lista guardada
          </span>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            Mis Favoritos
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Accede rápido a los medicamentos que guardaste para consultarlos en futuras visitas
            {activeBranchName ? ` · Existencias en ${activeBranchName}` : ''}.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void refreshFavorites()}
            disabled={loading}
          >
            <RefreshCw size={14} />
            <span>Actualizar</span>
          </button>
          <Link to="/catalogo" className="btn">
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
          gap: 12,
          flexWrap: 'wrap',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {activeBranchName && (
            <span className="badge badge-neutral">
              <MapPin size={12} />
              {activeBranchName}
            </span>
          )}
          <span className="badge badge-lime">
            <Heart size={12} />
            {favorites.length} {favorites.length === 1 ? 'favorito guardado' : 'favoritos guardados'}
          </span>
        </div>

        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
          Tus favoritos se conservan automáticamente aunque cierres sesión.
        </span>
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
          <p style={{ margin: 0, color: 'var(--muted)' }}>Cargando tus medicamentos favoritos...</p>
        </div>
      ) : error ? (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertCircle size={18} />
            <strong>{error}</strong>
          </div>
          <button type="button" className="btn btn-soft" onClick={() => void refreshFavorites()}>
            Reintentar
          </button>
        </div>
      ) : favorites.length === 0 ? (
        <div className="placeholder-box">
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <Heart size={18} />
          </span>
          <h2>Aún no tienes medicamentos favoritos</h2>
          <p>
            Pulsa el ícono de corazón en cualquier producto del catálogo, ofertas o ficha técnica
            para guardarlo aquí y consultarlo fácilmente cuando regreses.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
            <Link to="/catalogo" className="btn">
              <span>Ir al catálogo</span>
              <ArrowRight size={14} />
            </Link>
            <Link to="/ofertas" className="btn btn-soft">
              <span>Ver ofertas</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid-4">
          {favorites.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={(item) => void handleAddToCart(item)}
              adding={addingProductId === product.id}
            />
          ))}
        </div>
      )}
    </section>
  );
};
