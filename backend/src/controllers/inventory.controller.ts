import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/error.middleware.js';
import * as inventoryService from '../services/inventory.service.js';
import { CondicionVenta, EstadoAlerta, EstadoProducto, TipoMovimiento } from '../types/enums.js';

const imageUrlSchema = z
  .string()
  .trim()
  .url('Cada imagen debe ser una URL válida (http:// o https://).')
  .refine(
    (value) => value.startsWith('http://') || value.startsWith('https://'),
    'Cada imagen debe iniciar con http:// o https://.',
  );

const branchStockSchema = z.object({
  sucursalId: z.string().trim().min(1, 'Debes indicar la sucursal.'),
  cantidad: z.coerce
    .number()
    .int('La existencia debe ser un número entero.')
    .min(0, 'La existencia no puede ser negativa.'),
  umbralMinimo: z.coerce
    .number()
    .int('El umbral mínimo debe ser un número entero.')
    .min(0, 'El umbral mínimo no puede ser negativo.'),
});

const productPayloadSchema = z.object({
  nombre: z.string().trim().min(2, 'Ingresa el nombre del producto.'),
  descripcion: z.string().trim().min(5, 'Ingresa una descripción clara del producto.'),
  presentacion: z.string().trim().min(1, 'Ingresa la presentación o gramaje del producto.'),
  componentesActivos: z.string().trim().min(2, 'Ingresa los componentes activos.'),
  modoUso: z.string().trim().min(3, 'Ingresa el modo de uso.'),
  contraindicaciones: z.string().trim().min(3, 'Ingresa las contraindicaciones.'),
  precio: z.coerce.number().min(0.01, 'El precio debe ser mayor a 0.'),
  condicionVenta: z.nativeEnum(CondicionVenta, {
    errorMap: () => ({ message: 'Selecciona una condición de venta válida.' }),
  }),
  estado: z
    .nativeEnum(EstadoProducto, {
      errorMap: () => ({ message: 'Selecciona un estado de producto válido.' }),
    })
    .optional(),
  categoriaId: z.string().trim().min(1, 'Selecciona una categoría.'),
  imagenes: z.array(imageUrlSchema).max(6, 'Puedes agregar hasta 6 imágenes.').optional(),
  imagenFrenteActual: z.union([z.literal(''), imageUrlSchema]).optional(),
  imagenReversoActual: z.union([z.literal(''), imageUrlSchema]).optional(),
  existencias: z.array(branchStockSchema).optional(),
});

const parseJsonField = (raw: unknown, fieldName: string): unknown => {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new AppError(`Formato inválido en el campo ${fieldName}.`, 400);
  }
};

const extractProductRequest = (req: Request) => {
  const rawBody = (req.body ?? {}) as Record<string, unknown>;
  const normalizedBody = {
    ...rawBody,
    existencias: parseJsonField(rawBody.existencias, 'existencias'),
    imagenes: parseJsonField(rawBody.imagenes, 'imagenes'),
  };

  const parsed = productPayloadSchema.parse(normalizedBody);
  const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
  const frenteFile = filesMap?.imagenFrente?.[0];
  const reversoFile = filesMap?.imagenReverso?.[0];

  const hasImageSlots =
    parsed.imagenFrenteActual !== undefined ||
    parsed.imagenReversoActual !== undefined ||
    Boolean(frenteFile) ||
    Boolean(reversoFile);

  const imageUpload = hasImageSlots
    ? {
        frenteActual: parsed.imagenFrenteActual || undefined,
        reversoActual: parsed.imagenReversoActual || undefined,
        frenteBuffer: frenteFile?.buffer,
        reversoBuffer: reversoFile?.buffer,
      }
    : undefined;

  return {
    nombre: parsed.nombre,
    descripcion: parsed.descripcion,
    presentacion: parsed.presentacion,
    componentesActivos: parsed.componentesActivos,
    modoUso: parsed.modoUso,
    contraindicaciones: parsed.contraindicaciones,
    precio: parsed.precio,
    condicionVenta: parsed.condicionVenta,
    estado: parsed.estado,
    categoriaId: parsed.categoriaId,
    imagenes: parsed.imagenes,
    existencias: parsed.existencias,
    imageUpload,
  };
};

