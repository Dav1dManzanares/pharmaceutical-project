import mongoose from 'mongoose';
import { uploadImageBuffer } from '../config/cloudinary.js';
import { AppError } from '../middlewares/error.middleware.js';
import { AlertaStock } from '../models/AlertaStock.model.js';
import { Categoria } from '../models/Categoria.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { MovimientoInventario } from '../models/MovimientoInventario.model.js';
import { Producto, type IProducto } from '../models/Producto.model.js';
import { Promocion, type IPromocion } from '../models/Promocion.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import {
  type CondicionVenta,
  EstadoAlerta,
  EstadoProducto,
  TipoMovimiento,
} from '../types/enums.js';

export interface ProductBranchStockInput {
  sucursalId: string;
  cantidad: number;
  umbralMinimo: number;
}

export interface ProductImageUploadInput {
  frenteActual?: string;
  reversoActual?: string;
  frenteBuffer?: Buffer;
  reversoBuffer?: Buffer;
}

export interface CreateProductInput {
  nombre: string;
  descripcion: string;
  presentacion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  precio: number;
  condicionVenta: CondicionVenta;
  estado?: EstadoProducto;
  categoriaId: string;
  imagenes?: string[];
  imageUpload?: ProductImageUploadInput;
  existencias?: ProductBranchStockInput[];
}

export interface UpdateProductInput {
  nombre: string;
  descripcion: string;
  presentacion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  precio: number;
  condicionVenta: CondicionVenta;
  estado?: EstadoProducto;
  categoriaId: string;
  imagenes?: string[];
  imageUpload?: ProductImageUploadInput;
  existencias?: ProductBranchStockInput[];
}

export interface CreateStockMovementInput {
  productoId: string;
  tipo: TipoMovimiento;
  cantidad: number;
  motivo: string;
}

export interface ProductBranchStockDTO {
  existenciaId: string;
  sucursalId: string;
  sucursalNombre: string;
  cantidad: number;
  reservada: number;
  disponible: number;
  umbralMinimo: number;
}

export interface InventoryProductDTO {
  id: string;
  nombre: string;
  descripcion: string;
  presentacion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  precio: number;
  condicionVenta: CondicionVenta;
  estado: EstadoProducto;
  categoriaId: string;
  categoriaNombre: string;
  imagenes: string[];
  existencias: ProductBranchStockDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface InventoryCategoryDTO {
  id: string;
  nombre: string;
  categoriaPadreId: string | null;
  etiqueta: string;
}

export interface InventoryBranchDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  activa: boolean;
}

export interface BranchStockItemDTO {
  existenciaId: string;
  productoId: string;
  productoNombre: string;
  presentacion: string;
  categoriaNombre: string;
  condicionVenta: CondicionVenta;
  estadoProducto: EstadoProducto;
  sucursalId: string;
  cantidad: number;
  reservada: number;
  disponible: number;
  umbralMinimo: number;
  estadoStock: 'DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO';
  updatedAt: string;
}

export interface StockMovementDTO {
  id: string;
  existenciaId: string;
  productoId: string;
  productoNombre: string;
  presentacion: string;
  sucursalId: string;
  empleadoId: string;
  empleadoNombre: string;
  codigoEmpleado: string | null;
  fecha: string;
  tipo: TipoMovimiento;
  cantidad: number;
  motivo: string;
}

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const assertValidObjectId = (id: string, label: string): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`El identificador de ${label} no es válido.`, 400);
  }
};

export const calcularDisponible = (cantidad: number, reservada: number): number => {
  return Math.max(0, cantidad - reservada);
};

export const determinarEstadoStock = (
  disponible: number,
  umbralMinimo: number,
): 'DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO' => {
  if (disponible <= 0) return 'AGOTADO';
  if (disponible <= umbralMinimo) return 'POCAS_UNIDADES';
  return 'DISPONIBLE';
};

const assertNoDuplicateProduct = async (
  nombre: string,
  presentacion: string,
  excludeProductId?: string,
): Promise<void> => {
  const query: Record<string, unknown> = {
    nombre: { $regex: `^${escapeRegex(nombre.trim())}$`, $options: 'i' },
    presentacion: { $regex: `^${escapeRegex(presentacion.trim())}$`, $options: 'i' },
  };

  if (excludeProductId) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeProductId) };
  }

  const existing = await Producto.findOne(query).select('_id');
  if (existing) {
    throw new AppError(
      'Ya existe un producto registrado con el mismo nombre y presentación/gramaje.',
      409,
    );
  }
};

const validateCategoryExists = async (categoriaId: string): Promise<void> => {
  assertValidObjectId(categoriaId, 'categoría');
  const categoria = await Categoria.findById(categoriaId).select('_id activa');
  if (!categoria || !categoria.activa) {
    throw new AppError('La categoría seleccionada no existe o está inactiva.', 400);
  }
};

