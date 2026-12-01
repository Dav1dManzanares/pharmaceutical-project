# Plan de Trabajo — Parte 3 (Sprint 3: Extras, Reportes, Pruebas y Entrega Final)

**Prerrequisito:** Parte 2 cerrada en `develop` (`v0.3.0`).
**Meta:** completar las 26 historias, ejecutar pruebas y publicar el Release **`v1.0.0`**.

---

## Rama: `feature/relacionados-favoritos-compartir`

**PR a `develop` con:** `Closes #19, Closes #7, Closes #20`

### HU-12 (#19) — Como cliente, quiero consultar productos similares para encontrar opciones si el que busco no está disponible.

**Responsables:** Orlin (Backend) · Carlos (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/products/:id/related?branchId=`.
- Buscar hasta 5 productos alternativos del mismo componente activo o categoría, priorizando con stock en la sucursal.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- El endpoint devuelve productos relacionados del mismo componente o categoría excluyendo el producto actual.

#### Carlos — Frontend

**Qué hará:**
- Agregar la sección "Productos Relacionados" en `ProductDetailPage.tsx`.
- Mostrar sugerencias automáticas destacadas cuando el producto principal esté "Agotado".

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- En el detalle aparecen productos similares y, cuando el producto está agotado, se sugieren alternativas disponibles automáticamente.

---

### HU-13 (#7) — Como cliente registrado, quiero marcar medicamentos como "favoritos", para agregarlos rápidamente a mi lista de consulta en futuras visitas.

**Responsables:** Orlin (Backend) · Carlos (Frontend)

#### Orlin — Backend

**Qué hará:**
- Crear `GET /api/catalog/favorites` para listar los favoritos del cliente autenticado.
- Crear `POST /api/catalog/favorites/:productId` y `DELETE /api/catalog/favorites/:productId`.

**Archivos:**
- `backend/src/routes/catalog.routes.ts`
- `backend/src/controllers/catalog.controller.ts`
- `backend/src/services/catalog.service.ts`

**Resultado final:**
- Los favoritos se guardan y eliminan en MongoDB por usuario y persisten entre sesiones.

#### Carlos — Frontend

**Qué hará:**
- Agregar ícono de corazón o estrella en `ProductDetailPage.tsx` y `ProductCard.tsx`.
- Solicitar inicio de sesión si un visitante intenta marcar un favorito.
- Construir `FavoritesPage.tsx` ("Mis Favoritos") conectada a `catalog.api.ts`.

**Archivos:**
- `frontend/src/api/catalog.api.ts`
- `frontend/src/pages/product/ProductDetailPage.tsx`
- `frontend/src/pages/product/FavoritesPage.tsx`
- `frontend/src/components/ProductCard.tsx`

**Resultado final:**
- El cliente registrado marca/desmarca favoritos, los ve en "Mis Favoritos" y se conservan al cerrar sesión.

---

### HU-14 (#20) — Como cliente, quiero compartir la información de un producto para enviársela a otra persona.

**Responsable:** Carlos (Solo Frontend)

**Qué hará:**
- Agregar botones de compartir en WhatsApp, Facebook y Email en `ProductDetailPage.tsx`.
- Agregar botón "Copiar enlace" directo al portapapeles con confirmación visual ("Enlace copiado").

**Archivos:**
- `frontend/src/pages/product/ProductDetailPage.tsx`

**Resultado final:**
- Los botones abren el enlace de compartir correspondiente y "Copiar enlace" copia la URL exacta mostrando confirmación.

---

## Rama: `feature/reporte-top10`

**PR a `develop` con:** `Closes #8`

### HU-20 (#8) — Como propietario, quiero generar reportes de productos más consultados por sucursal en un período de tiempo para ajustar las compras al proveedor.

**Responsable:** Adonay (Fullstack)

**Qué hará:**
- Crear endpoints restringidos al rol `Propietario`:
  - `GET /api/reports/top-products?branchId=&from=&to=`
  - `GET /api/reports/top-products/export?branchId=&from=&to=&format=pdf|xlsx`
- Permitir elegir sucursal específica o todas, y rango de fechas validando `inicio <= fin` y `fin <= hoy`.
- Responder "Período inválido" si las fechas fallan, o "No hay consultas en ese período" si no hay registros.
- Agrupar `EventoConsulta` para devolver tabla y datos del Top 10 (producto, categoría y número de consultas).
- Implementar exportación real a **PDF** (`pdfkit`) y **Excel** (`exceljs`) con filtros aplicados y fecha de generación.
- Construir `ReportsPage.tsx` conectada a `reports.api.ts` con tabla, gráfico Top 10 y botones de descarga.

**Archivos:**
- `backend/src/routes/reports.routes.ts`
- `backend/src/controllers/reports.controller.ts`
- `backend/src/services/reports.service.ts`
- `frontend/src/api/reports.api.ts`
- `frontend/src/pages/inventory/ReportsPage.tsx`

**Resultado final:**
- El propietario consulta el Top 10 por sucursal y rango válido, ve avisos claros ante fechas inválidas o falta de datos, y descarga el reporte en PDF y Excel.

---

## Cierre de Parte 3 y Release `v1.0.0`

- **Pruebas unitarias con Vitest *(requisito de entrega final)*:**
  - **Orlin:** agregar pruebas en `backend/tests/orders.test.ts` *(reserva de stock, transiciones de estado y rechazo de receta en carrito)* dentro de `feature/relacionados-favoritos-compartir`.
  - **Adonay:** agregar pruebas en `backend/tests/inventory.test.ts` *(cálculo de disponible, alertas de stock, duplicados y promociones)* dentro de `feature/reporte-top10`.
- **Verificación en navegador:**
  - **Elvin y Carlos:** recorrer todos los flujos de la tienda pública contra el backend real y MongoDB para confirmar que no hay errores.
- **Verificación técnica y Release `v1.0.0`:**
  - **Jefferson:** ejecutar `npm run lint`, `npm run format:check` y `npm run test`, comprobar `README.md` y el tablero de GitHub Projects, abrir PR `develop → main` y publicar el Release **`v1.0.0`**.

---

## Resumen de cobertura (26 / 26 Historias)

| Parte | Ramas | Historias | Release |
| :--- | :--- | :--- | :---: |
| **Base inicial** | Directo en `main` → `develop` | `HU-01`, `HU-02` + estructura, BD, seed y enrutamiento | `v0.1.0` |
| **Parte 1** | `feature/admin-usuarios-sucursales`, `feature/catalogo`, `feature/detalle-carrito`, `feature/productos-stock` | `HU-26`, `HU-04`, `HU-05`, `HU-06`, `HU-07`, `HU-10`, `HU-16`, `HU-08`, `HU-09`, `HU-21`, `HU-24` | `v0.2.0` |
| **Parte 2** | `feature/recuperar-password`, `feature/ofertas-sucursales`, `feature/pedidos-notificaciones`, `feature/alertas-promociones` | `HU-03`, `HU-11`, `HU-15`, `HU-22`, `HU-17`, `HU-18`, `HU-23`, `HU-19`, `HU-25` | `v0.3.0` |
| **Parte 3** | `feature/relacionados-favoritos-compartir`, `feature/reporte-top10` | `HU-12`, `HU-13`, `HU-14`, `HU-20` + pruebas Vitest | `v1.0.0` |
