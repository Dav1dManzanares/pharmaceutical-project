import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ICategoria extends Document {
  nombre: string;
  categoriaPadreId: Types.ObjectId | null;
  activa: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categoriaSchema = new Schema<ICategoria>(
  {
    nombre: { type: String, required: true, trim: true },
    categoriaPadreId: { type: Schema.Types.ObjectId, ref: 'Categoria', default: null },
    activa: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Categoria = mongoose.model<ICategoria>('Categoria', categoriaSchema);
