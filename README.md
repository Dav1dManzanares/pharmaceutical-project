# Farmacia La Bendición (`pharmaceutical-project`)

Tienda en línea y sistema de gestión operativa para **Farmacia La Bendición** — Proyecto Integrador de *Aplicación de Técnicas de Ingeniería de Software* (Equipo **SilliumDev**, UNIVO).

## Stack tecnológico

- **Frontend (Vista):** Vite + React + TypeScript
- **Backend (Modelo y Controlador):** Node.js + Express + TypeScript
- **Base de datos:** MongoDB (Mongoose)
- **Pruebas y calidad:** Vitest, ESLint y Prettier

## Arquitectura (MVC)

```text
pharmaceutical-project/
├── docs/                  # Plan de configuración y planes de trabajo por parte
├── backend/               # Node.js + Express + TypeScript + MongoDB (MVC)
│   ├── src/
│   │   ├── config/        # Conexión a MongoDB, variables de entorno y seed
│   │   ├── middlewares/   # Autenticación, permisos por rol y manejo de errores
│   │   ├── models/        # Modelos Mongoose (entidades del dominio)
│   │   ├── routes/        # Rutas HTTP por módulo funcional
│   │   ├── controllers/   # Controladores HTTP (req / res)
│   │   ├── services/      # Lógica de negocio por área
│   │   ├── types/         # Enumeraciones del dominio
│   │   └── utils/         # Utilidades compartidas (JWT y correo)
│   └── tests/             # Pruebas unitarias (Vitest)
└── frontend/              # Vite + React + TypeScript (Vista)
    └── src/
        ├── api/           # Cliente HTTP y llamadas al backend por área
        ├── components/    # Componentes UI reutilizables
        ├── context/       # Contexto de sesión y sucursal seleccionada
        ├── layouts/       # Layouts (Tienda pública y Panel interno)
        ├── pages/         # Vistas separadas por área funcional
        └── types/         # Enumeraciones y contratos DTO
```

## Requisitos previos

- Node.js >= 20
- npm >= 10
- MongoDB local o una cuenta/clúster de MongoDB Atlas

## Instalación y ejecución (local)

1. Clonar el repositorio e instalar dependencias desde la raíz:
   ```bash
   npm install
   ```
2. Copiar los archivos de variables de entorno y configurar `MONGODB_URI` y `JWT_SECRET` en `backend/.env`:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
3. Cargar los datos iniciales en MongoDB *(sucursales, usuarios de prueba, categorías y productos)*:
   ```bash
   npm run seed
   ```
4. Ejecutar backend y frontend en terminales separadas:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   - **Frontend:** `http://localhost:5173`
   - **Backend (healthcheck):** `http://localhost:4000/api/health`

## Comandos de calidad y pruebas

```bash
npm run lint
npm run format:check
npm run test
```

## Documentación del proyecto

- [docs/plan-configuracion.md](docs/plan-configuracion.md) — Estrategia de ramas (`main`, `develop`, `feature/*`, `fix/*`, `docs/*`), convención de commits, SemVer e inventario de configuración.
- [docs/plan-trabajo-parte-1.md](docs/plan-trabajo-parte-1.md) — Base inicial, guía rápida para desarrolladores y tareas de Parte 1.
- [docs/plan-trabajo-parte-2.md](docs/plan-trabajo-parte-2.md) — Tareas y entregables de Parte 2.
- [docs/plan-trabajo-parte-3.md](docs/plan-trabajo-parte-3.md) — Tareas finales, pruebas y cierre de `v1.0.0`.

## Equipo (SilliumDev)

- Hernández Granados, Adonay Alfredo
- Lobos Soriano, Carlos Eduardo
- Manzanares Salvaco, Orlin David
- Rivera Sorto, Elvin Elisander
- Trejos Lovo, Jefersson Bladimir
