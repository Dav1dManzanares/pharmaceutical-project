// Controlador HTTP de pedidos y notificaciones (HU-17, HU-18, HU-22, HU-23)
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware.js';
import * as ordersService from '../services/orders.service.js';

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
