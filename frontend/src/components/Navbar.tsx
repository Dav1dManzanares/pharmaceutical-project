import { useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Percent,
  Search,
  ShieldPlus,
  ShoppingCart,
  User,
} from 'lucide-react';
import { getHomeRouteByRole, useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';
import { Rol } from '../types';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { selectedBranch } = useBranch();
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const query = searchTerm.trim();
    navigate(query ? `/catalogo?search=${encodeURIComponent(query)}` : '/catalogo');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isStaff = user && user.rol !== Rol.CLIENTE;

  return (
    <header className="store-nav">
      <Link to="/" className="brand-logo">
        <span className="brand-mark-icon">
          <ShieldPlus size={18} strokeWidth={2.5} />
        </span>
        <span>Farmacia La Bendición</span>
      </Link>

      <button
        type="button"
        className="nav-branch-btn"
        onClick={() => navigate('/sucursales')}
        title="Seleccionar sucursal"
      >
        <MapPin size={16} />
        <span>
          <span className="nav-branch-label">Sucursal</span>
          <span className="nav-branch-value">
            {selectedBranch ? selectedBranch.nombre : 'Elegir sede'}
          </span>
        </span>
      </button>

      <form className="nav-search" onSubmit={handleSearch}>
        <button type="submit" className="nav-search-btn" aria-label="Buscar medicamentos">
          <Search size={15} />
        </button>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar medicamentos o componentes..."
        />
      </form>

      <nav className="nav-links" aria-label="Navegación principal">
        <NavLink to="/catalogo" className="nav-link">
          Catálogo
        </NavLink>

        <NavLink to="/ofertas" className="nav-link nav-link-offers">
          <Percent size={14} />
          <span>Ofertas</span>
        </NavLink>

        {user?.rol === Rol.CLIENTE && (
          <>
            <NavLink to="/favoritos" className="nav-link" title="Mis Favoritos">
              <Heart size={15} />
            </NavLink>
            <NavLink to="/notificaciones" className="nav-link" title="Notificaciones">
              <Bell size={15} />
            </NavLink>
            <NavLink to="/pedidos" className="nav-link">
              Mis pedidos
            </NavLink>
          </>
        )}

        {!isStaff && (
          <NavLink to="/carrito" className="nav-link">
            <ShoppingCart size={15} />
            <span>Carrito</span>
          </NavLink>
        )}

        {isStaff && (
          <Link to={getHomeRouteByRole(user.rol)} className="btn btn-lime" style={{ padding: '7px 14px' }}>
            <LayoutDashboard size={14} />
            <span>Panel</span>
          </Link>
        )}

        {user ? (
          <div className="nav-user-pill">
            <User size={14} />
            <span>{user.nombre.split(' ')[0]}</span>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              style={{
                border: 0,
                background: 'none',
                cursor: 'pointer',
                color: 'var(--forest)',
                display: 'inline-grid',
                placeItems: 'center',
                padding: 2,
              }}
            >
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <Link to="/login" className="btn" style={{ padding: '8px 16px' }}>
            <User size={14} />
            <span>Iniciar sesión</span>
          </Link>
        )}
      </nav>
    </header>
  );
};
