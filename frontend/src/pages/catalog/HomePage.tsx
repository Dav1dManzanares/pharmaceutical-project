import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardCheck, MapPin, ShieldCheck, Store } from 'lucide-react';

export const HomePage = () => {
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
        <div className="placeholder-box">
          <span className="badge badge-yellow">Próximamente</span>
          <h2>Categorías y ofertas destacadas</h2>
          <p>
            Esta sección se encuentra en desarrollo. Muy pronto podrás explorar aquí las categorías
            principales y las ofertas vigentes.
          </p>
        </div>
      </section>
    </div>
  );
};
