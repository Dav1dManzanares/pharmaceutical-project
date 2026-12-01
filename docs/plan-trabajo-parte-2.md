# Plan de Trabajo — Parte 2 (Sprint 2: Pedidos, Alertas y Ofertas)

**Prerrequisito:** Parte 1 cerrada en `develop` (`v0.2.0`).
**Regla:** todas las ramas salen de `develop` y regresan por PR revisado (`git pull` antes de `git push` en ramas compartidas).

---

## Rama: `feature/recuperar-password`

**PR a `develop` con:** `Closes #10`

### HU-03 (#10) — Como usuario registrado, quiero solicitar un código de restablecimiento a mi correo para recuperar el acceso a mi cuenta.

**Responsable:** Jefferson (Fullstack)

**Qué hará:**
- Crear `POST /api/auth/forgot-password` devolviendo siempre una respuesta neutra.
- Enviar código de 6 dígitos (y enlace) válido por 30 minutos y de un solo uso si el correo existe.
- Crear `POST /api/auth/reset-password` para guardar nueva contraseña (mín. 8 caracteres con letra y número).
- Marcar el código como usado, desbloquear la cuenta e invalidar sesiones abiertas.
- Construir `ForgotPasswordPage.tsx` conectada a `auth.api.ts`.

**Archivos:**
- `backend/src/routes/auth.routes.ts`
- `backend/src/controllers/auth.controller.ts`
- `backend/src/services/auth.service.ts`
- `frontend/src/api/auth.api.ts`
- `frontend/src/pages/auth/ForgotPasswordPage.tsx`

**Resultado final:**
- El usuario solicita el código viendo siempre mensaje neutro, cambia su contraseña con el código vigente y recupera el acceso incluso si su cuenta estaba bloqueada.

---

## Rama: `feature/ofertas-sucursales`

**PR a `develop` con:** `Closes #14, Closes #1`

### HU-11 (#14) — Como cliente, quiero consultar las ofertas vigentes para aprovechar descuentos.

