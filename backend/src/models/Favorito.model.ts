import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IFavorito extends Document {
  clienteId: Types.ObjectId;
  productoId: Types.ObjectId;
  fechaAgregado: Date;
}

const favoritoSchema = new Schema<IFavorito>(
  {
    clienteId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    fechaAgregado: { type: Date, default: Date.now, required: true },
  },
  { timestamps: false },
);

favoritoSchema.index({ clienteId: 1, productoId: 1 }, { unique: true });

export const Favorito = mongoose.model<IFavorito>('Favorito', favoritoSchema);
