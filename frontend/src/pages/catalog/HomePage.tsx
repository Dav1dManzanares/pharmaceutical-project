import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
  Store,
  Tag,
} from 'lucide-react';
import { getCatalogCategoriesRequest } from '../../api/catalog.api';
import { getApiErrorMessage } from '../../api/http';
import type { CategoryDTO } from '../../types';

export const HomePage = () => {
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loadingCategories, setLoadingCategories] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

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
