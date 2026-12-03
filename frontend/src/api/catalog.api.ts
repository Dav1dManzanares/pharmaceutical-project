// Llamadas HTTP de catálogo, sucursales, búsqueda, ofertas y favoritos
import { http } from './http';
import type { BranchDTO, CategoryDTO, CondicionVenta, ProductCardDTO } from '../types';

export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_MAX_LENGTH = 100;

export type CatalogSortOption = 'price_asc' | 'price_desc';

export interface ProductSuggestionDTO {
  id: string;
  nombre: string;
  presentacion: string;
  condicionVenta: CondicionVenta;
}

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

export interface NearestBranchDTO extends BranchDTO {
  distanciaKm: number | null;
  coincideZona: boolean;
  disponible: number | null;
  estadoStock: ProductCardDTO['estadoStock'] | null;
}

export interface NearestBranchesParams {
  lat?: number;
  lng?: number;
  zone?: string;
  productId?: string;
}

export interface NearestBranchesResponse {
  criterio: 'ubicacion' | 'zona' | 'alfabetico';
  zonaBuscada: string | null;
  productoId: string | null;
  sucursales: NearestBranchDTO[];
}

interface NearestBranchApiDTO extends PublicBranchApiDTO {
  distanciaKm: number | null;
  coincideZona: boolean;
  disponible: number | null;
  estadoStock: string | null;
}

/**
 * GET /api/catalog/branches/nearest?lat=&lng=&zone=&productId=
 */
export const getNearestBranchesRequest = async (
  params: NearestBranchesParams = {},
): Promise<NearestBranchesResponse> => {
  const queryParams: Record<string, string | number> = {};
  if (params.lat !== undefined && params.lng !== undefined) {
    queryParams.lat = params.lat;
    queryParams.lng = params.lng;
  }
  if (params.zone && params.zone.trim()) {
    queryParams.zone = params.zone.trim();
  }
  if (params.productId && params.productId.trim()) {
    queryParams.productId = params.productId.trim();
  }

  const { data } = await http.get<{
    criterio: 'ubicacion' | 'zona' | 'alfabetico';
    zonaBuscada: string | null;
    productoId: string | null;
    sucursales: NearestBranchApiDTO[];
  }>('/catalog/branches/nearest', { params: queryParams });

  return {
    criterio: data.criterio,
    zonaBuscada: data.zonaBuscada,
    productoId: data.productoId,
    sucursales: data.sucursales.map((branch) => ({
      ...branch,
      activa: true,
      abierta: branch.abierta ?? null,
      estadoStock:
        branch.estadoStock !== null && branch.disponible !== null
          ? normalizeStockStatus(branch.estadoStock, branch.disponible)
          : null,
    })),
  };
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
  if (
    params.search &&
    params.search.trim().length >= SEARCH_MIN_LENGTH &&
    params.search.trim().length <= SEARCH_MAX_LENGTH
  ) {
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

export interface SearchValidationResult {
  valid: boolean;
  trimmed: string;
  error: string | null;
}

/**
 * Valida criterios de búsqueda antes de consultar el catálogo o sugerencias.
 */
export const validateCatalogSearchQuery = (rawQuery: string): SearchValidationResult => {
  const trimmed = rawQuery.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      trimmed,
      error: `Ingresa al menos ${SEARCH_MIN_LENGTH} caracteres para buscar por nombre o componente activo.`,
    };
  }
  if (trimmed.length < SEARCH_MIN_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `La búsqueda requiere al menos ${SEARCH_MIN_LENGTH} caracteres.`,
    };
  }
  if (trimmed.length > SEARCH_MAX_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `La búsqueda admite como máximo ${SEARCH_MAX_LENGTH} caracteres.`,
    };
  }
  return { valid: true, trimmed, error: null };
};

/**
 * GET /api/catalog/products/suggestions?search=
 */
export const getProductSuggestionsRequest = async (
  search: string,
): Promise<ProductSuggestionDTO[]> => {
  const { valid, trimmed } = validateCatalogSearchQuery(search);
  if (!valid) return [];

  const { data } = await http.get<{ sugerencias: ProductSuggestionDTO[] }>(
    '/catalog/products/suggestions',
    { params: { search: trimmed } },
  );
  return data.sugerencias;
};

const normalizeSearchText = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const levenshteinDistance = (a: string, b: string): number => {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
};

/**
 * Sugiere nombres de medicamentos cercanos ante errores ortográficos leves en búsquedas sin resultados.
 */
export const findApproximateProductNames = (
  query: string,
  productNames: string[],
  maxResults = 3,
): string[] => {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length < SEARCH_MIN_LENGTH) return [];

  const maxAllowedDistance = normalizedQuery.length <= 5 ? 1 : 2;
  const scored = new Map<string, number>();

  for (const rawName of productNames) {
    const normalizedName = normalizeSearchText(rawName);
    if (!normalizedName) continue;

    if (normalizedName.includes(normalizedQuery)) {
      scored.set(rawName, 0);
      continue;
    }

    const tokens = normalizedName.split(/\s+/).filter((token) => token.length >= 3);
    let bestDistance = levenshteinDistance(normalizedQuery, normalizedName);

    for (const token of tokens) {
      const dist = levenshteinDistance(normalizedQuery, token);
      if (dist < bestDistance) bestDistance = dist;
    }

    if (bestDistance <= maxAllowedDistance) {
      const prev = scored.get(rawName);
      if (prev === undefined || bestDistance < prev) {
        scored.set(rawName, bestDistance);
      }
    }
  }

  return [...scored.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .slice(0, maxResults)
    .map(([name]) => name);
};

