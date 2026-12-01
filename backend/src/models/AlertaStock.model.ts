import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { EstadoAlerta } from '../types/enums.js';

export interface IAlertaStock extends Document {
  existenciaId: Types.ObjectId;
  productoId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  fechaCreacion: Date;
  estado: EstadoAlerta;
  createdAt: Date;
  updatedAt: Date;
}

const alertaStockSchema = new Schema<IAlertaStock>(
  {
    existenciaId: { type: Schema.Types.ObjectId, ref: 'Existencia', required: true },
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    fechaCreacion: { type: Date, default: Date.now, required: true },
    estado: {
      type: String,
      enum: Object.values(EstadoAlerta),
      default: EstadoAlerta.PENDIENTE,
      required: true,
    },
  },
  { timestamps: true },
);

alertaStockSchema.index({ existenciaId: 1, estado: 1 });

export const AlertaStock = mongoose.model<IAlertaStock>('AlertaStock', alertaStockSchema);