const validateAndDedupeBranchStocks = async (
  existencias: ProductBranchStockInput[],
): Promise<Map<string, string>> => {
  const seen = new Set<string>();
  const branchIds: string[] = [];

  for (const item of existencias) {
    assertValidObjectId(item.sucursalId, 'sucursal');
    if (seen.has(item.sucursalId)) {
      throw new AppError('No se puede repetir la misma sucursal en las existencias.', 400);
    }
    seen.add(item.sucursalId);
    branchIds.push(item.sucursalId);
  }

  if (branchIds.length === 0) return new Map();

  const branches = await Sucursal.find({ _id: { $in: branchIds } }).select('_id nombre');
  const branchMap = new Map<string, string>();
  for (const branch of branches) {
    branchMap.set(branch._id.toString(), branch.nombre);
  }

  for (const id of branchIds) {
    if (!branchMap.has(id)) {
      throw new AppError('Una de las sucursales especificadas no existe.', 400);
    }
  }

  return branchMap;
};

const buildCategoriesList = async (): Promise<InventoryCategoryDTO[]> => {
  const categories = await Categoria.find({ activa: true }).sort({ nombre: 1 }).lean();
  const byId = new Map(categories.map((cat) => [cat._id.toString(), cat]));

  return categories
    .map((cat) => {
      const parentId = cat.categoriaPadreId ? cat.categoriaPadreId.toString() : null;
      const parent = parentId ? byId.get(parentId) : undefined;
      return {
        id: cat._id.toString(),
        nombre: cat.nombre,
        categoriaPadreId: parentId,
        etiqueta: parent ? `${parent.nombre} / ${cat.nombre}` : cat.nombre,
      };
    })
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));
};

const buildProductDTO = async (producto: IProducto): Promise<InventoryProductDTO> => {
  const [categoria, existencias] = await Promise.all([
    Categoria.findById(producto.categoriaId).select('nombre categoriaPadreId').lean(),
    Existencia.find({ productoId: producto._id })
      .populate<{ sucursalId: { _id: mongoose.Types.ObjectId; nombre: string } | null }>(
        'sucursalId',
        'nombre',
      )
      .lean(),
  ]);

  let categoriaNombre = categoria?.nombre ?? 'Sin categoría';
  if (categoria?.categoriaPadreId) {
    const parent = await Categoria.findById(categoria.categoriaPadreId).select('nombre').lean();
    if (parent) {
      categoriaNombre = `${parent.nombre} / ${categoria.nombre}`;
    }
  }

  const branchStocks: ProductBranchStockDTO[] = existencias
    .filter((item) => item.sucursalId !== null)
    .map((item) => ({
      existenciaId: item._id.toString(),
      sucursalId: item.sucursalId!._id.toString(),
      sucursalNombre: item.sucursalId!.nombre,
      cantidad: item.cantidad,
      reservada: item.reservada,
      disponible: calcularDisponible(item.cantidad, item.reservada),
      umbralMinimo: item.umbralMinimo,
    }))
    .sort((a, b) => a.sucursalNombre.localeCompare(b.sucursalNombre, 'es'));

  return {
    id: producto._id.toString(),
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    presentacion: producto.presentacion,
    componentesActivos: producto.componentesActivos,
    modoUso: producto.modoUso,
    contraindicaciones: producto.contraindicaciones,
    precio: producto.precio,
    condicionVenta: producto.condicionVenta,
    estado: producto.estado,
    categoriaId: producto.categoriaId.toString(),
    categoriaNombre,
    imagenes: producto.imagenes,
    existencias: branchStocks,
    createdAt: producto.createdAt.toISOString(),
    updatedAt: producto.updatedAt.toISOString(),
  };
};

// ============================================================================
// HU-21: Gestión y publicación de productos (Propietario)
// ============================================================================

export const listInventoryProducts = async (): Promise<{
  products: InventoryProductDTO[];
  categories: InventoryCategoryDTO[];
  branches: InventoryBranchDTO[];
}> => {
  const [productos, existencias, categories, sucursales] = await Promise.all([
    Producto.find().sort({ createdAt: -1 }).lean(),
    Existencia.find()
      .populate<{ sucursalId: { _id: mongoose.Types.ObjectId; nombre: string } | null }>(
        'sucursalId',
        'nombre',
      )
      .lean(),
    buildCategoriesList(),
    Sucursal.find({ activa: true }).sort({ nombre: 1 }).lean(),
  ]);

  const categoryLabelMap = new Map(categories.map((cat) => [cat.id, cat.etiqueta]));
  const stockByProduct = new Map<string, ProductBranchStockDTO[]>();

  for (const item of existencias) {
    if (!item.sucursalId) continue;
    const key = item.productoId.toString();
    const list = stockByProduct.get(key) ?? [];
    list.push({
      existenciaId: item._id.toString(),
      sucursalId: item.sucursalId._id.toString(),
      sucursalNombre: item.sucursalId.nombre,
      cantidad: item.cantidad,
      reservada: item.reservada,
      disponible: calcularDisponible(item.cantidad, item.reservada),
      umbralMinimo: item.umbralMinimo,
    });
    stockByProduct.set(key, list);
  }

  const products: InventoryProductDTO[] = productos.map((prod) => {
    const prodId = prod._id.toString();
    const catId = prod.categoriaId.toString();
    const prodStocks = (stockByProduct.get(prodId) ?? []).sort((a, b) =>
      a.sucursalNombre.localeCompare(b.sucursalNombre, 'es'),
    );

    return {
      id: prodId,
      nombre: prod.nombre,
      descripcion: prod.descripcion,
      presentacion: prod.presentacion,
      componentesActivos: prod.componentesActivos,
      modoUso: prod.modoUso,
      contraindicaciones: prod.contraindicaciones,
      precio: prod.precio,
      condicionVenta: prod.condicionVenta,
      estado: prod.estado,
      categoriaId: catId,
      categoriaNombre: categoryLabelMap.get(catId) ?? 'Sin categoría',
      imagenes: prod.imagenes,
      existencias: prodStocks,
      createdAt: prod.createdAt.toISOString(),
      updatedAt: prod.updatedAt.toISOString(),
    };
  });

  const branches: InventoryBranchDTO[] = sucursales.map((branch) => ({
    id: branch._id.toString(),
    nombre: branch.nombre,
    direccion: branch.direccion,
    municipio: branch.municipio,
    activa: branch.activa,
  }));

  return { products, categories, branches };
};

