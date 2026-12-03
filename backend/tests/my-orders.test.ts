// Pruebas funcionales de HU-18: Historial y estado de mis pedidos (Vitest)
// npx vitest run tests/my-orders.test.ts
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { usuarioFindByIdMock, pedidoFindMock, pedidoFindOneMock } = vi.hoisted(() => ({
  usuarioFindByIdMock: vi.fn(),
  pedidoFindMock: vi.fn(),
  pedidoFindOneMock: vi.fn(),
}));

vi.mock('../src/models/Usuario.model.js', () => ({
  Usuario: { findById: usuarioFindByIdMock },
}));

vi.mock('../src/models/Pedido.model.js', () => ({
  Pedido: { find: pedidoFindMock, findOne: pedidoFindOneMock },
}));

import app from '../src/app.js';
import { AppError } from '../src/middlewares/error.middleware.js';
import {
  ESTADO_PEDIDO_TEXTO,
  LEYENDA_COMPROBANTE,
  getOrderReceipt,
  listMyOrders,
} from '../src/services/orders.service.js';
import { EstadoCuenta, EstadoPedido, Rol } from '../src/types/enums.js';
import { signAuthToken } from '../src/utils/jwt.js';

const ID_CLIENTE = '6b0e7441d09e1708b7e8a001';
const ID_OTRO_CLIENTE = '6b0e7441d09e1708b7e8a002';
const ID_EMPLEADO = '6b0e7441d09e1708b7e8a003';
const ID_CENTRO = '6b0e7441d09e1708b7e8d151';
const ID_PEDIDO = '6b0e7441d09e1708b7e8b001';
const ID_PRODUCTO = '6b0e7441d09e1708b7e8d302';

const sucursalCentro = {
  _id: ID_CENTRO,
  nombre: 'Sucursal Centro',
  direccion: '4ta Calle Poniente #120, Centro Histórico',
  municipio: 'San Miguel',
  telefono: '2661-1010',
  horario: 'Lunes a Sábado 7:00 a. m. - 9:00 p. m.',
};

const pedido = (id: string, numero: string, fecha: string, estado: EstadoPedido) => ({
  _id: id,
  numero,
  fecha: new Date(fecha),
  sucursalId: { _id: ID_CENTRO, nombre: 'Sucursal Centro' },
  total: 5,
  estado,
});

/** Simula una consulta encadenable de Mongoose que resuelve con el resultado dado. */
const consulta = (resultado: unknown) => ({
  select: vi.fn().mockReturnThis(),
  populate: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(resultado),
});

/** Usuario activo que devuelve Usuario.findById dentro de requireAuth. */
const usuarioActivo = (id: string, rol: Rol) => ({
  _id: id,
  nombre: 'Usuario de prueba',
  correo: `${id}@correo.com`,
  telefono: '7777-7777',
  rol,
  estado: EstadoCuenta.ACTIVA,
  tokenVersion: 0,
  sucursalId: rol === Rol.EMPLEADO ? ID_CENTRO : null,
  codigoEmpleado: null,
});

/** Token de sesión real para un usuario; requireAuth lo valida contra Usuario.findById. */
const sesion = (id: string, rol: Rol) => {
  usuarioFindByIdMock.mockResolvedValueOnce(usuarioActivo(id, rol));
  return signAuthToken({ sub: id, rol, tokenVersion: 0 });
};

