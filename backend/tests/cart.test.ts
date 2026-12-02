// Pruebas funcionales del carrito de compras: HU-16, bloqueo de receta HU-09 y revalidación HU-05 (Vitest)
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  carritoFindOneMock,
  carritoCreateMock,
  sucursalFindOneMock,
  sucursalFindByIdMock,
  productoFindOneMock,
  productoFindMock,
  existenciaFindOneMock,
  existenciaFindMock,
  promocionFindMock,
  usuarioFindByIdMock,
} = vi.hoisted(() => ({
  carritoFindOneMock: vi.fn(),
  carritoCreateMock: vi.fn(),
  sucursalFindOneMock: vi.fn(),
  sucursalFindByIdMock: vi.fn(),
  productoFindOneMock: vi.fn(),
  productoFindMock: vi.fn(),
  existenciaFindOneMock: vi.fn(),
  existenciaFindMock: vi.fn(),
  promocionFindMock: vi.fn(),
  usuarioFindByIdMock: vi.fn(),
}));

vi.mock('../src/models/Carrito.model.js', () => ({
  Carrito: { findOne: carritoFindOneMock, create: carritoCreateMock },
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: { findOne: sucursalFindOneMock, findById: sucursalFindByIdMock },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: { findOne: productoFindOneMock, find: productoFindMock },
}));

vi.mock('../src/models/Existencia.model.js', () => ({
  Existencia: { findOne: existenciaFindOneMock, find: existenciaFindMock },
}));

vi.mock('../src/models/Promocion.model.js', () => ({
  Promocion: { find: promocionFindMock },
}));

vi.mock('../src/models/Usuario.model.js', () => ({
  Usuario: { findById: usuarioFindByIdMock },
}));

import app from '../src/app.js';
import { CondicionVenta, EstadoCuenta, EstadoProducto, Rol } from '../src/types/enums.js';
import { signAuthToken } from '../src/utils/jwt.js';

const ID_CLIENTE = '6b0e7441d09e1708b7e8a001';
const ID_EMPLEADO = '6b0e7441d09e1708b7e8a002';
const ID_CENTRO = '6b0e7441d09e1708b7e8b001';
const ID_NORTE = '6b0e7441d09e1708b7e8b002';
const ID_PROD_LIBRE = '6b0e7441d09e1708b7e8c001';
const ID_PROD_RECETA = '6b0e7441d09e1708b7e8c002';

const consulta = (resultado: unknown) => ({
  select: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(resultado),
});

const tokenCliente = signAuthToken({ sub: ID_CLIENTE, rol: Rol.CLIENTE, tokenVersion: 0 }, false);
const tokenEmpleado = signAuthToken(
  { sub: ID_EMPLEADO, rol: Rol.EMPLEADO, tokenVersion: 0 },
  false,
);

const mockUsuarioAutenticado = (rol: Rol, id: string) => {
  usuarioFindByIdMock.mockResolvedValueOnce({
    _id: id,
    nombre: 'Usuario Prueba',
    correo: 'prueba@farmacia.local',
    telefono: '7000-0000',
    rol,
    estado: EstadoCuenta.ACTIVA,
    tokenVersion: 0,
    sucursalId: rol === Rol.EMPLEADO ? ID_CENTRO : null,
    codigoEmpleado: rol === Rol.EMPLEADO ? 'EMP-001' : null,
  });
};

const requestApi = async (
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options?: { token?: string; body?: unknown },
) => {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const headers: Record<string, string> = {};
    if (options?.token) headers.Authorization = `Bearer ${options.token}`;
    if (options?.body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    return {
      status: res.status,
      body: (await res.json()) as Record<string, unknown>,
    };
  } finally {
    server.close();
  }
};

beforeEach(() => {
  carritoFindOneMock.mockReset();
  carritoCreateMock.mockReset();
  sucursalFindOneMock.mockReset();
  sucursalFindByIdMock.mockReset();
  productoFindOneMock.mockReset();
  productoFindMock.mockReset();
  existenciaFindOneMock.mockReset();
  existenciaFindMock.mockReset();
  promocionFindMock.mockReset();
  usuarioFindByIdMock.mockReset();
});

describe('HU-16 · Seguridad y control de acceso al carrito', () => {
  it('rechaza peticiones sin token con 401', async () => {
    const { status } = await requestApi('GET', '/api/cart');
    expect(status).toBe(401);
  });

  it('rechaza roles distintos de CLIENTE con 403', async () => {
    mockUsuarioAutenticado(Rol.EMPLEADO, ID_EMPLEADO);
    const { status } = await requestApi('GET', '/api/cart', { token: tokenEmpleado });
    expect(status).toBe(403);
  });

  it('GET /api/cart devuelve carrito: null si el cliente aún no tiene carrito', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    carritoFindOneMock.mockResolvedValueOnce(null);

    const { status, body } = await requestApi('GET', '/api/cart', { token: tokenCliente });
    expect(status).toBe(200);
    expect(body.carrito).toBeNull();
  });
});