const resolveProductImages = async (
  imageUpload?: ProductImageUploadInput,
  fallbackImages?: string[],
): Promise<string[] | undefined> => {
  if (!imageUpload) {
    return fallbackImages;
  }

  const [frenteUrl, reversoUrl] = await Promise.all([
    imageUpload.frenteBuffer
      ? uploadImageBuffer(imageUpload.frenteBuffer, 'farmacia/productos').then((r) => r.url)
      : Promise.resolve(imageUpload.frenteActual ?? ''),
    imageUpload.reversoBuffer
      ? uploadImageBuffer(imageUpload.reversoBuffer, 'farmacia/productos').then((r) => r.url)
      : Promise.resolve(imageUpload.reversoActual ?? ''),
  ]);

  return [frenteUrl, reversoUrl].filter((url): url is string => Boolean(url));
};

export const createInventoryProduct = async (
  input: CreateProductInput,
  ownerId: string,
): Promise<{ message: string; product: InventoryProductDTO }> => {
  await validateCategoryExists(input.categoriaId);
  await assertNoDuplicateProduct(input.nombre, input.presentacion);

  const existenciasInput = input.existencias ?? [];
  await validateAndDedupeBranchStocks(existenciasInput);

  const resolvedImages = (await resolveProductImages(input.imageUpload, input.imagenes)) ?? [];

  const producto = await Producto.create({
    nombre: input.nombre.trim(),
    descripcion: input.descripcion.trim(),
    presentacion: input.presentacion.trim(),
    componentesActivos: input.componentesActivos.trim(),
    modoUso: input.modoUso.trim(),
    contraindicaciones: input.contraindicaciones.trim(),
    precio: input.precio,
    condicionVenta: input.condicionVenta,
    estado: input.estado ?? EstadoProducto.BORRADOR,
    categoriaId: input.categoriaId,
    imagenes: resolvedImages,
    creadoPor: ownerId,
  });

  if (existenciasInput.length > 0) {
    const createdStocks = await Existencia.insertMany(
      existenciasInput.map((item) => ({
        productoId: producto._id,
        sucursalId: item.sucursalId,
        cantidad: item.cantidad,
        reservada: 0,
        umbralMinimo: item.umbralMinimo,
      })),
    );
    for (const stockDoc of createdStocks) {
      await evaluateStockAlert(stockDoc);
    }
  }

  const product = await buildProductDTO(producto);
  return {
    message: 'Producto registrado correctamente.',
    product,
  };
};

export const updateInventoryProduct = async (
  productId: string,
  input: UpdateProductInput,
): Promise<{ message: string; product: InventoryProductDTO }> => {
  assertValidObjectId(productId, 'producto');

  const producto = await Producto.findById(productId);
  if (!producto) {
    throw new AppError('Producto no encontrado.', 404);
  }

  await validateCategoryExists(input.categoriaId);
  await assertNoDuplicateProduct(input.nombre, input.presentacion, productId);

  const existenciasInput = input.existencias;
  let branchMap = new Map<string, string>();
  if (existenciasInput !== undefined) {
    branchMap = await validateAndDedupeBranchStocks(existenciasInput);

    // Validar que ninguna sucursal reduzca la cantidad por debajo de lo reservado
    for (const item of existenciasInput) {
      const existingStock = await Existencia.findOne({
        productoId: producto._id,
        sucursalId: item.sucursalId,
      });

      if (existingStock && item.cantidad < existingStock.reservada) {
        const branchName = branchMap.get(item.sucursalId) ?? 'la sucursal';
        throw new AppError(
          `La existencia en ${branchName} no puede ser menor a la cantidad reservada (${existingStock.reservada}).`,
          400,
        );
      }
    }
  }

  const resolvedImages = await resolveProductImages(input.imageUpload, input.imagenes);

  producto.nombre = input.nombre.trim();
  producto.descripcion = input.descripcion.trim();
  producto.presentacion = input.presentacion.trim();
  producto.componentesActivos = input.componentesActivos.trim();
  producto.modoUso = input.modoUso.trim();
  producto.contraindicaciones = input.contraindicaciones.trim();
  producto.precio = input.precio;
  producto.condicionVenta = input.condicionVenta;
  if (input.estado !== undefined) {
    producto.estado = input.estado;
  }
  producto.categoriaId = new mongoose.Types.ObjectId(input.categoriaId);
  if (resolvedImages !== undefined) {
    producto.imagenes = resolvedImages;
  }

  await producto.save();

  if (existenciasInput !== undefined) {
    for (const item of existenciasInput) {
      const updatedStock = await Existencia.findOneAndUpdate(
        { productoId: producto._id, sucursalId: item.sucursalId },
        {
          $set: {
            cantidad: item.cantidad,
            umbralMinimo: item.umbralMinimo,
          },
          $setOnInsert: {
            productoId: producto._id,
            sucursalId: item.sucursalId,
            reservada: 0,
          },
        },
        { upsert: true, new: true },
      );
      if (updatedStock) {
        await evaluateStockAlert(updatedStock);
      }
    }
  }

  const product = await buildProductDTO(producto);
  return {
    message: 'Producto actualizado correctamente.',
    product,
  };
};

