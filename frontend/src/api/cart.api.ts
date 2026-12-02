import axios from 'axios';
import { http } from './http';
import type { CartDTO } from '../types';

export interface AddCartItemPayload {
  branchId: string;
  productoId: string;
  cantidad: number;
}

export interface UpdateCartItemPayload {
  cantidad: number;
}

type CartEnvelope =
  | CartDTO
  | { cart: CartDTO | null }
  | { carrito: CartDTO | null };

const emptyCart = (sucursalId = ''): CartDTO => ({
  sucursalId,
  items: [],
  total: 0,
  fechaActualizacion: new Date().toISOString(),
});

const extractCart = (data: CartEnvelope | null | undefined, fallbackBranchId = ''): CartDTO => {
  if (!data || typeof data !== 'object') return emptyCart(fallbackBranchId);

  const candidate =
    'cart' in data ? data.cart : 'carrito' in data ? data.carrito : data;

  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.items)) {
    return emptyCart(fallbackBranchId);
  }

  return candidate;
};

/**
 * GET /api/cart
 */
export const getCartRequest = async (): Promise<CartDTO> => {
  try {
    const { data } = await http.get<CartEnvelope>('/cart');
    return extractCart(data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      return emptyCart();
    }
    throw err;
  }
};

/**
 * POST /api/cart/items
 */
export const addCartItemRequest = async (payload: AddCartItemPayload): Promise<CartDTO> => {
  const { data } = await http.post<CartEnvelope>('/cart/items', payload);
  return extractCart(data, payload.branchId);
};

/**
 * PATCH /api/cart/items/:productId
 */
export const updateCartItemRequest = async (
  productId: string,
  payload: UpdateCartItemPayload,
): Promise<CartDTO> => {
  const { data } = await http.patch<CartEnvelope>(`/cart/items/${productId}`, payload);
  return extractCart(data);
};

/**
 * DELETE /api/cart/items/:productId
 */
export const removeCartItemRequest = async (productId: string): Promise<CartDTO> => {
  const { data } = await http.delete<CartEnvelope>(`/cart/items/${productId}`);
  return extractCart(data);
};

/**
 * POST /api/cart/revalidate
 */
export const revalidateCartRequest = async (branchId: string): Promise<CartDTO> => {
  const { data } = await http.post<CartEnvelope>('/cart/revalidate', { branchId });
  return extractCart(data, branchId);
};