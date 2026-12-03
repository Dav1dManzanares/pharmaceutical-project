// Llamadas HTTP de pedidos (HU-22 y comprobante HU-18)
import axios from 'axios';
import type { CanalNotificacion, EstadoPedido, OrderItemDTO } from '../types';
import { http } from './http';

export interface OrderReceiptBranchDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
}

export interface MyOrderSummaryDTO {
  id: string;
  numero: string;
  fecha: string;
  sucursal: { id: string; nombre: string } | null;
  total: number;
  estado: EstadoPedido;
  estadoTexto: string;
}

export interface OrderReceiptDTO {
  id: string;
  numero: string;
  fecha: string;
  estado: EstadoPedido;
  estadoTexto: string;
  sucursal: OrderReceiptBranchDTO | null;
  items: OrderItemDTO[];
  total: number;
  fechaLimiteRetiro: string | null;
  motivoCancelacion: string | null;
  plazoRetiroHoras: number;
  avisoRetiro: string;
  leyenda: string;
}

export interface OrderStockAdjustmentDTO {
  productoId: string;
  nombre: string;
  solicitado: number;
  disponible: number;
  motivo: string;
}

export interface CreateOrderResponse {
  message: string;
  comprobante: OrderReceiptDTO;
}

export interface CancelOrderResponse {
  message: string;
  comprobante: OrderReceiptDTO;
}

export interface BranchOrderClientDTO {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
}

export interface BranchOrderDTO {
  id: string;
  numero: string;
  fecha: string;
  estado: EstadoPedido;
  estadoTexto: string;
  cliente: BranchOrderClientDTO | null;
  items: OrderItemDTO[];
  total: number;
  fechaLimiteRetiro: string | null;
  motivoCancelacion: string | null;
  transicionesPermitidas: EstadoPedido[];
}

export interface BranchOrdersResponse {
  sucursal: { id: string; nombre: string } | null;
  pedidos: BranchOrderDTO[];
}

export interface UpdateOrderStatusPayload {
  estado: EstadoPedido;
  motivoCancelacion?: string;
}

export interface UpdateOrderStatusResponse {
  message: string;
  pedido: BranchOrderDTO;
}

export interface OrderNotificationDTO {
  id: string;
  pedidoId: string;
  pedidoNumero: string | null;
  pedidoEstado: EstadoPedido | null;
  fecha: string;
  canal: CanalNotificacion;
  mensaje: string;
  leida: boolean;
}

export interface NotificationsListResponse {
  noLeidas: number;
  notificaciones: OrderNotificationDTO[];
}

export interface MarkNotificationReadResponse {
  message: string;
  notificacion: OrderNotificationDTO;
}

/**
 * Extrae el listado de ítems a ajustar devuelto por POST /api/orders (HTTP 409)
 * cuando el stock cambió o algún producto ya no alcanza.
 */
export const extractOrderStockAdjustments = (error: unknown): OrderStockAdjustmentDTO[] => {
  if (!axios.isAxiosError(error)) return [];
  const data = error.response?.data as { itemsAjustar?: unknown } | undefined;
  if (!data || !Array.isArray(data.itemsAjustar)) return [];
  return data.itemsAjustar as OrderStockAdjustmentDTO[];
};

/**
 * GET /api/orders/my — obtiene el historial cronológico de pedidos del cliente autenticado.
 */
export const getMyOrdersRequest = async (): Promise<MyOrderSummaryDTO[]> => {
  const { data } = await http.get<{ pedidos: MyOrderSummaryDTO[] }>('/orders/my');
  return Array.isArray(data.pedidos) ? data.pedidos : [];
};

/**
 * POST /api/orders — confirma el carrito, reserva stock y devuelve el comprobante.
 */
export const createOrderRequest = async (): Promise<CreateOrderResponse> => {
  const { data } = await http.post<CreateOrderResponse>('/orders');
  return data;
};

/**
 * GET /api/orders/:id/receipt — obtiene el comprobante de un pedido propio.
 */
export const getOrderReceiptRequest = async (orderId: string): Promise<OrderReceiptDTO> => {
  const { data } = await http.get<{ comprobante: OrderReceiptDTO }>(`/orders/${orderId}/receipt`);
  return data.comprobante;
};

/**
 * POST /api/orders/:id/cancel — cancela un pedido propio y libera la reserva.
 */
export const cancelOrderRequest = async (
  orderId: string,
  motivo?: string,
): Promise<CancelOrderResponse> => {
  const payload = motivo && motivo.trim().length > 0 ? { motivo: motivo.trim() } : {};
  const { data } = await http.post<CancelOrderResponse>(`/orders/${orderId}/cancel`, payload);
  return data;
};

/**
 * GET /api/orders/branch — pedidos de la sucursal del empleado ordenados por llegada.
 */
export const getBranchOrdersRequest = async (
  estado?: EstadoPedido,
): Promise<BranchOrdersResponse> => {
  const { data } = await http.get<BranchOrdersResponse>('/orders/branch', {
    params: estado ? { estado } : undefined,
  });
  return {
    sucursal: data.sucursal ?? null,
    pedidos: Array.isArray(data.pedidos) ? data.pedidos : [],
  };
};

/**
 * PATCH /api/orders/:id/status — avanza o cancela un pedido de la sucursal del empleado.
 */
export const updateOrderStatusRequest = async (
  orderId: string,
  payload: UpdateOrderStatusPayload,
): Promise<UpdateOrderStatusResponse> => {
  const { data } = await http.patch<UpdateOrderStatusResponse>(
    `/orders/${orderId}/status`,
    payload,
  );
  return data;
};

/**
 * GET /api/orders/notifications — historial de notificaciones de pedidos del cliente.
 */
export const getNotificationsRequest = async (): Promise<NotificationsListResponse> => {
  const { data } = await http.get<NotificationsListResponse>('/orders/notifications');
  const notificaciones = Array.isArray(data.notificaciones) ? data.notificaciones : [];
  return {
    noLeidas: typeof data.noLeidas === 'number' ? data.noLeidas : notificaciones.filter((n) => !n.leida).length,
    notificaciones,
  };
};

/**
 * PATCH /api/orders/notifications/:id/read — marca una notificación propia como leída.
 */
export const markNotificationReadRequest = async (
  notificationId: string,
): Promise<MarkNotificationReadResponse> => {
  const { data } = await http.patch<MarkNotificationReadResponse>(
    `/orders/notifications/${notificationId}/read`,
  );
  return data;
};