export const updateInventoryProductStatus = async (
  productId: string,
  estado: EstadoProducto,
): Promise<{ message: string; product: InventoryProductDTO }> => {
  assertValidObjectId(productId, 'producto');

  const producto = await Producto.findById(productId);
  if (!producto) {
    throw new AppError('Producto no encontrado.', 404);
  }

  producto.estado = estado;
  await producto.save();

  const statusLabels: Record<EstadoProducto, string> = {
    [EstadoProducto.BORRADOR]: 'borrador',
    [EstadoProducto.PUBLICADO]: 'publicado',
    [EstadoProducto.INACTIVO]: 'desactivado',
  };

  const product = await buildProductDTO(producto);
  return {
    message: `Estado del producto actualizado a ${statusLabels[estado]}.`,
    product,
  };
};

// ============================================================================
// HU-24: Entradas y ajustes de existencias por sucursal (Empleado)
// ============================================================================

const assertEmployeeBranch = async (sucursalId: string | null): Promise<InventoryBranchDTO> => {
  if (!sucursalId) {
    throw new AppError('Tu cuenta de empleado no tiene una sucursal asignada.', 400);
  }
  assertValidObjectId(sucursalId, 'sucursal');

  const sucursal = await Sucursal.findById(sucursalId).lean();
  if (!sucursal) {
    throw new AppError('La sucursal asignada no existe.', 404);
  }

  return {
    id: sucursal._id.toString(),
    nombre: sucursal.nombre,
    direccion: sucursal.direccion,
    municipio: sucursal.municipio,
    activa: sucursal.activa,
  };
};

export const listBranchStock = async (
  sucursalId: string | null,
): Promise<{ branch: InventoryBranchDTO; stock: BranchStockItemDTO[] }> => {
  const branch = await assertEmployeeBranch(sucursalId);

  const [existencias, categories] = await Promise.all([
    Existencia.find({ sucursalId: branch.id })
      .populate<{
        productoId: {
          _id: mongoose.Types.ObjectId;
          nombre: string;
          presentacion: string;
          categoriaId: mongoose.Types.ObjectId;
          condicionVenta: CondicionVenta;
          estado: EstadoProducto;
        } | null;
      }>('productoId', 'nombre presentacion categoriaId condicionVenta estado')
      .lean(),
    buildCategoriesList(),
  ]);

  const categoryLabelMap = new Map(categories.map((cat) => [cat.id, cat.etiqueta]));

  const stock: BranchStockItemDTO[] = existencias
    .filter((item) => item.productoId !== null)
    .map((item) => {
      const prod = item.productoId!;
      const disponible = calcularDisponible(item.cantidad, item.reservada);

      return {
        existenciaId: item._id.toString(),
        productoId: prod._id.toString(),
        productoNombre: prod.nombre,
        presentacion: prod.presentacion,
        categoriaNombre: categoryLabelMap.get(prod.categoriaId.toString()) ?? 'Sin categoría',
        condicionVenta: prod.condicionVenta,
        estadoProducto: prod.estado,
        sucursalId: branch.id,
        cantidad: item.cantidad,
        reservada: item.reservada,
        disponible,
        umbralMinimo: item.umbralMinimo,
        estadoStock: determinarEstadoStock(disponible, item.umbralMinimo),
        updatedAt: item.updatedAt.toISOString(),
      };
    })
    .sort((a, b) => a.productoNombre.localeCompare(b.productoNombre, 'es'));

  return { branch, stock };
};