export interface PriceRangeValidationResult {
  valid: boolean;
  minPrice?: number;
  maxPrice?: number;
  error: string | null;
}

const parseOptionalPrice = (
  raw: string,
  label: string,
): { ok: true; value: number | undefined } | { ok: false; error: string } => {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { ok: false, error: `${label} debe ser un número válido.` };
  }
  if (parsed < 0) {
    return { ok: false, error: `${label} no puede ser negativo.` };
  }
  return { ok: true, value: Math.round(parsed * 100) / 100 };
};

/**
 * Valida el rango de precios (mínimo y máximo) verificando que mínimo <= máximo.
 */
export const validatePriceRange = (
  minRaw: string,
  maxRaw: string,
): PriceRangeValidationResult => {
  const minParsed = parseOptionalPrice(minRaw, 'El precio mínimo');
  if (!minParsed.ok) {
    return { valid: false, error: minParsed.error };
  }

  const maxParsed = parseOptionalPrice(maxRaw, 'El precio máximo');
  if (!maxParsed.ok) {
    return { valid: false, error: maxParsed.error };
  }

  if (
    minParsed.value !== undefined &&
    maxParsed.value !== undefined &&
    minParsed.value > maxParsed.value
  ) {
    return {
      valid: false,
      error: 'El precio mínimo no puede ser mayor que el precio máximo.',
    };
  }

  return {
    valid: true,
    minPrice: minParsed.value,
    maxPrice: maxParsed.value,
    error: null,
  };
};

/**
 * Devuelve el precio vigente del producto respetando el precio promocional si existe.
 */
export const getEffectiveProductPrice = (
  product: Pick<ProductCardDTO, 'precioRegular' | 'precioPromocional'>,
): number => product.precioPromocional ?? product.precioRegular;

export interface BranchScheduleBreakdown {
  regular: string[];
  special: string[];
}

const SPECIAL_SCHEDULE_PATTERN = /festiv|feriad|especial|excepci|^domingos?\b/i;

/**
 * Separa los tramos de horario devueltos por el backend (separados por «|»)
 * distinguiendo horarios habituales y horarios especiales o festivos sin inventar datos.
 */
export const splitBranchSchedule = (horario: string): BranchScheduleBreakdown => {
  const segments = horario
    .split('|')
    .map((segment) => segment.trim())
    .filter(Boolean);

  const regular: string[] = [];
  const special: string[] = [];

  for (const segment of segments) {
    if (SPECIAL_SCHEDULE_PATTERN.test(normalizeSearchText(segment))) {
      special.push(segment);
    } else {
      regular.push(segment);
    }
  }

  return { regular, special };
};

export interface CatalogOfferItem extends ProductCardDTO {
  promocionId: string;
  categoriaId?: string;
  precioPromocional: number;
  porcentajeDescuento: number;
  fechaInicio: string;
  fechaFin: string;
}

interface CatalogOfferApiItem {
  id: string;
  promocionId: string;
  nombre: string;
  presentacion: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number;
  porcentajeDescuento: number;
  fechaInicio: string;
  fechaFin: string;
  condicionVenta: CondicionVenta;
  imagen?: string | null;
  imagenes?: string[];
  disponible: number;
  estadoStock: string;
}

interface CatalogOffersApiResponse {
  sucursal: { id: string; nombre: string } | null;
  ofertas: CatalogOfferApiItem[];
}

export interface CatalogOffersResponse {
  sucursal: { id: string; nombre: string } | null;
  ofertas: CatalogOfferItem[];
}

/**
 * HU-11: Obtiene los productos con promociones vigentes a la fecha actual.
 * GET /api/catalog/offers?branchId=
 */
export const getCatalogOffersRequest = async (
  branchId?: string,
): Promise<CatalogOffersResponse> => {
  const params = branchId ? { branchId } : undefined;
  const { data } = await http.get<CatalogOffersApiResponse>('/catalog/offers', { params });

  const ofertas: CatalogOfferItem[] = (data.ofertas ?? []).map((item) => {
    const disponible = Math.max(0, item.disponible);
    const estadoStock = normalizeStockStatus(item.estadoStock, disponible);
    const imagenes =
      item.imagenes && item.imagenes.length > 0
        ? item.imagenes
        : item.imagen
          ? [item.imagen]
          : [];

    return {
      id: item.id,
      promocionId: item.promocionId,
      nombre: item.nombre,
      presentacion: item.presentacion,
      categoriaId: item.categoriaId,
      categoriaNombre: item.categoriaNombre || 'Medicamento',
      precioRegular: item.precioRegular,
      precioPromocional: item.precioPromocional,
      porcentajeDescuento: item.porcentajeDescuento,
      fechaInicio: item.fechaInicio,
      fechaFin: item.fechaFin,
      condicionVenta: item.condicionVenta,
      disponible,
      estadoStock,
      imagenes,
    };
  });

  return {
    sucursal: data.sucursal,
    ofertas,
  };
};

