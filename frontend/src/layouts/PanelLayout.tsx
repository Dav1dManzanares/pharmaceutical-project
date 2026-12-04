import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  LogOut,
  Package,
  Percent,
  ShieldPlus,
  Store,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Rol } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Package;
}

const getRoleNavItems = (rol: Rol): NavItem[] => {
  switch (rol) {
    case Rol.EMPLEADO:
      return [
        { to: '/panel/pedidos', label: 'Pedidos de sucursal', icon: ClipboardList },
        { to: '/panel/existencias', label: 'Existencias', icon: Boxes },
        { to: '/panel/alertas', label: 'Alertas de stock', icon: AlertTriangle },
      ];
    case Rol.PROPIETARIO:
      return [
        { to: '/panel/productos', label: 'Productos', icon: Package },
        { to: '/panel/promociones', label: 'Promociones', icon: Percent },
        { to: '/panel/reportes', label: 'Reportes Top 10', icon: BarChart3 },
      ];
    case Rol.ADMIN_SISTEMA:
      return [
        { to: '/panel/usuarios', label: 'Usuarios y roles', icon: Users },
        { to: '/panel/sucursales', label: 'Sucursales', icon: Building2 },
        { to: '/panel/productos', label: 'Productos', icon: Package },
        { to: '/panel/promociones', label: 'Promociones', icon: Percent },
        { to: '/panel/reportes', label: 'Reportes Top 10', icon: BarChart3 },
      ];
    default:
      return [];
  }
};

const ROLE_LABELS: Record<Rol, string> = {
  [Rol.CLIENTE]: 'Cliente',
  [Rol.EMPLEADO]: 'Empleado',
  [Rol.PROPIETARIO]: 'Propietario',
  [Rol.ADMIN_SISTEMA]: 'Administrador',
};

export const PanelLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const navItems = getRoleNavItems(user.rol);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="panel-shell">
      <aside className="panel-sidebar">
        <div className="panel-brand">
          <span className="brand-mark-icon">
            <ShieldPlus size={18} strokeWidth={2.5} />
          </span>
          <span>La Bendición</span>
        </div>

        <div>
          <span className="badge badge-lime">{ROLE_LABELS[user.rol]}</span>
          <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#ffffff' }}>
            {user.nombre}
          </div>
          <div style={{ fontSize: 11, color: '#b7cbb0' }}>{user.correo}</div>
        </div>

        <nav className="panel-nav" aria-label="Menú del panel interno">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `panel-nav-link${isActive ? ' active' : ''}`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="panel-sidebar-footer">
          <Link to="/" className="panel-nav-link">
            <Store size={16} />
            <span>Ir a la tienda</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="panel-nav-link"
            style={{ background: 'none', border: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <LogOut size={16} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <main className="panel-main">
        <Outlet />
      </main>
    </div>
  );
};