/** Petición GET a la API levantada en un puerto libre, con token opcional. */
const pedir = async (ruta: string, token?: string) => {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const respuesta = await fetch(`http://127.0.0.1:${port}${ruta}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return {
      status: respuesta.status,
      cuerpo: (await respuesta.json()) as Record<string, unknown>,
    };
  } finally {
    server.close();
  }
};

beforeEach(() => {
  usuarioFindByIdMock.mockReset();
  pedidoFindMock.mockReset();
  pedidoFindOneMock.mockReset();
});

describe('HU-18 · Criterio 1: pedidos del más reciente al más antiguo con número, fecha, sucursal, total y estado', () => {
  it('consulta solo los pedidos del cliente autenticado, del más reciente al más antiguo', async () => {
    const query = consulta([]);
    pedidoFindMock.mockReturnValueOnce(query);

    await listMyOrders(ID_CLIENTE);

    expect(pedidoFindMock).toHaveBeenCalledWith({ clienteId: ID_CLIENTE });
    expect(query.populate).toHaveBeenCalledWith('sucursalId', 'nombre');
    expect(query.sort).toHaveBeenCalledWith({ fecha: -1, _id: -1 });
  });

  it('devuelve número, fecha, sucursal, total y estado de cada pedido', async () => {
    pedidoFindMock.mockReturnValueOnce(
      consulta([pedido(ID_PEDIDO, 'SC-0002', '2026-12-02T10:00:00-06:00', EstadoPedido.PENDIENTE)]),
    );

    const pedidos = await listMyOrders(ID_CLIENTE);

    expect(pedidos).toEqual([
      {
        id: ID_PEDIDO,
        numero: 'SC-0002',
        fecha: new Date('2026-12-02T10:00:00-06:00'),
        sucursal: { id: ID_CENTRO, nombre: 'Sucursal Centro' },
        total: 5,
        estado: EstadoPedido.PENDIENTE,
        estadoTexto: 'Pendiente',
      },
    ]);
  });

  it('si la sucursal del pedido ya no existe, devuelve sucursal = null sin fallar', async () => {
    pedidoFindMock.mockReturnValueOnce(
      consulta([
        {
          ...pedido(ID_PEDIDO, 'SC-0001', '2026-12-01T10:00:00-06:00', EstadoPedido.ENTREGADO),
          sucursalId: null,
        },
      ]),
    );

    const [resumen] = await listMyOrders(ID_CLIENTE);

    expect(resumen.sucursal).toBeNull();
  });

  it('GET /api/orders/my responde 200 con los pedidos del cliente de la sesión', async () => {
    const token = sesion(ID_CLIENTE, Rol.CLIENTE);
    pedidoFindMock.mockReturnValueOnce(
      consulta([pedido(ID_PEDIDO, 'SC-0002', '2026-12-02T10:00:00-06:00', EstadoPedido.PENDIENTE)]),
    );

    const { status, cuerpo } = await pedir('/api/orders/my', token);

    expect(status).toBe(200);
    expect(cuerpo.pedidos).toHaveLength(1);
    expect(pedidoFindMock).toHaveBeenCalledWith({ clienteId: ID_CLIENTE });
  });

  it('un cliente sin pedidos recibe una lista vacía', async () => {
    const token = sesion(ID_CLIENTE, Rol.CLIENTE);
    pedidoFindMock.mockReturnValueOnce(consulta([]));

    const { status, cuerpo } = await pedir('/api/orders/my', token);

    expect(status).toBe(200);
    expect(cuerpo.pedidos).toEqual([]);
  });
});

describe('HU-18 · Criterio 2: estados visibles del pedido', () => {
  it.each([
    [EstadoPedido.PENDIENTE, 'Pendiente'],
    [EstadoPedido.EN_PREPARACION, 'En preparación'],
    [EstadoPedido.LISTO_PARA_RETIRO, 'Listo para retiro'],
    [EstadoPedido.ENTREGADO, 'Entregado'],
    [EstadoPedido.CANCELADO, 'Cancelado'],
  ])('%s se muestra como «%s»', async (estado, texto) => {
    pedidoFindMock.mockReturnValueOnce(
      consulta([pedido(ID_PEDIDO, 'SC-0001', '2026-12-01T10:00:00-06:00', estado)]),
    );

    const [resumen] = await listMyOrders(ID_CLIENTE);

    expect(resumen.estado).toBe(estado);
    expect(resumen.estadoTexto).toBe(texto);
  });

  it('hay texto para los 5 estados del pedido', () => {
    expect(Object.keys(ESTADO_PEDIDO_TEXTO).sort()).toEqual(Object.values(EstadoPedido).sort());
  });
});

const pedidoCompleto = {
  _id: ID_PEDIDO,
  numero: 'SC-0002',
  fecha: new Date('2026-12-02T10:00:00-06:00'),
  sucursalId: sucursalCentro,
  estado: EstadoPedido.LISTO_PARA_RETIRO,
  items: [
    {
      productoId: ID_PRODUCTO,
      nombre: 'Ibuprofeno',
      cantidad: 2,
      precioUnitario: 2.5,
      subtotal: 5,
    },
  ],
  total: 5,
  fechaLimiteRetiro: new Date('2026-12-04T10:00:00-06:00'),
  motivoCancelacion: null,
};

describe('HU-18 · Criterio 3: detalle con productos, cantidades, precios y comprobante sin valor fiscal', () => {
  it('busca el pedido por id y por cliente a la vez', async () => {
    const query = consulta(pedidoCompleto);
    pedidoFindOneMock.mockReturnValueOnce(query);

    await getOrderReceipt(ID_PEDIDO, ID_CLIENTE);

    expect(pedidoFindOneMock).toHaveBeenCalledWith({ _id: ID_PEDIDO, clienteId: ID_CLIENTE });
    expect(query.populate).toHaveBeenCalledWith(
      'sucursalId',
      'nombre direccion municipio telefono horario',
    );
  });

  it('devuelve el comprobante completo con la leyenda sin valor fiscal y el plazo de retiro', async () => {
    pedidoFindOneMock.mockReturnValueOnce(consulta(pedidoCompleto));

    const comprobante = await getOrderReceipt(ID_PEDIDO, ID_CLIENTE);

    expect(comprobante).toEqual({
      id: ID_PEDIDO,
      numero: 'SC-0002',
      fecha: new Date('2026-12-02T10:00:00-06:00'),
      estado: EstadoPedido.LISTO_PARA_RETIRO,
      estadoTexto: 'Listo para retiro',
      sucursal: {
        id: ID_CENTRO,
        nombre: 'Sucursal Centro',
        direccion: '4ta Calle Poniente #120, Centro Histórico',
        municipio: 'San Miguel',
        telefono: '2661-1010',
        horario: 'Lunes a Sábado 7:00 a. m. - 9:00 p. m.',
      },
      items: [
        {
          productoId: ID_PRODUCTO,
          nombre: 'Ibuprofeno',
          cantidad: 2,
          precioUnitario: 2.5,
          subtotal: 5,
        },
      ],
      total: 5,
      fechaLimiteRetiro: new Date('2026-12-04T10:00:00-06:00'),
      motivoCancelacion: null,
      plazoRetiroHoras: 48,
      avisoRetiro: expect.stringContaining('48 horas'),
      leyenda: LEYENDA_COMPROBANTE,
    });
    expect(comprobante.leyenda).toContain('sin valor fiscal');
  });

  it('un pedido cancelado incluye el motivo de cancelación', async () => {
    pedidoFindOneMock.mockReturnValueOnce(
      consulta({
        ...pedidoCompleto,
        estado: EstadoPedido.CANCELADO,
        fechaLimiteRetiro: null,
        motivoCancelacion: 'No se retiró en el plazo de 48 horas.',
      }),
    );

    const comprobante = await getOrderReceipt(ID_PEDIDO, ID_CLIENTE);

    expect(comprobante.estadoTexto).toBe('Cancelado');
    expect(comprobante.motivoCancelacion).toBe('No se retiró en el plazo de 48 horas.');
  });

  it('GET /api/orders/:id/receipt responde 200 con el comprobante de un pedido propio', async () => {
    const token = sesion(ID_CLIENTE, Rol.CLIENTE);
    pedidoFindOneMock.mockReturnValueOnce(consulta(pedidoCompleto));

    const { status, cuerpo } = await pedir(`/api/orders/${ID_PEDIDO}/receipt`, token);

    expect(status).toBe(200);
    expect(cuerpo.comprobante).toMatchObject({ numero: 'SC-0002', leyenda: LEYENDA_COMPROBANTE });
  });
});

describe('HU-18 · Seguridad: el cliente solo accede a sus propios pedidos y comprobantes', () => {
  it('el comprobante de un pedido de otro cliente responde «Pedido no encontrado.» (404)', async () => {
    const token = sesion(ID_OTRO_CLIENTE, Rol.CLIENTE);
    pedidoFindOneMock.mockReturnValueOnce(consulta(null));

    const { status, cuerpo } = await pedir(`/api/orders/${ID_PEDIDO}/receipt`, token);

    expect(status).toBe(404);
    expect(cuerpo.message).toBe('Pedido no encontrado.');
    expect(pedidoFindOneMock).toHaveBeenCalledWith({ _id: ID_PEDIDO, clienteId: ID_OTRO_CLIENTE });
  });

  it('un pedido inexistente responde lo mismo que uno ajeno', async () => {
    pedidoFindOneMock.mockReturnValueOnce(consulta(null));

    const error = await getOrderReceipt(ID_PEDIDO, ID_CLIENTE).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ message: 'Pedido no encontrado.', statusCode: 404 });
  });

  it.each([
    ['GET /api/orders/my', '/api/orders/my'],
    ['GET /api/orders/:id/receipt', `/api/orders/${ID_PEDIDO}/receipt`],
  ])('%s sin sesión responde 401 y no consulta pedidos', async (_caso, ruta) => {
    const { status } = await pedir(ruta);

    expect(status).toBe(401);
    expect(pedidoFindMock).not.toHaveBeenCalled();
    expect(pedidoFindOneMock).not.toHaveBeenCalled();
  });

  it.each([
    ['GET /api/orders/my', '/api/orders/my'],
    ['GET /api/orders/:id/receipt', `/api/orders/${ID_PEDIDO}/receipt`],
  ])('%s con un rol distinto de Cliente responde 403', async (_caso, ruta) => {
    const token = sesion(ID_EMPLEADO, Rol.EMPLEADO);

    const { status } = await pedir(ruta, token);

    expect(status).toBe(403);
    expect(pedidoFindMock).not.toHaveBeenCalled();
    expect(pedidoFindOneMock).not.toHaveBeenCalled();
  });

  it('un id de pedido con formato inválido responde 400 y no consulta pedidos', async () => {
    const token = sesion(ID_CLIENTE, Rol.CLIENTE);

    const { status } = await pedir('/api/orders/abc/receipt', token);

    expect(status).toBe(400);
    expect(pedidoFindOneMock).not.toHaveBeenCalled();
  });
});
