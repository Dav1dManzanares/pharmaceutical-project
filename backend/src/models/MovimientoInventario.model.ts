import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { TipoMovimiento } from '../types/enums.js';

export interface IMovimientoInventario extends Document {
  existenciaId: Types.ObjectId;
  productoId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  empleadoId: Types.ObjectId;
  fecha: Date;
  tipo: TipoMovimiento;
  cantidad: number;
  motivo: string;
}

const movimientoInventarioSchema = new Schema<IMovimientoInventario>(
  {
    existenciaId: { type: Schema.Types.ObjectId, ref: 'Existencia', required: true },
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    empleadoId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
    fecha: { type: Date, default: Date.now, required: true },
    tipo: { type: String, enum: Object.values(TipoMovimiento), required: true },
    cantidad: { type: Number, required: true },
    motivo: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

export const MovimientoInventario = mongoose.model<IMovimientoInventario>(
  'MovimientoInventario',
  movimientoInventarioSchema,
);
