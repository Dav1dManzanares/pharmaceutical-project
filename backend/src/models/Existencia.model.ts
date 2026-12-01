import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IExistencia extends Document {
  productoId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  cantidad: number;
  reservada: number;
  umbralMinimo: number;
  disponible: number;
  createdAt: Date;
  updatedAt: Date;
}

const existenciaSchema = new Schema<IExistencia>(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    cantidad: { type: Number, required: true, min: 0 },
    reservada: { type: Number, default: 0, min: 0 },
    umbralMinimo: { type: Number, required: true, min: 0 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

existenciaSchema.index({ productoId: 1, sucursalId: 1 }, { unique: true });

existenciaSchema.virtual('disponible').get(function (this: IExistencia) {
  return Math.max(0, this.cantidad - this.reservada);
});

export const Existencia = mongoose.model<IExistencia>('Existencia', existenciaSchema);
