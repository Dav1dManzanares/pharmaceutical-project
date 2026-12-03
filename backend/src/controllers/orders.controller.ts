// Controlador HTTP de pedidos y notificaciones (HU-17, HU-18, HU-22, HU-23)
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware.js';
import * as ordersService from '../services/orders.service.js';
import { EstadoPedido } from '../types/enums.js';

/** Id del cliente autenticado; requireAuth ya lo garantiza, se valida por seguridad. */
const clienteAutenticado = (req: Request): string => {
  if (!req.user) {
    throw new AppError('Se requiere iniciar sesión para realizar esta acción.', 401);
  }
  return req.user.id;
};

// HU-18: GET /api/orders/my — pedidos del cliente autenticado, del más reciente al más antiguo
export const getMyOrders = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const pedidos = await ordersService.listMyOrders(clienteAutenticado(req));
    res.status(200).json({ pedidos });
  } catch (error) {
    next(error);
  }
};

const orderParamsSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Pedido no válido.'),
});

const cancelOrderBodySchema = z.object({
  motivo: z
    .string()
    .trim()
    .max(250, 'El motivo de cancelación no puede superar los 250 caracteres.')
    .optional(),
});

const branchOrdersQuerySchema = z.object({
  estado: z.nativeEnum(EstadoPedido).optional(),
});

const updateOrderStatusBodySchema = z.object({
  estado: z.nativeEnum(EstadoPedido, {
    errorMap: () => ({ message: 'Estado de pedido no válido.' }),
  }),
  motivoCancelacion: z
    .string()
    .trim()
    .max(250, 'El motivo de cancelación no puede superar los 250 caracteres.')
    .optional(),
});

const empleadoConSucursal = (req: Request): { empleadoId: string; sucursalId: string } => {
  if (!req.user) {
    throw new AppError('Se requiere iniciar sesión para realizar esta acción.', 401);
  }
  if (!req.user.sucursalId) {
    throw new AppError('Tu cuenta de empleado no tiene una sucursal asignada.', 403);
  }
  return { empleadoId: req.user.id, sucursalId: req.user.sucursalId };
};

// HU-18: GET /api/orders/:id/receipt — comprobante de un pedido propio del cliente
export const getReceipt = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = clienteAutenticado(req);
    const { id } = orderParamsSchema.parse(req.params);
    const comprobante = await ordersService.getOrderReceipt(id, clienteId);
    res.status(200).json({ comprobante });
  } catch (error) {
    next(error);
  }
};

// HU-22: POST /api/orders — confirmar pedido desde carrito, reservar stock y generar comprobante
export const createOrder = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = clienteAutenticado(req);
    const comprobante = await ordersService.createOrderFromCart(clienteId);
    res.status(201).json({
      message: 'Pedido confirmado correctamente.',
      comprobante,
    });
  } catch (error) {
    if (error instanceof ordersService.InsufficientStockError) {
      res.status(error.statusCode).json({
        message: error.message,
        itemsAjustar: error.itemsAjustar,
      });
      return;
    }
    next(error);
  }
};

// HU-22: POST /api/orders/:id/cancel — cancelar pedido propio y liberar reserva de stock
export const cancelOrder = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = clienteAutenticado(req);
    const { id } = orderParamsSchema.parse(req.params);
    const body = cancelOrderBodySchema.parse(req.body ?? {});
    const resultado = await ordersService.cancelOrderByClient(id, clienteId, body.motivo);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-17: GET /api/orders/branch — pedidos de la sucursal del empleado por orden de llegada
export const getBranchOrders = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { sucursalId } = empleadoConSucursal(req);
    const { estado } = branchOrdersQuerySchema.parse(req.query);
    const resultado = await ordersService.listBranchOrders(sucursalId, estado);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-17: PATCH /api/orders/:id/status — actualizar estado validando transiciones e inventario
export const updateOrderStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { empleadoId, sucursalId } = empleadoConSucursal(req);
    const { id } = orderParamsSchema.parse(req.params);
    const { estado, motivoCancelacion } = updateOrderStatusBodySchema.parse(req.body ?? {});
    const resultado = await ordersService.updateOrderStatusByStaff({
      pedidoId: id,
      sucursalId,
      empleadoId,
      nuevoEstado: estado,
      motivoCancelacion,
    });
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

const notificationParamsSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Notificación no válida.'),
});

// HU-23: GET /api/orders/notifications — notificaciones del cliente autenticado
export const getMyNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = clienteAutenticado(req);
    const resultado = await ordersService.listClientNotifications(clienteId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-23: PATCH /api/orders/notifications/:id/read — marcar notificación propia como leída
export const markNotificationRead = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = clienteAutenticado(req);
    const { id } = notificationParamsSchema.parse(req.params);
    const resultado = await ordersService.markClientNotificationAsRead(id, clienteId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};