**Responsables:** Orlin (Backend) · Elvin (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/offers?branchId=` filtrando solo promociones vigentes a la fecha actual.
- Devolver precio regular, precio promocional y porcentaje de ahorro calculado.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint devuelve únicamente productos con promociones activas y su porcentaje de descuento.

#### Elvin — Frontend

**Qué hará:**
- Agregar sección destacada de "Ofertas" en `HomePage.tsx`.
- Construir `OffersPage.tsx` conectada a `catalog.api.ts`.
- Mostrar precio anterior tachado, nuevo precio y etiqueta de ahorro *(ej. `-20%`)*.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/HomePage.tsx`
- `frontend/src/pages/catalog/OffersPage.tsx`

**Resultado final:**
- El cliente visualiza las ofertas vigentes en el inicio y en la página de ofertas con precio tachado y porcentaje de descuento.

---

### HU-15 (#1) — Como cliente, quiero seleccionar la sucursal más cercana con existencias de mi producto para ahorrar tiempo de traslado y asegurar disponibilidad antes de asistir.

**Responsables:** Orlin (Backend) · Elvin (Frontend — Sucursales) · Carlos (Frontend — Detalle de producto)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/branches/nearest?lat=&lng=&zone=&productId=`.
- Ordenar sucursales por distancia o coincidencia de zona/municipio.
- Devolver dirección, horario, si está abierta/cerrada y disponibilidad del producto.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint devuelve las sucursales ordenadas por cercanía con su estado de apertura y stock del producto consultado.

#### Elvin — Frontend (Sucursales)

**Qué hará:**
- Agregar botón para usar la ubicación del dispositivo y campo manual de zona/municipio en `BranchesPage.tsx`.
- Mostrar el listado ordenado por distancia con estado abierta/cerrada y disponibilidad.
- Permitir cambiar la sucursal seleccionada en `BranchContext`.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/catalog/BranchesPage.tsx`
- `frontend/src/context/BranchContext.tsx`

**Resultado final:**
- El cliente ubica la sede más cercana con stock por GPS o zona manual y puede cambiar a esa sucursal desde la página de sucursales.

#### Carlos — Frontend (Detalle de producto)

**Qué hará:**
- Mostrar en `ProductDetailPage.tsx` la lista de otras sucursales con existencias del producto *(especialmente cuando esté agotado en la sucursal actual)*.
- Permitir cambiar directamente a una de esas sucursales en `BranchContext` *(disparando la revalidación del carrito si aplica)*.

**Archivos:**
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- Desde el detalle de un producto (sobre todo si está agotado), el cliente ve en qué otras sucursales cercanas hay existencias y puede cambiar a esa sede con un clic.

---

## Rama: `feature/pedidos-notificaciones`

**PR a `develop` con:** `Closes #22, Closes #4, Closes #12, Closes #23`

### HU-22 (#22) — Como cliente registrado, quiero confirmar mi pedido desde el carrito y recibir un comprobante de pedido para retirar y pagar mis productos en la sucursal.

**Responsables:** Orlin (Backend) · Carlos (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `POST /api/orders` revalidando stock de todos los ítems del carrito.
- Si falta stock en algún ítem, rechazar indicando exactamente cuáles ajustar sin crear pedido.
- Si alcanza, crear pedido `Pendiente` con precios vigentes, reservar cantidades, vaciar carrito y generar comprobante sin valor fiscal.
- Crear `POST /api/orders/:id/cancel` (permitido en `Pendiente`, `En preparación` o `Listo para retiro`) liberando la reserva.
- Implementar cancelación automática tras 48 horas en `Listo para retiro` liberando reserva.

**Archivos:**
- `backend/src/routes/orders.routes.ts`
- `backend/src/controllers/orders.controller.ts`
- `backend/src/services/orders.service.ts`

**Resultado final:**
- Confirmar reserva stock y vacía el carrito de forma consistente; cancelar (manual o por vencer 48 h) libera la reserva.

#### Carlos — Frontend

**Qué hará:**
- Conectar el botón "Confirmar pedido" en `CartPage.tsx` mostrando ítems a ajustar si falla stock.
- Construir `OrderReceiptPage.tsx` con número de pedido, fecha, sucursal, productos, total final, estado y plazo de 48 h.
- Mostrar leyenda visible de que no es factura fiscal y el pago es presencial al retirar.
- Agregar botón de cancelar pedido cuando el estado lo permita.

**Archivos:**
- `frontend/src/api/orders.api.ts`
- `frontend/src/pages/cart/CartPage.tsx`
- `frontend/src/pages/cart/OrderReceiptPage.tsx`

**Resultado final:**
- El cliente confirma su carrito, recibe su comprobante sin valor fiscal con plazo de 48 h y puede cancelar mientras esté permitido.

---

### HU-17 (#4) — Como empleado, quiero gestionar los pedidos de los clientes de mi sucursal para prepararlos y entregarlos presencialmente.

**Responsable:** Orlin (Fullstack)

**Qué hará:**
- Crear `GET /api/orders/branch` listando solo los pedidos de la sucursal del empleado, ordenados por llegada.
- Crear `PATCH /api/orders/:id/status` validando únicamente las transiciones permitidas:
  - `Pendiente` → `En preparación` → `Listo para retiro` → `Entregado`
  - `Pendiente`, `En preparación` o `Listo para retiro` → `Cancelado` *(con motivo obligatorio)*
- Descontar existencias reservadas al marcar `Entregado` (tras cobro presencial) y liberar reserva al marcar `Cancelado`.
- Disparar notificación al cliente en cada cambio y evaluar alerta de stock al entregar.
- Construir `StaffOrdersPage.tsx` conectada a `orders.api.ts`.

**Archivos:**
- `backend/src/routes/orders.routes.ts`
- `backend/src/controllers/orders.controller.ts`
- `backend/src/services/orders.service.ts`
- `frontend/src/api/orders.api.ts`
- `frontend/src/pages/staff-orders/StaffOrdersPage.tsx`

**Resultado final:**
- El empleado gestiona solo pedidos de su sucursal, avanza estados válidos (rechazando saltos inválidos) y el inventario se descuenta o libera correctamente.

---

### HU-18 (#12) — Como cliente registrado, quiero ver el historial de mis pedidos y su estado actual para saber cuándo pasar a retirarlos en la sucursal.

**Responsables:** Orlin (Backend) · Carlos (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/orders/my` devolviendo los pedidos del cliente autenticado en orden cronológico.
- Crear `GET /api/orders/:id/receipt` verificando que el pedido pertenezca al cliente.

**Archivos:**
- `backend/src/routes/orders.routes.ts`
- `backend/src/controllers/orders.controller.ts`
- `backend/src/services/orders.service.ts`

**Resultado final:**
- El cliente consulta solo sus propios pedidos y comprobantes; el acceso a pedidos de otro usuario se rechaza.

#### Carlos — Frontend

**Qué hará:**
- Construir `MyOrdersPage.tsx` con el listado cronológico de pedidos.
- Mostrar indicador visual claro para los 5 estados (`Pendiente`, `En preparación`, `Listo para retiro`, `Entregado`, `Cancelado`).
- Enlazar cada pedido a su detalle y comprobante.

**Archivos:**
- `frontend/src/api/orders.api.ts`
- `frontend/src/pages/my-orders/MyOrdersPage.tsx`

**Resultado final:**
- El cliente consulta su historial completo, ve el estado actual de cada pedido y puede abrir su comprobante.

---

### HU-23 (#23) — Como cliente registrado, quiero recibir notificaciones sobre la confirmación y cambios de estado de mi pedido para saber cuándo pasar a retirarlo en la sucursal.

**Responsables:** Orlin (Backend) · Carlos (Frontend)

#### Orlin — Backend

**Qué hará:**
- Registrar automáticamente una `Notificacion` al confirmar el pedido y en cada cambio de estado.
- Incluir comprobante, sucursal y plazo de 48 h al pasar a `Listo para retiro`, y motivo en cancelaciones.
- Crear `GET /api/orders/notifications` y `PATCH /api/orders/notifications/:id/read`.

**Archivos:**
- `backend/src/routes/orders.routes.ts`
- `backend/src/controllers/orders.controller.ts`
- `backend/src/services/orders.service.ts`

**Resultado final:**
- Cada cambio del pedido crea su notificación en MongoDB y el cliente puede consultarla y marcarla como leída.

#### Carlos — Frontend

**Qué hará:**
- Construir `NotificationsPage.tsx` listando los avisos del cliente.
- Distinguir notificaciones leídas y no leídas con botón para marcarlas como leídas.

**Archivos:**
- `frontend/src/api/orders.api.ts`
- `frontend/src/pages/my-orders/NotificationsPage.tsx`

**Resultado final:**
- El cliente ve en su cuenta todas las notificaciones de sus pedidos y puede marcarlas como leídas.

---

## Rama: `feature/alertas-promociones`

**PR a `develop` con:** `Closes #2, Closes #25`

### HU-19 (#2) — Como empleado, quiero recibir alertas de stock bajo de mi sucursal para solicitar reposición a tiempo y evitar ventas perdidas.

**Responsable:** Adonay (Fullstack)

**Qué hará:**
- Implementar función reutilizable en `inventory.service.ts` para evaluar `disponible <= umbral mínimo` y conectarla con entradas/ajustes (`HU-24`).
- Crear o mantener una única `AlertaStock` en estado `Pendiente` por producto y sucursal.
- Cambiarla automáticamente a `Atendida` cuando una reposición supere el umbral.
- Crear `GET /api/inventory/alerts` filtrado por la sucursal del empleado.
- Construir `StockAlertsPage.tsx` mostrando el "Listado de faltantes" destacado en rojo.

**Archivos:**
- `backend/src/routes/inventory.routes.ts`
- `backend/src/controllers/inventory.controller.ts`
- `backend/src/services/inventory.service.ts`
- `frontend/src/api/inventory.api.ts`
- `frontend/src/pages/inventory/StockAlertsPage.tsx`

**Resultado final:**
- Al bajar del umbral mínimo el producto aparece en rojo en el panel del empleado de esa sucursal, y pasa a `Atendida` al reponer stock.

---

### HU-25 (#25) — Como propietario, quiero crear, editar y finalizar promociones en productos para ofrecer descuentos vigentes en el catálogo.

**Responsable:** Adonay (Fullstack)

**Qué hará:**
- Crear endpoints CRUD de promociones restringidos al rol `Propietario`:
  - `GET /api/inventory/promotions`, `POST /api/inventory/promotions`, `PUT /api/inventory/promotions/:id`, `PATCH /api/inventory/promotions/:id/deactivate`
- Validar que `precioPromocional < precioRegular` y `fechaInicio <= fechaFin`.
- Rechazar la creación/edición si el producto ya tiene otra promoción activa en fechas solapadas.
- Construir `PromotionsManagePage.tsx` conectada a `inventory.api.ts`.

**Archivos:**
- `backend/src/routes/inventory.routes.ts`
- `backend/src/controllers/inventory.controller.ts`
- `backend/src/services/inventory.service.ts`
- `frontend/src/api/inventory.api.ts`
- `frontend/src/pages/inventory/PromotionsManagePage.tsx`

**Resultado final:**
- El propietario gestiona promociones válidas, el sistema rechaza precios o fechas inválidas/solapadas y los descuentos aparecen automáticamente en catálogo y ofertas.

---

## Cierre de Parte 2 (`v0.3.0`)
- Conectar `orders.service.ts` *(reserva al confirmar pedido, entrega y cancelación)* con la función de alertas de `inventory.service.ts` para evaluar el umbral mínimo ante cualquier cambio de existencias.
- Fusionar las 4 ramas en `develop` → abrir PR `develop → main` → publicar Release **`v0.3.0`**.