export type RelatedMatchCriteria = 'COMPONENTE_ACTIVO' | 'CATEGORIA';

export interface RelatedProductItem extends ProductCardDTO {
  categoriaId?: string;
  componentesActivos: string;
  criterioRelacion: RelatedMatchCriteria;
}

interface RelatedProductApiItem {
  id: string;
  nombre: string;
  presentacion: string;
  componentesActivos: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  imagen?: string | null;
  imagenes?: string[];
  disponible: number;
  estadoStock: string;
  criterioRelacion: RelatedMatchCriteria;
}

interface RelatedProductsApiResponse {
  sucursal: { id: string; nombre: string };
  productoPrincipalAgotado: boolean;
  relacionados: RelatedProductApiItem[];
}

export interface RelatedProductsResponse {
  sucursal: { id: string; nombre: string };
  productoPrincipalAgotado: boolean;
  relacionados: RelatedProductItem[];
}

/**
 * HU-12: Obtiene hasta 5 productos similares por mismo componente activo o categoría,
 * priorizando los disponibles en la sucursal seleccionada.
 * GET /api/catalog/products/:id/related?branchId=
 */
export const getRelatedProductsRequest = async (
  productId: string,
  branchId: string,
): Promise<RelatedProductsResponse> => {
  const { data } = await http.get<RelatedProductsApiResponse>(
    `/catalog/products/${productId}/related`,
    { params: { branchId } },
  );

  const relacionados: RelatedProductItem[] = (data.relacionados ?? []).map((item) => {
    const disponible = Math.max(0, item.disponible);
    const estadoStock = normalizeStockStatus(item.estadoStock, disponible);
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
      componentesActivos: item.componentesActivos,
      categoriaId: item.categoriaId,
      categoriaNombre: item.categoriaNombre || 'Medicamento',
      precioRegular: item.precioRegular,
      precioPromocional: item.precioPromocional ?? null,
      porcentajeDescuento: item.porcentajeDescuento ?? null,
      condicionVenta: item.condicionVenta,
      disponible,
      estadoStock,
      imagenes,
      criterioRelacion: item.criterioRelacion,
    };
  });

  return {
    sucursal: data.sucursal,
    productoPrincipalAgotado: Boolean(data.productoPrincipalAgotado),
    relacionados,
  };
};

export interface FavoriteProductItem extends ProductCardDTO {
  categoriaId?: string;
  fechaAgregado: string;
}

interface FavoriteProductApiItem {
  id: string;
  nombre: string;
  presentacion: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  imagen?: string | null;
  imagenes?: string[];
  disponible: number;
  estadoStock: string;
  fechaAgregado: string;
}

interface FavoritesApiResponse {
  sucursal: { id: string; nombre: string } | null;
  favoritos: FavoriteProductApiItem[];
}

export interface FavoritesResponse {
  sucursal: { id: string; nombre: string } | null;
  favoritos: FavoriteProductItem[];
}

export interface FavoriteMutationResponse {
  message: string;
  productoId: string;
  esFavorito: boolean;
}

/**
 * HU-13: Lista los medicamentos favoritos del cliente autenticado.
 * GET /api/catalog/favorites?branchId=
 */
export const getFavoritesRequest = async (branchId?: string): Promise<FavoritesResponse> => {
  const params = branchId ? { branchId } : undefined;
  const { data } = await http.get<FavoritesApiResponse>('/catalog/favorites', { params });

  const favoritos: FavoriteProductItem[] = (data.favoritos ?? []).map((item) => {
    const disponible = Math.max(0, item.disponible);
    const estadoStock = normalizeStockStatus(item.estadoStock, disponible);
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
      categoriaNombre: item.categoriaNombre || 'Medicamento',
      precioRegular: item.precioRegular,
      precioPromocional: item.precioPromocional ?? null,
      porcentajeDescuento: item.porcentajeDescuento ?? null,
      condicionVenta: item.condicionVenta,
      disponible,
      estadoStock,
      imagenes,
      fechaAgregado: item.fechaAgregado,
    };
  });

  return {
    sucursal: data.sucursal,
    favoritos,
  };
};

/**
 * HU-13: Marca un producto como favorito del cliente autenticado.
 * POST /api/catalog/favorites/:productId
 */
export const addFavoriteRequest = async (
  productId: string,
): Promise<FavoriteMutationResponse> => {
  const { data } = await http.post<FavoriteMutationResponse>(`/catalog/favorites/${productId}`);
  return data;
};

/**
 * HU-13: Quita un producto de los favoritos del cliente autenticado.
 * DELETE /api/catalog/favorites/:productId
 */
export const removeFavoriteRequest = async (
  productId: string,
): Promise<FavoriteMutationResponse> => {
  const { data } = await http.delete<FavoriteMutationResponse>(`/catalog/favorites/${productId}`);
  return data;
};
