// Pruebas funcionales de HU-22: confirmación de pedido, reserva, cancelación manual y 48 h (Vitest)
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  usuarioFindByIdMock,
  carritoFindOneMock,
  sucursalFindOneMock,
  productoFindMock,
  existenciaFindMock,
  existenciaFindOneMock,
  existenciaFindOneAndUpdateMock,
  existenciaUpdateOneMock,
  promocionFindMock,
  pedidoCreateMock,
  pedidoFindMock,
  pedidoFindOneMock,
  pedidoFindOneAndUpdateMock,
  notificacionCreateMock,
  notificacionFindMock,
  notificacionFindOneAndUpdateMock,
} = vi.hoisted(() => ({
  usuarioFindByIdMock: vi.fn(),
  carritoFindOneMock: vi.fn(),
  sucursalFindOneMock: vi.fn(),
  productoFindMock: vi.fn(),
  existenciaFindMock: vi.fn(),
  existenciaFindOneMock: vi.fn(),
  existenciaFindOneAndUpdateMock: vi.fn(),
  existenciaUpdateOneMock: vi.fn(),
  promocionFindMock: vi.fn(),
  pedidoCreateMock: vi.fn(),
  pedidoFindMock: vi.fn(),
  pedidoFindOneMock: vi.fn(),
  pedidoFindOneAndUpdateMock: vi.fn(),
  notificacionCreateMock: vi.fn(),
  notificacionFindMock: vi.fn(),
  notificacionFindOneAndUpdateMock: vi.fn(),
}));

vi.mock('../src/models/Usuario.model.js', () => ({
  Usuario: { findById: usuarioFindByIdMock },
}));

vi.mock('../src/models/Carrito.model.js', () => ({
  Carrito: { findOne: carritoFindOneMock },
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: { findOne: sucursalFindOneMock },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: { find: productoFindMock },
}));

vi.mock('../src/models/Existencia.model.js', () => ({
  Existencia: {
    find: existenciaFindMock,
    findOne: existenciaFindOneMock,
    findOneAndUpdate: existenciaFindOneAndUpdateMock,
    updateOne: existenciaUpdateOneMock,
  },
}));

vi.mock('../src/models/Promocion.model.js', () => ({
  Promocion: { find: promocionFindMock },
}));

vi.mock('../src/models/Pedido.model.js', () => ({
  Pedido: {
    create: pedidoCreateMock,
    find: pedidoFindMock,
    findOne: pedidoFindOneMock,
    findOneAndUpdate: pedidoFindOneAndUpdateMock,
  },
}));

vi.mock('../src/models/Notificacion.model.js', () => ({
  Notificacion: {
    create: notificacionCreateMock,
    find: notificacionFindMock,
    findOneAndUpdate: notificacionFindOneAndUpdateMock,
  },
}));

vi.mock('../src/models/AlertaStock.model.js', () => ({
  AlertaStock: {
    findOne: vi.fn().mockReturnValue({ select: vi.fn().mockResolvedValue(null) }),
    create: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ modifiedCount: 0 }),
  },
}));

import app from '../src/app.js';
import {
  LEYENDA_COMPROBANTE,
  MOTIVO_CANCELACION_AUTO_48H,
  expireOverdueOrders,
} from '../src/services/orders.service.js';
import {
  CanalNotificacion,
  CondicionVenta,
  EstadoCuenta,
  EstadoPedido,
  EstadoProducto,
  Rol,
} from '../src/types/enums.js';
import { signAuthToken } from '../src/utils/jwt.js';

const ID_CLIENTE = '6b0e7441d09e1708b7e8a001';
const ID_EMPLEADO = '6b0e7441d09e1708b7e8a003';
const ID_SUCURSAL = '6b0e7441d09e1708b7e8d151';
const ID_PROD_1 = '6b0e7441d09e1708b7e8d301';
const ID_PROD_2 = '6b0e7441d09e1708b7e8d302';
const ID_PEDIDO = '6b0e7441d09e1708b7e8b101';

const sucursalCentro = {
  _id: ID_SUCURSAL,
  nombre: 'Sucursal Centro',
  direccion: '4ta Calle Poniente #120',
  municipio: 'San Miguel',
  telefono: '2661-1010',
  horario: 'Lunes a Sábado 7:00 a. m. - 9:00 p. m.',
};

const chainLean = (result: unknown) => ({
  select: vi.fn().mockReturnThis(),
  populate: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(result),
});

