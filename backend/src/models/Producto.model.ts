import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { CondicionVenta, EstadoProducto } from '../types/enums.js';

export interface IProducto extends Document {
  nombre: string;
  descripcion: string;
  presentacion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  precio: number;
  condicionVenta: CondicionVenta;
  estado: EstadoProducto;
  categoriaId: Types.ObjectId;
  imagenes: string[];
  creadoPor: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const productoSchema = new Schema<IProducto>(
  {
    nombre: { type: String, required: true, trim: true },
    descripcion: { type: String, required: true, trim: true },
    presentacion: { type: String, required: true, trim: true },
    componentesActivos: { type: String, required: true, trim: true },
    modoUso: { type: String, required: true, trim: true },
    contraindicaciones: { type: String, required: true, trim: true },
    precio: { type: Number, required: true, min: 0.01 },
    condicionVenta: {
      type: String,
      enum: Object.values(CondicionVenta),
      required: true,
    },
    estado: {
      type: String,
      enum: Object.values(EstadoProducto),
      default: EstadoProducto.BORRADOR,
      required: true,
    },
    categoriaId: { type: Schema.Types.ObjectId, ref: 'Categoria', required: true },
    imagenes: { type: [String], default: [] },
    creadoPor: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
  },
  { timestamps: true },
);

productoSchema.index({ nombre: 1, presentacion: 1 }, { unique: true });

export const Producto = mongoose.model<IProducto>('Producto', productoSchema);