const productStatusSchema = z.object({
  estado: z.nativeEnum(EstadoProducto, {
    errorMap: () => ({ message: 'Selecciona un estado válido (BORRADOR, PUBLICADO o INACTIVO).' }),
  }),
});

const stockMovementSchema = z
  .object({
    productoId: z.string().trim().min(1, 'Selecciona un producto.'),
    tipo: z.nativeEnum(TipoMovimiento, {
      errorMap: () => ({ message: 'Selecciona un tipo de movimiento válido (ENTRADA o AJUSTE).' }),
    }),
    cantidad: z.coerce.number().int('La cantidad debe ser un número entero.'),
    motivo: z.string().trim().min(3, 'Ingresa el motivo del movimiento (mínimo 3 caracteres).'),
  })
  .superRefine((data, ctx) => {
    if (data.tipo === TipoMovimiento.ENTRADA && data.cantidad <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cantidad'],
        message: 'En una entrada la cantidad debe ser mayor a 0.',
      });
    }
    if (data.tipo === TipoMovimiento.AJUSTE && data.cantidad === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cantidad'],
        message: 'En un ajuste la cantidad debe ser distinta de 0 (positiva o negativa).',
      });
    }
  });

export const getProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await inventoryService.listInventoryProducts();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const createProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = extractProductRequest(req);
    const result = await inventoryService.createInventoryProduct(data, req.user!.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const data = extractProductRequest(req);
    const result = await inventoryService.updateInventoryProduct(id, data);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateProductStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const { estado } = productStatusSchema.parse(req.body);
    const result = await inventoryService.updateInventoryProductStatus(id, estado);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getBranchStock = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await inventoryService.listBranchStock(req.user!.sucursalId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const createStockMovement = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = stockMovementSchema.parse(req.body);
    const result = await inventoryService.registerStockMovement(
      data,
      req.user!.id,
      req.user!.sucursalId,
    );
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const getBranchStockMovements = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const productoId =
      typeof req.query.productoId === 'string' && req.query.productoId.trim()
        ? req.query.productoId.trim()
        : undefined;
    const parsedLimit =
      typeof req.query.limit === 'string' && !Number.isNaN(Number(req.query.limit))
        ? Number(req.query.limit)
        : 50;

    const result = await inventoryService.listBranchStockMovements(
      req.user!.sucursalId,
      productoId,
      parsedLimit,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

const promotionPayloadSchema = z.object({
  productoId: z.string().trim().min(1, 'Selecciona un producto.'),
  precioPromocional: z.coerce
    .number()
    .min(0.01, 'El precio promocional debe ser mayor a 0.'),
  fechaInicio: z.string().trim().min(1, 'Ingresa la fecha de inicio.'),
  fechaFin: z.string().trim().min(1, 'Ingresa la fecha de fin.'),
});

export const getBranchStockAlerts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const rawEstado = typeof req.query.estado === 'string' ? req.query.estado.trim() : '';
    let estadoFilter: EstadoAlerta | undefined;
    if (rawEstado === EstadoAlerta.PENDIENTE || rawEstado === EstadoAlerta.ATENDIDA) {
      estadoFilter = rawEstado;
    }

    const result = await inventoryService.listBranchStockAlerts(
      req.user!.sucursalId,
      estadoFilter,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getPromotions = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await inventoryService.listInventoryPromotions();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const createPromotion = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = promotionPayloadSchema.parse(req.body);
    const result = await inventoryService.createInventoryPromotion(data);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const updatePromotion = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const data = promotionPayloadSchema.parse(req.body);
    const result = await inventoryService.updateInventoryPromotion(id, data);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const deactivatePromotion = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const result = await inventoryService.deactivateInventoryPromotion(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
