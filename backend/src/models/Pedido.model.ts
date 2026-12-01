import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { EstadoPedido } from '../types/enums.js';

export interface IDetallePedido {
  productoId: Types.ObjectId;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface IPedido extends Document {
  numero: string;
  clienteId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  empleadoId: Types.ObjectId | null;
  fecha: Date;
  estado: EstadoPedido;
  items: IDetallePedido[];
  total: number;
  fechaLimiteRetiro: Date | null;
  motivoCancelacion: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const detallePedidoSchema = new Schema<IDetallePedido>(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    nombre: { type: String, required: true, trim: true },
    cantidad: { type: Number, required: true, min: 1 },
    precioUnitario: { type: Number, required: true, min: 0.01 },
    subtotal: { type: Number, required: true, min: 0.01 },
  },
  { _id: false },
);

const pedidoSchema = new Schema<IPedido>(
  {
    numero: { type: String, required: true, unique: true, trim: true },
    clienteId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true, index: true },
    empleadoId: { type: Schema.Types.ObjectId, ref: 'Usuario', default: null },
    fecha: { type: Date, default: Date.now, required: true },
    estado: {
      type: String,
      enum: Object.values(EstadoPedido),
      default: EstadoPedido.PENDIENTE,
      required: true,
    },
    items: {
      type: [detallePedidoSchema],
      required: true,
      validate: {
        validator(items: IDetallePedido[]) {
          return Array.isArray(items) && items.length > 0;
        },
        message: 'Un pedido debe contener al menos un producto.',
      },
    },
    total: { type: Number, required: true, min: 0.01 },
    fechaLimiteRetiro: { type: Date, default: null },
    motivoCancelacion: { type: String, default: null, trim: true },
  },
  { timestamps: true },
);

export const Pedido = mongoose.model<IPedido>('Pedido', pedidoSchema);
