// Servicio de negocio: confirmación atómica, reserva, transiciones de estado, vencimiento 48h y notificaciones (HU-17, HU-18, HU-22, HU-23)
import { BUSINESS_CONSTANTS } from '../config/env.js';
import { AppError } from '../middlewares/error.middleware.js';
import { Pedido } from '../models/Pedido.model.js';
import { EstadoPedido } from '../types/enums.js';

// ---------------------------------------------------------------------------
// HU-18: Historial y estado de mis pedidos
// ---------------------------------------------------------------------------

/** Texto visible de cada estado del pedido (RN-12). */
export const ESTADO_PEDIDO_TEXTO: Record<EstadoPedido, string> = {
  [EstadoPedido.PENDIENTE]: 'Pendiente',
  [EstadoPedido.EN_PREPARACION]: 'En preparación',
  [EstadoPedido.LISTO_PARA_RETIRO]: 'Listo para retiro',
  [EstadoPedido.ENTREGADO]: 'Entregado',
  [EstadoPedido.CANCELADO]: 'Cancelado',
};

export const LEYENDA_COMPROBANTE =
  'Comprobante de pedido sin valor fiscal. El pago se realiza en la farmacia al retirar.';

export const AVISO_PLAZO_RETIRO = `Cuando el pedido esté «Listo para retiro», tienes ${BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS} horas para retirarlo; después se cancela automáticamente.`;

interface SucursalPoblada {
  _id: unknown;
  nombre: string;
  direccion?: string;
  municipio?: string;
  telefono?: string;
  horario?: string;
}

export interface PedidoResumenDTO {
  id: string;
  numero: string;
  fecha: Date;
  sucursal: { id: string; nombre: string } | null;
  total: number;
  estado: EstadoPedido;
  estadoTexto: string;
}

export interface ComprobantePedidoDTO {
  id: string;
  numero: string;
  fecha: Date;
  estado: EstadoPedido;
  estadoTexto: string;
  sucursal: {
    id: string;
    nombre: string;
    direccion: string;
    municipio: string;
    telefono: string;
    horario: string;
  } | null;
  items: Array<{
    productoId: string;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }>;
  total: number;
  fechaLimiteRetiro: Date | null;
  motivoCancelacion: string | null;
  plazoRetiroHoras: number;
  avisoRetiro: string;
  leyenda: string;
}

/**
 * Pedidos del cliente autenticado, del más reciente al más antiguo.
 * El filtro por clienteId garantiza que el cliente solo ve sus propios pedidos.
 */
export const listMyOrders = async (clienteId: string): Promise<PedidoResumenDTO[]> => {
  const pedidos = await Pedido.find({ clienteId })
    .select('numero fecha sucursalId total estado')
    .populate<{ sucursalId: SucursalPoblada | null }>('sucursalId', 'nombre')
    .sort({ fecha: -1, _id: -1 })
    .lean();

  return pedidos.map((p) => ({
    id: String(p._id),
    numero: p.numero,
    fecha: p.fecha,
    sucursal: p.sucursalId ? { id: String(p.sucursalId._id), nombre: p.sucursalId.nombre } : null,
    total: p.total,
    estado: p.estado,
    estadoTexto: ESTADO_PEDIDO_TEXTO[p.estado],
  }));
};

/**
 * Comprobante de un pedido del cliente autenticado.
 * Se busca por id y clienteId a la vez: si el pedido no existe o pertenece a otro cliente,
 * se responde «Pedido no encontrado.» (404) para no revelar pedidos ajenos.
 */
export const getOrderReceipt = async (
  pedidoId: string,
  clienteId: string,
): Promise<ComprobantePedidoDTO> => {
  const pedido = await Pedido.findOne({ _id: pedidoId, clienteId })
    .populate<{
      sucursalId: SucursalPoblada | null;
    }>('sucursalId', 'nombre direccion municipio telefono horario')
    .lean();

  if (!pedido) {
    throw new AppError('Pedido no encontrado.', 404);
  }

  const s = pedido.sucursalId;
  return {
    id: String(pedido._id),
    numero: pedido.numero,
    fecha: pedido.fecha,
    estado: pedido.estado,
    estadoTexto: ESTADO_PEDIDO_TEXTO[pedido.estado],
    sucursal: s
      ? {
          id: String(s._id),
          nombre: s.nombre,
          direccion: s.direccion ?? '',
          municipio: s.municipio ?? '',
          telefono: s.telefono ?? '',
          horario: s.horario ?? '',
        }
      : null,
    items: pedido.items.map((item) => ({
      productoId: String(item.productoId),
      nombre: item.nombre,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario,
      subtotal: item.subtotal,
    })),
    total: pedido.total,
    fechaLimiteRetiro: pedido.fechaLimiteRetiro ?? null,
    motivoCancelacion: pedido.motivoCancelacion ?? null,
    plazoRetiroHoras: BUSINESS_CONSTANTS.ORDER_PICKUP_DEADLINE_HOURS,
    avisoRetiro: AVISO_PLAZO_RETIRO,
    leyenda: LEYENDA_COMPROBANTE,
  };
};