const usuarioActivo = (id: string, rol: Rol) => ({
  _id: id,
  nombre: 'Usuario Prueba',
  correo: `${id}@farmacia.local`,
  telefono: '7000-0000',
  rol,
  estado: EstadoCuenta.ACTIVA,
  sucursalId: rol === Rol.EMPLEADO ? ID_SUCURSAL : null,
  codigoEmpleado: rol === Rol.EMPLEADO ? 'EMP-001' : null,
  tokenVersion: 0,
});

const tokenDe = (id: string, rol: Rol) =>
  signAuthToken({ sub: id, rol, tokenVersion: 0 }, false);

const sendRequest = async (
  method: 'GET' | 'POST' | 'PATCH',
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
  usuarioFindByIdMock.mockReset();
  carritoFindOneMock.mockReset();
  sucursalFindOneMock.mockReset();
  productoFindMock.mockReset();
  existenciaFindMock.mockReset();
  existenciaFindOneMock.mockReset();
  existenciaFindOneAndUpdateMock.mockReset();
  existenciaUpdateOneMock.mockReset();
  promocionFindMock.mockReset();
  pedidoCreateMock.mockReset();
  pedidoFindMock.mockReset();
  pedidoFindOneMock.mockReset();
  pedidoFindOneAndUpdateMock.mockReset();
  notificacionCreateMock.mockReset();
  notificacionCreateMock.mockResolvedValue({});
  notificacionFindMock.mockReset();
  notificacionFindOneAndUpdateMock.mockReset();
});

