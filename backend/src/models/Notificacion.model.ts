import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { CanalNotificacion } from '../types/enums.js';

export interface INotificacion extends Document {
  usuarioId: Types.ObjectId;
  pedidoId: Types.ObjectId;
  fecha: Date;
  canal: CanalNotificacion;
  mensaje: string;
  enviada: boolean;
  leida: boolean;
}

const notificacionSchema = new Schema<INotificacion>(
  {
    usuarioId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    pedidoId: { type: Schema.Types.ObjectId, ref: 'Pedido', required: true },
    fecha: { type: Date, default: Date.now, required: true },
    canal: {
      type: String,
      enum: Object.values(CanalNotificacion),
      default: CanalNotificacion.SISTEMA,
      required: true,
    },
    mensaje: { type: String, required: true, trim: true },
    enviada: { type: Boolean, default: true },
    leida: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Notificacion = mongoose.model<INotificacion>('Notificacion', notificacionSchema);
