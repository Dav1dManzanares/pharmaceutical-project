// Controlador HTTP del carrito de compras (HU-16, HU-09 y revalidación HU-05)
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware.js';
import * as cartService from '../services/cart.service.js';

const objectIdSchema = (etiqueta: string) =>
  z
    .string({
      required_error: `El identificador de ${etiqueta} es obligatorio.`,
      invalid_type_error: `Identificador de ${etiqueta} inválido.`,
    })
    .trim()
    .regex(/^[a-f\d]{24}$/i, `Identificador de ${etiqueta} inválido.`);

const quantitySchema = z
  .number({
    required_error: 'La cantidad es obligatoria.',
    invalid_type_error: 'La cantidad debe ser un número entero.',
  })
  .int('La cantidad debe ser un número entero.')
  .min(1, 'La cantidad debe ser mayor o igual a 1.');

const addItemSchema = z.object({
  productoId: objectIdSchema('producto'),
  branchId: objectIdSchema('sucursal'),
  cantidad: quantitySchema,
});

const updateItemSchema = z.object({
  cantidad: quantitySchema,
});

const productIdParamSchema = z.object({
  productId: objectIdSchema('producto'),
});

const revalidateSchema = z.object({
  branchId: objectIdSchema('sucursal'),
});

const requireUserId = (req: Request): string => {
  if (!req.user) {
    throw new AppError('Se requiere iniciar sesión para gestionar el carrito.', 401);
  }
  return req.user.id;
};

export const getCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const clienteId = requireUserId(req);
    const carrito = await cartService.getCart(clienteId);
    res.status(200).json({ carrito });
  } catch (error) {
    next(error);
  }
};

export const addCartItem = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = requireUserId(req);
    const data = addItemSchema.parse(req.body);
    const carrito = await cartService.addCartItem(clienteId, data);
    res.status(200).json({
      message: 'Producto agregado al carrito.',
      carrito,
    });
  } catch (error) {
    next(error);
  }
};

export const updateCartItem = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = requireUserId(req);
    const { productId } = productIdParamSchema.parse(req.params);
    const { cantidad } = updateItemSchema.parse(req.body);
    const carrito = await cartService.updateCartItem(clienteId, productId, cantidad);
    res.status(200).json({
      message: 'Cantidad actualizada correctamente.',
      carrito,
    });
  } catch (error) {
    next(error);
  }
};

export const removeCartItem = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = requireUserId(req);
    const { productId } = productIdParamSchema.parse(req.params);
    const carrito = await cartService.removeCartItem(clienteId, productId);
    res.status(200).json({
      message: 'Producto eliminado del carrito.',
      carrito,
    });
  } catch (error) {
    next(error);
  }
};

export const revalidateCart = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const clienteId = requireUserId(req);
    const { branchId } = revalidateSchema.parse(req.body);
    const resultado = await cartService.revalidateCart(clienteId, branchId);
    res.status(200).json({
      message: resultado.tieneAjustesPendientes
        ? 'Algunos productos requieren ajuste de cantidad por disponibilidad en esta sucursal.'
        : 'Carrito revalidado correctamente en la sucursal seleccionada.',
      ...resultado,
    });
  } catch (error) {
    next(error);
  }
};
