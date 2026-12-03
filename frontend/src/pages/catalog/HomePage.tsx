import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Percent,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
} from 'lucide-react';
import { addCartItemRequest } from '../../api/cart.api';
import {
  type CatalogOfferItem,
  getCatalogCategoriesRequest,
  getCatalogOffersRequest,
} from '../../api/catalog.api';
import { getApiErrorMessage } from '../../api/http';
import { ProductCard } from '../../components/ProductCard';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import {
  type CategoryDTO,
  CondicionVenta,
  type ProductCardDTO,
  Rol,
} from '../../types';

export const HomePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { selectedBranch, branchesLoading: loadingBranches } = useBranch();

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loadingCategories, setLoadingCategories] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [offers, setOffers] = useState<CatalogOfferItem[]>([]);
  const [loadingOffers, setLoadingOffers] = useState<boolean>(true);
  const [offersError, setOffersError] = useState<string | null>(null);
  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showCartLink?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadCategories = async () => {
      setLoadingCategories(true);
      setCategoriesError(null);
      try {
        const list = await getCatalogCategoriesRequest();
        if (!active) return;
        setCategories(list);
      } catch (err) {
        if (!active) return;
        setCategoriesError(
          getApiErrorMessage(err, 'No se pudieron cargar las categorías del catálogo.'),
        );
      } finally {
        if (active) setLoadingCategories(false);
      }
    };

    void loadCategories();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loadingBranches) return;
    let active = true;
    const loadOffers = async () => {
      setLoadingOffers(true);
      setOffersError(null);
      try {
        const res = await getCatalogOffersRequest(selectedBranch?.id);
        if (!active) return;
        setOffers(res.ofertas.slice(0, 4));
      } catch (err) {
        if (!active) return;
        setOffersError(getApiErrorMessage(err, 'No se pudieron cargar las ofertas vigentes.'));
      } finally {
        if (active) setLoadingOffers(false);
      }
    };

    void loadOffers();
    return () => {
      active = false;
    };
  }, [loadingBranches, selectedBranch?.id]);

  const handleAddOfferToCart = async (product: ProductCardDTO) => {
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
        message: `Se agregó "${product.nombre}" en oferta a tu carrito.`,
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
    <div>
      <section className="hero-banner">
        <div>
          <h1>Farmacia La Bendición</h1>
          <p className="hero-sub">
            Consulta existencias por sucursal en tiempo real, arma tu pedido de venta libre en línea
            y retíralo presencialmente en la farmacia más cercana.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/catalogo" className="btn">
              <span>Explorar catálogo</span>
              <ArrowRight size={15} />
            </Link>
            <Link to="/sucursales" className="btn btn-brown">
              <MapPin size={15} />
              <span>Ver sucursales</span>
            </Link>
          </div>

          <div className="hero-features">
            <span className="hero-feature-item">
              <span className="icon-circle" style={{ width: 28, height: 28 }}>
                <Store size={14} />
              </span>
              <span>Retiro y pago presencial</span>
            </span>
            <span className="hero-feature-item">
              <span className="icon-circle" style={{ width: 28, height: 28 }}>
                <ShieldCheck size={14} />
              </span>
              <span>Precios finales con IVA</span>
            </span>
            <span className="hero-feature-item">
              <span className="icon-circle" style={{ width: 28, height: 28 }}>
                <CheckCircle2 size={14} />
              </span>
              <span>Stock actualizado</span>
            </span>
          </div>
        </div>

        <div className="hero-card">
          <div className="hero-card-dashed">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 18, color: 'var(--forest)', marginBottom: 6 }}>
                  ¿Medicamento con receta?
                </h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--forest)', opacity: 0.85 }}>
                  Consulta disponibilidad por sucursal aquí y preséntate en farmacia con tu receta
                  médica.
                </p>
              </div>
              <span className="icon-circle" style={{ width: 42, height: 42 }}>
                <ClipboardCheck size={20} />
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Link to="/ofertas" className="btn btn-block">
              Ver ofertas vigentes
            </Link>
          </div>
        </div>
      </section>

      {/* HU-11: Sección destacada de Ofertas vigentes */}
      <section style={{ marginTop: 36 }}>
        <div className="section-header">
          <div>
            <span className="badge badge-lime">
              <Percent size={12} />
              Descuentos vigentes
            </span>
            <h2 className="section-title" style={{ marginTop: 8 }}>
              Ofertas destacadas
            </h2>
          </div>

          <Link to="/ofertas" className="section-link">
            <span>Ver todas las ofertas</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {cartFeedback && (
          <div
            className={`alert ${cartFeedback.type === 'success' ? 'alert-success' : 'alert-error'}`}
            role="status"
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

        {loadingOffers ? (
          <div className="card">
            <p style={{ margin: 0, color: 'var(--muted)' }}>Cargando ofertas vigentes...</p>
          </div>
        ) : offersError ? (
          <div className="card">
            <p style={{ margin: '0 0 12px', color: 'var(--muted)' }}>{offersError}</p>
            <Link to="/ofertas" className="btn btn-soft">
              Ir a ofertas
            </Link>
          </div>
        ) : offers.length === 0 ? (
          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong style={{ color: 'var(--head)' }}>
                No hay promociones vigentes en este momento
              </strong>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                Consulta nuestro catálogo actualizado por sucursal o vuelve pronto para nuevos
                descuentos.
              </p>
            </div>
            <Link to="/catalogo" className="btn btn-soft">
              <span>Ver catálogo</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <div className="grid-4">
            {offers.map((offer) => (
              <ProductCard
                key={offer.promocionId}
                product={offer}
                onAddToCart={(item) => void handleAddOfferToCart(item)}
                adding={addingProductId === offer.id}
              />
            ))}
          </div>
        )}
      </section>

      <section style={{ marginTop: 36 }}>
        <div className="section-header">
          <div>
            <span className="badge badge-lime">Explora por necesidad</span>
            <h2 className="section-title" style={{ marginTop: 8 }}>
              Categorías del catálogo
            </h2>
          </div>

          <Link to="/catalogo" className="section-link">
            <span>Ver todo el catálogo</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {loadingCategories ? (
          <div className="card">
            <p style={{ margin: 0, color: 'var(--muted)' }}>Cargando categorías disponibles...</p>
          </div>
        ) : categoriesError ? (
          <div className="card">
            <p style={{ margin: '0 0 12px', color: 'var(--muted)' }}>{categoriesError}</p>
            <Link to="/catalogo" className="btn btn-soft">
              Ir al catálogo
            </Link>
          </div>
        ) : categories.length === 0 ? (
          <div className="card">
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              No hay categorías activas disponibles en este momento.
            </p>
          </div>
        ) : (
          <div className="home-categories-grid">
            {categories.map((cat) => {
              const subcategorias = cat.subcategorias ?? [];
              return (
                <article key={cat.id} className="card home-category-card">
                  <div className="home-category-head">
                    <span className="icon-circle icon-circle-lime">
                      <Tag size={16} />
                    </span>
                    <div>
                      <Link
                        to={`/catalogo?categoryId=${cat.id}`}
                        className="home-category-title"
                      >
                        {cat.nombre}
                      </Link>
                      <div className="home-category-meta">
                        {subcategorias.length > 0
                          ? `${subcategorias.length} ${subcategorias.length === 1 ? 'subcategoría' : 'subcategorías'}`
                          : 'Categoría principal'}
                      </div>
                    </div>
                  </div>

                  {subcategorias.length > 0 && (
                    <div className="home-subcat-list">
                      {subcategorias.map((sub) => (
                        <Link
                          key={sub.id}
                          to={`/catalogo?categoryId=${sub.id}`}
                          className="badge badge-neutral home-subcat-link"
                        >
                          {sub.nombre}
                        </Link>
                      ))}
                    </div>
                  )}

                  <Link
                    to={`/catalogo?categoryId=${cat.id}`}
                    className="home-category-cta"
                  >
                    <span>Explorar {cat.nombre}</span>
                    <ArrowRight size={14} />
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
