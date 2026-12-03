# Plan de Trabajo — Parte 1 (Base inicial y Sprint 1)

**Equipo:**
- **Fullstack 1:** Jefferson
- **Fullstack 2:** Orlin
- **Fullstack 3:** Adonay
- **Frontend 1:** Elvin
- **Frontend 2:** Carlos

**Reglas rápidas:**
- Todas las ramas `feature/*` salen de `develop` y regresan a `develop` mediante PR revisado.
- Si trabajan 2 personas en la misma rama, hacer siempre `git pull` antes de `git push`.
- En ramas compartidas, Backend sube primero los endpoints a esa rama y Frontend se conecta directo a MongoDB real *(usando los datos del `seed.ts`)*.

---

## Base inicial — Ya hecha por Jefferson en `main` y `develop` (`v0.1.0`)

**Responsable:** Jefferson *(trabajo previo subido directo a `main` y copiado a `develop` antes del Sprint 1)*

### Qué ya estará funcionando
- Conexión a MongoDB y los 14 modelos Mongoose listos.
- Script `seed.ts` con 2 sucursales, 4 usuarios (1 por rol), categorías y ~10 productos.
- Enrutamiento base del backend y frontend conectado.
- Middlewares de sesión, roles y manejo de errores configurados.
- Layouts, `Navbar`, `Footer`, `ProtectedRoute`, contextos y tipos DTO base.
- **HU-01 (#11) — Como visitante, quiero crear una cuenta ingresando mis datos para gestionar mis compras y acceder a servicios.**
  - Validación de correo único y contraseña (mín. 8 caracteres con letra y número, cifrada con hash).
  - Cuenta inicial `PENDIENTE_CONFIRMACION` y enlace de confirmación de 24 h (un solo uso) con opción de reenvío si vence o fue usado.
- **HU-02 (#5) — Como usuario (cliente, empleado, propietario o administrador), quiero iniciar y cerrar sesión de forma segura para acceder a las funciones correspondientes a mi rol.**
  - Validación de cuenta `ACTIVA`, bloqueo de 30 min tras 5 intentos fallidos con aviso por correo electrónico.
  - Token JWT de 2 h o 30 días ("Mantener sesión"), logout invalidando token y redirección/permisos para los 4 roles.
- Cerrar los issues iniciales en el commit a `main` (`Closes #11, Closes #5`).

### Archivos ya completados

**Backend:**
- `backend/src/server.ts`
- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/config/db.ts`
- `backend/src/config/seed.ts`
- `backend/src/types/enums.ts`
- `backend/src/models/` *(los 14 modelos)*
- `backend/src/middlewares/auth.middleware.ts`
- `backend/src/middlewares/roles.middleware.ts`
- `backend/src/middlewares/error.middleware.ts`
- `backend/src/utils/jwt.ts`
- `backend/src/utils/mailer.ts`
- `backend/src/routes/auth.routes.ts`
- `backend/src/controllers/auth.controller.ts`
- `backend/src/services/auth.service.ts`

**Frontend:**
- `frontend/src/main.tsx`
- `frontend/src/App.tsx`
- `frontend/src/index.css`
- `frontend/src/types/index.ts`
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/context/BranchContext.tsx`
- `frontend/src/layouts/StoreLayout.tsx`
- `frontend/src/layouts/PanelLayout.tsx`
- `frontend/src/components/Navbar.tsx`
- `frontend/src/components/Footer.tsx`
- `frontend/src/components/ProtectedRoute.tsx`
- `frontend/src/components/ProductCard.tsx`
- `frontend/src/api/http.ts`
- `frontend/src/api/auth.api.ts`
- `frontend/src/pages/auth/LoginPage.tsx`
- `frontend/src/pages/auth/RegisterPage.tsx`
- `frontend/src/pages/auth/VerifyEmailPage.tsx`

### Resultado ya disponible para el equipo
- Todos clonan el repo, cambian a `develop` y ejecutan `npm run seed`.
- Ya pueden iniciar y cerrar sesión con cualquiera de los 4 roles y empezar directo en su rama.

### Guía rápida de la base disponible *(para todo el equipo)*

**Cuentas de prueba creadas por `npm run seed` *(contraseña común: `Prueba123`)*:**
- `admin@farmacia.local` → `ADMIN_SISTEMA`
- `propietario@farmacia.local` → `PROPIETARIO`
- `empleado@farmacia.local` → `EMPLEADO` *(código `EMP-001`, asignado a Sucursal Centro)*
- `cliente@farmacia.local` → `CLIENTE`

**Backend *(reutilizar en lugar de duplicar)*:**
- Proteger rutas con `requireAuth` (`middlewares/auth.middleware.ts`) y `requireRole(Rol.X)` (`middlewares/roles.middleware.ts`).
- `req.user` ya expone: `id`, `nombre`, `correo`, `telefono`, `rol`, `estado`, `sucursalId` y `codigoEmpleado`.
- Para errores controlados en servicios, lanzar `new AppError('Mensaje claro', statusCode)` (`middlewares/error.middleware.ts`) y delegar con `next(err)`.
- El `errorMiddleware` también formatea automáticamente errores de `Zod` (`400`) y llaves duplicadas de MongoDB (`409`).
- Los 7 prefijos ya están montados en `app.ts`: `/api/auth`, `/api/admin`, `/api/catalog`, `/api/cart`, `/api/orders`, `/api/inventory` y `/api/reports`.

**Frontend *(mantener consistencia visual y técnica)*:**
- Usar siempre `http` y `getApiErrorMessage(err)` desde `frontend/src/api/http.ts` *(adjunta el JWT automáticamente; evitar `fetch` suelto)*.
- Consumir la sesión con `useAuth()` (`context/AuthContext.tsx`) y la sede activa con `useBranch()` (`context/BranchContext.tsx`).
- Reutilizar los DTOs y enumeraciones de `frontend/src/types/index.ts`.
- Respetar el sistema de diseño de `frontend/src/index.css` (`.btn`, `.btn-lime`, `.btn-ghost`, `.btn-soft`, `.btn-danger`, `.card`, `.badge-*`, `.alert-*`, `.input-control`, `.form-grid`, `.page-header`).
- Usar iconos únicamente de `lucide-react` y **cero emojis** en la interfaz.

---

## Rama: `feature/admin-usuarios-sucursales`

**PR a `develop` con:** `Closes #26`

### HU-26 (#26) — Como administrador del sistema, quiero gestionar cuentas internas, roles y sucursales para controlar el acceso y la configuración operativa de la plataforma.

**Responsable:** Jefferson (Fullstack)

**Qué hará:**
- Crear endpoints CRUD restringidos solo al rol `Administrador del sistema`:
  - `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id/status`
  - `GET /api/admin/branches`, `POST /api/admin/branches`, `PATCH /api/admin/branches/:id`
- Permitir crear cuentas de `Empleado` (vinculado a 1 sucursal obligatoria) y `Propietario`.
- Permitir activar o desactivar cuentas (`ACTIVA` / `DESACTIVADA`).
- Permitir crear y editar sucursales (dirección, ubicación/zona, teléfono y horarios incluidos festivos).
- Construir las pantallas de administración conectadas a `admin.api.ts`.

**Archivos:**
- `backend/src/routes/admin.routes.ts`
- `backend/src/controllers/admin.controller.ts`
- `backend/src/services/admin.service.ts`
- `frontend/src/api/admin.api.ts`
- `frontend/src/pages/admin/UsersAdminPage.tsx`
- `frontend/src/pages/admin/BranchesAdminPage.tsx`

**Resultado final:**
- El administrador crea empleados con sucursal y propietarios, activa/desactiva cuentas y gestiona sucursales.
- Una cuenta desactivada no puede iniciar sesión; otros roles no tienen acceso a este módulo.

---

## Rama: `feature/catalogo`

**PR a `develop` con:** `Closes #16, Closes #13, Closes #3, Closes #17, Closes #6`

### HU-04 (#16) — Como cliente, quiero consultar ubicación y horarios para saber cuándo visitar la farmacia.

**Responsables:** Orlin (Backend) · Elvin (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/branches` devolviendo todas las sucursales.
- Incluir dirección exacta, teléfono y horarios actualizados (incluidos días festivos).

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint devuelve las sucursales reales desde MongoDB con dirección, teléfono y horarios completos.

#### Elvin — Frontend

**Qué hará:**
- Construir la vista de sucursales conectada a `catalog.api.ts`.
- Mostrar dirección exacta, teléfono y horarios (incluidos festivos) de cada sede.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/BranchesPage.tsx`

**Resultado final:**
- El cliente consulta todas las sucursales con su dirección, teléfono y horarios actualizados.

---

### HU-05 (#13) — Como cliente, quiero seleccionar una sucursal y consultar sus productos disponibles para verificar existencias.

**Responsables:** Orlin (Backend) · Elvin (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/products?branchId=&onlyAvailable=`.
- Calcular `disponible = cantidad - reservada` por sucursal.
- Devolver estado de stock (`Disponible`, `Pocas unidades` o `Agotado`).
- Soportar el filtro `onlyAvailable=true` para listar solo con stock.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint responde con el disponible calculado y estado correcto según la sucursal elegida.

#### Elvin — Frontend

**Qué hará:**
- Conectar el selector de sucursal con `BranchContext` *(aprovechando también el botón "Elegir sede" ya incluido en `Navbar.tsx`)*.
- Mostrar estado de disponibilidad en `ProductCard.tsx`.
- Mostrar etiqueta visible "Venta con Receta" en `ProductCard.tsx` cuando `condicionVenta === 'REQUIERE_RECETA'` *(cubre la parte de tarjeta de `HU-09`)*.
- Agregar filtro opcional "Solo disponibles".

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/components/Navbar.tsx`
- `frontend/src/components/ProductCard.tsx`
- `frontend/src/pages/catalog/CatalogPage.tsx`

**Resultado final:**
- Al cambiar de sucursal el catálogo actualiza existencias y estados, el filtro "Solo disponibles" funciona y las tarjetas muestran la etiqueta de receta cuando corresponde.

---

### HU-06 (#3) — Como cliente, quiero buscar un medicamento por su nombre o componente activo para encontrarlo fácilmente y consultar su información.

**Responsables:** Orlin (Backend) · Elvin (Frontend)

#### Orlin — Backend

**Qué hará:**
- Agregar parámetro `search` en `GET /api/catalog/products` para buscar por nombre o componente activo.
- Admitir coincidencias parciales y aproximadas.
- Devolver sugerencias de autocompletado cuando se reciban 3 o más caracteres.
- Incluir precio vigente, disponibilidad en la sucursal y condición de venta en cada resultado.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- Buscar por nombre o componente devuelve los medicamentos coincidentes con precio, stock y receta, o lista vacía si no hay coincidencias.

#### Elvin — Frontend

**Qué hará:**
- Construir la barra de búsqueda en `CatalogPage.tsx` con sugerencias a partir de 3 caracteres.
- Leer el parámetro `?search=` de la URL para conectar automáticamente con el buscador global de `Navbar.tsx`.
- Validar criterios inválidos y conectar la búsqueda con `catalog.api.ts`.
- Mostrar mensaje "Sin resultados" con sugerencia cuando no haya coincidencias.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/CatalogPage.tsx`

**Resultado final:**
- Al escribir 3+ letras (desde `CatalogPage` o desde `Navbar`) aparecen sugerencias; los resultados muestran precio, stock y receta, o "Sin resultados" si nada coincide.

---

### HU-07 (#17) — Como cliente, quiero buscar productos por categoría para encontrar fácilmente lo relacionado a mi necesidad.

**Responsables:** Jefferson (Backend) · Elvin (Frontend)

#### Jefferson — Backend

**Qué hará:**
- Crear `GET /api/catalog/categories` devolviendo categorías con sus subcategorías.
- Agregar filtro `categoryId` en `GET /api/catalog/products`.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint entrega el árbol de categorías/subcategorías y filtra los productos según la categoría elegida.

#### Elvin — Frontend

**Qué hará:**
- Construir menú lateral o superior con categorías y subcategorías.
- Conectar la selección al filtro de productos del catálogo.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/HomePage.tsx`
- `frontend/src/pages/catalog/CatalogPage.tsx`

**Resultado final:**
- El cliente navega por categorías y subcategorías y ve los productos filtrados al instante.

---

### HU-10 (#6) — Como cliente, quiero que el sistema tenga filtros para productos para filtrar por precios y ver de una forma rápida los precios.

**Responsables:** Jefferson (Backend) · Elvin (Frontend)

#### Jefferson — Backend

**Qué hará:**
- Agregar parámetros `minPrice`, `maxPrice` y `sort` (`price_asc` / `price_desc`) a `GET /api/catalog/products`.
- Validar que `minPrice <= maxPrice` y rechazar rangos inválidos.

**Archivos:**
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint filtra por rango de precios, ordena ascendente/descendente y rechaza cuando el mínimo supera al máximo.

#### Elvin — Frontend

**Qué hará:**
- Agregar campos de precio mínimo y máximo validando `mínimo <= máximo` con aviso de error.
- Agregar botón para ordenar de "Menor a Mayor" y viceversa en tiempo real.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/CatalogPage.tsx`

**Resultado final:**
- El rango y orden de precios actualizan los resultados en tiempo real y avisan si el rango es inválido.

---

## Rama: `feature/detalle-carrito`

**PR a `develop` con:** `Closes #9, Closes #15, Closes #18`
*Nota para Jefferson: hacer primero `HU-16` en `cart.*`; luego, cuando `feature/catalogo` ya esté en `develop`, hacer `git merge origin/develop` y completar `HU-08` y `HU-09` en `catalog.*`.*

### HU-16 (#9) — Como cliente registrado, quiero agregar medicamentos de venta libre a un carrito de compras para revisar el resumen y el monto total antes de confirmar mi pedido.

**Responsables:** Jefferson (Backend) · Carlos (Frontend)

#### Jefferson — Backend

**Qué hará:**
- Crear `GET /api/cart` para consultar el carrito del usuario.
- Crear `POST /api/cart/items` y `PATCH /api/cart/items/:productId` para agregar y ajustar cantidades.
- Crear `DELETE /api/cart/items/:productId` y `POST /api/cart/revalidate`.
- Exigir sesión iniciada y ligar el carrito a 1 sola sucursal.
- Rechazar productos que requieran receta.
- Validar cantidad entera `>= 1` y `<= disponible`.
- Calcular subtotales y total final (IVA incluido, sin desglose de impuestos).

**Archivos:**
- `backend/src/routes/cart.routes.ts`
- `backend/src/controllers/cart.controller.ts`
- `backend/src/services/cart.service.ts`

**Resultado final:**
- Solo clientes autenticados manipulan su carrito.
- Si falta stock o el producto requiere receta, el backend rechaza la operación sin modificar el carrito.

#### Carlos — Frontend

**Qué hará:**
- Conectar el botón "Agregar al carrito" en `ProductDetailPage.tsx` hacia `POST /api/cart/items` *(pidiendo iniciar sesión si es visitante)*.
- Construir `CartPage.tsx` conectada a `cart.api.ts`.
- Agregar controles para aumentar, disminuir y eliminar productos.
- Mostrar subtotales por línea y total final (sin desglose de impuestos).
- Mostrar alerta si no alcanza el stock disponible.
- Escuchar cambios de sucursal en `BranchContext`, llamar a `POST /api/cart/revalidate` y marcar los ítems que deban ajustarse *(completa la revalidación de `HU-05`)*.
- Incluir botón para continuar a confirmar pedido (`HU-22`).

**Archivos:**
- `frontend/src/api/cart.api.ts`
- `frontend/src/pages/cart/CartPage.tsx`
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- El cliente agrega productos de venta libre desde el detalle, ve su carrito, cambia cantidades con el total actualizado al instante, recibe alerta si supera el stock y ve marcados los ítems a ajustar si cambia de sucursal.

---

### HU-08 (#15) — Como cliente, quiero ver información detallada de un producto para conocer sus características.

**Responsables:** Jefferson (Backend) · Carlos (Frontend)

#### Jefferson — Backend

**Qué hará:**
- Crear `GET /api/catalog/products/:id?branchId=` con ficha técnica completa, galería, precio final y stock.
- Registrar automáticamente un `EventoConsulta` (producto, sucursal, fecha y hora) en cada apertura.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint devuelve la ficha completa del producto y guarda el registro en `EventoConsulta`.

#### Carlos — Frontend

**Qué hará:**
- Construir `ProductDetailPage.tsx` mostrando descripción, componentes activos, modo de uso, contraindicaciones, gramaje, precio vigente y stock en sucursal.
- Agregar galería de imágenes (frente y reverso del empaque).

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- Al abrir cualquier producto se muestran todos sus datos técnicos, precio, stock y galería de imágenes.

---

### HU-09 (#18) — Como cliente, quiero consultar si un medicamento requiere receta para saber si debo comprarlo presencialmente en la farmacia.

**Responsables:** Jefferson (Backend) · Carlos (Frontend)

#### Jefferson — Backend

**Qué hará:**
- Incluir `condicionVenta` en los endpoints de catálogo y detalle.
- Confirmar que el servidor rechaza cualquier petición de carrito con producto `REQUIERE_RECETA`.

**Archivos:**
- `backend/src/services/catalog.service.ts`
- `backend/src/services/cart.service.ts`

**Resultado final:**
- Cualquier intento directo a la API de agregar un medicamento con receta devuelve error y no altera el carrito.

#### Carlos — Frontend

**Qué hará:**
- Mostrar la etiqueta visible "Venta con Receta" en `ProductDetailPage.tsx` *(la etiqueta en `ProductCard.tsx` ya queda hecha por Elvin en `feature/catalogo`)*.
- Deshabilitar el botón "Agregar al carrito" en productos con receta.
- Mostrar el aviso "Disponible solo en farmacia presentando receta médica".

**Archivos:**
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- Los medicamentos con receta muestran su etiqueta y aviso claros en tarjeta y detalle, con el botón de carrito deshabilitado.

---

## Rama: `feature/productos-stock`

**PR a `develop` con:** `Closes #21, Closes #24`

### HU-21 (#21) — Como propietario, quiero registrar, editar y publicar productos en el catálogo para mantener actualizada la oferta de la farmacia.

**Responsable:** Adonay (Fullstack)

**Qué hará:**
- Crear endpoints CRUD de productos restringidos al rol `Propietario`:
  - `GET /api/inventory/products`, `POST /api/inventory/products`, `PUT /api/inventory/products/:id`, `PATCH /api/inventory/products/:id/status`
- Validar campos obligatorios y rechazar duplicados por nombre + presentación/gramaje.
- Soportar estados borrador, publicado y desactivado.
- Incluir campo opcional de URLs de imágenes (frente y reverso) para alimentar la galería de `HU-08`.
- Configurar existencias y umbral mínimo por sucursal.
- Construir `ProductsManagePage.tsx` conectada a `inventory.api.ts`.

**Archivos:**
- `backend/src/routes/inventory.routes.ts`
- `backend/src/controllers/inventory.controller.ts`
- `backend/src/services/inventory.service.ts`
- `frontend/src/api/inventory.api.ts`
- `frontend/src/pages/inventory/ProductsManagePage.tsx`

**Resultado final:**
- El propietario crea, edita, guarda como borrador, publica y desactiva productos desde el panel.
- Si intenta duplicar nombre + gramaje se rechaza; otros roles no tienen acceso.

---

### HU-24 (#24) — Como empleado, quiero registrar entradas y ajustes de existencias en mi sucursal para mantener actualizado el inventario en tiempo real.

**Responsable:** Adonay (Fullstack)

**Qué hará:**
- Crear endpoints filtrados únicamente a la sucursal del empleado autenticado:
  - `GET /api/inventory/stock`, `POST /api/inventory/stock/movements`, `GET /api/inventory/stock/movements`
- Permitir registrar entradas y ajustes con tipo, cantidad y motivo obligatorio.
- Impedir que la existencia quede menor a la cantidad reservada.
- Guardar cada cambio en `MovimientoInventario` y recalcular `disponible = cantidad - reservada`.
- Construir `StockManagePage.tsx` conectada a `inventory.api.ts`.

**Archivos:**
- `backend/src/routes/inventory.routes.ts`
- `backend/src/controllers/inventory.controller.ts`
- `backend/src/services/inventory.service.ts`
- `frontend/src/api/inventory.api.ts`
- `frontend/src/pages/inventory/StockManagePage.tsx`

**Resultado final:**
- El empleado ve solo su sucursal, registra entradas/ajustes con motivo y el stock disponible se actualiza en tiempo real sin bajar de lo reservado.

---

## Cierre de Parte 1 (`v0.2.0`)
- Revisar y fusionar las 4 ramas en `develop`.
- Abrir PR `develop → main` y publicar Release **`v0.2.0`**.
