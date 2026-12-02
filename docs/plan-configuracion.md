# Plan de Configuración — Farmacia La Bendición (`pharmaceutical-project`)

## 1. Estrategia de ramas

- `main`: versión consolidada y demostrable del proyecto.
  - Recibe la base inicial (`v0.1.0`) y, a partir de ahí, solo Pull Requests revisados desde `develop`.
- `develop`: rama permanente de integración creada desde `main`.
  - Recibe los Pull Requests del equipo.
- Ramas de trabajo *(nacen de `develop` y regresan a `develop` mediante PR)*:
  - `feature/<bloque>`: bloque funcional del sprint *(ej. `feature/catalogo`, `feature/productos-stock`)*.
  - `fix/<nombre>`: corrección de errores *(ej. `fix/validacion-stock`)*.
  - `docs/<nombre>`: documentación, diagramas o README.

## 2. Reglas de trabajo, revisión e integración

- Cada bloque funcional usa **una sola rama `feature/*`**.
- Si trabajan 2 personas en la misma rama, **siempre ejecutar `git pull` antes de `git push`**.
- Nunca usar `git push --force`.
- Al completar un bloque, abrir **1 solo Pull Request** hacia `develop` cerrando sus issues *(ej. `Closes #16, Closes #13`)*.
- Otro integrante distinto a los autores revisa el PR antes de fusionar en `develop`.
- **Responsable de integración:** Trejos Lovo, Jefersson Bladimir.
- Al cierre de cada parte, abrir un PR revisado de `develop` hacia `main`.

### Flujo rápido de Git del día a día

```bash
git checkout develop
git pull origin develop
git checkout -b feature/<bloque>   # si eres el primero en abrir la rama
git pull origin feature/<bloque>   # siempre antes de subir cambios si la rama es compartida
git push -u origin feature/<bloque>
```

## 3. Convención de commits

- `feat:` nueva funcionalidad
- `fix:` corrección de error
- `docs:` documentación
- `test:` pruebas automatizadas
- `chore:` configuración o mantenimiento

## 4. Versionado semántico (SemVer) y Releases

- `v0.1.0`: base inicial en `main` *(estructura, MongoDB/modelos, enrutamiento, registro y login)*.
- `v0.2.0`: cierre de Parte 1 *(admin, catálogo, detalle, carrito, productos y stock)*.
- `v0.3.0`: cierre de Parte 2 *(recuperación, ofertas, cercanía, pedidos, comprobante, notificaciones, alertas y promociones)*.
- `v1.0.0`: versión final estable para defensa *(26 HUs, pruebas Vitest y documentación verificada)*.

## 5. Inventario de elementos de configuración

| ID | Elemento | Ubicación | Responsable |
| :--- | :--- | :--- | :--- |
| `EC-01` | Código fuente del backend (MVC) | `backend/src/` | Jefferson, Orlin, Adonay |
| `EC-02` | Código fuente del frontend (Vista) | `frontend/src/` | Elvin, Carlos, Jefferson, Adonay |
| `EC-03` | Dependencias y configuración | `package.json`, `backend/package.json`, `frontend/package.json` | Jefferson |
| `EC-04` | Modelos de base de datos y seed | `backend/src/models/`, `backend/src/config/seed.ts` | Jefferson |
| `EC-05` | Pruebas automatizadas | `backend/tests/` | Jefferson, Orlin, Adonay |
| `EC-06` | Variables de ejemplo y documentación | `backend/.env.example`, `frontend/.env.example`, `README.md`, `docs/` | Todo el equipo |
