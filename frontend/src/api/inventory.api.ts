import { http } from './http';
import type { CondicionVenta, EstadoProducto, TipoMovimiento } from '../types';

export interface ProductBranchStockInput {
  sucursalId: string;
  cantidad: number;
  umbralMinimo: number;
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

export interface ProductPayload {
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

export interface InventoryProductsResponse {
  products: InventoryProductDTO[];
  categories: InventoryCategoryDTO[];
  branches: InventoryBranchDTO[];
}

export interface ProductMutationResponse {
  message: string;
  product: InventoryProductDTO;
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

export interface CreateStockMovementPayload {
  productoId: string;
  tipo: TipoMovimiento;
  cantidad: number;
  motivo: string;
}

export interface BranchStockResponse {
  branch: InventoryBranchDTO;
  stock: BranchStockItemDTO[];
}

export interface StockMovementMutationResponse {
  message: string;
  movement: StockMovementDTO;
  stock: BranchStockItemDTO;
}

export interface BranchMovementsResponse {
  branch: InventoryBranchDTO;
  movements: StockMovementDTO[];
}

// HU-21: Productos (Propietario)
export const getInventoryProducts = async (): Promise<InventoryProductsResponse> => {
  const { data } = await http.get<InventoryProductsResponse>('/inventory/products');
  return data;
};

export const createInventoryProduct = async (
  payload: ProductPayload,
): Promise<ProductMutationResponse> => {
  const { data } = await http.post<ProductMutationResponse>('/inventory/products', payload);
  return data;
};

export const updateInventoryProduct = async (
  id: string,
  payload: ProductPayload,
): Promise<ProductMutationResponse> => {
  const { data } = await http.put<ProductMutationResponse>(`/inventory/products/${id}`, payload);
  return data;
};

export const updateInventoryProductStatus = async (
  id: string,
  estado: EstadoProducto,
): Promise<ProductMutationResponse> => {
  const { data } = await http.patch<ProductMutationResponse>(`/inventory/products/${id}/status`, {
    estado,
  });
  return data;
};

// HU-24: Existencias y movimientos por sucursal (Empleado)
export const getBranchStock = async (): Promise<BranchStockResponse> => {
  const { data } = await http.get<BranchStockResponse>('/inventory/stock');
  return data;
};

export const registerStockMovement = async (
  payload: CreateStockMovementPayload,
): Promise<StockMovementMutationResponse> => {
  const { data } = await http.post<StockMovementMutationResponse>(
    '/inventory/stock/movements',
    payload,
  );
  return data;
};

export const getBranchStockMovements = async (
  productoId?: string,
): Promise<BranchMovementsResponse> => {
  const params = productoId ? { productoId } : undefined;
  const { data } = await http.get<BranchMovementsResponse>('/inventory/stock/movements', {
    params,
  });
  return data;
};
