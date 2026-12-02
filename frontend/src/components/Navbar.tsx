import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Percent,
  RefreshCw,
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
  const {
    selectedBranch,
    setSelectedBranch,
    branches,
    branchesLoading,
    branchesError,
    refreshBranches,
    cartRevalidationNotice,
  } = useBranch();
  const [searchTerm, setSearchTerm] = useState('');
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!branchMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setBranchMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBranchMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [branchMenuOpen]);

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
  const cartAdjustments = cartRevalidationNotice?.adjustedCount ?? 0;

  return (
    <header className="store-nav">
      <Link to="/" className="brand-logo">
        <span className="brand-mark-icon">
          <ShieldPlus size={18} strokeWidth={2.5} />
        </span>
        <span>Farmacia La Bendición</span>
      </Link>

      <div className="nav-branch-wrapper" ref={branchMenuRef}>
        <button
          type="button"
          className="nav-branch-btn"
          onClick={() => setBranchMenuOpen((prev) => !prev)}
          aria-expanded={branchMenuOpen}
          aria-haspopup="listbox"
          title="Seleccionar sucursal"
        >
          <MapPin size={16} />
          <span>
            <span className="nav-branch-label">Sucursal</span>
            <span className="nav-branch-value">
              {selectedBranch ? selectedBranch.nombre : 'Elegir sede'}
            </span>
          </span>
          <ChevronDown
            size={14}
            style={{
              transition: 'transform 0.14s ease',
              transform: branchMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            }}
          />
        </button>

        {branchMenuOpen && (
          <div className="nav-branch-dropdown" role="listbox" aria-label="Sucursales disponibles">
            <div className="nav-branch-dropdown-head">
              <span>Selecciona una sucursal</span>
              {branchesError && (
                <button
                  type="button"
                  className="nav-branch-retry"
                  onClick={() => void refreshBranches()}
                >
                  <RefreshCw size={12} />
                  <span>Reintentar</span>
                </button>
              )}
            </div>

            {branchesLoading ? (
              <div className="nav-branch-empty">Cargando sucursales...</div>
            ) : branchesError ? (
              <div className="nav-branch-empty" style={{ color: 'var(--danger-text)' }}>
                {branchesError}
              </div>
            ) : branches.length === 0 ? (
              <div className="nav-branch-empty">No hay sucursales activas disponibles.</div>
            ) : (
              <div className="nav-branch-list">
                {branches.map((branch) => {
                  const isSelected = selectedBranch?.id === branch.id;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`nav-branch-option${isSelected ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedBranch(branch);
                        setBranchMenuOpen(false);
                      }}
                    >
                      <div className="nav-branch-option-main">
                        <span className="nav-branch-option-title">{branch.nombre}</span>
                        <span className="nav-branch-option-meta">
                          {branch.municipio} · {branch.direccion}
                        </span>
                      </div>

                      <div className="nav-branch-option-side">
                        {branch.abierta !== null && branch.abierta !== undefined && (
                          <span
                            className={`badge ${branch.abierta ? 'badge-lime' : 'badge-neutral'}`}
                            style={{ fontSize: 10, padding: '2px 8px' }}
                          >
                            {branch.abierta ? 'Abierta' : 'Cerrada'}
                          </span>
                        )}
                        {isSelected && <Check size={15} color="var(--forest)" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="nav-branch-dropdown-foot">
              <Link
                to="/sucursales"
                className="link-accent"
                style={{ fontSize: 12 }}
                onClick={() => setBranchMenuOpen(false)}
              >
                Ver ubicaciones y horarios →
              </Link>
            </div>
          </div>
        )}
      </div>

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
            {cartAdjustments > 0 && (
              <span
                className="badge badge-danger"
                style={{ padding: '1px 7px', fontSize: 10 }}
                title="Hay productos en tu carrito que requieren ajuste de cantidad"
              >
                {cartAdjustments}
              </span>
            )}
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
