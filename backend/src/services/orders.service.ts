// Servicio de negocio: confirmación atómica, reserva, transiciones de estado, vencimiento 48h y notificaciones (HU-17, HU-18, HU-22, HU-23)
import crypto from 'node:crypto';
import type { Types } from 'mongoose';
import { BUSINESS_CONSTANTS } from '../config/env.js';
import { AppError } from '../middlewares/error.middleware.js';
import { Carrito } from '../models/Carrito.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { Notificacion } from '../models/Notificacion.model.js';
import { Pedido, type IDetallePedido } from '../models/Pedido.model.js';
import { Producto } from '../models/Producto.model.js';
import { Promocion } from '../models/Promocion.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import { evaluateStockAlertForProductBranch } from './inventory.service.js';
import {
  CanalNotificacion,
  CondicionVenta,
  EstadoPedido,
  EstadoProducto,
} from '../types/enums.js';

// ---------------------------------------------------------------------------
// Constantes y DTOs compartidos (HU-18, HU-22)
// ---------------------------------------------------------------------------

/** Texto visible de cada estado del pedido (RN-12). */
export const ESTADO_PEDIDO_TEXTO: Record<EstadoPedido, string> = {
  [EstadoPedido.PENDIENTE]: 'Pendiente',
  [EstadoPedido.EN_PREPARACION]: 'En preparación',
  [EstadoPedido.LISTO_PARA_RETIRO]: 'Listo para retiro',
  [EstadoPedido.ENTREGADO]: 'Entregado',
  [EstadoPedido.CANCELADO]: 'Cancelado',
};

export const LEYENDA_COMPROBANTE =
  'Comprobante de pedido sin valor fiscal. El pago se realiza en la farmacia al retirar.';

export const AVISO_PLAZO_RETIRO = `Cuando el pedido esté «Listo para retiro», tienes ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas para retirarlo; después se cancela automáticamente.`;

export const MOTIVO_CANCELACION_AUTO_48H = `Cancelado automáticamente por vencer el plazo de ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas para retiro.`;

export const ESTADOS_CANCELABLES_CLIENTE: readonly EstadoPedido[] = [
  EstadoPedido.PENDIENTE,
  EstadoPedido.EN_PREPARACION,
  EstadoPedido.LISTO_PARA_RETIRO,
];

interface SucursalPoblada {
  _id: unknown;
  nombre: string;
  direccion?: string;
  municipio?: string;
  telefono?: string;
  horario?: string;
}

export interface PedidoResumenDTO {
  id: string;
  numero: string;
  fecha: Date;
  sucursal: { id: string; nombre: string } | null;
  total: number;
  estado: EstadoPedido;
  estadoTexto: string;
}

export interface ComprobantePedidoDTO {
  id: string;
  numero: string;
  fecha: Date;
  estado: EstadoPedido;
  estadoTexto: string;
  sucursal: {
    id: string;
    nombre: string;
    direccion: string;
    municipio: string;
    telefono: string;
    horario: string;
  } | null;
  items: Array<{
    productoId: string;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }>;
  total: number;
  fechaLimiteRetiro: Date | null;
  motivoCancelacion: string | null;
  plazoRetiroHoras: number;
  avisoRetiro: string;
  leyenda: string;
}

export interface OrderStockAdjustmentItem {
  productoId: string;
  nombre: string;
  solicitado: number;
  disponible: number;
  motivo: string;
}

export class InsufficientStockError extends AppError {
  public readonly itemsAjustar: OrderStockAdjustmentItem[];

  constructor(message: string, itemsAjustar: OrderStockAdjustmentItem[]) {
    super(message, 409);
    this.itemsAjustar = itemsAjustar;
    Object.setPrototypeOf(this, InsufficientStockError.prototype);
  }
}

const roundCurrency = (valor: number): number => Math.round(valor * 100) / 100;

const calcularDisponible = (cantidad: number, reservada = 0): number =>
  Math.max(0, cantidad - reservada);