describe('HU-16 y HU-09 · Agregar productos al carrito', () => {
  it('HU-09: rechaza agregar un producto REQUIERE_RECETA con 400 sin modificar el carrito', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    sucursalFindOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PROD_RECETA,
        nombre: 'Amoxicilina',
        condicionVenta: CondicionVenta.REQUIERE_RECETA,
        estado: EstadoProducto.PUBLICADO,
      }),
    );

    const { status, body } = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_RECETA, branchId: ID_CENTRO, cantidad: 1 },
    });

    expect(status).toBe(400);
    expect(String(body.message)).toContain('receta médica');
    expect(carritoCreateMock).not.toHaveBeenCalled();
  });

  it('rechaza cantidad menor a 1 o no entera con 400', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    const zero = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_LIBRE, branchId: ID_CENTRO, cantidad: 0 },
    });

    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    const decimal = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_LIBRE, branchId: ID_CENTRO, cantidad: 1.5 },
    });

    expect(zero.status).toBe(400);
    expect(decimal.status).toBe(400);
  });

  it('rechaza con 409 si la cantidad supera el disponible (cantidad - reservada) sin alterar carrito', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    sucursalFindOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PROD_LIBRE,
        nombre: 'Acetaminofén',
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );
    carritoFindOneMock.mockResolvedValueOnce(null);
    existenciaFindOneMock.mockReturnValueOnce(consulta({ cantidad: 10, reservada: 7 })); // disponible = 3

    const { status, body } = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_LIBRE, branchId: ID_CENTRO, cantidad: 4 },
    });

    expect(status).toBe(409);
    expect(String(body.message)).toContain('3 unidad(es)');
    expect(carritoCreateMock).not.toHaveBeenCalled();
  });

  it('rechaza con 409 si el carrito ya tiene ítems de otra sucursal', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    sucursalFindOneMock.mockReturnValueOnce(consulta({ _id: ID_NORTE, nombre: 'Sucursal Norte' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PROD_LIBRE,
        nombre: 'Acetaminofén',
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );
    const saveMock = vi.fn();
    carritoFindOneMock.mockResolvedValueOnce({
      clienteId: ID_CLIENTE,
      sucursalId: ID_CENTRO,
      items: [{ productoId: ID_PROD_LIBRE, cantidad: 1 }],
      fechaActualizacion: new Date(),
      save: saveMock,
    });

    const { status, body } = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_LIBRE, branchId: ID_NORTE, cantidad: 1 },
    });

    expect(status).toBe(409);
    expect(String(body.message)).toContain('otra sucursal');
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('agrega producto de venta libre, aplica precio promocional vigente y calcula subtotal y total', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    sucursalFindOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PROD_LIBRE,
        nombre: 'Acetaminofén',
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );
    carritoFindOneMock.mockResolvedValueOnce(null);
    existenciaFindOneMock.mockReturnValueOnce(consulta({ cantidad: 20, reservada: 2 }));

    const fecha = new Date('2026-12-01T22:00:00.000Z');
    carritoCreateMock.mockResolvedValueOnce({
      clienteId: ID_CLIENTE,
      sucursalId: ID_CENTRO,
      items: [{ productoId: ID_PROD_LIBRE, cantidad: 2 }],
      fechaActualizacion: fecha,
    });

    sucursalFindByIdMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD_LIBRE,
          nombre: 'Acetaminofén',
          presentacion: '500 mg x 20 tabletas',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      consulta([{ productoId: ID_PROD_LIBRE, cantidad: 20, reservada: 2 }]),
    );
    promocionFindMock.mockReturnValueOnce(
      consulta([{ productoId: ID_PROD_LIBRE, precioPromocional: 2.75 }]),
    );

    const { status, body } = await requestApi('POST', '/api/cart/items', {
      token: tokenCliente,
      body: { productoId: ID_PROD_LIBRE, branchId: ID_CENTRO, cantidad: 2 },
    });

    expect(status).toBe(200);
    const carrito = body.carrito as {
      sucursalNombre: string;
      total: number;
      items: Array<{ precioUnitario: number; subtotal: number; disponible: number }>;
    };
    expect(carrito.sucursalNombre).toBe('Sucursal Centro');
    expect(carrito.items[0].precioUnitario).toBe(2.75);
    expect(carrito.items[0].subtotal).toBe(5.5);
    expect(carrito.items[0].disponible).toBe(18);
    expect(carrito.total).toBe(5.5);
  });
});