export const registerStockMovement = async (
  input: CreateStockMovementInput,
  employeeId: string,
  sucursalId: string | null,
): Promise<{
  message: string;
  movement: StockMovementDTO;
  stock: BranchStockItemDTO;
}> => {
  const branch = await assertEmployeeBranch(sucursalId);
  assertValidObjectId(input.productoId, 'producto');

  if (input.tipo === TipoMovimiento.ENTRADA && input.cantidad <= 0) {
    throw new AppError('Una entrada de inventario debe tener una cantidad mayor a 0.', 400);
  }

  if (input.tipo === TipoMovimiento.AJUSTE && input.cantidad === 0) {
    throw new AppError('La cantidad del ajuste no puede ser 0.', 400);
  }

  const producto = await Producto.findById(input.productoId)
    .select('nombre presentacion categoriaId condicionVenta estado')
    .lean();

  if (!producto) {
    throw new AppError('El producto especificado no existe.', 404);
  }

  let existencia = await Existencia.findOne({
    productoId: input.productoId,
    sucursalId: branch.id,
  });

  if (!existencia) {
    if (input.cantidad < 0) {
      throw new AppError(
        'No se puede registrar un ajuste negativo porque el producto no tiene existencias en esta sucursal.',
        400,
      );
    }
    existencia = new Existencia({
      productoId: input.productoId,
      sucursalId: branch.id,
      cantidad: 0,
      reservada: 0,
      umbralMinimo: 0,
    });
  }

  const nuevaCantidad = existencia.cantidad + input.cantidad;
  if (nuevaCantidad < existencia.reservada) {
    if (existencia.reservada > 0) {
      throw new AppError(
        `No se puede completar el movimiento: la existencia (${nuevaCantidad}) no puede quedar menor a la cantidad reservada (${existencia.reservada}).`,
        400,
      );
    }
    throw new AppError('La existencia total no puede quedar por debajo de 0.', 400);
  }

  existencia.cantidad = nuevaCantidad;
  await existencia.save();

  // HU-19: evaluar umbral mínimo y crear/mantener o atender alerta de stock
  await evaluateStockAlert(existencia);

  const movimiento = await MovimientoInventario.create({
    existenciaId: existencia._id,
    productoId: existencia.productoId,
    sucursalId: existencia.sucursalId,
    empleadoId: employeeId,
    fecha: new Date(),
    tipo: input.tipo,
    cantidad: input.cantidad,
    motivo: input.motivo.trim(),
  });

  const populatedMovement = await MovimientoInventario.findById(movimiento._id)
    .populate<{ empleadoId: { _id: mongoose.Types.ObjectId; nombre: string; codigoEmpleado: string | null } | null }>(
      'empleadoId',
      'nombre codigoEmpleado',
    )
    .lean();

  const categories = await buildCategoriesList();
  const categoryLabelMap = new Map(categories.map((cat) => [cat.id, cat.etiqueta]));
  const disponible = calcularDisponible(existencia.cantidad, existencia.reservada);

  const stockDTO: BranchStockItemDTO = {
    existenciaId: existencia._id.toString(),
    productoId: producto._id.toString(),
    productoNombre: producto.nombre,
    presentacion: producto.presentacion,
    categoriaNombre: categoryLabelMap.get(producto.categoriaId.toString()) ?? 'Sin categoría',
    condicionVenta: producto.condicionVenta,
    estadoProducto: producto.estado,
    sucursalId: branch.id,
    cantidad: existencia.cantidad,
    reservada: existencia.reservada,
    disponible,
    umbralMinimo: existencia.umbralMinimo,
    estadoStock: determinarEstadoStock(disponible, existencia.umbralMinimo),
    updatedAt: existencia.updatedAt.toISOString(),
  };

  const movementDTO: StockMovementDTO = {
    id: movimiento._id.toString(),
    existenciaId: existencia._id.toString(),
    productoId: producto._id.toString(),
    productoNombre: producto.nombre,
    presentacion: producto.presentacion,
    sucursalId: branch.id,
    empleadoId: employeeId,
    empleadoNombre: populatedMovement?.empleadoId?.nombre ?? 'Empleado',
    codigoEmpleado: populatedMovement?.empleadoId?.codigoEmpleado ?? null,
    fecha: movimiento.fecha.toISOString(),
    tipo: movimiento.tipo,
    cantidad: movimiento.cantidad,
    motivo: movimiento.motivo,
  };

  return {
    message:
      input.tipo === TipoMovimiento.ENTRADA
        ? 'Entrada de existencias registrada correctamente.'
        : 'Ajuste de existencias registrado correctamente.',
    movement: movementDTO,
    stock: stockDTO,
  };
};

export const listBranchStockMovements = async (
  sucursalId: string | null,
  productoId?: string,
  limit = 50,
): Promise<{ branch: InventoryBranchDTO; movements: StockMovementDTO[] }> => {
  const branch = await assertEmployeeBranch(sucursalId);

  const filter: Record<string, unknown> = { sucursalId: branch.id };
  if (productoId) {
    assertValidObjectId(productoId, 'producto');
    filter.productoId = productoId;
  }

  const safeLimit = Math.min(Math.max(1, limit), 200);

  const movimientos = await MovimientoInventario.find(filter)
    .sort({ fecha: -1, createdAt: -1 })
    .limit(safeLimit)
    .populate<{
      productoId: { _id: mongoose.Types.ObjectId; nombre: string; presentacion: string } | null;
    }>('productoId', 'nombre presentacion')
    .populate<{
      empleadoId: {
        _id: mongoose.Types.ObjectId;
        nombre: string;
        codigoEmpleado: string | null;
      } | null;
    }>('empleadoId', 'nombre codigoEmpleado')
    .lean();

  const movements: StockMovementDTO[] = movimientos
    .filter((mov) => mov.productoId !== null)
    .map((mov) => ({
      id: mov._id.toString(),
      existenciaId: mov.existenciaId.toString(),
      productoId: mov.productoId!._id.toString(),
      productoNombre: mov.productoId!.nombre,
      presentacion: mov.productoId!.presentacion,
      sucursalId: branch.id,
      empleadoId: mov.empleadoId ? mov.empleadoId._id.toString() : '',
      empleadoNombre: mov.empleadoId?.nombre ?? 'Empleado',
      codigoEmpleado: mov.empleadoId?.codigoEmpleado ?? null,
      fecha: mov.fecha.toISOString(),
      tipo: mov.tipo,
      cantidad: mov.cantidad,
      motivo: mov.motivo,
    }));

  return { branch, movements };
};