describe('HU-22 · POST /api/orders (confirmación, reserva y comprobante)', () => {
  it('rechaza sin sesión (401) y con rol distinto de CLIENTE (403)', async () => {
    const sinSesion = await sendRequest('POST', '/api/orders');
    expect(sinSesion.status).toBe(401);

    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    const comoEmpleado = await sendRequest('POST', '/api/orders', {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
    });
    expect(comoEmpleado.status).toBe(403);
    expect(carritoFindOneMock).not.toHaveBeenCalled();
  });

  it('rechaza con 400 cuando el carrito está vacío o no existe', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    carritoFindOneMock.mockResolvedValueOnce({ clienteId: ID_CLIENTE, sucursalId: ID_SUCURSAL, items: [] });

    const res = await sendRequest('POST', '/api/orders', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(400);
    expect(pedidoCreateMock).not.toHaveBeenCalled();
    expect(existenciaFindOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it('rechaza con 409 detallando itemsAjustar si falta stock o hay medicamento con receta, sin crear pedido', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const carritoSave = vi.fn();
    carritoFindOneMock.mockResolvedValueOnce({
      clienteId: ID_CLIENTE,
      sucursalId: ID_SUCURSAL,
      items: [
        { productoId: ID_PROD_1, cantidad: 5 },
        { productoId: ID_PROD_2, cantidad: 1 },
      ],
      save: carritoSave,
    });
    sucursalFindOneMock.mockReturnValueOnce(chainLean(sucursalCentro));
    productoFindMock.mockReturnValueOnce(
      chainLean([
        {
          _id: ID_PROD_1,
          nombre: 'Acetaminofén',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
        {
          _id: ID_PROD_2,
          nombre: 'Amoxicilina',
          precio: 9.5,
          condicionVenta: CondicionVenta.REQUIERE_RECETA,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      chainLean([
        { productoId: ID_PROD_1, cantidad: 10, reservada: 8 }, // disponible = 2 < 5
        { productoId: ID_PROD_2, cantidad: 20, reservada: 0 },
      ]),
    );
    promocionFindMock.mockReturnValueOnce(chainLean([]));

    const res = await sendRequest('POST', '/api/orders', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(409);
    const itemsAjustar = res.body.itemsAjustar as Array<{
      productoId: string;
      solicitado: number;
      disponible: number;
      motivo: string;
    }>;
    expect(itemsAjustar).toHaveLength(2);
    expect(itemsAjustar[0]).toMatchObject({
      productoId: ID_PROD_1,
      solicitado: 5,
      disponible: 2,
    });
    expect(itemsAjustar[1]).toMatchObject({
      productoId: ID_PROD_2,
      disponible: 0,
    });
    expect(itemsAjustar[1].motivo).toContain('receta');
    expect(existenciaFindOneAndUpdateMock).not.toHaveBeenCalled();
    expect(pedidoCreateMock).not.toHaveBeenCalled();
    expect(carritoSave).not.toHaveBeenCalled();
  });

  it('confirma pedido aplicando precio promocional vigente, reserva stock, vacía carrito y emite comprobante (201)', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const carritoSave = vi.fn().mockResolvedValue(undefined);
    const carritoDoc = {
      clienteId: ID_CLIENTE,
      sucursalId: ID_SUCURSAL,
      items: [
        { productoId: ID_PROD_1, cantidad: 2 },
        { productoId: ID_PROD_2, cantidad: 3 },
      ],
      fechaActualizacion: new Date(),
      save: carritoSave,
    };
    carritoFindOneMock.mockResolvedValueOnce(carritoDoc);
    sucursalFindOneMock.mockReturnValueOnce(chainLean(sucursalCentro));
    productoFindMock.mockReturnValueOnce(
      chainLean([
        {
          _id: ID_PROD_1,
          nombre: 'Acetaminofén',
          precio: 4.0,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
        {
          _id: ID_PROD_2,
          nombre: 'Suero Oral',
          precio: 2.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      chainLean([
        { productoId: ID_PROD_1, cantidad: 20, reservada: 5 },
        { productoId: ID_PROD_2, cantidad: 15, reservada: 0 },
      ]),
    );
    // Promoción vigente para ID_PROD_1 ($3.00 en lugar de $4.00)
    promocionFindMock.mockReturnValueOnce(
      chainLean([{ productoId: ID_PROD_1, precioPromocional: 3.0 }]),
    );
    existenciaFindOneAndUpdateMock.mockResolvedValue({ ok: true });
    pedidoCreateMock.mockImplementationOnce(async (data: Record<string, unknown>) => ({
      _id: ID_PEDIDO,
      ...data,
    }));

    const res = await sendRequest('POST', '/api/orders', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(201);
    expect(existenciaFindOneAndUpdateMock).toHaveBeenCalledTimes(2);
    expect(pedidoCreateMock).toHaveBeenCalledTimes(1);

    const createdOrder = pedidoCreateMock.mock.calls[0][0] as {
      numero: string;
      estado: EstadoPedido;
      total: number;
      items: Array<{ precioUnitario: number; subtotal: number }>;
    };
    expect(createdOrder.numero).toMatch(/^PED-\d{8}-[A-F0-9]{6}$/);
    expect(createdOrder.estado).toBe(EstadoPedido.PENDIENTE);
    // 2 * $3.00 (promo) + 3 * $2.50 = $13.50
    expect(createdOrder.total).toBe(13.5);
    expect(createdOrder.items[0].precioUnitario).toBe(3.0);
    expect(createdOrder.items[1].precioUnitario).toBe(2.5);

    // Carrito vaciado
    expect(carritoDoc.items).toEqual([]);
    expect(carritoSave).toHaveBeenCalledTimes(1);

    const comprobante = res.body.comprobante as {
      id: string;
      estado: EstadoPedido;
      total: number;
      plazoRetiroHoras: number;
      leyenda: string;
    };
    expect(comprobante.id).toBe(ID_PEDIDO);
    expect(comprobante.estado).toBe(EstadoPedido.PENDIENTE);
    expect(comprobante.total).toBe(13.5);
    expect(comprobante.plazoRetiroHoras).toBe(48);
    expect(comprobante.leyenda).toBe(LEYENDA_COMPROBANTE);
  });

  it('revierte reservas ya aplicadas (rollback compensatorio) si un segundo ítem falla por concurrencia', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const carritoSave = vi.fn();
    carritoFindOneMock.mockResolvedValueOnce({
      clienteId: ID_CLIENTE,
      sucursalId: ID_SUCURSAL,
      items: [
        { productoId: ID_PROD_1, cantidad: 2 },
        { productoId: ID_PROD_2, cantidad: 3 },
      ],
      save: carritoSave,
    });
    sucursalFindOneMock.mockReturnValueOnce(chainLean(sucursalCentro));
    productoFindMock.mockReturnValueOnce(
      chainLean([
        {
          _id: ID_PROD_1,
          nombre: 'Acetaminofén',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
        {
          _id: ID_PROD_2,
          nombre: 'Ibuprofeno',
          precio: 4.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      chainLean([
        { productoId: ID_PROD_1, cantidad: 10, reservada: 0 },
        { productoId: ID_PROD_2, cantidad: 10, reservada: 0 },
      ]),
    );
    promocionFindMock.mockReturnValueOnce(chainLean([]));
    // 1er ítem logra reservar, 2do ítem falla por concurrencia
    existenciaFindOneAndUpdateMock
      .mockResolvedValueOnce({ productoId: ID_PROD_1, reservada: 2 })
      .mockResolvedValueOnce(null);
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });
    existenciaFindOneMock.mockReturnValueOnce(chainLean({ cantidad: 10, reservada: 9 }));

    const res = await sendRequest('POST', '/api/orders', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(409);
    // Se revirtió exactamente el 1er ítem
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(1);
    expect(existenciaUpdateOneMock.mock.calls[0][0]).toEqual({
      productoId: ID_PROD_1,
      sucursalId: ID_SUCURSAL,
    });
    expect(pedidoCreateMock).not.toHaveBeenCalled();
    expect(carritoSave).not.toHaveBeenCalled();
  });
});

describe('HU-22 · POST /api/orders/:id/cancel y vencimiento automático 48 h', () => {
  it.each([
    EstadoPedido.PENDIENTE,
    EstadoPedido.EN_PREPARACION,
    EstadoPedido.LISTO_PARA_RETIRO,
  ])('permite cancelar pedido propio en estado %s y libera la reserva', async (estadoInicial) => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const pedidoDoc = {
      _id: ID_PEDIDO,
      numero: 'PED-20261202-AABBCC',
      fecha: new Date('2026-12-02T12:00:00Z'),
      estado: estadoInicial,
      sucursalId: sucursalCentro,
      items: [
        { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 2, precioUnitario: 3.5, subtotal: 7 },
      ],
      total: 7,
      fechaLimiteRetiro:
        estadoInicial === EstadoPedido.LISTO_PARA_RETIRO
          ? new Date(Date.now() + 24 * 60 * 60 * 1000)
          : null,
      motivoCancelacion: null,
    };
    pedidoFindOneMock.mockReturnValueOnce(chainLean(pedidoDoc));
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...pedidoDoc,
      estado: EstadoPedido.CANCELADO,
      motivoCancelacion: 'No podré pasar hoy',
    });
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

    const res = await sendRequest('POST', `/api/orders/${ID_PEDIDO}/cancel`, {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
      body: { motivo: 'No podré pasar hoy' },
    });

    expect(res.status).toBe(200);
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(1);
    const comprobante = res.body.comprobante as {
      estado: EstadoPedido;
      motivoCancelacion: string;
    };
    expect(comprobante.estado).toBe(EstadoPedido.CANCELADO);
    expect(comprobante.motivoCancelacion).toBe('No podré pasar hoy');
  });

  it('rechaza cancelar un pedido ENTREGADO o ya CANCELADO (400) sin tocar inventario', async () => {
    for (const estadoNoCancelable of [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO]) {
      usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
      pedidoFindOneMock.mockReturnValueOnce(
        chainLean({
          _id: ID_PEDIDO,
          numero: 'PED-20261202-112233',
          fecha: new Date(),
          estado: estadoNoCancelable,
          sucursalId: sucursalCentro,
          items: [{ productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 1, precioUnitario: 3.5, subtotal: 3.5 }],
          total: 3.5,
          fechaLimiteRetiro: null,
          motivoCancelacion: null,
        }),
      );

      const res = await sendRequest('POST', `/api/orders/${ID_PEDIDO}/cancel`, {
        token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
      });

      expect(res.status).toBe(400);
    }

    expect(pedidoFindOneAndUpdateMock).not.toHaveBeenCalled();
    expect(existenciaUpdateOneMock).not.toHaveBeenCalled();
  });

  it('responde 404 cuando el pedido no existe o pertenece a otro cliente', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    pedidoFindOneMock.mockReturnValueOnce(chainLean(null));

    const res = await sendRequest('POST', `/api/orders/${ID_PEDIDO}/cancel`, {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(404);
    expect(existenciaUpdateOneMock).not.toHaveBeenCalled();
  });

  it('expireOverdueOrders cancela pedidos LISTO_PARA_RETIRO vencidos (>48 h) y libera sus reservas', async () => {
    const pedidoVencido = {
      _id: ID_PEDIDO,
      sucursalId: ID_SUCURSAL,
      items: [
        { productoId: ID_PROD_1, cantidad: 4 },
        { productoId: ID_PROD_2, cantidad: 2 },
      ],
    };
    pedidoFindMock.mockReturnValueOnce(chainLean([pedidoVencido]));
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...pedidoVencido,
      estado: EstadoPedido.CANCELADO,
      motivoCancelacion: MOTIVO_CANCELACION_AUTO_48H,
    });
    existenciaUpdateOneMock.mockResolvedValue({ modifiedCount: 1 });

    const cancelados = await expireOverdueOrders();

    expect(cancelados).toBe(1);
    expect(pedidoFindOneAndUpdateMock).toHaveBeenCalledTimes(1);
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(2);
  });

  it('GET /api/orders/:id/receipt cancela automáticamente un pedido vencido (>48 h) y libera reserva', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const pedidoVencido = {
      _id: ID_PEDIDO,
      numero: 'PED-20261130-VENC01',
      fecha: new Date('2026-11-30T08:00:00Z'),
      estado: EstadoPedido.LISTO_PARA_RETIRO,
      sucursalId: sucursalCentro,
      items: [
        { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 3, precioUnitario: 3.5, subtotal: 10.5 },
      ],
      total: 10.5,
      fechaLimiteRetiro: new Date(Date.now() - 60 * 60 * 1000), // venció hace 1 hora
      motivoCancelacion: null,
    };
    pedidoFindOneMock.mockReturnValueOnce(chainLean(pedidoVencido));
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...pedidoVencido,
      estado: EstadoPedido.CANCELADO,
      motivoCancelacion: MOTIVO_CANCELACION_AUTO_48H,
    });
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

    const res = await sendRequest('GET', `/api/orders/${ID_PEDIDO}/receipt`, {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });

    expect(res.status).toBe(200);
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(1);
    const comprobante = res.body.comprobante as {
      estado: EstadoPedido;
      motivoCancelacion: string;
    };
    expect(comprobante.estado).toBe(EstadoPedido.CANCELADO);
    expect(comprobante.motivoCancelacion).toBe(MOTIVO_CANCELACION_AUTO_48H);
  });
});

describe('HU-17 · Gestión de pedidos por sucursal (Empleado)', () => {
  it('rechaza acceso sin sesión (401), con rol CLIENTE (403) y empleado sin sucursal asignada (403)', async () => {
    const sinSesion = await sendRequest('GET', '/api/orders/branch');
    expect(sinSesion.status).toBe(401);

    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const comoCliente = await sendRequest('GET', '/api/orders/branch', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });
    expect(comoCliente.status).toBe(403);

    usuarioFindByIdMock.mockResolvedValueOnce({
      ...usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO),
      sucursalId: null,
    });
    const sinSucursal = await sendRequest('GET', '/api/orders/branch', {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
    });
    expect(sinSucursal.status).toBe(403);
  });

  it('GET /api/orders/branch devuelve solo pedidos de la sucursal del empleado ordenados por llegada', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    // 1ra llamada de Pedido.find es expireOverdueOrders({ sucursalId }) -> sin vencidos
    const expiracionChain = chainLean([]);
    const listadoChain = chainLean([
      {
        _id: ID_PEDIDO,
        numero: 'PED-20261202-000001',
        fecha: new Date('2026-12-02T09:00:00Z'),
        estado: EstadoPedido.PENDIENTE,
        clienteId: {
          _id: ID_CLIENTE,
          nombre: 'Cliente Demo',
          correo: 'cliente@farmacia.local',
          telefono: '7777-8888',
        },
        items: [
          { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 2, precioUnitario: 3.5, subtotal: 7 },
        ],
        total: 7,
        fechaLimiteRetiro: null,
        motivoCancelacion: null,
      },
    ]);
    pedidoFindMock.mockReturnValueOnce(expiracionChain).mockReturnValueOnce(listadoChain);
    sucursalFindOneMock.mockReturnValueOnce(chainLean(sucursalCentro));

    const res = await sendRequest('GET', '/api/orders/branch', {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
    });

    expect(res.status).toBe(200);
    expect(pedidoFindMock).toHaveBeenNthCalledWith(2, { sucursalId: ID_SUCURSAL });
    expect(listadoChain.sort).toHaveBeenCalledWith({ fecha: 1, _id: 1 });
    const pedidos = res.body.pedidos as Array<{
      numero: string;
      transicionesPermitidas: EstadoPedido[];
    }>;
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].numero).toBe('PED-20261202-000001');
    expect(pedidos[0].transicionesPermitidas).toEqual([
      EstadoPedido.EN_PREPARACION,
      EstadoPedido.CANCELADO,
    ]);
  });

  it('avanza PENDIENTE → EN_PREPARACION → LISTO_PARA_RETIRO (fija 48 h) → ENTREGADO (descuenta stock y reserva)', async () => {
    const basePedido = {
      _id: ID_PEDIDO,
      numero: 'PED-20261202-FLUJO1',
      fecha: new Date('2026-12-02T10:00:00Z'),
      clienteId: { _id: ID_CLIENTE, nombre: 'Cliente Demo', correo: 'c@f.local', telefono: '7000' },
      items: [
        { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 2, precioUnitario: 3.5, subtotal: 7 },
      ],
      total: 7,
      fechaLimiteRetiro: null,
      motivoCancelacion: null,
    };

    // 1) PENDIENTE → EN_PREPARACION
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({ ...basePedido, estado: EstadoPedido.PENDIENTE }),
    );
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...basePedido,
      estado: EstadoPedido.EN_PREPARACION,
    });
    const r1 = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.EN_PREPARACION },
    });
    expect(r1.status).toBe(200);
    expect(existenciaUpdateOneMock).not.toHaveBeenCalled();

    // 2) EN_PREPARACION → LISTO_PARA_RETIRO (debe asignar fechaLimiteRetiro ~48 h)
    const antes = Date.now();
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({ ...basePedido, estado: EstadoPedido.EN_PREPARACION }),
    );
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...basePedido,
      estado: EstadoPedido.LISTO_PARA_RETIRO,
    });
    const r2 = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.LISTO_PARA_RETIRO },
    });
    expect(r2.status).toBe(200);
    const p2 = r2.body.pedido as { estado: EstadoPedido; fechaLimiteRetiro: string };
    expect(p2.estado).toBe(EstadoPedido.LISTO_PARA_RETIRO);
    const horasLimite = (new Date(p2.fechaLimiteRetiro).getTime() - antes) / 3600_000;
    expect(horasLimite).toBeGreaterThanOrEqual(47.9);
    expect(horasLimite).toBeLessThanOrEqual(48.2);

    // 3) LISTO_PARA_RETIRO → ENTREGADO (debe descontar cantidad y reservada en Existencia)
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({
        ...basePedido,
        estado: EstadoPedido.LISTO_PARA_RETIRO,
        fechaLimiteRetiro: new Date(Date.now() + 24 * 3600_000),
      }),
    );
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...basePedido,
      estado: EstadoPedido.ENTREGADO,
    });
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });
    const r3 = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.ENTREGADO },
    });
    expect(r3.status).toBe(200);
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(1);
    const pipelineArg = existenciaUpdateOneMock.mock.calls[0][1] as Array<{
      $set: Record<string, unknown>;
    }>;
    expect(pipelineArg[0].$set).toHaveProperty('cantidad');
    expect(pipelineArg[0].$set).toHaveProperty('reservada');
  });

  it('exige motivo obligatorio al cancelar y libera la reserva sin descontar stock físico', async () => {
    const pedidoPrep = {
      _id: ID_PEDIDO,
      numero: 'PED-20261202-CANC01',
      fecha: new Date(),
      estado: EstadoPedido.EN_PREPARACION,
      clienteId: { _id: ID_CLIENTE, nombre: 'Cliente Demo', correo: 'c@f.local', telefono: '7000' },
      items: [
        { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 3, precioUnitario: 3.5, subtotal: 10.5 },
      ],
      total: 10.5,
      fechaLimiteRetiro: null,
      motivoCancelacion: null,
    };

    // Sin motivo -> 400
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(chainLean(pedidoPrep));
    const sinMotivo = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.CANCELADO, motivoCancelacion: '   ' },
    });
    expect(sinMotivo.status).toBe(400);
    expect(existenciaUpdateOneMock).not.toHaveBeenCalled();

    // Con motivo válido -> 200 y libera solo reservada
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(chainLean(pedidoPrep));
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...pedidoPrep,
      estado: EstadoPedido.CANCELADO,
      motivoCancelacion: 'Cliente solicitó cancelar en sucursal',
    });
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });
    const conMotivo = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: {
        estado: EstadoPedido.CANCELADO,
        motivoCancelacion: 'Cliente solicitó cancelar en sucursal',
      },
    });
    expect(conMotivo.status).toBe(200);
    expect(existenciaUpdateOneMock).toHaveBeenCalledTimes(1);
    const pipelineArg = existenciaUpdateOneMock.mock.calls[0][1] as Array<{
      $set: Record<string, unknown>;
    }>;
    expect(pipelineArg[0].$set).not.toHaveProperty('cantidad');
    expect(pipelineArg[0].$set).toHaveProperty('reservada');
  });

  it.each([
    [EstadoPedido.PENDIENTE, EstadoPedido.LISTO_PARA_RETIRO],
    [EstadoPedido.PENDIENTE, EstadoPedido.ENTREGADO],
    [EstadoPedido.EN_PREPARACION, EstadoPedido.ENTREGADO],
    [EstadoPedido.LISTO_PARA_RETIRO, EstadoPedido.EN_PREPARACION],
    [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO],
    [EstadoPedido.CANCELADO, EstadoPedido.PENDIENTE],
  ])('rechaza transición inválida %s → %s con 400 sin alterar pedido ni inventario', async (desde, hacia) => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({
        _id: ID_PEDIDO,
        numero: 'PED-20261202-INV01',
        fecha: new Date(),
        estado: desde,
        clienteId: null,
        items: [{ productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 1, precioUnitario: 3.5, subtotal: 3.5 }],
        total: 3.5,
        fechaLimiteRetiro: desde === EstadoPedido.LISTO_PARA_RETIRO ? new Date(Date.now() + 3600_000) : null,
        motivoCancelacion: null,
      }),
    );

    const res = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: hacia, motivoCancelacion: 'Motivo de prueba válido' },
    });

    expect(res.status).toBe(400);
    expect(pedidoFindOneAndUpdateMock).not.toHaveBeenCalled();
    expect(existenciaUpdateOneMock).not.toHaveBeenCalled();
  });

  it('responde 404 si el pedido pertenece a otra sucursal', async () => {
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(chainLean(null));

    const res = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.EN_PREPARACION },
    });

    expect(res.status).toBe(404);
    expect(pedidoFindOneMock).toHaveBeenCalledWith({ _id: ID_PEDIDO, sucursalId: ID_SUCURSAL });
  });
});