describe('HU-16 y HU-05 · Actualizar, eliminar y revalidar al cambiar de sucursal', () => {
  it('PATCH /api/cart/items/:productId actualiza cantidad si alcanza el stock', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    const saveMock = vi.fn().mockResolvedValue(undefined);
    const carritoDoc = {
      clienteId: ID_CLIENTE,
      sucursalId: ID_CENTRO,
      items: [{ productoId: ID_PROD_LIBRE, cantidad: 1 }],
      fechaActualizacion: new Date(),
      save: saveMock,
    };
    carritoFindOneMock.mockResolvedValueOnce(carritoDoc);
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PROD_LIBRE,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );
    existenciaFindOneMock.mockReturnValueOnce(consulta({ cantidad: 10, reservada: 2 }));

    sucursalFindByIdMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD_LIBRE,
          nombre: 'Acetaminofén',
          presentacion: '500 mg',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      consulta([{ productoId: ID_PROD_LIBRE, cantidad: 10, reservada: 2 }]),
    );
    promocionFindMock.mockReturnValueOnce(consulta([]));

    const { status, body } = await requestApi('PATCH', `/api/cart/items/${ID_PROD_LIBRE}`, {
      token: tokenCliente,
      body: { cantidad: 3 },
    });

    expect(status).toBe(200);
    expect(saveMock).toHaveBeenCalledTimes(1);
    const carrito = body.carrito as { total: number; items: Array<{ cantidad: number }> };
    expect(carrito.items[0].cantidad).toBe(3);
    expect(carrito.total).toBe(10.5);
  });

  it('DELETE /api/cart/items/:productId elimina el producto y deja total en 0', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    const saveMock = vi.fn().mockResolvedValue(undefined);
    const carritoDoc = {
      clienteId: ID_CLIENTE,
      sucursalId: ID_CENTRO,
      items: [{ productoId: ID_PROD_LIBRE, cantidad: 2 }],
      fechaActualizacion: new Date(),
      save: saveMock,
    };
    carritoFindOneMock.mockResolvedValueOnce(carritoDoc);
    sucursalFindByIdMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));

    const { status, body } = await requestApi('DELETE', `/api/cart/items/${ID_PROD_LIBRE}`, {
      token: tokenCliente,
    });

    expect(status).toBe(200);
    expect(saveMock).toHaveBeenCalledTimes(1);
    const carrito = body.carrito as { items: unknown[]; total: number };
    expect(carrito.items).toEqual([]);
    expect(carrito.total).toBe(0);
  });

  it('POST /api/cart/revalidate cambia sucursal y marca requiereAjuste cuando falta stock en la nueva sede', async () => {
    mockUsuarioAutenticado(Rol.CLIENTE, ID_CLIENTE);
    sucursalFindOneMock.mockReturnValueOnce(consulta({ _id: ID_NORTE, nombre: 'Sucursal Norte' }));
    const saveMock = vi.fn().mockResolvedValue(undefined);
    const carritoDoc = {
      clienteId: ID_CLIENTE,
      sucursalId: ID_CENTRO,
      items: [{ productoId: ID_PROD_LIBRE, cantidad: 5 }],
      fechaActualizacion: new Date(),
      save: saveMock,
    };
    carritoFindOneMock.mockResolvedValueOnce(carritoDoc);

    sucursalFindByIdMock.mockReturnValueOnce(consulta({ _id: ID_NORTE, nombre: 'Sucursal Norte' }));
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD_LIBRE,
          nombre: 'Acetaminofén',
          presentacion: '500 mg',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      consulta([{ productoId: ID_PROD_LIBRE, cantidad: 2, reservada: 0 }]), // solo 2 en Norte
    );
    promocionFindMock.mockReturnValueOnce(consulta([]));

    const { status, body } = await requestApi('POST', '/api/cart/revalidate', {
      token: tokenCliente,
      body: { branchId: ID_NORTE },
    });

    expect(status).toBe(200);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(body.tieneAjustesPendientes).toBe(true);
    const itemsConAjuste = body.itemsConAjuste as Array<{
      productoId: string;
      disponible: number;
      requiereAjuste: boolean;
    }>;
    expect(itemsConAjuste).toHaveLength(1);
    expect(itemsConAjuste[0].productoId).toBe(ID_PROD_LIBRE);
    expect(itemsConAjuste[0].disponible).toBe(2);
    expect(itemsConAjuste[0].requiereAjuste).toBe(true);
  });
});
