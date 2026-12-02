// Llamadas HTTP de catálogo, sucursales, búsqueda, ofertas y favoritos
import { http } from './http';
import type { BranchDTO, CategoryDTO, CondicionVenta, ProductCardDTO } from '../types';

export type CatalogSortOption = 'price_asc' | 'price_desc';

export interface CatalogProductsParams {
  branchId: string;
  onlyAvailable?: boolean;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: CatalogSortOption;
}

export interface CatalogBranchSummary {
  id: string;
  nombre: string;
}

export interface CatalogProductItem extends ProductCardDTO {
  categoriaId?: string;
}

export interface CatalogProductsResponse {
  sucursal: CatalogBranchSummary;
  productos: CatalogProductItem[];
}

interface PublicBranchApiDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: number | null;
  longitud: number | null;
  abierta?: boolean | null;
}

interface CatalogProductApiDTO {
  id: string;
  nombre: string;
  presentacion: string;
  precio?: number;
  precioRegular?: number;
  precioPromocional?: number | null;
  porcentajeDescuento?: number | null;
  condicionVenta: CondicionVenta;
  categoriaId?: string;
  categoriaNombre?: string;
  imagen?: string | null;
  imagenes?: string[];
  cantidad?: number;
  reservada?: number;
  umbralMinimo?: number;
  disponible: number;
  estadoStock: string;
}

interface CatalogProductsApiResponse {
  sucursal: CatalogBranchSummary;
  productos: CatalogProductApiDTO[];
}

/**
 * Calcula la disponibilidad neta aplicando la fórmula: disponible = cantidad - reservada.
 */
export const calculateAvailableStock = (cantidad: number, reservada = 0): number =>
  Math.max(0, cantidad - reservada);

/**
 * Normaliza el estado de stock devuelto por el backend ('Disponible', 'Pocas unidades', 'Agotado')
 * al contrato del frontend ('DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO').
 */
export const normalizeStockStatus = (
  estadoStock: string,
  disponible: number,
): ProductCardDTO['estadoStock'] => {
  if (disponible <= 0) return 'AGOTADO';
  const normalized = estadoStock.trim().toUpperCase().replace(/\s+/g, '_');
  if (normalized === 'AGOTADO') return 'AGOTADO';
  if (normalized === 'POCAS_UNIDADES') return 'POCAS_UNIDADES';
  return 'DISPONIBLE';
};

export const buildCategoryNameMap = (categories: CategoryDTO[]): Map<string, string> => {
  const map = new Map<string, string>();
  const visit = (nodes: CategoryDTO[]) => {
    for (const node of nodes) {
      map.set(node.id, node.nombre);
      if (node.subcategorias && node.subcategorias.length > 0) {
        visit(node.subcategorias);
      }
    }
  };
  visit(categories);
  return map;
};

export interface CategorySelection {
  root: CategoryDTO;
  subcategory: CategoryDTO | null;
}

/**
 * Localiza una categoría o subcategoría seleccionada dentro del árbol de categorías.
 */
export const findCategoryInTree = (
  categories: CategoryDTO[],
  categoryId: string | null | undefined,
): CategorySelection | null => {
  if (!categoryId) return null;

  for (const root of categories) {
    if (root.id === categoryId) {
      return { root, subcategory: null };
    }
    const sub = root.subcategorias?.find((child) => child.id === categoryId) ?? null;
    if (sub) {
      return { root, subcategory: sub };
    }
  }

  return null;
};

/**
 * GET /api/catalog/branches
 */
export const getCatalogBranchesRequest = async (): Promise<BranchDTO[]> => {
  const { data } = await http.get<{ sucursales: PublicBranchApiDTO[] }>('/catalog/branches');
  return data.sucursales.map((branch) => ({
    ...branch,
    activa: true,
    abierta: branch.abierta ?? null,
  }));
};

/**
 * GET /api/catalog/categories
 */
export const getCatalogCategoriesRequest = async (): Promise<CategoryDTO[]> => {
  const { data } = await http.get<{ categorias: CategoryDTO[] }>('/catalog/categories');
  return data.categorias;
};

/**
 * GET /api/catalog/products
 */
export const getCatalogProductsRequest = async (
  params: CatalogProductsParams,
  categoryNamesById?: Map<string, string>,
): Promise<CatalogProductsResponse> => {
  const queryParams: Record<string, string | number | boolean> = {
    branchId: params.branchId,
  };

  if (params.onlyAvailable) {
    queryParams.onlyAvailable = true;
  }
  if (params.search && params.search.trim().length >= 3) {
    queryParams.search = params.search.trim();
  }
  if (params.categoryId) {
    queryParams.categoryId = params.categoryId;
  }
  if (params.minPrice !== undefined) {
    queryParams.minPrice = params.minPrice;
  }
  if (params.maxPrice !== undefined) {
    queryParams.maxPrice = params.maxPrice;
  }
  if (params.sort) {
    queryParams.sort = params.sort;
  }

  const { data } = await http.get<CatalogProductsApiResponse>('/catalog/products', {
    params: queryParams,
  });

  const productos: CatalogProductItem[] = data.productos.map((item) => {
    const disponible =
      typeof item.cantidad === 'number'
        ? calculateAvailableStock(item.cantidad, item.reservada ?? 0)
        : Math.max(0, item.disponible);

    const estadoStock = normalizeStockStatus(item.estadoStock, disponible);
    const precioRegular = item.precioRegular ?? item.precio ?? 0;
    const imagenes =
      item.imagenes && item.imagenes.length > 0
        ? item.imagenes
        : item.imagen
          ? [item.imagen]
          : [];

    return {
      id: item.id,
      nombre: item.nombre,
      presentacion: item.presentacion,
      categoriaId: item.categoriaId,
      categoriaNombre:
        item.categoriaNombre ??
        (item.categoriaId ? categoryNamesById?.get(item.categoriaId) : undefined) ??
        'Medicamento',
      precioRegular,
      precioPromocional: item.precioPromocional ?? null,
      porcentajeDescuento: item.porcentajeDescuento ?? null,
      condicionVenta: item.condicionVenta,
      disponible,
      estadoStock,
      imagenes,
    };
  });

  return {
    sucursal: data.sucursal,
    productos,
  };
};
