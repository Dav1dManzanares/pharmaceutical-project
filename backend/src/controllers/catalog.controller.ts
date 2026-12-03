// Controlador HTTP de catálogo, sucursales, detalle y favoritos (HU-04 a HU-15)
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as catalogService from '../services/catalog.service.js';

// HU-04: GET /api/catalog/branches — consulta pública de sucursales activas
export const getBranches = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const sucursales = await catalogService.listBranches();
    res.status(200).json({ sucursales });
  } catch (error) {
    next(error);
  }
};

const optionalCoordSchema = (etiqueta: string, min: number, max: number) =>
  z
    .string({ invalid_type_error: `${etiqueta} debe ser una coordenada numérica válida.` })
    .trim()
    .transform((valor, ctx) => {
      if (valor === '') return undefined;
      const numero = Number(valor);
      if (!Number.isFinite(numero) || numero < min || numero > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${etiqueta} debe estar entre ${min} y ${max}.`,
        });
        return z.NEVER;
      }
      return numero;
    })
    .optional();

const nearestBranchesQuerySchema = z
  .object({
    lat: optionalCoordSchema('La latitud', -90, 90),
    lng: optionalCoordSchema('La longitud', -180, 180),
    zone: z
      .string({ invalid_type_error: 'La zona o municipio debe ser un texto válido.' })
      .trim()
      .max(100, 'La zona o municipio admite como máximo 100 caracteres.')
      .transform((valor) => (valor === '' ? undefined : valor))
      .optional(),
    productId: z
      .string({ invalid_type_error: 'Identificador de producto inválido.' })
      .trim()
      .transform((valor) => (valor === '' ? undefined : valor))
      .refine((valor) => valor === undefined || /^[a-f\d]{24}$/i.test(valor), {
        message: 'Identificador de producto inválido.',
      })
      .optional(),
  })
  .refine((data) => (data.lat === undefined) === (data.lng === undefined), {
    message: 'Debes enviar tanto latitud como longitud para calcular la cercanía por GPS.',
    path: ['lat'],
  });

// HU-15: GET /api/catalog/branches/nearest?lat=&lng=&zone=&productId=
export const getNearestBranches = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { lat, lng, zone, productId } = nearestBranchesQuerySchema.parse(req.query);
    const resultado = await catalogService.findNearestBranches({
      lat,
      lng,
      zone,
      productId,
    });
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-07: GET /api/catalog/categories — árbol público de categorías y subcategorías activas
export const getCategories = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const categorias = await catalogService.listCategories();
    res.status(200).json({ categorias });
  } catch (error) {
    next(error);
  }
};

const searchSchema = z
  .string({
    required_error: 'Ingresa al menos 3 caracteres para buscar.',
    invalid_type_error: 'La búsqueda debe ser un texto.',
  })
  .trim()
  .min(
    catalogService.LONGITUD_MINIMA_BUSQUEDA,
    `La búsqueda requiere al menos ${catalogService.LONGITUD_MINIMA_BUSQUEDA} caracteres.`,
  )
  .max(
    catalogService.LONGITUD_MAXIMA_BUSQUEDA,
    `La búsqueda admite como máximo ${catalogService.LONGITUD_MAXIMA_BUSQUEDA} caracteres.`,
  );

const optionalPriceSchema = (etiqueta: string) =>
  z
    .string({ invalid_type_error: `${etiqueta} debe ser un número válido.` })
    .trim()
    .min(1, `${etiqueta} debe ser un número válido.`)
    .transform((valor, ctx) => {
      const numero = Number(valor);
      if (!Number.isFinite(numero)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${etiqueta} debe ser un número válido.`,
        });
        return z.NEVER;
      }
      if (numero < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${etiqueta} no puede ser negativo.`,
        });
        return z.NEVER;
      }
      return numero;
    })
    .optional();

const productsQuerySchema = z
  .object({
    branchId: z
      .string({
        required_error: 'Selecciona una sucursal.',
        invalid_type_error: 'Selecciona una sucursal válida.',
      })
      .trim()
      .regex(/^[a-f\d]{24}$/i, 'Selecciona una sucursal válida.'),
    onlyAvailable: z
      .enum(['true', 'false'], { message: 'onlyAvailable debe ser true o false.' })
      .optional()
      .transform((valor) => valor === 'true'),
    search: searchSchema.optional(),
    categoryId: z
      .string({ invalid_type_error: 'Selecciona una categoría válida.' })
      .trim()
      .regex(/^[a-f\d]{24}$/i, 'Selecciona una categoría válida.')
      .optional(),
    minPrice: optionalPriceSchema('El precio mínimo'),
    maxPrice: optionalPriceSchema('El precio máximo'),
    sort: z
      .enum(['price_asc', 'price_desc'], {
        message: 'El orden debe ser price_asc o price_desc.',
      })
      .optional(),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: 'El precio mínimo no puede ser mayor que el precio máximo.',
      path: ['minPrice'],
    },
  );

// HU-05, HU-06, HU-07 y HU-10: GET /api/catalog/products
// Catálogo con disponibilidad por sucursal, búsqueda, categoría, rango de precios y ordenamiento
export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { branchId, onlyAvailable, search, categoryId, minPrice, maxPrice, sort } =
      productsQuerySchema.parse(req.query);
    const filtros =
      categoryId !== undefined ||
      minPrice !== undefined ||
      maxPrice !== undefined ||
      sort !== undefined
        ? { categoryId, minPrice, maxPrice, sort }
        : undefined;
    const resultado = await catalogService.listProductsByBranch(
      branchId,
      onlyAvailable,
      search,
      filtros,
    );
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

const suggestionsQuerySchema = z.object({
  search: searchSchema,
});

// HU-06: GET /api/catalog/products/suggestions?search= — autocompletado (hasta 8 sugerencias)
export const getSuggestions = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { search } = suggestionsQuerySchema.parse(req.query);
    const sugerencias = await catalogService.suggestProducts(search);
    res.status(200).json({ sugerencias });
  } catch (error) {
    next(error);
  }
};

const productDetailParamsSchema = z.object({
  id: z
    .string({
      required_error: 'El identificador de producto es obligatorio.',
      invalid_type_error: 'Identificador de producto inválido.',
    })
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Identificador de producto inválido.'),
});

const productDetailQuerySchema = z.object({
  branchId: z
    .string({
      required_error: 'Selecciona una sucursal.',
      invalid_type_error: 'Selecciona una sucursal válida.',
    })
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Selecciona una sucursal válida.'),
});

// HU-08 y HU-09: GET /api/catalog/products/:id?branchId= — ficha técnica completa + EventoConsulta
export const getProductDetail = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { id } = productDetailParamsSchema.parse(req.params);
    const { branchId } = productDetailQuerySchema.parse(req.query);
    const producto = await catalogService.getProductDetailByBranch(id, branchId);
    res.status(200).json({ producto });
  } catch (error) {
    next(error);
  }
};

// HU-12: GET /api/catalog/products/:id/related?branchId= — hasta 5 productos similares
export const getRelatedProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { id } = productDetailParamsSchema.parse(req.params);
    const { branchId } = productDetailQuerySchema.parse(req.query);
    const resultado = await catalogService.listRelatedProductsByBranch(id, branchId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

const offersQuerySchema = z.object({
  branchId: z
    .string({ invalid_type_error: 'Selecciona una sucursal válida.' })
    .trim()
    .transform((valor) => (valor === '' ? undefined : valor))
    .refine((valor) => valor === undefined || /^[a-f\d]{24}$/i.test(valor), {
      message: 'Selecciona una sucursal válida.',
    })
    .optional(),
});

// HU-11: GET /api/catalog/offers?branchId= — ofertas vigentes a la fecha actual
export const getOffers = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { branchId } = offersQuerySchema.parse(req.query);
    const resultado = await catalogService.listOffersByBranch(branchId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

const favoriteParamsSchema = z.object({
  productId: z
    .string({
      required_error: 'El identificador de producto es obligatorio.',
      invalid_type_error: 'Identificador de producto inválido.',
    })
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Identificador de producto inválido.'),
});

// HU-13: GET /api/catalog/favorites?branchId= — lista de favoritos del cliente autenticado
export const getFavorites = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { branchId } = offersQuerySchema.parse(req.query);
    const resultado = await catalogService.listClientFavorites(req.user!.id, branchId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-13: POST /api/catalog/favorites/:productId — marcar medicamento como favorito
export const addFavorite = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { productId } = favoriteParamsSchema.parse(req.params);
    const resultado = await catalogService.addClientFavorite(req.user!.id, productId);
    res.status(201).json(resultado);
  } catch (error) {
    next(error);
  }
};

// HU-13: DELETE /api/catalog/favorites/:productId — quitar medicamento de favoritos
export const removeFavorite = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { productId } = favoriteParamsSchema.parse(req.params);
    const resultado = await catalogService.removeClientFavorite(req.user!.id, productId);
    res.status(200).json(resultado);
  } catch (error) {
    next(error);
  }
};
