// Servicio de negocio del carrito de compras (HU-16, bloqueo de receta HU-09 y revalidación HU-05)
import { Types } from 'mongoose';
import { AppError } from '../middlewares/error.middleware.js';
import { Carrito, type ICarrito } from '../models/Carrito.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { Producto } from '../models/Producto.model.js';
import { Promocion } from '../models/Promocion.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import { CondicionVenta, EstadoProducto } from '../types/enums.js';

export interface CartItemDTO {
  productoId: string;
  nombre: string;
  presentacion: string;
  precioUnitario: number;
  cantidad: number;
  subtotal: number;
  disponible: number;
  requiereAjuste: boolean;
}

export interface CartDTO {
  sucursalId: string;
  sucursalNombre?: string;
  items: CartItemDTO[];
  total: number;
  tieneAjustesPendientes: boolean;
  fechaActualizacion: string;
}

export interface RevalidateCartResultDTO {
  carrito: CartDTO | null;
  tieneAjustesPendientes: boolean;
  itemsConAjuste: CartItemDTO[];
}

export interface AddCartItemInput {
  productoId: string;
  branchId: string;
  cantidad: number;
}

const roundCurrency = (valor: number): number => Math.round(valor * 100) / 100;

const calcularDisponible = (cantidad: number, reservada = 0): number =>
  Math.max(0, cantidad - reservada);

const assertValidQuantity = (cantidad: number): void => {
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    throw new AppError('La cantidad debe ser un número entero mayor o igual a 1.', 400);
  }
};

const getActiveBranch = async (branchId: string) => {
  const sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
  if (!sucursal) {
    throw new AppError('Sucursal no encontrada o inactiva.', 404);
  }
  return sucursal;
};

const getAvailableStock = async (productoId: string, sucursalId: string): Promise<number> => {
  const existencia = await Existencia.findOne({ productoId, sucursalId })
    .select('cantidad reservada')
    .lean();

  if (!existencia) return 0;
  return calcularDisponible(existencia.cantidad, existencia.reservada ?? 0);
};