describe('HU-23 · Notificaciones automáticas de pedidos', () => {
  const ID_NOTIF = '6b0e7441d09e1708b7e8c901';

  it('registra notificación con comprobante, sucursal y plazo de 48 h al pasar a LISTO_PARA_RETIRO y motivo al cancelar', async () => {
    const basePedido = {
      _id: ID_PEDIDO,
      numero: 'PED-20261202-NOTIF1',
      fecha: new Date(),
      clienteId: { _id: ID_CLIENTE, nombre: 'Cliente Demo', correo: 'c@f.local', telefono: '7000' },
      sucursalId: sucursalCentro,
      items: [
        { productoId: ID_PROD_1, nombre: 'Acetaminofén', cantidad: 1, precioUnitario: 3.5, subtotal: 3.5 },
      ],
      total: 3.5,
      fechaLimiteRetiro: null,
      motivoCancelacion: null,
    };

    // 1) Paso a LISTO_PARA_RETIRO
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({ ...basePedido, estado: EstadoPedido.EN_PREPARACION }),
    );
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...basePedido,
      estado: EstadoPedido.LISTO_PARA_RETIRO,
    });

    const rReady = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.LISTO_PARA_RETIRO },
    });
    expect(rReady.status).toBe(200);
    expect(notificacionCreateMock).toHaveBeenCalledTimes(1);
    const notifReady = notificacionCreateMock.mock.calls[0][0] as {
      usuarioId: string;
      pedidoId: string;
      canal: CanalNotificacion;
      mensaje: string;
      leida: boolean;
    };
    expect(notifReady.usuarioId).toBe(ID_CLIENTE);
    expect(notifReady.pedidoId).toBe(ID_PEDIDO);
    expect(notifReady.canal).toBe(CanalNotificacion.SISTEMA);
    expect(notifReady.leida).toBe(false);
    expect(notifReady.mensaje).toContain('PED-20261202-NOTIF1');
    expect(notifReady.mensaje).toContain('Sucursal Centro');
    expect(notifReady.mensaje).toContain('48 horas');

    // 2) Cancelación con motivo
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    pedidoFindOneMock.mockReturnValueOnce(
      chainLean({ ...basePedido, estado: EstadoPedido.PENDIENTE }),
    );
    pedidoFindOneAndUpdateMock.mockResolvedValueOnce({
      ...basePedido,
      estado: EstadoPedido.CANCELADO,
      motivoCancelacion: 'Lote retirado de venta',
    });
    existenciaUpdateOneMock.mockResolvedValueOnce({ modifiedCount: 1 });

    const rCancel = await sendRequest('PATCH', `/api/orders/${ID_PEDIDO}/status`, {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
      body: { estado: EstadoPedido.CANCELADO, motivoCancelacion: 'Lote retirado de venta' },
    });
    expect(rCancel.status).toBe(200);
    expect(notificacionCreateMock).toHaveBeenCalledTimes(2);
    const notifCancel = notificacionCreateMock.mock.calls[1][0] as { mensaje: string };
    expect(notifCancel.mensaje).toContain('Lote retirado de venta');
  });

  it('GET /api/orders/notifications lista avisos propios con conteo de no leídas y rechaza 401/403', async () => {
    const sinSesion = await sendRequest('GET', '/api/orders/notifications');
    expect(sinSesion.status).toBe(401);

    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_EMPLEADO, Rol.EMPLEADO));
    const comoEmpleado = await sendRequest('GET', '/api/orders/notifications', {
      token: tokenDe(ID_EMPLEADO, Rol.EMPLEADO),
    });
    expect(comoEmpleado.status).toBe(403);

    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    notificacionFindMock.mockReturnValueOnce(
      chainLean([
        {
          _id: ID_NOTIF,
          pedidoId: { _id: ID_PEDIDO, numero: 'PED-20261202-NOTIF1', estado: EstadoPedido.LISTO_PARA_RETIRO },
          fecha: new Date('2026-12-02T17:00:00Z'),
          canal: CanalNotificacion.SISTEMA,
          mensaje: 'Tu pedido PED-20261202-NOTIF1 está listo para retiro.',
          leida: false,
        },
        {
          _id: '6b0e7441d09e1708b7e8c902',
          pedidoId: { _id: ID_PEDIDO, numero: 'PED-20261202-NOTIF1', estado: EstadoPedido.PENDIENTE },
          fecha: new Date('2026-12-02T15:00:00Z'),
          canal: CanalNotificacion.SISTEMA,
          mensaje: 'Pedido confirmado.',
          leida: true,
        },
      ]),
    );

    const res = await sendRequest('GET', '/api/orders/notifications', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });
    expect(res.status).toBe(200);
    expect(notificacionFindMock).toHaveBeenCalledWith({ usuarioId: ID_CLIENTE });
    expect(res.body.noLeidas).toBe(1);
    expect((res.body.notificaciones as unknown[]).length).toBe(2);
  });

  it('PATCH /api/orders/notifications/:id/read marca como leída propia (200), rechaza ajena (404) e ID inválido (400)', async () => {
    // ID inválido -> 400
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    const invalido = await sendRequest('PATCH', '/api/orders/notifications/no-valido/read', {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });
    expect(invalido.status).toBe(400);

    // Ajena o inexistente -> 404
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    notificacionFindOneAndUpdateMock.mockReturnValueOnce(chainLean(null));
    const ajena = await sendRequest('PATCH', `/api/orders/notifications/${ID_NOTIF}/read`, {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });
    expect(ajena.status).toBe(404);
    expect(notificacionFindOneAndUpdateMock).toHaveBeenCalledWith(
      { _id: ID_NOTIF, usuarioId: ID_CLIENTE },
      { $set: { leida: true } },
      { new: true },
    );

    // Propia -> 200 con leida: true
    usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(ID_CLIENTE, Rol.CLIENTE));
    notificacionFindOneAndUpdateMock.mockReturnValueOnce(
      chainLean({
        _id: ID_NOTIF,
        pedidoId: { _id: ID_PEDIDO, numero: 'PED-20261202-NOTIF1', estado: EstadoPedido.LISTO_PARA_RETIRO },
        fecha: new Date('2026-12-02T17:00:00Z'),
        canal: CanalNotificacion.SISTEMA,
        mensaje: 'Tu pedido está listo para retiro.',
        leida: true,
      }),
    );
    const propia = await sendRequest('PATCH', `/api/orders/notifications/${ID_NOTIF}/read`, {
      token: tokenDe(ID_CLIENTE, Rol.CLIENTE),
    });
    expect(propia.status).toBe(200);
    expect((propia.body.notificacion as { leida: boolean }).leida).toBe(true);
  });
});
