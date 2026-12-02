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

import app from '../src/app.js';
import {
  LEYENDA_COMPROBANTE,
  MOTIVO_CANCELACION_AUTO_48H,
  expireOverdueOrders,
} from '../src/services/orders.service.js';
import {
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
  method: 'GET' | 'POST',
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