const buildCartDTO = async (carrito: ICarrito): Promise<CartDTO> => {
  const sucursalId = String(carrito.sucursalId);
  const sucursal = await Sucursal.findById(sucursalId).select('nombre').lean();

  if (carrito.items.length === 0) {
    return {
      sucursalId,
      sucursalNombre: sucursal?.nombre,
      items: [],
      total: 0,
      tieneAjustesPendientes: false,
      fechaActualizacion: carrito.fechaActualizacion.toISOString(),
    };
  }

  const productoIds = carrito.items.map((item) => item.productoId);
  const ahora = new Date();

  const [productos, existencias, promociones] = await Promise.all([
    Producto.find({ _id: { $in: productoIds } })
      .select('nombre presentacion precio condicionVenta estado')
      .lean(),
    Existencia.find({ sucursalId, productoId: { $in: productoIds } })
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

  const itemsDTO: CartItemDTO[] = carrito.items.map((item) => {
    const pid = String(item.productoId);
    const producto = productoMap.get(pid);
    const existencia = existenciaMap.get(pid);

    const disponible = existencia
      ? calcularDisponible(existencia.cantidad, existencia.reservada ?? 0)
      : 0;

    const precioRegular = producto?.precio ?? 0;
    const precioPromocional = promocionMap.get(pid);
    const precioUnitario = roundCurrency(
      precioPromocional !== undefined && precioPromocional < precioRegular
        ? precioPromocional
        : precioRegular,
    );

    const subtotal = roundCurrency(precioUnitario * item.cantidad);
    const productoNoVendible =
      !producto ||
      producto.estado !== EstadoProducto.PUBLICADO ||
      producto.condicionVenta === CondicionVenta.REQUIERE_RECETA;

    return {
      productoId: pid,
      nombre: producto?.nombre ?? 'Producto no disponible',
      presentacion: producto?.presentacion ?? '',
      precioUnitario,
      cantidad: item.cantidad,
      subtotal,
      disponible,
      requiereAjuste: productoNoVendible || item.cantidad > disponible,
    };
  });

  const total = roundCurrency(itemsDTO.reduce((acc, item) => acc + item.subtotal, 0));
  const tieneAjustesPendientes = itemsDTO.some((item) => item.requiereAjuste);

  return {
    sucursalId,
    sucursalNombre: sucursal?.nombre,
    items: itemsDTO,
    total,
    tieneAjustesPendientes,
    fechaActualizacion: carrito.fechaActualizacion.toISOString(),
  };
};

export const getCart = async (clienteId: string): Promise<CartDTO | null> => {
  const carrito = await Carrito.findOne({ clienteId });
  if (!carrito) return null;
  return buildCartDTO(carrito);
};

export const addCartItem = async (
  clienteId: string,
  input: AddCartItemInput,
): Promise<CartDTO> => {
  assertValidQuantity(input.cantidad);

  const sucursal = await getActiveBranch(input.branchId);

  const producto = await Producto.findOne({
    _id: input.productoId,
    estado: EstadoProducto.PUBLICADO,
  })
    .select('nombre condicionVenta estado')
    .lean();

  if (!producto) {
    throw new AppError('Producto no encontrado o no disponible en el catálogo.', 404);
  }

  if (producto.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
    throw new AppError(
      'Este medicamento requiere receta médica y está disponible solo en farmacia.',
      400,
    );
  }

  let carrito = await Carrito.findOne({ clienteId });

  if (carrito && carrito.items.length > 0 && String(carrito.sucursalId) !== input.branchId) {
    throw new AppError(
      'Tu carrito está asociado a otra sucursal. Revalida el carrito a esta sede o vacíalo antes de agregar productos de otra sucursal.',
      409,
    );
  }

  const disponible = await getAvailableStock(input.productoId, input.branchId);
  if (disponible <= 0) {
    throw new AppError('Este producto está agotado en la sucursal seleccionada.', 409);
  }

  const itemExistente = carrito?.items.find((i) => String(i.productoId) === input.productoId);
  const cantidadResultante = (itemExistente?.cantidad ?? 0) + input.cantidad;

  if (cantidadResultante > disponible) {
    throw new AppError(
      `Stock insuficiente. Solo hay ${disponible} unidad(es) disponible(s) en esta sucursal.`,
      409,
    );
  }

  const ahora = new Date();
  const branchObjectId = new Types.ObjectId(String(sucursal._id));
  const productObjectId = new Types.ObjectId(input.productoId);

  if (!carrito) {
    carrito = await Carrito.create({
      clienteId: new Types.ObjectId(clienteId),
      sucursalId: branchObjectId,
      items: [{ productoId: productObjectId, cantidad: input.cantidad }],
      fechaActualizacion: ahora,
    });
  } else {
    carrito.sucursalId = branchObjectId;
    if (itemExistente) {
      itemExistente.cantidad = cantidadResultante;
    } else {
      carrito.items.push({ productoId: productObjectId, cantidad: input.cantidad });
    }
    carrito.fechaActualizacion = ahora;
    await carrito.save();
  }

  return buildCartDTO(carrito);
};

export const updateCartItem = async (
  clienteId: string,
  productoId: string,
  cantidad: number,
): Promise<CartDTO> => {
  assertValidQuantity(cantidad);

  const carrito = await Carrito.findOne({ clienteId });
  if (!carrito) {
    throw new AppError('No tienes un carrito activo.', 404);
  }

  const item = carrito.items.find((i) => String(i.productoId) === productoId);
  if (!item) {
    throw new AppError('El producto no se encuentra en tu carrito.', 404);
  }

  const producto = await Producto.findOne({
    _id: productoId,
    estado: EstadoProducto.PUBLICADO,
  })
    .select('condicionVenta estado')
    .lean();

  if (!producto) {
    throw new AppError('Este producto ya no está disponible en el catálogo.', 404);
  }

  if (producto.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
    throw new AppError(
      'Este medicamento requiere receta médica y está disponible solo en farmacia.',
      400,
    );
  }

  const disponible = await getAvailableStock(productoId, String(carrito.sucursalId));
  if (disponible <= 0) {
    throw new AppError('Este producto está agotado en la sucursal seleccionada.', 409);
  }

  if (cantidad > disponible) {
    throw new AppError(
      `Stock insuficiente. Solo hay ${disponible} unidad(es) disponible(s) en esta sucursal.`,
      409,
    );
  }

  item.cantidad = cantidad;
  carrito.fechaActualizacion = new Date();
  await carrito.save();

  return buildCartDTO(carrito);
};

export const removeCartItem = async (clienteId: string, productoId: string): Promise<CartDTO> => {
  const carrito = await Carrito.findOne({ clienteId });
  if (!carrito) {
    throw new AppError('No tienes un carrito activo.', 404);
  }

  const longitudOriginal = carrito.items.length;
  carrito.items = carrito.items.filter((i) => String(i.productoId) !== productoId);

  if (carrito.items.length === longitudOriginal) {
    throw new AppError('El producto no se encuentra en tu carrito.', 404);
  }

  carrito.fechaActualizacion = new Date();
  await carrito.save();

  return buildCartDTO(carrito);
};

export const revalidateCart = async (
  clienteId: string,
  branchId: string,
): Promise<RevalidateCartResultDTO> => {
  const sucursal = await getActiveBranch(branchId);

  const carrito = await Carrito.findOne({ clienteId });
  if (!carrito) {
    return {
      carrito: null,
      tieneAjustesPendientes: false,
      itemsConAjuste: [],
    };
  }

  carrito.sucursalId = new Types.ObjectId(String(sucursal._id));
  carrito.fechaActualizacion = new Date();
  await carrito.save();

  const carritoDTO = await buildCartDTO(carrito);
  const itemsConAjuste = carritoDTO.items.filter((item) => item.requiereAjuste);

  return {
    carrito: carritoDTO,
    tieneAjustesPendientes: itemsConAjuste.length > 0,
    itemsConAjuste,
  };
};
