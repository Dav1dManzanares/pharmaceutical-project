import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { BranchProvider } from './context/BranchContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { PanelLayout } from './layouts/PanelLayout';
import { StoreLayout } from './layouts/StoreLayout';
import { BranchesAdminPage } from './pages/admin/BranchesAdminPage';
import { UsersAdminPage } from './pages/admin/UsersAdminPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { CartPage } from './pages/cart/CartPage';
import { OrderReceiptPage } from './pages/cart/OrderReceiptPage';
import { BranchesPage } from './pages/catalog/BranchesPage';
import { CatalogPage } from './pages/catalog/CatalogPage';
import { HomePage } from './pages/catalog/HomePage';
import { OffersPage } from './pages/catalog/OffersPage';
import { ProductsManagePage } from './pages/inventory/ProductsManagePage';
import { PromotionsManagePage } from './pages/inventory/PromotionsManagePage';
import { ReportsPage } from './pages/inventory/ReportsPage';
import { StockAlertsPage } from './pages/inventory/StockAlertsPage';
import { StockManagePage } from './pages/inventory/StockManagePage';
import { MyOrdersPage } from './pages/my-orders/MyOrdersPage';
import { NotificationsPage } from './pages/my-orders/NotificationsPage';
import { FavoritesPage } from './pages/product/FavoritesPage';
import { ProductDetailPage } from './pages/product/ProductDetailPage';
import { StaffOrdersPage } from './pages/staff-orders/StaffOrdersPage';
import { Rol } from './types';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BranchProvider>
          <FavoritesProvider>
            <Routes>
            {/* Tienda pública y vistas del cliente */}
            <Route element={<StoreLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalogo" element={<CatalogPage />} />
              <Route path="/ofertas" element={<OffersPage />} />
              <Route path="/sucursales" element={<BranchesPage />} />
              <Route path="/producto/:id" element={<ProductDetailPage />} />

              <Route path="/login" element={<LoginPage />} />
              <Route path="/registro" element={<RegisterPage />} />
              <Route path="/verificar-correo/:token" element={<VerifyEmailPage />} />
              <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />

              {/* Rutas protegidas para Cliente */}
              <Route element={<ProtectedRoute allowedRoles={[Rol.CLIENTE]} />}>
                <Route path="/favoritos" element={<FavoritesPage />} />
                <Route path="/carrito" element={<CartPage />} />
                <Route path="/pedidos" element={<MyOrdersPage />} />
                <Route path="/pedidos/:id/comprobante" element={<OrderReceiptPage />} />
                <Route path="/notificaciones" element={<NotificationsPage />} />
              </Route>
            </Route>

            {/* Panel interno — Empleado */}
            <Route element={<ProtectedRoute allowedRoles={[Rol.EMPLEADO]} />}>
              <Route element={<PanelLayout />}>
                <Route path="/panel/pedidos" element={<StaffOrdersPage />} />
                <Route path="/panel/existencias" element={<StockManagePage />} />
                <Route path="/panel/alertas" element={<StockAlertsPage />} />
              </Route>
            </Route>

            {/* Panel interno — Propietario y Administrador */}
            <Route element={<ProtectedRoute allowedRoles={[Rol.PROPIETARIO, Rol.ADMIN_SISTEMA]} />}>
              <Route element={<PanelLayout />}>
                <Route path="/panel/productos" element={<ProductsManagePage />} />
                <Route path="/panel/promociones" element={<PromotionsManagePage />} />
                <Route path="/panel/reportes" element={<ReportsPage />} />
              </Route>
            </Route>

            {/* Panel interno — Administrador del sistema */}
            <Route element={<ProtectedRoute allowedRoles={[Rol.ADMIN_SISTEMA]} />}>
              <Route element={<PanelLayout />}>
                <Route path="/panel/usuarios" element={<UsersAdminPage />} />
                <Route path="/panel/sucursales" element={<BranchesAdminPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </FavoritesProvider>
        </BranchProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
