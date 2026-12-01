import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IItemCarrito {
  productoId: Types.ObjectId;
  cantidad: number;
}

export interface ICarrito extends Document {
  clienteId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  items: IItemCarrito[];
  fechaActualizacion: Date;
}

const itemCarritoSchema = new Schema<IItemCarrito>(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    cantidad: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const carritoSchema = new Schema<ICarrito>(
  {
    clienteId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, unique: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    items: { type: [itemCarritoSchema], default: [] },
    fechaActualizacion: { type: Date, default: Date.now, required: true },
  },
  { timestamps: true },
);

export const Carrito = mongoose.model<ICarrito>('Carrito', carritoSchema);