// ============================================================================
// HU-19: Alertas de stock bajo por sucursal (Empleado + función reutilizable)
// ============================================================================

export interface StockAlertEvaluationInput {
  _id: mongoose.Types.ObjectId | string;
  productoId: mongoose.Types.ObjectId | string;
  sucursalId: mongoose.Types.ObjectId | string;
  cantidad: number;
  reservada: number;
  umbralMinimo: number;
}

export interface StockAlertEvaluationResult {
  action: 'CREATED' | 'KEPT' | 'RESOLVED' | 'NONE';
  disponible: number;
  umbralMinimo: number;
}

export interface StockAlertDTO {
  id: string;
  existenciaId: string;
  productoId: string;
  productoNombre: string;
  presentacion: string;
  categoriaNombre: string;
  sucursalId: string;
  cantidad: number;
  reservada: number;
  disponible: number;
  umbralMinimo: number;
  faltante: number;
  fechaCreacion: string;
  updatedAt: string;
  estado: EstadoAlerta;
}

/**
 * Función reutilizable (HU-19 / cierre Parte 2):
 * Evalúa si `disponible <= umbralMinimo` para una existencia:
 * - Si está en o por debajo del umbral, crea o mantiene una única AlertaStock en estado PENDIENTE.
 * - Si supera el umbral, cambia automáticamente las alertas PENDIENTE a ATENDIDA.
 */
export const evaluateStockAlert = async (
  existencia: StockAlertEvaluationInput,
): Promise<StockAlertEvaluationResult> => {
  const disponible = calcularDisponible(existencia.cantidad, existencia.reservada);

  if (disponible <= existencia.umbralMinimo) {
    const existingPending = await AlertaStock.findOne({
      productoId: existencia.productoId,
      sucursalId: existencia.sucursalId,
      estado: EstadoAlerta.PENDIENTE,
    }).select('_id');

    if (existingPending) {
      return {
        action: 'KEPT',
        disponible,
        umbralMinimo: existencia.umbralMinimo,
      };
    }

    await AlertaStock.create({
      existenciaId: existencia._id,
      productoId: existencia.productoId,
      sucursalId: existencia.sucursalId,
      fechaCreacion: new Date(),
      estado: EstadoAlerta.PENDIENTE,
    });

    return {
      action: 'CREATED',
      disponible,
      umbralMinimo: existencia.umbralMinimo,
    };
  }

  const resolved = await AlertaStock.updateMany(
    {
      productoId: existencia.productoId,
      sucursalId: existencia.sucursalId,
      estado: EstadoAlerta.PENDIENTE,
    },
    { $set: { estado: EstadoAlerta.ATENDIDA } },
  );

  return {
    action: resolved.modifiedCount > 0 ? 'RESOLVED' : 'NONE',
    disponible,
    umbralMinimo: existencia.umbralMinimo,
  };
};

/**
 * Wrapper práctico para invocar desde otros módulos (ej. orders.service.ts)
 * pasando únicamente productoId y sucursalId.
 */
export const evaluateStockAlertForProductBranch = async (
  productoId: mongoose.Types.ObjectId | string,
  sucursalId: mongoose.Types.ObjectId | string,
): Promise<StockAlertEvaluationResult | null> => {
  const existencia = await Existencia.findOne({ productoId, sucursalId }).lean();
  if (!existencia) return null;
  return evaluateStockAlert(existencia);
};

export const listBranchStockAlerts = async (
  sucursalId: string | null,
  estadoFilter?: EstadoAlerta,
): Promise<{ branch: InventoryBranchDTO; alerts: StockAlertDTO[] }> => {
  const branch = await assertEmployeeBranch(sucursalId);

  // Sincronizar alertas con las existencias reales de la sucursal (incluye datos seed o cambios externos)
  const existencias = await Existencia.find({ sucursalId: branch.id }).lean();
  for (const ex of existencias) {
    await evaluateStockAlert(ex);
  }

  const query: Record<string, unknown> = { sucursalId: branch.id };
  if (estadoFilter) {
    query.estado = estadoFilter;
  }

  const [alertDocs, categories] = await Promise.all([
    AlertaStock.find(query)
      .sort({ fechaCreacion: -1, createdAt: -1 })
      .populate<{
        productoId: {
          _id: mongoose.Types.ObjectId;
          nombre: string;
          presentacion: string;
          categoriaId: mongoose.Types.ObjectId;
        } | null;
      }>('productoId', 'nombre presentacion categoriaId')
      .populate<{
        existenciaId: {
          _id: mongoose.Types.ObjectId;
          cantidad: number;
          reservada: number;
          umbralMinimo: number;
        } | null;
      }>('existenciaId', 'cantidad reservada umbralMinimo')
      .lean(),
    buildCategoriesList(),
  ]);

  const categoryLabelMap = new Map(categories.map((cat) => [cat.id, cat.etiqueta]));

  const alerts: StockAlertDTO[] = alertDocs
    .filter((doc) => doc.productoId !== null && doc.existenciaId !== null)
    .map((doc) => {
      const prod = doc.productoId!;
      const ex = doc.existenciaId!;
      const disponible = calcularDisponible(ex.cantidad, ex.reservada);
      const faltante = Math.max(0, ex.umbralMinimo - disponible + 1);

      return {
        id: doc._id.toString(),
        existenciaId: ex._id.toString(),
        productoId: prod._id.toString(),
        productoNombre: prod.nombre,
        presentacion: prod.presentacion,
        categoriaNombre: categoryLabelMap.get(prod.categoriaId.toString()) ?? 'Sin categoría',
        sucursalId: branch.id,
        cantidad: ex.cantidad,
        reservada: ex.reservada,
        disponible,
        umbralMinimo: ex.umbralMinimo,
        faltante: disponible <= ex.umbralMinimo ? faltante : 0,
        fechaCreacion: doc.fechaCreacion.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        estado: doc.estado,
      };
    })
    .sort((a, b) => {
      if (a.estado !== b.estado) {
        return a.estado === EstadoAlerta.PENDIENTE ? -1 : 1;
      }
      if (a.estado === EstadoAlerta.PENDIENTE && a.disponible !== b.disponible) {
        return a.disponible - b.disponible;
      }
      return new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime();
    });

  return { branch, alerts };
};

