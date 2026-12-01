import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IPromocion extends Document {
  productoId: Types.ObjectId;
  precioPromocional: number;
  fechaInicio: Date;
  fechaFin: Date;
  activa: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const promocionSchema = new Schema<IPromocion>(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true, index: true },
    precioPromocional: { type: Number, required: true, min: 0.01 },
    fechaInicio: { type: Date, required: true },
    fechaFin: { type: Date, required: true },
    activa: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Promocion = mongoose.model<IPromocion>('Promocion', promocionSchema);