const generateOrderNumber = (fecha: Date): string => {
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PED-${yyyy}${mm}${dd}-${suffix}`;
};

const formatSucursalDTO = (s: SucursalPoblada | null) =>
  s
    ? {
        id: String(s._id),
        nombre: s.nombre,
        direccion: s.direccion ?? '',
        municipio: s.municipio ?? '',
        telefono: s.telefono ?? '',
        horario: s.horario ?? '',
      }
    : null;

const buildComprobanteDTO = (
  pedido: {
    _id: unknown;
    numero: string;
    fecha: Date;
    estado: EstadoPedido;
    items: Array<{
      productoId: unknown;
      nombre: string;
      cantidad: number;
      precioUnitario: number;
      subtotal: number;
    }>;
    total: number;
    fechaLimiteRetiro?: Date | null;
    motivoCancelacion?: string | null;
  },
  sucursal: SucursalPoblada | null,
): ComprobantePedidoDTO => ({
  id: String(pedido._id),
  numero: pedido.numero,
  fecha: pedido.fecha,
  estado: pedido.estado,
  estadoTexto: ESTADO_PEDIDO_TEXTO[pedido.estado],
  sucursal: formatSucursalDTO(sucursal),
  items: pedido.items.map((item) => ({
    productoId: String(item.productoId),
    nombre: item.nombre,
    cantidad: item.cantidad,
    precioUnitario: item.precioUnitario,
    subtotal: item.subtotal,
  })),
  total: pedido.total,
  fechaLimiteRetiro: pedido.fechaLimiteRetiro ?? null,
  motivoCancelacion: pedido.motivoCancelacion ?? null,
  plazoRetiroHoras: BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS,
  avisoRetiro: AVISO_PLAZO_RETIRO,
  leyenda: LEYENDA_COMPROBANTE,
});

const syncStockAlertsForOrderItems = async (
  items: ReadonlyArray<{ productoId: unknown }>,
  sucursalId: unknown,
): Promise<void> => {
  const branchIdStr = String(sucursalId);
  for (const item of items) {
    try {
      await evaluateStockAlertForProductBranch(String(item.productoId), branchIdStr);
    } catch {
      // No bloquear la operación de pedido si falla la sincronización de alerta auxiliar
    }
  }
};

const releaseOrderReservations = async (
  items: ReadonlyArray<{ productoId: unknown; cantidad: number }>,
  sucursalId: unknown,
  options: { skipAlertSync?: boolean } = {},
): Promise<void> => {
  for (const item of items) {
    await Existencia.updateOne({ productoId: item.productoId, sucursalId }, [
      {
        $set: {
          reservada: {
            $max: [0, { $subtract: ['$reservada', item.cantidad] }],
          },
        },
      },
    ]);
  }
  if (!options.skipAlertSync) {
    await syncStockAlertsForOrderItems(items, sucursalId);
  }
};

const isOrderOverdue = (
  estado: EstadoPedido,
  fechaLimiteRetiro?: Date | null,
  ahora = new Date(),
): boolean => {
  if (estado !== EstadoPedido.LISTO_PARA_RETIRO || !fechaLimiteRetiro) {
    return false;
  }
  return new Date(fechaLimiteRetiro).getTime() <= ahora.getTime();
};

const formatFechaHora = (fecha: Date): string =>
  new Intl.DateTimeFormat('es-SV', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fecha);

const registerOrderNotification = async (params: {
  usuarioId: unknown;
  pedidoId: unknown;
  mensaje: string;
}): Promise<void> => {
  if (!params.usuarioId || !params.pedidoId) return;
  await Notificacion.create({
    usuarioId: params.usuarioId,
    pedidoId: params.pedidoId,
    fecha: new Date(),
    canal: CanalNotificacion.SISTEMA,
    mensaje: params.mensaje,
    enviada: true,
    leida: false,
  });
};

const expireSingleOverdueOrder = async (
  pedidoId: unknown,
  items: ReadonlyArray<{ productoId: unknown; cantidad: number }>,
  sucursalId: unknown,
  ahora = new Date(),
  notifyContext?: { clienteId?: unknown; numero?: string },
): Promise<boolean> => {
  const updated = await Pedido.findOneAndUpdate(
    {
      _id: pedidoId,
      estado: EstadoPedido.LISTO_PARA_RETIRO,
      fechaLimiteRetiro: { $lte: ahora },
    },
    {
      $set: {
        estado: EstadoPedido.CANCELADO,
        motivoCancelacion: MOTIVO_CANCELACION_AUTO_48H,
      },
    },
    { new: true },
  );

  if (!updated) {
    return false;
  }

  await releaseOrderReservations(items, sucursalId);

  if (notifyContext?.clienteId) {
    const numeroTexto = notifyContext.numero ? ` ${notifyContext.numero}` : '';
    await registerOrderNotification({
      usuarioId: notifyContext.clienteId,
      pedidoId,
      mensaje: `Tu pedido${numeroTexto} fue cancelado automáticamente. Motivo: ${MOTIVO_CANCELACION_AUTO_48H}`,
    });
  }

  return true;
};

// ---------------------------------------------------------------------------
// HU-18: Historial y estado de mis pedidos
// ---------------------------------------------------------------------------

/**
 * Pedidos del cliente autenticado, del más reciente al más antiguo.
 * El filtro por clienteId garantiza que el cliente solo ve sus propios pedidos.
 */
export const listMyOrders = async (clienteId: string): Promise<PedidoResumenDTO[]> => {
  const pedidos = await Pedido.find({ clienteId })
    .select('numero fecha sucursalId total estado')
    .populate<{ sucursalId: SucursalPoblada | null }>('sucursalId', 'nombre')
    .sort({ fecha: -1, _id: -1 })
    .lean();

  return pedidos.map((p) => ({
    id: String(p._id),
    numero: p.numero,
    fecha: p.fecha,
    sucursal: p.sucursalId ? { id: String(p.sucursalId._id), nombre: p.sucursalId.nombre } : null,
    total: p.total,
    estado: p.estado,
    estadoTexto: ESTADO_PEDIDO_TEXTO[p.estado],
  }));
};

/**
 * Comprobante de un pedido del cliente autenticado.
 * Se busca por id y clienteId a la vez: si el pedido no existe o pertenece a otro cliente,
 * se responde «Pedido no encontrado.» (404) para no revelar pedidos ajenos.
 */
export const getOrderReceipt = async (
  pedidoId: string,
  clienteId: string,
): Promise<ComprobantePedidoDTO> => {
  const pedido = await Pedido.findOne({ _id: pedidoId, clienteId })
    .populate<{
      sucursalId: SucursalPoblada | null;
    }>('sucursalId', 'nombre direccion municipio telefono horario')
    .lean();

  if (!pedido) {
    throw new AppError('Pedido no encontrado.', 404);
  }

  const s = pedido.sucursalId;
  if (isOrderOverdue(pedido.estado, pedido.fechaLimiteRetiro) && s) {
    const expired = await expireSingleOverdueOrder(pedido._id, pedido.items, s._id, new Date(), {
      clienteId,
      numero: pedido.numero,
    });
    if (expired) {
      return buildComprobanteDTO(
        {
          ...pedido,
          estado: EstadoPedido.CANCELADO,
          motivoCancelacion: MOTIVO_CANCELACION_AUTO_48H,
        },
        s,
      );
    }
  }

  return buildComprobanteDTO(pedido, s);
};

// ---------------------------------------------------------------------------
// HU-22: Confirmar pedido, reserva de stock, cancelación (manual y 48 h)
// ---------------------------------------------------------------------------

/**
 * Cancela automáticamente todos los pedidos en estado LISTO_PARA_RETIRO cuyo
 * plazo de 48 horas ya venció, liberando su reserva de existencias una sola vez.
 */
export const expireOverdueOrders = async (
  filter: { clienteId?: unknown; sucursalId?: unknown } = {},
  ahora = new Date(),
): Promise<number> => {
  const vencidos = await Pedido.find({
    ...filter,
    estado: EstadoPedido.LISTO_PARA_RETIRO,
    fechaLimiteRetiro: { $ne: null, $lte: ahora },
  })
    .select('_id numero clienteId sucursalId items')
    .lean();

  let cancelados = 0;
  for (const p of vencidos) {
    const expired = await expireSingleOverdueOrder(p._id, p.items, p.sucursalId, ahora, {
      clienteId: p.clienteId,
      numero: p.numero,
    });
    if (expired) {
      cancelados += 1;
    }
  }

  return cancelados;
};

/**
 * Revalida el stock de todos los ítems del carrito en su sucursal, reserva las
 * cantidades de forma condicionada (con rollback compensatorio si falla), crea el
 * pedido en estado Pendiente con precios vigentes, vacía el carrito y devuelve
 * el comprobante sin valor fiscal.
 */
export const createOrderFromCart = async (clienteId: string): Promise<ComprobantePedidoDTO> => {
  const carrito = await Carrito.findOne({ clienteId });
  if (!carrito || carrito.items.length === 0) {
    throw new AppError(
      'Tu carrito está vacío. Agrega al menos un producto antes de confirmar tu pedido.',
      400,
    );
  }

  const sucursal = await Sucursal.findOne({ _id: carrito.sucursalId, activa: true })
    .select('nombre direccion municipio telefono horario')
    .lean();

  if (!sucursal) {
    throw new AppError('La sucursal seleccionada ya no se encuentra disponible.', 404);
  }

  // Consolidar por productoId por seguridad si existiera alguna entrada repetida
  const cantidadesPorProducto = new Map<
    string,
    { productoId: Types.ObjectId; cantidad: number }
  >();
  for (const item of carrito.items) {
    const pid = String(item.productoId);
    const prev = cantidadesPorProducto.get(pid);
    if (prev) {
      prev.cantidad += item.cantidad;
    } else {
      cantidadesPorProducto.set(pid, {
        productoId: item.productoId,
        cantidad: item.cantidad,
      });
    }
  }

  const itemsConsolidados = Array.from(cantidadesPorProducto.values());
  const productoIds = itemsConsolidados.map((i) => i.productoId);
  const ahora = new Date();

  const [productos, existencias, promociones] = await Promise.all([
    Producto.find({ _id: { $in: productoIds } })
      .select('nombre precio condicionVenta estado')
      .lean(),
    Existencia.find({ sucursalId: carrito.sucursalId, productoId: { $in: productoIds } })
      .select('productoId cantidad reservada')
      .lean(),
    Promocion.find({
      productoId: { $in: productoIds },
      activa: true,
      fechaInicio: { $lte: ahora },
      fechaFin: { $gte: ahora },
    })
      .select('productoId precioPromocional')
      .lean(),
  ]);

  const productoMap = new Map(productos.map((p) => [String(p._id), p]));
  const existenciaMap = new Map(existencias.map((e) => [String(e.productoId), e]));
  const promocionMap = new Map<string, number>();

  for (const promo of promociones) {
    const pid = String(promo.productoId);
    const actual = promocionMap.get(pid);
    if (actual === undefined || promo.precioPromocional < actual) {
      promocionMap.set(pid, promo.precioPromocional);
    }
  }

  const itemsAjustar: OrderStockAdjustmentItem[] = [];
  const detalleItems: IDetallePedido[] = [];

  for (const item of itemsConsolidados) {
    const pid = String(item.productoId);
    const producto = productoMap.get(pid);

    if (!producto || producto.estado !== EstadoProducto.PUBLICADO) {
      itemsAjustar.push({
        productoId: pid,
        nombre: producto?.nombre ?? 'Producto no disponible',
        solicitado: item.cantidad,
        disponible: 0,
        motivo: 'Este producto ya no está disponible en el catálogo.',
      });
      continue;
    }

    if (producto.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      itemsAjustar.push({
        productoId: pid,
        nombre: producto.nombre,
        solicitado: item.cantidad,
        disponible: 0,
        motivo:
          'Este medicamento requiere receta médica y solo puede adquirirse presencialmente en la farmacia.',
      });
      continue;
    }

    const existencia = existenciaMap.get(pid);
    const disponible = existencia
      ? calcularDisponible(existencia.cantidad, existencia.reservada ?? 0)
      : 0;

    if (disponible < item.cantidad) {
      itemsAjustar.push({
        productoId: pid,
        nombre: producto.nombre,
        solicitado: item.cantidad,
        disponible,
        motivo:
          disponible === 0
            ? 'Agotado en esta sucursal.'
            : `Solo hay ${disponible} ${disponible === 1 ? 'unidad disponible' : 'unidades disponibles'} en esta sucursal.`,
      });
      continue;
    }

    const precioUnitario = promocionMap.get(pid) ?? producto.precio;
    const subtotal = roundCurrency(precioUnitario * item.cantidad);
    detalleItems.push({
      productoId: item.productoId,
      nombre: producto.nombre,
      cantidad: item.cantidad,
      precioUnitario,
      subtotal,
    });
  }

  if (itemsAjustar.length > 0) {
    throw new InsufficientStockError(
      'Algunos productos de tu carrito requieren ajuste por disponibilidad antes de confirmar el pedido.',
      itemsAjustar,
    );
  }

  // Reservar stock de forma condicionada; si alguno falla por concurrencia, revertir todos
  const reservadas: Array<{ productoId: Types.ObjectId; cantidad: number }> = [];
  try {
    for (const item of detalleItems) {
      const updated = await Existencia.findOneAndUpdate(
        {
          productoId: item.productoId,
          sucursalId: carrito.sucursalId,
          $expr: { $gte: [{ $subtract: ['$cantidad', '$reservada'] }, item.cantidad] },
        },
        { $inc: { reservada: item.cantidad } },
        { new: true },
      );

      if (!updated) {
        await releaseOrderReservations(reservadas, carrito.sucursalId, { skipAlertSync: true });
        const actual = await Existencia.findOne({
          productoId: item.productoId,
          sucursalId: carrito.sucursalId,
        })
          .select('cantidad reservada')
          .lean();
        const disponibleActual = actual
          ? calcularDisponible(actual.cantidad, actual.reservada ?? 0)
          : 0;

        throw new InsufficientStockError(
          'Las existencias cambiaron mientras confirmabas tu pedido. Revisa los productos indicados.',
          [
            {
              productoId: String(item.productoId),
              nombre: item.nombre,
              solicitado: item.cantidad,
              disponible: disponibleActual,
              motivo:
                disponibleActual === 0
                  ? 'Agotado en esta sucursal.'
                  : `Solo hay ${disponibleActual} ${disponibleActual === 1 ? 'unidad disponible' : 'unidades disponibles'} en esta sucursal.`,
            },
          ],
        );
      }

      reservadas.push({ productoId: item.productoId, cantidad: item.cantidad });
    }
  } catch (err) {
    if (!(err instanceof InsufficientStockError) && reservadas.length > 0) {
      await releaseOrderReservations(reservadas, carrito.sucursalId, { skipAlertSync: true });
    }
    throw err;
  }

  const total = roundCurrency(detalleItems.reduce((acc, i) => acc + i.subtotal, 0));
  const fechaPedido = new Date();

  let pedidoCreado;
  try {
    pedidoCreado = await Pedido.create({
      numero: generateOrderNumber(fechaPedido),
      clienteId,
      sucursalId: carrito.sucursalId,
      empleadoId: null,
      fecha: fechaPedido,
      estado: EstadoPedido.PENDIENTE,
      items: detalleItems,
      total,
      fechaLimiteRetiro: null,
      motivoCancelacion: null,
    });
  } catch (err) {
    await releaseOrderReservations(reservadas, carrito.sucursalId, { skipAlertSync: true });
    throw err;
  }

  carrito.items = [];
  carrito.fechaActualizacion = new Date();
  await carrito.save();

  await syncStockAlertsForOrderItems(detalleItems, carrito.sucursalId);

  await registerOrderNotification({
    usuarioId: clienteId,
    pedidoId: pedidoCreado._id,
    mensaje: `Pedido ${pedidoCreado.numero} confirmado en ${sucursal.nombre} por $${total.toFixed(2)}. Te avisaremos cuando esté listo para retiro.`,
  });

  return buildComprobanteDTO(pedidoCreado, sucursal);
};

/**
 * Permite al cliente cancelar un pedido propio mientras se encuentre en estado
 * Pendiente, En preparación o Listo para retiro, liberando su reserva de stock.
 */
export const cancelOrderByClient = async (
  pedidoId: string,
  clienteId: string,
  motivo?: string,
): Promise<{ message: string; comprobante: ComprobantePedidoDTO }> => {
  const pedido = await Pedido.findOne({ _id: pedidoId, clienteId })
    .populate<{
      sucursalId: SucursalPoblada | null;
    }>('sucursalId', 'nombre direccion municipio telefono horario')
    .lean();

  if (!pedido) {
    throw new AppError('Pedido no encontrado.', 404);
  }

  const sucursal = pedido.sucursalId;
  const sucursalId = sucursal ? sucursal._id : pedido.sucursalId;

  if (isOrderOverdue(pedido.estado, pedido.fechaLimiteRetiro)) {
    await expireSingleOverdueOrder(pedido._id, pedido.items, sucursalId, new Date(), {
      clienteId,
      numero: pedido.numero,
    });
    return {
      message:
        'El pedido ya había superado el plazo de 48 horas y fue cancelado automáticamente liberando la reserva.',
      comprobante: buildComprobanteDTO(
        {
          ...pedido,
          estado: EstadoPedido.CANCELADO,
          motivoCancelacion: MOTIVO_CANCELACION_AUTO_48H,
        },
        sucursal,
      ),
    };
  }

  if (pedido.estado === EstadoPedido.ENTREGADO) {
    throw new AppError('No es posible cancelar un pedido que ya fue entregado.', 400);
  }

  if (pedido.estado === EstadoPedido.CANCELADO) {
    throw new AppError('Este pedido ya se encuentra cancelado.', 400);
  }

  if (!ESTADOS_CANCELABLES_CLIENTE.includes(pedido.estado)) {
    throw new AppError('Este pedido no puede cancelarse en su estado actual.', 400);
  }

  const motivoFinal = motivo?.trim() || 'Cancelado por el cliente.';

  const updated = await Pedido.findOneAndUpdate(
    {
      _id: pedido._id,
      clienteId,
      estado: { $in: ESTADOS_CANCELABLES_CLIENTE },
    },
    {
      $set: {
        estado: EstadoPedido.CANCELADO,
        motivoCancelacion: motivoFinal,
      },
    },
    { new: true },
  );

  if (!updated) {
    throw new AppError('El estado del pedido cambió y ya no puede cancelarse.', 409);
  }

  await releaseOrderReservations(pedido.items, sucursalId);

  await registerOrderNotification({
    usuarioId: clienteId,
    pedidoId: pedido._id,
    mensaje: `Tu pedido ${pedido.numero} ha sido cancelado. Motivo: ${motivoFinal}`,
  });

  return {
    message: 'Pedido cancelado correctamente y existencias liberadas.',
    comprobante: buildComprobanteDTO(
      {
        ...pedido,
        estado: EstadoPedido.CANCELADO,
        motivoCancelacion: motivoFinal,
      },
      sucursal,
    ),
  };
};

// ---------------------------------------------------------------------------
// HU-17: Gestión de pedidos por sucursal (Empleado)
// ---------------------------------------------------------------------------

/** Matriz estricta de transiciones permitidas para el empleado (HU-17). */
export const ALLOWED_STATUS_TRANSITIONS: Record<EstadoPedido, readonly EstadoPedido[]> = {
  [EstadoPedido.PENDIENTE]: [EstadoPedido.EN_PREPARACION, EstadoPedido.CANCELADO],
  [EstadoPedido.EN_PREPARACION]: [EstadoPedido.LISTO_PARA_RETIRO, EstadoPedido.CANCELADO],
  [EstadoPedido.LISTO_PARA_RETIRO]: [EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO],
  [EstadoPedido.ENTREGADO]: [],
  [EstadoPedido.CANCELADO]: [],
};

interface ClientePoblado {
  _id: unknown;
  nombre: string;
  correo?: string;
  telefono?: string;
}

export interface BranchOrderDTO {
  id: string;
  numero: string;
  fecha: Date;
  estado: EstadoPedido;
  estadoTexto: string;
  cliente: {
    id: string;
    nombre: string;
    correo: string;
    telefono: string;
  } | null;
  items: Array<{
    productoId: string;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }>;
  total: number;
  fechaLimiteRetiro: Date | null;
  motivoCancelacion: string | null;
  transicionesPermitidas: EstadoPedido[];
}

export interface BranchOrdersListDTO {
  sucursal: { id: string; nombre: string } | null;
  pedidos: BranchOrderDTO[];
}

export interface UpdateOrderStatusInput {
  pedidoId: string;
  sucursalId: string;
  empleadoId: string;
  nuevoEstado: EstadoPedido;
  motivoCancelacion?: string;
}

const buildBranchOrderDTO = (pedido: {
  _id: unknown;
  numero: string;
  fecha: Date;
  estado: EstadoPedido;
  clienteId: ClientePoblado | null;
  items: Array<{
    productoId: unknown;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }>;
  total: number;
  fechaLimiteRetiro?: Date | null;
  motivoCancelacion?: string | null;
}): BranchOrderDTO => {
  const c = pedido.clienteId;
  return {
    id: String(pedido._id),
    numero: pedido.numero,
    fecha: pedido.fecha,
    estado: pedido.estado,
    estadoTexto: ESTADO_PEDIDO_TEXTO[pedido.estado],
    cliente: c
      ? {
          id: String(c._id),
          nombre: c.nombre,
          correo: c.correo ?? '',
          telefono: c.telefono ?? '',
        }
      : null,
    items: pedido.items.map((item) => ({
      productoId: String(item.productoId),
      nombre: item.nombre,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario,
      subtotal: item.subtotal,
    })),
    total: pedido.total,
    fechaLimiteRetiro: pedido.fechaLimiteRetiro ?? null,
    motivoCancelacion: pedido.motivoCancelacion ?? null,
    transicionesPermitidas: [...ALLOWED_STATUS_TRANSITIONS[pedido.estado]],
  };
};

const deductDeliveredStock = async (
  items: ReadonlyArray<{ productoId: unknown; cantidad: number }>,
  sucursalId: unknown,
): Promise<void> => {
  for (const item of items) {
    await Existencia.updateOne({ productoId: item.productoId, sucursalId }, [
      {
        $set: {
          cantidad: {
            $max: [0, { $subtract: ['$cantidad', item.cantidad] }],
          },
          reservada: {
            $max: [0, { $subtract: ['$reservada', item.cantidad] }],
          },
        },
      },
    ]);
  }
  await syncStockAlertsForOrderItems(items, sucursalId);
};

/**
 * Lista únicamente los pedidos de la sucursal asignada al empleado, ordenados
 * cronológicamente por llegada (más antiguo primero), venciendo previamente
 * cualquier pedido con más de 48 h en «Listo para retiro».
 */
export const listBranchOrders = async (
  sucursalId: string,
  estado?: EstadoPedido,
): Promise<BranchOrdersListDTO> => {
  await expireOverdueOrders({ sucursalId });

  const query: Record<string, unknown> = { sucursalId };
  if (estado) {
    query.estado = estado;
  }

  const [sucursal, pedidos] = await Promise.all([
    Sucursal.findOne({ _id: sucursalId }).select('nombre').lean(),
    Pedido.find(query)
      .populate<{ clienteId: ClientePoblado | null }>('clienteId', 'nombre correo telefono')
      .sort({ fecha: 1, _id: 1 })
      .lean(),
  ]);

  return {
    sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
    pedidos: pedidos.map((p) => buildBranchOrderDTO(p)),
  };
};

/**
 * Actualiza el estado de un pedido perteneciente a la sucursal del empleado
 * respetando estrictamente la matriz de transiciones, exigiendo motivo en
 * cancelaciones y ajustando el inventario al entregar o cancelar.
 */
export const updateOrderStatusByStaff = async (
  input: UpdateOrderStatusInput,
): Promise<{ message: string; pedido: BranchOrderDTO }> => {
  const { pedidoId, sucursalId, empleadoId, nuevoEstado, motivoCancelacion } = input;

  const pedido = await Pedido.findOne({ _id: pedidoId, sucursalId })
    .populate<{ clienteId: ClientePoblado | null }>('clienteId', 'nombre correo telefono')
    .populate<{ sucursalId: SucursalPoblada | null }>('sucursalId', 'nombre direccion')
    .lean();

  if (!pedido) {
    throw new AppError('Pedido no encontrado en tu sucursal.', 404);
  }

  const clienteNotifId =
    pedido.clienteId && typeof pedido.clienteId === 'object' && '_id' in pedido.clienteId
      ? pedido.clienteId._id
      : pedido.clienteId;

  const sucursalObj =
    pedido.sucursalId && typeof pedido.sucursalId === 'object' && 'nombre' in pedido.sucursalId
      ? pedido.sucursalId
      : null;
  const sucursalNombre = sucursalObj?.nombre ?? 'tu sucursal';

  if (isOrderOverdue(pedido.estado, pedido.fechaLimiteRetiro)) {
    await expireSingleOverdueOrder(pedido._id, pedido.items, sucursalId, new Date(), {
      clienteId: clienteNotifId,
      numero: pedido.numero,
    });
    throw new AppError(
      `El pedido superó el plazo de ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas para retiro y fue cancelado automáticamente.`,
      400,
    );
  }

  const permitidos = ALLOWED_STATUS_TRANSITIONS[pedido.estado];
  if (!permitidos.includes(nuevoEstado)) {
    throw new AppError(
      `Transición no permitida: no se puede cambiar un pedido de «${ESTADO_PEDIDO_TEXTO[pedido.estado]}» a «${ESTADO_PEDIDO_TEXTO[nuevoEstado]}».`,
      400,
    );
  }

  const motivoLimpio = motivoCancelacion?.trim() ?? '';
  if (nuevoEstado === EstadoPedido.CANCELADO && motivoLimpio.length < 5) {
    throw new AppError(
      'Debes indicar un motivo de cancelación (mínimo 5 caracteres) para cancelar el pedido.',
      400,
    );
  }

  const now = new Date();
  const updateFields: Record<string, unknown> = {
    estado: nuevoEstado,
    empleadoId,
  };

  let nuevaFechaLimite: Date | null = pedido.fechaLimiteRetiro ?? null;
  let nuevoMotivo: string | null = pedido.motivoCancelacion ?? null;

  if (nuevoEstado === EstadoPedido.LISTO_PARA_RETIRO) {
    nuevaFechaLimite = new Date(
      now.getTime() + BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS * 60 * 60 * 1000,
    );
    updateFields.fechaLimiteRetiro = nuevaFechaLimite;
  }

  if (nuevoEstado === EstadoPedido.CANCELADO) {
    nuevoMotivo = motivoLimpio;
    updateFields.motivoCancelacion = nuevoMotivo;
  }

  const updated = await Pedido.findOneAndUpdate(
    {
      _id: pedido._id,
      sucursalId,
      estado: pedido.estado,
    },
    { $set: updateFields },
    { new: true },
  );

  if (!updated) {
    throw new AppError(
      'El estado del pedido cambió recientemente. Actualiza el listado e intenta de nuevo.',
      409,
    );
  }

  if (nuevoEstado === EstadoPedido.ENTREGADO) {
    await deductDeliveredStock(pedido.items, sucursalId);
    // Punto de integración cierre Parte 2: evaluar alerta de stock (HU-19)
  } else if (nuevoEstado === EstadoPedido.CANCELADO) {
    await releaseOrderReservations(pedido.items, sucursalId);
  }

  // HU-23: registrar notificación automática al cliente por cambio de estado
  let mensajeNotificacion = '';
  if (nuevoEstado === EstadoPedido.EN_PREPARACION) {
    mensajeNotificacion = `Tu pedido ${pedido.numero} en ${sucursalNombre} está ahora en preparación.`;
  } else if (nuevoEstado === EstadoPedido.LISTO_PARA_RETIRO) {
    const limiteTexto = nuevaFechaLimite ? ` (antes del ${formatFechaHora(nuevaFechaLimite)})` : '';
    const direccionTexto = sucursalObj?.direccion ? ` — ${sucursalObj.direccion}` : '';
    mensajeNotificacion = `Tu pedido ${pedido.numero} está listo para retiro en ${sucursalNombre}${direccionTexto}. Recuerda presentar tu comprobante y retirarlo dentro del plazo de ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas${limiteTexto}.`;
  } else if (nuevoEstado === EstadoPedido.ENTREGADO) {
    mensajeNotificacion = `Tu pedido ${pedido.numero} ha sido entregado en ${sucursalNombre}. ¡Gracias por tu compra!`;
  } else if (nuevoEstado === EstadoPedido.CANCELADO) {
    mensajeNotificacion = `Tu pedido ${pedido.numero} en ${sucursalNombre} fue cancelado. Motivo: ${nuevoMotivo ?? 'Cancelado por la sucursal.'}`;
  }

  if (mensajeNotificacion) {
    await registerOrderNotification({
      usuarioId: clienteNotifId,
      pedidoId: pedido._id,
      mensaje: mensajeNotificacion,
    });
  }

  const mensajesPorEstado: Record<EstadoPedido, string> = {
    [EstadoPedido.PENDIENTE]: 'Estado actualizado a Pendiente.',
    [EstadoPedido.EN_PREPARACION]: 'El pedido pasó a «En preparación».',
    [EstadoPedido.LISTO_PARA_RETIRO]: `El pedido está «Listo para retiro» (plazo de ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas).`,
    [EstadoPedido.ENTREGADO]: 'Pedido marcado como «Entregado» y existencias descontadas.',
    [EstadoPedido.CANCELADO]: 'Pedido cancelado y existencias reservadas liberadas.',
  };

  return {
    message: mensajesPorEstado[nuevoEstado],
    pedido: buildBranchOrderDTO({
      ...pedido,
      estado: nuevoEstado,
      fechaLimiteRetiro: nuevaFechaLimite,
      motivoCancelacion: nuevoMotivo,
    }),
  };
};

// ---------------------------------------------------------------------------
// HU-23: Notificaciones del cliente (historial y marcado como leída)
// ---------------------------------------------------------------------------

interface PedidoNotifPoblado {
  _id: unknown;
  numero?: string;
  estado?: EstadoPedido;
}

export interface NotificationItemDTO {
  id: string;
  pedidoId: string;
  pedidoNumero: string | null;
  pedidoEstado: EstadoPedido | null;
  fecha: Date;
  canal: CanalNotificacion;
  mensaje: string;
  leida: boolean;
}

export interface ClientNotificationsListDTO {
  noLeidas: number;
  notificaciones: NotificationItemDTO[];
}

const buildNotificationDTO = (n: {
  _id: unknown;
  pedidoId: PedidoNotifPoblado | unknown;
  fecha: Date;
  canal: CanalNotificacion;
  mensaje: string;
  leida: boolean;
}): NotificationItemDTO => {
  const pedidoObj =
    n.pedidoId && typeof n.pedidoId === 'object' && '_id' in n.pedidoId
      ? (n.pedidoId as PedidoNotifPoblado)
      : null;

  return {
    id: String(n._id),
    pedidoId: pedidoObj ? String(pedidoObj._id) : String(n.pedidoId),
    pedidoNumero: pedidoObj?.numero ?? null,
    pedidoEstado: pedidoObj?.estado ?? null,
    fecha: n.fecha,
    canal: n.canal,
    mensaje: n.mensaje,
    leida: Boolean(n.leida),
  };
};

/**
 * Lista todas las notificaciones del cliente autenticado (más recientes primero)
 * junto con el contador de notificaciones sin leer.
 */
export const listClientNotifications = async (
  clienteId: string,
): Promise<ClientNotificationsListDTO> => {
  const docs = await Notificacion.find({ usuarioId: clienteId })
    .populate<{ pedidoId: PedidoNotifPoblado | null }>('pedidoId', 'numero estado')
    .sort({ fecha: -1, _id: -1 })
    .lean();

  const notificaciones = docs.map((doc) => buildNotificationDTO(doc));
  const noLeidas = notificaciones.filter((n) => !n.leida).length;

  return {
    noLeidas,
    notificaciones,
  };
};

/**
 * Marca una notificación propia del cliente como leída.
 * Si no existe o pertenece a otro usuario, responde 404.
 */
export const markClientNotificationAsRead = async (
  notificacionId: string,
  clienteId: string,
): Promise<{ message: string; notificacion: NotificationItemDTO }> => {
  const updated = await Notificacion.findOneAndUpdate(
    { _id: notificacionId, usuarioId: clienteId },
    { $set: { leida: true } },
    { new: true },
  )
    .populate<{ pedidoId: PedidoNotifPoblado | null }>('pedidoId', 'numero estado')
    .lean();

  if (!updated) {
    throw new AppError('Notificación no encontrada.', 404);
  }

  return {
    message: 'Notificación marcada como leída.',
    notificacion: buildNotificationDTO(updated),
  };
};