// ============================================================================
// HU-25: Gestión de promociones (Propietario)
// ============================================================================

export interface PromotionInput {
  productoId: string;
  precioPromocional: number;
  fechaInicio: string;
  fechaFin: string;
}

export interface PromotionProductOptionDTO {
  id: string;
  nombre: string;
  presentacion: string;
  precio: number;
  estado: EstadoProducto;
}

export type PromotionValidityStatus = 'VIGENTE' | 'PROGRAMADA' | 'EXPIRADA' | 'FINALIZADA';

export interface InventoryPromotionDTO {
  id: string;
  productoId: string;
  productoNombre: string;
  presentacion: string;
  precioRegular: number;
  precioPromocional: number;
  porcentajeDescuento: number;
  fechaInicio: string;
  fechaFin: string;
  activa: boolean;
  estadoVigencia: PromotionValidityStatus;
  createdAt: string;
  updatedAt: string;
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const parsePromotionDate = (raw: string, bound: 'start' | 'end'): Date => {
  const trimmed = raw.trim();
  const date = DATE_ONLY_REGEX.test(trimmed)
    ? new Date(`${trimmed}${bound === 'start' ? 'T00:00:00.000-06:00' : 'T23:59:59.999-06:00'}`)
    : new Date(trimmed);

  if (Number.isNaN(date.getTime())) {
    throw new AppError('El formato de fecha proporcionado no es válido.', 400);
  }
  return date;
};

export const calcularPorcentajeDescuento = (
  precioRegular: number,
  precioPromocional: number,
): number => {
  if (precioRegular <= 0 || precioPromocional >= precioRegular) return 0;
  return Math.round(((precioRegular - precioPromocional) / precioRegular) * 100);
};

export const haySolapamientoFechas = (
  inicioA: Date,
  finA: Date,
  inicioB: Date,
  finB: Date,
): boolean => {
  return inicioA.getTime() <= finB.getTime() && finA.getTime() >= inicioB.getTime();
};

export const determinarEstadoVigenciaPromocion = (
  activa: boolean,
  fechaInicio: Date,
  fechaFin: Date,
  now = new Date(),
): PromotionValidityStatus => {
  if (!activa) return 'FINALIZADA';
  const nowTime = now.getTime();
  if (nowTime < fechaInicio.getTime()) return 'PROGRAMADA';
  if (nowTime > fechaFin.getTime()) return 'EXPIRADA';
  return 'VIGENTE';
};

const assertNoOverlappingPromotion = async (
  productoId: string,
  fechaInicio: Date,
  fechaFin: Date,
  excludePromotionId?: string,
): Promise<void> => {
  const query: Record<string, unknown> = {
    productoId,
    activa: true,
    fechaInicio: { $lte: fechaFin },
    fechaFin: { $gte: fechaInicio },
  };

  if (excludePromotionId) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludePromotionId) };
  }

  const overlapping = await Promocion.findOne(query).select('_id fechaInicio fechaFin').lean();
  if (overlapping) {
    throw new AppError(
      'El producto ya tiene otra promoción activa cuyas fechas se solapan con el período indicado.',
      409,
    );
  }
};

const formatPromotionDTO = (
  promo: Pick<
    IPromocion,
    '_id' | 'precioPromocional' | 'fechaInicio' | 'fechaFin' | 'activa' | 'createdAt' | 'updatedAt'
  >,
  producto: { _id: mongoose.Types.ObjectId; nombre: string; presentacion: string; precio: number },
  now = new Date(),
): InventoryPromotionDTO => {
  const precioPromocional = Math.round(promo.precioPromocional * 100) / 100;
  return {
    id: promo._id.toString(),
    productoId: producto._id.toString(),
    productoNombre: producto.nombre,
    presentacion: producto.presentacion,
    precioRegular: producto.precio,
    precioPromocional,
    porcentajeDescuento: calcularPorcentajeDescuento(producto.precio, precioPromocional),
    fechaInicio: promo.fechaInicio.toISOString(),
    fechaFin: promo.fechaFin.toISOString(),
    activa: promo.activa,
    estadoVigencia: determinarEstadoVigenciaPromocion(
      promo.activa,
      promo.fechaInicio,
      promo.fechaFin,
      now,
    ),
    createdAt: promo.createdAt.toISOString(),
    updatedAt: promo.updatedAt.toISOString(),
  };
};

