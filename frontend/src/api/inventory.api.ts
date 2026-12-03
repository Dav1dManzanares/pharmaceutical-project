import { http } from './http';
import type { CondicionVenta, EstadoAlerta, EstadoProducto, TipoMovimiento } from '../types';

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
  imagenFrenteActual?: string;
  imagenReversoActual?: string;
  imagenFrenteFile?: File | null;
  imagenReversoFile?: File | null;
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

const buildProductFormData = (payload: ProductPayload): FormData => {
  const formData = new FormData();
  formData.append('nombre', payload.nombre);
  formData.append('descripcion', payload.descripcion);
  formData.append('presentacion', payload.presentacion);
  formData.append('componentesActivos', payload.componentesActivos);
  formData.append('modoUso', payload.modoUso);
  formData.append('contraindicaciones', payload.contraindicaciones);
  formData.append('precio', String(payload.precio));
  formData.append('condicionVenta', payload.condicionVenta);
  if (payload.estado !== undefined) {
    formData.append('estado', payload.estado);
  }
  formData.append('categoriaId', payload.categoriaId);
  formData.append('imagenFrenteActual', payload.imagenFrenteActual ?? '');
  formData.append('imagenReversoActual', payload.imagenReversoActual ?? '');
  if (payload.imagenFrenteFile) {
    formData.append('imagenFrente', payload.imagenFrenteFile);
  }
  if (payload.imagenReversoFile) {
    formData.append('imagenReverso', payload.imagenReversoFile);
  }
  if (payload.existencias !== undefined) {
    formData.append('existencias', JSON.stringify(payload.existencias));
  }
  return formData;
};

export const createInventoryProduct = async (
  payload: ProductPayload,
): Promise<ProductMutationResponse> => {
  const formData = buildProductFormData(payload);
  const { data } = await http.post<ProductMutationResponse>('/inventory/products', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

export const updateInventoryProduct = async (
  id: string,
  payload: ProductPayload,
): Promise<ProductMutationResponse> => {
  const formData = buildProductFormData(payload);
  const { data } = await http.put<ProductMutationResponse>(`/inventory/products/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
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

export interface BranchAlertsResponse {
  branch: InventoryBranchDTO;
  alerts: StockAlertDTO[];
}

export type PromotionValidityStatus = 'VIGENTE' | 'PROGRAMADA' | 'EXPIRADA' | 'FINALIZADA';

export interface PromotionProductOptionDTO {
  id: string;
  nombre: string;
  presentacion: string;
  precio: number;
  estado: EstadoProducto;
}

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

export interface PromotionPayload {
  productoId: string;
  precioPromocional: number;
  fechaInicio: string;
  fechaFin: string;
}

export interface InventoryPromotionsResponse {
  promotions: InventoryPromotionDTO[];
  products: PromotionProductOptionDTO[];
}

export interface PromotionMutationResponse {
  message: string;
  promotion: InventoryPromotionDTO;
}

// HU-19: Alertas de stock bajo por sucursal (Empleado)
export const getBranchStockAlerts = async (
  estado?: EstadoAlerta,
): Promise<BranchAlertsResponse> => {
  const params = estado ? { estado } : undefined;
  const { data } = await http.get<BranchAlertsResponse>('/inventory/alerts', { params });
  return data;
};

// HU-25: Promociones (Propietario)
export const getInventoryPromotions = async (): Promise<InventoryPromotionsResponse> => {
  const { data } = await http.get<InventoryPromotionsResponse>('/inventory/promotions');
  return data;
};

export const createInventoryPromotion = async (
  payload: PromotionPayload,
): Promise<PromotionMutationResponse> => {
  const { data } = await http.post<PromotionMutationResponse>('/inventory/promotions', payload);
  return data;
};

export const updateInventoryPromotion = async (
  id: string,
  payload: PromotionPayload,
): Promise<PromotionMutationResponse> => {
  const { data } = await http.put<PromotionMutationResponse>(
    `/inventory/promotions/${id}`,
    payload,
  );
  return data;
};

export const deactivateInventoryPromotion = async (
  id: string,
): Promise<PromotionMutationResponse> => {
  const { data } = await http.patch<PromotionMutationResponse>(
    `/inventory/promotions/${id}/deactivate`,
  );
  return data;
};
