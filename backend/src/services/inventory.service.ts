import mongoose from 'mongoose';
import { AppError } from '../middlewares/error.middleware.js';
import { Categoria } from '../models/Categoria.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { MovimientoInventario } from '../models/MovimientoInventario.model.js';
import { Producto, type IProducto } from '../models/Producto.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import {
  type CondicionVenta,
  EstadoProducto,
  TipoMovimiento,
} from '../types/enums.js';

export interface ProductBranchStockInput {
  sucursalId: string;
  cantidad: number;
  umbralMinimo: number;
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

export const createInventoryProduct = async (
  input: CreateProductInput,
  ownerId: string,
): Promise<{ message: string; product: InventoryProductDTO }> => {
  await validateCategoryExists(input.categoriaId);
  await assertNoDuplicateProduct(input.nombre, input.presentacion);

  const existenciasInput = input.existencias ?? [];
  await validateAndDedupeBranchStocks(existenciasInput);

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
    imagenes: input.imagenes ?? [],
    creadoPor: ownerId,
  });

  if (existenciasInput.length > 0) {
    await Existencia.insertMany(
      existenciasInput.map((item) => ({
        productoId: producto._id,
        sucursalId: item.sucursalId,
        cantidad: item.cantidad,
        reservada: 0,
        umbralMinimo: item.umbralMinimo,
      })),
    );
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
  if (input.imagenes !== undefined) {
    producto.imagenes = input.imagenes;
  }

  await producto.save();

  if (existenciasInput !== undefined) {
    for (const item of existenciasInput) {
      await Existencia.findOneAndUpdate(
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
