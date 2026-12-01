import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getHomeRouteByRole, useAuth } from '../context/AuthContext';
import type { Rol } from '../types';

interface ProtectedRouteProps {
  allowedRoles?: Rol[];
}

export const ProtectedRoute = ({ allowedRoles }: ProtectedRouteProps) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="wrap" style={{ paddingTop: 48, textAlign: 'center', color: 'var(--muted)' }}>
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.rol)) {
    return <Navigate to={getHomeRouteByRole(user.rol)} replace />;
  }

  return <Outlet />;
};
