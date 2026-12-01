import { Link } from 'react-router-dom';
import { ShieldPlus } from 'lucide-react';

export const Footer = () => {
  return (
    <footer className="store-footer">
      <div className="footer-inner-card">
        <div className="footer-col">
          <h4>Farmacia La Bendición</h4>
          <Link to="/">Inicio</Link>
          <Link to="/catalogo">Catálogo digital</Link>
          <Link to="/ofertas">Ofertas vigentes</Link>
          <Link to="/sucursales">Sucursales y horarios</Link>
        </div>

        <div className="footer-col">
          <h4>Mi cuenta</h4>
          <Link to="/login">Iniciar sesión</Link>
          <Link to="/registro">Crear cuenta</Link>
          <Link to="/pedidos">Mis pedidos</Link>
          <Link to="/favoritos">Mis favoritos</Link>
        </div>

        <div className="footer-col">
          <h4>Atención en farmacia</h4>
          <span>Retiro presencial en sucursal</span>
          <span>Pago presencial al retirar</span>
          <span>Plazo de retiro: 48 horas</span>
          <span>Medicamentos con receta: solo en farmacia</span>
        </div>

        <div className="footer-col">
          <h4>Información</h4>
          <span>Precios finales (IVA incluido)</span>
          <span>Comprobante de pedido sin valor fiscal</span>
          <span>Stock en tiempo real por sucursal</span>
        </div>
      </div>

      <div className="footer-brand-mark">
        <ShieldPlus size={44} strokeWidth={2.5} />
        <span>Farmacia La Bendición</span>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Farmacia La Bendición — Todos los derechos reservados.</span>
        <span>Farmacia La Bendición · Atención en sucursal</span>
      </div>
    </footer>
  );
};