export const listInventoryPromotions = async (): Promise<{
  promotions: InventoryPromotionDTO[];
  products: PromotionProductOptionDTO[];
}> => {
  const [promociones, productos] = await Promise.all([
    Promocion.find()
      .sort({ activa: -1, fechaInicio: -1, createdAt: -1 })
      .populate<{
        productoId: {
          _id: mongoose.Types.ObjectId;
          nombre: string;
          presentacion: string;
          precio: number;
        } | null;
      }>('productoId', 'nombre presentacion precio')
      .lean(),
    Producto.find().sort({ nombre: 1 }).select('nombre presentacion precio estado').lean(),
  ]);

  const now = new Date();
  const promotions: InventoryPromotionDTO[] = promociones
    .filter((promo) => promo.productoId !== null)
    .map((promo) => formatPromotionDTO(promo, promo.productoId!, now));

  const products: PromotionProductOptionDTO[] = productos.map((prod) => ({
    id: prod._id.toString(),
    nombre: prod.nombre,
    presentacion: prod.presentacion,
    precio: prod.precio,
    estado: prod.estado,
  }));

  return { promotions, products };
};

export const createInventoryPromotion = async (
  input: PromotionInput,
): Promise<{ message: string; promotion: InventoryPromotionDTO }> => {
  assertValidObjectId(input.productoId, 'producto');

  const producto = await Producto.findById(input.productoId)
    .select('nombre presentacion precio')
    .lean();
  if (!producto) {
    throw new AppError('El producto seleccionado no existe.', 404);
  }

  if (input.precioPromocional <= 0 || input.precioPromocional >= producto.precio) {
    throw new AppError(
      `El precio promocional debe ser mayor a 0 y menor al precio regular ($${producto.precio.toFixed(2)}).`,
      400,
    );
  }

  const fechaInicio = parsePromotionDate(input.fechaInicio, 'start');
  const fechaFin = parsePromotionDate(input.fechaFin, 'end');
  if (fechaInicio.getTime() > fechaFin.getTime()) {
    throw new AppError('La fecha de inicio debe ser menor o igual a la fecha de fin.', 400);
  }

  await assertNoOverlappingPromotion(input.productoId, fechaInicio, fechaFin);

  const promocion = await Promocion.create({
    productoId: producto._id,
    precioPromocional: Math.round(input.precioPromocional * 100) / 100,
    fechaInicio,
    fechaFin,
    activa: true,
  });

  return {
    message: 'Promoción creada correctamente.',
    promotion: formatPromotionDTO(promocion, producto),
  };
};

export const updateInventoryPromotion = async (
  promotionId: string,
  input: PromotionInput,
): Promise<{ message: string; promotion: InventoryPromotionDTO }> => {
  assertValidObjectId(promotionId, 'promoción');
  assertValidObjectId(input.productoId, 'producto');

  const promocion = await Promocion.findById(promotionId);
  if (!promocion) {
    throw new AppError('Promoción no encontrada.', 404);
  }

  const producto = await Producto.findById(input.productoId)
    .select('nombre presentacion precio')
    .lean();
  if (!producto) {
    throw new AppError('El producto seleccionado no existe.', 404);
  }

  if (input.precioPromocional <= 0 || input.precioPromocional >= producto.precio) {
    throw new AppError(
      `El precio promocional debe ser mayor a 0 y menor al precio regular ($${producto.precio.toFixed(2)}).`,
      400,
    );
  }

  const fechaInicio = parsePromotionDate(input.fechaInicio, 'start');
  const fechaFin = parsePromotionDate(input.fechaFin, 'end');
  if (fechaInicio.getTime() > fechaFin.getTime()) {
    throw new AppError('La fecha de inicio debe ser menor o igual a la fecha de fin.', 400);
  }

  if (promocion.activa) {
    await assertNoOverlappingPromotion(input.productoId, fechaInicio, fechaFin, promotionId);
  }

  promocion.productoId = producto._id;
  promocion.precioPromocional = Math.round(input.precioPromocional * 100) / 100;
  promocion.fechaInicio = fechaInicio;
  promocion.fechaFin = fechaFin;
  await promocion.save();

  return {
    message: 'Promoción actualizada correctamente.',
    promotion: formatPromotionDTO(promocion, producto),
  };
};

export const deactivateInventoryPromotion = async (
  promotionId: string,
): Promise<{ message: string; promotion: InventoryPromotionDTO }> => {
  assertValidObjectId(promotionId, 'promoción');

  const promocion = await Promocion.findById(promotionId);
  if (!promocion) {
    throw new AppError('Promoción no encontrada.', 404);
  }

  const producto = await Producto.findById(promocion.productoId)
    .select('nombre presentacion precio')
    .lean();
  if (!producto) {
    throw new AppError('El producto asociado a la promoción no existe.', 404);
  }

  const wasActive = promocion.activa;
  if (wasActive) {
    promocion.activa = false;
    await promocion.save();
  }

  return {
    message: wasActive
      ? 'Promoción finalizada correctamente.'
      : 'La promoción ya se encontraba finalizada.',
    promotion: formatPromotionDTO(promocion, producto),
  };
};
